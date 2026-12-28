// The rent check: the asked cold rent beside the official table of the Berliner Mietspiegel 2026
// (data/baked/mietspiegel2026.json) and the 10 percent rule. Pure functions: no network, no clock, no model. It gives a
// reason to ask, never a verdict. "page" is always the printed page of the brochure.
//
// What is known about a flat, all optional: { cold_rent, area, wohnlage: "einfach"|"mittel"|"gut", part: "West"|"Ost", built,
//   building: "one_or_two_flats"|"terraced", price_fixed, wc_outside, central_heating, bath, furnished, exceptions: [id] }
// built is a year, or { from, to } when somebody named a span ("the 1920s"), or a list of spans when only the mix of the
// street block is known (builtOf in rent_sources.js). null in from or to is an open end.

const span = (from, to, part = null) => ({ from, to, part });
/** The table's year classes, in its order. */
export const YEAR_CLASSES = [
  span(null, 1918), span(1919, 1949), span(1950, 1964), span(1965, 1972), span(1973, 1985, "West"), span(1986, 1990, "West"), span(1973, 1990, "Ost"),
  span(1991, 2001), span(2002, 2009), span(2010, 2015), span(2016, 2019), span(2020, 2024),
];
const CLASSES = ["einfach", "mittel", "gut"], PARTS = ["West", "Ost"];

const copy = (value) => JSON.parse(JSON.stringify(value));
const unknown = (value) => value === null || value === undefined;
const isYear = (n) => Number.isInteger(n) && n >= 1200 && n <= 2100;
const isSpan = (s) => !!s && typeof s === "object" && !(unknown(s.from) && unknown(s.to)) && [s.from, s.to].every((n) => unknown(n) || isYear(n)) && (s.from ?? 0) <= (s.to ?? 9999);
/** The years that built can mean, as spans. */
const spansOf = (built) => (unknown(built) ? [span(null, null)] : typeof built === "number" ? [span(built, built)] : [built].flat());
const meet = (a, b) => (a.from ?? 0) <= (b.to ?? 9999) && (b.from ?? 0) <= (a.to ?? 9999);
const yearWords = (built) => spansOf(built).map(({ from, to }) => (from === to ? `${from}` : unknown(from) ? `until ${to}` : unknown(to) ? `from ${from}` : `${from} to ${to}`)).join(", ");

/** The year classes that these years can fall into; without the part, 1973 to 1990 has those of the west and the east. */
export const classesFor = (built, part) => YEAR_CLASSES.filter((c) => (!c.part || unknown(part) || c.part === part) && spansOf(built).some((s) => meet(s, c)));

const amount = (n, most) => typeof n === "number" && n > 0 && n <= most; // NaN and Infinity fail too
const RULES = {
  cold_rent: [(n) => amount(n, 100_000), "The cold rent must be a number of euros a month above 0."],
  area: [(n) => amount(n, 2_000), "The size must be a number of square metres above 0."],
  built: [(b) => (typeof b === "number" ? isYear(b) : Array.isArray(b) ? b.length > 0 && b.every(isSpan) : isSpan(b)), "The year built must be a year such as 1912, or years from and to."],
  wohnlage: [(w) => CLASSES.includes(w), "The location class must be einfach, mittel or gut."],
  part: [(p) => PARTS.includes(p), "The part of the city must be West or Ost."],
  exceptions: [(list) => Array.isArray(list) && list.every((id) => EXCEPTIONS.some((e) => e.id === id)), "One exception is not in the list of exceptions."],
};
/** The sentences for what cannot be used. What is only unknown is not refused. */
const refusals = (input) => Object.entries(RULES).filter(([key, [fits]]) => !unknown(input[key]) && !fits(input[key])).map(([, [, says]]) => says);

/**
 * The rows of the table that apply: one when all is known, else all that could, with the reason for each unknown.
 * { rows, unknown: [{ what, reason }], reason? }, reason when nothing can be looked up.
 */
