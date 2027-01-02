// The rent check for one flat of the page: what is known and from whom, the engine's result (rent.js), and every sentence
// the page, the assistant and other sites say about it. Code writes all figures: the model of the agent rent_checker
// repeats these sentences, and guardFigures() takes out each one of its own that holds another figure. No DOM.
import { exceptions, outOfScope, rentCheck, whatChanged } from "./rent.js";
import { AGES_SOURCE, blockAges, builtOf, PLACES_SOURCE, TOO_SLOW, UNREACHED, wohnlageOf } from "./rent_sources.js";
import { LABELS } from "./ladder.js";
import { isBuiltYear, isRentFact } from "./rent_questions.js";
import { readyDate, thisFlat } from "./read_input.js";
import { day } from "./ui/views/html.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";
import { SAMPLE_RENT } from "../data/baked/sample_rent.js";

export const LAST_LINE = "A reason to ask, never legal advice or a verdict.";

// ---- what is known ----
/** The two figures of the city that the check needs, as promises: keys of flat.city. */
export const rentFacts = (address, get) => ({ place: wohnlageOf(address, { get }), ages: builtOf(address, { get }) });
const samples = new Map(Object.entries(SAMPLE_RENT).map(([id, { place, counts }]) => [id, {
  place: { value: place, source: PLACES_SOURCE, date: "2026" }, ages: { value: blockAges(counts), source: AGES_SOURCE, date: "2015-12-31" },
}]));
export const cityOf = (flat) => (flat.sample ? samples.get(flat.id) : flat.city) ?? {};

// A year in a listing is the house's year only where the listing says it of the house: on a line that is only
// "Baujahr: 1912" (its year may stand on the next line), or in a phrase that begins with the house. A year of the kitchen,
// the heating or a renovation is none, so no word for equipment or work may stand in the same clause.
const WORK = /k(?:ü|ue)che|heiz|therme|kessel|bad(?!en)|b(?:ä|ae)der|fenster|dach|aufz(?:u|ü)g|fahrstuhl|sani|moderni|renovi|erneuer|(?:um|aus|an)(?:ge)?bau|kitchen|heating|heater|boiler|bath|window|roof|lift|elevator|renovat|refurbish|replac|rebuil|exten/iu;
const ONLY = /^(?:Baujahr|Year built)\s*:?\s*(\d{4})[.,]?$/iu, LABEL = /^(?:Baujahr|Year built)\s*:?$/iu;
// "Heizung" or "Letzte Modernisierung:" alone on the line before: the year below it is of that.
const HEADING = /^(?:(?:Einbau)?küche|Heizung|Therme|Bad|Badezimmer|Fenster|Dach|Aufzug|Kitchen|Heating|Boiler|Bathroom|Windows|Roof|Lift)$|:$/iu;
const BUILDING = "(?:Wohn|Miets)?(?:haus|gebäude)", AFTER = "(?=$|\\s*[,()]|\\s+(?:and|und|by|von|with|mit)\\s)";
const PHRASES = [
  `Baujahr (?:des )?(?:Wohn|Miets)?(?:haus(?:es)?|gebäudes?)\\s*:?\\s*(\\d{4})${AFTER}`, `(?:the|this) (?:house|building) was (?:originally )?built in (?:the year )?(\\d{4})${AFTER}`,
  `(?:das|dieses) ${BUILDING} (?:wurde|ist) (?:im Jahre? )?(\\d{4}) (?:gebaut|erbaut|errichtet|fertiggestellt)${AFTER}`,
].map((phrase) => new RegExp(`^${phrase}`, "iu"));

