// Slice PG-03: the flat screen (reference 02_flat) and its panels (03_night to 07_safety).
//
//   flatView(state)  js/ui/views/flat.js, the inside of #pages for the flat in state.at
//   state.panel      the data-id of the tile that is open (a new field of store.js). The panel is the element
//                    with the class "pan", as in the prototype. A tile is a button with the class "tile",
//                    with data-action and data-id; dashed ones also have the class "q".
//   flat.city        what the city said about an added flat, contract "City figure": { value, source, date },
//                    or { value: null, source, reason }. Names as in berlin.js (noise, kitas, school, commute,
//                    crime.area, crime.berlin); "shops" for the baked shops.
//
// The city's answers here are stand-ins: no network. Street robbery, break-ins and bike theft of 2025 are
// the figures of SPEC section 6. Every other number in the stand-ins is a sample made up for this test.
import test from "node:test";
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { createState, found, open, answer, dismiss } from "../js/ui/store.js";
import { settle } from "../js/settle.js";
import { icon } from "../../../prototype/icons.js";
import { flatView } from "../js/ui/views/flat.js";
import { tileWords } from "../js/ui/views/city.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { addText } from "./see_flat.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const EM_DASH = String.fromCharCode(8212);
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0*39;|&#x27;|&apos;/gi, "'").replace(/&amp;|&#0*38;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({ attrs, text: words(inside), label: attrs.match(/aria-label="([^"]*)"/)?.[1] || "" }));
const attr = (b, name) => b.attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const classes = (b) => (attr(b, "class") || "").split(/\s+/);
// Since the order of 27 December 2026 (D-040) the city's facts are one row of named buttons; their figures are said by
// tileWords (the capsule, the assistant) and stand in the panel. The owner's questions are tiles as before.
const ROW = { "Night noise": "night", Sun: "sun", "To Alex": "work", Groceries: "food", Kitas: "kids", Safety: "safety" };
const tiles = (html) => buttons(html).filter((b) => classes(b).includes("tile") || (attr(b, "data-action") === "panel" && !attr(b, "class")));
const figures = (state, name) => words(Object.values(tileWords(state.flats.find((f) => f.id === state.at), ROW[name])).join(" "));
const tile = (html, name) => {
  const hit = tiles(html).find((b) => (ROW[name] ? attr(b, "data-id") === ROW[name] : `${b.label} ${b.text}`.includes(name)));
  assert.ok(hit, `a tile for "${name}"`);
  return hit;
};

/** The element with the class "pan", with everything inside it, or "". */
function panelOf(html) {
  const start = /<(div|section|article)\b[^>]*\bclass="(?:[^"]*\s)?pan(?:\s[^"]*)?"[^>]*>/.exec(html);
  if (!start) return "";
  let depth = 0;
  for (const m of html.slice(start.index).matchAll(new RegExp(`<(/?)${start[1]}\\b[^>]*>`, "g"))) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(start.index, start.index + m.index + m[0].length);
  }
  return "";
}

/** The flat screen with the tile of this name pressed: the whole page and the words of its panel. */
function press(state, name) {
  const id = attr(tile(flatView(state), name), "data-id");
  assert.ok(id, `the tile "${name}" says what it opens (data-id)`);
  const html = flatView({ ...state, panel: id });
  const pan = panelOf(html);
  assert.ok(pan, `pressing "${name}" opens a panel`);
  assert.ok(!html.includes(EM_DASH), "no em dash");
  return { id, html, pan, text: words(pan) };
}

/** Each of `beside` stands close to the figure, not somewhere else on the page. */
function nextTo(text, figure, ...beside) {
  const hits = [...text.matchAll(new RegExp(figure.source, "g"))];
  assert.ok(hits.length, `${figure} is in: ${text}`);
  const close = hits.some((h) => beside.every((b) => b.test(text.slice(Math.max(0, h.index - 220), h.index + h[0].length + 220))));
  assert.ok(close, `${beside.join(" and ")} stand next to ${figure} in: ${text}`);
}

