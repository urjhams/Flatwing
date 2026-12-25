// The rent check's arithmetic (js/rent.js) on the official table. The numbers in the comments were worked out by hand
// from the rows as printed in the brochure.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classesFor, exceptions, missing, outOfScope, rentCheck, rowsFor, whatChanged, YEAR_CLASSES } from "../js/rent.js";

const table = JSON.parse(readFileSync(new URL("../data/baked/mietspiegel2026.json", import.meta.url), "utf8"));
const rows = (input) => rowsFor(input, table).rows.map((r) => r.row);
const check = (input) => rentCheck(input, table);
const months = ({ low, middle, high }) => [low.eur_month, middle.from.eur_month, middle.to.eur_month, high.eur_month];
// The block of Karl-Marx-Allee 90 as the city counts it: six decades, five year classes.
const BLOCK = [{ from: null, to: 1900 }, { from: 1901, to: 1910 }, { from: 1941, to: 1950 }, { from: 1951, to: 1960 }, { from: 1971, to: 1980 }, { from: 1981, to: 1990 }];
const OLD = { cold_rent: 1080, area: 72, wohnlage: "einfach", built: 1900, part: "West" };
const MIXED = { cold_rent: 700, area: 60, wohnlage: "mittel", built: BLOCK, part: "Ost" };

// BH-057
test("the two official examples of the brochure, page 14, land in rows 10 and 161", () => {
  assert.deepEqual(rows({ wohnlage: "einfach", built: 1910, part: null, area: 80 }), [10]);
  assert.deepEqual(rows({ wohnlage: "gut", built: 1987, part: "West", area: 65 }), [161]);
});

// BH-057
test("at a band's edge 79.99 m² is still the smaller band and 80 m² the larger one", () => {
  // Row 72: 6.09 x 79.99 = 487.14. Row 73: 6.66 x 80 = 532.80.
  const flat = { cold_rent: 600, wohnlage: "mittel", built: 1905, part: "West" };
  const [under, on] = [79.99, 80].map((area) => check({ ...flat, area }));
  assert.deepEqual([under.rows, under.range.low.eur_month], [[72], 487]);
  assert.deepEqual([on.rows, on.range.low.eur_month], [[73], 533]);
});

// BH-057
test("the year classes are the table's own, and a decade can touch several of them", () => {
  const own = [...new Map(table.rows.map((r) => [[r.built_from, r.built_to, r.part].join(), { from: r.built_from, to: r.built_to, part: r.part }])).values()];
  assert.deepEqual(YEAR_CLASSES, own);
  const years = (built, part) => classesFor(built, part).map((c) => `${c.from ?? ""}-${c.to}${c.part ?? ""}`);
  assert.deepEqual(years([{ from: 1961, to: 1970 }], null), ["1950-1964", "1965-1972"]);
  assert.deepEqual(years([{ from: 1981, to: 1990 }], "Ost"), ["1973-1990Ost"]);
  assert.deepEqual(years(1980, null), ["1973-1985West", "1973-1990Ost"]);
  assert.equal(classesFor(null, null).length, 12);
});

// BH-057
test("everything known and inside the range", () => {
  // Row 85 (page 17): 5.90, 7.08, 9.25. x 60 m² = 354.00, 424.80, 555.00. 500 - 425 = 75.
  // 10 percent: 6.49, 7.788, 10.175 per m²; x 60 = 389.40, 467.28, 610.50. 500 - 467 = 33, 500 - 389 = 111.
  const r = check({ cold_rent: 500, area: 60, wohnlage: "mittel", built: 1955, part: "Ost" });
  assert.deepEqual([r.ok, r.settled, r.rows, r.unknown, r.missing], [true, true, [85], [], []]);
  assert.deepEqual(months(r.range), [354, 425, 425, 555]);
  assert.deepEqual(r.distance, { position: "inside", over_high: { from: 0, to: 0 }, under_low: { from: 0, to: 0 }, over_middle: { from: 75, to: 75 }, says: "Inside the official range." });
  assert.deepEqual(months(r.ten_percent), [389, 467, 467, 611]);
  assert.deepEqual([r.ten_percent.low.eur_m2, r.ten_percent.middle.from.eur_m2, r.ten_percent.high.eur_m2], [6.49, 7.79, 10.18]);
  assert.deepEqual([r.ten_percent.over, r.ten_percent.over_middle], [{ from: 0, to: 111 }, { from: 33, to: 33 }]);
});

