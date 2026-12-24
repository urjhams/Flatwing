// Fix round 2 of the follow-ups to the page review. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere, lookupAddress } from "../js/berlin.js";
import { addText, createState, dropWaiting, open } from "../js/ui/store.js";
import { readFileSync } from "node:fs";
import * as kept from "../js/world/kept.js";
import { startView } from "../js/ui/views/start.js";

const LIMIT = { timeout: 5000 };
const NOWHERE = async () => ({ features: [] });
const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");
const refused = (text) => {
  const state = addText(createState(), text);
  assert.match(state.notice ?? "", /Berlin only/, text);
  assert.equal(state.flats.length, 3, text);
};
const taken = (text) => {
  const state = addText(createState(), text);
  assert.equal(state.flats.length, 4, text);
  assert.doesNotMatch(state.notice ?? "", /Berlin only/, text);
  return state.flats[3];
};

// BH-017 (D-009)
test("a district's name that belongs to another city's name does not make an address Berlin's", LIMIT, async () => {
  for (const address of [["Jungfernstieg 1", "20095 Hamburg-Mitte"], ["Jungfernstieg 1 / 20095 Hamburg-Mitte"], ["Zeil 5, 60313 Frankfurt-Westend"], ["Jungfernstieg 1, Hamburg-Mitte"], ["Zeil 5, 60313 Frankfurt am Main-Westend"]]) {
    refused(address.join("\n"));
    refused(listing(...address));
    assert.match((await lookupAddress(address.join(", "), NOWHERE)).reason, /Berlin only/, address.join(", "));
  }
});

// BH-017 (D-009)
test("a district never overrides a postcode outside Berlin's range", LIMIT, () => {
  refused("Hauptstr. 3, 80331 Westend");
  refused(listing("Hauptstr. 3, 80331 München, Nähe Mitte"));
});

// BH-017 (D-009)
test("a Berlin district beside a Berlin address is read as Berlin", LIMIT, () => {
  for (const text of ["Turmstr. 21, Berlin-Mitte", "Turmstr. 21, 10559 Mitte"]) assert.equal(taken(text).query.startsWith("Turmstraße 21"), true, text);
});

// BH-017 (D-009)
test("a listing with no address that says Mitte Januar refuses nothing and adds a flat", LIMIT, () => {
  taken(listing("Mitte Januar frei"));
});

// BH-017 (D-009)
test("a postcode that Berlin follows is not refused, also with a mistyped number", LIMIT, async () => {
  for (const address of ["Hauptstr. 3, 80331 Berlin", "Hauptstr. 3, 80331 Berlin-Mitte", "Hauptstr. 3, 80331, Berlin"]) {
    assert.equal(elsewhere(address), null, address);
    for (const text of [address, listing(address)]) assert.doesNotMatch(addText(createState(), text).notice ?? "", /Berlin only/, text);
    assert.doesNotMatch((await lookupAddress(address, NOWHERE)).reason ?? "", /Berlin only/, address);
  }
});

// BH-017 (D-009)
test("a text that names Berlin and holds the flat's own address elsewhere is still refused", LIMIT, async () => {
  for (const address of ["Hauptstraße 5, 14467 Potsdam bei Berlin", "Nahe Berlin: Hauptstraße 5, 14467 Potsdam"]) {
    refused(address);
    assert.match((await lookupAddress(address, NOWHERE)).reason, /Berlin only/, address);
  }
});

// BH-017 (D-009)
test("a typed office address elsewhere refuses nothing in a short text that names Berlin", LIMIT, () => {
  const state = addText(createState(), "Wohnen in Berlin\nBüro: Hauptstr. 3, 80331 München");
  assert.doesNotMatch(state.notice ?? "", /Berlin only/);
});

// BH-017 (D-009)
test("a company's address elsewhere is not used, and refuses nothing, where only a district says Berlin", LIMIT, () => {
  const flat = taken(listing("Wohnen in Neukölln", "Musterbau GmbH", "Hauptstr. 3", "80331 München"));
  assert.equal(flat.query, undefined);
});

// BH-004 (D-012)
test("Go again with a floor for an address that is still looked up gives that flat the floor", LIMIT, () => {
  const first = addText(createState(), "Karl-Marx-Allee 90");
  const again = addText(dropWaiting(open(open(first, "marzahn"), null)), "Karl-Marx-Allee 90, 3. OG");
  const added = again.flats.filter((f) => !f.sample);
  assert.equal(added.length, 1);
  assert.equal(added[0].fix?.floor, 3);
});

