// Fix round 3 of the follow-ups to the page review. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addText, createState } from "../js/ui/store.js";
import { namesBerlin } from "../js/berlin.js";

const LIMIT = { timeout: 5000 };
const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => {
  const at = css.indexOf(`${selector}{`);
  assert.ok(at >= 0, selector);
  return css.slice(at + selector.length + 1, css.indexOf("}", at));
};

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
  await import(`../js/ui/dom.js?followups12e=${++visits}`);
  await soon();
  return { byId, listeners, windowListeners };
}

// BH-022
test("a notice above the bottom box makes no block of the page invisible", LIMIT, async (t) => {
  const page = await visit(t);
  const block = (top, bottom) => ({ style: {}, getBoundingClientRect: () => ({ top, bottom }) });
  const blocks = [block(100, 160), block(380, 410), block(420, 460)]; // the second crosses the edge of the sheet's page
  const sheet = { getBoundingClientRect: () => ({ top: 0, bottom: 400 }), querySelectorAll: () => blocks };
  page.byId("pages").querySelector = (selector) => (selector === ".page" ? sheet : null);
  const open = { dataset: { action: "open", id: "marzahn" }, closest: (selector) => (selector === "[data-action]" ? open : null) };
  for (const listener of page.listeners.click) listener({ target: open });
  await soon();
  page.byId("q").value = "Is it fine to keep bees on the roof?";
  for (const listener of page.listeners.input) listener({ target: page.byId("q") });
  await soon();
  assert.match(page.byId("free-words").textContent, /bees/, "the notice stands");
  for (const listener of page.listeners.scroll) listener({ target: { classList: { contains: (name) => name === "page" } } });
  for (const listener of page.windowListeners.resize) listener();
  for (const listener of page.listeners.toggle) listener({ target: element("free-key-line") });
  await soon();
  assert.deepEqual(blocks.map((b) => b.style), [{}, {}, {}]);
});

// BH-022
test("the notice above the bottom box keeps its padding and fade, and takes no more height than without them", () => {
  const WITH = "#dock:has(>:is(.free,.asked):not(:empty))";
  const top = +/padding-top:(\d+)px/.exec(declared(WITH))[1];
  const line = +/border-top:(\d+)px/.exec(declared(WITH))[1];
  const under = +/margin:0 4px (\d+)px/.exec(declared("#dock .free"))[1];
  const words = +/margin-top:(\d+)px/.exec(declared("#dock .asked"))[1]; // its margin and the one under the notice are one
  assert.equal(top, 12);
  assert.match(declared(`${WITH}::before`), /height:12px;background:linear-gradient\(transparent,#f3f5f8\)/);
  // Before the hairline and the padding, the block held 6 px above the notice and 8 px under it.
  assert.ok(line + top + Math.max(under, words) <= 6 + 8, `${line} + ${top} + ${Math.max(under, words)} px`);
});

const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");
const OFFICE_BLOCK = ["Büro: Marienplatz 1", "80331 München"];

// BH-017, BH-040 (D-009)
test("an office's address on two lines is not taken for the flat's beside an address in Berlin", LIMIT, () => {
  for (const flat of [["Turmstr. 21, Berlin"], ["Turmstr. 21", "10559 Berlin"], ["Turmstr. 21, 10559 Berlin"]]) {
    for (const label of ["Büro", "Office", "Hausverwaltung", "Kontakt"]) {
      const office = [`${label}: Marienplatz 1`, "80331 München"];
      for (const lines of [[...office, ...flat], [...flat, ...office]]) {
        for (const text of [lines.join("\n"), listing(...lines)]) {
          const state = addText(createState(), text);
          assert.doesNotMatch(state.notice ?? "", /only know Berlin|Berlin only/, text);
          assert.equal(state.flats.length, 4, text);
          assert.match(state.flats[3].query ?? "", /^Turmstraße 21\b/, text);
          assert.doesNotMatch(state.flats[3].query, /80331/, text);
        }
      }
    }
  }
});

// BH-017 (D-009)
test("an office's address elsewhere is still refused where no address is in Berlin", LIMIT, () => {
  for (const text of [OFFICE_BLOCK.join("\n"), listing(...OFFICE_BLOCK)]) {
    const state = addText(createState(), text);
    assert.match(state.notice ?? "", /only know Berlin|Berlin only/, text);
    assert.equal(state.flats.length, 3, text);
  }
});

// BH-017 (D-009)
test("Hamburg-Mitte and Frankfurt-Westend do not name Berlin, so an office elsewhere beside them is refused", LIMIT, () => {
  for (const name of ["Hamburg-Mitte", "Frankfurt-Westend"]) {
    assert.equal(namesBerlin(name), false, name);
    const text = listing(`Ruhige Lage in ${name}`, "Büro: Hauptstr. 3, 80331 München");
    const state = addText(createState(), text);
    assert.match(state.notice ?? "", /only know Berlin|Berlin only/, name);
    assert.equal(state.flats.length, 3, name);
  }
});

// BH-017 (D-009)
test("a town outside Berlin with any district behind a hyphen is refused", LIMIT, async () => {
  for (const address of ["Zeil 5, 60313 Frankfurt-Innenstadt", "Jungfernstieg 1, 20095 Hamburg-Neustadt", "Zeil 5, 60313 Frankfurt am Main-Innenstadt", "Hauptstraße 3, 80331 München-Altstadt-Lehel"]) {
    for (const text of [address, listing(address)]) {
      const state = addText(createState(), text);
      assert.match(state.notice ?? "", /only know Berlin|Berlin only/, text);
      assert.equal(state.flats.length, 3, text);
    }
  }
});

// No behavior in BEHAVIORS.md fits: it is a look ("nothing overlaps or cuts off").
test("a name too long for the room beside All is cut at its own end, and its number keeps its size", () => {
  // D-031: the arrows are gone, so no room is kept for them: the name takes it.
  assert.doesNotMatch(css, /\.tabs button\[data-action=open\]\{[^}]*(calc\(100% - 176px\)|scroll-margin-right:84px)/);
  assert.match(css, /\.tabs button span\{[^}]*text-overflow:ellipsis/);
  assert.match(css, /\.tabs button i\{flex:none\}/); // a later rule than the one that draws the number's circle
});
