// Follow-up after the last review round of pull request 12: the strip of flat tabs, the top edge of the notice above
// the bottom box, and the moment the start screen gives way to the sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { tabs } from "../js/ui/views/flat.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim() === selector).map(([, , body]) => body).join(";");
const LIMIT = { timeout: 5000 };

// ---- a stand-in page, enough for js/ui/dom.js ----
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });
let visits = 0;
async function visit(t) {
  const made = {}, listeners = {}, windowListeners = {};
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }), addEventListener: (type, listener) => (windowListeners[type] ??= []).push(listener) };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?followups12b=${++visits}`);
  await soon();
  const press = async (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    for (const listener of listeners.click) listener({ target: button });
    await soon();
  };
  return { byId, body, press, listeners, windowListeners };
}

/** A strip as the browser measures it. All ends at 90, the arrow beside it at 114. lefts: where each tab begins. */
function strip(...lefts) {
  const rect = (left, width) => () => ({ left, right: left + width });
  const flats = lefts.map((left) => {
    const tab = { left, style: {}, seen: [], focused: 0, getBoundingClientRect: () => ({ left: tab.left, right: tab.left + 120 }), scrollIntoView: (options) => tab.seen.push(options), focus: () => tab.focused++ };
    return tab;
  });
  const classes = new Set(["tabs"]);
  const nav = {
    classList: { contains: (name) => classes.has(name), toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
    querySelector: (selector) => (selector === ".prev" ? { getBoundingClientRect: rect(90, 24) } : null),
    querySelectorAll: (selector) => (selector === '[data-action="open"]' ? flats : []),
  };
  return { nav, flats, more: () => classes.has("more"), hidden: () => flats.map((tab) => tab.style.visibility === "hidden") };
}
const show = (page, shown) => (page.byId("pages").querySelector = (selector) => (selector === ".tabs" ? shown.nav : null));

// No behavior in BEHAVIORS.md fits the tests of the strip: it is a look ("nothing overlaps or cuts off").
test("after a redraw, a tab that is not clear of All is hidden and the arrow says there is more", LIMIT, async (t) => {
  const page = await visit(t);
  const shown = strip(-150, 70, 114, 260);
  show(page, shown);
  await page.press("open", "marzahn");
  assert.deepEqual(shown.hidden(), [true, true, false, false]);
  assert.equal(shown.more(), true);
});

test("a scroll of the strip and a resize check the tabs again, and the arrow goes when all are clear", LIMIT, async (t) => {
  const page = await visit(t);
  const shown = strip(-150, 0, 150);
  show(page, shown);
  const scroll = () => { for (const listener of page.listeners.scroll) listener({ target: shown.nav }); };
  scroll();
  assert.deepEqual(shown.hidden(), [true, true, false]);
  for (const [i, tab] of shown.flats.entries()) tab.left = 114 + 130 * i;
  scroll();
  assert.deepEqual(shown.hidden(), [false, false, false]);
  assert.equal(shown.more(), false);
  shown.flats[0].left = 20;
  for (const listener of page.windowListeners.resize) listener();
  assert.deepEqual(shown.hidden(), [true, false, false]);
  assert.equal(shown.more(), true);
  // A scroll of anything else is left alone.
  for (const listener of page.listeners.scroll) listener({ target: element("page") });
});

test("the arrow scrolls the strip back by one tab, and hands the keyboard to it when the arrow goes", LIMIT, async (t) => {
  const page = await visit(t);
  const shown = strip(-150, 20, 150);
  show(page, shown);
  const [first, second] = shown.flats;
  second.scrollIntoView = (options) => { second.seen.push(options); first.left += 94; second.left += 94; };
  await page.press("tabs-back");
  assert.deepEqual(second.seen, [{ inline: "nearest", block: "nearest" }]);
  assert.deepEqual(shown.hidden(), [true, false, false]);
  assert.equal(second.focused, 0, "the arrow is still there");
  first.scrollIntoView = () => { first.left = 114; second.left = 240; };
  await page.press("tabs-back");
  assert.deepEqual(shown.hidden(), [false, false, false]);
  assert.equal(first.focused, 1);
});

test("the strip holds no room behind its last tab, and no snap that would move an opened tab", () => {
  assert.doesNotMatch(css, /\.tabs::after/);
  assert.doesNotMatch(css, /\.tabs[^{]*\{[^}]*scroll-snap/);
  // An opened tab rests right after All (76 px wide) and the arrow (24 px), both measured from the 16 px padding.
  assert.match(declared(".tabs .all"), /width:76px/);
  assert.match(declared(".tabs .prev"), /position:sticky;left:76px;[^}]*width:24px/);
  assert.match(css, /\.tabs button\{scroll-margin-left:116px;scroll-margin-right:16px\}/);
});

test("the arrow beside All has a name, shows only while a tab is hidden, and is drawn in the readable grey", () => {
  const html = tabs(open(createState(), "marzahn"));
  assert.match(html, /aria-label="All flats"[^>]*>.*?<\/button><button class="prev" data-action="tabs-back" aria-label="Show the flat before"><\/button><button data-action="open"/);
  assert.match(declared(".tabs .prev"), /visibility:hidden/);
  assert.match(declared(".tabs.more .prev"), /visibility:visible/);
  // --ink2 on the strip's colour is above 6 to 1.
  assert.match(declared(".tabs .prev::before"), /border:solid var\(--ink2\)/);
});

test("the notice above the bottom box has a top edge, and what scrolls under it fades out before the edge", () => {
  const WITH = "#dock:has(>:is(.free,.asked):not(:empty))";
  assert.match(declared(WITH), /padding-top:12px/);
  assert.match(declared(WITH), /border-top:1px solid var\(--line\)/);
  const fade = declared(`${WITH}::before`);
  assert.match(fade, /bottom:100%;height:(\d+)px/);
  assert.match(fade, /height:12px/, "short, so that the line of size and rent above it stays readable at rest (BH-022)");
  assert.match(fade, /linear-gradient\(transparent,#f3f5f8\)/);
  assert.match(fade, /pointer-events:none/, "a tap goes to what is under the fade");
  assert.match(declared("#dock"), /position:relative/);
});

// BH-022
test("leaving the start screen: it keeps its question box while it fades, and the ids go to the box at the bottom", LIMIT, async (t) => {
  const page = await visit(t);
  assert.match(page.byId("land").innerHTML, /id="q"/, "premise: the box of the start screen");
  await page.press("open", "marzahn");
  assert.equal(page.body.className, "work");
  const land = page.byId("land").innerHTML;
  assert.match(land, /<label class="ask">Berlin street and house number<\/label><div inert class="bar glass"[^>]*><textarea [^>]*placeholder="e\.g\. Karl-Marx-Allee 90"[^>]*><\/textarea><button class="go">Paste<\/button><\/div>/);
  // A second #q would take what is typed: the first of a name in the page is the one that is found.
  assert.doesNotMatch(land, / id="(q|go|ask-bar|free-ask|free-words)"/);
  assert.match(page.byId("dock").innerHTML, /id="q"/);
});

// BH-022
test("leaving the start screen: the sheet's colour changes with its text, and the fading start keeps its night colours", () => {
  assert.doesNotMatch(/#sheet\{[^}]*transition:([^;}]*)/.exec(css)[1], /background/);
  const night = /body\.night\{([^}]*)\}/.exec(css)[1];
  for (const token of ["--ink", "--glass", "--rim", "--fill", "--link"]) {
    const value = new RegExp(`${token}:([^;]*)`).exec(night)[1];
    assert.ok(declared("#land").includes(`${token}:${value}`), token);
  }
});

// BH-022
test("the strip of tabs has no background of its own, and is no layer in the scrolling page", () => {
  // The builder's screenshot: an opaque strip stood white over the grey-blue glass. It now stands outside the page.
  assert.doesNotMatch(declared(".tabs"), /background|backdrop-filter/);
  assert.equal(declared(".page>.tabs"), "", "the tabs stand outside the scrolling page");
});
