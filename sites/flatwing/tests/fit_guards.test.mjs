// Two guards in js/fit.js that no other test holds: a warning opens no mixed offer, and the list fee needs a listed
// company. The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const seen = (text) => {
  const r = checkListing({ text: `2 Zimmer in Pankow\n${text}` });
  return [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];
};

// BH-035, BH-043
test("a warning that names long stays with a viewing does not soften a paid short stay", () => {
  const text = "Short stays are paid through Booking.com. Beware of fraudsters who offer long-term rentals with a viewing.";
  assert.deepEqual(seen(text), ["hard", ["booking_payment"], []]);
});

// BH-035
test("a fee to be put on the list, with no listed company, raises no commission question", () => {
  assert.deepEqual(seen("Pay 50 euros to be put on the list."), ["none", [], []]);
});
