// Three panels of a flat that were thinner than the approved screens (04_work, 06_kids, 07_safety), and the flat tabs
// that stay while a long panel is read (09_ask).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { crime } from "../js/berlin.js";
import { createState, open, openPanel } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
const TABLE = JSON.parse(readFileSync(new URL("../data/baked/crime.json", import.meta.url), "utf8"));
const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const AREA_OF = { kreuzberg: "023003", karlshorst: "115013", marzahn: "101002" }; // the police areas of the three samples
const sample = (id, panel) => openPanel(open(createState(), id), panel).flats.find((f) => f.id === id);
const panel = (id, name) => cityPanel(sample(id, name), name);
const added = (city) => ({ ...sample("kreuzberg", null), id: "added", sample: false, city });
const within = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("waited too long")), 2000)))]).finally(() => clearTimeout(timer));
};
const table = async () => ({ ...TABLE });

/* Kitas and school */
const rows = (html) => [...html.matchAll(/<div><i class="no"[^>]*>\d<\/i><span>([^<]*)<small>(.*?)<\/small><\/span><b>(\d+) m<\/b><\/div>/g)].map((m) => [words(m[1]), words(m[2]), +m[3]]);

// BH-005
test("the Kitas panel of a sample lists the school, then the three nearest Kitas, nearest first", () => {
  assert.deepEqual(rows(panel("kreuzberg", "kids")), [
    ["Hunsrück-Grundschule", "Primary school of this address. This page: computed from Berlin school catchment 2026/27", 516],
    ["Schokokids", "Kita, 23 places", 132], ["AWO Wassertropfen", "Kita, 54 places", 140], ["KOTTI e.V.", "Kita, 50 places", 140],
  ]);
  assert.deepEqual(rows(panel("karlshorst", "kids")).map((r) => [r[0], r[2]]), [["Richard-Wagner-Schule", 175], ["Am Carlsgarten", 180], ["Pepe Rakete", 313], ["Karlskids", 431]]);
  assert.deepEqual(rows(panel("marzahn", "kids")).map((r) => [r[0], r[1]]), [["Peter-Pan-Grundschule", "Primary school of this address. This page: computed from Berlin school catchment 2026/27"], ["Katz und Maus", "Kita, 200 places"]]);
});

// BH-003
test("the Kitas panel gives the count, the source and the date once", () => {
  const text = words(panel("kreuzberg", "kids"));
  assert.match(text, /19 Kitas within 500 m\. Places are all places, not free ones\. This page: computed from Berlin Kita register, read 22 Dec 2026\./);
  for (const once of [/Kita register/g, /school catchment/g, /within 500 m/g]) assert.equal(text.match(once).length, 1, String(once));
  assert.match(words(panel("marzahn", "kids")), /1 Kita within 500 m\./);
});

// BH-003
test("an added address whose data gives no Kita names keeps the count", () => {
  const html = cityPanel(added({ kitas: { value: 7, source: "Kita register", date: "2026-12-01" }, school: { value: { name: "A School", metres: 433 }, source: "Catchments", date: "2026/27" } }), "kids");
  assert.match(words(html), /7 Kitas within 500 m A public source: Kita register, 1 Dec 2026 Primary school of the catchment: A School, 433 m/);
  assert.equal(rows(html).length, 0);
});

/* Safety */
const KINDS = [["Street robbery", "Straßenraub, Handtaschen-raub"], ["Assault", "Körper-verletzungen -insgesamt-"], ["Drug offences", "Rauschgift-delikte"],
  ["Break-ins", "Wohnraumeinbruch"], ["Arson", "Brandstiftung"], ["Property damage", "Sach-beschädigung -insgesamt-"], ["Bike theft", "Fahrraddiebstahl"]];
const column = (group) => TABLE.groups.indexOf(group);
const AREAS = Object.values(TABLE.areas).map((a) => a.years[2025]);
const higher = (area, group) => AREAS.filter((row) => row[column(group)] > TABLE.areas[area].years[2025][column(group)]).length;
const safetyRows = (html) => [...html.matchAll(/<div class="b"><span>([^:<]*): ([\d,]+), Berlin ([\d,]+)\.<\/span><b>[\d.]+ times<\/b><div class="m [a-z]+">.*?<\/div>(?:<small>([^<]*)<\/small>)?<\/div>/g)]
  .map((m) => [m[1], +m[2].replaceAll(",", ""), +m[3].replaceAll(",", ""), m[4]]);
const place = (n) => (n < 3 ? "among the 3 highest of 143 areas" : n >= 129 ? "among the lowest tenth in Berlin" : `lower than in ${n} of 143 areas`);