/** The year that one clause gives the house, or undefined. A clause with another year in it is not clear enough. */
function yearIn(clause) {
  const words = clause.trim().replace(/[.!]+$/, "");
  if (WORK.test(words) || words.match(/(?<!\d)\d{4}(?!\d)/g)?.length !== 1) return undefined;
  return PHRASES.map((phrase) => phrase.exec(words)?.[1]).find(Boolean);
}
// The year as a list of facts gives it, a part of a line between commas: "Baujahr 1905", "built in 1905", "Altbau von 1905".
const SHORT = new RegExp(`^(?:Altbau\\s+)?(?:Baujahr|Year built|built in|Altbau (?:von|aus)(?: dem Jahr)?)\\s*:?\\s*(\\d{4})${AFTER}`, "iu");
/** The years that the parts of one clause give. A part after equipment is that equipment's year, unless it is too old for it. */
function yearsInParts(clause) {
  const parts = clause.split(",").map((part) => part.trim().replace(/[.!]+$/, ""));
  return parts.map((part, i) => {
    const year = SHORT.exec(part)?.[1], before = parts[i - 1] ?? "";
    if (!year || WORK.test(part.replace(SHORT, ""))) return undefined;
    if (+year >= 1950 && /^built/i.test(part)) return undefined; // "Built in 2019" alone says of nothing what was built
    return +year >= 1950 && WORK.test(before) && !/€|EUR|kosten/i.test(before) ? undefined : year;
  });
}

/** The year built that the listing gives the house, when it names one and only one. Nobody has checked it. */
export function listedYear(text, latest) {
  const lines = thisFlat(text ?? "").normalize("NFC").split("\n").map((line) => line.replaceAll("*", "").replace(/(?<![\p{L}])Bj\.?(?=\s*:?\s*\d{4})/giu, "Baujahr").replace(/^[\s•·–-]+/u, "").trim()).filter(Boolean);
  const found = lines.flatMap((line, i) => {
    const under = HEADING.test(lines[i - 1] ?? "") && WORK.test(lines[i - 1]);
    const [, only] = ONLY.exec(LABEL.test(line) ? `${line} ${lines[i + 1] ?? ""}` : line) ?? [];
    return only ? (under ? [] : [only]) : line.split(/[;•·|]|(?<=[.!?])\s+/u).flatMap((clause) => [yearIn(clause), ...(under ? [] : yearsInParts(clause))]);
  });
  const years = new Set(found.map(Number).filter((n) => isBuiltYear(n, latest)));
  return years.size === 1 ? [...years][0] : undefined;
}

// Berliner Mietspiegel 2026, section 3 "Geltungsbereich", page 7: only flats "bis zum 31. Dezember 2024 bezugsfertig" (https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegel2026.pdf, read 1 January 2027).
const LAST_READY = 2024;
/** Without a year built, the year a new house is ready when that is after the table's end: of "Fertigstellung", "Erstbezug" or "Neubau", and of "Bezugsfrei ab" only beside "Neubau" (an old flat is free from a day too). */
function readyYear(text) {
  const words = thisFlat(text ?? ""), year = parseInt(readyDate(/Neubau/iu.test(words) ? words : words.replace(/Bezugsfrei|Verfügbar ab|frei ab|available from/giu, "")), 10);
  return year > LAST_READY ? year : undefined;
}
/** The listing's year while no person has said one, else null. apart: no house of the city's block is of that year. late: the table does not cover it, also for a year still to come. */
export function listedBuilt(flat) {
  const year = flat.got?.built ? undefined : listedYear(flat.text, 2100) ?? readyYear(flat.text), { value, date } = cityOf(flat).ages ?? {}, block = value?.built;
  if (!year) return null;
  const apart = Boolean(block) && !block.some(({ from, to }) => (from ?? 0) <= year && year <= (to ?? 9999));
  return { year, apart, late: year > LAST_READY };
}
/** The listing's year is later than the city's data of the block (its date, 2015): the block says nothing about this house (Quân, 1 January 2027). */
const afterData = (flat, listed) => Boolean(cityOf(flat).ages?.value?.built) && listed.year > (parseInt(cityOf(flat).ages.date, 10) || 2015);
/** The listing's year and the block's years both stay possible. */
export function yearOpen(flat) {
  const listed = listedBuilt(flat);
  return Boolean(listed?.apart) && !afterData(flat, listed);
}
/** The one sentence about the listing's year, or "". */
export function listedSays(flat) {
  const listed = listedBuilt(flat);
  if (!listed) return "";
  const { year, apart, late } = listed, after = afterData(flat, listed), says = `About the year built, the listing says ${year} (not checked).`;
  if (after && !late) return `Counted with ${year}, the year in the listing, not checked. The city's data of this block is older than that, so it says nothing about this house.`;
  if (!apart || late) return says;
  return `${says} The city's data as of 2015 has no house of that year in this block. So the range is for both.`;
}
/** What the check counts with while no person has said a year: the listing's, or the block's alone where they differ (BH-330). */
function yearsKnown(flat) {
  const listed = listedBuilt(flat), block = cityOf(flat).ages?.value?.built;
  return !listed ? block : yearOpen(flat) ? [...block, { from: listed.year, to: listed.year }] : listed.year;
}

