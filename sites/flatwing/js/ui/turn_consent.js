// What one question of the visitor may ask for (D-029): at most one consent card, none after a no, none for a fact the
// page knows, and, where the question has topics, none for a fact outside them unless it names that fact itself. The visitor's verbs of asking are never read. It holds only while a turn of the assistant runs (js/ui/turn.js):
// buttons of the page and outside agents are not counted. The behaviour is in ../../flows/consent_loop.test.mjs.
import { flatLines, topicsOf } from "./answer_first.js";
import { floorOf, listed, listedSide } from "./store.js";
import { saidLine } from "../who_said.js";
import { listedSays, rentMissing, rentOf } from "../rent_agent.js";
import { climb } from "../ladder.js";
import { directory } from "../directory.js";

// The tools whose card asks or records something. After a card the model is not offered them again in that turn.
const ASKING = /^website_(?:ask_|rent_ask|rent_note|note_reply|check_landlord_contact|get_landlord_facts)/;

let turn = null; // { question, card, refused, heard, held, and what js/ui/turn.js notes of the guide's turn }

export function beginTurn(question, at) {
  turn = { question, at, card: null, steps: new Set(), refused: false, heard: false, held: "" };
}
export const endTurn = () => void (turn = null);
/** The turn that runs, or null: its question, and the notes of js/ui/turn.js and of the card of a partner. */
export const turnNotes = () => turn;
export const refused = () => Boolean(turn?.refused);
/** The guide has answered and the page's own hand-over runs: its answer is not to be thrown away (js/ui/turn.js). */
export const handingOver = () => Boolean(turn?.answer);
/** A partner's network answered in this turn: from here on no action of ours changes or sends anything (js/ui/turn.js). */
export const heardPartner = () => void (turn && (turn.heard = true));
export const partnerHeard = () => Boolean(turn?.heard);
/** A partner's request was held: its reason. No partner is tried again in this turn, so none is reworded and retried. */
export const holdBack = (why) => void (turn && (turn.held = why));
export const heldBack = () => turn?.held ?? "";
/** A card of this turn was shown, so the visitor has answered it: a yes or a no. */
export const carded = () => Boolean(turn?.card);
export const refuse = () => void (turn && (turn.refused = true));

/**
 * Take the one card of this question; false where it is gone. `site` names a source that needs two cards, one to find
 * its tools and one to call one (`phase`): both count as one, and each is shown once. The card of a note of the
 * visitor's own words is a card like the others.
 */
export function claimCard({ site, phase } = {}) {
  if (!turn) return true;
  const step = phase === "discover" ? "discover" : "call";
  if (turn.refused || (turn.card && (turn.card !== site || turn.steps.has(step)))) return false;
  turn.card = site ?? true;
  if (site) turn.steps.add(step);
  return true;
}
/** No card was shown after all. */
export const releaseCard = () => void (turn && (turn.card = null));

/** The request without the tools that would show another card. Another source's tools go once its call card is shown. */
export function withoutAsking(request) {
  if (!turn?.card && !turn?.refused) return request;
  const spent = turn.refused || turn.card === true || turn.steps.has("call");
  const asks = (name) => ASKING.test(name) || (spent && name?.startsWith("mcp_"));
  return { ...request, tools: request.tools?.filter((tool) => !asks(tool.function?.name)) };
}

// ---- whose flat a partner's network may be asked about ----
/**
 * True where the open flat, or on All flats one of the flats, is let by the company of the checked list that `which`
 * picks, as the ladder names a flat's company (js/ladder.js). Its network gets the question alone and cannot know this.
 */
export async function letBy(state, which) {
  const flats = state?.flats ?? [], open = flats.find((flat) => flat.id === state.at), owners = await directory.list();
  for (const flat of open ? [open] : listed({ flats })) {
    if (flat.company?.knows === false) continue;
    const { consent } = await climb({ ref: flat.ref || "?" }, "pets", { owners, listing: flat.text });
    if (owners.some((line) => line.domain === consent?.domain && which(line))) return true;
  }
  return false;
}

