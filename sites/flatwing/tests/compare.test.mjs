// Part 5 of the order of 27 December (D-044): the fair rules, as pure functions in js/compare.js.
//
// compare(flats, { wants, limit, hard }) returns
//   chosen   false when no wants are given: the defaults count, and the page must not say "you picked"
//   counts   the facts that count
//   ranks    [{ id, rank }], best first, without the flats with a hard sign
//   hard     the ids of those, listed apart
//   unknown  [{ id, facts, says: "not enough known" }] for the flats that lack a figure that counts
//   side     up to 3 flats: { rows: [{ fact, of: { [id]: { best, worst } } }], first }, else null
//            first: { id, for: { fact, than }, against: { fact, than } | null }, or null
//   canGo    more than 3 flats: [{ id, reason: "let" | "limit" | "beaten", check, for: [fact] }]
//            check: { site, date } | { limit, rent } | { by, on: [fact] }
//   question the one question that can still remove a flat, { flat, owner, asks }, or null
// wants: the visitor's wishes as in decide.js. limit: the highest rent, or nothing. hard: ids with a hard sign.
// A fact is { value }, or { range: [low, high] } where the listing gives two sums.
// LIMITS[fact] = { limit, reason }: how far apart is "about the same". A fact without an entry has no limit.
// For the three crime figures the limit is a share of the smaller rate, and "under" it. For the others it is "or less".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEMANDS, rank, questions } from "../js/decide.js";
import { settle } from "../js/settle.js";
import { FLATS } from "../js/flats.js";
import { cardSaid, setWall, stillAsked } from "../js/ui/store.js";

const missingModule = () => { throw new Error("js/compare.js does not exist yet"); };
const { compare = missingModule, LIMITS } = await import("../js/compare.js").catch((e) => {
  if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
  return {};
});

const mk = (id, values = {}, more = {}) => ({
  id,
  facts: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "object" ? v : { value: v }])),
  open: [],
  ...more,
});
const sideQ = (yard, street) => ({ id: "side", owner: "manager", options: [
  { id: "yard", says: "the bedroom faces the quiet side", sets: yard },
  { id: "street", says: "the bedroom faces the street", sets: street },
] });
const nights = (yard, street) => sideQ({ night_db: yard }, { night_db: street });
const genuineQ = { id: "genuine", owner: "manager", options: [{ id: "yes", says: "", sets: { genuine: true } }, { id: "no", says: "the manager does not know this listing", sets: { genuine: false } }] };
const heatingQ = { id: "heating", owner: "supplier", options: [{ id: "yes", says: "", sets: { heating: true } }, { id: "no", says: "the building is not being heated", sets: { heating: false } }] };
// The samples' rent question: 650 and 1600 stand for "low" and "high". They are not figures of this flat.
const rentQ = { id: "rent", owner: "you", options: [{ id: "low", says: "the rent is low", sets: { monthly_eur: 650 } }, { id: "high", says: "the rent is high", sets: { monthly_eur: 1600 } }] };

const rankOf = (r, id) => r.ranks.find((x) => x.id === id)?.rank;
const gone = (r) => r.canGo.map((g) => g.id).sort();
const row = (r, id) => r.canGo.find((g) => g.id === id);
const rowFacts = (r) => r.side.rows.map((x) => x.fact).sort();
const COST_WAY = { cost: 1, commute: 1 };
// Three flats of which none is better than another on cost and way: each is cheaper or closer.
const three = () => [mk("a", { monthly_eur: 800, commute_min: 30 }), mk("b", { monthly_eur: 900, commute_min: 20 }), mk("c", { monthly_eur: 1000, commute_min: 10 })];

// --- What counts, and "never say you picked before the visitor has chosen" ---

test("with no wishes given the defaults count and the result says nobody has chosen", () => {
  const flats = [mk("a", { night_db: 40, sun_h: 5, commute_min: 10, monthly_eur: 900, bike_theft: 900 }), mk("b", { night_db: 40, sun_h: 5, commute_min: 10, monthly_eur: 900, bike_theft: 100 })];
  for (const r of [compare(flats), compare(flats, {}), compare(flats, { wants: undefined })]) {
    assert.equal(r.chosen, false);
    assert.deepEqual([...r.counts].sort(), ["commute_min", "monthly_eur", "night_db", "sun_h"]);
    assert.equal(rankOf(r, "a"), rankOf(r, "b"), "bike theft does not count by default");
    assert.doesNotMatch(JSON.stringify(r), /you picked/i);
  }
});

test("with the visitor's wishes only those count, and the result says they were chosen", () => {
  const flats = [mk("a", { monthly_eur: 900, bike_theft: 900 }), mk("b", { monthly_eur: 900, bike_theft: 100 })];
  const r = compare(flats, { wants: { bike: 1, cost: 1, quiet: 0 } });
  assert.equal(r.chosen, true);
  assert.deepEqual([...r.counts].sort(), ["bike_theft", "monthly_eur"]);
  assert.ok(rankOf(r, "b") < rankOf(r, "a"));
  assert.deepEqual([...compare(flats, { wants: { child: 1 } }).counts].sort(), ["kitas_500m", "school_m"]);
});

// --- (a) ranks, shared ---

test("equal flats share a rank", () => {
  const r = compare([mk("a", { monthly_eur: 900 }), mk("b", { monthly_eur: 900 }), mk("c", { monthly_eur: 1200 })], { wants: { cost: 1 } });
  assert.equal(rankOf(r, "a"), 1);
  assert.equal(rankOf(r, "b"), 1);
  assert.ok(rankOf(r, "c") > 1);
});

test("flats about the same on everything that counts share a rank", () => {
  const way = compare([mk("a", { commute_min: 20 }), mk("b", { commute_min: 21 })], { wants: { commute: 1 } });
  assert.equal(rankOf(way, "a"), rankOf(way, "b"));
  const sun = compare([mk("a", { sun_h: 5 }), mk("b", { sun_h: 4.8 })], { wants: { sun: 1 } });
  assert.equal(rankOf(sun, "a"), rankOf(sun, "b"), "0.2 h, also where the computer says 0.20000000000000018");
  const crime = compare([mk("a", { break_ins: 100, bike_theft: 200 }), mk("b", { break_ins: 120, bike_theft: 210 })], { wants: { breakins: 1, bike: 1 } });
  assert.equal(rankOf(crime, "a"), rankOf(crime, "b"));
});

test("a flat that another beats never ranks above it, even when small differences add up in its favour", () => {
  // b is one minute, 0.2 h and a quarter of the break-ins behind a on three wishes, all about the same, and clearly dearer.
  const flats = [mk("b", { commute_min: 11, sun_h: 5.2, break_ins: 100, monthly_eur: 920 }), mk("a", { commute_min: 12, sun_h: 5, break_ins: 129, monthly_eur: 900 })];
  const r = compare(flats, { wants: { commute: 1, sun: 1, breakins: 1, cost: 1 } });
  assert.ok(rankOf(r, "a") <= rankOf(r, "b"));
});

test("a beaten flat does not share a rank with the flat that beats it, also when both are about the same as a third", () => {
  // b beats a. c is about the same as each of them and beaten by none.
  const flats = [mk("b", { commute_min: 10, sun_h: 5.0 }), mk("c", { commute_min: 11, sun_h: 5.2 }), mk("a", { commute_min: 12, sun_h: 5.2 })];
  const r = compare(flats, { wants: { commute: 1, sun: 1 } });
  assert.deepEqual([rankOf(r, "b"), rankOf(r, "c"), rankOf(r, "a")], [1, 1, 3]);
});

test("a flat over the limit or let by its owner's agent ranks after those that stay", () => {
  const flats = [mk("cheap", { monthly_eur: 700 }, { rent: 950 }), mk("dear", { monthly_eur: 1400 }, { rent: 800 })];
  const r = compare(flats, { wants: { cost: 1 }, limit: 900 });
  assert.ok(rankOf(r, "dear") < rankOf(r, "cheap"));
});

test("as today: rank() orders clearly different flats, rules a flat out over the rent limit, and ties keep the order added", () => {
  const flats = [mk("dear", { monthly_eur: 1400 }, { rent: 800 }), mk("cheap", { monthly_eur: 700 }, { rent: 950 })];
  assert.deepEqual(rank(flats, { cost: 1 }).map((x) => x.id), ["cheap", "dear"]);
  assert.deepEqual(rank(flats, { cost: 1 }, { rent: 900 }).map((x) => [x.id, x.out]), [["dear", false], ["cheap", true]]);
  assert.deepEqual(rank([mk("x", { monthly_eur: 900 }), mk("y", { monthly_eur: 900 })], { cost: 1 }).map((x) => x.id), ["x", "y"]);
});

// --- "About the same": each limit with its reason, and none without one ---

test("the way to the centre: 1 minute apart is about the same, 2 minutes are a difference", () => {
  const two = (b) => compare([mk("a", { commute_min: 20 }), mk("b", { commute_min: b })], { wants: { commute: 1 } });
  assert.deepEqual(rowFacts(two(21)), []);
  assert.deepEqual(rowFacts(two(19)), []);
  assert.deepEqual(rowFacts(two(22)), ["commute_min"]);
});

test("sun: 0.2 h apart is about the same, 0.3 h are a difference", () => {
  const two = (b) => compare([mk("a", { sun_h: 5 }), mk("b", { sun_h: b })], { wants: { sun: 1 } });
  assert.deepEqual(rowFacts(two(5.2)), []);
  assert.deepEqual(rowFacts(two(4.8)), []);
  assert.deepEqual(rowFacts(two(4.7)), ["sun_h"]);
});

for (const [fact, wish, same, differs, at] of [["break_ins", "breakins", 77, 70, 130], ["bike_theft", "bike", 85, 82, 118], ["street_robbery", "late", 76, 68, 132]]) {
  test(`${fact}: under its share apart is about the same, at it a difference`, () => {
    const two = (a, b) => compare([mk("a", { [fact]: a }), mk("b", { [fact]: b })], { wants: { [wish]: 1 } });
    assert.deepEqual(rowFacts(two(100, same)), []);
    assert.deepEqual(rowFacts(two(same, 100)), []);
    assert.deepEqual(rowFacts(two(100, differs)), [fact]);
    assert.deepEqual(rowFacts(two(100, at)), [fact], "exactly the share above the smaller rate");
    assert.deepEqual(rowFacts(two(1000, differs * 10)), [fact], "a share, not a number of cases");
  });
}

test("monthly cost, Kitas, school, shop and night noise have no limit: any difference counts", () => {
  for (const [wish, a, b, fact] of [
    ["cost", { monthly_eur: 900 }, { monthly_eur: 901 }, "monthly_eur"],
    ["child", { kitas_500m: 5, school_m: 300 }, { kitas_500m: 6, school_m: 300 }, "kitas_500m"],
    ["child", { kitas_500m: 5, school_m: 300 }, { kitas_500m: 5, school_m: 301 }, "school_m"],
    ["groceries", { supermarket_m: 200 }, { supermarket_m: 201 }, "supermarket_m"],
    // The figures on the walls come with decimals and no stated error in dB, so no limit is used.
    ["quiet", { night_db: 40 }, { night_db: 41 }, "night_db"],
  ]) {
    const r = compare([mk("a", a), mk("b", b)], { wants: { [wish]: 1 } });
    assert.deepEqual(rowFacts(r), [fact], fact);
    assert.notEqual(rankOf(r, "a"), rankOf(r, "b"), fact);
  }
});

