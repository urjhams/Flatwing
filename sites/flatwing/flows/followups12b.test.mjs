// Follow-up after the last review round of pull request 12: the strip of flat tabs (since D-031 a scroll view), the top edge of the notice above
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

// No behavior in BEHAVIORS.md fits the tests of the strip: it is a look ("nothing overlaps or cuts off").
// D-031: the flats scroll between All and the plus. What a visitor sees of that is measured in switcher_cases_test.mjs.
test("no rule hides a flat's tab, and the row of flats snaps softly as it scrolls", () => {
  assert.doesNotMatch(css, /\.tabs[^{}]*\{[^}]*visibility:hidden/);
  assert.match(css, /scroll-snap-type:(x|inline) (proximity|mandatory)/);
});

test("All is followed by the flats themselves: there is no arrow, and no room is kept for one", () => {
  const html = tabs(open(createState(), "marzahn"));
  assert.doesNotMatch(html, /tabs-back|tabs-next|class="(prev|next)"/);
  assert.match(html, /aria-label="All flats"/);
  assert.doesNotMatch(css, /\.tabs[^{}]*\.(prev|next|more|after)\b/);
  assert.doesNotMatch(css, /scroll-margin-left:116px/);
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
