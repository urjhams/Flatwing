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

// BH-035: the sign says that the company is not on our list
test("a confirmed commission with no listed company says to ask who it is for", () => {
  const text = "I act for Sunyard Estates and you pay me a commission of 900 euros.";
  const [{ id }] = read(text).ask;
  const [s] = read(text, { confirmed: [id] }).signs;
  assert.equal(s.says, "A commission is asked. Ask who it is for before you pay anything.");
});

// BH-035: what stays hard beside a booking site
for (const [why, text] of Object.entries({
  "the deposit of the long stay is asked through the site": "Long-term rental with viewing. Short stays are also possible. For long-term rentals pay the deposit through Airbnb.",
  "the clause that asks for the deposit names the long stay": "Long-term rental with viewing. Short stays are also possible, but for long-term rentals pay the deposit through Airbnb.",
  "the long stay has no viewing": "Short stays are paid through Booking.com. Long-term rental on request.",
  "the long-stay viewing is refused": "Short stays are paid through Booking.com. We do not offer long-term viewings.",
})) {
  test(`stays a hard sign: ${why}`, () => {
    assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []]);
  });
}

// BH-035: one sentence, one id: a red sign is not asked about as well
for (const text of [
  "Short stays are paid through Booking.com, for long stays with a viewing pay the deposit through Airbnb.",
  "For long stays with a viewing pay the deposit through Airbnb, short stays are paid through Booking.com.",
]) {
  test(`a sign and no question for the same sentence: ${text}`, () => {
    assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []]);
  });
}

// BH-043: a commission field that holds no value
for (const text of ["Provision: -", "Provision: –", "Commission: n/a", "Provision: nicht erforderlich"]) {
  test(`an empty commission field asks nothing: ${text}`, () => {
    assert.deepEqual(seen(read(text)), ["none", [], []]);
  });
}

// BH-035: a dash before a figure is no empty field
test("a commission behind a dash is still asked about", () => {
  assert.deepEqual(seen(read("Provision - 2 Monatsmieten")), ["none", [], ["commission"]]);
  assert.deepEqual(seen(read("Provision - (2 Monatsmieten)")), ["none", [], ["commission"]]);
});
