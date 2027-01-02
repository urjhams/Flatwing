// Fix round 2 on pull request 12, the page: what five reviews of a real Berlin flat still found. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere } from "../js/berlin.js";
import * as kept from "../js/world/kept.js";
import { buildingsAt, ringOf } from "../js/world/near.js";
import { addText, cardSaid, createState, siteSaid } from "../js/ui/store.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const LIMIT = { timeout: 5000 };
const HOUSE = { geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } };
const soon = () => new Promise((done) => setTimeout(done, 5));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const element = () => ({ innerHTML: "", value: "", textContent: "", content: "", open: false, hidden: false, scrollTop: 0, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, append() {}, querySelector: () => null, querySelectorAll: () => [] });

/** Opens the page. register.up: whether the city answers. */
let visits = 0;
async function visit(t, register = { up: true }, more = {}) {
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {}, meta = { content: "" }, asked = [];
  const document = { body: { className: "night land" }, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    asked.push(url);
    return { ok: register.up, status: register.up ? 200 : 503, json: async () => ({ features: [HOUSE] }) };
  };
  for (const [name, value] of Object.entries({ document, navigator: {}, fetch, ...more })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const settle = async () => { for (let i = 0; i < 8; i++) await soon(); };
  await import(`../js/ui/dom.js?round2a=${++visits}`);
  await settle();
  return {
    ...elements,
    asked,
    shown: () => words(elements.land.innerHTML + elements.pages.innerHTML),
    async add(text) {
      elements.q.value = text;
      await listeners.submit({ preventDefault() {} });
      await settle();
    },
    async allFlats() {
      listeners.click({ target: { closest: () => ({ dataset: { action: "list" } }) } });
      await settle();
    },
    async press(match) {
      const all = [...(elements.land.innerHTML + elements.pages.innerHTML).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      const hit = all.find(([, attrs, inside]) => match.test(`${attrs} ${words(inside)}`));
      assert.ok(hit, `a button ${match} is on the page`);
      const dataset = Object.fromEntries([...hit[1].matchAll(/data-(action|id)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
      listeners.click({ target: { closest: () => ({ dataset }) } });
      await settle();
    },
  };
}

// BH-017, BH-040
test("a count of flats or members in a listing without street and postcode does not refuse it", LIMIT, () => {
  for (const count of ["25000 Wohnungen", "50000 Mitglieder", "30000 Sozialwohnungen", "15000 zufriedene Mieter", "20000 Wohnungen in ganz Deutschland", "Seit 1924, 45000 Mitglieder", "60000 homes"]) {
    assert.equal(elsewhere(count), null, count);
    const state = addText(createState(), ["Schöne Wohnung", "Wir vermieten", count, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n"));
    assert.ok(state.flats[3], count);
    assert.doesNotMatch(state.notice ?? "", /only know Berlin|Berlin only/, count);
  }
});

// BH-017
test("a postcode with a place name after it is still refused outside Berlin", LIMIT, () => {
  for (const place of ["20095 Hamburg", "24103 Kiel", "16515 Oranienburg", "04103 Leipzig"]) assert.equal(elsewhere(place), place);
});

// BH-016
// DS-07
test("a silent register keeps the typed address, says so and offers Try again, which adds the flat", LIMIT, async (t) => {
  const register = { up: false }, page = await visit(t, register);
  await page.add("Karl-Marx-Allee 90");
  assert.equal(page.q.value, "Karl-Marx-Allee 90");
  assert.match(page.shown(), /the register does not answer right now\./);
  assert.match(page.isle.textContent, /the register does not answer right now\./);
  assert.doesNotMatch(page.shown(), /without the postcode/);
  const once = page.asked.length;
  register.up = true;
  await page.press(/data-action="retry".*Try again/);
  assert.ok(page.asked.length > once, "the register was asked again");
  assert.match(page.pages.innerHTML, /data-id="added-2" aria-current="true"/);
  assert.equal(page.q.value, "");
});

// BH-012
test("a site's sentence that only begins like a no does not agree with a card's no cats; a bare refusal does", () => {
  const said = (words) => {
    const site = siteSaid(createState(), "kreuzberg", "pets", { answer: { fact: "pets", value: words, source: "site", by: "Sample company", date: "2026-12-20" } });
    assert.equal(site.flats[0].got?.pets?.value, words, "the site's words stand");
    return cardSaid(site, "kreuzberg", { known: true, answers: { cats: "no" }, as_of: "2026-12-23" }, "2026-12-24").said;
  };
  for (const words of ["No problem, cats are welcome", "No worries, you may bring your cat", "Kein Problem, Katzen sind erlaubt", "Keine Sorge, Katzen sind willkommen", "No objection to cats", "No, but one cat is fine"])
    assert.match(said(words) ?? "", /The card says: no cats\./, words);
  for (const words of ["No", "no.", "Nein", "No, sorry", "Nein, leider nicht.", "No cats", "No pets allowed.", "Keine Katzen", "Keine Haustiere erlaubt", "Cats are not allowed", "No, cats are not allowed."])
    assert.equal(said(words), null, words);
});

// BH-003
test("a trailing Berlin, district of it or Germany after street and number is read over", () => {
  const tails = [", Berlin", ", Berlin-Mitte", ", Berlin Mitte", ", Berlin, Germany", ", Berlin, Deutschland", " Berlin-Prenzlauer Berg", ", Germany", ", Deutschland", ", Berlin-Mitte, Deutschland"];
  for (const tail of tails) {
    const typed = `Turmstr. 21${tail}`, state = addText(createState(), typed);
    assert.equal(state.notice, null, typed);
    assert.equal(state.flats[3]?.query, "Turmstraße 21", typed);
  }
});

// BH-003
test("another city after street and number is still refused, also with the country behind it", () => {
  for (const typed of ["Turmstr. 21, Hamburg", "Turmstr. 21, Hamburg, Germany", "Turmstr. 21, München, Deutschland"]) {
    const state = addText(createState(), typed);
    assert.match(state.notice ?? "", /only know Berlin|Berlin only/, typed);
    assert.equal(state.flats.length, 3, typed);
  }
});

/** The browser's cache, in memory. entries: what is in it. */
function storage() {
  const entries = new Map(), cache = { match: async (key) => entries.get(key)?.clone(), put: async (key, reply) => void entries.set(key, reply), keys: async () => [...entries.keys()], delete: async (key) => entries.delete(key) };
  let there = false;
  return { entries, has: async () => there, open: async () => ((there = true), cache), delete: async () => (entries.clear(), (there = false), true) };
}
function withStorage(t, store = storage()) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", { value: store, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "caches", before) : delete globalThis.caches));
  return store;
}
const later = () => new Promise((done) => setTimeout(done, 40));
const AT = [1000, 1000];
const BLOCK = { geometry: { type: "Polygon", coordinates: [[[990, 990], [1010, 990], [1010, 1010], [990, 1010], [990, 990]]] }, properties: { aog: 4, bezgfk: "Wohnhaus" } };

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("a look-up still under way when the houses are forgotten writes nothing back", LIMIT, async (t) => {
  const { entries } = withStorage(t), held = [];
  const get = () => new Promise((done) => held.push(() => done({ features: [BLOCK] })));
  const near = buildingsAt(AT, get);
  await later();
  await kept.forget();
  held.pop()();
  const { value } = await near;
  await later();
  assert.equal(entries.size, 0, "the first answer");
  // The ring belongs to a look-up from before, whether it is asked before or after forgetting.
  const ring = ringOf(value.ground);
  await later();
  held.pop()();
  await ring;
  await later();
  assert.equal(entries.size, 0, "the ring");
  const again = buildingsAt(AT, async () => ({ features: [BLOCK] }));
  await again;
  await later();
  assert.equal(entries.size, 1, "a new look-up is kept as before");
});

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
waiting("Start over, at the end of All flats, still forgets the houses the browser holds after a reload (BH-276)", LIMIT, async (t) => {
  const store = storage();
  await kept.write("near", "1-2", { centre: AT, date: "2026-12-24", rows: [] }, { store });
  const page = await visit(t, { up: true }, { caches: store });
  assert.doesNotMatch(page.shown(), /Start over/, "nothing of it on the start page");
  await page.allFlats();
  await page.press(/data-action="restart".*Start over/);
  assert.equal(store.entries.size, 0);
});

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("with nothing kept, a fresh start offers nothing to forget", LIMIT, async (t) => {
  const store = storage();
  await kept.read("near", "1-2", { store }); // a read leaves an empty cache behind
  const page = await visit(t, { up: true }, { caches: store });
  assert.doesNotMatch(page.shown(), /Start over/);
  assert.equal(await kept.holds({ store: undefined }), false);
});