// BH-057
test("everything known and above the range", () => {
  // Row 9 (page 15): 6.24, 8.46, 11.65. x 72 m² = 449.28, 609.12, 838.80. 1080 - 839 = 241, 1080 - 609 = 471.
  // 10 percent: 494.21, 670.03, 922.68. 1080 - 923 = 157, 1080 - 670 = 410, 1080 - 494 = 586.
  const r = check(OLD);
  assert.deepEqual([r.rows, months(r.range), r.asked.eur_m2], [[9], [449, 609, 609, 839], 15]);
  assert.deepEqual(r.distance, { position: "above", over_high: { from: 241, to: 241 }, under_low: { from: 0, to: 0 }, over_middle: { from: 471, to: 471 }, says: "241 € a month above the top of the official range." });
  assert.deepEqual([months(r.ten_percent), r.ten_percent.over, r.ten_percent.over_middle], [[494, 670, 670, 923], { from: 157, to: 586 }, { from: 410, to: 410 }]);
});

// BH-057
test("a rent below the range is named so", () => {
  // Row 45: 5.20 x 72 = 374.40. 374 - 350 = 24.
  const { distance } = check({ cold_rent: 350, area: 72, wohnlage: "einfach", built: 1985, part: "Ost" });
  assert.deepEqual([distance.position, distance.under_low, distance.says], ["below", { from: 24, to: 24 }, "24 € a month below the bottom of the official range."]);
});

