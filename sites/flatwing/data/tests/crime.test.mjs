// Slice DA-02: the police crime table, baked into data/baked/crime.json, and the call that reads it.
// Numbers: SPEC.md section 6 (2025) and the same police table for the older years.
//
// Shape of crime.json:
//   { source, url, baked: "YYYY-MM-DD",
//     groups: [17 group names as the sheet heads them],
//     berlin: { "2016": [17 numbers], ..., "2025": [...] },
//     areas:  { "023003": { name, years: { "2016": [17 numbers], ..., "2025": [...] } }, ... } }
// Numbers are cases per 100,000 residents, in the order of `groups` (rounded or not).
//
// berlin.crime(area, get) resolves to { area: figure, berlin: figure }, each figure { value, source, date },
// value: { name, years: { "2025": { [group name]: number }, ... } }.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as berlin from "../../js/berlin.js";

const URL_OF_TABLE = "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";
const YEARS = ["2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"];
const STREET = /Stra(ß|ss)en-?\s*raub/i, HOME = /Wohnraum/i, BIKE = /Fahrrad/i;
// SPEC.md section 6: street robbery, home break-ins, bike theft.
const ROWS_2025 = {
  "023003": ["Nördliche Luisenstadt", [464, 237, 1149]],
  "115013": ["Karlshorst", [38, 313, 425]],
  "101002": ["Marzahn Mitte", [55, 299, 182]],
};
const BERLIN_2025 = [74, 272, 580];

const baked = () => {
  const path = new URL("../baked/crime.json", import.meta.url);
  assert.ok(existsSync(path), "data/baked/crime.json is not baked yet");
  return JSON.parse(readFileSync(path, "utf8"));
};
const column = (groups, pattern) => {
  const found = groups.flatMap((g, i) => (pattern.test(g) ? [i] : []));
  assert.equal(found.length, 1, `one group matches ${pattern}`);
  return found[0];
};
const three = (groups, row) => [STREET, HOME, BIKE].map((p) => Math.round(row[column(groups, p)]));
const full = (row, what) => {
  assert.equal(row?.length, 17, `${what} has 17 groups`);
  assert.ok(row.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0), `${what}: every group is a number`);
};

test("crime.json names its source, the file address and the date of the bake", () => {
  const data = baked();
  assert.match(data.source, /police|polizei/i);
  assert.equal(data.url, URL_OF_TABLE);
  assert.match(data.baked, /^\d{4}-\d{2}-\d{2}$/);
});

test("crime.json has all 143 police areas, each with 17 groups for the ten years", () => {
  const data = baked();
  assert.equal(data.groups.length, 17);
  assert.equal(new Set(data.groups).size, 17);
  const codes = Object.keys(data.areas);
  assert.equal(codes.length, 143);
  // District sums (xx0000), "not assignable" rows (xx9900) and the Berlin row are not police areas.
  assert.deepEqual(codes.filter((c) => !/^\d{6}$/.test(c) || /(0000|9900|9999)$/.test(c)), []);
  for (const code of codes) {
    const area = data.areas[code];
    assert.ok(area.name, `${code} has a name`);
    assert.deepEqual(Object.keys(area.years).sort(), YEARS);
    for (const year of YEARS) full(area.years[year], `${code} in ${year}`);
  }
  assert.deepEqual(Object.keys(data.berlin).sort(), YEARS);
  for (const year of YEARS) full(data.berlin[year], `Berlin in ${year}`);
});

test("crime.json gives the four rows of SPEC section 6 exactly", () => {
  const data = baked();
  for (const [code, [name, numbers]] of Object.entries(ROWS_2025)) {
    assert.equal(data.areas[code]?.name, name);
    assert.deepEqual(three(data.groups, data.areas[code].years["2025"]), numbers, name);
  }
  assert.deepEqual(three(data.groups, data.berlin["2025"]), BERLIN_2025, "all of Berlin");
});

test("crime.json reads the older sheets too, also the 2023 Berlin row that has no area code", () => {
  const data = baked();
  assert.deepEqual(three(data.groups, data.berlin["2016"]), [83, 315, 942]);
  assert.deepEqual(three(data.groups, data.areas["023003"].years["2023"]), [302, 171, 1365]);
  const all = data.groups.findIndex((g) => /Straftaten/i.test(g));
  assert.equal(Math.round(data.berlin["2023"][all]), 13881);
});

// BH-003
test("crime() gives a police area and Berlin beside it, each with source and date", async () => {
  assert.equal(typeof berlin.crime, "function", "berlin.js has no crime() yet");
  const data = baked(), asked = [];
  const out = await berlin.crime("023003", async (address) => (asked.push(String(address)), data));
  assert.ok(asked.every((a) => a.endsWith("data/baked/crime.json")) && asked.length > 0, "reads the baked file");
  for (const figure of [out.area, out.berlin]) {
    assert.match(figure.source, /police|polizei/i);
    assert.ok(figure.source.includes(URL_OF_TABLE), "the source has its address");
    assert.match(String(figure.date), /2025/);
    assert.deepEqual(Object.keys(figure.value.years).sort(), YEARS);
    assert.equal(Object.keys(figure.value.years["2025"]).length, 17);
  }
  const pick = (figure) => [STREET, HOME, BIKE].map((p) => Math.round(Object.entries(figure.value.years["2025"]).find(([g]) => p.test(g))[1]));
  assert.equal(out.area.value.name, "Nördliche Luisenstadt");
  assert.deepEqual(pick(out.area), [464, 237, 1149]);
  assert.deepEqual(pick(out.berlin), BERLIN_2025);
});

// BH-003
test("crime() for an area that is not in the table leaves the area empty with a reason and keeps Berlin", async () => {
  assert.equal(typeof berlin.crime, "function", "berlin.js has no crime() yet");
  const data = baked();
  const out = await berlin.crime("999000", async () => data);
  assert.equal(out.area.value, null);
  assert.ok(out.area.reason);
  assert.ok(out.area.source);
  assert.ok(out.berlin.value);
});

test("crime() does not reject when the baked file cannot be read", async () => {
  assert.equal(typeof berlin.crime, "function", "berlin.js has no crime() yet");
  const out = await berlin.crime("023003", async () => { throw new Error("404"); });
  for (const figure of [out.area, out.berlin]) {
    assert.equal(figure.value, null);
    assert.ok(figure.reason);
    assert.ok(figure.source);
  }
});
