// Slice PG-19: the flat screen as in the reference (.product-studio/reference/02_flat-phone.jpg and
// 02_flat-desktop.jpg): the top bar, the name over the house, the nine tiles and the question box.
//
// The figures of the sample are the page's own (js/flats.js, js/ui/sample_places.js). Where the reference
// picture shows another figure, the page's figure is kept: no figure is taken from a picture.
//
// What only a browser shows (nothing overlaps, the tiles look equal, the box stays put) a person judges.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { addText, answer, createState, open, openPanel } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { takePlan, withPlan } from "../js/ui/plan.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { icon } from "../../../prototype/icons.js"; // only the test reads the prototype
import { takeAllPlans } from "./plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const INDEX = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
const CSS = [read("styles/page.css"), ...[...INDEX.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1])].join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({ selectors: selectors.split(",").map((s) => s.trim()), body }));
/** Everything the stylesheet declares in rules with a selector that matches. */
const declared = (matches) => RULES.filter((r) => r.selectors.some(matches)).map((r) => r.body).join(";").replace(/\s+/g, "");

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&amp;|&#0*38;/g, "&").replace(/&#0*39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
const attribute = (attrs, name) => attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([whole, attrs, inside]) => ({ whole, attrs, inside, text: words(inside) }));

// ---------- the tiles ----------

/** The flat page as the running page builds it. */
const page = (state) => withPlan(flatView(state), state);
const citySection = (state) => page(state).split("What the city knows")[1].split("What only the owner knows")[0];
const tilesOf = (state) => buttons(citySection(state)).filter((b) => (attribute(b.attrs, "class") ?? "").split(/\s+/).includes("tile"));
const part = (tile, tag) => [...tile.inside.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => words(m[1]));
function tile(state, id) {
  const hit = tilesOf(state).find((b) => attribute(b.attrs, "data-id") === id);
  assert.ok(hit, `a tile "${id}" under What the city knows`);
  return hit;
}
/** [the figure, the one label under it] */
function says(state, id) {
  const b = tile(state, id);
  const figure = part(b, "b"), label = part(b, "em");
  assert.equal(figure.length, 1, `${id}: one figure, in "${b.text}"`);
  assert.equal(label.length, 1, `${id}: one label, in "${b.text}"`);
  return [figure[0], label[0]];
}

const kreuzberg = () => open(createState(), "kreuzberg");
const HOUSE = { id: "a1", label: "Turmstraße 21, 10559 Mitte", district: "Mitte", area: "023003", at: [389000, 5820000], lonLat: [13.34, 52.52] };
/** An added flat of which the city has said nothing. */
function bare() {
  const state = addText(createState(), "Turmstr. 21, 10559 Berlin");
  const flats = state.flats.map((f) => (f.id === "added-1" ? { ...f, looking: false, address: HOUSE, city: {} } : f));
  return open({ ...state, flats }, "added-1");
}
const ORDER = ["night", "sun", "rooms", "work", "food", "kids", "safety", "green", "money"];

// BH-005
test("what the city knows is nine buttons in one grid, in the order of the reference", () => {
  for (const state of [kreuzberg(), bare()]) {
    assert.deepEqual(tilesOf(state).map((b) => attribute(b.attrs, "data-id")), ORDER);
    assert.equal(citySection(state).match(/class="tiles"/g)?.length, 1, "one grid, so they stand three in a row");
    for (const b of tilesOf(state)) assert.equal(attribute(b.attrs, "data-action"), "panel", b.text);
  }
});

