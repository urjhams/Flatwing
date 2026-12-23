// Review findings on settle() (slice CO-02). Added to settle.test.mjs, which stays as it was.
// An answer that settled its question gives way only to a clear answer from a place trusted at least as much:
// site, then card, then message, then listing. A number is the figure of the one fact a question is about.
import test from "node:test";
import assert from "node:assert/strict";
import { questions, rank } from "../js/decide.js";
import { FLATS } from "../js/flats.js";
import { settle, undo } from "../js/settle.js";

const W = { quiet: 2, late: 2, commute: 1 };
const start = () => ({ flats: structuredClone(FLATS), weights: { ...W } });
const flatOf = (state, id = "karlshorst") => state.flats.find((f) => f.id === id);
const stillOpen = (state) => flatOf(state).open.map((q) => q.id);
const answers = (state) => { const { got, facts, open } = flatOf(state); return { got, facts, open }; };
const out = (state) => rank(state.flats, W).find((r) => r.id === "karlshorst").out;
const give = (state, fact, value, source, by = source) => settle(state, { flat: "karlshorst", fact, value, source, by, date: "2026-12-23" });

// BH-030
test("a yes by message or card leaves \"Really on offer?\" open and unanswered for the ranking", () => {
  for (const source of ["message", "card"]) {
    const after = give(start(), "genuine", "yes", source);
    assert.equal(flatOf(after).facts.genuine, undefined, source);
    assert.ok(stillOpen(after).includes("genuine"), source);
    assert.ok(questions(after.flats, W).some((q) => q.flat === "karlshorst" && q.asks.includes("genuine")), source);
  }
});

// BH-011
test("a pasted no corrected to yes takes the flat back, and the question is open again", () => {
  const no = give(start(), "genuine", "no", "message");
  assert.equal(out(no), true);
  const yes = give(no, "genuine", "yes", "message");
  assert.equal(flatOf(yes).got.genuine.value, "yes");
  assert.match(flatOf(yes).got.genuine.note, /claim/);
  assert.equal(flatOf(yes).facts.genuine, undefined);
  assert.equal(out(yes), false);
  assert.ok(stillOpen(yes).includes("genuine"));
  assert.deepEqual(undo(yes), no);
  assert.equal(out(give(yes, "genuine", "no", "message")), true);
});

// BH-030
test("a weaker answer never replaces what the company's site or a card settled", () => {
  for (const [strong, weak] of [["site", "message"], ["site", "card"], ["card", "message"], ["message", "listing"]]) {
    // ruling of the lead, 23 December: the reply is kept apart, the answer and the ranking do not move
    const first = give(start(), "genuine", "no", strong);
    for (const value of ["yes", "no"]) assert.deepEqual(answers(give(first, "genuine", value, weak)), answers(first), strong + " then " + weak);
    const side = give(start(), "side", "yard", strong);
    assert.deepEqual(answers(give(side, "side", "street", weak)), answers(side), strong + " then " + weak);
  }
});

// BH-012
test("a reply that is not clear changes nothing once the question is answered", () => {
  // ruling of the lead, 23 December: the reply is kept apart, the answer and the ranking do not move
  for (const source of ["site", "message"]) {
    const first = give(start(), "side", "street", "site");
    assert.deepEqual(answers(give(first, "side", "Rufen Sie mich an", source)), answers(first), source);
  }
  const no = give(start(), "genuine", "no", "message");
  assert.deepEqual(answers(give(no, "genuine", "Rufen Sie mich an", "message")), answers(no));
});

test("an answer from a place trusted as much or more still corrects the first one", () => {
  const first = give(start(), "side", "street", "message");
  for (const source of ["message", "card", "site"]) assert.equal(flatOf(give(first, "side", "yard", source)).facts.night_db.value, 36, source);
});

// BH-011
test("a yes about the heating by message or card settles it, with no claim note", () => {
  for (const source of ["message", "card"]) {
    const after = give(start(), "heating", "yes", source);
    assert.equal(flatOf(after).facts.heating.value, true, source);
    assert.equal(flatOf(after).got.heating.note, undefined, source);
    assert.ok(!stillOpen(after).includes("heating"), source);
  }
});

const noRent = () => {
  const state = start();
  const flat = flatOf(state);
  delete flat.facts.monthly_eur;
  flat.open.unshift({ id: "rent", owner: "you", options: [{ id: "low", says: "the rent is low", sets: { monthly_eur: 650 } }, { id: "high", says: "the rent is high", sets: { monthly_eur: 1600 } }] });
  return state;
};

// BH-011
test("a figure answers the one fact of its question", () => {
  const after = give(noRent(), "rent", 780, "message");
  assert.equal(flatOf(after).facts.monthly_eur.value, 780);
  assert.ok(!stillOpen(after).includes("rent"));
  assert.equal(flatOf(after).got.rent.quote, undefined);
  assert.equal(flatOf(give(after, "rent", 810, "message")).facts.monthly_eur.value, 810);
});

test("a number that is no figure, or a number as text, stays a quote", () => {
  for (const [fact, value] of [["rent", "780"], ["rent", -1], ["rent", NaN], ["side", 2], ["genuine", 1]]) {
    const before = noRent();
    const after = give(before, fact, value, "message");
    assert.deepEqual(flatOf(after).facts, flatOf(before).facts, fact + " " + value);
    assert.deepEqual(stillOpen(after), stillOpen(before), fact + " " + value);
  }
});
