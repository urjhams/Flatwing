// The page answers first, from its own facts, and the model's words follow (task E, 26 December). The topic of a question
// is read by its words, German and English. Every figure comes from the function its tile or panel uses. The words of a
// listing and of another site are only matched here, never repeated: a reply stays in the conversation the model reads.
// The behaviour is in ../../flows/own_e.test.mjs.
import { DEMANDS, utility } from "../decide.js";
import { rentState, rentWords, sourceOf as rentSource } from "../rent_agent.js";
import { saidLine } from "../who_said.js";
import { isDown } from "./asking.js";
import { wallNames } from "./noise.js";
import { checkFlat, hardSign, listed, listedSide, ranking, unclearMonth } from "./store.js";
import { cityOf, hours, roomLine, tileWords, waitsFor } from "./views/city.js";
import { fair, valueOf } from "./views/answers.js";
import { QUESTIONS, stillOpen } from "./views/owner.js";
import { span } from "../cost.js";
import { eur } from "./views/html.js";

const words = (source) => new RegExp(source, "iu");
const TOPICS = {
  night: words("\\b(?:quiet(?:er|est)?|loud(?:er|est)?|nois(?:y|ier|iest)|noise|sleep\\w*|window|fenster|laut\\w*|leise|ruhig\\w*|lärm)\\b|schlafen|am ruhigsten"),
  // "should I rent", "to rent", "rent it" are about taking a flat, not about its rent
  rent: words("(?<!\\b(?:to|i|we|you|should|would|could|can|shall|must|not|gonna)\\s)\\brent\\b(?!\\s+(?:it|this|that|one|them|here|there)\\b)|\\b(?:fair|expensive|overpriced|overpaying|price|miete|mietpreis|teuer)\\b"),
  cost: words("\\b(?:costs?|cheap\\w*|a month|per month|monthly|all in|kostet|kosten|monatlich|warmmiete|günstig\\w*|billig\\w*)\\b"),
  commute: words("\\b(?:commute|alexanderplatz|fahrzeit|city centre|city center|zentrum|way to (?:work|the|town)|get (?:in)?to (?:work|town|the)|wie lange brauch\\w*|zur arbeit)\\b"),
  sun: words("\\b(?:sun(?!days?\\b)\\w*|sonn(?!tags?\\b|abends?\\b)\\w*|bright\\w*|hell|light(?! sleep))\\b"),
  pets: words("\\b(?:cats?|dogs?|pets?|katzen?|hunde?|haustiere?)\\b"),
  viewings: words("\\bviewings\\b|when (?:can|is) [^?]*\\b(?:view|viewing)\\b|besichtigungstermin"),
  heating: words("\\b(?:heating|heated|heizung|beheizt)\\b"),
  open: words("still (?:not|don['’]?t) know|do i not (?:yet )?know|open questions?|\\bmissing\\b|what should i ask|was fehlt|noch (?:offen|unklar|nicht)|offene[n]? fragen"),
  verdict: words("would you (?:take|rent|choose)|(?:should|shall) (?:i|we) (?:take|rent)|würdest du|soll(?:te)? ich[^?]*(?:nehmen|mieten)"),
  worry: words("\\b(?:worry|worried|concerns?|suspicious|sorgen|verdächtig)\\b"),
};
export const topicsOf = (question) => Object.keys(TOPICS).filter((topic) => TOPICS[topic].test(question));

/** The questions under which the safety paragraph of the instructions belongs on every answer. */
export const ASKS_SAFETY = words("safe|sicher|on offer|genuine|real\\b|scam|fraud|suspicious|betrug|angebot|worr|sorgen|concern|(?:should|shall|would) (?:i|we|you) (?:take|rent|pay)|would you (?:take|rent)|nehmen|good deal|\\bpay\\b|deposit|kaution");

// Each day the page works the sun out for: the words that ask for it, and its date.
const DAYS = {
  december: [/winter|december|dezember/i, "21 December"],
  june: [/summer|sommer|june|juni/i, "21 June"],
  march: [/march|märz|spring|frühling/i, "21 March"],
};
/** The days of the sun that were asked, the panel's keys. A question that names none gets March. */
const daysOf = (question) => {
  const asked = Object.keys(DAYS).filter((day) => DAYS[day][0].test(question));
  return asked.length ? asked : ["march"];
};

