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

/** The value the reply gives for the question asked, or undefined when it is not clear. */
function answer(quote, fact) {
  const words = quote.normalize("NFC").toLowerCase().replace(/ß/g, "ss").replace(/\s+/g, " ").replace(/(?<![.!])[.!]+$/, "").trimEnd(); // one try per run of marks, so a long one stays fast
  if (fact === "floor") return /^\d{1,2}$/.test(words) ? Number(words) : undefined; // "the number only, 0 = ground floor"
  if (fact === "viewings") return isDate(words) ? quote : undefined;
  if (isRentFact(fact)) return rentReply(words, fact);
  if (Object.hasOwn(ANSWERS, fact)) return Object.keys(ANSWERS[fact]).find((value) => ANSWERS[fact][value].test(words));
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