test("each tile is its icon, one figure and one short label", () => {
  const rows = [
    ["night", "moon", "39 or 60 dB", "at night"], // nobody has said which side the bedroom is on
    ["sun", "sun", "6.8 h", "street side"],
    ["work", "train", "13 min", "U8 to Alex"],
    ["food", "cart", "151 m", "Kraut & Rüben, organic"],
    ["kids", "child", "19 Kitas", "within 500 m"],
    ["safety", "shield", "6.3×", "Berlin's rate"], // 464 against 74, SPEC section 6
    ["green", "tree", "233 m", "Çetin-Mert-Park"],
    ["money", "coins", "1,318 €", "a month, all in"],
  ];
  for (const [id, glyph, figure, label] of rows) {
    assert.deepEqual(says(kreuzberg(), id), [figure, label], id);
    assert.ok(tile(kreuzberg(), id).inside.includes(icon(glyph).match(/ d="([^"]+)"/)[1]), `${id}: the icon "${glyph}"`);
  }
});

test("the night tile says bedroom only when somebody has said which side it is on", () => {
  const yard = answer(kreuzberg(), "kreuzberg", { side: "yard" }, "Lindenhof Homes");
  assert.deepEqual(says(yard, "night"), ["39 dB", "bedroom"]);
});

// BH-006
test("the rooms tile is Add plan with its icon until a plan is read, then it says how many rooms", () => {
  const marzahn = () => open(createState(), "marzahn");
  const before = tile(addText(createState(), "Kaltmiete: 700 €\nWohnfläche: 50 m²"), "rooms"); // every sample comes with its rooms
  assert.deepEqual(part(before, "b"), ["Add plan"]);
  assert.ok(before.inside.includes(icon("plan").match(/ d="([^"]+)"/)[1]), "the icon of the plan");
  const planned = takePlan(openPanel(marzahn(), "rooms"), "marzahn", structuredClone(KREUZBERG_FLAT));
  assert.deepEqual(says(planned, "rooms"), ["4 rooms", "walk in"]);
});

// BH-003
test("a city figure keeps one line of source and date on its tile, and the panel keeps them in full", () => {
  const green = part(tile(kreuzberg(), "green"), "small");
  assert.equal(green.length, 1, "the park figure has its source line");
  assert.match(green[0], /^(OpenStreetMap|OSM),? (\d{1,2} )?Dec 2026$/);
  const panel = (id) => {
    const html = page(openPanel(kreuzberg(), id));
    const start = html.indexOf('class="pan"');
    assert.ok(start >= 0, `the tile "${id}" opens a panel`);
    return words(html.slice(start).split("What only the owner knows")[0]);
  };
  const parks = panel("green");
  assert.match(parks, /Çetin-Mert-Park[^.]*233 m/);
  assert.match(parks, /OpenStreetMap/);
  assert.match(parks, /2026-12-22|22 Dec(ember)? 2026/);
  const money = panel("money");
  assert.match(money, /1,318 €/);
  assert.match(money, /1,080 €/, "the rent in it");
  assert.match(money, /average/i, "what is only an average is said");
});

test("a figure nobody has is named on its tile, never guessed", () => {
  for (const id of ["green", "money"]) {
    assert.equal(says(bare(), id)[0], "no figure", id);
    assert.doesNotMatch(tile(bare(), id).text, /\d+ m\b|€ \d|\d €|undefined|NaN/, id);
  }
});

test("a label never wraps: it is cut with an ellipsis, and the tiles have one height", () => {
  // The source line is not cut any more: source and date are shown whole (fix1_look.test.mjs).
  for (const [what, matches] of [["label", (s) => /\.tile(?![.\w-])[^ ]* em$/.test(s)]]) {
    const style = declared(matches);
    for (const rule of ["white-space:nowrap", "overflow:hidden", "text-overflow:ellipsis"]) assert.ok(style.includes(rule), `the ${what} of a tile: ${rule}`);
  }
  const grid = declared((s) => s === ".tiles");
  const one = declared((s) => s === ".tile");
  assert.ok(/grid-auto-rows:/.test(grid) || /(^|;)height:/.test(one), "a height for every row of tiles, not only a least height");
});

// ---------- the running page, with a stand-in world ----------

const WORLD = `export function mountWorld(canvas, options) {
  globalThis.worldOptions = options;
  queueMicrotask(() => options.onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.worldCalls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});

const calls = (globalThis.worldCalls = []);
const soon = () => new Promise((done) => setImmediate(done));
const made = [];
function element(more = {}) {
  const attributes = {};
  const made_ = {
    innerHTML: "", textContent: "", value: "", placeholder: "", hidden: false, style: { setProperty() {} }, dataset: {},
    classList: { add() {}, remove() {}, toggle() {} }, focus() {}, append() {}, appendChild() {}, replaceChildren() {}, remove() {},
    insertAdjacentHTML(_, html) { this.innerHTML += html; }, setAttribute: (name, value) => (attributes[name] = String(value)),
    getAttribute: (name) => attributes[name] ?? null, querySelector: () => null, querySelectorAll: () => [], ...more,
  };
  made.push(made_);
  return made_;
}
const elements = {};
const byId = (id) => (elements[id] ||= element(id === "c" ? { hidden: true } : id === "sheet" ? { offsetHeight: 452 } : {}));
const listeners = {};
const meta = { content: "" };
const document = {
  body: element({ className: "night land" }), head: element(), getElementById: byId, createElement: () => element(), createElementNS: () => element(), querySelectorAll: () => [],
  querySelector: (selector) => (selector.includes("theme-color") ? meta : /^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : null),
  addEventListener: (type, listener) => (listeners[type] = listener),
};

let loaded;
async function running() {
  if (loaded) return loaded;
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  globalThis.innerWidth = 390;
  await import("../js/ui/dom.js?screen");
  for (const end = Date.now() + 5000; !globalThis.worldOptions; ) {
    assert.ok(Date.now() < end, "the world is mounted");
    await new Promise((done) => setTimeout(done, 5));
  }
  await soon();
  const press = async (dataset) => { listeners.click({ target: { closest: () => ({ dataset }) } }); await soon(); };
  return (loaded = { press });
}
const dataOf = (attrs) => Object.fromEntries([...attrs.matchAll(/data-([a-z-]+)="([^"]*)"/g)].map(([, key, value]) => [key.replace(/-(\w)/g, (_, c) => c.toUpperCase()), value]));

test("the top bar has the wings button, then Flat, House and City, then the moon, and each moves the camera", async () => {
  const { press } = await running();
  await press({ action: "open", id: "kreuzberg" });
  const top = INDEX.match(/<header id="top">([\s\S]*?)<\/header>/)?.[1] ?? "";
  const home = top.indexOf('data-action="home"'), moon = top.indexOf('data-action="sky"');
  const seg = /<(\w+)\b([^>]*\bclass="(?:[^"]*\s)?seg(?:\s[^"]*)?"[^>]*)>([\s\S]*?)<\/\1>/.exec(top);
  assert.ok(seg, 'the control (class "seg", as in the prototype) is in the top bar');
  assert.ok(home >= 0 && home < seg.index && seg.index < moon, "wings button, control, moon button");
  assert.ok(!/<button\b/.test(top.slice(top.indexOf("</button>", moon) + 9)), "the moon is the last button of the bar");
  const id = attribute(seg[2], "id");
  const views = buttons(seg[3] + (id ? byId(id).innerHTML : ""));
  assert.deepEqual(views.map((b) => b.text), ["Flat", "House", "City"]);
  assert.equal(attribute(views[1].attrs, "aria-pressed"), "true", "a flat opens at its house");
  for (const [i, name] of [[2, "city"], [0, "flat"], [1, "house"]]) {
    calls.length = 0;
    await press(dataOf(views[i].attrs));
    assert.deepEqual(calls.filter(([n]) => n === "look"), [["look", name]], `the button "${views[i].text}"`);
  }
});

/** Is #about ("Samples") taken off the screen as the page stands now? */
function samplesHidden() {
  const classes = document.body.className.split(/\s+/);
  const byCss = RULES.some((r) => /display:\s*none/.test(r.body) && r.selectors.some((s) => {
    const body = /^body((?:\.[\w-]+|:not\(\.[\w-]+\))+)(?:\s*[~>]\s*|\s+)#about$/.exec(s);
    return body && [...body[1].matchAll(/(:not\()?\.([\w-]+)/g)].every(([, not, name]) => classes.includes(name) !== Boolean(not));
  }));
  // The stylesheet gives #about a display of its own, so "hidden" needs a rule too.
  const byAttribute = byId("about").hidden && declared((s) => s === "#about[hidden]").includes("display:none");
  return byCss || byAttribute;
}

test("on a flat screen Samples does not cover the moon button, and it stays reachable from the list", async () => {
  const { press } = await running();
  await press({ action: "open", id: "kreuzberg" });
  if (/<details id="about"/.test(INDEX)) assert.ok(samplesHidden(), '"Samples" is not on the flat screen');
  await press({ action: "list" });
  const note = /sample[^.]*\binvented\b/i;
  const onList = (/<details id="about"/.test(INDEX) && !samplesHidden()) || note.test(words(byId("pages").innerHTML));
  assert.ok(onList, "the list still leads to the note about the samples");
});

// BH-005
test("the name the world gives for the house is drawn over it", async () => {
  const { press } = await running();
  await press({ action: "open", id: "kreuzberg" });
  const { onLabels } = globalThis.worldOptions;
  assert.equal(typeof onLabels, "function", "the page asks the world for its names (onLabels)");
  onLabels([{ id: "house", title: "Name-over-the-house", small: "", kind: "house", left: 195, top: 110, front: true, first: true }]);
  await soon();
  const drawn = made.map((e) => `${e.innerHTML} ${e.textContent}`).join(" ");
  assert.match(drawn, /Name-over-the-house/);
});

test("the flat screen and the list have the one question box, with a button on each side, and it stays in reach", async () => {
  const { press } = await running();
  for (const [screen, dataset] of [["flat", { action: "open", id: "kreuzberg" }], ["list", { action: "list" }]]) {
    await press(dataset);
    const markup = [INDEX, ...made.map((e) => e.innerHTML)].join("\n");
    assert.equal(markup.match(/\sid="q"/g)?.length, 1, `${screen}: one place to type`);
    const form = [...markup.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].find(([, , inside]) => /\sid="q"/.test(inside));
    assert.ok(form, `${screen}: the box is a form`);
    const [, formAttrs, inside] = form;
    const input = /<input\b[^>]*\sid="q"[^>]*>/.exec(inside);
    assert.match(input[0], /data-agent-check="input"/);
    if (screen === "flat") assert.equal(byId("q").placeholder || attribute(input[0], "placeholder"), "Can I bring my cat?");
    const left = buttons(inside.slice(0, input.index)), right = buttons(inside.slice(input.index));
    assert.equal(left.length, 1, `${screen}: the sliders button on the left`);
    assert.equal(attribute(left[0].attrs, "type"), "button", "it does not send the box");
    assert.match(left[0].inside, /<svg\b/);
    assert.ok(attribute(left[0].attrs, "aria-label"), "it has a name");
    assert.equal(right.length, 1, `${screen}: the send button on the right`);
    assert.equal(attribute(right[0].attrs, "id"), "go");
    assert.ok(attribute(right[0].attrs, "aria-label") || right[0].text, "it has a name");
    // It stays above the content: its own rule holds it, or it stands in index.html outside what scrolls.
    const names = [...(attribute(formAttrs, "class") ?? "").split(/\s+/).filter(Boolean).map((c) => `.${c}`), `#${attribute(formAttrs, "id")}`];
    const own = declared((s) => names.some((n) => s.endsWith(n)) && !/#land/.test(s));
    assert.ok(/position:(fixed|sticky)/.test(own) || /\sid="q"/.test(INDEX), `${screen}: the box stays where it is when the sheet scrolls`);
  }
});
