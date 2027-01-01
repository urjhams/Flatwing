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
