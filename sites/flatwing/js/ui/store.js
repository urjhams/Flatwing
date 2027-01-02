// The page's state and its actions, as pure functions. No DOM and no network.
// The behaviour is in ../../flows/store.test.mjs.
import { questions, rank, settle } from "../decide.js";
import { settle as settleFact } from "../settle.js";
import { checkListing } from "../fit.js";
import { LABELS } from "../ladder.js";
import { FLATS, monthly } from "../flats.js";
import { grossOnly, ownService, possible, sumOf } from "../cost.js";
import { sunOf } from "../sun.js";
import { nightOf } from "../walls.js";
import { read_reply } from "../reply.js";
import { awayReason, elsewhere, parseAddress, STREET_WORD } from "../berlin.js";
import { forget, holds } from "../world/kept.js";
import { normalise, split, suggest } from "../streets.js";
import { districtsOf } from "./suggest.js";
import { bedroomSide, buildingUntil, houseless, listedStreet, readInput, readLink, thisFlat, typedForm, UNIT_NUMBER } from "../read_input.js";
import { withListing } from "./samples.js";
import { meant } from "./views/all.js";
import { askedOf } from "./views/answers.js";
import { day } from "./views/html.js";
import { listedYear, officialRent } from "../rent_agent.js";
import { isRentFact, RENT_TITLES, rentValue } from "../rent_questions.js";

// For dom.js, which takes nothing from js/world directly.
export { forget, holds };
const LIMIT = 5000;
const CANNOT_OPEN = "I can't open this site. Copy the page and paste it here.";
const TYPED_NO_NUMBER = "There is no house number: type it after the street name.";
const TYPED_NO_STREET = "There is no street and house number: type both, the street first.";
// An address with more words behind it. Only a line that reads as no question and no sentence.
const MORE_WORDS = /^([^\n]*?(?:str\.|straße|strasse|allee|weg|platz|damm|ufer|chaussee|ring|gasse)\s+\d{1,4}(?:\s?[a-z](?!\p{L}))?)(?:\s*,\s*|\s+)(\p{L}[^\n]*?[^\n.!?])$/iu;
const NOTHING = "I can't find an address or a listing in that. Paste an address or the whole listing.";
const NO_ADDRESS = "The city's register does not know this address. Check the street and the number.";
const NOT_FOUND = "I could not find this address in Berlin. Check the street and the number.";
const NO_POSTCODE = "The city's register does not know this street and number under any postcode. Check both.";
const OUTSIDE = "That place is outside Berlin. Flatwing only knows Berlin.";
const NO_NUMBER = "The listing gives no house number, so the house cannot be shown yet: ask the owner for it, or type it if you know it.";
const NO_STREET = "The listing gives no street and house number, so the house cannot be shown yet: ask the owner for them, or type them if you know them.";
const PROJECT = /Neubauprojekt|Neubauvorhaben|\bim Bau\b/i;
// All that the house next door lends (BH-387): the street's figures. Never the house, its floors, sun, noise or rent.
const LENT = ["commute", "shops", "kitas", "parks", "crime"];
/** A refusal names what was understood, so that the visitor sees why. */
const refusal = (read, why) => `I read: ${read}. ${why}`;
/** A short typed text as one line, else only the part that decided. */
const readBack = (typed, part) => (typed.length <= 120 ? typed.replace(/\s*\n\s*/g, ", ").replace(/\s+/g, " ").replace(/\.$/, "") : part);
const CUT = "That text was very long. Only the first 5,000 characters were read.";
export const OFFLINE = "I can't reach the city's register. It needs a connection, or the register does not answer right now.";
const SOURCE = { "district heating": "district", "own gas boiler": "gas" };
// Nobody has said yet that an added flat is on offer.
const gate = (id, says) => ({
  id, owner: "owner",
  options: [{ id: "yes", says: "", sets: { [id]: true } }, { id: "no", says, sets: { [id]: false } }],
});
const GENUINE = gate("genuine", "the owner does not know this listing");
// The heating is not asked for by itself on an added flat, but an answer about it counts.
const HEATING = gate("heating", "the building is not being heated");
const heated = (state, flatId, fact) => (fact !== "heating" ? state : {
  ...state, flats: state.flats.map((f) => (f.id === flatId && !f.closed?.heating && !f.open.some((q) => q.id === "heating") ? { ...f, open: [...f.open, HEATING] } : f)),
});
/** The floor of the flat, 0 for the ground floor: what the visitor said, else what the listing says. Null when nobody did. */
export const floorOf = (flat) => (flat.text ? fieldsOf(flat) : flat.fix)?.floor ?? null;

// The bedroom is a question once the walls are known. A side sets only what may count: no night figure where the street in
// front is not calculated (D-018), no sun before the floor is known (D-021). The question stays also when it sets nothing.
const sideQuestion = (noise, sun) => {
  const sets = (side) => {
    const night_db = nightOf(noise, side), sun_h = sun?.floor == null ? null : sun[side];
    return { ...(night_db != null && { night_db }), ...(sun_h != null && { sun_h }) };
  };
  return {
    id: "side", owner: "owner",
    options: [{ id: "yard", says: "the bedroom faces the yard", sets: sets("yard") }, { id: "street", says: "the bedroom faces the street", sets: sets("street") }],
  };
};

/** The answer about the bedroom that the listing itself gives, or null. It is what the listing says, never checked. */
export function listedSide(flat) {
  const value = flat.text ? bedroomSide(flat.text) : undefined;
  return value ? { value, source: "listing", by: "the listing says", date: "not checked" } : null;
}

/**
 * An added flat whose walls are known now. The noise, the sun and the floor come one after the other: the question gets
 * them all, and an answer that came before them counts from here on. What a side no longer sets is taken back.
 */
function withSide(flat) {
  if (flat.sample) return flat;
  const noise = flat.city?.noise, sun = sunOf(flat, floorOf(flat));
  if (!noise?.value && !sun?.value) return flat;
  // Where the listing names the bedroom's side, its noise and sun count from here on, as a claim anybody's answer replaces.
  const listed = !flat.got?.side && !flat.fix?.wall && listedSide(flat);
  if (listed) flat = { ...flat, got: { ...flat.got, side: listed } };
  const question = sideQuestion(noise?.value, sun?.value), known = flat.closed?.side ?? flat.open.find((q) => q.id === "side");
  if (!listed && JSON.stringify(known) === JSON.stringify(question)) return flat;
  const { quote, ...got } = flat.got?.side ?? {};
  const sets = question.options.find((o) => o.id === got.value)?.sets;
  if (!sets) return { ...flat, open: known ? flat.open.map((q) => (q === known ? question : q)) : [...flat.open, question] };
  const { night_db, sun_h, ...facts } = flat.facts, from = { night_db: noise, sun_h: sun };
  for (const [name, value] of Object.entries(sets)) facts[name] = { source: from[name].source, date: from[name].date, value, by: got.by };
  return { ...flat, got: { ...flat.got, side: got }, open: flat.open.filter((q) => q !== known), closed: { ...flat.closed, side: question }, facts };
}