// ---- what may leave in a free question to a partner's network ----
// Nothing of the wording is read: no list of budget or ranking words holds against another way to say it. A request is
// held for what it carries: a figure, an "@" or another flat of the visitor.
const MOST_REQUEST = 300;
// Three digits or more, also where a dot, a comma, a space, a slash or any dash joins them: a sum, a phone number.
const FIGURE = /\p{Nd}(?:[.,\s/\p{Pd}\u{2212}]*\p{Nd}){2}/u;
/** An address as it is compared: its words and number alone, one spelling of street. */
const spelled = (text) => ` ${String(text).toLowerCase().replace(/ß/g, "ss").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/(?:strasse|str)\b/g, "str").trim()} `;
/** The street and house number of a flat, in each form the page holds it. */
const streetsOf = (flat) => [flat.name, flat.query, flat.address?.label, ...(flat.text?.match(/[^\n,;|]*\d+\s?[a-z]?(?=\s*,?\s*1\d{4}\b)/giu) ?? [])]
  .map((one) => /\p{L}{3}[^\d,(]*?\d+\s?[a-z]?(?![\p{L}\d])/iu.exec(String(one ?? ""))?.[0]).filter(Boolean);
const refsOf = (flat) => [flat.ref, flat.adNumber, flat.aside?.ref, flat.aside?.adNumber].filter(Boolean).map(String);
const postcodesOf = (flat) => [
  ...(`${flat.query ?? ""} ${flat.address?.label ?? ""} ${flat.address?.plz ?? ""}`.match(/(?<!\d)1\d{4}(?!\d)/g) ?? []),
  ...(flat.text?.match(/(?<![\d.,])1\d{4}(?=[ \t]+\p{Lu})/gu) ?? []),
];
/** The request without the open flat's own reference, address and postcode: their digits are no figure of the visitor. */
function withoutOwn(request, flat) {
  if (!flat) return request;
  return [...streetsOf(flat), ...refsOf(flat), ...postcodesOf(flat)].reduce((text, own) => {
    const parts = (own.toLowerCase().replace(/ß/g, "ss").match(/\p{L}+|\p{Nd}+/gu) ?? []).map((part) => part.replace(/(?:strasse|str)$/, "(?:strasse|str)"));
    return parts.length ? text.replace(new RegExp(`(?<![\\p{L}\\p{Nd}])${parts.join("[\\s.,\\p{Pd}]{0,3}")}(?![\\p{L}\\p{Nd}])`, "gu"), "|") : text;
  }, request.toLowerCase().replace(/ß/g, "ss"));
}
/** The names, streets and references a flat is known by, as they are compared. A street counts without its number. */
const knownAs = (flat) => [flat.name, ...streetsOf(flat)].flatMap((one) => [one, String(one ?? "").replace(/\s*\d+\s?[a-z]?$/i, "")])
  .concat(refsOf(flat).flatMap((ref) => [ref, ref.replace(/[^\p{L}\p{N}]/gu, "")]))
  .map(spelled).filter((one) => one.length > 4);

const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** The page as it was asked about: a read of the model may open another flat in its turn, which is not "this flat". */
export const asAsked = (state) => state && { ...state, at: turn?.at ?? state.at };

/** Why this request of the model stays here, or "". The lead's rule; code checks it, not the model. */
export function keptBack(request = "", state) {
  const flats = state?.flats ?? [], open = flats.find((flat) => flat.id === state.at);
  // The flat's number that the page puts in front (js/ui/turn.js) does not count against the limit.
  const about = open?.ref ? `About flat ${open.ref}: ` : "";
  if (request.length - (request.startsWith(about) ? about.length : 0) > MOST_REQUEST) return `was longer than ${MOST_REQUEST} characters`;
  // Digits of any width are digits, and a character that cannot be seen splits nothing.
  const text = request.normalize("NFKC").replace(UNSEEN, "");
  if (text.includes("@")) return "held an @";
  const said = spelled(text);
  const own = new Set(open ? knownAs(open) : []);
  const other = flats.some((flat) => flat !== open && knownAs(flat).some((one) => !own.has(one) && (said.includes(one) || said.includes(`${one.trimEnd()}s `))));
  if (other) return "held an address of another flat";
  if (FIGURE.test(withoutOwn(text, open))) return "held a number";
  // The card does not show such a character and the kit sends it: it can encode anything.
  return request.search(UNSEEN) < 0 ? "" : "held a character that cannot be seen";
}

// ---- what the page knows of a flat ----
// A viewing date or time in the listing's own words. Only the date and the time are passed on, never the line.
const NO_DATE = /absprache|vereinbarung|anfrage|arrangement|agreement|on request|by appointment|(?<!\p{L})(?:keine|no viewing|nicht möglich)(?!\p{L})/iu;
const MONTH = "(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|January|February|March|May|June|July|October|December|Jan|Feb|Mär|Mar|Apr|Jun|Jul|Aug|Sept?|Okt|Oct|Nov|Dez|Dec)(?!\\p{L})\\.?";
const WHEN = new RegExp("(?<![\\p{L}\\d.,])(?:" + [
  "(?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonnabend|Sonntag)s?(?!\\p{L})",
  "(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?(?!\\p{L})",
  "[0-3]?\\d\\.(?:0?[1-9]|1[0-2])\\.(?:\\d{4}|\\d{2})?",
  "[0-3]?\\d(?:\\.|st|nd|rd|th)?\\s*" + MONTH,
  MONTH + "\\s*[0-3]?\\d(?:st|nd|rd|th)?(?!\\d)",
  "(?:[01]?\\d|2[0-3])(?:[:.][0-5]\\d)?\\s*(?:Uhr|[ap]\\.?m\\.?)(?!\\p{L})",
  "(?:[01]?\\d|2[0-3]):[0-5]\\d",
].join("|") + ")", "iu");

// A date is the viewing's only where it stands right after the word for the viewing, and its sentence speaks of nothing
// else a date could belong to: moving in, a deadline, papers or money. Where it is unsure, the date is not known.
const TIED = new RegExp("(?:\\p{L}*besichtigung(?:en|s?termine?)?|(?<!\\p{L})(?:viewings?(?:[ -](?:date|day|appointment|time)s?)?|open (?:house|day)))(?!\\p{L})" +
  "[ \\t]*[:–-]?[ \\t]*(?:(?:is|ist|findet)[ \\t]+)?(?:(?:am|on|at|den|der)[ \\t]+)?", "iu");
const BETWEEN_DATES = /^(?:\s*[,–-]\s*|\s+(?:(?:um|at|den|the|von)\s+)?)/u;
const OTHER_DATE = /(?<!\p{L})(?:ab|bis|frei|from|until|by)(?!\p{L})|einzug|bezug|beginn|unterlagen|dokument|kaution|miete|überweis|zahl|send|schick|deposit|rent|move|available|verfügbar|entfällt|abgesagt|cancel|(?<!\p{L})kein/iu;

function viewingDate(text = "") {
  // A label alone and its value on the next line are one line.
  const joined = text.normalize("NFC").replace(/((?:besichtigung(?:stermin)?|viewing|open (?:house|day))[ \t]*:?)[ \t]*\n/giu, "$1 ");
  // The point of "7. Januar" ends no sentence.
  for (const sentence of joined.split(/\n|[;|•]|(?<=\p{L}{3}[.!?])\s+/u)) {
    const tied = TIED.exec(sentence);
    if (!tied || NO_DATE.test(sentence) || OTHER_DATE.test(sentence)) continue;
    const found = [];
    let rest = sentence.slice(tied.index + tied[0].length);
    for (let next; (next = WHEN.exec(rest)) && next.index === 0; rest = rest.slice(next[0].length).replace(BETWEEN_DATES, "")) found.push(next[0].trim());
    if (found.length) return found.join(", ");
  }
  return "";
}

/** What the page knows of one fact of a flat, with who said it, or "" where it does not know it. */
function knownSays(flat, fact) {
  const got = flat.got?.[fact];
  if (got) {
    // Another site's free words stay in the page's panel: its line stands here, as the page words it.
    const own = ["pets", "viewings", "heating"].includes(fact) && got.source !== "listing";
    return own ? flatLines(flat, fact)[0] : `${fact}: ${got.value} (${saidLine(got)}).`;
  }
  if (fact === "side") {
    const side = listedSide(flat);
    return side ? `Bedroom side: ${side.value} (${saidLine(side)}).` : "";
  }
  if (fact === "floor") {
    const floor = floorOf(flat);
    return floor === null ? "" : `Floor: ${floor} (${flat.text ? "from the listing" : "as typed in"}).`;
  }
  if (fact === "viewings") {
    const date = viewingDate(flat.text);
    return date && `The listing names a viewing: ${date} (the listing says, not checked).`;
  }
  // The page's own reading of the listing: a plain yes or no. "By arrangement" or an unclear line is no known fact.
  if (fact === "pets") {
    const line = flatLines(flat, "pets")[0] ?? "";
    return /^The listing says (?:yes|no) to pets/.test(line) ? line : "";
  }
  if (fact === "built") {
    const listed = listedSays(flat);
    if (listed) return listed;
    return rentOf(flat).kind === "ok" && !rentMissing(flat).some((one) => one.what === "year built") ? "The rent check has the year built it needs, from the city's figures." : "";
  }
  return "";
}

/** For one question to all flats where some know the fact already: the ids of the others, which alone are asked. */
export function onlyUnknown(action, { fact } = {}, state) {
  if (!turn || action !== "ask_all") return null;
  const flats = listed(state), unknown = flats.filter((flat) => !knownSays(flat, fact));
  return unknown.length === flats.length ? null : unknown.map((flat) => flat.id);
}

// Words for a child that the topics do not have. For this gate they ask what "kids" asks: a child is no pet.
const CHILD = /(?<!\p{L})(?:bab(?:y|ys|ies)|toddlers?|newborns?|infants?|sons?|daughters?|twins|strollers?|prams?|kleinkind(?:er|ern)?|säugling(?:e|en)?|sohn(?:es)?|söhnen?|tochter|töchtern?|zwilling(?:e|en)?|kinderw[aä]gen)(?!\p{L})/iu;
// An animal named by its kind or breed. It is no topic of the page, and it names the pets question.
const ANIMAL = /(?<!\p{L})(?:\p{L}*(?:hunde?|katzen?|kater)|welpen?|pupp(?:y|ies)|kittens?|mops|pugs?|dackel|dachshunds?|\p{L}*retrievers?|labradors?|\p{L}*bull?dogg?e?s?|shepherds?|\p{L}*(?:pudel|terrier|spaniel|pinscher)s?|poodles?|beagles?|chihuahuas?|huskys?|huskies|corgis?|collies?|dalmati(?:an|ner)s?|rottweilers?|dobermann?s?|boxers?|hamsters?|kaninchen|hasen?|rabbits?|bunn(?:y|ies)|meerschwein\p{L}*|guinea pigs?|parrots?|papagei\p{L}*|wellensittiche?|budgies?|birds?|vogel|vögel|fish|fische?|aquarium|snakes?|schlangen?|turtles?|schildkröten?|ferrets?|frettchen|rats?|ratten?|iguanas?|axolotls?|animals?|maine[ -]coons?|ragdolls?|siamese|british shorthairs?|sphynx|greyhounds?|whippets?|vizslas?|malinois|pomeranians?|hedgehogs?|geckos?|gerbils?)(?!\p{L})/iu;
const topicsAsked = (question) => [...topicsOf(question), ...(CHILD.test(question) ? ["kitas"] : [])];

// A question that names the fact itself is about it, whatever else it speaks of: "can we see it with the kids" asks about
// a viewing. These are words for the thing asked about, not for the asking.
const NAMES = {
  pets: ANIMAL,
  viewings: /(?<!\p{L})(?:viewings?|(?:view|visit|see|look at|look around)\s+(?:it|(?:the|this)\s+(?:flat|apartment|place|room))|have a look|look around|come\s+(?:and|to)\s+(?:see|look|have)|(?:come|drop)\s+(?:by|round|over)|when can (?:i|we) come)(?!\p{L})|besichtig|anzu(?:sehen|schauen|gucken)|(?<!\p{L})(?:ansehen|anschauen|angucken|vorbeikommen|vorbeischauen)(?!\p{L})/iu,
  genuine: /(?<!\p{L})(?:still\s+(?:free|available|vacant|to (?:be had|rent|let)|on (?:the market|offer))|already\s+(?:taken|rented|let|gone)|noch\s+(?:frei|zu haben|verfügbar|zu vermieten)|(?:schon|bereits)\s+(?:vergeben|vermietet|weg))(?!\p{L})/iu,
  heating: /(?<!\p{L})(?:gas(?!\s+stations?)|heating|heated|radiators?|boiler|beheizt|heizt|heiz(?:ung|kosten)\p{L}*)(?!\p{L})/iu,
  side: /(?<!\p{L})(?:bedroom|schlafzimmer\p{L}*|courtyard|(?:hinter|innen)?hof|yard|street side|straßenseite)(?!\p{L})/iu,
  furnished: /(?<!\p{L})(?:(?:un)?furnished|(?:un)?möbliert\p{L}*|furniture|möbel)(?!\p{L})/iu,
};

// The topics (js/ui/answer_first.js) a question may have and still be about this fact.
const ABOUT = { pets: ["pets"], side: ["night"], genuine: ["open"], viewings: ["viewings"], heating: ["heating"] };

/** Why this question of the model is not put to the visitor, or null. */
export function needless(action, { flat: id, fact, what } = {}, state) {
  if (!turn || !["ask_owner", "ask_all", "rent_ask"].includes(action)) return null;
  const asked = fact ?? what;
  const flats = action === "ask_all" ? listed(state) : state.flats.filter((flat) => flat.id === id);
  const known = flats.map((flat) => [flat, knownSays(flat, asked)]);
  if (flats.length && known.every(([, says]) => says)) {
    return `The page knows this already, so nobody is asked. ${known.map(([flat, says]) => `${flat.name}: ${says}`).join(" ")} Answer with this.`;
  }
  if (NAMES[asked]?.test(turn.question)) return null;
  // A question with no topic leaves the choice to the model. One with topics is about them and nothing else.
  const topics = topicsAsked(turn.question), about = action === "rent_ask" ? ["rent", "cost"] : (ABOUT[asked] ?? []);
  return topics.length && !about.some((topic) => topics.includes(topic)) ? "The visitor's question is not about this. Answer what was asked." : null;
}