const words = (html) => html.replace(/<[^>]*>/g, " ");

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("one sentence at Start over says it forgets the houses, and when they go without it", LIMIT, () => {
  const note = /Start over forgets the houses looked up in this browser; without it they are deleted on your first visit after 30 days\./;
  const kept = startView({ ...createState(), kept: true });
  assert.match(words(kept), note);
  assert.ok(kept.indexOf('data-action="restart"') < kept.search(note), "at the button");
  assert.doesNotMatch(words(startView(createState())), /30 days/, "nothing kept, nothing said");
});

// BH-022
test("on a phone, a status at the box brings a shade of the night behind the start's text", LIMIT, () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
  const rule = /@media\(max-width:859px\)\{#land:has\(\[role=status\]\) h1\{border-image:linear-gradient\(#050a1f00,#050a1f([0-9a-f]{2}) (\d+)px\) fill 0\/\/(\d+)px 100vw 100vh\}\}/.exec(css);
  assert.ok(rule, "the shade");
  const [, alpha, fade, above] = rule;
  assert.ok(parseInt(alpha, 16) / 255 >= 0.75, "dark enough for a lit window behind the text");
  assert.ok(+fade <= +above, "solid before the heading begins");
});

// BH-017 (D-009)
test("a district in brackets after the house number leaves a town outside Berlin refused", LIMIT, async () => {
  for (const address of ["Hauptstraße 5 (Altona), Hamburg", "Hauptstraße 5 (Altona), 22765 Hamburg", "Hauptstraße 5 (Altona, Nord), Hamburg"]) {
    refused(address);
    assert.match((await lookupAddress(address, NOWHERE)).reason, /Berlin only/, address);
  }
});

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("a slow walk over the other kept houses does not lose the house that is asked for", LIMIT, async () => {
  const entries = new Map();
  const cache = { match: async (key) => entries.get(key)?.clone(), put: async (key, reply) => void entries.set(key, reply), delete: async (key) => entries.delete(key), keys: async () => [...entries.keys()] };
  const store = { open: async () => cache };
  await kept.write("near", "1-2", { date: "2026-12-24" }, { store });
  cache.keys = () => new Promise(() => {}); // a device too slow to list what it holds
  assert.deepEqual(await kept.read("near", "1-2", { store }), { date: "2026-12-24" });
});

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
  await import(`../js/ui/dom.js?followups12d=${++visits}`);
  await soon();
  return { byId, listeners, windowListeners };
}

// No behavior in BEHAVIORS.md fits: it is a look ("nothing overlaps or cuts off").
test("while a notice stands above the bottom box, nothing rests half under it", LIMIT, async (t) => {
  const page = await visit(t);
  const block = (top, bottom) => ({ style: {}, top, bottom, getBoundingClientRect() { return { top: this.top, bottom: this.bottom }; } });
  const whole = block(100, 160), cut = block(380, 410), below = block(420, 460);
  const sheet = { getBoundingClientRect: () => ({ top: 0, bottom: 400 }), querySelectorAll: () => [whole, cut, below] };
  page.byId("pages").querySelector = (selector) => (selector === ".page" ? sheet : null);
  const click = async (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    for (const listener of page.listeners.click) listener({ target: button });
    await soon();
  };
  const type = async (value) => {
    page.byId("q").value = value;
    for (const listener of page.listeners.input) listener({ target: page.byId("q") });
    await soon();
  };
  const unseen = () => [whole, cut, below].map((b) => b.style.opacity === "0");
  await click("open", "marzahn");
  assert.deepEqual(unseen(), [false, false, false], "no notice, so the page is as it was");
  await type("Is it fine to keep bees on the roof?");
  assert.deepEqual(unseen(), [false, true, false]);
  // Scrolled: what was cut is whole, what was below is cut.
  Object.assign(cut, { top: 340, bottom: 370 });
  Object.assign(below, { top: 380, bottom: 420 });
  for (const listener of page.listeners.scroll) listener({ target: { classList: { contains: (name) => name === "page" } } });
  assert.deepEqual(unseen(), [false, false, true]);
  Object.assign(below, { top: 300, bottom: 320 });
  for (const listener of page.windowListeners.resize) listener();
  assert.deepEqual(unseen(), [false, false, false], "a resize");
  Object.assign(below, { top: 380, bottom: 420 });
  for (const listener of page.listeners.toggle) listener({ target: element("free-key-line") });
  assert.deepEqual(unseen(), [false, false, true], "the notice grew");
  await type("Turmstr. 21");
  assert.deepEqual(unseen(), [false, false, false], "the notice is gone");
});
