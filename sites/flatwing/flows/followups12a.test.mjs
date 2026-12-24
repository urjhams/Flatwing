// Follow-up fixes after the last review round of pull request 12. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere, lookupAddress } from "../js/berlin.js";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };
const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");

// BH-017, BH-040 (D-009: any Berlin flat works)
test("a city name or a five-digit number outside an address never refuses a listing", LIMIT, () => {
  for (const line of [
    "Ausflüge ins Grüne, Potsdam", "Nur 2, 10000 Schritte zum See", "S-Bahn nach Potsdam", "Blick bis Potsdam", "Mit der Bahn schnell in Leipzig, Dresden",
    "Zur Arbeit pendeln Sie nach, München", "Nur 3, 15000 Bücher in der Bücherei", "Schon 2, 20000 Gäste",
  ]) {
    assert.equal(elsewhere(line), null, line);
    const state = addText(createState(), listing(line));
    assert.ok(state.flats[3], line);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, line);
  }
});

// BH-017
test("a text that names Berlin or one of its districts is never refused", LIMIT, () => {
  for (const named of ["Berlin", "Wohnen in Neukölln", "Nahe Prenzlauer Berg"]) {
    const state = addText(createState(), listing(named, "Büro: Hauptstr. 3, 80331 München"));
    assert.ok(state.flats[3], named);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, named);
  }
});

// BH-017
test("a line that reads as an address outside Berlin is still refused, typed or in a listing", LIMIT, async () => {
  for (const address of ["Musterstraße 5, 14467 Potsdam", "Hauptstr. 3, 80331 München", "Zeil 5, 60313 Frankfurt", "Hauptstraße, 80331 München", "Anschrift: 80331 München", "D-80331 München", "Am Markt 2, München"]) {
    for (const text of [address, listing(address)]) {
      const state = addText(createState(), text);
      assert.match(state.notice ?? "", /Berlin only/, text);
      assert.equal(state.flats.length, 3, text);
    }
    assert.match((await lookupAddress(address, async () => ({ features: [] }))).reason, /Berlin only/, address);
  }
});
