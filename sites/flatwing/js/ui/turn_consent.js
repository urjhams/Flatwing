// What one question of the visitor may ask for (D-029): at most one consent card, none after a no, none for a fact the
// page knows, and, where the question has topics, none for a fact outside them unless it names that fact itself. The visitor's verbs of asking are never read. It holds only while a turn of the assistant runs (js/ui/turn.js):
// buttons of the page and outside agents are not counted. The behaviour is in ../../flows/consent_loop.test.mjs.
import { flatLines, topicsOf } from "./answer_first.js";
import { floorOf, listed, listedSide } from "./store.js";
import { saidLine } from "../who_said.js";
import { listedSays, rentMissing, rentOf } from "../rent_agent.js";

// The tools whose card asks or records something. After a card the model is not offered them again in that turn.
const ASKING = /^website_(?:ask_|rent_ask|rent_note|note_reply|check_landlord_contact|get_landlord_facts)/;

let turn = null; // { question, card, refused }

export function beginTurn(question) {
  turn = { question, card: null, steps: new Set(), refused: false, heard: false };
}
export const endTurn = () => void (turn = null);
export const refused = () => Boolean(turn?.refused);
/** A partner's network answered in this turn: from here on no action of ours changes or sends anything (js/ui/turn.js). */
export const heardPartner = () => void (turn && (turn.heard = true));
export const partnerHeard = () => Boolean(turn?.heard);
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

// ---- what may leave in a free question to a partner's network ----
const MOST_REQUEST = 300;
// A budget said without the word: a sentence of the visitor about their own money, with a sum.
const OWN = /(?<!\p{L})(?:i|we|my|our|ich|wir|mein\p{L}*|unser\p{L}*)(?!\p{L})/iu;
const SUM = /(?:€|(?<!\p{L})(?:eur|euros?))\s?\d|\d\s?(?:€|(?:eur|euros?)(?!\p{L}))/iu;
const MOST = /(?<!\p{L})(?:limit|max|maximum|maximal|höchstens)(?!\p{L})/iu;
const MEANS = /(?<!\p{L})(?:(?:i|we|ich|wir) (?:(?:only|just|nur) )?(?:have|earn|make|habe|haben|verdiene|verdienen) (?:(?:only|just|about|around|nur|etwa) )*(?:€|eur )?\d[\d.,]*\s?(?:€|eur)|(?:i|we) (?:(?:only|just) )?(?:want|wish|would like) (?:(?:only|just) )?to (?:pay|spend)(?!\p{L}))/iu;
// A figure that is the listing's own, as in "the deposit of 890 €", says nothing of the visitor's money.
const THEIRS = /(?<!\p{L})(?:the|die|der) (?:deposit|rent|kaution|miete) (?:of|von) (?:€ ?|eur )?\d[\d.,]*(?: ?(?:€|euros?|eur))?/giu;
const FOR_ME = /(?<!\p{L})(?:for (?:me|us)|für (?:mich|uns))(?!\p{L})/iu;
// Income with no currency named, their own pay, or "at most" before or after a figure.
const INCOME = /(?<!\p{L})(?:my|our|mein\p{L}*|unser\p{L}*) (?:\p{L}+ )?(?:income|salary|einkommen|gehalt)(?!\p{L})/iu;
const PAY = /(?<!\p{L})(?:i|we|ich|wir) (?:\p{L}+ )?(?:make|earn|verdiene|verdienen) (?:\p{L}+ )?\d[.,]?\d{2}/iu;
const AT_MOST = /(?<!\p{L})(?:at most|the most)(?!\p{L})/iu;
// Their order of the flats, in a sentence about themselves.
const PLACED = /(?<!\p{L})(?:number (?:one|two|three) (?:on|for) |(?:first|second|third) place|(?:on|top of) (?:my|our) list|(?:i|we) (?:like|love|prefer) [^.?!]{0,40}(?<!\p{L})best)(?!\p{L})/iu;
const sentences = (request) => request.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
const ownMoney = {
  test: (request) => sentences(request).some((one) => INCOME.test(one) || PAY.test(one) ||
    (OWN.test(one) || FOR_ME.test(one)) && (SUM.test(one.replace(THEIRS, "")) || SUM.test(one) && (MOST.test(one) || MEANS.test(one) || AT_MOST.test(one)))),
};
const ownOrder = { test: (request) => sentences(request).some((one) => (OWN.test(one) || FOR_ME.test(one)) && PLACED.test(one)) };
const HELD_BUDGET = "spoke of your budget, which stays here";
const HELD = [
  ["held an email address, which stays here", /[^\s@]+@[^\s@]+\.\p{L}{2,}/u],
  ["held a phone number, which stays here", /(?<![\p{L}\d.,-])(?:\+|\(?0)(?:[\s\/()–-]{0,3}\d){7,}/u],
  [HELD_BUDGET, ownMoney],
  [HELD_BUDGET, /budget|\b(?:i|we) (?:can|could) (?:only |just )?(?:pay|afford|spend)\b|\b(?:can|could) (?:i|we) afford\b|\b(?:ich|wir) (?:kann|können)\b[^.?!]*\b(?:zahlen|leisten|ausgeben)\b/i],
  ["spoke of your ranking, which stays here", ownOrder],
  ["spoke of your ranking, which stays here", /\brank(?:ed|ing)?\b|\b(?:my|our) (?:\w+ )?(?:choice|pick|favou?rite)\b|\brang(?:folge|liste)\b|\berste wahl\b/i],
];
/** An address as it is compared: its words and number alone, one spelling of street. */
const spelled = (text) => ` ${String(text).toLowerCase().replace(/ß/g, "ss").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/(?:strasse|str)\b/g, "str").trim()} `;
/** The street and house number of a flat, in each form the page holds it. */
const streetsOf = (flat) => [flat.name, flat.query, ...(flat.text?.match(/[^\n,;|]*\d+\s?[a-z]?(?=\s*,?\s*1\d{4}\b)/giu) ?? [])]
  .map((one) => /\p{L}{3}[^\d,(]*?\d+\s?[a-z]?(?![\p{L}\d])/iu.exec(String(one ?? ""))?.[0]).filter(Boolean).map(spelled);

/** Why this request of the model stays here, in the visitor's words, or "". The order's list; code checks it, not the model. */
export function keptBack(request = "", state) {
  if (request.length > MOST_REQUEST) return `was longer than ${MOST_REQUEST} characters`;
  const held = HELD.find(([, what]) => what.test(request));
  if (held) return held[0];
  const flats = state?.flats ?? [], open = flats.find((flat) => flat.id === state.at), said = spelled(request);
  const own = new Set(open ? streetsOf(open) : []);
  // With no flat open a question may be about any one of them, and about one alone.
  const others = new Set(flats.filter((flat) => flat !== open).flatMap(streetsOf).filter((street) => !own.has(street) && said.includes(street)));
  return others.size > (open ? 0 : 1) ? "held the address of another flat, which stays here" : "";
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
