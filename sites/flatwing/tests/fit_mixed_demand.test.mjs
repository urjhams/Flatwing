// D-007 softens only the booking-site sign (BH-035). A demand for money or an ID before the viewing in the same clause
// stays a hard sign. The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const seen = (text) => {
  const r = checkListing({ text });
  return [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];
};

const DEMANDS = {
  "English, money": ["Long stays with a viewing. For short stays, please pay the deposit through Airbnb before the viewing.", "money_before_viewing"],
  "German, money": ["Langzeitmiete mit Besichtigung. Für Kurzaufenthalte bitte die Kaution vor der Besichtigung über Airbnb zahlen.", "money_before_viewing"],
  "English, ID": ["Long stays with a viewing. For short stays, please send your ID and the deposit through Airbnb before the viewing.", "id_before_viewing"],
};

for (const [name, [text, check]] of Object.entries(DEMANDS)) {
  // BH-035
  test(`a mixed offer keeps the demand before the viewing hard: ${name}`, () => {
    assert.deepEqual(seen(text), ["hard", [check], []], text);
  });
}

// BH-035
test("a refused viewing after the long stay is no long stay with a viewing: the booking payment stays hard", () => {
  const text = "Short stays are paid through Booking.com. Long-term rental on request. We offer no viewings.";
  assert.deepEqual(seen(text), ["hard", ["booking_payment"], []], text);
});
