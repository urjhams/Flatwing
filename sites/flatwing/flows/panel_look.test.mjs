// The flat panel as the approved prototype draws it (prototype/index.html, reference 02_flat): short city tiles,
// the sources in the opened panels, owner tiles with the bird and a sublabel, the hint line and the tab row.
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { addText, answer, createState, dismiss, open, openPanel } from "../js/ui/store.js";
import { settle } from "../js/settle.js";
import { withPlan } from "../js/ui/plan.js";
import { flatView } from "../js/ui/views/flat.js";
import { takeAllPlans } from "./plans_taken.mjs";

takeAllPlans(); // the samples as the prototype shows them: the bedroom question is open

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");

const sample = (id = "kreuzberg") => open(createState(), id);
const page = (state) => withPlan(flatView(state), state);
const tiles = (html) => new Map([...html.matchAll(/<button class="(tile[^"]*)"([^>]*)>([\s\S]*?)<\/button>/g)].map(([, look, attrs, inside]) => {
  const part = (tag) => words(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(inside)?.[1] ?? "");
  return [/data-id="([^"]+)"/.exec(attrs)[1], { look: look.split(" "), attrs, inside, figure: part("b"), label: part("em") }];
}));
const panel = (state, id) => {
  const html = page(openPanel(state, id));
  const start = html.indexOf('class="pan"');
  assert.ok(start > 0, `a panel for ${id}`);
  return words(html.slice(html.indexOf(">", start) + 1, html.indexOf("What the city knows")));
};

const CITY = ["night", "sun", "rooms", "work", "food", "kids", "safety", "green", "money"];
const figure = (value, source, date) => ({ value, source, date });
/** An added address of which the city has given these figures. */
function added(city, text = "Turmstraße 21\n10559 Berlin") {
  const state = addText(createState(), text);
  const flats = state.flats.map((f) => (f.id === "added-1" ? { ...f, looking: false, address: { label: "Turmstraße 21, 10559 Mitte", district: "Mitte" }, city } : f));
  return open({ ...state, flats }, "added-1");
}
const FOUND = () => ({
  noise: figure(bySide(41, 57), "Sample noise map", "2022"),
  commute: figure({ minutes: 17, lines: ["M10"] }, "Sample timetable", "2027-01-12"),
  kitas: figure(7, "Sample Kita register", "2026-12-01"),
  school: figure({ name: "Sample School", metres: 433 }, "Sample catchments", "2026/27"),
  crime: {
    area: figure({ years: { 2025: { "Straßenraub, Handtaschen-raub": 464 } } }, "Sample police table", "2025"),
    berlin: figure({ years: { 2025: { "Straßenraub, Handtaschen-raub": 74 } } }, "Sample police table", "2025"),
  },
});

// BH-005
test("a city tile is its icon, the figure and one label, with no source line", () => {
  for (const state of [sample(), added(FOUND())]) {
    const all = tiles(page(state));
    for (const id of CITY) {
      const tile = all.get(id);
      assert.match(tile.inside, /^<svg[^]*<\/svg><b>[^<]+<\/b><em>[^<]*<\/em>$/, id);
      assert.doesNotMatch(tile.attrs, /2022|2025|2026|2027|timetable|OpenStreetMap|register|police/i, `${id}: no source in its name`);
    }
  }
});

// BH-003
test("the night tile reads as in the prototype: the two figures over dB at night", () => {
  const night = (state) => [tiles(page(state)).get("night").figure, tiles(page(state)).get("night").label];
  assert.deepEqual(night(sample()), ["39 or 60", "dB at night"]);
  assert.deepEqual(night(answer(sample(), "kreuzberg", { side: "yard" }, "Lindenhof Homes")), ["39 dB", "bedroom"]);
  assert.deepEqual(night(added({})), ["no figure", "at night"]);
});

