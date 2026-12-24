// CF-19: what a company publishes for all its flats says so, also after it went through settle(), the only
// way into the page's state. And it never answers "Really on offer?" for one flat.
import test from "node:test";
import assert from "node:assert/strict";
import { rank } from "../js/decide.js";
import { FLATS } from "../js/flats.js";
import { climb, LABELS } from "../js/ladder.js";
import { settle, undo } from "../js/settle.js";
import { takeAllPlans } from "../flows/plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const NOTE = "Lindenhof Homes says this on its site, not about this flat number.";
const W = { quiet: 2, late: 2, commute: 1 };
const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const start = () => ({ flats: structuredClone(FLATS), weights: { ...W } });
const flatOf = (state) => state.flats.find((f) => f.id === "karlshorst");
const context = (published = {}) => ({ owners: OWNERS, listing: "Vermietung durch Lindenhof Homes.", published });

/** What the company publishes for all its flats, taken up the ladder and put into the state. */
async function take(state, fact, value) {
  const published = { "lindenhof.example": { [fact]: { value, date: "2026-12-18" } } };
  const { answer } = await climb(flatOf(state), fact, context(published));
  assert.equal(answer?.note, NOTE);
  return settle(state, { flat: "karlshorst", fact, ...answer });
}

// BH-009: "pets" has no question of its own, "side" has one.
for (const [fact, value] of [["pets", "yes"], ["side", "yard"]]) {
  test(`${fact}: the note "not about this flat number" stays through settle() and on the next look`, async () => {
    const after = await take(start(), fact, value);
    const expected = { value, source: "site", by: "Lindenhof Homes", date: "2026-12-18", label: LABELS.site, note: NOTE };
    assert.partialDeepStrictEqual(flatOf(after).got[fact], expected);
    const again = await climb(flatOf(after), fact, context());
    assert.partialDeepStrictEqual(again.answer, expected);
  });
}

// BH-018
test("the note is still there after undo takes a later answer away, and undo removes it with its answer", async () => {
  const first = await take(start(), "pets", "yes");
  const second = settle(first, { flat: "karlshorst", fact: "pets", value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-23" });
  assert.equal(flatOf(second).got.pets.note, undefined, "an answer about this flat must not keep the old note");
  assert.equal(flatOf(undo(second)).got.pets.note, NOTE);
  assert.deepEqual(undo(undo(second)), start());
});

// BH-030
for (const value of ["yes", "no"]) {
  test(`a "${value}" published for all flats never answers "Really on offer?", also through settle()`, () => {
    const before = start();
    const after = settle(before, { flat: "karlshorst", fact: "genuine", value, source: "site", by: "Lindenhof Homes", date: "2026-12-18", note: NOTE });
    assert.equal(flatOf(after).facts.genuine, undefined);
    assert.ok(flatOf(after).open.some((q) => q.id === "genuine"), "the question must stay open");
    assert.deepEqual(rank(after.flats, W), rank(before.flats, W));
    const got = flatOf(after).got?.genuine;
    if (got) assert.equal(got.note, NOTE);
  });
}
