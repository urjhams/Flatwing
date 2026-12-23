// Review of CB-R1: the same words can mean a short notice or a short stay. A clear short stay keeps a mixed offer a
// question. Words about viewing, moving in or being free soon leave a clear demand red. The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const read = (text) => checkListing({ text: `2 Zimmer in Pankow\n${text}` });
const seen = (r) => [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];

// BH-035
test("a mixed offer worded with 'kurzfristige Anmietung' or 'available in the short term' stays a question", () => {
  for (const text of [
    "Kurzfristige Anmietung (ab 3 Nächten) zahlen Sie über Airbnb. Langfristige Anmietung mit Besichtigung.",
    "Die kurzfristige Anmietung bezahlen Sie über Airbnb. Für langfristige Mieter gibt es eine Besichtigung.",
    "Also available in the short term, please pay via Airbnb. For long-term rental we arrange a viewing.",
    "Available in the short term rental market, please pay via Airbnb. For long-term rental we arrange a viewing.",
    "Available in the short stay programme, please pay via Airbnb. For long-term rental we arrange a viewing.",
  ]) assert.deepEqual(seen(read(text)), ["none", [], ["booking_payment"]], text);
});

// BH-035
test("more words before 'möglich' or a noun after 'short term' do not change the reading", () => {
  const german = "Langzeitmiete mit Besichtigung. Kurzfristige Anmietung ist ab sofort möglich, bitte zahlen Sie die Kaution über Airbnb.";
  assert.deepEqual(seen(read(german)), ["hard", ["booking_payment"], []], german);
  const english = "Available short term accommodation, please pay via Airbnb. For long-term rental we arrange a viewing.";
  assert.deepEqual(seen(read(english)), ["none", [], ["booking_payment"]], english);
});

// BH-035
for (const phrase of [
  "Short-term viewings possible",
  "Short term viewing possible",
  "Short-term moving in possible",
  "Short-term start possible",
  "Short-term available",
  "Available short term",
  "Free in the short term",
]) {
  test(`a short notice is no short stay, the demand stays hard: ${phrase}`, () => {
    const text = `Long-term rental with viewing. ${phrase}, please pay the deposit through Airbnb.`;
    assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []], text);
  });
}