// BH-006
test("Add plan promises 3D only where a plan is stood up in 3D", () => {
  assert.equal(tiles(page(sample("marzahn"))).get("rooms").label, "walk in", "a sample comes with its rooms");
  assert.equal(tiles(page(added(FOUND()))).get("rooms").label, "see the rooms");
});

test("the city's tiles are 112 px high with 9 px gaps, one value line at 20 px and one label cut with dots", () => {
  assert.match(declared(".tiles"), /grid-auto-rows:112px/);
  assert.match(declared(".tiles"), /gap:9px/);
  assert.doesNotMatch(declared(".tiles"), /gap:7px|150px/);
  assert.match(declared(".tile b"), /font-size:20px/);
  assert.match(declared(".tile em"), /font-size:14px/);
  for (const part of [".tile[data-action=panel] b", ".tile[data-action=panel] em"]) {
    for (const rule of ["white-space:nowrap", "overflow:hidden", "text-overflow:ellipsis"]) assert.ok(declared(part).includes(rule), `${part}: ${rule}`);
  }
  assert.doesNotMatch(css, /\.tile \.src|\.tile b\.two|data-id=(food|green)\] em/);
});

// BH-003
test("every opened panel of a sample gives the source and date at its figures", () => {
  const rows = {
    night: [/39 dB/, /Berlin noise map 2022/, /2022/],
    sun: [/6\.8 h/, /our own calculation/, /2026-12-22/],
    work: [/13 min/, /VBB timetable/, /2026-12-22/],
    food: [/151 m/, /OpenStreetMap/, /2026-12-22/],
    kids: [/19 Kitas/, /Berlin Kita register/, /2026-12-22/],
    safety: [/464/, /Police Berlin 2025/, /2025/],
    green: [/233 m/, /OpenStreetMap contributors/, /2026-12-22/],
    money: [/1,318 €/, /service charges 2024 and the national average heating cost 2025/, /2024 and 2025/],
  };
  for (const [id, expected] of Object.entries(rows)) for (const what of expected) assert.match(panel(sample(), id), what, id);
  assert.match(panel(sample(), "kids"), /Berlin school catchment 2026\/27/);
  // The rooms give no figure of the city: their sizes come from the plan.
  assert.doesNotMatch(panel(sample(), "rooms"), /dB|police/i);
});

// BH-003
test("every opened panel of an added address gives the source and date, or why there is no figure", () => {
  const state = added(FOUND(), "Turmstraße 21\n10559 Berlin\nWarmmiete: 900 €");
  const rows = {
    night: [/41 dB/, /Sample noise map, 2022/],
    work: [/17 min/, /Sample timetable, 2027-01-12/],
    kids: [/7 Kitas/, /Sample Kita register, 2026-12-01/, /433 m/, /Sample catchments, 2026\/27/],
    safety: [/464/, /Sample police table, 2025/],
    money: [/900 €/, /The warm rent of the listing, date not known/],
    sun: [/No figure yet\. Nothing here is guessed\./],
    food: [/No figure yet\. Nothing here is guessed\./],
    green: [/No figure yet\. Nothing here is guessed\./],
  };
  for (const [id, expected] of Object.entries(rows)) for (const what of expected) assert.match(panel(state, id), what, id);
  assert.match(panel(added(FOUND()), "money"), /No figure: it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing\./);
  assert.match(panel(state, "rooms"), /plan/i);
});