/** What rentCheck takes, from the listing, the city, the owner and the visitor. The year of a person goes before the listing's and the block's. */
export function rentInput(flat) {
  const { place } = cityOf(flat), { built, furnished, exception } = flat.got ?? {};
  return {
    cold_rent: flat.rent, area: flat.size, wohnlage: place?.value?.wohnlage, part: place?.value?.part,
    built: built?.value ?? yearsKnown(flat),
    ...(furnished && { furnished: furnished.value === "yes" }), ...(exception && { exceptions: exception.value === "none" ? [] : [exception.value] }),
  };
}

/** Where the check stands: "missing" (no size or no cold rent), "wait", "late" (a listed year after the table's end: no check), "out" (not for this flat) or "ok". */
export function rentOf(flat) {
  const input = rentInput(flat), { place, ages } = cityOf(flat);
  const missing = [["area", "size"], ["cold_rent", "cold rent"]].filter(([key]) => !input[key]).map(([, name]) => name);
  if (missing.length) return { kind: "missing", missing };
  if (flat.looking || (flat.asking && !flat.sample && !(place && ages))) return { kind: "wait" };
  const listed = listedBuilt(flat);
  if (listed?.late) return { kind: "late", year: listed.year }; // with or without a house: no figure at all
  // Without a house there is no official range for "this address": the rent tile, its panel and "Really on offer?" all ask here.
  if (!flat.sample && !flat.address && !place) return { kind: "address" };
  const check = rentCheck(input, MIETSPIEGEL, listed?.year);
  // While the listing's year and the block's differ, the year is open: nothing is above for certain (Quân, 1 January 2027).
  if (yearOpen(flat) && check.distance?.position === "above") {
    const over = { ...check.distance.over_high, from: 0 };
    check.distance = { ...check.distance, position: "depends", over_high: over, says: `It depends on what is still unknown: from inside the range to ${over.to} € a month above its top.` };
    check.ten_percent.over.from = 0;
  }
  return { kind: check.ok ? "ok" : "out", check };
}

/** The official range for the listing check of an added flat (fit_city.js, BH-036): euros per m², or undefined. */
export function officialRent(flat) {
  const { kind, check } = flat.sample ? {} : rentOf(flat);
  if (kind !== "ok" || !check.input.wohnlage) return undefined; // without the location class it is no figure for this address
  const { low, middle, high } = check.range;
  return { official: { low: low.eur_m2, middle: middle.from.eur_m2, high: high.eur_m2, source: low.source, date: low.date } };
}

// ---- the words ----
const n = (euros) => Math.round(euros).toLocaleString("en-US");
const eur = (euros) => `${n(euros)} €`;
export const span = ({ from, to }) => (from === to ? eur(from) : `${n(from)} to ${eur(to)}`);
export const longDay = day; // BH-375: one date style, short with the year. ponytail: the old name stays for its callers
export const sourceOf = () => `${MIETSPIEGEL.edition}, data of ${longDay(MIETSPIEGEL.data_date)}`;
/** "row 9, page 15" for a figure of the check. */
export const rowOf = ({ rows, pages }) => `${rows.length > 1 ? "rows" : "row"} ${rows.join(", ")}, ${pages.length > 1 ? "pages" : "page"} ${pages.join(", ")}`;
export const middleOf = ({ from, to }) => span({ from: from.eur_month, to: to.eur_month });

/** Where the asked rent stands. "from" and "to" are the best and the worst case. */
function standing({ position, over_high: over, under_low: under }) {
  if (position === "inside") return "The asked rent is inside the official range.";
  if (position === "above") return `The asked rent is ${span(over)} a month above the top of the official range.`;
  if (position === "below") return `The asked rent is ${span(under)} a month below the bottom of the official range.`;
  if (over.to && under.to) return `The asked rent can be anywhere from ${eur(under.to)} a month below the bottom of the official range to ${eur(over.to)} above its top. What is still unknown decides.`;
  return over.to ? `The asked rent can be inside the official range, or up to ${eur(over.to)} a month above its top. What is still unknown decides.`
    : `The asked rent can be inside the official range, or up to ${eur(under.to)} a month below its bottom. What is still unknown decides.`;
}
const besideMiddle = ({ from, to }) => (from === 0 && to === 0 ? "It is the middle value." : from >= 0 ? `It is ${span({ from, to })} above the middle.`
  : to <= 0 ? `It is ${span({ from: -to, to: -from })} below the middle.` : `It is between ${eur(-from)} below and ${eur(to)} above the middle.`);
