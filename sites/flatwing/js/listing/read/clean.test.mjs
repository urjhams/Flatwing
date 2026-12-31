// Lane read: the cleaning of a text before it leaves the device. Invented contacts.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";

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