// A listing's own numbers: the company's number of the flat, and the number of the ad.
// The company's number stands beside a word for the flat (digits alone only where the word says "number" or "WE")
// or on the provider's own line.
const FLAT_NUMBER = [
  /\b(?:[Ww]ohnung|[Ff]lat|[Uu]nit|[Aa]partment|WE)(?: number| no\.)?\s*[:#]?\s*([A-Z]{1,5}-\d{1,8})(?![\w-])/g,
  /\b(?:Wohnungs?[- ]?(?:ID|Nr\.?|[Nn]ummer)|WE(?:[- ]?Nr\.?)?|(?:[Ff]lat|[Uu]nit|[Aa]partment) (?:number|no\.))\s*[:#]?\s*([A-Za-z0-9-]{4,20})(?![\w-])/g,
];
const PROVIDER_LINE = /^[ \t]*(?:Anbieter|Vermieter|Provider)\s*:.*$/gim;
const CODE = /(?<![\w-])[A-Z]{1,5}-\d{1,8}(?![\w-])/g;
const AD_NUMBER = /(?:\b(?:(?:Objekt|Anzeigen|Inserats?|Scout|Online)[- ]?(?:ID|Nr\.?|Nummer)|(?:listing|ad)[- ](?:ID|no\.|number))(?!\p{L})|(?<![\p{L}-])ID(?=\s*[:#]))\s*[:#]?\s*([A-Za-z0-9-]{4,20})(?![\w-])/giu;
// A certificate, a standard, a law or a postcode, not a number of anything.
const NOT_A_NUMBER = /^(?:WBS|DIN|EnEV|KfW|DE)-/i;
// What the answers site takes as a listing number (check_unit), with a digit in it.
export const isNumber = (text) => /^(?=.*\d)[A-Za-z0-9-]{4,20}$/.test(text);

/** D-015: a flat that has an address and nothing else: no listing text, so no owner, no site and no card to ask. */
export const addressOnly = (flat) => Boolean(flat.address || flat.query || flat.coords)
  && !flat.sample && !flat.text && !flat.ref && !flat.adNumber && !flat.company && !flat.otherListing;
/** An owner question about such a flat that nothing has answered: the page has no data on it. */
export const noData = (flat, fact) => addressOnly(flat) && !flat.got?.[fact] && !flat.replies?.some((r) => r.fact === fact);

// An answer card's code (BH-029, BH-032), as typed or inside a pasted listing.
export const CARD_CODE = /^FW-[A-Z0-9]{4}$/;
const LINKS = /\S*(?:https?:\/\/|www\.)\S*|\S+\.[a-z]{2,}\/\S*/gi;

/** The one card code of a pasted listing. Never one from inside a link, and no guess between two. */
export function cardCode(listing) {
  const words = thisFlat(listing).replace(LINKS, " ").toUpperCase().match(/(?<![\w-])FW-[A-Z0-9]{4}(?![\w-])/g);
  const codes = new Set(words);
  return codes.size === 1 ? [...codes][0] : undefined;
}

/** DS-06: the card code of a typed line that is no question, for the open flat. A bare address has no card. */
export const typedCode = (state, line) => (!line.includes("\n") && !asks(line) && state.flats.some((f) => f.id === state.at && !addressOnly(f)) ? cardCode(line) : undefined);

/** ref: what a company is asked by. adNumber: what an answer card belongs to. A portal's number never goes to a company. */
function numbersOf(listing) {
  const text = thisFlat(listing); // not the numbers of the other offers on the page
  const counts = (number) => isNumber(number) && !NOT_A_NUMBER.test(number);
  const link = /https?:\/\/\S+/.exec(text)?.[0];
  const rest = text.replace(AD_NUMBER, " ").replace(/https?:\/\/\S+/g, " ");
  const refs = new Set([
    ...FLAT_NUMBER.flatMap((pattern) => [...rest.matchAll(pattern)].map((m) => m[1])),
    ...(rest.match(PROVIDER_LINE) ?? []).flatMap((line) => line.match(CODE) ?? []),
  ].filter(counts));
  const ref = refs.size === 1 ? [...refs][0] : undefined; // two that cannot be told apart: the page asks
  const adNumber = [...text.matchAll(AD_NUMBER)].map((m) => m[1]).find(counts)
    ?? (link && readLink(link)?.kind === "portal" ? readInput(link).ref : undefined);
  return { ...(ref && { ref }), ...(adNumber && { adNumber }) };
}

/** The number a card is made for, and the number that names the flat to its owner. */
export const cardNumber = (flat) => flat.adNumber ?? flat.ref;
export const messageNumber = (flat) => flat.ref ?? flat.adNumber;

export const createState = () => ({ flats: FLATS.map(withListing), wants: { quiet: 1, sun: 1, commute: 1, cost: 1, bike: 0, late: 0 }, at: null, waiting: null, notice: null, retry: null, take: null, choices: null, twin: null, history: [], next: 1, meant: null, missed: null });

// D-014: the samples are listed only while the visitor has no flat of his own. A sample that is set aside also gives
// up its flat number, so that nothing that asks for every flat of the page can ask about it (ask_all.js).
// state.shown: the next flat number when he asked to see the samples. A newer flat of his sets them aside again.
const own = (state) => state.flats.filter((f) => !f.sample && f.id !== state.waiting); // one still waited for is not his yet
const newer = (state) => (f) => Number(f.id.split("-")[1]) >= (state.shown ?? 0);
function aside(flat, on) {
  if (!flat.sample || on === Boolean(flat.aside)) return flat;
  if (on) return { ...flat, ref: undefined, aside: { ref: flat.ref } };
  const { aside: kept, ...rest } = flat;
  return { ...rest, ref: kept.ref };
}

/** The flats of the list: tabs, ranking, All flats, Ask all, the city and what agents read. */
export const listed = (state) => state.flats.filter((f) => !f.aside);

/** The new state, with the choice the visitor still has to make, if there is one. */
const show = (state, changes) => {
  const next = { ...state, notice: null, retry: null, take: null, meant: null, missed: null, twin: null, ...changes };
  if (next.waiting && !next.flats.some((f) => f.id === next.waiting)) next.waiting = null;
  // "list" is the screen of all flats. If the open flat is gone, the page goes back to the start screen.
  if (next.at !== "list" && !next.flats.some((f) => f.id === next.at)) next.at = null;
  if (next.adding && next.at === null) next.adding = null; // the form lives in the sheet (D-016)
  const his = own(next);
  // A sample that is opened beside flats of his own is shown in the list too.
  if (his.length && next.flats.some((f) => f.sample && f.id === next.at)) next.shown = next.next;
  const gone = his.some(newer(next));
  const flats = next.flats.map((f) => aside(f, gone));
  if (flats.some((f, i) => f !== next.flats[i])) Object.assign(next, { flats, all: null }); // an answer box asked other flats
  // The open flat asks first: another one may still be waiting for its choice.
  const flat = next.flats.find((f) => f.matches && f.id === next.at) ?? next.flats.find((f) => f.matches);
  return { ...next, choices: flat ? { flat: flat.id, matches: flat.matches } : null };
};

/** What somebody else answered counts more than the visitor's own choice of a wall (BH-012): his choice goes, and Undo brings it back. */
function ownWall(flat) {
  if (!flat.fix?.wall || flat.got?.side?.source === "visitor") return flat;
  const { wall, ...fix } = flat.fix;
  return { ...flat, fix };
}

/** A step that Undo can take back. */
const step = (state, changes, added) => show(state, { ...changes, ...(changes.flats && { flats: changes.flats.map(ownWall) }), history: [...state.history, { flats: state.flats, wants: state.wants, added }] });

/**
 * What the listing says, with the visitor's corrections on top. A warm rent moves with a corrected cold rent. One that
 * is lower than what the listing itself names (cost.js) is no month: it goes, and `refused` keeps it for the panel.
 */
function corrected(read, fix, text) {
  const now = { ...read, ...fix };
  if (now.warm === undefined) return now;
  const { warm, ...rest } = now, month = warm + (now.rent && read.rent ? now.rent - read.rent : 0);
  // "Miete inkl. NK: 850 €" beside "Heizkosten: 90 €": a rent with service charges, kept as `gross`.
  const gross = fix?.warm === undefined && now.heat !== undefined && grossOnly(text, read.warm);
  // Its label says what is in the figure, and heating is not named there. Whether the heating figure is in it the page cannot know: no warm rent, both sums (sumOf).
  if (gross && possible(month + now.heat, rest, text)) return { ...rest, gross: month };
  return possible(month, rest, text) ? { ...now, warm: month } : { ...rest, ...(month !== now.rent && { refused: month }) };
}

/** The monthly cost: the listing's warm rent, or the sum of its parts, or else worked out from the cold rent. null: the listing leaves none. */
function costOf(now, text) {
  if (now.warm !== undefined) return now.warm;
  const added = sumOf(now, text);
  if (added) return added.total ?? null; // where the listing is unclear two sums are possible (unclearMonth)
  const source = SOURCE[now.heating];
  if (!now.rent || !now.size || !source) return undefined;
  // Its own service charges never give way to the average (BH-367).
  const own = now.service === undefined ? undefined : ownService(now, text);
  if (now.service !== undefined && own === undefined) return null;
  // Averages that are less than what the listing names: no month, and none where its service charges alone pass both
  // averages, since the heating may then be in them.
  const average = monthly(now.rent, now.size, source);
  if (!possible(average, now, text)) return null;
  return own === undefined ? average : monthly(now.rent, now.size, source, own);
}

export const rawFields = (flat) => corrected(readInput(flat.text).flat, flat.fix, flat.text);
/** The same, with the warm rent a listing gives by its three parts (cost.js): cold rent, service charges and heating are one. */
export function fieldsOf(flat) {
  const fields = rawFields(flat), added = fields.warm === undefined && sumOf(fields, flat.text);
  return added?.total ? { ...fields, warm: added.total } : fields;
}

/** The two sums a month can be where the listing does not say clearly whether heating is in its service charges (cost.js), or undefined. */
export function unclearMonth(flat) {
  if (flat.sample || !flat.text) return undefined;
  const fields = rawFields(flat), added = fields.warm === undefined ? sumOf(fields, flat.text) : undefined;
  return added?.range && added;
}

// A full stop after one of these ends no sentence.
const ABBREVIATION = /(?<![\p{L}\d])(?:\d{1,2}|[a-z]|ca|inkl|incl|zzgl|bzw|ggf|evtl|mtl|max|min|str|tel|nr|approx|usw|dr)\.$/iu;

/**
 * The first 5,000 characters, back to the last end of a sentence or of a line: half a sentence can say the opposite.
 * A line that goes on in a small letter is the same sentence, so no cut is made before it.
 */
function cut(text) {
  const ends = [...text.slice(0, LIMIT + 1).matchAll(/[.!?](?=\s)|\n/g)].filter((m) =>
    m[0] === "\n" ? !/^\s*\p{Ll}/u.test(text.slice(m.index + 1, m.index + 80)) : !ABBREVIATION.test(text.slice(Math.max(0, m.index - 12), m.index + 1)));
  const last = ends.at(-1);
  const end = last ? last.index + (last[0] === "\n" ? 0 : 1) : 0;
  // The replace drops half an emoji left over at the cut.
  return end > 0 ? text.slice(0, end) : text.slice(0, LIMIT).replace(/\p{Cs}$/u, "");
}

// A line goes to the city's register only when it reads like a street: a name, a phone number or a budget does not.
// Without such an ending, only a short name in capitals that was typed by itself.
const NAME = /^\p{Lu}[\p{L}.-]*(?:[\s-](?:\p{Lu}[\p{L}.-]*|der|den|am|an|zu|zum|von)){0,3}$/u;
// A person or a sum of money, however much the rest looks like a street.
const NOT_A_STREET = /(?<![\p{L}-])(?:herrn?|frau|budget)(?![\p{L}-])/iu;
// The register's own names that carry a number ("Straße 160", "Platz des Volksaufstandes von 1953"), and those that
// begin like no German street. The register decides whether there is such a one.
const OWN_NUMBER = /^((?:Straße|Fußweg|Weg|Jagen) )\d{1,4}$|( von )\d{4}$/i;
const OWN_START = /^(?:Rue|Neben|Zu den) /i;
// A name that the street index holds is a street, however unusual it looks. Its keys are worked out once.
const indexed = new WeakMap();
function held(streets, street) {
  if (!streets) return false;
  if (!indexed.has(streets)) indexed.set(streets, new Set(streets.map((s) => s.key)));
  return indexed.get(streets).has(normalise(street));
}
const streetLike = ({ street, plz }, typed, streets) => {
  if (!NOT_A_STREET.test(street) && held(streets, street)) return true;
  const name = street.replace(OWN_NUMBER, "$1$2"); // without that number
  if (NOT_A_STREET.test(name) || /[,:;@€]|\d{3}|\d\s+\d/.test(name) || name.split(" ").length > 6) return false;
  return Boolean(plz || name !== street || OWN_START.test(name) || STREET_WORD.test(name) || (typed && NAME.test(name)));
};

const noteOf = ({ range, left, unit }) => [
  range && `You typed ${range.typed}, so I took ${range.first}.`,
  unit && `You typed ${unit}, so I took the house.`,
  left && `I left out "${left}", the city's register knows the house only.`,
].filter(Boolean).join(" ");

/** A street's name, however it is spelled. */
const bare = (name) => String(name ?? "").toLowerCase().replaceAll("ß", "ss").replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Whether a pasted listing is about the flat at this address: it names no address, or the same one. `at` is its street
 * and house; a listing without one can still name another postcode, or another street (`line`).
 */
function sameHome(flat, at, plz, line) {
  const own = parseAddress(flat.address?.label ?? flat.query ?? "");
  const apart = (a, b) => Boolean(a && b && a !== b);
  if (at) return bare(at.street) === bare(own?.street) && at.number === own.number && at.suffix === own.suffix && !apart(at.plz, own.plz);
  return !apart(plz, own?.plz) && !apart(bare(line && houseless(line)), bare(own?.street));
}

// The plan of 2026-12-25, part A: only a line that IS an address is looked up. These words are how a sentence reads.
// No street of the city's index holds one (flows/plan_a34.test.mjs).
const oneOf = (list) => new RegExp(`(?<![\\p{L}\\p{N}'’-])(?:${list})(?![\\p{L}\\p{N}'’-])`, "iu");
// Somebody speaking or asking. A listing on one line says none of these, unless it is a whole one (below).
const SPEAKS = oneOf("i|i['’]m|my|me|we|add|show|tell|ask|check|compare|find|please|how|what|why|which|ich|mein|meine|wir|mir|mich|bitte|zeig|zeige|füge|prüfe|wie|warum|welche");
// Further words of a sentence. A listing has these too, so they count only where the line names no rent, size or room.
const TALKS = oneOf("hello|hi|hey|you|your|it|is|are|does|do|can|could|will|would|should|when|where|who|look|open|remove|this|that|there|and|or|not|need|want|like|loud|quiet|noise|rent|flat|ist|sind|gibt|was|wann|wo|kann|darf|habe|hat|und|oder|nicht|wohnung|laut|ruhig");

/** Words that stand before a street of the index: "Thoughts regarding Turmstraße 21" is no street's name. */
function spokenBefore(line, streets) {
  const words = (line.length <= 120 && parseAddress(typedForm(line).line)?.street.split(/\s+/)) || [];
  return words.length > 2 && !held(streets, words.join(" ")) && words.some((_, i) => i > 1 && held(streets, words.slice(i).join(" ")));
}

// A question or a command, at the start of the line or inside it.
const COMMANDS = /^(?:(?:please|bitte)\s+)?(?:add|show|tell|ask|check|compare|find|look|open|remove|zeig|zeige|füge|prüfe|frag|frage|vergleiche)(?![\p{L}-])/iu;
const ASKS_INSIDE = oneOf("how (?:loud|quiet|much|far|is)|what (?:is|are|about|do|does)|why|is (?:it|this|that)|(?:can|may|should|do) i|tell me|show me|wie (?:laut|ruhig|weit|ist)|ist (?:es|das|sie)");
const asks = (line) => line.includes("?") || ASKS.test(line) || COMMANDS.test(line) || ASKS_INSIDE.test(line);

// BH-035: one line that asks for money or an ID, with an amount, is a listing's or an owner's words, also without an
// address: the page's own checks read it, so that its warning shows. A question about such a demand is not.
const AMOUNT_SAID = /\d\s?(?:€|EUR(?![\p{L}])|Euro(?![\p{L}]))|(?:€|EUR)\s?\d/iu;
const DEMANDED = ["money_before_viewing", "id_before_viewing"];
// The visitor's own voice ("We can pay ...") is no owner's words, unless the demand is addressed to the reader.
const OWN_VOICE = oneOf("i|i['’]m|we|we['’]re|ich|wir");
const TO_READER = /(?<!\p{L})(?:[Pp]lease|[Bb]itte|[Yy]ou|[Yy]our|Sie|Ihr\p{L}*)(?!\p{L})|(?:^|[.!]\s+)(?:[Ss]end|[Tt]ransfer|[Pp]ay|[Ww]ire)(?!\p{L})/u;
// "We require 500 € before the viewing" is an owner speaking of themselves: the one who says "we" is the one who demands.
const WE_DEMAND = /(?<!\p{L})(?:we|wir)\s+(?:require|need|expect|demand|charge|request|ask for|verlangen|benötigen|brauchen|erwarten|berechnen)(?!\p{L})(?!\s+to\s+(?:pay|send|transfer))/iu;
const stated = (line) => !line.includes("\n") && AMOUNT_SAID.test(line) && !asks(line) && (!OWN_VOICE.test(line) || TO_READER.test(line) || WE_DEMAND.test(line));
const demand = (line) => stated(line) && checkListing({ text: line }).signs.some((s) => DEMANDED.includes(s.check));
// With a flat open such a line is what its owner wrote, also where the words leave it open and the page asks about it.
const told = (line) => {
  if (!stated(line)) return false;
  const { signs, ask } = checkListing({ text: line });
  return [...signs, ...ask].some((s) => DEMANDED.includes(s.check));
};

/** The line is kept at the open flat as a reply the visitor noted, shown where it is marked, and Undo takes it back. */
function noted(state, flat, line) {
  const date = new Date().toISOString().slice(0, 10);
  const next = replied(state, flat.id, undefined, read_reply(line, { flat: flat.id, date, company: flat.company }), date);
  return { ...next, panel: "offer", notice: `I took this as what the owner of ${flat.name} wrote.` };
}

/** `addressed`: the line has an address and a rent or a size. Then it is a listing unless it asks or commands. */
function isSentence(typed, { addressed, listed }, streets) {
  if (typed.includes("\n")) return false;
  const line = typed.replace(UNIT_NUMBER, " ");
  if (addressed) return asks(line);
  return ASKS.test(line) || SPEAKS.test(line) || (!listed && (TALKS.test(line) || spokenBefore(line, streets)));
}

// Two house numbers joined by a word, at the end of the address: "Turmstraße 21 and 23". It is a range, read before the
// sentence test, so that "and" does not make a sentence of it. The first number counts.
const TWO_HOUSES = /^([^\n\d,]*?\p{L}\.?\s*)(\d{1,4}(?:\s?[a-z](?!\p{L}))?)(\s+(?:and|und)\s+(\d{1,4}(?:\s?[a-z](?!\p{L}))?))(?=\s*(?:,|\.?$)|\s+1\d{4}(?!\d))/iu;
function twoHouses(typed, streets) {
  const found = TWO_HOUSES.exec(typed);
  if (!found) return undefined;
  const [all, name, first, more, second] = found;
  const apart = parseInt(second) - parseInt(first);
  if (apart < 0 || apart > 100 || !(STREET_WORD.test(name.trim()) || held(streets, name.trim()))) return undefined;
  return { line: name + first + typed.slice(all.length), range: { typed: first + more, first } };
}

export const NOT_AN_ADDRESS = "I could not read a street and a house number in that. Type both, the street first.";

/** A flat with a listing and no house: the address the visitor typed or chose is looked up for it. */
export function placeAt(state, flatId, typed) {
  const flat = state.flats.find((f) => f.id === flatId);
  if (!flat || flat.sample || flat.address || flat.looking) return state;
  const line = typedForm(String(typed).trim()).line;
  const town = elsewhere(line);
  if (town) return show(state, { notice: awayReason(line, town) });
  const at = parseAddress(line);
  if (!at || !/\p{L}/u.test(at.street)) return show(state, { notice: NOT_AN_ADDRESS });
  const street = `${at.street} ${at.number}${at.suffix || ""}`;
  // What came from next door, and what was said about a house the register lacks, goes with the old address.
  const gone = { unbuilt: undefined, door: undefined, project: undefined, ...(flat.nextDoor && { nextDoor: undefined, city: undefined, facts: flat.facts.monthly_eur ? { monthly_eur: flat.facts.monthly_eur } : {} }) };
  return step(state, { flats: change(state.flats, flatId, () => ({ ...gone, looking: true, offline: undefined, which: undefined, name: street, query: [street, at.plz].filter(Boolean).join(", ") })) });
}

/** "Use number 9 next door for the street" (BH-387): the street's figures come from there, never the house's. */
export function useNextDoor(state, flatId) {
  if (!state.flats.some((f) => f.id === flatId && f.door)) return state;
  return looked(state, everywhere(state, flatId, (f) => [{ ...f, nextDoor: f.door }]));
}

// The form that adds a flat (D-016, views/add.js). state.adding: the field that was last sent, "street" or "text".
const shut = (state) => (state.adding ? { adding: null } : {});
export const openAdd = (state) => show(state, { adding: "street" });
/** Closing the form ends a wait that was started in it: the visitor is back where he was, and nothing is added. */
export const closeAdd = (state) => show(state.adding ? dropWaiting(state) : state, { adding: null });

/**
 * `attach`: the flat that is open. A listing pasted for it fills it where it has only an address (D-015).
 * `join`: the listing was given in the form, so it fills the one flat of this address that has none (D-016).
 * `streets`: the street index, once it is there.
 */
export function addText(state, text, { attach, join, streets } = {}) {
  const long = text.length > LIMIT;
  const kept = long ? cut(text) : text;
  const two = twoHouses(kept.trim(), streets);
  const typed = two?.line ?? kept.trim();
  const bareLink = /^(www\.|[\w-]+(\.[\w-]+)+\/)\S*$/i.test(typed);
  // A short typed line may come in another order or with more in it than the reader of listings takes.
  const form = !bareLink && typed.length <= 120 && !typed.includes("\n") && !ASKS.test(typed) ? typedForm(typed) : { line: typed };
  const district = form.district;
  const read = form.line !== typed && readInput(form.line).place.address ? form : { line: typed };
  const tidied = two ? { ...read, range: two.range } : read;
  const { kind, place, flat: says } = readInput(bareLink ? `https://${typed}` : tidied.line);

  const loose = kind === "text" && !bareLink && !place.address && !place.coords;
  const figures = ["rent", "price", "warm", "size", "rooms"].some((key) => says[key] !== undefined);
  // Two Berlin addresses and nothing decides: the text is a listing, and the page asks which one is the flat.
  const which = place.choices;
  const about = !join && state.flats.find((f) => f.id === attach);
  if (about && loose && !figures && told(typed)) return noted(state, about, typed);
  const demanded = loose && demand(typed);
  const listed = demanded || figures || Boolean(which);
  // A sentence, also one with an address in it, is never looked up, so none reaches the city's register. A listing on
  // one line needs more than one amount and a room count to be taken from a sentence; the form's text field says what it is.
  const amounts = ["rent", "price", "warm", "size", "service", "heat"].filter((key) => says[key] !== undefined).length;
  const whole = listed && (join || (amounts > 1 && says.rooms !== undefined));
  // A listing on one line gives readInput no address of its own, so its parts are looked through for one.
  const addressed = ["rent", "price", "warm", "size"].some((key) => says[key] !== undefined) && (Boolean(place.address)
    || typed.split(/[,;|•]/).some((part) => { const found = parseAddress(part.trim()); return found && streetLike(found, false, streets); }));
  if (kind === "text" && !bareLink && !whole && !demanded && isSentence(typed, { addressed, listed }, streets)) return show(state, { notice: NOTHING });
  const at = place.address && streetLike(place.address, kind === "text" && !listed, streets) ? place.address : undefined;
  // A number over 999 is read as a year in a listing. Typed behind a street, it is a house the register cannot have.
  const big = !listed && !place.address && kind === "text" && !typed.includes("\n") && parseAddress(tidied.line);
  if (big && big.number > 999 && STREET_WORD.test(big.street)) return show(state, { notice: refusal(readBack(typed), NO_ADDRESS) });
  if (place.elsewhere) return show(state, { notice: awayReason(readBack(typed, place.elsewhere), place.elsewhere) });
  if (place.outside && !at) return show(state, { notice: refusal(`the map pin ${place.coords.join(", ")}`, OUTSIDE) });
  if (!at && !listed && !place.coords) {
    const street = kind === "text" && !ASKS.test(typed) ? houseless(typed) : undefined;
    if (street || (street === "" && (place.plz || place.district))) return show(state, { notice: refusal(readBack(typed), street ? TYPED_NO_NUMBER : TYPED_NO_STREET) });
    const link = kind === "listing" || kind === "map" || kind === "unknown";
    const only = bareLink ? `https://${typed}` : typed;
    const portal = link && readLink(only);
    if (portal?.kind === "portal") return show(state, { notice: portal.sentence });
    const more = !link && typed.length <= 120 && !ASKS.test(typed) ? MORE_WORDS.exec(typed) : null;
    if (more) return show(state, { notice: refusal(more[1], `I can't use "${more[2]}", so type only the street and house number.`) });
    const missed = !link && missedIn(typed, tidied.line, { floor: tidied.floor, place: district ?? /\b1[0-4]\d{3}\b/.exec(typed)?.[0] });
    return show(state, { notice: link ? CANNOT_OPEN : noSentence(typed) ? refusal(readBack(typed), NOT_FOUND) : NOTHING, ...(missed && { missed }) });
  }

  // A listing that names a street but no house keeps its flat, and says what is missing.
  const line = listed && !place.address && (place.plz || place.district) ? listedStreet(kept) : undefined;
  // A project that is still being built has no house number yet (BH-391): its page says so, and nothing is refused.
  const project = line && (buildingUntil(kept) || PROJECT.test(kept)) ? houseless(line) : "";
  const missing = line && !project ? refusal(readBack(line, houseless(line)), NO_NUMBER) : null;

  const street = at && `${at.street} ${at.number}${at.suffix || ""}`;
  // A typed address keeps the visitor's own spelling as its name; the register gets the full one.
  const spelled = kind === "text" && !listed ? /^\p{L}[^\d\n,]*\d+\s?[a-z]?(?=,|\s+1\d{4}\b|$)/iu.exec(tidied.line)?.[0] : undefined;
  const cost = costOf(corrected(says, undefined, kept), kept);
  // Without an address of its own a listing is nobody's twin, and between two flats of one address the page does not guess.
  const twins = join && listed && at ? state.flats.filter((f) => addressOnly(f) && sameHome(f, at, place.plz)) : [];
  const twin = twins.length === 1 ? twins[0] : undefined;
  const home = twin ?? (listed && state.flats.find((f) => f.id === attach && addressOnly(f) && sameHome(f, at, place.plz, line)));
  if (home) {
    // A floor the visitor typed with the address gives way to the one the listing names.
    const { floor, ...fix } = home.fix ?? {};
    const filled = {
      ...home, text: kept, rent: says.rent, size: says.size, rooms: says.rooms, ...numbersOf(kept),
      ...(says.floor !== undefined && { fix }),
      facts: { ...home.facts, ...(cost && { monthly_eur: { value: cost } }) },
    };
    const next = step(state, { flats: state.flats.map((f) => (f === home ? withSide(filled) : f)), at: home.id, panel: null, waiting: null, notice: long ? CUT : null, ...shut(state) });
    if (!twin) return next;
    // D-017: a red flat shows no number, so it is named.
    const now = next.flats.find((f) => f.id === home.id);
    const which = hardSign(now) ? now.name : `flat ${ranking(next).findIndex((r) => r.id === home.id) + 1}`;
    const said = `This is the address of ${which}. The listing text was added to it.`;
    return { ...next, notice: long ? `${said} ${CUT}` : said };
  }
  const flat = {
    id: `added-${state.next}`,
    name: (at && spelled) || street || project || place.district || "Pasted listing",
    ...(project && { project }),
    ...(listed ? { text: kept, rent: says.rent, size: says.size, rooms: says.rooms, ...numbersOf(kept) } : {}),
    // What the page still has to ask the city's register: findAddress(query), or addressAt(...coords).
    ...(at ? { looking: true, query: [street, at.plz].filter(Boolean).join(", ") } : listed ? {} : { looking: true, coords: place.coords, rough: place.rough }),
    info: {},
    ...(which && { which }),
    // A typed district, for found(): a listing's own words are not held against the register.
    ...(at && !listed && district && { district }),
    // What was left out of the typed line, said with the house that is found.
    ...(at && !listed && (tidied.range || tidied.left || tidied.unit) && { note: noteOf(tidied) }),
    ...(tidied.floor !== undefined && { fix: { floor: tidied.floor } }),
    facts: cost ? { monthly_eur: { value: cost } } : {},
    open: [GENUINE],
  };
  // The same address again while it is still looked up, after leaving the start: that flat is waited for, not added twice.
  const pending = !listed && state.flats.find((f) => f.looking && !f.text && f.query === flat.query && f.district === flat.district && String(f.coords) === String(flat.coords));
  if (pending) return show(state, { ...everywhere(state, pending.id, (f) => [{ ...f, ...(flat.fix && { fix: flat.fix }) }]), ...(pending.matches ? { at: pending.id, panel: null, waiting: null, ...shut(state) } : { waiting: pending.id }) });
  // A listing has something to show at once. A bare address or a pin waits for the register, and the screen stays.
  const view = listed || !flat.looking ? { at: flat.id, panel: null, waiting: null, ...shut(state) } : { waiting: flat.id };
  return step(state, { flats: [...state.flats, flat], next: state.next + 1, ...view, notice: long ? CUT : missing }, flat.id);
}

// A floor as a visitor types it.
const floorWords = (floor) => (floor === undefined ? "" : floor ? `${floor}. OG` : "EG");

/** A typed line that reads as a street and a number but gave no house: what "Did you mean" starts from. */
function missedIn(typed, line, { floor, place }) {
  const { street, number, suffix } = split(line);
  if (number === null || typed.length > 120 || typed.includes("\n") || ASKS.test(typed) || NOT_A_STREET.test(street) || /[€@:;?]/.test(typed)) return null;
  return { read: readBack(typed), street, house: `${number}${suffix}`, tail: [floorWords(floor), place].filter(Boolean) };
}

/**
 * The close names the street index holds for a line that gave no house: up to three, the closest first, each a button.
 * Nothing is looked up until one is pressed. `streets` is null while the index is not there: the state stays.
 */
export function didYouMean(state, streets) {
  if (!streets || !state.missed) return state;
  const { read, street, house, tail } = state.missed;
  const own = (parseAddress(`${street} 1`)?.street ?? street).toLowerCase();
  const exists = streets.some((s) => s.name.toLowerCase() === own);
  // Where the street is there as typed, only the number is unknown: another name must be one slip away at most.
  // A name that the typed one only begins counts where no more than two letters are missing.
  const short = (s) => s.how === "start" && normalise(s.name).length - normalise(own).length <= 2;
  const close = suggest(`${own} ${house}`, streets, 40).filter((s) => (s.how === "exact" || s.how === "near" || short(s)) && s.name.toLowerCase() !== own && (!exists || (s.how !== "start" && s.distance <= 1)));
  const names = [...new Set(close.map((s) => s.name))].slice(0, 3);
  if (!names.length) return state;
  const meant = names.map((name) => ({
    label: `${name} ${house}`,
    where: streets.filter((s) => s.name === name).length > 1 ? districtsOf(name, streets) : "",
    text: [`${name} ${house}`, ...tail].join(", "),
  }));
  const notice = refusal(read, meant.length === 1 ? `Did you mean ${meant[0].label}?` : "Did you mean one of these?");
  return { ...state, notice, retry: null, take: null, meant };
}

/** A flat that never got an address leaves no trace, also not in Undo. */
function without(state, flatId) {
  const gone = everywhere(state, flatId, () => []);
  return { flats: gone.flats, history: gone.history.filter((s) => s.added !== flatId) };
}

/** A new press while the register is still asked: the newer text takes the place of the one before it. */
export const dropWaiting = (state) => (state.waiting ? looked(state, { ...without(state, state.waiting), waiting: null }) : state);

// How a question begins, in English and in German. "Am" and "An" are left out: they begin street names.
const ASKS = /^(?:can|may|is|are|does|do|will|would|could|should|how|what|when|where|which|who|why|has|have|darf|kann|ist|sind|gibt|hat|haben|wie|was|wann|wo|welche[rsn]?|wer|warum|muss|müssen|dürfen|können|wird)\s+\S/iu;

// Text that is no sentence, such as "asdfgh 999": one or two words of letters that no question and no wish uses, and one
// number. Such a line costs no model call. The list is generous: with one of these words, or in any other shape, the
// text goes to the assistant.
const WORDS = new RegExp(`^(?:${[
  "a an the i me my we our you your it is are am be do does can may must will would should how what why when where which who",
  "not no yes ok or and of to in on at by for from with without near under over up after before than more less most max min",
  "please tell show ask find add compare check rank remove help hi hello thanks hey if any all one two first last best",
  "flat flats room rooms bed bedroom floor floors lift elevator balcony garden park parks yard street side view wg",
  "quiet loud noise noisy night day sun sunny light bright dark warm cold heat heating cheap cost costs rent price euro euros eur month monthly",
  "pet pets cat cats dog dogs child children kid kids kita school shop shops bike safe safety crime commute work train bus tram metro",
  "deposit listing owner address berlin move register far close short long big small new old good bad quietest cheapest",
  "ich du wir mein meine unser der die das den dem ein eine ist sind darf kann wie was wann wo welche wer warum nicht kein ja nein oder und von zu im am an auf bei für mit ohne unter über ab bis nach vor",
  "baujahr kaution nebenkosten bitte frage zeig zeige prüfe vergleiche wohnung zimmer schlafzimmer balkon aufzug stock etage hof straße strasse ruhig laut lärm nacht sonne hell warm kalt heizung miete kaltmiete warmmiete kosten monat",
  "katze katzen hund hunde haustier haustiere kind kinder schule laden fahrrad sicher arbeit kaution anzeige vermieter adresse billig teuer",
].join(" ").split(" ").join("|")})$`, "i");
function noSentence(line) {
  const tokens = line.split(/[\s,]+/).filter(Boolean);
  const numbers = tokens.filter((token) => /^\d{1,3}[a-z]?$/i.test(token)); // a longer one has its own refusals
  const rest = tokens.filter((token) => !numbers.includes(token));
  return numbers.length === 1 && rest.length >= 1 && rest.length <= 2 && rest.every((word) => /^\p{L}+$/u.test(word) && !WORDS.test(word));
}

/**
 * What a typed line does, when it is typed and when it is sent, with a key and without one:
 * "look" (a link, a listing, an address, also a misspelled one: the page reads or looks it up),
 * "page" (a question the page knows, answered by its own code), "assistant" (any other text of two words or more),
 * "word" (one word: the page says that it found nothing in it).
 */
export function routeOf(state, text, streets) {
  const line = text.trim();
  if (typedCode(state, line)) return "look"; // dom.js add() opens the card consent card
  const read = addText(state, text, { attach: state.at, streets });
  // Without the index nobody can tell yet which street a misspelled address means: the page looks, and fetches it.
  if (read.notice !== NOTHING || (read.missed && (!streets || didYouMean(read, streets).meant))) return "look";
  if (!line.includes("\n") && (meant(line) || askedOf(state, line))) return "page";
  return /\s/.test(line) ? "assistant" : "word";
}

export const isQuestion = (state, text, streets) => routeOf(state, text, streets) === "assistant";

/** Change one flat now and in every step Undo can go back to, so that Undo never brings back an old lookup. */
const everywhere = (state, id, change) => {
  const apply = (flats) => flats.flatMap((f) => (f.id === id ? change(f) : [f]));
  return { flats: apply(state.flats), history: state.history.map((s) => ({ ...s, flats: apply(s.flats) })) };
};

// A lookup is not a step of the visitor, so it keeps the sentence that is on the page.
const looked = (state, changes) => show(state, { notice: state.notice, retry: state.retry, take: state.take, meant: state.meant, missed: state.missed, twin: state.twin, ...changes });
// A flat from a map link has no name of its own yet: it gets the house that was found.
const housed = ({ looking, matches, district, note, ...flat }, address) => ({ ...flat, name: flat.coords ? address.label.split(",")[0] : flat.name, address });
// A bare address of a house that is in the list already adds nothing: the page asks first (state.twin, answerTwin).
function settled(state, id, address, view) {
  const flat = state.flats.find((f) => f.id === id);
  const number = (f) => parseAddress(f.query ?? "")?.number; // two typed numbers that differ are two houses
  const here = flat.text ? [] : listed(state).filter((f) => f.id !== id && !f.sample && f.address?.label === address.label && !(flat.query && f.query && number(f) !== number(flat)));
  if (!here.length) return looked(state, { ...everywhere(state, id, (f) => [housed(f, address)]), ...view });
  const { at, panel, adding, ...stay } = view; // nothing opens, and the form stays where the question stands
  return looked(state, { ...without(state, id), ...stay, waiting: state.waiting === id ? null : state.waiting, twin: { flat: housed(flat, address), of: here[0].id } });
}

/** "Is it another flat there?" No opens the flat that is there. Yes adds one, named by its floor where that differs, else by a number. */
export function answerTwin(state, another) {
  if (!state.twin) return state;
  const { flat, of } = state.twin;
  if (!another) return open(state, of);
  const here = listed(state).filter((f) => !f.sample && f.address?.label === flat.address.label);
  const floor = flat.fix?.floor;
  let n = here.length + 1;
  let apart = floor !== undefined && here.every((f) => floorOf(f) !== floor) ? `, ${floorWords(floor)}` : ` (${n})`;
  while (state.flats.some((f) => f.name === `${flat.name}${apart}`)) apart = ` (${++n})`;
  return step(state, { flats: [...state.flats, { ...flat, name: `${flat.name}${apart}` }], at: flat.id, panel: null, waiting: null, ...shut(state) }, flat.id);
}

/**
 * The register has one house, in another district than the one typed: it is not opened. The start screen names it,
 * and takes it in one press (the address with its postcode, and the floor that was typed).
 */
function otherDistrict(state, flat, match) {
  const [house, place] = match.label.split(", ");
  const retry = [house, floorWords(flat.fix?.floor), place.slice(0, 5)].filter(Boolean).join(", ");
  const notice = `I found ${house} in ${place}, not in ${flat.district}. Take it, or type the address again.`;
  const view = state.waiting !== flat.id ? {} : state.adding ? { waiting: null } : { at: null, panel: null, waiting: null };
  return looked(state, { ...without(state, flat.id), ...view, notice, retry, take: match.label });
}

export function found(state, flatId, answered, { nextDoor } = {}) {
  const flat = state.flats.find((f) => f.id === flatId);
  if (!flat) return state; // removed while the register was answering
  // The visitor still waits for this flat: now there is something to show, so it opens.
  const view = state.waiting === flatId ? { at: flatId, panel: null, waiting: null, ...shut(state) } : {};
  // The typed postcode, where the register has the address under another one (berlin.js). With a district that does not
  // fit either, two things are wrong, so nothing is guessed: the page says it does not know the address.
  const moved = answered[0]?.asked;
  const elsewhere = moved && flat.district && !answered.some((m) => m.district === flat.district || m.borough === flat.district);
  const matches = elsewhere ? [] : answered.map(({ asked, ...m }) => m);
  // A typed district narrows the houses to those in it. It may name the locality or the borough; the locality wins.
  const local = flat.district ? matches.filter((m) => m.district === flat.district) : [];
  const fit = local.length || !flat.district ? local : matches.filter((m) => m.borough === flat.district);
  const astray = flat.district && matches.length === 1 && !fit.length;
  // A flat that holds a listing is never removed for it (pasted while the register was asked): it gets the house, said.
  if (astray && !flat.text) return otherDistrict(state, flat, matches[0]);
  const houses = fit.length ? fit : matches;
  // The note stands on the flat that opens now, never on a screen the visitor went to.
  const said = flat.note && view.at && { notice: houses.length === 1 ? `${houses[0].label}: ${flat.note}` : flat.note };
  const right = houses.length === 1 ? `The register has it under ${/\b\d{5}\b/.exec(houses[0].label)?.[0]}.` : `The register does not have it under ${moved}, so choose the house.`;
  const corrected = moved && (view.at || state.at === flatId) && { notice: [refusal(flat.query, right), flat.note].filter(Boolean).join(" ") };
  const [house, place] = astray ? matches[0].label.split(", ") : [];
  const kept = astray && { notice: [`I found ${house} in ${place}, not in ${flat.district}. The listing text stays with it.`, flat.note].filter(Boolean).join(" "), retry: null, take: null };
  if (houses.length === 1) return settled(state, flatId, houses[0], { ...view, ...said, ...corrected, ...kept });
  // In the form the choice is made there, under the sentence, so the wait goes on until it is (views/add.js).
  if (houses.length) return looked(state, { ...everywhere(state, flatId, (f) => [{ ...f, matches: houses }]), ...(state.adding ? {} : view), ...said, ...corrected });
  // A listing's house that the register does not have (BH-387, BH-392): the flat keeps its facts and opens, and its
  // page says so. `door`: the register's neighbour, offered for the street.
  // Without a neighbour and without a date in the listing nothing points at a new house: the refusal below stands.
  if (flat.text && flat.query && (nextDoor || listedYear(flat.text) || fieldsOf(flat).ready)) return looked(state, { ...everywhere(state, flatId, ({ looking, ...f }) => [{ ...f, unbuilt: true, ...(nextDoor && { door: nextDoor }) }]), ...view });
  const read = flat.query ?? `the map pin ${flat.coords.join(", ")}`;
  // A pasted listing stays without its address. A bare address that does not exist goes.
  if (flat.text) return looked(state, { ...everywhere(state, flatId, ({ looking, ...f }) => [f]), notice: refusal(read, NO_ADDRESS) });
  const [, retry, plz] = /^(.*), (1\d{4})$/.exec(flat.query ?? "") ?? [];
  // The register was already asked without the postcode (berlin.js). Trying that again helps only where it did find
  // houses, in another district than the typed one: without the postcode, the page names them.
  const again = plz && answered.length;
  const why = again ? `The city's register does not know this address with the postcode ${plz}. Check the street and the number, or try it without the postcode.` : plz ? NO_POSTCODE : NO_ADDRESS;
  const missed = flat.query && missedIn(flat.query, flat.query.replace(/, 1\d{4}$/, ""), { floor: flat.fix?.floor, place: flat.district ?? plz });
  // Without the postcode, a typed district still counts.
  return looked(state, { ...without(state, flatId), ...(state.waiting === flatId && { waiting: null }), notice: refusal(read, why), retry: again ? [retry, flat.district].filter(Boolean).join(", ") : null, missed: missed || null });
}

/**
 * The register could not be asked. A flat the visitor still waits for is not added, and the page says why. A bare
 * address the visitor went away from is not kept either. Any other flat stops looking and says why itself.
 */
export const failed = (state, flatId) => {
  const asked = state.flats.find((f) => f.id === flatId);
  if (!asked) return state;
  // retry true: the box still holds what was typed, so "Try again" sends it once more.
  if (state.waiting === flatId) return looked(state, { ...without(state, flatId), waiting: null, notice: OFFLINE, retry: true });
  if (!asked.text && state.at !== flatId) return looked(state, without(state, flatId));
  return looked(state, everywhere(state, flatId, ({ looking, ...flat }) => [{ ...flat, offline: true }]));
};

/** The figures of the city that the ranking reads. One without a value is left out, never guessed. */
function factsOf({ commute, shops, kitas, school, crime }) {
  const years = crime?.area?.value?.years;
  const latest = years && years[Math.max(...Object.keys(years))];
  const facts = [
    ["commute_min", commute?.value?.minutes, commute], ["supermarket_m", shops?.value?.[0]?.metres, shops],
    ["kitas_500m", kitas?.value, kitas], ["school_m", school?.value?.metres, school],
    ["street_robbery", latest?.["Straßenraub, Handtaschen-raub"], crime?.area], ["break_ins", latest?.["Wohnraumeinbruch"], crime?.area], ["bike_theft", latest?.["Fahrraddiebstahl"], crime?.area],
  ];
  return Object.fromEntries(facts.filter(([, value]) => value != null).map(([key, value, from]) => [key, { value, source: from.source, date: from.date }]));
}

/** "9" of the neighbour's "Gartenstraße 9, 10115 Mitte". */
export const doorNumber = (door) => /\s(\d+\s?[a-z]?)(?=,|$)/i.exec(door.label)?.[1] ?? "";
const from = (figure, words) => (figure?.source ? { ...figure, source: `${figure.source}, ${words}` } : figure);
// The safety figure is { area, berlin }: each has its own source.
const lent = (city, door) => {
  const words = `from number ${doorNumber(door)} next door`;
  return Object.fromEntries(Object.entries(city).filter(([key]) => LENT.includes(key))
    .map(([key, figure]) => [key, key === "crime" && figure ? { ...figure, area: from(figure.area, words) } : from(figure, words)]));
};

/** What the city said about an added flat (contract "City figure"), as it comes in. `asking`: more is on its way. `read`: the day on which all of it was read. */
export const learned = (state, flatId, city, asking, read) =>
  looked(state, everywhere(state, flatId, (flat) => {
    const all = { ...flat.city, ...(flat.nextDoor ? lent(city, flat.nextDoor) : city) };
    return [withSide({ ...flat, city: all, asking, ...(read && { read }), facts: { ...flat.facts, ...factsOf(all) } })];
  }));

/**
 * What another tab of this page changed (remember.js). flats: the new and the newer ones by their id. gone: the ids of those
 * it removed. wants: the wishes it changed. It is no step of this tab: every step that Undo can go back to gets it too, so
 * that Undo here never takes back what was done there.
 */
export function fromElsewhere(state, { flats, gone, wants }) {
  const fresh = [...flats.values()].filter((f) => !state.flats.some((mine) => mine.id === f.id));
  const apply = (all) => [...all.filter((f) => !gone.has(f.id)).map((f) => flats.get(f.id) ?? f), ...fresh.filter((f) => !all.some((had) => had.id === f.id))];
  const history = state.history.filter((s) => !gone.has(s.added)).map((s) => ({ ...s, flats: apply(s.flats), wants: { ...s.wants, ...wants } }));
  return looked(state, { flats: apply(state.flats), wants: { ...state.wants, ...wants }, history, ...(gone.has(state.at) && { at: "list", panel: null }) });
}

export function choose(state, matchId) {
  // The choice that stands in the form is about the flat that is waited for, and opens it.
  const asked = state.adding && state.flats.find((f) => f.id === state.waiting && f.matches);
  const match = (asked ? asked.matches : state.choices?.matches)?.find((m) => m.id === matchId);
  if (!match) return state;
  return asked ? settled(state, asked.id, match, { at: asked.id, panel: null, waiting: null, adding: null }) : settled(state, state.choices.flat, match);
}

// Going somewhere else ends the wait: the answer of the register no longer moves the visitor.
// "samples" is not a flat: it is the button on All flats that shows the samples, or hides them again.
export const open = (state, flatId) => (flatId === "samples"
  ? show(state, { notice: state.notice, shown: state.flats.some((f) => f.aside) ? state.next : 0 })
  : show(state, { at: flatId, panel: null, waiting: null, ...shut(state) }));

export const openPanel = (state, panel) => show(state, { panel, ...shut(state) });

export const openFit = (state) => openPanel(state, "offer");

// The heat plan's word for the main source of a block. One it cannot place is not compared.
const HEAT = { gas: /gas/i, district: /fern/i, oil: /öl|\boil\b/i, electric: /strom|elektr/i };
const fuelOf = (words = "") => {
  const hits = Object.keys(HEAT).filter((fuel) => HEAT[fuel].test(words));
  return hits.length === 1 ? hits[0] : undefined;
};

// A city figure is { value, source, date } (contract "City figure"); checkListing wants the dates beside the values.
const houseOf = ({ house, heat } = {}) => ({ floors: house?.value?.floors, floors_date: house?.date, heating: fuelOf(heat?.value?.main), heating_date: heat?.date });
const rentOf = ({ value, date } = {}) => value && { ...value, nearby_date: date, index_date: date };

/** The listing, the replies and the answers about this flat against the city and the words (fit.js), or null without any. */
// ponytail: kept per flat object. A flat is never changed in place (every step makes a new one), and the ranking asks
// for the same check many times in one redraw.
const checks = new WeakMap();
export function checkFlat(flat) {
  if (!flat.text && !flat.replies?.length && !flat.otherListing) return null;
  if (!checks.has(flat)) checks.set(flat, checkNow(flat));
  return checks.get(flat);
}
function checkNow(flat) {
  const check = checkListing({
    text: flat.text ?? "", flat: flat.text ? fieldsOf(flat) : { ...flat.fix }, house: houseOf(flat.city), rent: rentOf(flat.city?.rent) ?? officialRent(flat),
    dismissed: flat.dismissed, confirmed: flat.confirmed,
    company: flat.company, replies: flat.replies?.map((r) => r.words), card: flat.otherListing && { otherListing: true },
  });
  // The sign from an answer shows the date of that answer (SPEC section 3).
  return { ...check, signs: check.signs.map((s) => (s.check === "other_listing" ? { ...s, date: flat.otherListing } : s)) };
}

/** A step that changes one flat. */
const stepFlat = (state, flatId, change) => step(state, { flats: state.flats.map((f) => (f.id === flatId ? change(f) : f)) });

// "That is not what it says" and "No" take a sign or a question away; "Yes" makes a question a sign.
export const dismiss = (state, flatId, id) => stepFlat(state, flatId, (f) => ({ ...f, dismissed: [...(f.dismissed ?? []), id] }));
export const confirm = (state, flatId, id) => stepFlat(state, flatId, (f) => ({ ...f, confirmed: [...(f.confirmed ?? []), id] }));

/** A number as people type it: 1,150 and 1.150 are thousands, 78,5 is a decimal, with or without € or m². */
function typedNumber(text) {
  const t = text.replace(/€|EUR|m²|qm|\s/gi, "");
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replaceAll(",", ""));
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replaceAll(".", "").replace(",", "."));
  return /^\d+([.,]\d{1,2})?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
}

/** A field the visitor corrected. An empty value means the listing does not say; anything but a number changes nothing. */
export function correct(state, flatId, field, value) {
  const typed = String(value).trim();
  const figure = typed ? typedNumber(typed) : undefined;
  if (Number.isNaN(figure)) return state;
  return stepFlat(state, flatId, (flat) => {
    const fix = { ...flat.fix, [field]: figure };
    const read = readInput(flat.text).flat;
    const now = corrected(read, fix, flat.text);
    const { monthly_eur, ...facts } = flat.facts;
    // Where the heating does not say what it costs, a known month moves with the cold rent.
    const before = { ...read, ...flat.fix };
    const own = costOf(now, flat.text), moved = own === undefined && monthly_eur && now.rent && before.rent ? monthly_eur.value + now.rent - before.rent : undefined;
    const cost = own ?? (moved !== undefined && possible(moved, now, flat.text) ? moved : undefined);
    return withSide({ ...flat, fix, rent: now.rent, size: now.size, rooms: now.rooms, facts: cost ? { ...facts, monthly_eur: { value: cost } } : facts });
  });
}

/** The answer to "Which floor?" (D-021): 0 is the ground floor. A flat with only an address has no listing to correct. */
export function setFloor(state, flatId, floor) {
  const flat = state.flats.find((f) => f.id === flatId);
  if (!flat || flat.sample || !Number.isInteger(floor) || floor < 0 || floor === floorOf(flat)) return state;
  return flat.text ? correct(state, flatId, "floor", floor) : stepFlat(state, flatId, (f) => withSide({ ...f, fix: { ...f.fix, floor } }));
}

/** The visitor may say which wall is his: nobody else has answered it. What an owner, a site or a card said stays (BH-012). */
export const picksWall = (flat) => !flat.sample && ["visitor", "plan", "listing", undefined].includes(flat.got?.side?.source);

/** The wall the visitor says is his, "street" or "yard" (D-019): it is the bedroom side from then on. The same one again takes it back. */
export function setWall(state, flatId, wall) {
  const flat = state.flats.find((f) => f.id === flatId);
  if (!flat || !picksWall(flat) || !["street", "yard"].includes(wall)) return state;
  return stepFlat(state, flatId, (f) => {
    const { side: held, ...got } = f.got ?? {}, { side: question, ...closed } = f.closed ?? {}, { wall: before, ...fix } = f.fix ?? {};
    const { night_db, sun_h, ...facts } = f.facts;
    const open = { ...f, fix, got, closed, facts, open: question ? [question, ...f.open] : f.open };
    if (before === wall) return withSide(open); // the listing's word, where it has one, stands again
    // The question is made anew with the answer in place, so the facts get their source and date.
    return withSide({ ...open, fix: { ...fix, wall }, got: { ...got, side: { value: wall, source: "visitor", by: "you", date: new Date().toISOString().slice(0, 10) } }, open: open.open.filter((q) => q.id !== "side") });
  });
}

export const setWeight = (state, demand, weight) => step(state, { wants: { ...state.wants, [demand]: weight } });

export const removeFlat = (state, flatId) => step(state, { flats: state.flats.filter((f) => f.id !== flatId) });

// The side is kept with it: two walls can have the same figure, so it cannot be read back from the noise.
export const answer = (state, flatId, answers, by) => step(state, { flats: settle(state.flats, flatId, answers, by).map((f) => (f.id === flatId && answers.side ? { ...f, side: answers.side } : f)) });

// The ladder of a dashed button. state.card is what the open one shows; it keeps the demands it was opened with.
const demands = (state) => JSON.stringify(state.wants);
export const openAsk = (state, card) => show(state, { panel: "ask", ...shut(state), card: { ...card, flat: state.at, wants: demands(state) } });
export const onCard = (state, changes) => show(state, { notice: state.notice, card: { ...state.card, ...changes } });
/** The panel of one question at one flat, where a reply that an agent brought is asked about. */
export const openReply = (state, flat, fact) => (state.panel === "ask" && state.card?.flat === flat && state.card.fact === fact && state.at === flat ? state
  : show(state, { at: flat, panel: "ask", card: { flat, fact, wants: demands(state) } }));
export const cardIsStale = (state) => state.card.wants !== demands(state);
/** BH-015: the demands changed while the card was open, so the question is shown again before anything is sent. */
export const askAgain = (state) => show(state, { card: { ...state.card, wants: demands(state) }, notice: "Your demands changed, so nothing was sent. Here is the question again." });

const change = (flats, flatId, more) => flats.map((f) => (f.id === flatId ? { ...f, ...more(f) } : f));

/** What the owner's site said (ladder.js climb), as one step that Undo can take back. */
export function siteSaid(state, flatId, fact, { answer, company }) {
  if (!state.flats.some((f) => f.id === flatId) || !(answer || company)) return state;
  const { flats } = answer ? settleFact(state, { ...answer, flat: flatId, fact }) : state;
  return step(state, { flats: company ? change(flats, flatId, () => ({ company })) : flats });
}

// An answer card (CONTRACTS check_unit): its key, the fact of the page and the codes it may give.
const CARD = { side: ["side", ["yard", "street"]], cats: ["pets", ["yes", "no"]], offer: ["genuine", ["yes", "no"]], heat: ["heating", ["yes", "no"]] };
/** Whether a card's code is one that the contract allows. */
const allowed = (key, codes, value) => (isRentFact(key) ? rentValue(key, value) !== null : codes.includes(value));
for (const fact of ["built", "furnished", "exception"]) CARD[fact] = [fact, []];

// An answer of a card in words, for the sentence where the card loses.
const SAID = {
  side: { yard: "yard side", street: "street side" }, cats: { yes: "cats allowed", no: "no cats" },
  offer: { yes: "still on offer", no: "not on offer" }, heat: { yes: "the heating works", no: "the heating does not work" },
};

// A company answers about pets in its own words. A card's "cats: yes" agrees only with words that allow them and
// refuse nothing, its "no cats" only with a bare refusal. Words that cannot be told apart this way are said to differ.
const PETS = "(?:cats?|pets?|animals?|Katzen?|Haustiere?|Haustierhaltung|Tiere|Tierhaltung)";
const BANNED = "(?:forbidden|prohibited|banned|verboten|untersagt)";
const NOT_ALLOWED = `(?:no ${PETS}(?: (?:are )?(?:allowed|permitted))?|keine ${PETS}(?: (?:erlaubt|gestattet))?|${PETS} (?:(?:are|is|sind|ist) )?(?:(?:not|nicht) (?:allowed|permitted|erlaubt|gestattet)|${BANNED}))`;
const REFUSAL = new RegExp(`^\\s*(?:(?:no|nein)(?:[,.]?\\s*(?:sorry|leider(?: nicht)?))?|(?:(?:no|nein)[,.]\\s*)?${NOT_ALLOWED})[\\s.!]*$`, "i");
const REFUSING = new RegExp(`\\b(?:no|not|nein|kein\\w*|nicht|never|only|nur|${BANNED})\\b|n['’]t\\b`, "i");
const PET = new RegExp(`\\b${PETS}\\b`, "i");
const ALLOWING = /\b(?:allowed|permitted|welcome|fine|ok|okay|erlaubt|gestattet|willkommen|may (?:bring|keep))\b/i;
const allows = (words) => !REFUSING.test(words) && (/^\s*(?:yes|ja)[\s.!]*$/i.test(words) || (PET.test(words) && ALLOWING.test(words)));
const agrees = (key, words, value) => key === "cats" && !SAID[key]?.[words]
  && (value === "yes" ? allows(words) : REFUSAL.test(words));

// The same after "Marzahn:", for the one line about a trial card, the most telling answer first.
const TOLD = { heat: SAID.heat, offer: SAID.offer, side: { yard: "the bedroom faces the yard", street: "the bedroom faces the street" }, cats: SAID.cats };
/** One answer of a trial card in words, also one about the rent. */
function trialTold(key, value) {
  if (!isRentFact(key)) return TOLD[key][value];
  if (key === "built") return `the house was built in ${value}`;
  const words = RENT_TITLES[key][1][value], small = words[0].toLowerCase() + words.slice(1);
  if (key === "furnished") return small;
  return value === "none" ? "no exception to the rent cap" : `an exception to the rent cap (${small})`;
}

/** Where the flat stands now, if an answer moved it. */
export function placeNow(before, after, flatId) {
  const place = (state) => ranking(state).findIndex((r) => r.id === flatId);
  const now = place(after), order = ranking(after);
  if (now === place(before)) return "Its place did not change.";
  if (now === order.length - 1) return "It is now last.";
  return order[now].out ? "It is now ruled out." : now ? `It is now number ${now + 1}.` : "It is now first.";
}

/** What a trial card did, in one line, and the question whose answer the page shows then. */
function trialSaid(before, after, flatId, answers) {
  const { name, got } = after.flats.find((f) => f.id === flatId);
  const taken = [...Object.keys(TOLD), "built", "furnished", "exception"].filter((key) => answers[key] && got?.[CARD[key][0]]?.source === "trial" && got[CARD[key][0]].value === answers[key]);
  if (!taken.length) return { said: "The trial card changed nothing: an answer that counts more is already here." };
  return { said: `${name}: ${taken.map((key) => trialTold(key, answers[key])).join(", ")}, says a trial card. ${placeNow(before, after, flatId)}`, fact: CARD[taken[0]][0] };
}

/** BH-012: the company's own site outranks a card. The card's answer is kept, and said beside the one that stands. */
function outranked(flat, key, fact, value) {
  const held = flat.got?.[fact];
  if (held?.source !== "site" || held.value === value || agrees(key, held.value, value)) return null;
  const site = held.by ? `${held.by}'s site` : "The company's site";
  return `The card says: ${SAID[key]?.[value] ?? value}. ${site} said ${SAID[key]?.[held.value] ?? `“${held.value}”`} on ${day(held.date)}, and that stands.`;
}

/**
 * What the answers site said about a typed code, as one step that Undo can take back. A typed code is a message.
 * `said` is the sentence for the visitor where there is nothing to take. A trial card ("Try it as the owner") keeps its
 * own label everywhere, and `said` tells what it did; `fact` is then the question it answered.
 */
export function cardSaid(state, flatId, reply, date) {
  if (!state.flats.some((f) => f.id === flatId)) return { state, said: null };
  // BH-032: the sign under "Really on offer?" (fit_city.js answerSigns).
  if (reply.other_listing) return { state: step(state, { flats: change(state.flats, flatId, () => ({ otherListing: date })) }), said: "This code belongs to another listing. The text may be copied." };
  if (!reply.known) return { state, said: "No card for this code and listing number, so no answers. You can ask with the message below." };
  // The code belongs to this listing: the sign of an earlier, wrong code goes.
  const wrong = state.flats.some((f) => f.id === flatId && f.otherListing);
  const cleared = wrong ? { ...state, flats: change(state.flats, flatId, () => ({ otherListing: undefined })) } : state;
  const answers = Object.entries(CARD).filter(([key, [, codes]]) => allowed(key, codes, reply.answers[key]));
  if (!answers.length) return { state: wrong ? step(state, { flats: cleared.flats }) : state, said: "The card has no answer to these questions." };
  const from = reply.trial === true ? { source: "trial", by: LABELS.trial } : { source: "message", by: "answer card" };
  const { flats } = answers.reduce((now, [key, [fact]]) => settleFact(heated(now, flatId, fact), { flat: flatId, fact, value: reply.answers[key], ...from, date: reply.as_of }), cleared);
  const flat = flats.find((f) => f.id === flatId);
  const lost = answers.map(([key, [fact]]) => outranked(flat, key, fact, reply.answers[key])).filter(Boolean);
  const next = step(state, { flats });
  if (from.source !== "trial") return { state: next, said: lost.join(" ") || null };
  const { said, fact } = trialSaid(state, next, flatId, Object.fromEntries(answers.map(([key]) => [key, reply.answers[key]])));
  return { state: next, said: [said, ...lost].join(" "), ...(fact && { fact }) };
}

/** The listing number the visitor typed, for a listing that names none. */
export const listingNumber = (state, flatId, adNumber) => stepFlat(state, flatId, (f) => ({ ...f, adNumber, numberTyped: true }));

// The registration guide after the choice (views/after.js).
export const onAfter = (state, after) => show(state, { notice: state.notice, after });

// "Check this address with the landlords desk" (views/fit.js): the six city-owned companies, as the desk names them. "in
// Stadt und Land" is no company, so that name counts only in capitals or with the word that follows it.
const CITY_OWNED = [
  ["degewo", /(?<![\p{L}\d])degewo(?![\p{L}\d])/iu], ["GESOBAU", /(?<![\p{L}\d])gesobau(?![\p{L}\d])/iu], ["Gewobag", /(?<![\p{L}\d])gewobag(?![\p{L}\d])/iu],
  ["HOWOGE", /(?<![\p{L}\d])howoge(?![\p{L}\d])/iu], ["STADT UND LAND", /STADT UND LAND|Stadt und Land Wohnbauten|stadtundland/u], ["WBM", /(?<![\p{L}\d])WBM(?![\p{L}\d])|(?<![\p{L}\d])wbm\.de/u],
];
// A link, an e-mail address or a bare domain. It is text here and at the desk: nothing opens it.
const CONTACTS = /https?:\/\/[^\s<>"]+|(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}\p{L}{2,24}|(?<![\p{L}\p{N}.@-])(?:[\p{L}\p{N}-]{1,63}\.){1,8}(?:de|com|net|org|info|eu|io|berlin|example|online|shop|site|xyz|biz|app|immo|homes|me|co)(?![\p{L}\p{N}-])(?:\/[^\s<>"]*)?/giu;
const DESK_MOST = 300; // what the desk reads (CONTRACTS, "Landlords desk")

/** The addresses of a listing or of a pasted reply that names one of the six: [{ company, value }], at most three. */
export function deskOffers(flat) {
  const texts = [flat.text ? thisFlat(flat.text) : "", ...(flat.replies ?? []).map((r) => r.words)];
  const all = texts.flatMap((text) => {
    // The name the text gives counts before one that only an address holds: that one can be false.
    const of = (words) => CITY_OWNED.find(([, named]) => named.test(words))?.[0];
    const company = of(text.replace(CONTACTS, " ")) ?? of(text);
    return company ? [...text.matchAll(CONTACTS)].map(([found]) => ({ company, value: found.replace(/[.,;:!?)\]'’”]+$/u, "") })).filter(({ value }) => value.length <= DESK_MOST) : [];
  });
  return [...new Map(all.map((one) => [`${one.company} ${one.value}`, one])).values()].slice(0, 3);
}
/** state.desk: { flat, company, value, sending, said, reply }, what the panel shows about the desk. */
export const onDesk = (state, desk) => show(desk.reply ? deskSaid(state, desk.flat, desk.value, desk.reply) : state, { notice: state.notice, desk });
/** What the desk answered about an address of a flat, kept beside the panel: the flat's headline rests on it (views/fit.js). */
export const deskSaid = (state, flat, value, { answer }) => ({ ...state, doubts: { ...state.doubts, [flat]: { ...state.doubts?.[flat], [value]: answer } } });

// One question for all flats. state.all: { id, fact, fixed, cards, notes, sending, flight } (views/all.js).
// sending: the domains still asked. flight: { at, to, back }, what the birds are drawn from.
export const onAll = (state, changes) => show(state, { notice: state.notice, all: { ...state.all, ...changes } });

/** What one partner said about its flats. The replies to one press are one step that Undo can take back. */
export function partnerSaid(state, fact, answers, companies, press) {
  const flats = new Set([...answers, ...companies].map((said) => said.flat));
  const next = [...flats].reduce((now, id) => siteSaid(now, id, fact, { answer: answers.find((a) => a.flat === id), company: companies.find((c) => c.flat === id) }), state);
  if (next === state) return state;
  if (press !== undefined && state.history.at(-1)?.press === press) return { ...next, history: state.history };
  return { ...next, history: [...state.history, { ...next.history[state.history.length], press }] };
}

/** A pasted reply (reply.js). Its words are kept, also where settle() leaves a stronger answer as it is. */
export function replied(state, flatId, fact, read, date) {
  // Its signs and questions are read from the words each time (checkFlat), so a dismissal reaches every screen.
  if (!read.settle && !read.signs.length && !read.ask.length) return state;
  const { flats } = read.settle ? settleFact(heated(state, flatId, fact), read.settle) : state;
  const reply = { fact, words: read.quote, clear: Boolean(read.settle), date };
  // The same words, kept unread for their warning and read now, stand once.
  const others = (f) => (f.replies ?? []).filter((r) => r.clear || r.fact !== fact || r.words !== reply.words);
  return step(state, { flats: change(flats, flatId, (f) => ({ replies: [...others(f), reply] })) });
}

export function undo(state) {
  const last = state.history.at(-1);
  if (!last) return state;
  // The panel of a press that is taken back goes too: its rows would say that no site answered.
  // A newer press has its own panel and cards, which stay.
  const panel = last.press === undefined || state.all?.id !== last.press ? {} : { all: null };
  // Only "Start over" takes the plans and the waiting questions away, so only its Undo puts them back.
  const cleared = last.cleared && { plans: { ...last.plans, ...state.plans }, put: [...(last.put ?? []), ...(state.put ?? [])] };
  return show(state, { flats: last.flats, wants: last.wants, history: state.history.slice(0, -1), ...cleared, ...panel, ...(state.card?.told && { card: { ...state.card, told: false, said: null } }) });
}

// "Start over" clears this comparison in one step that Undo takes back completely. It is not "Forget everything": the yes
// to remembering stands. The counter goes on, so a late answer from the register cannot land on a newer flat.
// It also empties what the browser kept of the houses around looked-up addresses. Nothing waits for that.
export function startOver(state) {
  forget();
  const fresh = { ...createState(), next: state.next, ...(state.keep && { keep: state.keep }) };
  const { flats, wants, plans, put, history } = state;
  const own = flats.some((f) => !f.sample);
  // A second press with nothing new keeps the step of the first one.
  if (history.at(-1)?.cleared && !own) return { ...fresh, history };
  const something = own || history.length || put?.length || Object.keys(plans ?? {}).length || Object.entries(fresh.wants).some(([key, weight]) => wants[key] !== weight);
  return { ...fresh, history: something ? [...history, { flats, wants, plans, put, cleared: true }] : [] };
}

/**
 * A flat that comes back from the browser's storage (js/keep.js), which holds only the names of its questions, open and
 * closed. The questions themselves are made here, so that nothing in the storage can say what an answer sets.
 */
export function withQuestions({ open, closed = [], ...flat }) {
  const noise = flat.city?.noise?.value, sun = sunOf(flat, floorOf(flat))?.value;
  const all = { genuine: GENUINE, heating: HEATING, ...((noise || sun) && { side: sideQuestion(noise, sun) }) };
  const known = (ids) => ids.filter((id) => Object.hasOwn(all, id));
  return { info: {}, ...flat, open: known(open).map((id) => all[id]), ...(closed.length && { closed: Object.fromEntries(known(closed).map((id) => [id, all[id]])) }) };
}

/** A flat its listed company does not know (SPEC section 3): a hard sign, and the flat goes last. */
export const goesLast = (flat) => flat.company?.knows === false && Boolean(checkFlat(flat)?.last);

/** The ask panel of "Really on offer?" shows that this flat's company does not know it: the warning and the floor of its listing check stay. */
export const showsRefusal = ({ panel, card }, flat) => panel === "ask" && card?.flat === flat.id && card.fact === "genuine" && goesLast(flat);

/** A red warning (D-017): the flat is never first, never praised and never one to go and see. */
export const hardSign = (flat) => checkFlat(flat)?.level === "hard";

/** Flats without a hard sign, then with one (D-017), then those a wish rules out, and last those their company does not know. */
export function ranking(state) {
  const flats = listed(state);
  const byId = new Map(flats.map((f) => [f.id, f]));
  const group = (r) => (goesLast(byId.get(r.id)) ? 3 : r.out ? 2 : hardSign(byId.get(r.id)) ? 1 : 0);
  return rank(flats, state.wants).sort((a, b) => group(a) - group(b));
}

/** The questions about a flat that somebody can still be asked. The listing's word about the bedroom answers none. */
export const stillAsked = (flat) => (flat.got?.side?.source === "listing" && flat.closed?.side ? [{ ...flat.closed.side, said: true }, ...flat.open] : flat.open);

/**
 * The questions that can still change the first place (decide.js). A yes by message or card to "Really on offer?"
 * stays a claim, so nothing more can be asked: it is checked at the flat. A flat with a hard sign cannot be first.
 */
export function openQuestions(state) {
  const claimed = (f) => f.got?.genuine?.value === "yes";
  const flats = listed(state).filter((f) => !hardSign(f)).map((f) => ({ ...f, open: stillAsked(f) })).map((f) => (claimed(f) ? { ...f, open: f.open.filter((q) => q.id !== "genuine") } : f));
  return questions(flats, state.wants);
}

/** What GUTHMANN's asking rents of a flat show: { card, sending, said, rents }. It is no step, so Undo leaves it (ui/rent_desk.js). */
export const onRents = (state, id, change) => ({ ...state, rents: { ...state.rents, [id]: { ...state.rents?.[id], ...change } } });