export function rowsFor({ wohnlage, built, part, area }, table) {
  const [bad] = refusals({ wohnlage, built, part, area });
  if (bad || unknown(area)) return { rows: [], unknown: [], reason: bad ?? "Without the size of the flat there is no range in euros a month." };
  const classes = classesFor(built, part);
  if (!classes.length) return { rows: [], unknown: [], reason: "The table ends with flats that were ready to move into in 2024." };
  const rows = table.rows.filter((r) => (unknown(wohnlage) || r.wohnlage === wohnlage)
    && classes.some((c) => c.from === r.built_from && c.to === r.built_to && c.part === r.part)
    && area >= (r.area_from ?? 0) && area < (r.area_to ?? Infinity));
  const open = [];
  const count = classes.length === 1 ? "one year class applies if that is right" : `${classes.length} year classes could apply`;
  if (unknown(built)) open.push({ what: "built", reason: `The year this house was built is not known, so ${count}.` });
  else if (roughly(built, part)) open.push({ what: "built", reason: `The year this house was built is known only roughly (${yearWords(built)}), so ${count}.` });
  if (needsPart(built, part)) open.push({ what: "part", reason: "For houses of 1973 to 1990 the table has its own rows for the former west or east of the city, and it is not known which one this is." });
  if (unknown(wohnlage)) open.push({ what: "wohnlage", reason: "The location class of this address is not known, so all three could apply." });
  return { rows, unknown: open };
}

const needsPart = (built, part) => unknown(part) && classesFor(built, null).some((c) => c.part);
/** A block's mix is never certain for one house. A named span is enough when it stays inside one class of its part. */
const roughly = (built, part) => Array.isArray(built) || (typeof built === "object" && PARTS.some((p) => (unknown(part) || p === part) && classesFor(built, p).length > 1));

const WHO = { listing: "the listing", owner: "the owner", city: "the city" };
/** What is still missing, what narrows the result most first: [{ what, who, why }]. who: whom to ask, in this order. */
export function missing(input) {
  const { built, part, wohnlage, area, cold_rent } = input;
  return [
    (unknown(built) || roughly(built, part)) && { what: "built", who: [WHO.listing, WHO.owner], why: "The year decides the row of the table, and the city knows it only for the whole block." },
    needsPart(built, part) && { what: "part", who: [WHO.city], why: "For houses of 1973 to 1990 the table has its own rows for the west and the east." },
    unknown(wohnlage) && { what: "wohnlage", who: [WHO.city], why: "The table has one part for each of the three location classes." },
    unknown(area) && { what: "area", who: [WHO.listing, WHO.owner], why: "The size decides the row and turns euros per m² into euros a month." },
    unknown(cold_rent) && { what: "cold_rent", who: [WHO.listing, WHO.owner], why: "Without the cold rent there is a range, but nothing to compare it with." },
  ].filter(Boolean);
}

/** Why the table is not for this flat: { applies, reasons: [{ id, says, page }], deduction }. What is not known is no reason. */
export function outOfScope({ built, building, price_fixed, wc_outside, central_heating, bath }) {
  const years = unknown(built) ? [] : spansOf(built), bare = central_heating === false || bath === false;
  const old = unknown(built) || years.some((s) => (s.from ?? 0) <= 1949);
  const reasons = [
    years.length && years.every((s) => s.from >= 2025) && { id: "new_2025", says: "The table is not for flats that were ready to move into from 1 January 2025 on.", page: 7 },
    ["one_or_two_flats", "terraced"].includes(building) && { id: "small_house", says: "The table is not for houses with one or two flats or for terraced houses.", page: 7 },
    price_fixed === true && { id: "price_fixed", says: "The table is not for subsidised flats or flats whose rent is fixed by law.", page: 7 },
    wc_outside === true && { id: "wc_outside", says: "The table is not for flats with the WC outside the flat.", page: 7 },
    bare && !old && { id: "not_fully_equipped", says: "The table's values are only for flats with central heating, a bath and a WC inside. For a flat built after 1949 without them the brochure names no figure.", page: 14 },
  ].filter(Boolean);
  const deduction = bare && old ? {
    eur_m2: 0.33, page: 19,
    says: "For flats built until 1949 without central heating or without a bath, the comparative rent is 0.33 € per m² lower. This deduction rests on few rents and is not part of the qualified table, so it is not taken off here.",
  } : null;
  return { applies: !reasons.length, reasons, deduction };
}

