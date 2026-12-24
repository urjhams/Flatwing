// Fix round 1 on pull request 12: what the reviews of a real Berlin flat found. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere, lookupAddress } from "../js/berlin.js";
import { addText, createState, startOver } from "../js/ui/store.js";
import * as kept from "../js/world/kept.js";
import { FREE_OFFER, startView } from "../js/ui/views/start.js";
import { readFileSync } from "node:fs";

const LIMIT = { timeout: 5000 };
const house = (str_name, hnr, plz) => ({ geometry: { coordinates: [1, 2] }, properties: { adressid: str_name + hnr, str_name, hnr, plz, ort_name: "Sample district", plr_nr: "02100101" } });
const register = async () => ({ features: [house("Karl-Marx-Allee", 90, "10243")] });
const AFTER_THE_POSTCODE = ["10243 Fhain", "10435 Prenzl. Berg", "10999 Xberg", "10559 in Berlin"];

// BH-017
test("a short district name or another word after a Berlin postcode does not refuse the address", LIMIT, async () => {
  for (const after of AFTER_THE_POSTCODE) {
    const text = `Karl-Marx-Allee 90, ${after}`;
    assert.equal(elsewhere(text), null, text);
    const state = addText(createState(), text);
    assert.equal(state.notice, null, text);
    assert.equal(state.flats[3]?.query, `Karl-Marx-Allee 90, ${after.slice(0, 5)}`, text);
    assert.doesNotMatch((await lookupAddress(text, register)).reason ?? "", /Berlin only/, text);
  }
});

// BH-017
test("a pasted listing with a short district name after its postcode adds the flat", () => {
  for (const after of AFTER_THE_POSTCODE) {
    const text = ["Schöne Wohnung", "Karl-Marx-Allee 90", after, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");
    const state = addText(createState(), text);
    assert.ok(state.flats[3], after);
    assert.equal(state.flats[3].query, `Karl-Marx-Allee 90, ${after.slice(0, 5)}`, after);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, after);
  }
});

// BH-017
test("a town outside Berlin whose postcode lies in Berlin's range is still refused", () => {
  for (const town of ["12529 Schönefeld", "12529 Waltersdorf", "12529 Waßmannsdorf", "12529 Großziethen", "10243 Hamburg"])
    assert.equal(elsewhere(`Am Markt 2, ${town}`), town);
});

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");

// No behavior in BEHAVIORS.md fits: the focus ring of a tab is a look ("nothing overlaps or cuts off").
test("the focus ring of a flat tab is drawn inside the tab, so the strip cannot cut it off", () => {
  assert.match(css, /\.tabs button:focus-visible\{outline-offset:-3px\}/, "3px wide, 3px inwards");
  assert.match(css, /\.tabs button:focus-visible\[aria-current=true\]\{outline-color:currentColor;outline-offset:-5px\}/, "on a filled tab it lies inside the fill, so it is seen by day and by night");
  assert.match(css, /\.tabs button\{scroll-margin-left:96px;scroll-margin-right:16px\}/);
});

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// No behavior in BEHAVIORS.md fits: what the notice says about the relay has to be true.
test("both notices say that the relay also counts per caller, under a salted hash of the address, for one day", () => {
  const own = /<details id="key-line">([^]*?)<[/]details>/.exec(startView(createState()))[1];
  for (const said of [words(FREE_OFFER), words(own)])
    assert.match(said, /count per day, in total and for each caller under a salted hash of their internet address, kept for one day\./);
});

/** A browser cache storage that holds what was written into it, for the length of one test. */
function storage(t) {
  const caches = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", { configurable: true, value: {
    open: async (name) => {
      const entries = caches.get(name) ?? caches.set(name, new Map()).get(name);
      return { put: async (key, reply) => entries.set(key, reply), match: async (key) => entries.get(key)?.clone(), keys: async () => [...entries.keys()], delete: async (key) => entries.delete(key) };
    },
    delete: async (name) => caches.delete(name),
  } });
  t.after(() => (before ? Object.defineProperty(globalThis, "caches", before) : delete globalThis.caches));
}
const HOUSES = { centre: [1, 2], date: "2026-12-24", rows: [] };

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("the kept houses can be forgotten, all of them", LIMIT, async (t) => {
  storage(t);
  await kept.write("near", "1-2", HOUSES);
  await kept.write("far", "1-2", HOUSES);
  await kept.forget();
  assert.equal(await kept.read("near", "1-2"), null);
  assert.equal(await kept.read("far", "1-2"), null);
});

test("Start over forgets the looked-up houses", LIMIT, async (t) => {
  storage(t);
  await kept.write("near", "1-2", HOUSES);
  startOver(createState());
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(await kept.read("near", "1-2"), null);
});

test("without browser storage, or with one that never answers, forgetting does no harm", LIMIT, async () => {
  assert.equal(await kept.forget({ store: undefined }), false);
  assert.equal(await kept.forget({ store: { delete: () => new Promise(() => {}) } }), false);
});

test("where Start over is offered, the page says that it also forgets the looked-up houses", () => {
  const note = /Start over also forgets the houses looked up in this browser\./;
  assert.doesNotMatch(words(startView(createState())), note, "no button, no sentence");
  assert.match(words(startView(addText(createState(), "Turmstr. 21, 10559 Berlin"))), note);
});