const aboveRule = ({ from, to }) => (!to ? "The asked rent is not above that." : from ? `The asked rent is ${span({ from, to })} above that.` : `The asked rent is inside that, or up to ${eur(to)} above it.`);

const years = ({ from, to }) => (from === null ? `until ${to}` : `from ${from} to ${to}`);
/** What the listing says about the year, and why something is unknown, in one line each. */
function reasons({ unknown, input }, flat) {
  const ages = cityOf(flat).ages?.value, listed = listedSays(flat);
  return [...(listed ? [{ what: "built", says: listed }] : []), ...unknown.map(({ what, reason }) => ({ what, says: what !== "built" || typeof input.built === "object" && !Array.isArray(input.built) ? reason
    : !ages ? "The year built is not known, and the city has no years for this block."
      : `The year built is not known: the city knows it only for the whole block, as of 2015. Of ${ages.houses} houses there, ${ages.predominant.houses} were built ${years(ages.predominant)}.` }))];
}

export const NEW_HOUSE = "For a new house the rent cap probably does not apply.";
const EXCEPTIONS = new Map(exceptions().map((one) => [one.id, one]));
/** The exceptions that an answer names, or that the year built points to. `off`: the 10 percent rule may not apply at all. */
function namedIn({ ten_percent, input, first_use }) {
  return ten_percent.exceptions.map((id) => {
    const one = EXCEPTIONS.get(id), said = id === "furnished" || (input.exceptions ?? []).includes(id);
    // Only the first use can be pointed to by the year, and then the check has its sentence.
    const words = id === "furnished" ? one.says : said ? `This exception was named: ${one.says}` : first_use.says;
    return { ...one, off: one.effect === "does not apply", words };
  });
}

/** Who can know what is missing. A size or a rent that is missing stops the check before this. */
const WHO = { built: ["the listing", "the owner", "the visitor"], part: ["the city"], wohnlage: ["the city"] };

/** The parts of a finished check in words, for the panel, the card and the agent. */
export function rentWords(flat) {
  const { kind, check } = rentOf(flat);
  if (kind !== "ok") return null;
  const { asked, range, distance, ten_percent: ten } = check, stands = standing(distance);
  // A house of 2014 or later (Quân, 1 January 2027): the rent cap probably does not apply, so its figures are not said and the rent never leads the headline.
  const fresh = check.first_use ? NEW_HOUSE : "";
  // The notes of the table that touch these rows: the west and the east from 1973 to 1990, and the years after.
  const rows = MIETSPIEGEL.rows.filter((r) => check.rows.includes(r.row));
  const marks = MIETSPIEGEL.footnotes.filter(({ built_from, part }) => rows.some((r) => r.built_from === built_from && (!part || r.part === part)));
  return {
    check, fresh, asked: `The asked cold rent is ${eur(asked.eur_month)} a month for ${asked.area} m².`,
    standing: stands, middle: besideMiddle(distance.over_middle),
    range: `The official range for this flat is ${span({ from: range.low.eur_month, to: range.high.eur_month })} a month, with ${middleOf(range.middle)} in the middle.`,
    rule: fresh ? "" : `The 10 percent rule would allow ${span({ from: ten.low.eur_month, to: ten.high.eur_month })} a month: every value inside the range can be the comparison rent.`,
    above: fresh ? "" : aboveRule(ten.over), reasons: reasons(check, flat), named: namedIn(check),
    notes: [MIETSPIEGEL.note, ...marks.map((m) => m.says)], source: `Source: our own calculation from the official table, ${sourceOf()}.`,
  };
}

