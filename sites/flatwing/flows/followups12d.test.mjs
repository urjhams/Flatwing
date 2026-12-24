// Fix round 2 of the follow-ups to the page review. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere, lookupAddress } from "../js/berlin.js";
import { addText, createState } from "../js/ui/store.js";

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
