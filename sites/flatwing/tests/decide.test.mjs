import test from "node:test";
import assert from "node:assert/strict";
import { DEMANDS, questions, rank, rate, settle, utility } from "../js/decide.js";
import { FLATS, monthly } from "../js/flats.js";
import { takeAllPlans } from "../flows/plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const W = { quiet: 2, late: 2, commute: 1 };

test("utility is 1 at good, 0 at bad and never leaves 0 to 1", () => {
  const p = DEMANDS.quiet.parts[0];
  assert.deepEqual([38, 60, 20, 90].map((v) => utility(p, v)), [1, 0, 1, 0]);
  assert.equal(utility({ good: 8, bad: 0 }, 4), 0.5);
});

test("an open question gives a range, an answered one gives a point", () => {
  const before = rate(FLATS[0], W);
  assert.ok(before.high - before.low > 35);
  const after = rate(settle(FLATS, "kreuzberg", { side: "yard" })[0], W);
  assert.equal(after.low, after.high);
  assert.ok(Math.abs(after.high - before.high) < 1e-9);
});

test("one answer settles noise and sun together, so wanting both narrows the range", () => {
  const [yard] = settle(FLATS, "kreuzberg", { side: "yard" }, "x");
  assert.deepEqual([yard.facts.night_db.value, yard.facts.sun_h.value, yard.facts.sun_h.by], [39, 0.4, "x"]);
  const both = rate(FLATS[0], { quiet: 2, sun: 2 });
  assert.ok(both.high - both.low < 5);
});

test("different demands put a different flat first", () => {
  const first = (w) => rank(FLATS, w)[0].id;
  assert.equal(first({ commute: 2 }), "kreuzberg");
  assert.equal(first({ cost: 2 }), "marzahn");
  assert.equal(first(W), "karlshorst");
});

test("a flat that a gate rules out goes last and is never asked about again", () => {
  const after = settle(FLATS, "karlshorst", { genuine: "no" });
  assert.equal(rank(after, W).at(-1).id, "karlshorst");
  assert.ok(questions(after, W).every((q) => q.flat !== "karlshorst"));
});

test("the first question is about the first place, genuine before the rest, and names what would change", () => {
  const [q] = questions(FLATS, W);
  assert.deepEqual([q.flat, q.owner], ["karlshorst", "manager"]);
  assert.ok(q.asks.includes("genuine"));
  for (const c of q.changes) assert.notEqual(c.first, "karlshorst");
  assert.equal(questions(settle(FLATS, "karlshorst", { genuine: "no" }), W)[0].owner, "manager");
});

test("what the visitor can look up alone comes before asking anyone", () => {
  const open = [{ id: "rent", owner: "you", options: [{ id: "low", says: "a", sets: { monthly_eur: 650 } }, { id: "high", says: "b", sets: { monthly_eur: 1600 } }] }, ...FLATS[2].open];
  const pin = { ...FLATS[2], id: "pin", facts: { ...FLATS[2].facts, monthly_eur: undefined }, open };
  delete pin.facts.monthly_eur;
  assert.equal(questions([pin, FLATS[0]], { cost: 2, quiet: 1 })[0].owner, "you");
});

test("asking always ends", () => {
  let flats = FLATS;
  let steps = 0;
  for (let q = questions(flats, W)[0]; q; q = questions(flats, W)[0]) {
    flats = settle(flats, q.flat, Object.fromEntries(q.asks.map((id) => [id, flats.find((f) => f.id === q.flat).open.find((o) => o.id === id).options[0].id])));
    assert.ok(++steps <= 6);
  }
});

test("a fact with no figure is left out, never guessed", () => {
  const { school_m, ...facts } = FLATS[1].facts;
  const r = rate({ ...FLATS[1], facts }, { child: 1 });
  assert.equal(r.low, (5 / 8) * 100);
});

test("settle refuses a question it does not know and leaves the input alone", () => {
  assert.throws(() => settle(FLATS, "marzahn", { pool: "yes" }));
  assert.throws(() => settle(FLATS, "marzahn", { side: "north" }));
  assert.equal(FLATS[2].open.length, 3);
});

test("monthly cost adds service charges and heating to the rent", () => {
  assert.equal(monthly(690, 72, "gas"), 928);
  assert.equal(monthly(450, 72, "district"), 700);
});
