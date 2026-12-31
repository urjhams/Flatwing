// The builder's screenshots of 24 December 2026: the white band behind the flat tabs, the opened tab at the panel's edge,
// a house's name under the House/City switch, and the three flats of the start screen that did not say they are samples.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { addText, createState } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");
const LIMIT = { timeout: 5000 };

// The 3D, stood in for: it keeps what the page gave it, so that a test can send the names.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { globalThis.worldOptions = options; queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});

// ---- a stand-in page, enough for js/ui/dom.js ----
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });
let visits = 0;
async function visit(t, { controls = [] } = {}) {
  const made = {}, listeners = {};
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: (selector) => (selector === "#views, #top .round" ? controls.map((rect) => ({ getBoundingClientRect: () => rect })) : []), createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }), addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?strip_row=${++visits}`);
  await soon();
  const press = async (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    for (const listener of listeners.click) listener({ target: button });
    await soon();
  };
  return { byId, document, press };
}

/** The page draws the strip first in its HTML, and the strip's row takes it: both as the browser would do it. */
function row(page) {
  const seen = { scrolled: [], focused: [], measured: 0 };
  const inRow = (selector) => ({ focus: () => seen.focused.push(selector), scrollIntoView: () => seen.scrolled.push(selector) });
  const nav = { querySelector: () => null, querySelectorAll: () => [] };
  const strip = page.byId("strip");
  let held = [];
  strip.replaceChildren = (...nodes) => (held = nodes);
  strip.querySelector = (selector) => {
    if (!held.length) return null;
    if (selector === ".tabs") return (seen.measured++, nav);
    // Only the tabs themselves are found in the row.
    return /^(\.tabs \[|\[data-action)/.test(selector) ? inRow(selector) : null;
  };
  // The row itself (D-031), with an open tab that stands past its end: what scrolls it is its own scrollTo.
  const tab = { dataset: { id: "marzahn" }, offsetLeft: 300, offsetWidth: 100, getAttribute: () => "true", focus() {} };
  const run = { scrollLeft: 0, scrollWidth: 600, clientWidth: 200, style: { setProperty() {} }, classList: { toggle() {} }, querySelector: () => ({ style: {} }), querySelectorAll: () => [tab], scrollTo: (to) => seen.scrolled.push(to) };
  const find = strip.querySelector;
  strip.querySelector = (selector) => (selector === ".run" ? (held.length ? run : null) : find(selector));
  const pages = page.byId("pages");
  pages.querySelector = (selector) => (selector === ".tabs" && pages.innerHTML.includes('class="tabs"') ? nav : null);
  return { seen, nav, held: () => held };
}

// No behavior in BEHAVIORS.md fits the strip: it is a look ("nothing overlaps or cuts off").
test("the tabs stand outside the scrolling page, in a row of the sheet's own, and leave it with the start screen", LIMIT, async (t) => {
  // Order of 27 December, part 1: the handle is a control now (sheet_stops_cases_test.mjs); what stands after it is as it was.
  assert.match(read("index.html"), /<(div|button)\b[^>]*\bid="grab"(?![^>]*aria-hidden)[^>]*>[\s\S]*?<\/\1><div id="strip"><\/div><div id="pages"><\/div><div id="dock"><\/div>/);
  assert.match(declared("#strip"), /flex:none/);
  const page = await visit(t);
  const strip = row(page);
  await page.press("open", "marzahn");
  assert.deepEqual(strip.held(), [strip.nav]);
  await page.press("list");
  assert.deepEqual(strip.held(), [strip.nav]);
  await page.press("home");
  assert.deepEqual(strip.held(), []);
});

// D-031: the row keeps its place over a redraw, so a redraw of the same flat does not throw the open tab into view again.
test("in their row a pressed tab keeps the keyboard, and a redraw of the same flat does not scroll to it again", LIMIT, async (t) => {
  const page = await visit(t);
  const strip = row(page);
  page.document.activeElement = { dataset: { action: "open", id: "marzahn" } };
  await page.press("open", "marzahn");
  assert.deepEqual(strip.seen.focused, ['[data-action="open"][data-id="marzahn"]']);
  const before = strip.seen.scrolled.length;
  assert.ok(before > 0, "premise: the opened flat's tab was scrolled to, so the count sees it");
  await page.press("panel", "night");
  assert.equal(strip.seen.scrolled.length, before);
});

test("the strip has no background of its own, and nothing in it paints a cover", () => {
  for (const selector of ["#strip", ".tabs"]) assert.doesNotMatch(declared(selector), /background|box-shadow|backdrop-filter/, selector);
  assert.doesNotMatch(declared(".tabs .all"), /background|box-shadow/);
  assert.equal(declared(".tabs .all::before"), "");
  assert.doesNotMatch(css, /\.page>\.tabs/);
});

// D-031: a tab that does not fit shows in part at the edge of the row, so no room is kept behind it for an arrow.
test("no tab keeps room for an arrow at its sides, and the tiles keep their edge", () => {
  assert.doesNotMatch(css, /\.tabs[^{}]*\{[^}]*scroll-margin-right:84px/);
  assert.doesNotMatch(css, /\.tabs[^{}]*\{[^}]*scroll-margin-left:116px/);
  assert.match(declared(".page"), /padding:0 16px/, "the tiles' edge");
});

// D-031: the same, for any room kept at a tab's side, not the two old figures alone.
test("no rule of the row of flats keeps a scroll margin", () => {
  assert.doesNotMatch(css, /\.tabs[^{}]*\{[^}]*scroll-margin/);
});

// ---- the name over a house, with the boxes the browser would measure ----
const PHONE = [{ left: 16, right: 62, top: 12, bottom: 58, height: 46 }, { left: 95, right: 295, top: 12, bottom: 58, height: 46 }, { left: 328, right: 374, top: 12, bottom: 58, height: 46 }];
/** Open a flat and let the world name its house at (left, top). The tag is 110 wide and 35 high, moved up by 120%. */
async function named(t, left, top, controls = PHONE) {
  const page = await visit(t, { controls });
  Object.assign(page.byId("name"), { offsetWidth: 110, offsetHeight: 35 });
  await page.press("open", "marzahn");
  assert.ok(globalThis.worldOptions, "premise: the page asked the world for its names");
  globalThis.worldOptions.onLabels([{ id: "house", title: "Marzahn", small: "", kind: "house", left, top, first: true, front: true }]);
  const { opacity, transform } = page.byId("name").style;
  return { opacity, at: /^translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(transform)?.slice(1).map(Number) };
}

test("a house's name that would lie under the House/City switch moves below it", LIMIT, async (t) => {
  // At 88 the tag reaches from 46 to 81, so the switch, which ends at 58, covered its top (the builder's screenshot).
  assert.deepEqual(await named(t, 195, 88), { opacity: "1", at: [195, 108] });
});

test("a house's name moves below a round button too, and one above the screen's top row comes down", LIMIT, async (t) => {
  assert.deepEqual(await named(t, 70, 90), { opacity: "1", at: [70, 108] });
  assert.deepEqual(await named(t, 350, 40), { opacity: "1", at: [350, 108] });
});

test("a house's name that is clear of the controls stays on its place, and a hidden switch moves nothing", LIMIT, async (t) => {
  assert.deepEqual(await named(t, 195, 300), { opacity: "1", at: [195, 300] });
  assert.deepEqual(await named(t, 195, 108), { opacity: "1", at: [195, 108] }, "8 px under the switch");
  assert.deepEqual(await named(t, 195, 104, [{ left: 0, right: 0, top: 0, bottom: 0, height: 0 }]), { opacity: "1", at: [195, 104] });
});

// ---- the start screen's three flats say that they are samples ----
const entries = (html) => [...(/<div id="tries">([^]*?)<\/div>/.exec(html)?.[1] ?? "").matchAll(/<button [^>]*>([^]*?)<\/button>/g)].map(([, inside]) => inside);
const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);

// BH-001
test("each of the three flats under Or visit one of ours carries the label Sample, after its name and rent", () => {
  const shown = entries(startView(createState()));
  assert.equal(shown.length, 3);
  for (const inside of shown) assert.match(inside, /^[^<]+<small>[^<]* cold<\/small><em>Sample<\/em>$/);
});

test("a flat the visitor added has no entry there, and nothing of theirs is called a sample", () => {
  const state = addText(createState(), "Schöne Wohnung\nOranienstraße 25\n10999 Berlin\nWarmmiete: 900 €");
  assert.equal(state.flats.length, 4, "premise: the pasted flat is added");
  const html = startView({ ...state, at: null });
  assert.equal(entries(html).length, 3);
  assert.equal(html.match(/>Sample</g).length, 3);
  assert.doesNotMatch(entries(html).join(""), /Oranienstra/);
  assert.match(html, /<button class="lnk" data-action="list">Your flats<\/button>/);
});

test("the label is easy to read on the night start and adds no line to its button", () => {
  const rule = declared("#tries em");
  assert.match(rule, /position:absolute/, "it takes no room in the button, so the button is no taller");
  assert.match(declared("#tries button"), /position:relative/);
  // A ground of its own, so the picture behind the button does not decide the contrast.
  const [light, dark] = [/(?:^|;)color:(#[0-9a-f]{6})/.exec(rule)[1], /background:(#[0-9a-f]{6})/.exec(rule)[1]].map(luminance).sort((a, b) => b - a);
  assert.ok((light + .05) / (dark + .05) >= 4.5);
});