const HOUSE = { id: "a1", label: "Turmstraße 21, 10559 Mitte", district: "Mitte", area: "023003", at: [389000, 5820000], lonLat: [13.34, 52.52] };
const fig = (value, source, date) => ({ value, source, date });
const years = (row) => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [2016 + i, row]));
const area = { "Straßenraub, Handtaschen-raub": 464, "Wohnraumeinbruch": 237, "Fahrraddiebstahl": 1149, "Körper-verletzungen -insgesamt-": 1301, "Rauschgift-delikte": 1302, "Brandstiftung": 41, "Sach-beschädigung -insgesamt-": 1303, "Diebstahl an/aus Kfz": 1304, "Diebstahl von Kraftwagen": 141 };
const berlin = { "Straßenraub, Handtaschen-raub": 74, "Wohnraumeinbruch": 272, "Fahrraddiebstahl": 580, "Körper-verletzungen -insgesamt-": 601, "Rauschgift-delikte": 602, "Brandstiftung": 21, "Sach-beschädigung -insgesamt-": 603, "Diebstahl an/aus Kfz": 604, "Diebstahl von Kraftwagen": 61 };
const CITY = () => ({
  noise: fig(bySide(41, 57), "Sample noise map of the city", "2022"),
  kitas: fig(7, "Sample Kita register", "2026-12-01"),
  school: fig({ name: "Sample Primary School", metres: 433 }, "Sample school catchments", "2026/27"),
  commute: fig({ minutes: 17, lines: ["U9"] }, "Sample VBB timetable", "2027-01-12"),
  shops: fig([{ name: "Sample Market", metres: 321 }], "Sample OpenStreetMap extract", "2026-11-30"),
  crime: {
    area: fig({ name: "Sample police area", years: years(area) }, "Police Berlin, sample table", "2025"),
    berlin: fig({ name: "Berlin", years: years(berlin) }, "Police Berlin, sample table", "2025"),
  },
});

/** An added flat whose address the register knows, with what the city said about it. */
function added(city = CITY()) {
  const state = found(addText(createState(), "Turmstr. 21, 10559 Berlin"), "added-1", [HOUSE]);
  return { ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, city } : f)) };
}
const sample = (id) => open(createState(), id);

test("the headline says what matters about the flat, and follows the answer about the bedroom", () => {
  const headline = (state) => words(flatView(state).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] || "");
  assert.match(headline(sample("marzahn")), /where is the bedroom\?/i);
  assert.match(headline(answer(sample("kreuzberg"), "kreuzberg", { side: "yard" }, "Lindenhof Homes")), /Sleep in the quiet/);
  assert.match(headline(answer(sample("kreuzberg"), "kreuzberg", { side: "street" }, "Lindenhof Homes")), /bedroom gets the street/i);
});

test("every fact is a button: solid when known, dashed when only the owner knows it", () => {
  const html = flatView(sample("kreuzberg"));
  for (const [name, value] of [["Night noise", /39.*60/], ["Sun", /6\.8 h/], ["To Alex", /13 min/], ["Groceries", /151 m/], ["Kitas", /19/], ["Safety", /464|6\.3/]]) {
    const b = tile(html, name);
    assert.ok(!classes(b).includes("q"), `${name} is solid`);
    assert.match(figures(sample("kreuzberg"), name), value, name);
  }
  assert.match(words(html), /What only the owner knows/);
  for (const name of ["Really on offer?", "Bedroom side", "Pets allowed?", "See it", "Heating works?"]) assert.ok(classes(tile(html, name)).includes("q"), `${name} is dashed`);
  for (const b of tiles(html)) assert.ok(attr(b, "data-action") && attr(b, "data-id"), `"${b.text}" can be pressed`);
});

test("an answered question is no longer dashed", () => {
  const html = flatView(answer(sample("kreuzberg"), "kreuzberg", { side: "yard" }, "Lindenhof Homes"));
  assert.ok(classes(tile(html, "Pets allowed?")).includes("q"));
  const side = tiles(html).find((b) => /yard|quiet side/i.test(b.text));
  assert.ok(side && !classes(side).includes("q"), "the bedroom side is a solid button that says which side");
  assert.match(side.text, /Lindenhof Homes/, "and who said it");
});

// BH-005
test("pressing a solid button opens its panel on the same page", () => {
  const { id, html } = press(sample("kreuzberg"), "Night noise");
  assert.equal(tiles(html).length, tiles(flatView(sample("kreuzberg"))).length, "the buttons stay");
  for (const b of tiles(html)) assert.equal(attr(b, "aria-pressed") === "true", attr(b, "data-id") === id, b.text);
  assert.ok(buttons(panelOf(html)).some((b) => /close/i.test(`${b.label} ${b.text}`)), "the panel can be closed");
  assert.equal(panelOf(flatView(sample("kreuzberg"))), "", "no panel before a button is pressed");
});

