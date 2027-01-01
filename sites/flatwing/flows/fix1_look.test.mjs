// Fix round 1 on the product page: how the flat screen and the list look (pull request 6, taste lens).
// What only a browser shows (nothing is cut off, one line at 390 px) a person judges from screenshots.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createState, open, openPanel } from "../js/ui/store.js";
import { askForm } from "../js/ui/views/all.js";
import { flatView } from "../js/ui/views/flat.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { tileWords } from "../js/ui/views/city.js";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const flat = (id = "kreuzberg") => open(createState(), id);
const view = (panel, id) => flatView(panel ? openPanel(flat(id), panel) : flat(id));
const panel = (name, id) => {
  const html = view(name, id);
  return html.slice(html.indexOf('class="pan"'), html.indexOf("What the city knows"));
};
const css = read("../styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);
const declared = (selector) => rules.filter(([s]) => s.split(",").includes(selector)).map(([, body]) => body).join(";");

// BH-005, BH-084
// changed by the order of 27 December 2026, D-040: the row of questions stands over the panel, where the grid was under it.
test("an open question's panel stands under the row of questions, one at a time", () => {
  for (const id of ["night", "sun", "work", "food", "kids", "safety", "green", "money"]) {
    const html = view(id);
    const at = html.indexOf('class="pan"'), row = html.indexOf('data-action="panel" data-id="night"');
    assert.ok(row > 0 && row < at, id);
    assert.equal(html.match(/class="pan"/g).length, 1, id);
    assert.match(panel(id), /<header><svg/, `${id}: its icon in the head`);
  }
  assert.match(view(null), /<h2>/);
  assert.doesNotMatch(view(null), /class="pan"/);
});

// BH-003
test("every city figure's whole source and date stand in its opened panel, at least 14 px high", () => {
  const lines = ["night", "sun", "work", "food", "kids", "safety", "green", "money"].map((id) => words(/<small class="src">(.*?)<\/small>/.exec(panel(id))[1]));
  const wanted = [/noise map 2022.*, 2022$/, /our own calculation.*22 Dec 2026/, /VBB timetable.*22 Dec 2026/, /OpenStreetMap.*22 Dec 2026/,
    /Kita register.*22 Dec 2026/, /Police Berlin 2025.*, 2025$/, /OpenStreetMap contributors, 22 Dec 2026/, /service charges 2024.*heating cost 2025.*, 2024 and 2025$/];
  wanted.forEach((line, i) => assert.match(lines[i], line));
  assert.match(declared(".src"), /font-size:14px/);
});

// The tiles went with the order of 27 December 2026 (D-040): the same words are the question's own answer.
test("the night answer gives both figures and one label under them", () => {
  const state = flat();
  assert.deepEqual(tileWords(state.flats.find((f) => f.id === "kreuzberg"), "night"), { value: "39 or 60", label: "dB at night" });
});

// BH-003
test("the noise panel is two sound cards, one for each wall, and names the bedroom only when known", () => {
  const html = panel("night");
  const cards = [...html.matchAll(/<div class="wall( on)?">(.*?)<\/div>/g)].map((m) => [Boolean(m[1]), words(m[2])]);
  // changed by the plan of 2026-12-25, parts N and S (D-020): the figure says that it is outside the wall
  assert.deepEqual(cards, [[false, "Yard wall 39 dB outside the wall"], [false, "Street wall 60 dB outside the wall"]]);
  const state = openPanel(flat(), "night");
  // changed by the plan of 2026-12-25, parts N and S (D-019): the bedroom is marked by its side, not by an equal figure
  Object.assign(state.flats.find((f) => f.id === "kreuzberg"), { got: { side: { value: "yard" } } });
  assert.match(flatView(state), /<div class="wall on">.*?bedroom.*?39/);
  assert.equal(flatView(state).match(/class="wall on"/g).length, 1);
});

test("the trip panel is a line of stops with their minutes", () => {
  const html = panel("work");
  assert.match(html, /class="trip"/);
  assert.match(words(html), /6 min walk 408 m U8 Kottbusser Tor 6 min Moritzplatz 8 min .* Alexanderplatz city centre 13 min/);
  assert.match(words(html), /Stops: BVG timetable, Tuesday 12 Jan 2027, 8:30/);
  // A change of line: the stop where it changes is named once.
  // BH-367: the legs stand above the fold; the line of stops with every station is in it.
  const line = panel("work", "karlshorst").split('class="trip"')[1];
  assert.equal(words(`<b${line}`).match(/Warschauer Str\./g).length, 1);
});

test("a trip without known stops shows its lines and the end, and no invented stop", () => {
  const state = openPanel(flat(), "work");
  Object.assign(state.flats[0], { id: "added", sample: false, city: { commute: { value: { minutes: 17, lines: ["M10", "U2"] }, source: "VBB timetable", date: "2027-01-12" } } });
  state.at = "added";
  const html = flatView(state);
  const line = html.slice(html.indexOf('class="trip"'), html.indexOf("17 min to Alexanderplatz</b>"));
  assert.match(words(line), /Home M10 U2 Alexanderplatz city centre 17 min/);
  assert.doesNotMatch(line, /min walk|Kottbusser|BVG/);
});

test("the safety panel opens with what the figures mean and draws each against Berlin", () => {
  const html = panel("safety");
  assert.match(words(html), /Street robbery is 6\.3 times Berlin's rate\. Break-ins are below Berlin's rate\./);
  assert.match(words(html), /464, Berlin 74\. 6\.3 times/);
  assert.match(words(html), /1,149, Berlin 580\. 2\.0 times/);
  assert.equal(html.match(/class="m /g).length, 7, "one bar for each row");
  assert.match(html, /class="m high"><i style="width:96\.2%"><\/i><u style="left:15\.3%">/);
  assert.match(html, /class="m low"/, "237 against 272 is not marked as high");
  assert.match(words(panel("safety", "marzahn")), /Street robbery is below Berlin's rate\./);
  assert.match(html, /among the 3 highest of 143 areas/, "each row says its rank among the police areas");
});

// BH-026
test("the list's box for all flats shows another example than the box at the bottom", () => {
  const own = /id="all"[^>]*placeholder="([^"]+)"/.exec(askForm())[1];
  assert.notEqual(own, "Can I bring my cat?");
  assert.match(read("../js/ui/views/start.js"), /Can I bring my cat\?/);
});

test("the question box at the bottom takes the panel's width, and the sheet has its grab handle", () => {
  assert.match(declared("#dock .bar"), /width:auto/);
  // Order of 27 December, part 1: the handle works by drag, tap and keyboard (sheet_stops_cases_test.mjs), so it is not hidden.
  assert.match(read("../index.html"), /<section id="sheet"[^>]*><(div|button)\b[^>]*\bid="grab"[\s\S]*?<\/\1><div id="strip"><\/div><div id="pages">/);
  assert.doesNotMatch(/<[a-z]+\b[^>]*\bid="grab"[^>]*>/.exec(read("../index.html"))[0], /aria-hidden/, "a screen reader finds the handle");
});
