// Slice PG-07: what the first review of the page left open. The running page is js/ui/dom.js on stand-ins: no
// browser and no network. Every city answer here is a sample made up for the test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { correct, createState, found, open, openFit } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { addText, seeing } from "./see_flat.mjs";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, " ").trim();
const soon = () => new Promise((done) => setImmediate(done));
const HARD = "Don't pay and don't send your ID";
const PAY = "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.";
const flatOf = (state) => state.flats.at(-1);
const added = (text) => addText(createState(), text);
const panel = (state) => words(fitView(openFit(state)));

// The listing that does not fit (5th floor), as a visitor's own: with a street, without the company and the deposit.
const FIFTH_FLOOR = readFileSync(new URL("../tests/fixtures/listings/ws-102.txt", import.meta.url), "utf8")
  .replace(/^Anbieter:.*\n/m, "")
  .replace("10318 Berlin, Karlshorst", "Turmstraße 5\n10559 Berlin")
  .replace(/^Die Nachfrage.*$/m, "");

const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a5", str_name: "Turmstraße", hnr: 5, plz: "10559", ort_name: "Moabit", plr_nr: "01100101" } };
const square = (x, bezgfk, aog) => ({ geometry: { type: "Polygon", coordinates: [[[x, 5820000], [x + 10, 5820000], [x + 10, 5820010], [x, 5820010], [x, 5820000]]] }, properties: { bezgfk, aog } });
/** The city's register of buildings: a garage next door, and the house at the address with its 3 floors. */
const BUILDINGS = [square(389020, "Garage", 1), square(389000, "Wohnhaus", 3)];