const NOT_FOR = "The table is not for this flat, so there is no result.";
export const NO_HOUSE = "The address of this flat is not known, so the rent is not compared.";
/** What is said when there is no result. */
export function noResult(flat, { kind, missing, check, year }) {
  if (kind === "late") return `Built ${year}. The official rent table does not cover it.`;
  if (kind === "missing") return `The ${missing.join(" and the ")} of this flat ${missing.length > 1 ? "are" : "is"} not known, so there is nothing to compare yet.`;
  if (kind === "wait") return "The city's figures for this address are still being looked up.";
  if (kind === "address") return NO_HOUSE;
  return [NOT_FOR, check.reason, check.first_use?.says].filter(Boolean).join(" ");
}

/** Every sentence of the check that the agent may repeat, the most important first. */
export function rentSays(flat) {
  const state = rentOf(flat), words = rentWords(flat), trial = trialLine(flat) ? [trialLine(flat)] : [];
  if (!words) return [noResult(flat, state), ...(["out", "late"].includes(state.kind) && listedSays(flat) ? [listedSays(flat)] : []), ...trial, LAST_LINE];
  const off = words.named.some((one) => one.off);
  // The first-use exception is part of the verdict: it stands right after where the rent stands, and only there.
  const first = words.check.first_use?.says;
  return [
    words.standing, ...(first ? [first] : []), words.range, ...trial, words.asked, words.middle, ...words.reasons.map((r) => r.says),
    ...words.named.map((one) => one.words).filter((said) => said !== first),
    ...(words.fresh ? [] : [`${off ? "Without that exception: " : ""}${words.rule}`, words.above]), words.source, LAST_LINE,
  ];
}

/** Said wherever a check stands that counts with an answer of "Try it as the owner", else "". */
export const trialLine = (flat) => (Object.entries(flat.got ?? {}).some(([fact, got]) => isRentFact(fact) && got.source === "trial") ? `This check uses the answer of a ${LABELS.trial}.` : "");

/** The short state on the tile. */
export function rentState(flat) {
  const now = rentOf(flat), { kind, missing, check } = now;
  if (kind === "missing") return `needs the ${missing.join(" and the ")}`;
  if (kind !== "ok") return { wait: "looking it up", address: "needs the address", late: noResult(flat, now) }[kind] ?? "not for this flat";
  const { position, over_high: over, under_low: under } = check.distance;
  if (position === "inside") return "inside the range";
  if (over.to) return `${over.from === over.to ? "" : "up to "}${eur(over.to)} above`;
  if (position === "below") return `${under.from === under.to ? "" : "up to "}${eur(under.to)} below`;
  return check.missing[0]?.what === "built" ? "needs the year built" : "depends on the address";
}

/** The one rent verdict of a flat: the headline, the tile, the panel, the card and the answers read it here, so they cannot disagree. */
export function rentVerdict(flat) {
  const now = rentOf(flat), words = rentWords(flat);
  // Amber (BH-353, Quân, 1 January 2027): only where the rent cap can apply. Above the range in every case, and not a house
  // of 2014 or later; a house after 2024 has no figure at all.
  const over = Boolean(words) && !words.fresh && words.check.distance.position === "above";
  return { kind: now.kind, now, state: rentState(flat), words, over, none: words ? "" : noResult(flat, now) };
}

// ---- what is missing, and what an answer changed ----
/** Each open point with who can know it: [{ what, who, why }]. */
export function rentMissing(flat) {
  const { kind, missing, check } = rentOf(flat);
  if (kind === "missing") return missing.map((what) => ({ what, who: ["the listing", "the owner"], why: "Without it there is nothing to compare." }));
  return kind === "ok" ? check.missing.map(({ what, why }) => ({ what: { built: "year built", part: "part of the city", wohnlage: "location class" }[what], who: WHO[what], why })) : [];
}