test("every limit is written down with its reason, and only these five exist", () => {
  assert.ok(LIMITS, "js/compare.js exports LIMITS");
  assert.deepEqual(Object.keys(LIMITS).sort(), ["bike_theft", "break_ins", "commute_min", "street_robbery", "sun_h"]);
  assert.deepEqual([LIMITS.commute_min.limit, LIMITS.sun_h.limit], [1, 0.2]);
  for (const [fact, l] of Object.entries(LIMITS)) assert.ok(l.reason?.length > 20 && !l.reason.includes(String.fromCharCode(8212)), fact);
  assert.match(LIMITS.commute_min.reason, /whole minutes/i);
  assert.match(LIMITS.sun_h.reason, /10 minutes/i);
  for (const fact of ["break_ins", "bike_theft", "street_robbery"]) assert.match(LIMITS[fact].reason, /143 areas.*2020.*2025|2020.*2025.*143 areas/i, fact);
});

test("the crime limits are the median change of an area's rate from one year to the next, 143 areas, 2020 to 2025", () => {
  const { groups, areas } = JSON.parse(readFileSync(new URL("../data/baked/crime.json", import.meta.url)));
  assert.equal(Object.keys(areas).length, 143);
  const median = (group) => {
    const i = groups.indexOf(group);
    const changes = Object.values(areas).flatMap((a) => [2020, 2021, 2022, 2023, 2024].flatMap((y) => (a.years[y][i] ? [Math.abs(a.years[y + 1][i] - a.years[y][i]) / a.years[y][i]] : []))).sort((x, z) => x - z);
    const half = changes.length >> 1;
    return Math.round(100 * (changes.length % 2 ? changes[half] : (changes[half - 1] + changes[half]) / 2));
  };
  const found = [median("Wohnraumeinbruch"), median("Fahrraddiebstahl"), median("Straßenraub, Handtaschen-raub")];
  assert.deepEqual(found, [30, 18, 32]);
  assert.deepEqual(["break_ins", "bike_theft", "street_robbery"].map((f) => Math.round(100 * LIMITS?.[f]?.limit)), found);
});

// --- "A flat loses only if it loses even in its best case" ---

const many = (flat, opts = {}) => compare([...three(), flat], { wants: COST_WAY, ...opts });

test("40 or 62 dB counts as 40: a flat is not set aside for its louder possibility", () => {
  const frontier = [mk("a", { night_db: 41, monthly_eur: 900 }), mk("b", { night_db: 35, monthly_eur: 1100 }), mk("c", { night_db: 50, monthly_eur: 700 })];
  const open = mk("x", { monthly_eur: 950 }, { open: [nights(40, 62)] });
  const r = compare([...frontier, open], { wants: { quiet: 1, cost: 1 } });
  assert.deepEqual(gone(r), []);
  // Loses even as 40: dearer than a flat at 39 dB.
  const beaten = compare([mk("a", { night_db: 39, monthly_eur: 900 }), ...frontier.slice(1), open], { wants: { quiet: 1, cost: 1 } });
  assert.deepEqual(gone(beaten), ["x"]);
  assert.equal(row(beaten, "x").check.by, "a");
});

test("the other flat counts with its worst case: 30 or 55 dB does not beat 45 dB", () => {
  const flats = [mk("a", { monthly_eur: 900 }, { open: [nights(30, 55)] }), mk("x", { night_db: 45, monthly_eur: 950 }), mk("c", { night_db: 50, monthly_eur: 700 }), mk("d", { night_db: 60, monthly_eur: 600 })];
  assert.deepEqual(gone(compare(flats, { wants: { quiet: 1, cost: 1 } })), []);
});

test("a listed range of the monthly cost counts with its lower sum for that flat and its upper sum for the other", () => {
  const range = { range: [900, 1100] };
  assert.deepEqual(gone(many(mk("x", { monthly_eur: range, commute_min: 40 }))), ["x"], "900 and 40 min: dearer than a's 800 and slower");
  const cheap = compare([mk("a", { monthly_eur: 950, commute_min: 30 }), mk("y", { monthly_eur: 700, commute_min: 40 }), mk("z", { monthly_eur: 1200, commute_min: 10 }), mk("x", { monthly_eur: range, commute_min: 30 })], { wants: COST_WAY });
  assert.ok(!gone(cheap).includes("x"), "900 is cheaper than 950");
  const beats = compare([mk("r", { monthly_eur: range, commute_min: 20 }), mk("x", { monthly_eur: 1000, commute_min: 25 }), mk("y", { monthly_eur: 700, commute_min: 40 }), mk("z", { monthly_eur: 1500, commute_min: 5 })], { wants: COST_WAY });
  assert.ok(!gone(beats).includes("x"), "r may cost 1,100, which is more than x");
});

test("better means at least about the same on every wish that counts, and better beyond the limit on one", () => {
  // y is dearer than x and z slower, so only a can beat x.
  const two = (a, x) => gone(compare([mk("a", a), mk("y", { monthly_eur: 1500, commute_min: 5 }), mk("z", { monthly_eur: 700, commute_min: 60 }), mk("x", x)], { wants: COST_WAY }));
  assert.deepEqual(two({ monthly_eur: 800, commute_min: 30 }, { monthly_eur: 1100, commute_min: 29 }), ["x"], "one minute slower is about the same");
  assert.deepEqual(two({ monthly_eur: 800, commute_min: 30 }, { monthly_eur: 1100, commute_min: 28 }), [], "two minutes slower is not");
  assert.ok(two({ monthly_eur: 1100, commute_min: 30 }, { monthly_eur: 1100, commute_min: 32 }).includes("x"), "equal cost and two minutes slower");
  assert.deepEqual(gone(compare([mk("a", { commute_min: 20 }), mk("x", { commute_min: 21 }), mk("y", { commute_min: 20 }), mk("z", { commute_min: 21 })], { wants: { commute: 1 } })), [], "about the same beats nobody");
});

// --- "A missing figure never sets a flat aside, say not enough known" ---

test("a flat that lacks a figure that counts is not set aside, and the result says not enough known", () => {
  for (const x of [mk("x", { monthly_eur: 1500 }), mk("x", { commute_min: 50 }), mk("x", {})]) {
    const r = many(x);
    assert.ok(!gone(r).includes("x"));
    const said = r.unknown.find((u) => u.id === "x");
    assert.equal(said?.says, "not enough known");
    assert.deepEqual([...said.facts].sort(), ["commute_min", "monthly_eur"].filter((f) => !x.facts[f]));
  }
  assert.deepEqual(compare(three(), { wants: COST_WAY }).unknown, []);
});

test("a flat with a missing figure is not better on everything that counts", () => {
  const r = compare([mk("a", { monthly_eur: 500 }), mk("x", { monthly_eur: 1500, commute_min: 30 }), mk("y", { monthly_eur: 1400, commute_min: 35 }), mk("z", { monthly_eur: 1600, commute_min: 25 })], { wants: COST_WAY });
  assert.ok(r.canGo.every((g) => g.check.by !== "a"));
});

test("a bedroom side whose wall the city did not calculate leaves the night figure unknown", () => {
  const x = mk("x", { monthly_eur: 1500 }, { open: [sideQ({ sun_h: 1 }, { night_db: 60, sun_h: 6 })] });
  const r = compare([mk("a", { night_db: 35, monthly_eur: 800 }), mk("b", { night_db: 30, monthly_eur: 900 }), mk("c", { night_db: 40, monthly_eur: 700 }), x], { wants: { quiet: 1, cost: 1 } });
  assert.ok(!gone(r).includes("x"));
  assert.deepEqual(r.unknown.find((u) => u.id === "x")?.facts, ["night_db"]);
});

test("without a rent the 650 and 1,600 of the rent question are no figures of the flat", () => {
  const x = mk("x", { commute_min: 45 }, { open: [rentQ] });
  const r = many(x);
  assert.ok(!gone(r).includes("x"));
  assert.deepEqual(r.unknown.find((u) => u.id === "x")?.facts, ["monthly_eur"]);
  const side = compare([x, mk("a", { monthly_eur: 900, commute_min: 45 })], { wants: COST_WAY });
  assert.doesNotMatch(JSON.stringify(side.side), /650|1600/);
});

test("a flat that lacks a figure that counts can still go for a reason that is exact", () => {
  const r = many(mk("x", {}, { rent: 1300 }), { limit: 1000 });
  assert.equal(row(r, "x")?.reason, "limit");
});

// --- Up to 3 flats: side by side, only what differs, "See X first" ---

test("up to 3 flats: the rows are only what differs, each with every flat's figure", () => {
  const flats = [mk("a", { monthly_eur: 900, commute_min: 20, sun_h: 5, night_db: 40 }), mk("b", { monthly_eur: 1000, commute_min: 21, sun_h: 5.1, night_db: 40 })];
  for (const list of [flats, [...flats, mk("c", { monthly_eur: 900, commute_min: 20, sun_h: 5, night_db: 40 })]]) {
    const r = compare(list);
    assert.deepEqual(rowFacts(r), ["monthly_eur"]);
    assert.deepEqual(r.side.rows[0].of.b, { best: 1000, worst: 1000 });
    assert.deepEqual(r.canGo, []);
  }
});

test("a range shows both ends, and two equal ranges are no difference", () => {
  const same = compare([mk("a", {}, { open: [nights(40, 62)] }), mk("b", {}, { open: [nights(40, 62)] })], { wants: { quiet: 1 } });
  assert.deepEqual(rowFacts(same), []);
  const r = compare([mk("a", {}, { open: [nights(40, 62)] }), mk("b", { night_db: 40 })], { wants: { quiet: 1 } });
  assert.deepEqual(r.side.rows[0].of.a, { best: 40, worst: 62 });
});

// BH-025
test("See X first: the flat ranked first, one true line for it and one true line against it", () => {
  const r = compare([mk("a", { monthly_eur: 1200, commute_min: 30 }), mk("b", { monthly_eur: 700, commute_min: 25 }), mk("c", { monthly_eur: 1300, commute_min: 10 })], { wants: COST_WAY });
  const { first } = r.side;
  assert.equal(first.id, "b");
  assert.equal(rankOf(r, "b"), 1);
  assert.equal(first.for.fact, "monthly_eur");
  assert.ok(["a", "c"].includes(first.for.than));
  assert.deepEqual(first.against, { fact: "commute_min", than: "c" });
});

