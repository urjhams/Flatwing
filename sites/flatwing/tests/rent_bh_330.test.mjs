// BH-330, superseded by Quân on 1 January 2027 (addition 3, part F): a listed year up to 2015 that does not fit the block
// leaves both possible.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FLATS } from "../js/flats.js";
import { cityOf, listedSays, rentInput, rentOf } from "../js/rent_agent.js";
import { withListing } from "../js/ui/samples.js";

test("the rent check counts with both while a listed year up to 2015 differs from the city's years", () => {
  const sample = withListing(FLATS[0]);
  const listing = (line) => ({ ...sample, text: `${sample.text}\n${line}` });
  const flat = listing("Baujahr: 1925");
  const block = cityOf(flat).ages.value.built;
  assert.equal(block.length, 3);
  assert.deepEqual(rentInput(flat).built, [...block, { from: 1925, to: 1925 }]);
  const range = (f) => { const { low, high } = rentOf(f).check.range; return [low.eur_month, high.eur_month]; };
  assert.deepEqual(range(flat), [415, 839]);
  assert.deepEqual(range(sample), [415, 839]);
  assert.equal(listedSays(flat), "About the year built, the listing says 1925 (not checked). The city's data as of 2015 has no house of that year in this block. So the range is for both.");
  assert.equal(rentInput(listing("Baujahr: 1905")).built, 1905);
  assert.equal(rentInput({ ...flat, got: { ...flat.got, built: { value: 1895, source: "owner", by: "Lindenhof Homes", date: "2026-12-31" } } }).built, 1895);
});
