// BH-318: the rent panel still offers to ask the owner for the year while the listing's year differs.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState, open, openPanel } from "../js/ui/store.js";
import { rentPanel } from "../js/ui/views/rent.js";

const button = (year) => {
  const state = open(createState(), "kreuzberg");
  const flats = state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, text: `${f.text.replace(/^(Baujahr|Erbaut):.*$/m, "")}\nBaujahr: ${year}` } : f));
  return rentPanel(openPanel({ ...state, flats }, "rent"), flats.find((f) => f.id === "kreuzberg"));
};

test("BH-318 the rent panel still offers to ask the owner for the year while the listing's year differs", () => {
  assert.match(button(1925), /data-action="ask" data-id="built">Ask the owner for the year built/);
  assert.doesNotMatch(button(1905), /data-action="ask" data-id="built"/, "a year the block has: no button, as today");
});