// BH-057
test("every figure carries its rows, page, source and date", () => {
  const { range, ten_percent } = check(OLD);
  for (const f of [range.low, range.middle.from, range.middle.to, range.high, ten_percent.low, ten_percent.middle.from, ten_percent.high]) {
    assert.deepEqual([f.rows, f.pages, f.source, f.date], [[9], [15], "Berliner Mietspiegel 2026", "2025-09-01"]);
    assert.match(f.link, /^https:\/\/mietspiegel\.berlin\.de\/.+\.pdf$/);
  }
  assert.match(ten_percent.rule.link, /gesetze-im-internet\.de\/bgb\/__556d\.html/);
  assert.match(ten_percent.rule.regulation.link, /^https:\/\/www\.berlin\.de\//);
});

// BH-058
test("the year unknown in a block that mixes classes: the widest range over all rows, and why", () => {
  // Rows for 60 m², mittel, Ost: 70 (6.46, 8.49, 12.59), 81 (5.90, 7.30, 9.55), 85 (5.90, 7.08, 9.25), 89 (5.77, 6.65, 8.74),
  // 105 (5.30, 5.89, 6.63). Lowest 5.30 x 60 = 318, highest 12.59 x 60 = 755.40, middles 353.40 to 509.40.
  // The lowest top is 6.63 x 60 = 397.80: 700 - 398 = 302. 10 percent: 349.80, 388.74, 560.34, 830.94. 700 - 350 = 350.
  const r = check(MIXED);
  assert.deepEqual([r.settled, r.rows, months(r.range)], [false, [70, 81, 85, 89, 105], [318, 353, 509, 755]]);
  assert.deepEqual([r.range.low.rows, r.range.low.pages, r.range.high.rows, r.range.high.pages], [[105], [17], [70], [16]]);
  assert.deepEqual(r.unknown, [{ what: "built", reason: "The year this house was built is known only roughly (until 1900, 1901 to 1910, 1941 to 1950, 1951 to 1960, 1971 to 1980, 1981 to 1990), so 5 year classes could apply." }]);
  assert.deepEqual([r.distance.position, r.distance.over_high, r.distance.over_middle], ["depends", { from: 0, to: 302 }, { from: 191, to: 347 }]);
  assert.equal(r.distance.says, "It depends on what is still unknown: from inside the range to 302 € a month above its top.");
  assert.deepEqual([months(r.ten_percent), r.ten_percent.over], [[350, 389, 560, 831], { from: 0, to: 350 }]);
  assert.deepEqual(r.missing.map((m) => m.what), ["built"]);
});

// BH-058
test("above every row that could apply is said with both ends", () => {
  // 1000 - 755 = 245, 1000 - 398 = 602.
  const { distance } = check({ ...MIXED, cold_rent: 1000 });
  assert.deepEqual([distance.position, distance.over_high, distance.says], ["above", { from: 245, to: 602 }, "Between 245 € and 602 € a month above the top of the official range, depending on what is still unknown."]);
});

// BH-058
test("the part unknown for 1973 to 1990: the rows of the west and of the east", () => {
  // Rows 161 (7.52, 11.06, 13.21) and 167 (5.51, 6.18, 7.23), 65 m²: 358.15 to 858.65. 800 - 470 (469.95) = 330.
  const r = check({ cold_rent: 800, area: 65, wohnlage: "gut", built: 1987, part: null });
  assert.deepEqual([r.rows, r.range.low.eur_month, r.range.high.eur_month, r.distance.over_high], [[161, 167], 358, 859, { from: 0, to: 330 }]);
  assert.deepEqual(r.unknown.map((u) => u.what), ["part"]);
  assert.match(r.unknown[0].reason, /former west or east/);
  assert.deepEqual(r.missing.map((m) => [m.what, m.who]), [["part", ["the city"]]]);
  assert.deepEqual(rowsFor({ wohnlage: "gut", built: 1910, part: null, area: 65 }, table).unknown, [], "for other years the part changes nothing");
});

// BH-058
test("the location class unknown: the rows of all three", () => {
  const r = rowsFor({ wohnlage: null, built: 1910, part: "West", area: 80 }, table);
  assert.deepEqual([r.rows.map((x) => x.row), r.unknown.map((u) => u.what)], [[10, 73, 137], ["wohnlage"]]);
  assert.match(r.unknown[0].reason, /all three/);
});

// BH-058
test("what is missing comes in the order in which it narrows the result, each with who can know it", () => {
  assert.deepEqual(missing({}).map((m) => [m.what, m.who]), [
    ["built", ["the listing", "the owner"]], ["part", ["the city"]], ["wohnlage", ["the city"]], ["area", ["the listing", "the owner"]], ["cold_rent", ["the listing", "the owner"]],
  ]);
  for (const m of missing({})) assert.match(m.why, /\.$/);
  assert.deepEqual(missing(OLD), []);
  assert.deepEqual(missing({ ...OLD, part: null }), [], "a house of 1900 needs no part");
  assert.deepEqual(missing({ ...OLD, built: { from: 1920, to: 1929 } }), [], "a decade inside one class is enough");
  assert.deepEqual(missing({ ...OLD, built: [{ from: 1920, to: 1929 }] }).map((m) => m.what), ["built"], "a block says nothing certain about one house");
});

// BH-058
test("a flat finished from 2025 on, and the other flats the table is not for, get no range", () => {
  const r = check({ ...OLD, built: 2025 });
  assert.deepEqual([r.ok, r.out_of_scope.map((o) => [o.id, o.page]), r.range], [false, [["new_2025", 7]], undefined]);
  assert.match(r.reason, /1 January 2025/);
  const ids = (input) => outOfScope(input).reasons.map((o) => `${o.id} ${o.page}`);
  assert.deepEqual(ids({ built: 2024 }), []);
  assert.deepEqual(ids({ built: { from: 2025, to: null } }), ["new_2025 7"]);
  assert.deepEqual(ids({ building: "one_or_two_flats" }), ["small_house 7"]);
  assert.deepEqual(ids({ building: "terraced" }), ["small_house 7"]);
  assert.deepEqual(ids({ price_fixed: true }), ["price_fixed 7"]);
  assert.deepEqual(ids({ wc_outside: true }), ["wc_outside 7"]);
  assert.equal(outOfScope({ price_fixed: true }).applies, false);
  assert.equal(check({ ...OLD, price_fixed: true }).ok, false);
});

// BH-057
test("no central heating or no bath: 0.33 € per m² less until 1949, named as no part of the qualified table", () => {
  // 0.33 x 72 = 23.76.
  const r = check({ ...OLD, central_heating: false });
  assert.deepEqual([r.ok, r.range.low.eur_month, r.deduction.eur_m2, r.deduction.eur_month, r.deduction.page], [true, 449, 0.33, 24, 19]);
  assert.match(r.deduction.says, /not part of the qualified table/);
  assert.equal(outOfScope({ built: 1900, bath: false }).deduction.eur_m2, 0.33);
  assert.equal(outOfScope({ built: 1900 }).deduction, null);
  const builtIn = (built) => { const r = outOfScope({ built, bath: false }); return [r.deduction?.eur_m2 ?? null, r.reasons.map((o) => o.id)]; };
  assert.deepEqual([builtIn(1949), builtIn(1950)], [[0.33, []], [null, ["not_fully_equipped"]]]);
  assert.match(outOfScope({ built: null, bath: false }).deduction.says, /until 1949/);
  assert.deepEqual(outOfScope({ built: 1960, bath: false }).reasons.map((o) => [o.id, o.page]), [["not_fully_equipped", 14]]);
});

// BH-058
test("0 and nonsense are refused in plain words, and nothing is worked out", () => {
  const refused = (change) => { const r = check({ ...OLD, ...change }); assert.deepEqual([r.ok, r.range], [false, undefined]); return r.reason; };
  for (const cold_rent of [0, -5, NaN, Infinity, "1080", 1e9]) assert.equal(refused({ cold_rent }), "The cold rent must be a number of euros a month above 0.");
  for (const area of [0, -1, NaN, "72", 1e6]) assert.equal(refused({ area }), "The size must be a number of square metres above 0.");
  for (const built of [0, 19, 1900.5, "1900", { from: 1950, to: 1940 }, {}, [{ from: null, to: null }], [null]]) assert.equal(refused({ built }), "The year built must be a year such as 1912, or years from and to.");
  assert.equal(refused({ wohnlage: "super" }), "The location class must be einfach, mittel or gut.");
  assert.equal(refused({ part: "North" }), "The part of the city must be West or Ost.");
  assert.match(refused({ exceptions: ["luck"] }), /exception/);
  assert.deepEqual(rowsFor({ ...OLD, area: 0 }, table).rows, []);
  assert.deepEqual(rowsFor({ ...OLD, built: 2025 }, table), { rows: [], unknown: [], reason: "The table ends with flats that were ready to move into in 2024." });
});

// BH-058
test("without the size there is no sum, without the cold rent a range and no distance", () => {
  const none = check({ ...OLD, area: null });
  assert.deepEqual([none.ok, none.reason, none.missing.map((m) => m.what)], [false, "Without the size of the flat there is no range in euros a month.", ["area"]]);
  const range = check({ ...OLD, cold_rent: null });
  assert.deepEqual([range.ok, months(range.range), range.distance, range.ten_percent.over, range.missing.map((m) => m.what)], [true, [449, 609, 609, 839], null, null, ["cold_rent"]]);
});

// BH-057
test("the same input gives the same output, and the input is not changed", () => {
  const input = structuredClone(MIXED);
  assert.deepEqual(check(input), check(input));
  assert.deepEqual(input, MIXED);
});

// BH-057
test("the exceptions each have a sentence, a paragraph and an official link", () => {
  const all = exceptions();
  assert.deepEqual(all.map((e) => [e.id, e.effect]), [
    ["first_use", "does not apply"], ["full_modernisation", "does not apply"], ["previous_rent", "allows more"], ["modernised", "allows more"],
    ["temporary", "does not apply"], ["landlords_home", "does not apply"], ["welfare", "does not apply"], ["dormitory", "does not apply"], ["furnished", "surcharge on top"],
  ]);
  for (const e of all) {
    assert.match(e.says, /^[A-Z].*\.$/, e.id);
    assert.doesNotMatch(e.says, /—/, e.id);
    assert.match(e.paragraph, /^§ (549|556[d-g])/, e.id);
    assert.ok(e.links.length && e.links.every((l) => /^https:\/\/www\.(gesetze-im-internet|berlin)\.de\//.test(l)), e.id);
  }
  const told = all.filter((e) => e.owner_must_say).map((e) => e.id);
  assert.deepEqual(told, ["first_use", "full_modernisation", "previous_rent", "modernised"]);
  assert.match(all.at(-1).says, /not binding/);
});

// BH-057
test("an exception that the answers point to stands next to the 10 percent figure", () => {
  const points = (change) => check({ ...OLD, ...change }).ten_percent.exceptions;
  assert.deepEqual(points({}), []);
  assert.deepEqual(points({ built: 2018 }), ["first_use"]);
  assert.deepEqual(points({ built: 2013 }), []);
  assert.deepEqual(points({ furnished: true, exceptions: ["previous_rent"] }), ["previous_rent", "furnished"]);
});

// BH-057
test("a flat of 1991 to 2001 in the east is told about the late GDR flats", () => {
  assert.match(check({ ...OLD, built: 1992, part: "Ost" }).notes.join(" "), /3 October 1990.*page 7/);
  assert.doesNotMatch(check({ ...OLD, built: 1992, part: "West" }).notes.join(" "), /3 October 1990/);
  assert.match(check(OLD).notes.join(" "), /every value inside the range.*page 9/i);
});

// BH-058
test("one more answer: the check runs again and says what narrowed", () => {
  // Known: 1912, row 70, 6.46 x 60 = 387.60 to 755.40. Before: 318 to 755, 0 to 302 above the top. After: 0.
  const before = check(MIXED), after = check({ ...MIXED, built: 1912 });
  const c = whatChanged(before, after);
  assert.deepEqual(c.answers, [{ what: "built", before: BLOCK, after: 1912, says: "The year built is now known: 1912." }]);
  assert.deepEqual(c.rows, { before: [70, 81, 85, 89, 105], after: [70] });
  assert.deepEqual(c.range, { before: { low: 318, high: 755 }, after: { low: 388, high: 755 } });
  assert.deepEqual(c.over_high, { before: { from: 0, to: 302 }, after: { from: 0, to: 0 } });
  // 10 percent: before 700 - 350 = 350, after 6.46 x 1.1 x 60 = 426.36: 700 - 426 = 274.
  assert.deepEqual(c.over_ten_percent, { before: { from: 0, to: 350 }, after: { from: 0, to: 274 } });
  assert.deepEqual([c.narrowed, c.settled, c.still_missing], [true, true, []]);
});

// BH-058
test("nothing new, a corrected answer and a first answer are each told apart", () => {
  const same = whatChanged(check(OLD), check(OLD));
  assert.deepEqual([same.answers, same.narrowed], [[], false]);
  assert.equal(whatChanged(check(OLD), check({ ...OLD, built: 1987 })).answers[0].says, "The year built changed from 1900 to 1987.");
  const first = whatChanged(check({ ...OLD, area: null }), check(OLD));
  assert.deepEqual([first.answers[0].says, first.range.before, first.range.after, first.narrowed], ["The size is now known: 72 m².", null, { low: 449, high: 839 }, true]);
  assert.equal(whatChanged(check({ ...OLD, cold_rent: null }), check(OLD)).answers[0].says, "The cold rent is now known: 1,080 €.");
  assert.equal(whatChanged(check(OLD), check({ ...OLD, furnished: true })).answers[0].says, "Whether it is furnished is now known: yes.");
  assert.equal(whatChanged(check(OLD), check({ ...OLD, built: null })).answers[0].says, "The year built is no longer known.");
});
