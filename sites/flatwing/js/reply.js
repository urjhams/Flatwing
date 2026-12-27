// Read a pasted reply, German or English (SPEC section 3, ladder step 4). Plain code, pure: it says what
// to settle and the page decides. The reply is data, never an instruction.
import { checkListing } from "./fit.js";
import { isYesNo } from "./message.js";
import { isRentFact, rentReply } from "./rent_questions.js";

// Only a reply that is one of these as a whole is clear. A "not", a second sentence or anything else
// around the answer leaves it unread, so a denied side is never read as that side.
const whole = (...patterns) => new RegExp(`^(?:${patterns.join("|")})$`);
const FLAT = "(?:die wohnung ist )?";
const ROOM = "(?:(?:das schlafzimmer|es) liegt )?";
const ON = "(?:(?:it|the bedroom) is )?on the ";
// question: the answers, with "1" and "2" as message.js asks for them
const ANSWERS = {
  genuine: {
    yes: whole("1", `(?:ja|yes)(?:, ${FLAT}noch (?:frei|verfügbar)|, it is still (?:free|available))?`),
    no: whole("2", "(?:nein|no)(?:, (?:leider )?(?:schon )?vergeben|, it is already taken)?", "die wohnung ist nicht mehr frei"),
  },
  side: {
    yard: whole("1", `${ROOM}zum hof`, `${ON}yard(?: side)?`),
    street: whole("2", `${ROOM}zur strasse`, `${ON}street(?: side)?`),
  },
  pets: {
    yes: whole("1", "(?:ja|yes)(?:, (?:haustiere|katzen|hunde) sind erlaubt)?"),
    no: whole("2", "(?:nein|no)(?:, (?:leider )?keine haustiere)?", "no pets(?:, sorry)?"),
  },
  heating: {
    yes: whole("1", "(?:ja|yes)(?:, die heizung läuft|, it is running)?"),
    no: whole("2", "(?:nein|no)(?:, it is not running)?", "die heizung läuft nicht"),
  },
};

// The visitor's own yes or no question, answered as message.js asks for it. The answer is kept as a quote.
const OWN = whole("1", "2", "ja", "yes", "(?:nein|no)(?:, leider nicht|, unfortunately not|, sorry)?");

const MONTHS = ["januar|january", "februar|february", "märz|march", "april", "mai|may", "juni|june", "juli|july", "august", "september", "oktober|october", "november", "dezember|december"];
const WEEKDAY = "(?:(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday),? )?";
const HOUR = "(?:[01]?\\d|2[0-3])", MINUTES = "[:.][0-5]\\d", UNIT = " ?(?:uhr|am|pm)";
// After "um" or "at" a bare hour is a time. Without them it needs minutes or "Uhr".
const TIME = `(?:(?:um|at) ${HOUR}(?:${MINUTES})?(?:${UNIT})?|${HOUR}(?:${MINUTES}(?:${UNIT})?|${UNIT}))`;
const DATE = whole(`(?:(?:am|on) )?${WEEKDAY}(?:(?:am|on|den|the) )?(?<day>0?[1-9]|[12]\\d|3[01])(?:\\.(?<month>0?[1-9]|1[0-2])(?:\\.(?<year>\\d{4}|\\d{2})?)?|\\.? (?<name>${MONTHS.join("|")})(?: (?<longYear>\\d{4}))?),? ${TIME}`);

/** A day and a time the calendar knows: no 31 February, and 29 February only in a leap year or with no year. */
function isDate(words) {
  const found = DATE.exec(words)?.groups;
  if (!found) return false;
  const month = found.name ? MONTHS.findIndex((m) => m.split("|").includes(found.name)) : found.month - 1;
  const year = found.year ?? found.longYear;
  const full = year ? (year.length === 2 ? 2000 + Number(year) : Number(year)) : 2000; // 2000 is a leap year
  return new Date(Date.UTC(full, month, Number(found.day))).getUTCMonth() === month;
}