const from = ({ source, date } = {}) => (source ? ` (${source.split(", layer")[0]}${date ? `, ${date}` : ""})` : "");

function night(flat) {
  const city = cityOf(flat), value = city.noise?.value, bedroom = flat.facts.night_db?.value;
  const given = flat.got?.side ?? listedSide(flat);
  if (bedroom !== undefined) {
    const room = roomLine("Bedroom", bedroom).replace(/<[^>]*>/g, "").replace("Bedroom. ", ""), { good, bad } = DEMANDS.quiet.parts[0], score = utility(DEMANDS.quiet.parts[0], bedroom);
    const where = score >= 2 / 3 ? "near the best end" : score <= 1 / 3 ? "near the worst end" : "in the middle";
    const side = given ? `, ${given.value} side (${saidLine(given)})` : "";
    return [`Night noise at the bedroom wall: ${bedroom} dB outside${side}${from(flat.facts.night_db.source ? flat.facts.night_db : city.noise)}. ${room.replace(/\.$/, "")} (this page's estimate). On this page's scale for Quiet nights: ${good} dB or less is best, ${bad} dB or more is worst, so ${bedroom} dB is ${where}.`];
  }
  if (!value) return [`Night noise: no figure. ${waitsFor(flat, "noise") ? "The city is still being asked." : `Reason: ${city.noise?.reason ?? "the city has none"}.`}`];
  const tile = tileWords(flat, "night");
  // The tile's own words. A wall that has no figure is never called anything.
  return [`Night noise: the tile says "${tile.value}" (${tile.label}). Which side the bedroom is on: ${given ? `${given.value} (${saidLine(given)})` : "not known"}${from(city.noise)}.`];
}

function rent(flat) {
  const told = rentWords(flat);
  if (!told) return [`Rent check: ${rentState(flat)}${flat.rent ? `. The asked cold rent is ${eur(flat.rent)}` : ""}.`];
  return [`${told.standing} ${told.range.replace(/\.$/, "")} (our calculation from ${rentSource()}). A reason to ask, never a verdict.`];
}

function cost(flat) {
  // An unclear month comes first: the range alone, without its reason, would look like a checked figure.
  const money = cityOf(flat).money, unclear = unclearMonth(flat);
  if (unclear) return [`Monthly cost: ${span(unclear.range)} a month. ${unclear.unclear}`];
  if (!money) return ["Monthly cost: no figure. The listing leaves it open."];
  return [`Monthly cost: ${Array.isArray(money.value) ? `${span(money.value)} a month` : `${eur(money.value)} a month, all in`}${from(money)}.`];
}

function commute(flat) {
  const figure = cityOf(flat).commute;
  if (figure?.value) return [`Way to the centre: ${figure.value.minutes} min to Alexanderplatz${from(figure)}.`];
  if (waitsFor(flat, "commute")) return ["Way to the centre: it is still being looked up."];
  if (isDown(figure)) return ["Way to the centre: no figure. The timetable service did not answer. Press Try again on the tile."];
  return [`Way to the centre: no figure. Reason: ${figure?.reason ?? "the page has none"}.`];
}

function sun(flat, question) {
  const figure = cityOf(flat).sun, v = figure?.value;
  if (!v) return [`Sun: no figure. ${flat.asking ? "It is still being worked out." : `Reason: ${figure?.reason ?? "the page has none"}.`}`];
  const given = flat.got?.side ?? listedSide(flat), names = wallNames(flat);
  const sides = given ? [given.value] : ["street", "yard"];
  const asked = daysOf(question), march = !v.dates && asked.some((day) => day !== "march") ? "For this sample flat only 21 March is worked out. " : "";
  const of = (side, day) => (v.dates ? hours(v.dates[day][side]) : v[side] == null ? "" : `${v[side]} h`) || "no free wall";
  const floor = !v.dates ? "for the middle floor" : v.floor === null ? "from the lowest to the highest floor" : v.floor === 0 ? "for the ground floor" : `for floor ${v.floor}`;
  return (v.dates ? asked : ["march"]).map((day) => `${march}Sun on ${DAYS[day][1]}: ${sides.map((side) => `${names[side].toLowerCase()}${given ? " (the bedroom's side)" : ""} ${of(side, day)}`).join(", ")}, ${floor}${from(figure)}.`);
}

