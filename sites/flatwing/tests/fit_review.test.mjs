// Review findings on Quân's two decisions (slice CO-08). The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkListing } from "../js/fit.js";

const [listed] = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const onList = { name: listed.name, onList: true, knows: null };
const read = (text, more) => checkListing({ text: `2 Zimmer in Pankow\n${text}`, ...more });
const seen = (r) => [r.level, r.signs.map((s) => s.check), r.ask.map((a) => a.check)];

// BH-035
test("a mixed offer is a question in the usual German and English words", () => {
  for (const text of [
    "Kurzfristige Aufenthalte zahlen Sie über Booking.com, bei langfristiger Miete vereinbaren wir eine Besichtigung.",
    "Für kurzfristige Vermietung zahlen Sie bitte über Airbnb. Bei langfristigem Mietverhältnis vereinbaren wir eine Besichtigung.",
    "Short stays are booked and paid via Airbnb. For longer stays we meet you at the flat first.",
    "Short stays: please pay through Airbnb. Long stays are also possible. We arrange a viewing for them.",
    "Kurzzeitmiete zahlen Sie über Airbnb. Langzeitmiete ist auch möglich. Dafür vereinbaren wir eine Besichtigung.",
  ]) assert.deepEqual(seen(read(text)), ["none", [], ["booking_payment"]], text);
});

// BH-035
test("'kurzfristig' about the payment is no short stay, so the demand stays hard", () => {
  const text = "Langfristige Miete, Besichtigung möglich. Bitte zahlen Sie die Kaution kurzfristig über Airbnb.";
  assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []], text);
});

// BH-035, BH-043
test("a listing that says it does no short stays is no mixed offer: the demand stays hard", () => {
  for (const text of [
    "Long-term rental with viewing. This is no short-term rental, please pay the deposit through Airbnb.",
    "Langzeitmiete mit Besichtigung. Keine Kurzzeitmiete, die Kaution zahlen Sie bitte über Airbnb.",
    "Langzeitmiete: Besichtigung jederzeit möglich. Keine Kurzzeitvermietung, die Kaution von 800 € zahlen Sie vorab über Airbnb.",
    "Long-term rental, viewing on request. No short-term lets, you pay the deposit of 800 € via Airbnb.",
    "Long-term rental with viewing. Short stays are not possible, please pay the deposit through Airbnb.",
  ]) assert.deepEqual(seen(read(text)), ["hard", ["booking_payment"], []], text);
});

const NO_COMMISSION = [
  "Provision: Nein", "Provision: Nein.", "Provision für Mieter: Nein", "Maklerprovision: nein", "Provision: entfällt",
  "Provision: provisionsfrei", "Courtage: entfällt", "Provision\nKeine", "Provision\nNein", "Provision:\nEntfällt",
  "Provision\n0 €", "Commission: 0", "Commission: none", "Provision: Keine\nKaution: 3 Kaltmieten",
];

// BH-043
test("a commission field that says no is not a sign and not a question", () => {
  for (const text of NO_COMMISSION) {
    assert.deepEqual(seen(read(text)), ["none", [], []], text);
    assert.deepEqual(seen(read(text, { company: onList })), ["none", [], []], `listed company: ${text}`);
  }
});

// BH-035
test("a commission field with a figure still asks", () => {
  for (const text of ["Provision: 0,5 Monatsmieten", "Commission: 0.5 months' rent", "Provision: 900 €", "Provision\n2 Monatsmieten", "Provision: nein, die Vermittlungsgebühr beträgt 900 €"]) {
    assert.ok([...read(text).ask, ...read(text).signs].some((a) => a.check === "commission"), text);
  }
});