// Pets are often answered per animal: "Hunde nein, eine Katze ist in Ordnung". Every part of the reply has to be a plain
// statement about an animal (or a greeting), else nothing is read.
const KINDS = [["Cat", "katzen?|cats?"], ["Dogs", "hunde?|dogs?"], ["Small pets", "kleintiere?|kleine (?:haus)?tiere|small (?:pets?|animals?)"], ["Pets", "haustiere?|tiere|pets?"]];
const ONE = `(?:(?:a|an|one|eine?) )?(?:${KINDS.map(([, words]) => words).join("|")})`;
const SUBJECT = `(?<who>${ONE}(?:(?: und | and | oder | or )${ONE})*)`;
const ALLOWED = "(?:ja|yes|(?:(?:ist|sind|is|are) )?(?:erlaubt|gestattet|willkommen|ok|okay|in ordnung|kein problem|möglich|allowed|permitted|welcome|fine|no problem))";
const REFUSED = "(?:nein|no|(?:(?:ist|sind) )?(?:nicht(?: erlaubt| gestattet| möglich)?|verboten)|(?:(?:is|are) )?not(?: allowed| permitted)?)";
const SAYS = [
  [true, whole(`${SUBJECT} ${ALLOWED}`)],
  [false, whole(`${SUBJECT} ${REFUSED}`)],
  [false, whole(`(?:keine|no|not) ${SUBJECT}(?: (?:erlaubt|gestattet|allowed|permitted))?`)],
];
const POLITE = /(?<![\p{L}])(?:leider|unfortunately|sorry|aber|but|jedoch|auch|natürlich|gerne?|of course)(?![\p{L}])/gu;
const GREETING = /^(?:hallo|hi|hello|guten tag|(?:viele|liebe) grüsse|kind regards|best regards|danke|thanks)?$/;

/** "yes", "no", "Cat: yes. Dogs: no." or undefined. */
export function petsReply(words) {
  const said = new Map();
  let opening;
  for (let part of words.split(/[,;.!]+|(?<= )(?=(?:aber|but|jedoch) )/)) {
    part = part.trim();
    // "Leider sind Hunde nicht erlaubt": after such a word German puts the verb first. Without one that is a question.
    const inverted = /^(?:leider|natürlich) (?:ist|sind) /.test(part);
    part = part.replace(POLITE, "").replace(/\s+/g, " ").trim();
    if (inverted) part = part.replace(/^(?:ist|sind) /, "");
    if (GREETING.test(part)) continue;
    if (/^(?:ja|yes|nein|no)$/.test(part) && !said.size && opening === undefined) { opening = /^(?:ja|yes)$/.test(part); continue; }
    const [yes, pattern] = SAYS.find(([, p]) => p.test(part)) ?? [];
    if (!pattern) return undefined;
    const { who } = pattern.exec(part).groups ?? {};
    const named = who ?? part;
    for (const [name, kind] of KINDS) {
      if (!new RegExp(`(?<!\\p{L}|small |kleine )(?:${kind})(?!\\p{L})`, "u").test(named)) continue;
      if (said.has(name) && said.get(name) !== yes) return undefined;
      said.set(name, yes);
    }
  }
  if (!said.size || (opening !== undefined && ![...said.values()].includes(opening))) return undefined;
  if (said.has("Pets")) return said.size > 1 ? undefined : said.get("Pets") ? "yes" : "no";
  return KINDS.filter(([name]) => said.has(name)).map(([name]) => `${name}: ${said.get(name) ? "yes" : "no"}.`).join(" ");
}

/** The value the reply gives for the question asked, or undefined when it is not clear. */
export function answer(quote, fact) {
  const words = quote.normalize("NFC").toLowerCase().replace(/ß/g, "ss").replace(/\s+/g, " ").replace(/(?<![.!])[.!]+$/, "").trimEnd(); // one try per run of marks, so a long one stays fast
  if (fact === "floor") return /^\d{1,2}$/.test(words) ? Number(words) : undefined; // "the number only, 0 = ground floor"
  if (fact === "viewings") return isDate(words) ? quote : undefined;
  if (isRentFact(fact)) return rentReply(words, fact);
  if (Object.hasOwn(ANSWERS, fact)) return Object.keys(ANSWERS[fact]).find((value) => ANSWERS[fact][value].test(words)) ?? (fact === "pets" ? petsReply(words) : undefined);
  return isYesNo(fact) && OWN.test(words) ? quote : undefined;
}

export function read_reply(text, { flat, fact, date, company }) {
  const quote = String(text ?? "").trim();
  const value = answer(quote, fact);
  const { signs, ask } = checkListing({ text: "", replies: [quote], company }); // BH-035: both tiers
  return {
    settle: value === undefined ? null : { flat, fact, value, source: "message", by: "the owner, by message", date },
    quote,
    why: value === undefined ? "This reply does not clearly answer the question, so nothing changed." : null,
    signs,
    ask,
  };
}