// What the listing says of pets. A yes or a no only where a sentence about pets is, as a whole, a plain one: anything
// else around the words leaves it unclear, so that a refusal is never read as an allowance. An animal that is named
// alone ("Katzen erlaubt") says nothing of pets as such.
const ABOUT_PETS = /haustier|tierhaltung|kleintier|katze|\bhunde?\b|\btiere?\b|\bpets?\b|\bcats?\b|\bdogs?\b|\banimals?\b|vierbeiner/i;
const PETS = "(?:haustiere?|haustierhaltung|pets?)", IS = "(?: (?:sind|ist|are|is))?", GLAD = "(?:erlaubt|willkommen|gestattet|allowed|permitted|welcome)";
const WANTED = "(?:erlaubt|willkommen|gestattet|erwünscht|möglich|gesehen|allowed|permitted|welcome)", NOT = "(?:nicht|not)(?: gerne?)?";
const whole = (...patterns) => new RegExp(`^(?:${patterns.join("|")})$`);
const SAYS_YES = whole(`(?:(?:ja|yes), )?${PETS}${IS}(?: herzlich| gerne?)? ${GLAD}`, `${PETS}(?: ${GLAD})?: ?(?:ja|yes|${GLAD})`);
const SAYS_NO = whole(
  `(?:(?:sind|ist) )?(?:keine|no) ${PETS}(?: ${GLAD}| erwünscht| möglich| please| are allowed)?`,
  `${PETS}${IS}(?: ${NOT} ${WANTED}| verboten)`,
  `${PETS}(?: ${GLAD})?: ?(?:nein|no|keine|${NOT} ${WANTED})`,
);
const BY_ASKING = /absprache|vereinbarung|anfrage|arrangement|agreement|on request/;
const TAKEN_BACK = /^(?:aber|jedoch|allerdings|außer|nur|nein|nicht|but|except|however|only|no$|not)\b/;
// A label with its value on the next line ("Haustiere:", "Nein") is one line.
const VALUE_LINE = /^(?:ja|yes|nein|no|keine|nicht\b.*|not\b.*|nach (?:absprache|vereinbarung)|auf anfrage)\W*$/;