// BH-003
test("night noise is calculated and shown for each wall, with source and date", () => {
  const { text } = press(sample("kreuzberg"), "Night noise");
  assert.match(text, /Yard[^0-9]{0,60}39 ?dB/);
  assert.match(text, /Street[^0-9]{0,60}60 ?dB/);
  nextTo(text, /39 ?dB/, /noise map/i, /2022/);
  assert.match(text, /calculated/i);
  assert.doesNotMatch(text, /measured/i);

  const other = press(added(), "Night noise").text;
  nextTo(other, /41 ?dB/, /Sample noise map of the city/, /2022/);
  nextTo(other, /57 ?dB/, /Sample noise map of the city/, /2022/);
  assert.match(other, /wall/i);
  assert.match(other, /calculated/i);
  assert.doesNotMatch(other, /measured/i);
});

// BH-003
test("sun, the trip, groceries, Kitas and school of a sample stand with source and date", () => {
  const panel = (name) => press(sample("kreuzberg"), name).text;
  nextTo(panel("Sun"), /6\.8 ?h/, /calculation/i, /20\d\d/);
  const work = panel("To Alex");
  nextTo(work, /13 ?min/, /VBB/, /20\d\d/);
  assert.match(work, /U8/);
  nextTo(panel("Groceries"), /151 ?m\b/, /OpenStreetMap/, /20\d\d/);
  const kids = panel("Kitas");
  nextTo(kids, /\b19\b/, /Kita register/i, /20\d\d/);
  nextTo(kids, /516 ?m\b/, /school catchment/i, /2026\/27/);
  assert.match(kids, /Hunsrück/);
});

// BH-003
test("every city figure of an added flat stands with its own source and date", () => {
  const panel = (name) => press(added(), name).text;
  nextTo(panel("To Alex"), /17 ?min/, /Sample VBB timetable/, /2027-01-12|12 January 2027/);
  nextTo(panel("Groceries"), /321 ?m\b/, /Sample OpenStreetMap extract/, /2026-11-30|30 November 2026/);
  const kids = panel("Kitas");
  nextTo(kids, /\b7\b Kitas|Kitas[^.]{0,40}\b7\b/, /Sample Kita register/, /2026-12-01|1 December 2026/);
  nextTo(kids, /433 ?m\b/, /Sample school catchments/, /2026\/27/);
  assert.match(kids, /Sample Primary School/);
});

// BH-003
test("a missing figure is named, never guessed", () => {
  const city = CITY();
  city.noise = { value: null, source: "Sample noise map of the city", reason: "the source did not answer in time" };
  const state = added(city);
  assert.match(figures(state, "Night noise"), /no figure/i);
  const { text } = press(state, "Night noise");
  assert.match(text, /did not answer in time/);
  assert.match(text, /Sample noise map of the city/, "the panel still names its source");
  assert.doesNotMatch(text, /\d ?dB/, "no figure is made up");
  assert.doesNotMatch(flatView({ ...state, panel: attr(tile(flatView(state), "Night noise"), "data-id") }), /undefined|NaN|\[object/);
});

// SPEC section 7
test("safety is by situation, beside the Berlin figure, for a police area", () => {
  const { text } = press(added(), "Safety");
  for (const situation of [/On the street/i, /At home/i, /Your things/i]) assert.match(text, situation);
  nextTo(text, /\b464\b/, /Street robbery/i, /\b74\b/, /Berlin/);
  nextTo(text, /\b237\b/, /Break-ins/i, /\b272\b/);
  nextTo(text, /\b1,?149\b/, /bike/i, /\b580\b/);
  nextTo(text, /\b464\b/, /Police Berlin/, /2025/);
  assert.match(text, /2016/, "ten years");
  assert.match(text, /police area/i);
  assert.match(text, /Sample police area/);
  assert.match(text, /visitors[^.]*(worse|higher)|(worse|higher)[^.]*visitors/i, "areas with many visitors look worse");
  assert.doesNotMatch(text, /dangerous|unsafe/i);
});

// SPEC section 7
test("safety of a sample stands beside Berlin's figure too", () => {
  const { text } = press(sample("kreuzberg"), "Safety");
  nextTo(text, /\b464\b/, /Street robbery/i, /\b74\b/);
  nextTo(text, /\b237\b/, /Break-ins/i, /\b272\b/);
  nextTo(text, /\b1,?149\b/, /bike/i, /\b580\b/);
  nextTo(text, /\b464\b/, /Police Berlin/, /2025/);
  assert.match(text, /police area/i);
  assert.match(text, /visitors/i);
  assert.doesNotMatch(text, /dangerous|unsafe/i);
});

// BH-005
test("in the running page a press opens the panel and close shuts it", async (t) => {
  const elements = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });
  const listeners = {};
  const document = {
    body: { className: "" },
    getElementById: (id) => (elements[id] ||= element()),
    querySelector: () => ({ content: "" }),
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  await import("../js/ui/dom.js?visit=pg03");

  const click = (b) => listeners.click({ target: { closest: () => ({ dataset: Object.fromEntries([...b.attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])) }) } });
  const shown = () => elements.pages.innerHTML;
  click({ attrs: 'data-action="open" data-id="kreuzberg"' }); // the start page need not have a tile for it
  click(tile(shown(), "Night noise"));
  assert.match(words(panelOf(shown())), /39 ?dB/, "the night panel is on the flat's page");
  const close = buttons(panelOf(shown())).find((b) => /close/i.test(`${b.label} ${b.text}`));
  assert.ok(close, "a close button");
  click(close);
  assert.equal(panelOf(shown()), "", "closed");
  assert.ok(tiles(shown()).length, "and the flat is still there");
});

