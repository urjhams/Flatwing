// Fix round 2 on pull request 12, the page: what five reviews of a real Berlin flat still found. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere } from "../js/berlin.js";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };

// BH-017, BH-040
test("a count of flats or members in a listing without street and postcode does not refuse it", LIMIT, () => {
  for (const count of ["25000 Wohnungen", "50000 Mitglieder", "30000 Sozialwohnungen", "15000 zufriedene Mieter", "20000 Wohnungen in ganz Deutschland", "Seit 1924, 45000 Mitglieder", "60000 homes"]) {
    assert.equal(elsewhere(count), null, count);
    const state = addText(createState(), ["Schöne Wohnung", "Wir vermieten", count, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n"));
    assert.ok(state.flats[3], count);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, count);
  }
});

// BH-017
test("a postcode with a place name after it is still refused outside Berlin", LIMIT, () => {
  for (const place of ["20095 Hamburg", "24103 Kiel", "16515 Oranienburg", "04103 Leipzig"]) assert.equal(elsewhere(place), place);
});