let visits = 0;
/** Open the page. The city knows the address and the buildings; every other source has nothing. */
async function visit(t) {
  const elements = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null });
  const byId = (id) => (elements[id] ||= element());
  const listeners = {};
  const document = { body: { className: "night land" }, getElementById: byId, createElement: element, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const asked = [];
  const fetch = async (url) => {
    asked.push(decodeURIComponent(String(url).replaceAll("+", " ")));
    if (String(url).endsWith(".json")) return { ok: false, status: 404, json: async () => ({}) };
    const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
    const features = layer.startsWith("adressen") ? [HOUSE] : layer.startsWith("alkis") ? BUILDINGS : [];
    return { ok: true, status: 200, json: async () => ({ features, journeys: [] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?open=" + ++visits);

  const settle = async () => { for (let i = 0; i < 20; i++) await soon(); };
  const html = () => byId("pages").innerHTML;
  return {
    asked,
    html,
    shown: () => words(html()),
    async add(text) {
      // Pasted, so that the lines stay lines.
      byId("q").value = "";
      await seeing(async () => { listeners.paste({ preventDefault() {}, target: Object.assign(byId("q"), { id: "q" }), clipboardData: { getData: () => text } }); await listeners.submit({ preventDefault() {} }); await settle(); });
    },
    async offer() {
      listeners.click({ target: { closest: () => ({ dataset: { action: "offer" } }) } });
      await settle();
    },
  };
}
/** The row of a sign: "no" is red, "hm" is amber. */
const colourOfFloor = (html) => [...html.matchAll(/<div class="(no|hm)">([\s\S]*?)<\/div>/g)].find(([, , inside]) => /the city counts 3 floors/.test(inside))?.[1];

// BH-034
test("an added address gets the floors of its house, so a floor that is not there is asked about", async (t) => {
  const page = await visit(t);
  await page.add(FIFTH_FLOOR);
  await page.offer();
  assert.match(page.shown(), /floor 5, the city counts 3 floors for the house\. Floors are sometimes added\. Ask when\./);
  assert.match(page.shown(), /ALKIS, field aog\), (\d{1,2} [A-Z][a-z]{2} 20\d\d|date not known)/, "with the source and its date");
  assert.equal(colourOfFloor(page.html()), "hm", "amber: a floor alone is never red");
  assert.ok(!page.shown().includes(HARD));
});

// BH-042
test("the floor of an added address turns red when money is asked before the viewing", async (t) => {
  const page = await visit(t);
  await page.add(FIFTH_FLOOR + "\n" + PAY);
  await page.offer();
  assert.equal(colourOfFloor(page.html()), "no", page.shown());
  assert.ok(page.shown().includes(HARD));
});

// BH-040
test("a price beside a different warm rent is not called the warm rent", () => {
  const page = readFileSync(new URL("../tests/fixtures/pages/h_ads.txt", import.meta.url), "utf8");
  const state = added(page); // 690 € under the title, "Warmmiete 910 €" further down
  assert.doesNotMatch(panel(state), /Taken as the warm rent/);
  assert.match(panel(state), /690 €.*does not say if this is cold or warm/);
  assert.match(panel(state), /It is the cold rent/);
  const cold = correct(state, "added-1", "rent", "690");
  assert.equal(flatOf(cold).rent, 690);
  assert.equal(flatOf(cold).facts.monthly_eur.value, 910, "the warm rent of the page stays");
  assert.doesNotMatch(panel(cold), /Taken as the warm rent|does not say if this is cold or warm/);
});

// BH-035
test("the cut at 5,000 characters keeps a demand that stands before it, far from any full stop", () => {
  const head = ["Provisionsfrei. Sofort frei", "Turmstraße 21", "10559 Berlin", "Kaltmiete: 400 €", "Wohnfläche: 72 m²", PAY.slice(0, -1)];
  const text = [...head, ...Array(220).fill("Balkon Keller Aufzug Garten")].join("\n");
  assert.ok(text.length > 6000);
  const state = added(text);
  assert.equal(state.flats.length, 4, state.notice);
  assert.ok(flatOf(state).text.includes(PAY.slice(0, -1)), "the demand is read");
  assert.ok(panel(state).includes(HARD));
});

test("an abbreviation does not count as the end of a sentence at the cut", () => {
  for (const abbreviation of ["bzw.", "z. B."]) {
    const warning = "Bitte zahlen Sie die Kaution vor der Besichtigung " + abbreviation + " vor dem Vertrag nicht.";
    const listing = "Schöne Wohnung\nTurmstraße 21\n10559 Berlin\nKaltmiete: 700 €\n" + "Schöne Wohnung mit Balkon. ".repeat(200);
    // The limit falls a few characters after the abbreviation, before the "nicht".
    const start = 5000 - (warning.indexOf(abbreviation) + abbreviation.length + 4);
    const before = listing.slice(0, start);
    const text = before.slice(0, before.lastIndexOf(".") + 1).padEnd(start, " ") + warning;
    const state = added(text);
    assert.ok(!flatOf(state).text.includes("Kaution"), abbreviation + " leaves half a sentence: " + flatOf(state).text.slice(-80));
    assert.ok(!panel(state).includes(HARD), abbreviation);
  }
});

test("a real address in lower case or with foreign words is looked up", () => {
  for (const [text, street] of [
    ["fischerinsel 3", /fischerinsel 3/i],
    ["Avenue Charles de Gaulle 5", /Avenue Charles de Gaulle 5/],
    ["Kaltmiete: 500 €\n50 m²\nFischerinsel 3", /Fischerinsel 3/],
    ["https://www.google.com/maps?q=Fischerinsel+3", /Fischerinsel 3/],
    ["google.com/maps?q=Fischerinsel+3", /Fischerinsel 3/],
  ]) {
    const state = added(text);
    assert.equal(state.flats.length, 4, text + ": " + state.notice);
    assert.ok(flatOf(state).looking, text);
    assert.match(flatOf(state).query, street, text);
  }
});

test("a name, a phone number or a budget still does not go to the city", async (t) => {
  const page = await visit(t);
  for (const text of [
    "Kaltmiete: 500 €\n50 m²\nFrau Anna Berg 12",
    "Kaltmiete: 500 €\n50 m²\nHerr Meier 12\n10318 Berlin",
    "Kaltmiete: 500 €\n50 m²\nAnsprechpartner: Herr Meier 030 123 456",
    "Budget 900",
    "budget 900",
    "herr meier 12",
  ]) await page.add(text);
  assert.deepEqual(page.asked.filter((url) => /Anna|Meier|budget|030 123/i.test(url)), []);
});

test("each of two added flats that exist twice is asked which one is meant", () => {
  const twice = (street) => [{ id: street + "-a", label: street + " 5, 10827 Schöneberg" }, { id: street + "-b", label: street + " 5, 12623 Mahlsdorf" }];
  let state = found(added("Hauptstr. 5"), "added-1", twice("Hauptstraße"));
  state = addText(open(state, null), "Dorfstr. 5"); // the first choice is left open
  state = found(state, "added-2", twice("Dorfstraße"));
  assert.match(words(flatView(state)), /Which one do you mean\?.*Dorfstraße 5, 12623 Mahlsdorf/);
  assert.match(words(flatView(open(state, "added-1"))), /Which one do you mean\?.*Hauptstraße 5, 12623 Mahlsdorf/);
});
