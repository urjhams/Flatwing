// Addition 3 of 1 January 2027, part G: "What only the owner knows" gets one question for a house that is not ready yet.
import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";
import { offeredQuestions } from "./questions.js";

const READY = "Will the house be ready on that date?";
const listing = (...more) => ["Erstbezug: Loft im Neubau", "Gartenstraße 9 A, 10115 Berlin", "Kaltmiete: 2.950 €", "Wohnfläche: 119,85 m²", ...more].join("\n");
const asked = (text) => offeredQuestions({ ref: "added-1", text, claims: [] }).map((entry) => entry.question);

test("BH-392 a house that is not ready yet gets one question: Will the house be ready on that date?", () => {
  // far away on purpose: "not ready yet" is told by today's date
  for (const line of ["Fertigstellung: 2031", "Erstbezug: Oktober 2031", "Neubau, Fertigstellung 2031"]) {
    assert.deepEqual(asked(listing(line)).filter((q) => q === READY), [READY], line);
    const entry = offeredQuestions({ ref: "added-1", text: listing(line), claims: [] }).find((e) => e.question === READY);
    assert.ok(entry.why.includes(line.replace(/^Neubau, /, "")) || entry.why.includes(line), "the why line holds the listing's own words: " + entry.why);
  }
  for (const line of ["Bezugsfrei ab: 01.09.2031", "Verfügbar ab: 01.09.2031", "Bezugsfrei ab: 01.03.2020", "Bezugsfrei ab: sofort", "Baujahr: 1962", "Erstbezug nach Sanierung", "Baujahr: 1962\nBezugsfrei ab: 01.09.2031"]) assert.ok(!asked(listing(line)).includes(READY), line);
});
