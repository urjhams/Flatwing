// BH-330: while the listing's year and the city's years differ, the rent check counts with the city's alone.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { FLATS } from "../js/flats.js";
import { cityOf, listedSays, rentInput, rentOf } from "../js/rent_agent.js";
import { withListing } from "../js/ui/samples.js";

test("BH-330 the rent check counts with the city's years while the listing's year differs", () => {
  const sample = withListing(FLATS[0]);
  const listing = (line) => ({ ...sample, text: `${sample.text}\n${line}` });
  const flat = listing("Baujahr: 1925");
  const block = cityOf(flat).ages.value.built;
  assert.equal(block.length, 3);
  assert.deepEqual(rentInput(flat).built, block);
  const range = (f) => { const { low, high } = rentOf(f).check.range; return [low.eur_month, high.eur_month]; };
  assert.deepEqual(range(flat), [415, 839]);
  assert.deepEqual(range(sample), [415, 839]);
  assert.equal(listedSays(flat), "About the year built, the listing says 1925 (not checked). The city's data as of 2015 has no house of that year in this block. So the range uses the city's years.");
  assert.equal(rentInput(listing("Baujahr: 1905")).built, 1905);
  assert.equal(rentInput({ ...flat, got: { ...flat.got, built: { value: 1895, source: "owner", by: "Lindenhof Homes", date: "2026-12-31" } } }).built, 1895);
});