test("See X first: nothing is made up against a flat that is behind on nothing, and equal flats get no first", () => {
  const clear = compare([mk("a", { monthly_eur: 700, commute_min: 10 }), mk("b", { monthly_eur: 900, commute_min: 20 })], { wants: COST_WAY });
  assert.equal(clear.side.first.id, "a");
  assert.equal(clear.side.first.against, null);
  const close = compare([mk("a", { monthly_eur: 700, commute_min: 11 }), mk("b", { monthly_eur: 900, commute_min: 10 })], { wants: COST_WAY });
  assert.equal(close.side.first.against, null, "one minute is about the same and no line against it");
  const equal = compare([mk("a", { commute_min: 20 }), mk("b", { commute_min: 21 })], { wants: { commute: 1 } });
  assert.equal(equal.side.first, null);
});

test("See X first is never a flat that is over the limit or let", () => {
  const over = compare([mk("a", { monthly_eur: 700 }, { rent: 950 }), mk("b", { monthly_eur: 1200 }, { rent: 800 })], { wants: { cost: 1 }, limit: 900 });
  assert.notEqual(over.side.first?.id, "a");
  const taken = settle({ flats: [mk("a", { monthly_eur: 700 }, { open: [genuineQ] }), mk("b", { monthly_eur: 1200 })] }, { flat: "a", fact: "genuine", value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-27" }).flats;
  assert.notEqual(compare(taken, { wants: { cost: 1 } }).side.first?.id, "a");
});

test("4 flats are not compared side by side", () => {
  assert.equal(compare([...three(), mk("d", { monthly_eur: 1100, commute_min: 5 })], { wants: COST_WAY }).side, null);
});

// --- More than 3 flats: each with one reason that can be checked ---

test("more than 3 flats: a flat that another beats can go, with that flat and on what", () => {
  const r = many(mk("x", { monthly_eur: 1100, commute_min: 40 }));
  assert.deepEqual(gone(r), ["x"]);
  const g = row(r, "x");
  assert.equal(g.reason, "beaten");
  assert.ok(["a", "b", "c"].includes(g.check.by));
  assert.ok(g.check.on.length && g.check.on.every((f) => ["monthly_eur", "commute_min"].includes(f)));
});

test("3 flats: nothing can go, and a hard sign flat does not make them 4", () => {
  const flats = [mk("a", { monthly_eur: 800 }), mk("b", { monthly_eur: 900 }), mk("c", { monthly_eur: 1000 })];
  assert.deepEqual(compare(flats, { wants: { cost: 1 } }).canGo, []);
  const r = compare([...flats, mk("scam", { monthly_eur: 300 })], { wants: { cost: 1 }, hard: ["scam"] });
  assert.deepEqual(r.canGo, []);
  assert.ok(r.side);
});

test("over the visitor's own limit: the limit and the rent are given to check it", () => {
  const r = many(mk("x", { monthly_eur: 700, commute_min: 5 }, { rent: 1001 }), { limit: 1000 });
  assert.deepEqual(gone(r), ["x"]);
  assert.equal(row(r, "x").reason, "limit");
  assert.deepEqual(row(r, "x").check, { limit: 1000, rent: 1001 });
});

test("an answered cold rent over the limit counts too", () => {
  const flats = settle({ flats: [...three(), mk("x", { commute_min: 5 }, { open: [rentQ] })] }, { flat: "x", fact: "rent", value: 1200, source: "message", by: "the owner", date: "2026-12-27" }).flats;
  assert.deepEqual(row(compare(flats, { wants: COST_WAY, limit: 1000 }), "x")?.check, { limit: 1000, rent: 1200 });
});

test("no limit, a rent at the limit, no rent known, or only a high monthly cost: nothing is over the limit", () => {
  const x = (more, values = { monthly_eur: 700, commute_min: 40 }) => mk("x", values, more);
  assert.deepEqual(gone(many(x({ rent: 5000 }))), []);
  assert.deepEqual(gone(many(x({ rent: 1000 }), { limit: 1000 })), []);
  assert.deepEqual(gone(many(x({}), { limit: 500 })), []);
  assert.deepEqual(gone(many(x({}, { monthly_eur: 1300, commute_min: 5 }), { limit: 1000 })), [], "the monthly cost is not the rent");
});

const answered = (source, by) => settle({ flats: [...three(), mk("x", { monthly_eur: 700, commute_min: 5 }, { open: [genuineQ] })] }, { flat: "x", fact: "genuine", value: "no", source, by, date: "2026-12-27" }).flats;

// BH-030
test("the owner's agent says it is let: which site answered and when", () => {
  const r = compare(answered("site", "Lindenhof Homes"), { wants: COST_WAY });
  assert.deepEqual(gone(r), ["x"]);
  assert.equal(row(r, "x").reason, "let");
  assert.deepEqual(row(r, "x").check, { site: "Lindenhof Homes", date: "2026-12-27" });
});

// BH-030
test("a no by message, by card or typed by the visitor is not the owner's agent saying it is let", () => {
  for (const source of ["message", "card", "visitor"]) assert.ok(compare(answered(source, "the owner"), { wants: COST_WAY }).canGo.every((g) => g.reason !== "let"), source);
});

test("a row has exactly one reason, also when several apply", () => {
  const flats = settle({ flats: [...three(), mk("x", { monthly_eur: 1500, commute_min: 50 }, { rent: 1300, open: [genuineQ] })] }, { flat: "x", fact: "genuine", value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-27" }).flats;
  const r = compare(flats, { wants: COST_WAY, limit: 1000 });
  assert.equal(r.canGo.filter((g) => g.id === "x").length, 1);
  assert.equal(row(r, "x").reason, "let");
});

test("a flat that goes anyway is not the one that beats another", () => {
  // Without its rent, "best" would beat all three.
  const flats = [mk("best", { monthly_eur: 500, commute_min: 5 }, { rent: 2000 }), ...three()];
  const r = compare(flats, { wants: COST_WAY, limit: 1000 });
  assert.deepEqual(gone(r), ["best"]);
});

test("the reason names a flat that stays, also where small differences would go round in a circle", () => {
  const flats = [mk("a", { commute_min: 10, sun_h: 5, monthly_eur: 900 }), mk("b", { commute_min: 11, sun_h: 5.4, monthly_eur: 900 }), mk("c", { commute_min: 12, sun_h: 5.2, monthly_eur: 900 }), mk("d", { commute_min: 9, sun_h: 4.7, monthly_eur: 900 })];
  const r = compare(flats, { wants: { commute: 1, sun: 1, cost: 1 } });
  assert.ok(r.canGo.length < 4);
  for (const g of r.canGo) assert.ok(!gone(r).includes(g.check.by));
});

test("what speaks for the flat that would go is named, and only what is true", () => {
  const rest = three().map((f) => ({ ...f, facts: { ...f.facts, bike_theft: { value: 800 } } }));
  const beaten = compare([...rest, mk("x", { monthly_eur: 1100, commute_min: 40, bike_theft: 200 })], { wants: COST_WAY });
  assert.deepEqual(row(beaten, "x").for, ["bike_theft"]);
  const over = compare([...rest, mk("x", { monthly_eur: 700, commute_min: 40, bike_theft: 790 }, { rent: 2000 })], { wants: COST_WAY, limit: 1000 });
  assert.ok(row(over, "x").for.includes("monthly_eur"));
  assert.ok(!row(over, "x").for.includes("commute_min"));
  assert.ok(!row(over, "x").for.includes("bike_theft"), "790 and 800 are about the same");
  assert.deepEqual(row(compare([...rest, mk("x", { monthly_eur: 1100, commute_min: 40, bike_theft: 800 })], { wants: COST_WAY }), "x").for, []);
});

// --- A flat with a hard warning is never ranked or compared ---

test("a flat with a hard sign is listed apart and is in no rank, row, reason or question", () => {
  const scam = mk("scam", { monthly_eur: 300, commute_min: 1 }, { rent: 200, open: [genuineQ] });
  for (const others of [three().slice(0, 2), [...three(), mk("x", { monthly_eur: 1100, commute_min: 40 })]]) {
    const r = compare([scam, ...others], { wants: COST_WAY, limit: 2000, hard: ["scam"] });
    assert.deepEqual(r.hard, ["scam"]);
    const { hard, ...rest } = r;
    assert.doesNotMatch(JSON.stringify(rest), /scam/);
  }
  assert.deepEqual(compare([scam], { hard: ["scam"] }).ranks, []);
  assert.deepEqual(compare(three(), { wants: COST_WAY }).hard, []);
});

// --- The one question that can still remove a flat ---

// None of a, b, c, e is better than another on noise and cost. x can go only if its bedroom faces the street.
const loud = () => [mk("a", { night_db: 35, monthly_eur: 1300 }), mk("b", { night_db: 45, monthly_eur: 900 }), mk("c", { night_db: 50, monthly_eur: 800 }), mk("e", { night_db: 55, monthly_eur: 700 })];
const QUIET = { wants: { quiet: 1, cost: 1 } };

test("the question whose answer can still remove a flat is given", () => {
  const r = compare([...loud(), mk("x", { monthly_eur: 1000 }, { open: [nights(40, 62)] })], QUIET);
  assert.deepEqual(r.canGo, []);
  assert.deepEqual([r.question.flat, r.question.owner, r.question.asks], ["x", "manager", ["side"]]);
});

test("with a rent limit, the unknown rent is such a question", () => {
  const flats = [...three().map((f, i) => ({ ...f, rent: 600 + i })), mk("x", { commute_min: 5 }, { open: [rentQ] })];
  const r = compare(flats, { wants: COST_WAY, limit: 900 });
  assert.deepEqual([r.question?.flat, r.question?.asks], ["x", ["rent"]]);
});

test("is it still on offer can remove a flat", () => {
  const r = compare([...three(), mk("x", { monthly_eur: 700, commute_min: 40 }, { open: [genuineQ] })], { wants: COST_WAY });
  assert.deepEqual([r.question?.flat, r.question?.asks], ["x", ["genuine"]]);
});

test("no question when no answer can remove a flat", () => {
  assert.equal(compare(loud(), QUIET).question, null);
  assert.equal(compare([...loud(), mk("x", { monthly_eur: 1000 }, { open: [nights(36, 40)] })], QUIET).question, null, "stays either way");
  assert.equal(compare([...loud(), mk("x", { monthly_eur: 1000 }, { open: [nights(60, 62)] })], QUIET).question, null, "goes either way, no question about it");
  assert.equal(compare([...loud(), mk("x", { night_db: 40, monthly_eur: 1000 }, { open: [heatingQ] })], QUIET).question, null, "heating is none of the three reasons");
  assert.equal(compare([...loud(), mk("x", { night_db: 40, monthly_eur: 1000 }, { open: [rentQ] })], QUIET).question, null, "no rent limit");
});

test("as today: questions() asks about the bedroom when an answer can change the first place, and nothing when none can", () => {
  const flats = [mk("a", { night_db: 45 }), mk("x", {}, { open: [nights(40, 62)] })];
  assert.deepEqual(questions(flats, { quiet: 1 }).map((q) => [q.flat, q.asks]), [["x", ["side"]]]);
  assert.deepEqual(questions([mk("a", { night_db: 35 }), flats[1]], { quiet: 1 }), []);
});

// --- Generated lists of 1 to 12 flats with ranges, missing figures and ties ---

const POOL = {
  night_db: [38, 40, 41, 45, 62], sun_h: [0.4, 4.8, 5, 5.3, 8], commute_min: [12, 13, 15, 28], monthly_eur: [700, 900, 901, 1200],
  street_robbery: [38, 55, 74, 464], break_ins: [100, 120, 237, 313], bike_theft: [182, 210, 425, 1149],
  kitas_500m: [1, 5, 6], school_m: [175, 176, 781], supermarket_m: [200, 201, 426],
};
const SHARE = { break_ins: 0.3, bike_theft: 0.18, street_robbery: 0.32 };
const HIGHER = new Set(["sun_h", "kitas_500m"]);
/** The written rule, told again here: is a about the same as b? */
const about = (fact, a, b) => (SHARE[fact] ? a === b || Math.abs(a - b) < SHARE[fact] * Math.min(a, b) - 1e-9
  : Math.abs(a - b) <= ({ commute_min: 1, sun_h: 0.2 }[fact] ?? 0) + 1e-9);
const better = (fact, a, b) => !about(fact, a, b) && (HIGHER.has(fact) ? a > b : a < b);
/** { best, worst } of a generated flat, or null where no figure is known. */
function spread(flat, fact) {
  const f = flat.facts[fact];
  const all = f ? f.range ?? [f.value] : (flat.open.find((q) => q.id === "side")?.options ?? []).map((o) => o.sets[fact]);
  if (!all.length || all.some((v) => v == null)) return null;
  const [low, high] = [Math.min(...all), Math.max(...all)];
  return HIGHER.has(fact) ? { best: high, worst: low } : { best: low, worst: high };
}
const beats = (b, a, counts) => {
  const pairs = counts.map((f) => [f, spread(b, f)?.worst, spread(a, f)?.best]);
  return pairs.every(([, mine, theirs]) => mine != null && theirs != null)
    && pairs.every(([f, mine, theirs]) => !better(f, theirs, mine)) && pairs.some(([f, mine, theirs]) => better(f, mine, theirs));
};

function generate(seed) {
  let n = seed;
  const random = () => ((n = (n * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 5; i++) random();
  const pick = (list) => list[Math.floor(random() * list.length)];
  const wishes = Object.keys(DEMANDS).filter(() => random() < 0.25);
  if (!wishes.length) wishes.push(pick(Object.keys(DEMANDS)));
  const flats = [];
  const count = 1 + (seed % 12);
  for (let i = 0; i < count; i++) {
    // A tie: this flat is a copy of an earlier one.
    if (flats.length && random() < 0.15) { flats.push({ ...structuredClone(pick(flats)), id: `f${i}` }); continue; }
    const values = Object.fromEntries(Object.entries(POOL).filter(() => random() < 0.93).map(([k, list]) => [k, pick(list)]));
    const more = { open: [] };
    if (values.monthly_eur && random() < 0.15) values.monthly_eur = { range: [values.monthly_eur, values.monthly_eur + 200] };
    if (random() < 0.25) {
      delete values.night_db;
      delete values.sun_h;
      more.open.push(sideQ({ night_db: pick(POOL.night_db), sun_h: pick(POOL.sun_h) }, { night_db: pick(POOL.night_db), sun_h: pick(POOL.sun_h) }));
    }
    if (random() < 0.8) more.rent = pick([600, 900, 1000, 1400]);
    flats.push(mk(`f${i}`, values, more));
  }
  const limit = random() < 0.4 ? 1000 : undefined;
  const hard = flats.filter(() => random() < 0.08).map((f) => f.id);
  return { flats, opts: { wants: Object.fromEntries(wishes.map((w) => [w, 1])), limit, hard }, random };
}
const SEEDS = Array.from({ length: 600 }, (_, i) => i + 1);

test("generated lists: nobody is set aside for a missing figure, and a beaten flat is beaten in its best case", () => {
  let beaten = 0;
  for (const seed of SEEDS) {
    const { flats, opts } = generate(seed);
    const before = structuredClone(flats);
    const r = compare(flats, opts);
    assert.deepEqual(flats, before, "the input is not changed");
    const byId = new Map(flats.map((f) => [f.id, f]));
    const fine = flats.filter((f) => !opts.hard.includes(f.id));
    const over = fine.filter((f) => opts.limit != null && f.rent > opts.limit).map((f) => f.id);
    const staying = fine.filter((f) => !gone(r).includes(f.id));
    assert.deepEqual(r.ranks.map((x) => x.id).sort(), fine.map((f) => f.id).sort(), `seed ${seed}`);
    assert.equal(new Set(gone(r)).size, r.canGo.length, `seed ${seed}: one reason each`);
    if (fine.length <= 3) { assert.deepEqual(r.canGo, [], `seed ${seed}`); continue; }
    for (const g of r.canGo) {
      const flat = byId.get(g.id);
      if (g.reason === "limit") { assert.ok(over.includes(g.id), `seed ${seed}`); continue; }
      assert.equal(g.reason, "beaten", `seed ${seed}`);
      beaten += 1;
      for (const fact of r.counts) assert.ok(spread(flat, fact), `seed ${seed}: ${g.id} lacks ${fact}`);
      assert.ok(staying.some((f) => f.id === g.check.by), `seed ${seed}: the flat that beats it stays`);
      assert.ok(beats(byId.get(g.check.by), flat, r.counts), `seed ${seed}: ${g.check.by} does not beat ${g.id}`);
      assert.ok(g.check.on.length, `seed ${seed}`);
      for (const fact of g.check.on) assert.ok(better(fact, spread(byId.get(g.check.by), fact).worst, spread(flat, fact).best), `seed ${seed}: ${fact}`);
      assert.ok(rankOf(r, g.check.by) < rankOf(r, g.id), `seed ${seed}: the flat that beats it ranks higher`);
    }
    for (const id of over) assert.ok(gone(r).includes(id), `seed ${seed}: over the limit`);
    // Nothing is held back: a flat that a staying flat beats is offered.
    for (const a of staying) assert.ok(!staying.some((b) => beats(b, a, r.counts)), `seed ${seed}: ${a.id} is beaten and not listed`);
    assert.ok(staying.length || over.length === fine.length, `seed ${seed}: somebody stays`);
  }
  assert.ok(beaten > 30, `the lists reach the rule (${beaten})`);
});

test("generated lists: the result does not depend on the order of the list, and equal flats share a rank", () => {
  let ties = 0;
  for (const seed of SEEDS) {
    const { flats, opts, random } = generate(seed);
    const shape = (r) => ({
      ranks: Object.fromEntries(r.ranks.map((x) => [x.id, x.rank])),
      canGo: r.canGo.map((g) => [g.id, g.reason, g.check.by ?? null, [...(g.check.on ?? [])].sort(), [...g.for].sort()]).sort(),
      first: r.side?.first ?? null,
      rows: r.side ? rowFacts(r) : null,
      question: r.question,
      unknown: r.unknown.map((u) => [u.id, [...u.facts].sort()]).sort(),
      hard: [...r.hard].sort(),
    });
    const r = compare(flats, opts);
    const shuffled = flats.map((f) => [random(), f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f);
    for (const other of [[...flats].reverse(), shuffled]) assert.deepEqual(shape(compare(other, opts)), shape(r), `seed ${seed}`);
    const key = (f) => JSON.stringify({ ...f, id: 0 });
    for (const a of flats) for (const b of flats) {
      if (a === b || opts.hard.includes(a.id) || opts.hard.includes(b.id) || key(a) !== key(b)) continue;
      ties += 1;
      assert.equal(rankOf(r, a.id), rankOf(r, b.id), `seed ${seed}: ${a.id} and ${b.id}`);
    }
  }
  assert.ok(ties > 30, "the lists hold ties");
});

// --- The listing's word about the bedroom is a claim: the question stays open ---

test("a side the listing only claims counts both ways: it sets no flat aside, and its own flat is not set aside for it", () => {
  const claimed = (db) => ({ ...nights(39, 60), said: true, db });
  const claim = mk("claim", { night_db: 39, monthly_eur: 900 }, { open: [claimed()] });
  const flats = [claim, mk("x", { night_db: 45, monthly_eur: 950 }), mk("c", { night_db: 50, monthly_eur: 700 }), mk("d", { night_db: 60, monthly_eur: 600 })];
  const r = compare(flats, { wants: { quiet: 1, cost: 1 } });
  assert.deepEqual(gone(r), [], "if the street side is true, claim does not beat x");
  // Its own claim of the street side does not set it aside: in its best case it is on the yard.
  const own = mk("claim", { night_db: 60, monthly_eur: 950 }, { open: [claimed()] });
  assert.deepEqual(gone(compare([own, mk("a", { night_db: 45, monthly_eur: 900 }), ...flats.slice(2)], { wants: { quiet: 1, cost: 1 } })), []);
});

test("a claimed side whose other wall the city did not calculate leaves the night figure unknown", () => {
  const x = mk("x", { night_db: 39, sun_h: 1, monthly_eur: 1500 }, { open: [{ ...sideQ({ night_db: 39, sun_h: 1 }, { sun_h: 6 }), said: true }] });
  const r = compare([x, ...loud().slice(0, 3)], QUIET);
  assert.ok(!gone(r).includes("x"));
  assert.deepEqual(r.unknown.find((u) => u.id === "x")?.facts, ["night_db"]);
});

// --- "See X first": the lines name the largest differences, and never one fact twice ---

// BH-025
test("See X first on the three samples: for Marzahn its cost, not 2 dB, and two different facts", () => {
  const r = compare(FLATS.map((f) => ({ ...f, open: stillAsked(f) })));
  const { first } = r.side;
  assert.equal(first.id, "marzahn");
  assert.equal(first.for.fact, "monthly_eur");
  assert.ok(first.against);
  assert.notEqual(first.against.fact, first.for.fact);
});

// BH-025
test("See X first: where the first flat is in the middle on its strongest fact, the two lines still differ", () => {
  // a is far cheaper than b and dearer than c. It is closer than c and farther than none.
  const r = compare([mk("a", { monthly_eur: 800, commute_min: 20 }), mk("b", { monthly_eur: 1500, commute_min: 20 }), mk("c", { monthly_eur: 750, commute_min: 40 })], { wants: COST_WAY });
  const { first } = r.side;
  assert.equal(first.id, "a");
  assert.deepEqual(first.for, { fact: "commute_min", than: "c" });
  assert.deepEqual(first.against, { fact: "monthly_eur", than: "c" });
});

// --- A flat that is let or over the limit is in no line and no row ---

// BH-025
test("See X first and the rows leave out a flat that is let or over the limit", () => {
  const let_ = { got: { genuine: { value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-27" } } };
  const flats = [mk("a", { monthly_eur: 900, commute_min: 20 }), mk("b", { monthly_eur: 1000, commute_min: 30 })];
  for (const [out, opts] of [[mk("gone", { monthly_eur: 500, commute_min: 5 }, let_), {}], [mk("gone", { monthly_eur: 500, commute_min: 5 }, { rent: 2000 }), { limit: 1000 }]]) {
    const r = compare([...flats, out], { wants: COST_WAY, ...opts });
    assert.equal(r.side.first.id, "a");
    assert.equal(r.side.first.against, null);
    assert.doesNotMatch(JSON.stringify(r.side), /gone/);
  }
});

// --- Repair round 2: who can say "let", which question is asked first, and shared ranks ---

const free = () => [...three(), mk("x", { monthly_eur: 700, commute_min: 5 }, { open: [genuineQ] })];
// An answer card as the page takes it (ui/store.js cardSaid): a typed code is a message by "answer card".
const card = (flats, id, more = {}) => cardSaid({ flats, history: [] }, id, { known: true, by: "card", answers: { offer: "no" }, as_of: "2026-12-27", ...more }, "2026-12-27").state.flats;

// BH-030
test("a site that does not know the flat does not say it is let", () => {
  const flats = answered("site", "Lindenhof Homes").map((f) => (f.id === "x" ? { ...f, company: { name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-27" } } : f));
  assert.ok(compare(flats, { wants: COST_WAY }).canGo.every((g) => g.reason !== "let"));
});

// BH-029
test("the owner's answer card says not on offer: that is let, checked by the card and its date", () => {
  const r = compare(card(free(), "x"), { wants: COST_WAY });
  assert.deepEqual(row(r, "x")?.reason, "let");
  assert.deepEqual(row(r, "x").check, { site: "answer card", date: "2026-12-27" });
});

// BH-029
test("a trial card is no owner and says nothing is let", () => {
  assert.ok(compare(answered("trial", "trial card, not a real owner"), { wants: COST_WAY }).canGo.every((g) => g.reason !== "let"));
});

test("a question that removes a flat by any answer comes before 'is it on offer', and what is asked can list a flat", () => {
  const flats = [...loud().slice(0, 3), { ...loud()[3], open: [genuineQ] }, mk("x", { monthly_eur: 1000 }, { open: [nights(40, 62)] })];
  const { question } = compare(flats, QUIET);
  assert.deepEqual([question.flat, question.asks], ["x", ["side"]]);
  const told = settle({ flats }, { flat: "x", fact: "side", value: "street", source: "message", by: "the manager", date: "2026-12-27" }).flats;
  assert.deepEqual(gone(compare(told, QUIET)), ["x"]);
  // Where only "is it on offer" is left, the answer card is the source that lists the flat.
  const last = free();
  const asked = compare(last, { wants: COST_WAY }).question;
  assert.deepEqual(asked.asks, ["genuine"]);
  assert.ok(gone(compare(card(last, asked.flat), { wants: COST_WAY })).includes(asked.flat));
});

test("a flat about the same as one that shares the first rank shares it too, whatever stands between them", () => {
  const r = compare([mk("a", { monthly_eur: 900, commute_min: 20 }), mk("b", { monthly_eur: 900, commute_min: 21 }), mk("c", { monthly_eur: 1185, commute_min: 10 })], { wants: COST_WAY });
  assert.deepEqual(r.ranks, [{ id: "a", rank: 1 }, { id: "b", rank: 1 }, { id: "c", rank: 3 }]);
  assert.equal(r.side.first, null);
});

// --- Repair round 3: an answered question is not asked again, and more than 3 flats with nothing left to do ---

const DAY = "2026-12-27";
const pasted = (flats, id, fact, value) => settle({ flats }, { flat: id, fact, value, source: "message", by: "the owner, by message", date: DAY }).flats;

test("a yes that stays a claim, by card, pasted or from a trial card, is not asked again", () => {
  for (const yes of [(f, id) => card(f, id, { answers: { offer: "yes" } }), (f, id) => cardSaid({ flats: f, history: [], wants: {} }, id, { known: true, by: "card", answers: { offer: "yes" }, trial: true, as_of: DAY }, DAY).state.flats, (f, id) => pasted(f, id, "genuine", "yes")]) {
    const flats = free();
    assert.deepEqual(compare(flats, { wants: COST_WAY }).question?.asks, ["genuine"]);
    assert.equal(compare(yes(flats, "x"), { wants: COST_WAY }).question, null);
  }
});

test("the next flat's unanswered question is asked, not the answered one", () => {
  const flats = [...free(), mk("y", { monthly_eur: 600, commute_min: 60 }, { open: [genuineQ] })];
  const first = compare(flats, { wants: COST_WAY }).question.flat;
  const next = compare(pasted(flats, first, "genuine", "yes"), { wants: COST_WAY }).question;
  assert.ok(next && next.flat !== first);
});

test("the three samples and a copy, all answered yes by card: no flat is asked again whether it is on offer", () => {
  let flats = [...FLATS, { ...structuredClone(FLATS[2]), id: "copy" }].map((f) => ({ ...f, open: stillAsked(f) }));
  for (const { id } of flats) flats = card(flats, id, { answers: { offer: "yes" } });
  assert.ok(!compare(flats).question?.asks.includes("genuine"));
});

// A flat as the page holds it where only the listing names the bedroom's side: got and closed, and stillAsked re-opens it.
const listingSide = (yard = 40, street = 62) => mk("x", { monthly_eur: 1000, night_db: yard }, { closed: { side: nights(yard, street) }, got: { side: { value: "yard", source: "listing", by: "the listing says", date: "not checked" } } });
const asAsked = (flats) => flats.map((f) => ({ ...f, open: stillAsked(f) }));
const SIDE_OF_X = { flat: "x", owner: "manager", asks: ["side"] };

test("a bedroom side only the listing claims is no answer and can be the one question", () => {
  const hand = [...loud(), mk("x", { monthly_eur: 1000 }, { open: [{ ...nights(40, 62), said: true }] })];
  assert.deepEqual(compare(hand, QUIET).question, SIDE_OF_X);
  const held = asAsked([...loud(), listingSide()]);
  assert.deepEqual(compare(held, QUIET).question, SIDE_OF_X);
  // The listing's word also answers nothing where the question never left the open ones.
  const open = [...loud(), mk("x", { monthly_eur: 1000 }, { open: [nights(40, 62)], got: { side: listingSide().got.side } })];
  assert.deepEqual(compare(open, QUIET).question, SIDE_OF_X);
});

test("a side that the owner side or the visitor answered is not asked again", () => {
  for (const source of ["site", "card", "message", "visitor", "plan", "trial"]) {
    for (const value of ["yard", "street"]) {
      const { flats } = settle({ flats: [...loud(), listingSide()] }, { flat: "x", fact: "side", value, source, by: source, date: DAY });
      assert.equal(flats.at(-1).got.side.source, source);
      assert.equal(compare(asAsked(flats), QUIET).question, null, `${source} ${value}`);
    }
  }
  for (const wall of ["yard", "street"]) {
    const { flats } = setWall({ flats: [...loud(), listingSide()], wants: QUIET, history: [] }, "x", wall);
    assert.equal(compare(asAsked(flats), QUIET).question, null, wall);
  }
});

test("an unclear reply answers nothing, so the question is still asked", () => {
  assert.deepEqual(compare(pasted(free(), "x", "genuine", "Please call me."), { wants: COST_WAY }).question?.asks, ["genuine"]);
});

// Four flats of which none beats another, and "d" got the pasted reply that it is already let.
const oneLet = () => pasted([...three(), mk("d", { monthly_eur: 1100, commute_min: 5 }, { open: [genuineQ] })], "d", "genuine", "no");

test("more than 3 flats, nothing can go, no question: the three best still on offer side by side, the others named with why", () => {
  const r = compare(oneLet(), { wants: COST_WAY });
  assert.deepEqual([r.canGo, r.question], [[], null]);
  assert.deepEqual(rowFacts({ side: r.shortlist }), ["commute_min", "monthly_eur"]);
  assert.deepEqual(Object.keys(r.shortlist.rows[0].of).sort(), ["a", "b", "c"]);
  assert.deepEqual(r.shortlist.left.map((l) => [l.id, l.reason]), [["d", "offer"]]);
  assert.match(r.shortlist.left[0].says, /not on offer/);
  assert.deepEqual(r.shortlist.left[0].check, { by: "the owner, by message", date: DAY });

  const five = compare([...three(), mk("d", { monthly_eur: 1100, commute_min: 5 }), mk("e", { monthly_eur: 700, commute_min: 40 })], { wants: COST_WAY });
  const shown = Object.keys(five.shortlist.rows[0].of);
  assert.deepEqual(shown.sort(), five.ranks.slice(0, 3).map((x) => x.id).sort());
  assert.ok(shown.includes(five.shortlist.first?.id ?? shown[0]));
  assert.deepEqual(five.shortlist.left.map((l) => [l.id, l.reason]), five.ranks.slice(3).map((x) => [x.id, "rank"]));
});

test("a flat without heating is left out of the three best for the heating", () => {
  const flats = pasted([...three(), mk("d", { monthly_eur: 1100, commute_min: 5 }, { open: [heatingQ] })], "d", "heating", "no");
  assert.deepEqual(compare(flats, { wants: COST_WAY }).shortlist.left.map((l) => [l.id, l.reason]), [["d", "heating"]]);
});

test("no three best while a flat can go or a question is left, or with 3 flats or fewer", () => {
  assert.equal(compare(three(), { wants: COST_WAY }).shortlist, null);
  assert.equal(compare(free(), { wants: COST_WAY }).shortlist, null);
  assert.equal(compare([...three(), mk("x", { monthly_eur: 1100, commute_min: 40 })], { wants: COST_WAY }).shortlist, null);
});

test("generated lists: every list ends somewhere, and every flat is shown or left out with a reason", () => {
  let ends = 0;
  for (const seed of SEEDS) {
    const { flats, opts } = generate(seed);
    const r = compare(flats, opts);
    const stuck = r.ranks.length > 3 && !r.canGo.length && !r.question;
    assert.equal(Boolean(r.shortlist), stuck, `seed ${seed}`);
    if (!stuck) continue;
    ends += 1;
    const out = r.shortlist.left.map((l) => l.id);
    const shown = r.ranks.map((x) => x.id).filter((id) => !out.includes(id));
    assert.ok(shown.length <= 3, `seed ${seed}`);
    for (const row of r.shortlist.rows) assert.deepEqual(Object.keys(row.of).sort(), [...shown].sort(), `seed ${seed}`);
    for (const l of r.shortlist.left) assert.ok(l.says, `seed ${seed}`);
  }
  assert.ok(ends > 0, "the lists reach the rule");
});

// --- Repair round 4: "Compare now" is always there (order part 5 c) ---

const four = (commute = 5) => [...three(), mk("x", { monthly_eur: 1100, commute_min: commute }, { open: [genuineQ] })];
const shownIn = (r) => r.ranks.map((x) => x.id).filter((id) => !r.shortlist.left.some((l) => l.id === id));

test("compare now gives the three best while a question is left", () => {
  const r = compare(four(), { wants: COST_WAY, compareNow: true });
  assert.ok(r.question);
  assert.deepEqual(shownIn(r), r.ranks.slice(0, 3).map((x) => x.id));
  assert.equal(r.shortlist.left.length, 1);
});

test("compare now gives the three best while flats can go, as after Keep on every row", () => {
  const r = compare(four(40), { wants: COST_WAY, compareNow: true });
  assert.deepEqual(gone(r), ["x"]);
  assert.deepEqual(Object.keys(r.shortlist.rows[0].of).sort(), ["a", "b", "c"]);
  assert.deepEqual(r.shortlist.left.map((l) => [l.id, l.reason]), [["x", "rank"]]);
});

test("compare now names a flat over the rent limit for the limit, not for the heating", () => {
  const flats = [...three(), mk("d", { monthly_eur: 1500, commute_min: 5 }, { rent: 1500 })];
  const r = compare(flats, { wants: COST_WAY, limit: 1200, compareNow: true });
  const left = r.shortlist.left.find((l) => l.id === "d");
  assert.deepEqual([left.reason, left.check], ["limit", { limit: 1200, rent: 1500 }]);
  assert.match(left.says, /over your rent limit/);
});

test("compare now adds nothing with 3 flats or fewer, and every generated longer list gets a side by side", () => {
  assert.equal(compare(three(), { wants: COST_WAY, compareNow: true }).shortlist, null);
  for (const seed of SEEDS) {
    const { flats, opts } = generate(seed);
    const r = compare(flats, { ...opts, compareNow: true });
    assert.equal(Boolean(r.shortlist), r.ranks.length > 3, `seed ${seed}`);
    if (!r.shortlist) continue;
    assert.ok(shownIn(r).length <= 3, `seed ${seed}`);
    for (const l of r.shortlist.left) {
      const flat = flats.find((f) => f.id === l.id);
      if (l.reason === "heating") assert.ok(flat.facts.heating?.value === false || flat.got?.heating?.value === "no", `seed ${seed} ${l.id}`);
      if (l.reason === "limit") assert.ok(l.check.rent > opts.limit, `seed ${seed} ${l.id}`);
    }
  }
});

// --- Repair round 5: the order of the list, what a left-out flat is told, and the one question ---

test("the flats with a hard sign are listed in the same order however the list is ordered", () => {
  const flats = [mk("z", { monthly_eur: 700 }), mk("a", { monthly_eur: 800 }), mk("m", { monthly_eur: 900 }), mk("b", { monthly_eur: 950 })];
  for (const list of [flats, [...flats].reverse()]) assert.deepEqual(compare(list, { wants: { cost: 1 }, hard: ["z", "m", "a"] }).hard, ["a", "m", "z"]);
});

// Each is about the same as its neighbour, so all six share rank 1, but the ends are not about the same.
const chain = () => [0, 1, 2, 3, 4, 5].map((i) => mk(`f${i}`, { commute_min: 20 + i, sun_h: (50 + 2 * i) / 10 }));

test("a flat that only shares a rank through a chain is not told it is about the same as one shown", () => {
  const flats = chain();
  const r = compare(flats, { wants: { commute: 1, sun: 1 }, compareNow: true });
  assert.ok(r.ranks.every((x) => x.rank === 1));
  const out = r.shortlist.left.map((l) => l.id);
  const shown = flats.filter((f) => !out.includes(f.id));
  let far = 0;
  for (const { id, says } of r.shortlist.left) {
    const { facts } = flats.find((f) => f.id === id);
    const near = shown.some((o) => Math.abs(o.facts.commute_min.value - facts.commute_min.value) <= 1 && Math.abs(o.facts.sun_h.value - facts.sun_h.value) <= 0.2 + 1e-9);
    far += !near;
    assert.equal(says, near ? "about the same as one of the three shown" : "not among the three shown", id);
  }
  assert.ok(far > 0, "the chain reaches past the three shown");
});

test("a left-out flat equal to a shown one is told so, and one with a lower rank is ranked behind", () => {
  const equal = ["a", "b", "c", "d"].map((id) => mk(id, { monthly_eur: 900 }));
  assert.equal(compare(equal, { wants: { cost: 1 }, compareNow: true }).shortlist.left[0].says, "about the same as one of the three shown");
  const dear = [...three(), mk("d", { monthly_eur: 1500, commute_min: 40 })];
  assert.equal(compare(dear, { wants: COST_WAY, compareNow: true }).shortlist.left[0].says, "ranked behind the three shown");
});

test("the one question is never about a flat that is already ruled out", () => {
  const open = () => mk("x", { monthly_eur: 700, commute_min: 40 }, { open: [genuineQ, heatingQ] });
  const unheated = pasted([...three(), open()], "x", "heating", "no");
  assert.equal(compare(unheated, { wants: COST_WAY }).question, null, "not heated, offer still open");
  assert.equal(compare(pasted([...three(), open()], "x", "genuine", "no"), { wants: COST_WAY }).question, null, "not on offer, heating still open");
  const over = [...three(), { ...open(), rent: 2000 }];
  assert.equal(compare(over, { wants: COST_WAY, limit: 1000 }).question, null, "over the limit");
  // The next flat that is still on offer is asked instead.
  const next = [...unheated, mk("y", { monthly_eur: 600, commute_min: 60 }, { open: [genuineQ] })];
  assert.equal(compare(next, { wants: COST_WAY }).question?.flat, "y");
});

// --- Repair round 5: cases that no earlier test reached ---

test("three flats that beat each other in a circle stay, and only a flat beaten from outside it goes", () => {
  const flats = [
    mk("a", { commute_min: 10, sun_h: 5.0, break_ins: 130 }),
    mk("b", { commute_min: 12, sun_h: 5.2, break_ins: 105 }),
    mk("c", { commute_min: 11, sun_h: 4.9, break_ins: 90 }),
    mk("d", { commute_min: 40, sun_h: 1, break_ins: 400 }),
  ];
  const wants = { commute: 1, sun: 1, breakins: 1 };
  const pair = (x, y) => compare([flats[x], flats[y], flats[3]].concat(mk("e", { commute_min: 45, sun_h: 0, break_ins: 500 })), { wants });
  for (const [win, lose] of [[0, 1], [1, 2], [2, 0]]) assert.ok(gone(pair(win, lose)).includes(flats[lose].id), `${flats[win].id} beats ${flats[lose].id}`);
  for (const list of [flats, [...flats].reverse()]) assert.deepEqual(gone(compare(list, { wants })), ["d"]);
});

test("a known figure beside a missing one is a row with null and no shared rank", () => {
  for (const [fact, wish, value] of [["commute_min", "commute", 20], ["sun_h", "sun", 5], ["break_ins", "breakins", 100], ["monthly_eur", "cost", 900]]) {
    const r = compare([mk("a", { [fact]: value }), mk("b", {})], { wants: { [wish]: 1 } });
    assert.deepEqual(rowFacts(r), [fact], fact);
    assert.deepEqual(r.side.rows[0].of, { a: { best: value, worst: value }, b: null }, fact);
    assert.notEqual(rankOf(r, "a"), rankOf(r, "b"), fact);
  }
});

// D-018
test("with quiet nights counting, a flat without a night figure ranks after those that have one", () => {
  const r = compare([mk("a", { monthly_eur: 700 }), mk("b", { night_db: 55, monthly_eur: 1500 })], { wants: { quiet: 1, cost: 1 } });
  assert.ok(rankOf(r, "b") < rankOf(r, "a"));
});

test("what speaks for a beaten flat is measured against the flat that beats it, not against all that stay", () => {
  const r = compare([
    mk("a", { monthly_eur: 800, commute_min: 30, bike_theft: 800 }),
    mk("b", { monthly_eur: 1000, commute_min: 20, bike_theft: 100 }),
    mk("c", { monthly_eur: 1200, commute_min: 10, bike_theft: 100 }),
    mk("x", { monthly_eur: 900, commute_min: 32, bike_theft: 200 }),
  ], { wants: COST_WAY });
  assert.equal(row(r, "x").check.by, "a");
  assert.deepEqual(row(r, "x").for, ["bike_theft"], "b has less bike theft than x, a does not");
});

test("what the visitor can look up alone is the question asked first", () => {
  const rest = three().map((f) => ({ ...f, rent: 600 }));
  const offer = mk("y", { monthly_eur: 700, commute_min: 40 }, { open: [genuineQ], rent: 600 });
  const opts = { wants: COST_WAY, limit: 900 };
  assert.deepEqual(compare([...rest, offer], opts).question?.asks, ["genuine"]);
  const r = compare([...rest, offer, mk("x", { commute_min: 60 }, { open: [rentQ] })], opts);
  assert.ok(rankOf(r, "y") < rankOf(r, "x"), "the rank alone would ask y first");
  assert.deepEqual(r.question, { flat: "x", owner: "you", asks: ["rent"] });
});

test("two flats with the same question are told apart by their id, not by the list", () => {
  const flats = ["y", "x"].map((id) => mk(id, { monthly_eur: 700, commute_min: 40 }, { open: [genuineQ] }));
  for (const list of [flats, [...flats].reverse()]) assert.equal(compare([...three(), ...list], { wants: COST_WAY }).question.flat, "x");
  // Also where the figures put one of the two first within their shared rank.
  const near = [mk("y", { monthly_eur: 700, commute_min: 40 }, { open: [genuineQ] }), mk("x", { monthly_eur: 700, commute_min: 41 }, { open: [genuineQ] })];
  const r = compare([...three(), ...near], { wants: COST_WAY });
  assert.equal(rankOf(r, "x"), rankOf(r, "y"));
  assert.equal(r.question.flat, "x");
});

test("what the visitor can look up alone also comes before an owner's question on a better ranked flat", () => {
  const side = mk("x", { monthly_eur: 1000 }, { open: [nights(40, 62)] });
  const own = mk("y", { night_db: 60 }, { open: [rentQ] });
  const opts = { ...QUIET, limit: 2000 };
  assert.deepEqual(compare([...loud(), side], opts).question?.asks, ["side"]);
  const r = compare([...loud(), side, own], opts);
  assert.ok(rankOf(r, "x") < rankOf(r, "y"), "the rank alone would ask x first");
  assert.deepEqual(r.question, { flat: "y", owner: "you", asks: ["rent"] });
});

// BH-025
test("See X first: where both lines have only the same fact, it speaks for it and nothing speaks against", () => {
  // b is cheaper than a, but may be far louder, so it does not beat a. Only the cost gives a true line either way.
  const flats = [mk("a", { night_db: 45, monthly_eur: 800 }), mk("b", { monthly_eur: 780 }, { open: [nights(40, 62)] }), mk("c", { night_db: 45, monthly_eur: 1500 })];
  const r = compare(flats, { wants: { quiet: 1, cost: 1 } });
  assert.deepEqual(r.side.first, { id: "a", for: { fact: "monthly_eur", than: "c" }, against: null });
});

test("compare now with fewer than 3 flats still on offer shows only those", () => {
  const flats = [["a", 700, 500], ["b", 800, 600], ["c", 900, 2000], ["d", 1000, 2000], ["e", 1100, 2000]].map(([id, eur, rent]) => mk(id, { monthly_eur: eur }, { rent }));
  const r = compare(flats, { wants: { cost: 1 }, limit: 1000, compareNow: true });
  assert.deepEqual(Object.keys(r.shortlist.rows[0].of).sort(), ["a", "b"]);
  assert.deepEqual(r.shortlist.left.map((l) => [l.id, l.reason]), [["c", "limit"], ["d", "limit"], ["e", "limit"]]);
  const none = compare(flats, { wants: { cost: 1 }, limit: 100, compareNow: true }).shortlist;
  assert.deepEqual([none.rows, none.first, none.left.length], [[], null, 5]);
});

test("a listed range scores in the ranks with its middle, not with either end", () => {
  // The middles are 900, 950 and 925. The lower ends would put b first and the upper ends c.
  const flats = [["a", 700, 1100], ["b", 600, 1300], ["c", 800, 1050]].map(([id, low, high]) => mk(id, { monthly_eur: { range: [low, high] } }));
  assert.deepEqual(compare(flats, { wants: { cost: 1 } }).ranks, [{ id: "a", rank: 1 }, { id: "c", rank: 2 }, { id: "b", rank: 3 }]);
});

// --- Repair round 5: order independence with every kind of question and with let flats ---

/** The lists of generate(), with questions on offer, heating and rent, and flats that are let. */
function richer(seed) {
  const { flats, opts, random } = generate(seed);
  for (const [i, f] of flats.entries()) {
    for (const q of [genuineQ, heatingQ]) if (random() < 0.3) f.open = [...f.open, q];
    if (random() < 0.2) { delete f.rent; delete f.facts.monthly_eur; f.open = [...f.open, rentQ]; }
    if (random() < 0.1) flats[i] = { ...f, got: { genuine: { value: "no", source: "site", by: "Lindenhof Homes", date: DAY } } };
  }
  // A copy under another id asks the same questions.
  if (flats.length > 3) flats.push({ ...structuredClone(flats[0]), id: `copy` });
  return { flats, opts, random };
}

test("generated lists with every question and let flats: the whole result is the same in any order", () => {
  const asked = new Set();
  let lets = 0;
  let listed = 0;
  for (const seed of SEEDS) {
    const { flats, opts, random } = richer(seed);
    const shape = (r) => ({
      ...r,
      ranks: Object.fromEntries(r.ranks.map((x) => [x.id, x.rank])),
      canGo: r.canGo.map((g) => ({ ...g, check: { ...g.check, on: [...(g.check.on ?? [])].sort() }, for: [...g.for].sort() })).sort((a, b) => a.id.localeCompare(b.id)),
      unknown: [...r.unknown].sort((a, b) => a.id.localeCompare(b.id)),
    });
    const shuffled = flats.map((f) => [random(), f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f);
    for (const compareNow of [false, true]) {
      const r = compare(flats, { ...opts, compareNow });
      for (const other of [[...flats].reverse(), shuffled]) assert.deepEqual(shape(compare(other, { ...opts, compareNow })), shape(r), `seed ${seed} ${compareNow}`);
      if (r.question) asked.add(r.question.asks[0]);
      lets += r.canGo.filter((g) => g.reason === "let").length;
      listed += Boolean(r.shortlist);
    }
  }
  assert.deepEqual([...asked].sort(), ["genuine", "rent", "side"], "the lists reach the questions");
  assert.ok(lets > 30 && listed > 30, `let ${lets}, side by side of three ${listed}`);
});

// --- Repair round 5: the crime limits are applied on the base they were measured on, the smaller rate ---

for (const [fact, wish, same, differs] of [["break_ins", "breakins", 129, 131], ["bike_theft", "bike", 117, 119], ["street_robbery", "late", 131, 133]]) {
  test(`${fact}: the share is one of the smaller of the two rates, so 100 and ${differs} differ and 100 and ${same} do not`, () => {
    for (const times of [1, 7]) {
      const two = (a, b) => compare([mk("a", { [fact]: a * times }), mk("b", { [fact]: b * times })], { wants: { [wish]: 1 } });
      for (const [b, rows] of [[same, []], [differs, [fact]]]) {
        for (const r of [two(100, b), two(b, 100)]) {
          assert.deepEqual(rowFacts(r), rows, `100 and ${b}`);
          assert.equal(rankOf(r, "a") === rankOf(r, "b"), !rows.length, `100 and ${b}`);
        }
      }
    }
    assert.deepEqual(rowFacts(compare([mk("a", { [fact]: 0 }), mk("b", { [fact]: 0 })], { wants: { [wish]: 1 } })), []);
    assert.deepEqual(rowFacts(compare([mk("a", { [fact]: 0 }), mk("b", { [fact]: 1 })], { wants: { [wish]: 1 } })), [fact]);
  });
}

test("the crime limits are medians of the change against the earlier year, and the reason says they are applied to the smaller rate", () => {
  const { groups, areas } = JSON.parse(readFileSync(new URL("../data/baked/crime.json", import.meta.url)));
  for (const [fact, group] of [["break_ins", "Wohnraumeinbruch"], ["bike_theft", "Fahrraddiebstahl"], ["street_robbery", "Straßenraub, Handtaschen-raub"]]) {
    const i = groups.indexOf(group);
    const changes = Object.values(areas).flatMap((a) => [2020, 2021, 2022, 2023, 2024].flatMap((earlier) => (a.years[earlier][i] ? [Math.abs(a.years[earlier + 1][i] - a.years[earlier][i]) / a.years[earlier][i]] : []))).sort((x, z) => x - z);
    const half = changes.length >> 1;
    const median = changes.length % 2 ? changes[half] : (changes[half - 1] + changes[half]) / 2;
    assert.equal(Math.round(100 * median), Math.round(100 * LIMITS[fact].limit), fact);
    assert.match(LIMITS[fact].reason, /earlier year/i, fact);
    assert.match(LIMITS[fact].reason, /smaller of the two rates/i, fact);
  }
});

// --- Repair round 6: a flat without a night figure never stands above one that has it (D-018), beaten or not ---

const QUIET_COST = { wants: { quiet: 1, cost: 1 } };
const places = (r) => r.ranks.map((x) => [x.id, x.rank]);

// D-018
test("a beaten flat with a night figure stays above a cheaper flat without one, also in the side by side of three", () => {
  const flats = [mk("c", { monthly_eur: 500 }), mk("b", { night_db: 45, monthly_eur: 900 }), mk("a", { night_db: 40, monthly_eur: 800 })];
  assert.deepEqual(places(compare(flats, QUIET_COST)), [["a", 1], ["b", 2], ["c", 3]]);
  const r = compare([...flats, mk("d", { night_db: 46, monthly_eur: 950 })], { ...QUIET_COST, compareNow: true });
  assert.deepEqual(places(r), [["a", 1], ["b", 2], ["d", 3], ["c", 4]]);
  assert.deepEqual(r.shortlist.left.map((x) => x.id), ["c"]);
});

// D-018
test("on generated lists every flat with a night figure ranks above every flat without one", () => {
  let seed = 7;
  const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
  for (let n = 0; n < 300; n++) {
    const flats = Array.from({ length: 2 + pick([0, 1, 2, 3, 4, 5]) }, (_, i) =>
      mk(`f${i}`, { monthly_eur: pick([500, 800, 900, 950]), commute_min: pick([10, 30]), ...pick([{}, { night_db: 40 }, { night_db: 46 }, { night_db: 55 }]) }));
    const r = compare(flats, { wants: { quiet: 1, cost: 1, commute: 1 }, compareNow: true });
    const has = r.ranks.map((x) => "night_db" in flats.find((f) => f.id === x.id).facts);
    const first = has.indexOf(false);
    if (first < 0) continue;
    assert.ok(!has.slice(first).includes(true), `list ${n}: order`);
    if (first) assert.ok(r.ranks[first].rank > r.ranks[first - 1].rank, `list ${n}: shared rank`);
  }
});

// D-018
test("night figures that only an unconfirmed claim would give do not lift a flat over one with a night figure", () => {
  const x = mk("x", { monthly_eur: 500 }, { open: [{ ...nights(35, 36), said: true }] });
  const r = compare([x, mk("a", { night_db: 40, monthly_eur: 800 }), mk("b", { night_db: 45, monthly_eur: 900 })], QUIET_COST);
  assert.deepEqual(places(r), [["a", 1], ["b", 2], ["x", 3]]);
  assert.deepEqual(r.unknown.find((u) => u.id === "x")?.facts, ["night_db"]);
});

// D-018
test("a flat without a night figure does not share the rank of one whose figure is only half known", () => {
  const x = mk("x", { night_db: 39, monthly_eur: 800 }, { open: [{ ...sideQ({ night_db: 39 }, { sun_h: 6 }), said: true }] });
  const r = compare([mk("c", { monthly_eur: 800 }), x], QUIET_COST);
  assert.deepEqual(places(r), [["x", 1], ["c", 2]]);
});

// --- Review round 3: fair rules that no test proved ---

test("a flat that a staying flat beats is offered, also where another flat that beats it is beaten itself", () => {
  const flats = [[14, 5.2, 901], [12, 4.8, 900], [12, 5.2, 901], [13, 5, 900], [14, 5, 900], [11, 4.8, 900]].map(([commute_min, sun_h, monthly_eur], i) => mk(`f${i}`, { commute_min, sun_h, monthly_eur }));
  const r = compare(flats, { wants: { commute: 1, sun: 1, cost: 1 } });
  assert.equal(row(r, "f0")?.check.by, "f2");
});

test("ranges that differ only at the best end are a difference: its own row and no shared rank", () => {
  const r = compare([mk("a", {}, { open: [nights(40, 62)] }), mk("b", { night_db: 62 })], { wants: { quiet: 1 } });
  assert.deepEqual(rowFacts(r), ["night_db"]);
  assert.deepEqual([rankOf(r, "a"), rankOf(r, "b")], [1, 2]);
});

test("a flat over the limit does not share the rank of a staying flat with the same figures", () => {
  const r = compare([mk("a", { monthly_eur: 900 }, { rent: 800 }), mk("b", { monthly_eur: 900 }, { rent: 950 })], { wants: { cost: 1 }, limit: 900 });
  assert.deepEqual([rankOf(r, "a"), rankOf(r, "b")], [1, 2]);
});

test("what speaks for a flat over the limit must hold against every flat that stays, not only one", () => {
  const flats = [mk("a", { monthly_eur: 800, commute_min: 30 }), mk("b", { monthly_eur: 900, commute_min: 20 }), mk("c", { monthly_eur: 1000, commute_min: 10 }), mk("x", { monthly_eur: 850, commute_min: 40 }, { rent: 2000 })];
  assert.deepEqual(row(compare(flats, { wants: COST_WAY, limit: 1000 }), "x")?.for, []);
});

// --- Review round 3, mutation sweep: what else no test proved ---

const shownSide = (flats, wants) => compare(flats, { wants }).side;
const sunAndCost = { wants: { sun: 1, cost: 1 } };
const offerOpen = (id, eur, commute) => mk(id, { monthly_eur: eur, commute_min: commute }, { open: [genuineQ] });

test("a side answer of 0 h of sun is a figure", () => {
  assert.deepEqual(compare([mk("a", {}, { open: [sideQ({ sun_h: 0 }, { sun_h: 3 })] })], { wants: { sun: 1 } }).unknown, []);
});

test("an answer that would not set a figure leaves the flat's own one, unless that one was only the listing's word", () => {
  const open = sideQ({ sun_h: 5 }, { night_db: 45 });
  const own = mk("x", { sun_h: 1 }, { open: [open] });
  assert.deepEqual(shownSide([own, mk("a", { sun_h: 5 })], { sun: 1 }).rows[0].of.x, { best: 5, worst: 1 });
  const rest = ["a", "b", "c"].map((id) => mk(id, { sun_h: 5 }));
  // Behind the street the flat keeps its own 1 h and is beaten, so the question can remove it.
  assert.deepEqual(compare([...rest, own], { wants: { sun: 1 } }).question, { flat: "x", owner: "manager", asks: ["side"] });
  // The listing's 1 h goes with its word: behind the street nothing is known, so no answer removes the flat.
  assert.equal(compare([...rest, mk("x", { sun_h: 1 }, { open: [{ ...open, said: true }] })], { wants: { sun: 1 } }).question, null);
});

test("a figure that a source gave as null is not known", () => {
  const r = many(mk("x", { monthly_eur: { value: null }, commute_min: 40 }));
  assert.deepEqual(r.unknown.map((u) => [u.id, u.facts]), [["x", ["monthly_eur"]]]);
  assert.deepEqual(gone(r), []);
});

test("flats that are the same on one wish only do not share a rank", () => {
  const r = compare([mk("a", { monthly_eur: 900, commute_min: 20 }), mk("b", { monthly_eur: 900 })], { wants: COST_WAY });
  assert.notEqual(rankOf(r, "a"), rankOf(r, "b"));
});

test("a no that only carries the answer card's name, without being a message, is not let", () => {
  const got = { genuine: { value: "no", source: "visitor", by: "answer card", date: "2026-12-27" } };
  assert.ok(!gone(many(mk("x", { monthly_eur: 700, commute_min: 5 }, { got }))).includes("x"));
});

test("an open rent question does not move a flat's rank from its own monthly cost", () => {
  // Neither beats the other without a figure for the way, so the score alone orders them.
  const r = compare([mk("a", { monthly_eur: 900 }), mk("b", { monthly_eur: 700 }, { open: [rentQ] })], { wants: COST_WAY });
  assert.deepEqual(places(r), [["b", 1], ["a", 2]]);
});

test("flats that are ruled out are ordered by their score, not by whether a staying flat beats them", () => {
  const flats = [mk("a", { monthly_eur: 900 }), mk("y", {}, { rent: 1000 }), mk("z", { monthly_eur: 1100, genuine: false })];
  assert.deepEqual(compare(flats, { wants: { cost: 1 }, limit: 800 }).ranks.map((x) => x.id), ["a", "z", "y"]);
});

test("flats with the same score and other figures are ordered by the figures, not by their names", () => {
  for (const [range, one] of [["a", "b"], ["b", "a"]]) {
    const r = compare([mk(one, { monthly_eur: 900 }), mk(range, { monthly_eur: { range: [800, 1000] } })], { wants: { cost: 1 } });
    assert.deepEqual(places(r), [[range, 1], [one, 2]]);
  }
});

test("a flat about the same as two that differ takes the rank of the first", () => {
  const claim = mk("c", { sun_h: 5.4 }, { open: [{ ...sideQ({ sun_h: 5.2 }, { sun_h: 5 }), said: true }] });
  const r = compare([claim, mk("b", { sun_h: 5.4 }), mk("h", { sun_h: 5.2 })], { wants: { sun: 1 } });
  assert.deepEqual(places(r), [["c", 1], ["h", 1], ["b", 3]]);
});

test("the reason names the best ranked of the flats that beat it", () => {
  assert.equal(row(many(mk("x", { monthly_eur: 1100, commute_min: 40 })), "x").check.by, "c");
});

test("a beaten flat takes nothing away from what speaks for a flat over the limit", () => {
  const rest = three().map((f) => ({ ...f, facts: { ...f.facts, bike_theft: { value: 800 } } }));
  const flats = [...rest, mk("y", { monthly_eur: 1100, commute_min: 40, bike_theft: 100 }), mk("x", { monthly_eur: 900, commute_min: 50, bike_theft: 200 }, { rent: 2000 })];
  const r = compare(flats, { wants: COST_WAY, limit: 1000 });
  assert.deepEqual(gone(r), ["x", "y"]);
  assert.deepEqual(row(r, "x").for, ["bike_theft"]);
});

test("a staying flat without a figure does not silence what speaks for a flat over the limit", () => {
  const flats = [mk("a", { monthly_eur: 800 }), mk("b", { monthly_eur: 900, commute_min: 20 }), mk("c", { monthly_eur: 1000, commute_min: 10 }), mk("x", { monthly_eur: 1100, commute_min: 5 }, { rent: 2000 })];
  assert.deepEqual(row(compare(flats, { wants: COST_WAY, limit: 1000 }), "x").for, ["commute_min"]);
});

test("a limit of null is no limit, in the list of those that can go and among those left out", () => {
  const flats = ["a", "b", "c", "z"].map((id) => mk(id, { monthly_eur: 900 }, { rent: 900 }));
  const r = compare(flats, { wants: { cost: 1 }, limit: null });
  assert.deepEqual(r.canGo, []);
  assert.deepEqual(r.shortlist.left.map((l) => [l.id, l.reason]), [["z", "rank"]]);
});

test("a no from a company that does not know the flat rules nothing out, so it frees no other flat and is not asked", () => {
  // c beats a and a beats b, so b is not listed while c stays.
  const flats = [mk("c", { sun_h: 4.8, monthly_eur: 900 }, { open: [genuineQ], company: { knows: false } }), mk("a", { sun_h: 5, monthly_eur: 901 }), mk("b", { sun_h: 5.2, monthly_eur: 1100 }), mk("d")];
  assert.equal(compare(flats, sunAndCost).question, null);
});

test("the rent is not asked when it is known, with 3 flats, or for a flat that can go anyway", () => {
  const x = (commute, more = {}) => mk("x", { commute_min: commute }, { open: [rentQ], ...more });
  const opts = { wants: { commute: 1 }, limit: 900 };
  const near = ["a", "b", "c"].map((id) => mk(id, { commute_min: 10 }));
  assert.equal(compare([...near, x(10, { rent: 800 })], opts).question, null, "known");
  assert.equal(compare([...near.slice(1), x(10)], opts).question, null, "3 flats");
  const listed = compare([...near, x(14)], opts);
  assert.deepEqual(gone(listed), ["x"]);
  assert.equal(listed.question, null, "listed already");
});

test("heating is not asked even where its no would break the chain that keeps another flat off the list", () => {
  // c beats a and a beats b, so b is not listed while c stays.
  const flats = [mk("c", { sun_h: 4.8, monthly_eur: 900 }, { open: [heatingQ] }), mk("a", { sun_h: 5, monthly_eur: 901 }), mk("b", { sun_h: 5.2, monthly_eur: 1100 }), mk("d")];
  const r = compare(flats, sunAndCost);
  assert.deepEqual(gone(r), ["a"]);
  assert.equal(r.question, null);
});

test("of two owner's questions the one on the better ranked flat is asked first, whatever the ids", () => {
  const r = compare([...three(), offerOpen("y", 600, 60), offerOpen("z", 700, 40)], { wants: COST_WAY });
  assert.ok(rankOf(r, "z") < rankOf(r, "y"));
  assert.equal(r.question.flat, "z");
});

test("See X first: of two equal differences the line names the flat with the first id", () => {
  const side = shownSide([mk("a", { night_db: 40 }), mk("d", { night_db: 62 }), mk("f", { night_db: 62, commute_min: 10 })], { quiet: 1, commute: 1 });
  assert.deepEqual(side.first.for, { fact: "night_db", than: "d" });
});

test("See X first: a difference is measured from the worst case of the flat ahead to the best case of the other", () => {
  // From 1,000 to 1,100 EUR is less than from 5 to 6 Kitas, though from 900 it would be more.
  const ahead = shownSide([mk("f", { monthly_eur: { range: [900, 1000] }, kitas_500m: 6 }), mk("a", { monthly_eur: 1100, kitas_500m: 5 })], { cost: 1, child: 1 });
  assert.equal(ahead.first.for.fact, "kitas_500m");
  // From 900 to 901 EUR is less than from 4.8 to 5.4 h of sun, though to 1,001 it would be more.
  const behind = shownSide([mk("h", { sun_h: 5.4, monthly_eur: 900 }), mk("a", { sun_h: 4.8, monthly_eur: { range: [901, 1001] } })], { sun: 1, cost: 1 });
  assert.equal(behind.first.for.fact, "sun_h");
});

test("See X first: the largest difference keeps its place where another fact can speak against", () => {
  const side = shownSide([mk("a", { night_db: 62 }), mk("g", { night_db: 40, commute_min: 13, monthly_eur: 700 }), mk("c", { night_db: 38, commute_min: 10, monthly_eur: 901 })], { quiet: 1, commute: 1, cost: 1 });
  assert.deepEqual(side.first, { id: "g", for: { fact: "night_db", than: "a" }, against: { fact: "commute_min", than: "c" } });
});

test("See X first: the line against it is the largest difference against it", () => {
  const side = shownSide([mk("f", { night_db: 62, sun_h: 5.4, commute_min: 11 }), mk("d", { night_db: 40, sun_h: 5, commute_min: 30 })], { quiet: 1, sun: 1, commute: 1 });
  assert.equal(side.first.id, "d");
  assert.deepEqual(side.first.against, { fact: "commute_min", than: "f" });
});

test("a left-out flat is told of the gate that ruled it out, from its facts or its answers, and of none that did not", () => {
  const said = (source) => ({ got: { genuine: { value: "no", source, by: "x", date: "2026-12-27" } } });
  const why = (values, more) => {
    const flats = [...["a", "b", "c"].map((id) => mk(id, { monthly_eur: 900 })), mk("z", { monthly_eur: 900, ...values }, more)];
    return compare(flats, { wants: { cost: 1 }, limit: 1000, compareNow: true }).shortlist.left[0].reason;
  };
  assert.equal(why({ heating: false }), "heating");
  assert.equal(why({ genuine: false }), "offer");
  assert.equal(why({}, { rent: 1400, ...said("message") }), "offer", "also when it is over the limit");
  assert.equal(why({}, said("visitor")), "rank", "a no that does not rule it out");
});

test("a left-out flat that shares its rank with one of those shown is not told it is ranked behind", () => {
  // The first flat beats the whole chain, which then shares rank 2.
  const r = compare([mk("top", { commute_min: 5, sun_h: 9 }), ...chain()], { wants: { commute: 1, sun: 1 }, compareNow: true });
  assert.ok(r.ranks.slice(1).every((x) => x.rank === 2));
  const says = r.shortlist.left.map((l) => l.says);
  assert.ok(says.includes("not among the three shown"));
  assert.ok(!says.includes("ranked behind the three shown"));
});

test("no flats: there is no side by side", () => {
  assert.equal(compare([]).side, null);
});