const LAW = (paragraph) => `https://www.gesetze-im-internet.de/bgb/__${paragraph}.html`;
const SENATE = "https://www.berlin.de/sen/wohnen/wissen-fuer-mieter/berliner-mietratgeber/miete/";
const FURNITURE = "https://www.berlin.de/sen/wohnen/service/leitlinie-moeblierungszuschlaege-wohnraum/";
const RULE = {
  says: "At the start of a tenancy the rent may be at most 10 percent above the local comparative rent. The rule is in force in all of Berlin.",
  paragraph: "§ 556d Abs. 1 BGB",
  link: LAW("556d"),
  regulation: { name: "Mietenbegrenzungsverordnung", date: "2025-11-11", from: "2026-01-01", until: "2029-12-31", link: "https://www.berlin.de/rbmskzl/aktuelles/pressemitteilungen/2025/pressemitteilung.1615170.php" },
};
const HELP = {
  name: "Mietpreisprüfstelle", says: "The city's own advice for people who think their rent is too high. It is free.",
  link: "https://www.berlin.de/sen/wohnen/siwo/mietpreispruefstelle-1535292.php",
};
const NOT = "does not apply", MORE = "allows more";
// Read on the linked official pages on 25 December 2026.
const EXCEPTIONS = [
  { id: "first_use", effect: NOT, paragraph: "§ 556f Satz 1 BGB", links: [LAW("556f"), SENATE], owner_must_say: true,
    says: "The rule does not apply to a flat that was first used and let after 1 October 2014." },
  { id: "full_modernisation", effect: NOT, paragraph: "§ 556f Satz 2 BGB", links: [LAW("556f"), SENATE], owner_must_say: true,
    says: "The rule does not apply to the first letting after a comprehensive modernisation, which means so much work that the flat can be treated like a new one." },
  { id: "previous_rent", effect: MORE, paragraph: "§ 556e Abs. 1 BGB", links: [LAW("556e"), SENATE], owner_must_say: true,
    says: "If the tenant before already owed more than the rule allows, a rent up to that amount may be agreed. Rent reductions, and increases agreed in the last year of that tenancy, do not count." },
  { id: "modernised", effect: MORE, paragraph: "§ 556e Abs. 2 BGB", links: [LAW("556e"), SENATE], owner_must_say: true,
    says: "If the owner modernised in the three years before the tenancy began, the limit rises by what a rent increase for that work would come to." },
  { id: "temporary", effect: NOT, paragraph: "§ 549 Abs. 2 Nr. 1 BGB", links: [LAW("549")],
    says: "The rule does not apply to a home that is let only for temporary use." },
  { id: "landlords_home", effect: NOT, paragraph: "§ 549 Abs. 2 Nr. 2 BGB", links: [LAW("549")],
    says: "The rule does not apply to a part of the home the landlord lives in, when the landlord has to furnish most of it and it is not let for lasting use to a family or a shared household." },
  { id: "welfare", effect: NOT, paragraph: "§ 549 Abs. 2 Nr. 3 BGB", links: [LAW("549")],
    says: "The rule does not apply to a home that a public body or a recognised welfare organisation rented for people in urgent need of housing, if they were told so when they signed." },
  { id: "dormitory", effect: NOT, paragraph: "§ 549 Abs. 3 BGB", links: [LAW("549")],
    says: "The rule does not apply to a room in a student or youth residence." },
  { id: "furnished", effect: "surcharge on top", paragraph: "§ 556d Abs. 1, § 556g Abs. 3 BGB", links: [LAW("556d"), LAW("556g"), FURNITURE],
    says: "The rule applies to furnished flats too, and a surcharge for the furniture comes on top. The city has a guideline for the surcharge, which is not binding." },
];
// A flat of 2014 or later is probably free of the rule: only the date of its first letting would tell, and no one gives it here.
const FIRST_USE = "The year built points to an exception, so ask: the 10 percent rule probably does not apply to this flat (§ 556f BGB: it does not apply to one first used and let after 1 October 2014), and this page does not know the date of the first letting.";
/** Every year that built can mean is 2014 or later. */
const recent = (built) => !unknown(built) && spansOf(built).every((s) => s.from >= 2014);
/** { year?, says, paragraph, link } when the house's year or the listed year is recent, else undefined. */
function firstUse(built, listed) {
  const year = [listed, built].find(recent);
  if (year === undefined) return undefined;
  const { paragraph, links: [link] } = EXCEPTIONS.find((e) => e.id === "first_use");
  return { ...(typeof year === "number" && { year }), says: FIRST_USE, paragraph, link };
}

