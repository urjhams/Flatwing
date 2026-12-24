// The builder's screenshots of 24 December 2026: the white band behind the flat tabs, the opened tab at the panel's edge,
// a house's name under the House/City switch, and the three flats of the start screen that did not say they are samples.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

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
  const nav = { querySelector: () => null };
  const strip = page.byId("strip");
  let held = [];
  strip.replaceChildren = (...nodes) => (held = nodes);
  strip.querySelector = (selector) => {
    if (!held.length) return null;
    if (selector === ".tabs") return (seen.measured++, nav);
    return inRow(selector);
  };
  const pages = page.byId("pages");
  pages.querySelector = (selector) => (selector === ".tabs" && pages.innerHTML.includes('class="tabs"') ? nav : null);
  return { seen, nav, held: () => held };
}

// No behavior in BEHAVIORS.md fits the strip: it is a look ("nothing overlaps or cuts off").
test("the tabs stand outside the scrolling page, in a row of the sheet's own, and leave it with the start screen", LIMIT, async (t) => {
  assert.match(read("index.html"), /<div id="grab"[^>]*><i><\/i><\/div><div id="strip"><\/div><div id="pages"><\/div><div id="dock"><\/div>/);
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

test("in their row the opened tab is brought into view, the tabs are measured and a pressed tab keeps the keyboard", LIMIT, async (t) => {
  const page = await visit(t);
  const strip = row(page);
  page.document.activeElement = { dataset: { action: "open", id: "marzahn" } };
  await page.press("open", "marzahn");
  assert.deepEqual(strip.seen.scrolled, ['.tabs [aria-current="true"]']);
  assert.ok(strip.seen.measured > 0, "no half tab beside All");
  assert.deepEqual(strip.seen.focused, ['[data-action="open"][data-id="marzahn"]']);
});

test("the strip has no background of its own, and nothing in it paints a cover", () => {
  for (const selector of ["#strip", ".tabs", ".tabs .prev"]) assert.doesNotMatch(declared(selector), /background|box-shadow|backdrop-filter/, selector);
  assert.doesNotMatch(declared(".tabs .all"), /background|box-shadow/);
  assert.equal(declared(".tabs .all::before"), "");
  assert.doesNotMatch(css, /\.page>\.tabs/);
});

test("an opened tab ends 16 px from the panel's edge, as the tiles do", () => {
  assert.match(declared(".tabs button"), /scroll-margin-right:16px/);
  assert.match(declared(".page"), /padding:0 16px/, "the tiles' edge");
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
