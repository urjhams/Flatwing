// Slice PG-17: which number of a pasted listing is the company's flat number (js/ui/store.js). A company is
// asked by `ref`; an answer card belongs to `adNumber`. A portal's number never goes to a company, a standard or
// a law is no number at all, and where two flat numbers cannot be told apart none is taken and the page asks.
// Every listing and number here is a sample made up for the test.
import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";

/** The numbers the page takes from an honest listing with these lines. */
function read(...lines) {
  const text = ["Schöne Wohnung", "Turmstraße 21", "10559 Berlin", "Kaltmiete: 700 €", "Wohnfläche: 50 m²", ...lines].join("\n");
  const state = store.addText(store.createState(), text);
  const { ref, adNumber } = state.flats.at(-1);
  return { state, ref, adNumber };
}

// BH-009
test("a portal's Objekt-Nr. above the provider line does not become the flat number", () => {
  const { ref, adNumber } = read("Objekt-Nr.: 160384", "Anbieter: Lindenhof Homes, Wohnung WS-101");
  assert.equal(ref, "WS-101", "the company is asked by its own flat number");
  assert.equal(adNumber, "160384", "the portal's number is the number of the ad");
});

// BH-009, BH-031
for (const label of ["Objekt-Nr.:", "Objekt-ID:", "Anzeigen-Nr.:", "ID:", "Scout-ID:", "Online-ID:"]) {
  test(`"${label}" is the number of the ad and is never sent to a company`, () => {
    const alone = read("Anbieter: Lindenhof Homes", `${label} 160384221`);
    assert.equal(alone.ref, undefined, "no flat number to ask a company with");
    assert.equal(alone.adNumber, "160384221");
    const beside = read(`${label} 160384221`, "Anbieter: Lindenhof Homes, Wohnung WS-101");
    assert.deepEqual([beside.ref, beside.adNumber], ["WS-101", "160384221"]);
  });
}

// BH-009
for (const line of [
  "Anbieter: Lindenhof Homes, WS-101",
  "Wohnung WS-101",
  "Wohnungsnummer: WS-101",
  "WE: WS-101",
  "WE WS-101",
  "Flat WS-101",
  "Unit WS-101",
  "Apartment WS-101",
]) {
  test(`"${line}" names the flat number`, () => {
    assert.equal(read("Objekt-Nr.: 160384", line).ref, "WS-101");
  });
}

// BH-009
for (const word of ["WBS-140", "DIN-18040", "EnEV-2014", "KfW-55", "DE-10559"]) {
  test(`${word} is no number at all`, () => {
    for (const line of [`Wohnung ${word}`, `Anbieter: Lindenhof Homes, ${word}`, `Objekt-Nr.: ${word}`]) {
      const { ref, adNumber } = read(line);
      assert.deepEqual([ref, adNumber], [undefined, undefined], line);
    }
    assert.equal(read(`Wohnung ${word}`, "Anbieter: Lindenhof Homes, Wohnung WS-101").ref, "WS-101", "the real number still counts");
  });
}

// BH-009
test("a flat number of digits only counts beside its word", () => {
  for (const line of ["Wohnungsnummer: 4711-02", "WE 0815"]) assert.equal(read("Objekt-Nr.: 160384", line).ref, line.split(" ").at(-1), line);
});

// BH-009, BH-029
test("with two flat numbers and no way to tell, none is taken and the listing number field asks", () => {
  const { state, ref, adNumber } = read("Wohnung WS-101", "Wohnung WS-102");
  assert.deepEqual([ref, adNumber], [undefined, undefined]);
  const flat = state.flats.at(-1);
  const card = { fact: "side", consent: null, unchecked: null };
  assert.match(flatView(store.openAsk(store.open(state, flat.id), card)), /<input\b[^>]*id="adno"/);
});

// BH-009
test("the same flat number named twice is one number", () => {
  assert.equal(read("Wohnung WS-101", "Anbieter: Lindenhof Homes, Wohnung WS-101").ref, "WS-101");
});