// BH-003
test("a school whose source names no year gets its date, and Berlin's own source is named when it differs", () => {
  const city = FOUND();
  city.crime.berlin = figure(city.crime.berlin.value, "Sample city table", "2024");
  assert.match(panel(added(city), "safety"), /Berlin's figures: A demo: Sample city table, 2024/);
  assert.doesNotMatch(panel(added(FOUND()), "safety"), /Berlin's figures:/);
});

const OWNER = ["genuine", "side", "pets", "viewings", "heating"];
const subs = (state) => OWNER.map((id) => tiles(page(state)).get(id).label);

// BH-005
test("every dashed owner tile carries the amber bird, and so does their heading", () => {
  const html = page(sample());
  for (const id of OWNER) assert.match(tiles(html).get(id).inside, /^<svg class="bd"[^>]*>.*fill="#ffb52e"/, id);
  assert.match(html, /<h3><svg class="bd"[^>]*>(?:(?!<\/svg>).)*<\/svg>What only the owner knows<\/h3>/);
  const answered = answer(sample(), "kreuzberg", { side: "yard" }, "Lindenhof Homes");
  assert.doesNotMatch(tiles(page(answered)).get("side").inside, /class="bd"/, "an answered one has its own icon");
});

// BH-005, BH-010
test("an owner tile's sublabel says how its question would be asked", () => {
  assert.deepEqual(subs(sample()), ["ask owner", "ask owner", "ask owner", "ask owner", "by message"]);
  assert.deepEqual(subs(sample("marzahn")), ["Frau Weber", "Frau Weber", "Frau Weber", "Frau Weber", "by message"]);
  assert.deepEqual(subs(added({})), Array(5).fill("needs the listing"), "an address only: there is no owner to ask yet");
  const odd = added({}, "Turmstraße 21\n10559 Berlin\nAnbieter: <b>Max</b>, privat, Wohnung 12\nKaltmiete: 700 €");
  assert.doesNotMatch(tiles(page(odd)).get("pets").inside, /<b>Max/, "a name from a listing is data");
});

// BH-035, BH-043
test("a flat with hard signs has the red tile that counts them, in place of the warning under its facts", () => {
  const html = page(sample("karlshorst"));
  const red = tiles(html).get("genuine");
  assert.ok(red.look.includes("bad") && red.look.includes("q"));
  assert.deepEqual([red.figure, red.label], ["Really on offer?", "Doesn't fit. 3 odd things"]);
  assert.match(red.attrs, /aria-label="Really on offer\?[^"]*Don&#39;t pay and don&#39;t send your ID/, "a screen reader hears the warning");
  assert.doesNotMatch(words(html), /Don't pay|shows why/);
  assert.match(panel(sample("karlshorst"), "night"), /dB/);
  assert.match(declared(".tile.bad"), /border-color:var\(--bad\)/);
  const one = dismiss(sample("karlshorst"), "karlshorst", "floor");
  assert.equal(tiles(page(one)).get("genuine").label, "Doesn't fit. 2 odd things");
  for (const state of [sample(), sample("marzahn"), added(FOUND())]) assert.doesNotMatch(page(state), /tile q bad|tile a bad|odd thing|Doesn't fit/);
});

// BH-030
test("the red tile stays on a claim, and says that it is one", () => {
  const claim = settle(sample("karlshorst"), { flat: "karlshorst", fact: "genuine", value: "yes", source: "message", by: "Ms Weber", date: "2026-12-23" });
  const red = tiles(page(claim)).get("genuine");
  assert.ok(red.look.includes("bad") && red.look.includes("q"));
  assert.match(red.label, /^Doesn't fit\. 3 odd things\. A claim, not proof\. Ms Weber, 23 Dec$/);
});

test("the prototype's hint stands under the owner tiles, then Remove this flat and the samples note", () => {
  const html = page(sample());
  const at = ["What only the owner knows", "Solid buttons show. Dashed ones look it up, ask the owner's site, or write the message for you.", "Remove this flat", "Samples"].map((part) => html.indexOf(part));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), String(at));
  assert.match(html, /<p class="hint">Solid buttons show\./);
});

// BH-022
test("the flat tab row is as high as the prototype's: 44 px buttons under 2 px", () => {
  assert.match(declared(".tabs button"), /height:44px/);
  assert.match(declared(".tabs"), /padding:2px 16px 0/);
  assert.equal(declared(".page>.tabs"), "", "the row is not in the scrolling page, so no rule of the page adds to it");
});