// BH-003
test("safety of a sample has every kind by situation, as the baked police table gives it", () => {
  assert.equal(AREAS.length, 143, "the table holds all of Berlin's areas");
  for (const [id, area] of Object.entries(AREA_OF)) {
    const html = panel(id, "safety");
    assert.deepEqual(safetyRows(html), KINDS.map(([name, group]) => [name, TABLE.areas[area].years[2025][column(group)], TABLE.berlin[2025][column(group)], place(higher(area, group))]), id);
    assert.match(words(html), /On the street Street robbery.*Assault.*Drug offences.*At home Break-ins.*Arson.*Property damage.*Your things Bike theft/);
    assert.match(words(html), /Police Berlin 2025/);
    assert.doesNotMatch(words(html), /unsafe|dangerous/i);
  }
  assert.match(words(panel("kreuzberg", "safety")), /among the 3 highest of 143 areas.*lower than in 79 of 143 areas/);
});

// BH-003
test("the city's police figures say in how many areas each rate is higher", async () => {
  const groups = ["Raub", "Brandstiftung"];
  const data = { groups, berlin: { 2025: [5, 5] }, areas: { "000001": { name: "A", years: { 2024: [99, 99], 2025: [1, 9] } }, "000002": { name: "B", years: { 2025: [2, 9] } }, "000003": { name: "C", years: { 2025: [3, 1] } } } };
  const { area, berlin } = await within(crime("000001", async () => data));
  assert.deepEqual(area.value.rank, { of: 3, higher: { Raub: 2, Brandstiftung: 0 } });
  assert.equal(berlin.value.rank, undefined);
});

// BH-003
test("an added address gets the same ranks as a sample in its area", async () => {
  const police = await within(crime(AREA_OF.kreuzberg, table));
  const html = cityPanel(added({ crime: police }), "safety");
  assert.deepEqual(safetyRows(html), safetyRows(panel("kreuzberg", "safety")));
});

// BH-003
test("a rank among the lowest tenth is said so, and without a rank no line is made up", () => {
  const year = { "Straßenraub, Handtaschen-raub": 10 };
  const of = (rank) => cityPanel(added({ crime: { area: { value: { years: { 2025: year }, rank }, source: "Police", date: "2025" }, berlin: { value: { years: { 2025: year } } } } }), "safety");
  const rank = (higherIn) => ({ of: 143, higher: { "Straßenraub, Handtaschen-raub": higherIn } });
  assert.match(of(rank(129)), /<small>among the lowest tenth in Berlin<\/small>/);
  assert.match(of(rank(128)), /<small>lower than in 128 of 143 areas<\/small>/);
  assert.match(of(rank(2)), /<small>among the 3 highest of 143 areas<\/small>/);
  assert.match(of(rank(3)), /<small>lower than in 3 of 143 areas<\/small>/);
  assert.doesNotMatch(words(of(undefined)), /areas,|of \d+ areas|highest|tenth/);
});

/* Trip */
const count = (text, part) => text.split(part).length - 1;

// BH-005
test("the trip panel says the minutes and each line once, with one source line", () => {
  for (const [id, minutes, lines] of [["kreuzberg", 13, ["U8"]], ["karlshorst", 23, ["S3", "S9"]], ["marzahn", 28, ["S7"]]]) {
    const [panelHtml] = panel(id, "work").split("<h4>Stops nearby</h4>"); // the stops around the house stand below the trip
    // BH-367: one line for each leg stands above the fold; the line of stops, with its stations, is in it.
    const html = panelHtml.slice(panelHtml.indexOf("<details"));
    const text = words(html);
    // The heading holds the figure of the tile (BH-351); in the fold the trip says it once.
    assert.equal(count(text, `${minutes} min`), 1, text);
    for (const line of lines) assert.equal(count(text, line), 1, text);
    assert.equal(count(html, 'class="src"'), 1);
    assert.equal(count(html, "<p>"), 0);
    assert.match(text, /Stops: BVG timetable, Tuesday 12 Jan 2027, 8:30\. A public source: VBB timetable.*22 Dec 2026/);
  }
});

// BH-003
test("the trip of an added address says the minutes once, and when the timetable was asked for", () => {
  const html = cityPanel(added({ commute: { value: { minutes: 17, lines: ["M10", "U2"] }, source: "VBB timetable", date: "2027-01-12" } }), "work");
  const fold = words(html.slice(html.indexOf("<details")));
  assert.equal(count(fold, "17 min"), 1);
  assert.equal(count(fold, "M10"), 1);
  assert.match(words(html), /Tuesday, 8:30\. A public source: VBB timetable, 12 Jan 2027/);
  assert.match(words(cityPanel(added({ commute: { value: null, source: "VBB timetable", reason: "the source could not be read" } }), "work")), /No figure: the source could not be read\./);
});

/* The flat tabs */
// No behavior in BEHAVIORS.md fits: where the tabs stay is a look of reference 09_ask.
test("the row of flat tabs stays at the top of the sheet while a long panel scrolls", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<div id="strip"><\/div><div id="pages">/, "above what scrolls, not in it");
  assert.match(css, /\n#strip\{[^}]*flex:none/);
});