/** The cases in which the 10 percent rule does not apply, or allows more. owner_must_say: unasked, before the contract (§ 556g Abs. 1a BGB). */
export const exceptions = () => copy(EXCEPTIONS);

/** Whole euros a month from a price per m², in whole cents and hundredths of a m², so that no rounding error of a fraction decides. */
const monthly = (eurM2, area, percent) => Math.round((Math.round(eurM2 * 100) * Math.round(area * 100) * percent) / 1_000_000);

/** The figure at one end of the rows: the lowest or the highest value of a column, with every row that has it. */
function figure(rows, column, choose, area, table, percent) {
  const value = choose(...rows.map((r) => r[column])), from = rows.filter((r) => r[column] === value);
  return {
    eur_month: monthly(value, area, percent), eur_m2: Math.round((Math.round(value * 100) * percent) / 100) / 100,
    rows: from.map((r) => r.row), pages: [...new Set(from.map((r) => r.page))], source: table.edition, date: table.data_date, link: table.sources[0],
  };
}

const rangeOf = (rows, area, table, percent = 100) => {
  const at = (column, choose) => figure(rows, column, choose, area, table, percent);
  return { low: at("low", Math.min), middle: { from: at("mid", Math.min), to: at("mid", Math.max) }, high: at("high", Math.max) };
};

const apart = (euros) => Math.max(0, Math.round(euros));
/** How far the asked rent is from the range. from and to differ when several rows could apply: the best and the worst case. */
function distanceOf(asked, rows, area, range) {
  const lowest = monthly(Math.min(...rows.map((r) => r.high)), area, 100), highest = monthly(Math.max(...rows.map((r) => r.low)), area, 100);
  const over_high = { from: apart(asked - range.high.eur_month), to: apart(asked - lowest) };
  const under_low = { from: apart(range.low.eur_month - asked), to: apart(highest - asked) };
  const over_middle = { from: Math.round(asked - range.middle.to.eur_month), to: Math.round(asked - range.middle.from.eur_month) };
  const position = over_high.from ? "above" : under_low.from ? "below" : over_high.to || under_low.to ? "depends" : "inside";
  return { position, over_high, under_low, over_middle, says: distanceWords(position, over_high, under_low) };
}

function distanceWords(position, over, under) {
  const between = ({ from, to }, where) => (from === to ? `${from} € a month ${where} of the official range.` : `Between ${from} € and ${to} € a month ${where} of the official range, depending on what is still unknown.`);
  if (position === "above") return between(over, "above the top");
  if (position === "below") return between(under, "below the bottom");
  if (position === "inside") return "Inside the official range.";
  const start = under.to ? `${under.to} € a month below its bottom` : "inside the range";
  return `It depends on what is still unknown: from ${start} to ${over.to ? `${over.to} € a month above its top` : "inside the range"}.`;
}

const KEYS = ["cold_rent", "area", "wohnlage", "built", "part", "building", "price_fixed", "wc_outside", "central_heating", "bath", "furnished", "exceptions"];

/**
 * The whole check for one flat. { ok: true, settled, rows, asked, range, distance, ten_percent, deduction, unknown, missing,
 * notes, help, input }, or { ok: false, reason, out_of_scope, missing, help, input }. Both have first_use where a year says so;
 * `listed` is a listing's year, which counts for that even beside older years in built. See docs/agent/CONTRACTS.md, "Rent check".
 */