const NAMES = { built: "year built", furnished: "answer about the furniture", exceptions: "answer about an exception", area: "size", cold_rent: "cold rent" };
/** Whether a person or a listing said something new, in words. What the city sends is no answer. A listing's year is never "known". */
function answered(was, flat) {
  const a = rentInput(was), b = rentInput(flat), before = was.got?.built?.value, built = flat.got?.built?.value, exception = flat.got?.exception;
  if (built !== undefined && built !== before) return before === undefined ? `The year built is now known: ${built}.` : `The year built changed from ${before} to ${built}.`;
  if (listedBuilt(flat) && listedBuilt(flat).year !== listedBuilt(was)?.year) return listedSays(flat);
  if (b.furnished !== undefined && a.furnished !== b.furnished) return `The flat is ${b.furnished ? "" : "not "}furnished.`;
  if (b.exceptions && String(a.exceptions) !== String(b.exceptions)) return b.exceptions.length ? `An exception was named. ${EXCEPTIONS.get(b.exceptions[0]).says}` : `No exception was named (${exception?.source === "visitor" ? "you said so" : LABELS[exception?.source]}).`;
  for (const key of ["area", "cold_rent"]) if (a[key] && b[key] && a[key] !== b[key]) return `The ${NAMES[key]} changed from ${key === "area" ? `${a[key]} to ${b[key]} m²` : `${n(a[key])} to ${eur(b[key])}`}.`;
  return "";
}

const after = ({ position, over_high: over, under_low: under }) => (position === "inside" ? "the asked rent is inside it"
  : position === "above" ? `the asked rent is ${span(over)} above its top` : position === "below" ? `the asked rent is ${span(under)} below its bottom`
    : over.to && under.to ? `the asked rent can be anywhere from ${eur(under.to)} below its bottom to ${eur(over.to)} above its top`
    : `the asked rent can be inside it or ${over.to ? `up to ${eur(over.to)} above its top` : `up to ${eur(under.to)} below its bottom`}`);

/** What happened (`what`), and where the check of `flat` stands now beside that of `was`. "" when there is nothing to check. */
function changeLine(what, was, flat) {
  if (!what) return "";
  const a = rentOf(was), b = rentOf(flat);
  if (b.kind === "out" || b.kind === "late") return `${what} ${noResult(flat, b)}`;
  if (b.kind !== "ok") return "";
  const ends = ({ check: { range } }) => span({ from: range.low.eur_month, to: range.high.eur_month });
  const same = a.kind === "ok" && ends(a) === ends(b) ? "stays" : "is now";
  return `${what} The range ${same} ${ends(b)} a month; ${after(b.check.distance)}.`;
}

/** What a new answer changed, in one line, or "" when no answer came. `was` and `flat` are the same flat, before and after. */
export function rentChange(was, flat) {
  return was === flat ? "" : changeLine(answered(was, flat), was, flat);
}

const FROM_CITY = ["wohnlage", "part", "built"];
/** The same after the city's figures of a flat were read again: what is another one now, such as the location class. A listing's year stays "not checked". */
export function rentReread(was, flat) {
  const a = rentOf(was).check, b = rentOf(flat).check;
  return a && b ? changeLine(whatChanged(a, b).answers.filter(({ what }) => FROM_CITY.includes(what)).map(({ what, says }) => (what === "built" && listedSays(flat)) || says).join(" "), was, flat) : "";
}

// ---- asking rents (GUTHMANN) ----
export const NEAR_LABEL = "What is asked on the market, not what the law allows.";
const NEAR_DOWN = "GUTHMANN did not answer. The check above does not need it.";
/** The city's own name of the flat's district. A sample is named by its district. */
export const districtOf = (flat) => (flat.sample ? flat.name : flat.address?.district);
/** A server that was not reached may answer the next time, so this is no final answer. */
export const isDown = (rents) => [UNREACHED, TOO_SLOW].includes(rents?.reason);
/** Why there are no asking rents. "Did not answer" only for a server that was not reached. */
function noNear(rents) {
  if (!rents) return "GUTHMANN has not answered yet."; // one call for a flat runs already
  return isDown(rents) ? NEAR_DOWN : `${rents.reason} The check above does not need it.`;
}
/** askingRents() in words, or the one sentence when there is none. */
export function nearSays(rents, district, area) {
  if (!rents || rents.reason) return [noNear(rents)];
  const { existing, new_building: fresh, year, year_complete, data_as_of } = rents;
  const kinds = [[existing, "for existing flats"], [fresh, "for new buildings"]].filter(([kind]) => kind);
  // The newest year's rows can be of neither kind.
  if (!kinds.length) return [noNear({ reason: "GUTHMANN has no asking rents for this district." })];
  const offers = ({ offers: count }) => `(${count.toLocaleString("en-US")} ${count === 1 ? "offer" : "offers"})`;
  return [
    `Asking rents in ${district} in ${year}: about ${kinds.map(([kind, name], i) => `${kind.eur_m2} €${i ? "" : " per m²"} ${name} ${offers(kind)}`).join(", ")}.`,
    ...(area ? [`For ${area} m² that is about ${kinds.map(([kind, name]) => `${eur(kind.eur_m2 * area)} a month ${name}`).join(", ")}.`] : []),
    NEAR_LABEL, ...(year_complete ? [] : [`The year ${year} is not complete yet.`]), `Source: GUTHMANN®, data of ${longDay(data_as_of)}.`,
  ];
}

