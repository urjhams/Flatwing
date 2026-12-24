// Fix round 1 on the product page: how the flat screen and the list look (pull request 6, taste lens).
// What only a browser shows (nothing is cut off, one line at 390 px) a person judges from screenshots.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createState, open, openPanel } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { flatView } from "../js/ui/views/flat.js";
import { takeAllPlans } from "./plans_taken.mjs";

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

// BH-005
test("an open fact's panel stands in the headline's place, above the tiles, as in the prototype", () => {
  for (const id of ["night", "sun", "work", "food", "kids", "safety", "green", "money"]) {
    const html = view(id);
    const at = html.indexOf('class="pan"');
    assert.ok(at > 0 && at < html.indexOf("What the city knows") && at < html.indexOf('class="tiles"'), id);
    assert.doesNotMatch(html, /<h2>/, `${id}: the headline makes room`);
    assert.equal(html.match(/class="pan"/g).length, 1, id);
    assert.match(panel(id), /<header><svg/, `${id}: its icon in the head`);
  }
  assert.match(view(null), /<h2>/);
  assert.doesNotMatch(view(null), /class="pan"/);
});

// BH-003
test("every city tile carries its whole source and date, and the style lets that line wrap", () => {
  const lines = [...view(null).matchAll(/<small class="src">(.*?)<\/small>/g)].map((m) => m[1].replace(/<\/?span>/g, ""));
  assert.deepEqual(lines, ["Noise map, 2022", "Our calculation, 22 Dec 2026", "VBB timetable, 22 Dec 2026", "OpenStreetMap, 22 Dec 2026",
    "Kita register, 22 Dec 2026", "Police Berlin, 2025", "OSM, 22 Dec 2026", "Averages, 2024/25"]);
  const src = declared(".tile .src");
  assert.doesNotMatch(src, /nowrap|ellipsis|overflow:hidden|line-clamp/);
  assert.match(src, /font-size:14px/);
});

test("two night figures on one tile are set smaller and on one line, one figure is not", () => {
  assert.match(view(null), /<b class="two">39 or 60 dB<\/b>/);
  assert.doesNotMatch(view(null).replace(/<b class="two">39 or 60 dB<\/b>/, ""), /class="two"/);
  assert.match(declared(".tile b.two"), /white-space:nowrap/);
});

// BH-003
test("the noise panel is two sound cards, one for each wall, and names the bedroom only when known", () => {
  const html = panel("night");
  const cards = [...html.matchAll(/<div class="wall( on)?">(.*?)<\/div>/g)].map((m) => [Boolean(m[1]), words(m[2])]);
  assert.deepEqual(cards, [[false, "Yard wall 39 dB at night"], [false, "Street wall 60 dB at night"]]);
  const state = openPanel(flat(), "night");
  state.flats.find((f) => f.id === "kreuzberg").facts.night_db = { value: 39 };
  assert.match(flatView(state), /<div class="wall on">.*?39.*?bedroom/);
  assert.equal(flatView(state).match(/class="wall on"/g).length, 1);
});

test("the trip panel is a line of stops with their minutes", () => {
  const html = panel("work");
  assert.match(html, /class="trip"/);
  assert.match(words(html), /6 min walk 408 m U8 Kottbusser Tor 6 min Moritzplatz 8 min .* Alexanderplatz 13 min/);
  assert.match(words(html), /Stops: BVG timetable, Tuesday 12 January 2027, 8:30/);
  // A change of line: the stop where it changes is named once.
  assert.equal(words(panel("work", "karlshorst")).match(/Warschauer Str\./g).length, 1);
});

test("a trip without known stops shows its lines and the end, and no invented stop", () => {
  const state = openPanel(flat(), "work");
  Object.assign(state.flats[0], { id: "added", sample: false, city: { commute: { value: { minutes: 17, lines: ["M10", "U2"] }, source: "VBB timetable", date: "2027-01-12" } } });
  state.at = "added";
  const html = flatView(state);
  const line = html.slice(html.indexOf('class="trip"'), html.indexOf("17 min to Alexanderplatz</b>"));
  assert.match(words(line), /Home M10 U2 Alexanderplatz 17 min/);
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
  const own = /id="all"[^>]*placeholder="([^"]+)"/.exec(allView(createState()))[1];
  assert.notEqual(own, "Can I bring my cat?");
  assert.match(read("../js/ui/views/start.js"), /Can I bring my cat\?/);
});

test("the question box at the bottom takes the panel's width, and the sheet has its grab handle", () => {
  assert.match(declared("#dock .bar"), /width:auto/);
  assert.match(read("../index.html"), /<section id="sheet"[^>]*><div id="grab" aria-hidden="true"><i><\/i><\/div><div id="pages">/);
});