export function rentCheck(given, table, listed) {
  const input = copy(Object.fromEntries(KEYS.filter((key) => !unknown(given[key])).map((key) => [key, given[key]])));
  const bad = refusals(given); // from the given values: JSON turns NaN into null
  const first = bad.length ? undefined : firstUse(input.built, listed);
  const no = (reason, more) => ({ ok: false, reason, out_of_scope: [], missing: [], help: { ...HELP }, input, ...(first && { first_use: first }), ...more });
  if (bad.length) return no(bad.join(" "));
  const scope = outOfScope(input);
  if (!scope.applies) return no(scope.reasons.map((r) => r.says).join(" "), { out_of_scope: scope.reasons });
  const { rows, unknown: open, reason } = rowsFor(input, table);
  if (reason) return no(reason, { missing: missing(input) });

  const { area, cold_rent } = input, asked = unknown(cold_rent) ? null : cold_rent;
  const range = rangeOf(rows, area, table), limit = rangeOf(rows, area, table, 110);
  return {
    ok: true, settled: !open.length, rows: rows.map((r) => r.row),
    asked: asked && { eur_month: asked, eur_m2: Math.round((asked / area) * 100) / 100, area },
    range,
    distance: asked && distanceOf(asked, rows, area, range),
    // Every value of the range can be the comparative rent (brochure, page 9), so the limit is a range too.
    ten_percent: {
      ...limit,
      over: asked && { from: apart(asked - limit.high.eur_month), to: apart(asked - limit.low.eur_month) },
      over_middle: asked && { from: Math.round(asked - limit.middle.to.eur_month), to: Math.round(asked - limit.middle.from.eur_month) },
      exceptions: pointedTo(input, first), rule: copy(RULE),
    },
    deduction: scope.deduction && { ...scope.deduction, eur_month: monthly(scope.deduction.eur_m2, area, 100) },
    unknown: open, missing: missing(input), notes: notesFor(input, table), help: { ...HELP }, input, ...(first && { first_use: first }),
  };
}

/** The exceptions that the answers name or point to, in the list's order. */
const pointedTo = ({ furnished, exceptions: named = [] }, first) => EXCEPTIONS.map((e) => e.id).filter((id) => named.includes(id)
  || (id === "furnished" && furnished === true) || (id === "first_use" && Boolean(first)));

function notesFor({ built, part }, table) {
  const nineties = classesFor(built, part).some((c) => c.from === 1991);
  return [
    `${table.note}`,
    "Every value inside the range can be the local comparative rent (brochure, page 9).",
    nineties && part !== "West" && "In the former east, flats begun before 3 October 1990 with GDR money and finished later belong to the rows for 1973 to 1990 (brochure, page 7).",
  ].filter(Boolean);
}

const NAMES = {
  built: "The year built", part: "The part of the city", wohnlage: "The location class", area: "The size", cold_rent: "The cold rent", building: "The kind of house", price_fixed: "Whether the rent is fixed by law",
  wc_outside: "Whether the WC is outside", central_heating: "Whether there is central heating", bath: "Whether there is a bath", furnished: "Whether it is furnished", exceptions: "What the owner says about exceptions",
};
function words(key, value) {
  if (key === "built") return yearWords(value);
  if (key === "area") return `${value} m²`;
  if (key === "cold_rent") return `${value.toLocaleString("en-GB")} €`;
  return typeof value === "boolean" ? (value ? "yes" : "no") : [value].flat().join(", ").replaceAll("_", " ") || "none";
}

/** What one more answer did, as plain data for one sentence: a and b are two results of rentCheck, before and after. */
export function whatChanged(a, b) {
  const answers = Object.keys(NAMES).filter((key) => JSON.stringify(a.input[key]) !== JSON.stringify(b.input[key])).map((key) => {
    const before = a.input[key] ?? null, after = b.input[key] ?? null;
    const learned = before === null || (key === "built" && typeof before === "object" && typeof after === "number");
    const says = after === null ? "is no longer known." : learned ? `is now known: ${words(key, after)}.` : `changed from ${words(key, before)} to ${words(key, after)}.`;
    return { what: key, before, after, says: `${NAMES[key]} ${says}` };
  });
  const both = (read) => ({ before: a.ok ? read(a) : null, after: b.ok ? read(b) : null });
  const range = both((r) => ({ low: r.range.low.eur_month, high: r.range.high.eur_month }));
  const wide = (r) => (r ? r.high - r.low : Infinity);
  return {
    answers, rows: both((r) => r.rows), range, over_high: both((r) => r.distance?.over_high ?? null), over_ten_percent: both((r) => r.ten_percent.over),
    narrowed: wide(range.after) < wide(range.before), settled: b.ok && b.settled, still_missing: b.missing.map((m) => m.what),
  };
}
