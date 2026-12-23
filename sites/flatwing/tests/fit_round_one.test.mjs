// Fix round 1 on the mixed offer and the commission (pull request 5). The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const read = (text, more = {}) => checkListing({ text, ...more });
const seen = (r) => [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];

// BH-035, CO-08: a "no" about something else does not hide the mixed offer
for (const text of [
  "Short stays are paid through Booking.com, long stays with a viewing, no commission.",
  "Kurzaufenthalte zahlen Sie über Booking.com, Langzeitmiete mit Besichtigung, keine Provision.",
]) {
  test(`a "no" outside the long-stay clause leaves the offer mixed: ${text}`, () => {
    assert.deepEqual(seen(read(text)), ["none", [], ["booking_payment"]]);
  });
}
