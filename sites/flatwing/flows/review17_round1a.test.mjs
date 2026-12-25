// Review round 1 on pull request 17: what a typed line with a unit label or a rent does, and what a company's
// answer may carry to the page and to the assistant. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 5_000 };

// BH-003, BH-040
test("an address with a unit number is looked up, or gets the answer about the words", LIMIT, () => {
  assert.equal(addText(createState(), "Turmstraße 21 flat 5").history.length, 1, "a flat is added");
  const asked = addText(createState(), "Turmstraße 21, Wohnung 3");
  assert.equal(asked.notice, 'I read: Turmstraße 21. I can\'t use "Wohnung 3", so type only the street and house number.');
});

// BH-003
test("a listing on one line is read as a listing, also when it speaks to the reader", LIMIT, () => {
  const state = addText(createState(), "Turmstraße 21, 2 rooms, 700 € warm, we look forward to your call");
  assert.equal(state.history.length, 1);
  assert.equal(state.flats.at(-1).rent, undefined);
  assert.match(state.flats.at(-1).text, /700 € warm/);
});
