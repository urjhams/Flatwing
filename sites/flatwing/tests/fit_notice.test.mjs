// Recheck finding (slice CB-R1): a short notice is no short stay. "Kurzfristige Anmietung möglich" means the flat can be
// rented soon. It must not turn a long-term offer into a mixed offer, which would take the red sign off a clear demand.
// The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { checkListing } from "../js/fit.js";

const read = (text) => checkListing({ text: `2 Zimmer in Pankow\n${text}` });
const seen = (r) => [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];
const HARD = ["hard", ["booking_payment"], []];

// Each phrase stands in the same sentence as a demand to pay through a booking site, beside a long stay with a viewing.
const german = (phrase) => `Langzeitmiete mit Besichtigung. ${phrase}, bitte zahlen Sie die Kaution über Airbnb.`;
const english = (phrase) => `Long-term rental with viewing. ${phrase}, please pay the deposit through Airbnb.`;

const NO_SHORT_STAY = [
  [german, "Kurzfristige Anmietung möglich"],
  [german, "Eine kurzfristige Anmietung ist möglich"],
  [german, "Auch zur kurzfristigen Anmietung"],
  [german, "Kurzfristige Neuvermietung"],
  [german, "Kurzfristig anzumieten"],
  [german, "Die Wohnung ist kurzfristig verfügbar"],
  [german, "Kurzfristiger Einzug möglich"],
  [german, "Besichtigung auch kurzfristig möglich"],
  [english, "Short-term availability"],
  [english, "Available in the short term"],
  [english, "Short-term move-in possible"],
  [english, "Available at short notice"],
  [english, "You can rent it at short notice"],
  [english, "Viewings are possible at short notice"],
];

// BH-035
for (const [offer, phrase] of NO_SHORT_STAY) {
  test(`a short notice is no short stay, the demand stays hard: ${phrase}`, () => {
    const text = offer(phrase);
    assert.deepEqual(seen(read(text)), HARD, text);
  });
}

// BH-035
test("the three mixed offers of the review stay a question", () => {
  for (const text of [
    "Kurzfristige Aufenthalte zahlen Sie über Booking.com, bei langfristiger Miete vereinbaren wir eine Besichtigung.",
    "Für kurzfristige Vermietung zahlen Sie bitte über Airbnb. Bei langfristigem Mietverhältnis vereinbaren wir eine Besichtigung.",
    "Short stays are booked and paid via Airbnb. For longer stays we meet you at the flat first.",
  ]) assert.deepEqual(seen(read(text)), ["none", [], ["booking_payment"]], text);
});