// Slice PG-08: the flat screen as the reference shows it (02_flat-phone.jpg, 02_flat-desktop.jpg).
const headline = (state) => words(flatView(state).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] || "");
/** What stands between the headline and the tiles. */
const lead = (state) => words(flatView(state).split("</h2>").slice(1).join("</h2>").split("What the city knows")[0]);
const settled = (state, flat, fact, value, source, by) => settle(state, { flat, fact, value, source, by, date: "2026-12-23" });
const pasted = (...lines) => {
  const state = addText(createState(), ["Turmstraße 21", "10559 Berlin", ...lines].join("\n"));
  return open(state, state.flats.at(-1).id);
};

// BH-005
test("the headline says what the facts mean and never claims what is still open", () => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const text = headline(sample(id));
    assert.notEqual(text.toLowerCase(), id, "a sentence about the flat, not its name");
    assert.doesNotMatch(text, /sleep in the quiet|quiet to sleep|quiet bedroom|gets the street/i, `${id}: nobody has said which side the bedroom is on`);
  }
  assert.doesNotMatch(headline(added()), /quiet|sun|cheap|gets the street/i, "an added flat of which only the walls are known");
  assert.match(headline(settled(sample("kreuzberg"), "kreuzberg", "side", "yard", "site", "Lindenhof Homes")), /Sleep in the quiet/);
  assert.match(headline(settled(sample("kreuzberg"), "kreuzberg", "genuine", "no", "site", "Lindenhof Homes")), /leave this one/i);
});

