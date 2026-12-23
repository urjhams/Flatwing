// Review finding on settle(): the usual German forms of a date with a time, and "ja" and "nein", are clear
// answers. A later correction from the same owner replaces the earlier answer (BH-012).
import test from "node:test";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { settle } from "../js/settle.js";

const start = () => ({ flats: structuredClone(FLATS) });
const flatOf = (state) => state.flats.find((f) => f.id === "karlshorst");
const give = (state, fact, value) => settle(state, { flat: "karlshorst", fact, value, source: "message", by: "the owner", date: "2026-12-23" });

// BH-011
for (const [fact, first, later] of [
  ["viewings", "8.1. 15:00", "10.01.2027, 14:00"],
  ["viewings", "8.1. 15:00", "am 8.1. um 15 Uhr"],
  ["viewings", "8.1. 15:00", "10. Januar, 14:00"],
  ["viewings", "8.1. 15:00", "Samstag, 17.01. um 14 Uhr"],
  ["viewings", "8.1. 15:00", "Am Samstag, den 17. Januar 2027 um 14.30 Uhr."],
  ["viewings", "8.1. 15:00", "on Saturday, 9 January at 11 am"],
  ["balcony", "1", "nein"],
  ["balcony", "1", "Nein, leider nicht."],
  ["balcony", "2", "ja"],
  ["balcony", "yes", "No, unfortunately not"],
]) {
  test(`${fact}: "${later}" corrects "${first}"`, () => {
    const after = give(give(start(), fact, first), fact, later);
    assert.equal(flatOf(after).got[fact].value, later);
    assert.equal(flatOf(after).apart, undefined);
  });
}

// BH-012
for (const later of ["ja, rufen Sie mich an", "nein danke, bitte anrufen", "um 15 Uhr melde ich mich", "am Samstag", "10. Stock"]) {
  test(`"${later}" is no clear answer and leaves the earlier one`, () => {
    const after = give(give(start(), "viewings", "8.1. 15:00"), "viewings", later);
    assert.equal(flatOf(after).got.viewings.value, "8.1. 15:00");
    assert.equal(flatOf(after).apart?.[0].quote, later);
  });
}
