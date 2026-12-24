// CF-23: ruling of the lead, 23 December, on SPEC.md section 3. Once a question is answered, a weaker or unclear
// later reply changes neither the answer nor the ranking, but it does not vanish: it is kept on the flat as
// apart: [{ fact, quote, source, by, date, label }], the same shape as for a fact with no question.
import test from "node:test";
import assert from "node:assert/strict";
import { rank } from "../js/decide.js";
import { FLATS } from "../js/flats.js";
import { LABELS } from "../js/ladder.js";
import { settle, undo } from "../js/settle.js";
import { takeAllPlans } from "../flows/plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const W = { quiet: 2, late: 2, commute: 1 };
const OWNER = "the owner, by message";
const start = () => ({ flats: structuredClone(FLATS), weights: { ...W } });
const flatOf = (state) => state.flats.find((f) => f.id === "karlshorst");
const give = (state, fact, value, source, by = source) => settle(state, { flat: "karlshorst", fact, value, source, by, date: "2026-12-23" });
const aside = (fact, quote, source, by = source) => ({ fact, quote, source, by, date: "2026-12-23", label: LABELS[source] });

function unmoved(after, before) {
  for (const part of ["got", "facts", "open"]) assert.deepEqual(flatOf(after)[part], flatOf(before)[part], part);
  assert.deepEqual(rank(after.flats, W), rank(before.flats, W));
}

// BH-012
test("a message that contradicts the company's site is kept apart, with source, by, date and label", () => {
  for (const [fact, first, later] of [["side", "yard", "street"], ["genuine", "no", "yes"], ["heating", "yes", "no"]]) {
    const before = give(start(), fact, first, "site", "Lindenhof Homes");
    const after = give(before, fact, later, "message", OWNER);
    assert.deepEqual(flatOf(after).apart, [aside(fact, later, "message", OWNER)], fact);
    unmoved(after, before);
  }
});

// BH-012
test("an unclear reply after an answered question is kept apart, whoever sends it", () => {
  for (const [held, source] of [["site", "message"], ["site", "site"], ["message", "message"], ["message", "site"]]) {
    const before = give(start(), "side", "street", held);
    const after = give(before, "side", "Rufen Sie mich an", source);
    assert.deepEqual(flatOf(after).apart, [aside("side", "Rufen Sie mich an", source)], held + " then " + source);
    unmoved(after, before);
  }
});

// BH-012
test("an empty reply, or one of spaces only, keeps nothing", () => {
  for (const fact of ["side", "pets"]) {
    const before = give(start(), fact, "yard", "site");
    for (const value of ["", "   ", " \n\t "]) {
      for (const source of ["message", "site"]) assert.equal(give(before, fact, value, source), before, fact + " " + source + " " + JSON.stringify(value));
    }
  }
});

// BH-018
test("Undo takes the kept quote away again, and the answer stays", () => {
  const before = give(start(), "side", "yard", "site");
  const after = give(before, "side", "street", "message", OWNER);
  assert.equal(flatOf(after).apart?.length, 1);
  assert.deepEqual(undo(after), before);
});

// BH-012
test("a second identical reply is not kept twice, a different one is kept next to it", () => {
  for (const fact of ["side", "pets"]) {
    const first = give(start(), fact, "yes", "site");
    const once = give(first, fact, "Rufen Sie mich an", "message", OWNER);
    const twice = give(once, fact, "Rufen Sie mich an", "message", OWNER);
    assert.deepEqual(flatOf(twice).apart, [aside(fact, "Rufen Sie mich an", "message", OWNER)], fact);
    const other = give(twice, fact, "Schreiben Sie mir", "message", OWNER);
    assert.deepEqual(flatOf(other).apart?.map((a) => a.quote), ["Rufen Sie mich an", "Schreiben Sie mir"], fact);
  }
});
