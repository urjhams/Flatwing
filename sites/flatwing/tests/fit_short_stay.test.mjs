// CC-3: after "zur", only the "Anmietung" wording is a short notice. "Zur kurzfristigen Buchung / Miete / Vermietung"
// is a short stay, so beside a long stay with a viewing the offer is mixed: a question, not a hard sign. The texts are
// invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const read = (text) => checkListing({ text: `2 Zimmer in Pankow\n${text}` });
const seen = (r) => [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];

// BH-035
for (const noun of ["Buchung", "Miete", "Vermietung"]) {
  test(`"zur kurzfristigen ${noun}" is a short stay, so the mixed offer is a question`, () => {
    const text = `Zur kurzfristigen ${noun} zahlen Sie bitte über Airbnb. Langfristige Mieter laden wir zur Besichtigung ein.`;
    assert.deepEqual(seen(read(text)), ["none", [], ["booking_payment"]], text);
  });
}

// BH-035
for (const phrase of ["Auch zur kurzfristigen Anmietung", "Auch zur kurzfristigen Anmietung möglich"]) {
  test(`a short notice stays a notice, the demand stays hard: ${phrase}`, () => {
    const text = `Langzeitmiete mit Besichtigung. ${phrase}, bitte zahlen Sie die Kaution über Airbnb.`;
    assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []], text);
  });
}
