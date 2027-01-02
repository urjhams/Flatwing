// Lane read: the cleaning of a text before it leaves the device. Invented contacts.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";

const NAMED = [
  "Herr Beispiel zeigt Ihnen die Wohnung.", "Bitte melden Sie sich bei Frau Dr. Muster-Mann.", "Familie Beispiel wohnt im Haus.",
  "Mr Sample will show you the flat.", "Mrs. Sample has the keys.", "Ask Ms Sample.",
];

test("BH-171 a name after Herr, Frau, Familie, Mr, Mrs or Ms inside a sentence is taken out", async () => {
  const { clean } = await import("./clean.js");
  const cleaned = clean(NAMED.join("\n"));
  for (const name of ["Beispiel", "Muster-Mann", "Sample"]) assert.ok(!cleaned.includes(name), `left: ${name}`);
  for (const rest of ["zeigt Ihnen die Wohnung", "will show you the flat"]) assert.ok(cleaned.includes(rest), `gone: ${rest}`);
  for (const sentence of NAMED) assert.ok(!/Beispiel|Muster-Mann|Sample/.test(clean(sentence)), sentence);
});

test("BH-171 the cleaning takes an email address and a phone number out of a question, and hasContact finds one that is left", async () => {
  const { clean, hasContact } = await import("./clean.js");
  const cleaned = clean("I have a dog. Write to max@example.org or call 0170 1234567");
  assert.ok(cleaned.includes("I have a dog"), cleaned);
  for (const word of ["max@example.org", "0170 1234567"]) assert.ok(!cleaned.includes(word), `left: ${word}`);
  assert.equal(hasContact("Write to max@example.org"), true);
  assert.equal(hasContact("Call 0170 1234567"), true);
  assert.equal(hasContact(cleaned), false);
  assert.equal(hasContact("WS-101"), false);
});

test("BH-171 a phone number written with dots goes too, and a date stays", async () => {
  const { clean, hasContact } = await import("./clean.js");
  const cleaned = clean("Rückfragen gern unter 030.1234567 oder 0171.2345678 oder +49.30.1234567.\nFrei ab 01.02.2027, Kaltmiete 1.050,00 €");
  for (const number of ["030.1234567", "0171.2345678", "+49.30.1234567"]) assert.ok(!cleaned.includes(number), `left: ${number}`);
  assert.ok(cleaned.includes("01.02.2027") && cleaned.includes("1.050,00 €"), cleaned);
  assert.equal(hasContact("Tel 030.1234567"), true);
  assert.equal(hasContact(cleaned), false);
});

test("BH-171 a phone number with spaces around a dash, an en dash, brackets or a no-break space goes, and dates and year ranges stay", async () => {
  const { clean, hasContact } = await import("./clean.js");
  const numbers = ["030 - 123 45 67", "0176\u20131234567", "030\u00a0123\u00a045\u00a067", "+49 (0) 176 - 1234567"];
  for (const number of numbers) {
    const cleaned = clean(`Besichtigung unter ${number} möglich`);
    assert.doesNotMatch(cleaned, /\d/, `left of ${number}: ${cleaned}`);
    assert.equal(hasContact(`Besichtigung unter ${number}`), true, number);
  }
  const stay = ["Baujahr 1965 \u2013 1972", "Baujahr: 2019-2024", "Frei ab 01.06.2029 - 31.12.2029", "Fertigstellung 06/2027 \u2013 12/2027", "Etage: 0 von 4, 60 m², 2 Zimmer, 10179 Berlin", "Kaltmiete 1.050,00 € - 1.200,00 €"];
  for (const line of stay) {
    assert.equal(clean(line), line);
    assert.equal(hasContact(line), false, line);
  }
});
