// Review findings on settle(): a clear answer gives way only to a clear one (BH-012). This holds for a fact
// with no question of its own, and for "Really on offer?" while the yes is still only a claim.
import test from "node:test";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { settle, undo } from "../js/settle.js";

const start = () => ({ flats: structuredClone(FLATS) });
const flatOf = (state) => state.flats.find((f) => f.id === "karlshorst");
const give = (state, fact, value, source) => settle(state, { flat: "karlshorst", fact, value, source, by: source, date: "2026-12-23" });
const keptApart = (state, value, source) => flatOf(state).apart?.some((a) => a.quote === value && a.source === source);

// BH-012
for (const [fact, first, later] of [["pets", "yes", "Rufen Sie mich an"], ["pets", "no", "Please ask us"], ["viewings", "2027-01-08", "call me"], ["floor", 3, "Ganz oben, 5. Stock"]]) {
  test(`${fact}: "${later}" does not replace a clear answer, whoever sends it, and is kept as a quote`, () => {
    for (const [held, source] of [["message", "message"], ["card", "card"], ["site", "site"], ["message", "site"]]) {
      const before = give(start(), fact, first, held);
      const after = give(before, fact, later, source);
      assert.deepEqual(flatOf(after).got[fact], flatOf(before).got[fact], `${held} then ${source}`);
      assert.ok(keptApart(after, later, source), `${held} then ${source}: dropped`);
      assert.deepEqual(undo(after), before);
    }
  });
}

test("a clear answer replaces a reply that was not clear", () => {
  const vague = give(start(), "viewings", "Rufen Sie mich an", "message");
  assert.equal(flatOf(give(vague, "viewings", "Sat 10:00", "message")).got.viewings.value, "Sat 10:00");
  const other = give(start(), "viewings", "Sat 10:00", "site");
  assert.equal(flatOf(give(other, "viewings", "10.01.2027", "site")).got.viewings.value, "10.01.2027");
});

// BH-012, BH-030
test("a claim that a flat is on offer is not replaced by an unclear reply or by a weaker yes", () => {
  for (const [value, source] of [["call me", "message"], ["call me", "card"], ["yes", "message"]]) {
    const before = give(start(), "genuine", "yes", "card");
    const after = give(before, "genuine", value, source);
    assert.deepEqual(flatOf(after).got.genuine, flatOf(before).got.genuine, `${value} by ${source}`);
    assert.ok(keptApart(after, value, source), `${value} by ${source}: dropped`);
    assert.deepEqual(flatOf(after).facts, flatOf(before).facts);
    assert.deepEqual(flatOf(after).open, flatOf(before).open);
  }
});

// BH-011
test("a clear no to a claim still counts, and so does a stronger yes", () => {
  const claim = give(start(), "genuine", "yes", "card");
  assert.equal(flatOf(give(claim, "genuine", "no", "message")).facts.genuine.value, false);
  assert.equal(flatOf(give(claim, "genuine", "yes", "site")).got.genuine.source, "site");
  const vague = give(start(), "side", "call me", "site");
  assert.equal(flatOf(give(vague, "side", "yard", "message")).got.side.value, "yard");
});