// ---- what the table is not for ----
/** The kinds of flats that the page cannot see by itself, each with its page: the visitor checks that none is his. */
export const NOT_FOR_LIST = outOfScope({ building: "terraced", price_fixed: true, wc_outside: true }).reasons;

// ---- the model's figures ----
const FIGURE = /\p{Nd}+(?:[.,:]\p{Nd}+)*/gu;
const NUMBER_WORD = /(?<!\p{L})(?:ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundreds?|thousands?|dozens?|half|twice|double|(?:two|three|four|five|six|seven|eight|nine)(?= (?:euros?|percent|€|%|times)))(?!\p{L})/giu;
const figures = (text) => { const plain = text.normalize("NFKC"); return [...(plain.match(FIGURE) ?? []), ...(plain.match(NUMBER_WORD) ?? []).map((w) => w.toLowerCase())]; };
// A sentence ends before a capital letter, so "approx. 650 €" stays one.
const SENTENCES = /(?<=[.!?][)"”*_]*)\s+(?=[\p{Lu}"“*_#(])/u;

const QUOTED = exceptions().flatMap(({ says, paragraph }) => [...figures(says), ...figures(paragraph)]);
const numbers = (value) => (typeof value === "number" ? [String(value), value.toLocaleString("en-US")]
  : value && typeof value === "object" ? Object.values(value).flatMap(numbers) : []);
const texts = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(texts) : []);
/**
 * The figures in the number fields of what another tool of the page gave back, without those that the model itself sent
 * in `args`. No text of a result is read: it can hold the words of a listing or of another site. A result that is one
 * JSON text counts by its number fields.
 */
export function heardIn(result, args) {
  let data = result;
  if (typeof result === "string") {
    try { data = JSON.parse(result); } catch { return []; }
  }
  const sent = new Set([...numbers(args), ...texts(args)].flatMap(figures));
  return numbers(data).flatMap(figures).filter((figure) => !sent.has(figure));
}

/**
 * The model's text without any sentence that holds a figure which is not, digit for digit, in `says`, the sentences that
 * code wrote in this turn, in the texts of the exceptions, or in `heard` (heardIn). Where the first one stood, the code's
 * own first sentences stand.
 */
export function guardFigures(text, says, heard = []) {
  const known = new Set([...says.flatMap(figures), ...QUOTED, ...heard]), instead = says.slice(0, 2).join(" ");
  let dropped = false;
  const lines = text.split("\n").map((line) => {
    const [, mark, rest] = /^(\s*(?:[-*+]\s+|\d+[.)]\s+|#+\s+|>\s*)?)([^]*)$/.exec(line);
    const kept = rest.split(SENTENCES).flatMap((sentence) => {
      if (figures(sentence).every((figure) => known.has(figure))) return [sentence];
      if (dropped) return [];
      dropped = true;
      return [instead];
    });
    return kept.length || !rest ? mark + kept.join(" ") : null;
  });
  return dropped ? lines.filter((line) => line !== null).join("\n") : text;
}

/** Hold the kit's engine to it: every answer of a turn in which the rent actions spoke is guarded before it is shown or kept. */
export function guardTurns(engine, saysNow, heardNow = () => []) {
  if (typeof engine.runTurn !== "function") return false;
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (...args) => {
    const result = await run(...args), says = saysNow();
    if (!says?.length || typeof result?.text !== "string") return result;
    const text = guardFigures(result.text, says, heardNow()), last = engine.history?.at(-1);
    if (last?.role === "assistant" && last.content.startsWith(result.text)) last.content = text + last.content.slice(result.text.length);
    return { ...result, text };
  };
  return true;
}