function listedPets(flat) {
  if (!flat.text) return "There is no listing text, so nothing about pets was read.";
  const lines = [];
  for (const raw of flat.text.normalize("NFC").toLowerCase().split("\n")) {
    const line = raw.replace(/^[\s*•·>✓✔-]+/, "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    const last = lines.at(-1);
    if (last && ABOUT_PETS.test(last) && (last.endsWith(":") || VALUE_LINE.test(line))) lines[lines.length - 1] = `${last.replace(/[:?]$/, "")}: ${line}`;
    else lines.push(line);
  }
  const sentences = lines.flatMap((line) => line.split(/[.;!|]+/)).map((s) => s.trim()).filter(Boolean);
  const read = sentences.flatMap((sentence, i) => {
    if (!ABOUT_PETS.test(sentence)) return [];
    if (BY_ASKING.test(sentence)) return ["open"];
    const plain = sentence.replace(/^(?:(?:leider|sorry|unfortunately|bitte)\b,? ?)+/, "").replace(/ leider\b|, sorry$/g, "");
    if (SAYS_NO.test(plain)) return ["no"];
    return SAYS_YES.test(plain) && !TAKEN_BACK.test(sentences[i + 1] ?? "") ? ["yes"] : ["unclear"];
  });
  if (!read.length) return "The page read nothing about pets in the listing.";
  const [first] = read, one = read.every((r) => r === first) ? first : "unclear";
  if (read.includes("open") && !read.includes("yes")) return "The listing leaves pets open: by arrangement. That is a question to ask, not a yes.";
  if (one === "yes" || one === "no") return `The listing says ${one} to pets. That is its word, not checked.`;
  return "The listing does not say clearly whether pets are allowed. That is a question to ask.";
}

/** What somebody has answered about an owner's question, or nothing. A site's own words stay in the page's panel. */
function answered(flat, fact) {
  const got = flat.got?.[fact];
  if (!got || got.source === "listing") return "";
  const [, question, , says] = QUESTIONS.find(([id]) => id === fact);
  // Only a value of the question's own list: a site's free words such as "constructor" must not reach what every object has.
  const known = typeof got.value === "string" && Object.hasOwn(says, got.value) ? says[got.value] : null;
  return `${known ?? `"${question}" has an answer, on its button`} (${saidLine(got)}).`;
}
// opened: the topic whose panel the page opens for this question. There the button says how to ask, and the panel says
// that nothing is known: the page's line for it then stands only for a value, an answer or the listing's own words.
const ownerQuestion = (fact) => (flat, _question, opened) => {
  const [, question] = QUESTIONS.find(([id]) => id === fact);
  const known = answered(flat, fact) || (fact === "pets" ? listedPets(flat) : "The page has no answer to this yet.");
  if (opened !== fact) return [known, `To ask: press "${question}" under What only the owner knows. Nothing is sent before you agree.`];
  return answered(flat, fact) || (fact === "pets" && !/nothing about pets/.test(known)) ? [known] : [];
};

/** The figures that did not load, each with its tile's words. */
const notLoaded = (flat) => [["noise", "night", "Night noise"], ["sun", "sun", "Sun"], ["commute", "work", "To Alex"]].flatMap(([key, id, name]) => {
  if (flat.sample || cityOf(flat)[key]?.value != null) return [];
  const { value, label } = tileWords(flat, id);
  return [`${name}: ${value}, ${label}.`];
});
const openLines = (flat) => [`Still open on this flat's screen: ${stillOpen(flat).join(", ") || "none"}.`, ...notLoaded(flat)];

/** What weighs most by the page's ranking rules: the rent above the range, a street that is not calculated, the night. */
const weighs = (flat) => [...(rentWords(flat) ? rent(flat) : []), ...night(flat)];

const BY_TOPIC = { night, rent, cost, commute, sun, pets: ownerQuestion("pets"), viewings: ownerQuestion("viewings"), heating: ownerQuestion("heating"), open: openLines };

// The topics a flat with a hard sign is still answered on: none of them is a figure that could win.
const NO_FIGURE = ["pets", "viewings", "heating", "open"];

/**
 * The topics of the question that the page's lines really answer for this flat. Only on these may a sentence of the model
 * give way: on a flat with a hard sign the page says nothing about night, rent, cost, commute or sun, so the model's words
 * about them stand. A question about worries or a verdict is answered with the rent and the night.
 */
export function answeredBy(flat, question) {
  const asked = topicsOf(question), hard = hardSign(flat);
  const topics = (hard ? asked.filter((t) => NO_FIGURE.includes(t)) : asked).filter((topic) => (BY_TOPIC[topic]?.(flat, question) ?? []).length > 0);
  const weighed = hard ? [] : asked.filter((t) => t === "verdict" || t === "worry");
  // The rent counts as answered only where the page has a rent line for this flat (correctness review of 3042900).
  return weighed.length ? [...topics, ...weighed, ...(rentWords(flat) ? ["rent"] : []), "night"] : topics;
}

/**
 * The page's lines about the one open flat, for the topics of the question. A flat with a hard sign gets no figure: its
 * warning stands first already (js/ui/turn.js).
 */
export function flatLines(flat, question, opened) {
  const asked = topicsOf(question);
  const topics = hardSign(flat) ? asked.filter((t) => NO_FIGURE.includes(t)) : asked;
  const lines = topics.flatMap((topic) => BY_TOPIC[topic]?.(flat, question, opened) ?? []);
  if (!hardSign(flat) && (asked.includes("verdict") || asked.includes("worry"))) {
    lines.unshift(asked.includes("verdict") ? "It gives no verdict. What weighs most by its own rules:" : "What weighs most by its own rules:");
    lines.push(...weighs(flat));
  }
  return [...new Set(lines)];
}

// ---- a choice between flats ----
export const WISHES = { quiet: ["night"], commute: ["commute"], sun: ["sun"], cost: ["cost", "rent"], pets: ["pets"] };
/** The one wish the question names, or nothing: with two wishes in it the page's whole ranking answers, not one of them. */
export const wishIn = (question) => {
  const asked = topicsOf(question);
  const named = Object.keys(WISHES).filter((wish) => WISHES[wish].some((topic) => asked.includes(topic)));
  return named.length === 1 ? named[0] : undefined;
};
const FIGURE = {
  quiet: (v) => `${v} dB at the bedroom wall`, commute: (v) => `${v} min to Alexanderplatz`,
  sun: (v) => `${v} h of sun in the bedroom on 21 March`, cost: (v) => `${eur(v)} a month, all in`,
};

/** The pick by one wish among the flats without a hard sign, with the ranking's order for that wish alone. */
export function wishLine(state, wish) {
  if (wish === "pets") {
    const { good } = fair(state);
    return good.length ? `For pets: ${good.map((f) => `${f.name}: ${answered(f, "pets") || listedPets(f)}`).join(" ")}` : "";
  }
  const [{ fact }] = DEMANDS[wish].parts;
  const { good } = fair({ ...state, wants: { [wish]: 1 } });
  const known = good.filter((f) => valueOf(f, fact) !== undefined && (wish !== "quiet" || !ranking({ ...state, wants: { quiet: 1 } }).find((r) => r.id === f.id).noNight));
  const out = good.filter((f) => !known.includes(f));
  // A flat that is not compared for quiet nights although the city has night figures for its house: the page says what it
  // has and what is missing, in the words of that flat's own line (taste review of 9125cfb: "no figure" was not true).
  const half = wish === "quiet" ? out.filter((f) => cityOf(f).noise?.value || f.facts.night_db?.value !== undefined) : [];
  const told = half.map((f) => `${f.name}: ${night(f)[0]}`).join(" ");
  const bare = out.filter((f) => !half.includes(f)).map((f) => f.name);
  const lacks = `${told ? ` Not compared: ${told}` : ""}${bare.length ? ` No figure to compare for ${bare.join(", ")}.` : ""}`;
  const name = { quiet: "quiet nights", commute: "a short commute", sun: "sun in the room", cost: "low monthly cost" }[wish];
  if (!good.length) return "";
  if (!known.length) return told ? `For ${name} this page can pick no flat yet.${lacks}` : `For ${name} this page can pick no flat: no flat without a warning has a figure for it.`;
  const sources = [...new Set(known.map((f) => from(f.facts[fact] ?? {})).filter(Boolean))];
  return `For ${name} by this page's figures: ${known.map((f) => `${f.name} ${FIGURE[wish](valueOf(f, fact))}`).join(", ")}${sources.length === 1 ? sources[0] : ""}.${lacks}`;
}

/** For a question about what is open or odd across the flats. */
export function betweenLines(state, question) {
  const asked = topicsOf(question), good = listed(state).filter((f) => !hardSign(f));
  if (asked.includes("open")) return good.map((f) => `${f.name}: still open: ${stillOpen(f).join(", ") || "none"}.`);
  if (asked.includes("worry")) {
    const clean = good.filter((f) => checkFlat(f)?.signs.length === 0).map((f) => f.name);
    return clean.length ? [`No sign was found for ${clean.join(", ")}. That proves nothing.`] : [];
  }
  return [];
}

// ---- what of the model's words stands ----
const NOT_KNOWN = /\bi (?:do not|don['’]t|cannot|can['’]t) (?:know|tell|determine|check|find|say how)\b|\b(?:is|are) not (?:provided|available|known|given)\b|\bnot yet (?:known|provided)\b/i;
// No choice made, or a request for what the page already has: the page's lines answer these whatever their topic is.
const NO_PICK = /\bi (?:do not|don['’]t|cannot|can['’]t) (?:make a choice|name a pick)\b|(?:^\W*|\b(?:please|could you|can you|would you|you (?:need|have) to|i need you to|if you)\b[^.!?\n]{0,30})\b(?:provide|share|send|give|paste|tell)\b[^.!?\n]{0,40}\b(?:address(?:es)?|listing)\b/i;
/** True for a sentence that the page's own line makes wrong: not known about a topic it answers, or another figure or day. */
// A sentence that warns against paying, transferring or sending an ID or documents: no rule of the page takes it away.
export const WARNS_PAYING = /\b(?:do not|don['’]t|never|nicht|nie|kein\w*)\b[^.!?\n]{0,60}\b(?:pay\w*|transfer\w*|send\w*|wire\w*|money|deposit|id|passport|documents?|bank\w*|iban|card details|kontodaten|überweis\w*|zahl\w*|geld|kaution|ausweis)\b/i;
export function overruled(sentence, question, topics) {
  if (WARNS_PAYING.test(sentence)) return false;
  if (NO_PICK.test(sentence)) return true;
  // "Not known" goes only when the page answers all that the sentence speaks of: "I do not know the noise or whether heating
  // is included" stays while heating is not answered.
  const about = topicsOf(sentence);
  if (NOT_KNOWN.test(sentence) && about.some((t) => topics.includes(t)) && about.every((t) => topics.includes(t))) return true;
  if (topics.includes("rent") && /\bup to\s+(?:€\s?)?[\d.,]+\s*(?:€|euros?)?\s*(?:a month )?above/i.test(sentence)) return true;
  if (topics.includes("sun")) {
    const asked = daysOf(question);
    return Object.entries(DAYS).some(([day, [one]]) => !asked.includes(day) && one.test(sentence));
  }
  return false;
}

const CLAIM = /\b(?:i|we)(?:\s+have|['’]ve)?\s+(?:already\s+|just\s+|now\s+)?(?:sent|contacted|asked|messaged|e-?mailed|booked|reached out|scheduled|forwarded|(?:written|wrote) to|arranged (?:a|the|your) (?:viewing|visit|appointment|meeting|call))\b|\b(?:message|request|question|e-?mail)\b[^.!?\n]{0,30}\b(?:has been|was|is) (?:sent|delivered|forwarded)\b|\b(?:owner|landlord|company|agent)\b[^.!?\n]{0,20}\b(?:has been|was) (?:contacted|asked|informed|notified|messaged)\b|\bich habe\b[^.!?\n]{0,60}\b(?:geschickt|gesendet|gefragt|angefragt|kontaktiert|angeschrieben|gebucht|geschrieben|vereinbart)\b/i;
/** True for a sentence that says somebody was written to, asked or booked. */
export const claimsAction = (sentence) => CLAIM.test(sentence);

// The warning about paying and sending an ID is no part of this list: code never takes it away (security review of fa1b431).
const PARAGRAPH = /^\W*(?:no signs? (?:was|were) found|that proves nothing|i cannot say whether (?:a|the|this) flat is safe|is the flat really on offer)\b[^.!?]{0,20}[.!?]?\W*$/i;
export const isBoilerplate = (sentence) => PARAGRAPH.test(sentence);

/** The reply without the sentences that `drop` takes, line by line. A heading that lost all its lines goes with them. */
export function without(reply, drop) {
  const blocks = reply.split(/\n\s*\n/).map((block) => {
    const lines = block.split("\n");
    const kept = [];
    lines.forEach((line, at) => {
      const parts = line.split(/(?<=[.!?])\s+/), left = parts.filter((s) => !drop(s));
      if (left.length === parts.length) kept.push({ at, words: line });
      // "2. Are cats allowed?" without its sentence is not left as a bare "2."
      else if (left.length && !/^\s*(?:[-*+•>#]+|\d+[.)])\s*$/.test(left.join(" "))) kept.push({ at, words: left.join(" ") });
    });
    // A heading that lost all its lines goes with them. It is the block's first line, ends with no full stop, is no item of
    // a list and no "label: value", and warns against nothing: "Deposit: 3 months of rent" above a line that went stays.
    const [only] = kept;
    const heading = lines.length > 1 && kept.length === 1 && only.at === 0 && !/[.!?]\s*$/.test(only.words) && !WARNS_PAYING.test(only.words)
      && !/^\s*(?:[-*+•>]|\d+[.)])\s/.test(only.words) && !/[:：]\s*\S/.test(only.words);
    return heading ? "" : kept.map(({ words }) => words).join("\n");
  });
  return blocks.filter((block) => block.trim()).join("\n\n");
}
