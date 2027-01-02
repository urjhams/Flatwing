// Faults of the walk of the served preview, on invented data.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupAddress } from "../js/berlin.js";
import { compare } from "../js/compare.js";
import { addText, createState } from "../js/ui/store.js";

const AWAY = "This flat is in Potsdam. I only know Berlin.";

test("a pasted address of another town is answered as a file of it is (BH-383)", async () => {
  for (const text of [
    "Beispielweg 12, 14482 Potsdam",
    "Beispielweg 12, Babelsberg, 14482 Potsdam",
    "Beispielweg 12, Babelsberg, 14482 Potsdam\nKaltmiete: 700 €",
  ]) {
    assert.equal(addText(createState(), text).notice, AWAY, text);
    assert.equal((await lookupAddress(text, () => assert.fail("asked the register"))).reason, AWAY, text);
  }
});

test("compare: a flat over the rent limit keeps its figures, and one flat alone within it is said", () => {
  const flat = (id, rent, monthly_eur, commute_min) => ({ id, rent, facts: { monthly_eur: { value: monthly_eur }, commute_min: { value: commute_min } }, open: [] });
  const { side, overLimit } = compare([flat("a", 700, 900, 20), flat("b", 1500, 1800, 10)], { wants: { cost: 1, commute: 1 }, limit: 1000 });
  assert.deepEqual(overLimit.rows.map(({ fact, of }) => [fact, of.a?.best, of.b?.best]), [["monthly_eur", 900, 1800], ["commute_min", 20, 10]]);
  assert.deepEqual([overLimit.ids, overLimit.only, side.first], [["b"], "a", null]);
});