test("the headline is worked out from the facts: cheapest only while it is, the floor only while the sign stands", () => {
  assert.match(headline(sample("marzahn")), /cheapest/i);
  const cheaper = addText(createState(), "Turmstraße 21\n10559 Berlin\nWarmmiete: 500 €\nWohnfläche: 50 m²");
  assert.doesNotMatch(headline(open(cheaper, "marzahn")), /cheapest/i, "another flat costs less");
  assert.match(headline(sample("karlshorst")), /floor that isn't there/i);
  assert.doesNotMatch(headline(dismiss(sample("karlshorst"), "karlshorst", "floor")), /floor that isn't there/i, "the visitor said the listing does not say that");
});

test("one line under the headline: size, floor and the monthly cost, only what is known", () => {
  assert.ok(lead(sample("kreuzberg")).includes("72 m², 2nd floor, 1,318 € a month, all in"), lead(sample("kreuzberg")));
  assert.ok(lead(sample("marzahn")).includes("72 m², 12th floor, 700 € a month, all in"), lead(sample("marzahn")));
  assert.match(lead(sample("karlshorst")), /72 m², 5th floor, (it|the listing) says, /, "the floor the city does not see is only what the listing says");
  for (const [field, floor] of [["Etage: 1. OG", "1st floor"], ["Etage: 3. OG", "3rd floor"]]) {
    const text = lead(pasted("Kaltmiete: 700 €", "Wohnfläche: 50 m²", field, "Gas-Etagenheizung"));
    assert.ok(text.includes(`50 m², ${floor}, 865 € a month, all in`), text);
  }
  assert.doesNotMatch(lead(added()), /m²|floor|a month|undefined|NaN/);
});

// BH-003
test("a city question is its button, a short figure with its label, and the icon, with its source and date in its panel", () => {
  const check = (state, rows) => {
    const html = flatView(state);
    for (const [name, glyph, line] of rows) {
      const b = tile(html, name), pan = press(state, name).pan;
      assert.equal(b.text.replace(/^Way$/, "To Alex"), name, "the button says its name");
      assert.ok(pan.split("</header>")[0].includes(icon(glyph).match(/ d="([^"]+)"/)[1]), `${name}: the icon "${glyph}" of prototype/icons.js`);
      const lines = [...press(state, name).pan.matchAll(/<(\w+)\b[^>]*class="(?:[^"]*\s)?src(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => words(m[2]));
      assert.ok(lines.some((source) => line.test(source)), `${name}: ${line} is in the panel's sources: ${lines}`);
      assert.ok(figures(state, name).length <= 65, `${name}: the answer says too much: "${figures(state, name)}"`);
    }
  };
  check(sample("kreuzberg"), [
    ["Night noise", "moon", /noise map 2022.*2022/],
    ["Sun", "sun", /calculation.*2026-12-22/i],
    ["To Alex", "train", /timetable.*2026-12-22/i],
    ["Groceries", "cart", /OpenStreetMap.*2026-12-22/],
    ["Kitas", "child", /Kita register.*2026-12-22/],
    ["Safety", "shield", /Police Berlin.*2025/],
  ]);
  check(added(), [
    ["Night noise", "moon", /noise map of the city, 2022/],
    ["To Alex", "train", /timetable, 2027-01-12/i],
    ["Groceries", "cart", /OpenStreetMap extract, 2026-11-30/],
    ["Kitas", "child", /Kita register, 2026-12-01/],
    ["Safety", "shield", /Police Berlin.*2025/],
  ]);
  assert.match(press(sample("kreuzberg"), "Night noise").text, /Berlin noise map 2022, calculated for each wall, night/, "the panel keeps the full source");

  // At least 14 px, wherever the stylesheet speaks about a tile or a source line.
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const sizes = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /\.(tile|src)\b/.test(selector))
    .flatMap(([, , body]) => [...body.matchAll(/font(?:-size)?:[^;]*?([\d.]+)px/g)].map((m) => Number(m[1])));
  assert.ok(sizes.length && sizes.every((size) => size >= 14), `sizes: ${sizes}`);
});

const OWNER = ["Really on offer?", "Bedroom side", "Pets allowed?", "See it", "Heating works?"];

test("under What only the owner knows stand the open questions of this flat, dashed, each with an icon", () => {
  for (const state of [sample("kreuzberg"), added()]) {
    const [city, owner, ...more] = flatView(state).split("What only the owner knows");
    assert.ok(owner !== undefined && !more.length, "the section is there, once");
    assert.ok(tiles(city).length && tiles(city).every((b) => !classes(b).includes("q")), "what the city knows comes first, solid");
    for (const name of OWNER) assert.ok(classes(tile(owner, name)).includes("q"), `${name} is dashed, below the heading`);
    for (const [, attrs, inside] of owner.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) if (/class="tile\b/.test(attrs)) assert.match(inside, /<svg\b/);
  }
});

// BH-030
test("an answered question is solid and says who answered and when; a claim stays dashed", () => {
  const id = (name) => attr(tile(flatView(sample("marzahn")), name), "data-id");
  const after = (state, name) => tiles(flatView(state)).find((b) => attr(b, "data-id") === id(name));
  for (const [name, fact, value, source, by] of [
    ["Bedroom side", "side", "yard", "message", "Ms Weber"],
    ["Pets allowed?", "pets", "yes", "message", "Ms Weber"],
    ["Heating works?", "heating", "yes", "site", "Sample Heat Company"],
    ["Really on offer?", "genuine", "yes", "site", "Sample Property Manager"],
  ]) {
    const b = after(settled(sample("marzahn"), "marzahn", fact, value, source, by), name);
    assert.ok(b && !classes(b).includes("q"), `${name} is solid`);
    assert.match(b.text, new RegExp(by), `${name}: who`);
    assert.match(b.text, /23 Dec|2026-12-23/, `${name}: when`);
    if (fact === "pets") assert.match(b.text, /\byes\b/i, "and what the answer was");
  }
  const claim = after(settled(sample("marzahn"), "marzahn", "genuine", "yes", "message", "Ms Weber"), "Really on offer?");
  assert.ok(classes(claim).includes("q"), "that is a claim, not proof");
});
