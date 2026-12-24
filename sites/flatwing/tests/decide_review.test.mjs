// Review findings on the ranking (slice CO-05): the rent limit reads an answered rent too, and there is no win
// while any combination of open answers can still put another flat first (SPEC sections 1 and 5).
// All figures in made-up flats are samples.
import test from "node:test";
import assert from "node:assert/strict";
import { questions, rank, settle, verdict } from "../js/decide.js";
import { FLATS } from "../js/flats.js";
import { takeAllPlans } from "../flows/plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const made = (id, facts, open = [], more = {}) => ({ id, ...more, facts: Object.fromEntries(Object.entries(facts).map(([k, value]) => [k, { value }])), open });
const rentQuestion = { id: "rent", owner: "you", options: [{ id: "low", says: "the rent is low", sets: { monthly_eur: 650 } }, { id: "high", says: "the rent is high", sets: { monthly_eur: 1600 } }] };
const out = (flats, weights, limits, id) => rank(flats, weights, limits).find((r) => r.id === id).out;
const noRent = () => [made("a", { commute_min: 10 }, [rentQuestion]), made("b", { commute_min: 30 }, [], { rent: 600 })];

// BH-025
test("an open rent that can take the first flat over the limit is asked, and there is no win yet", () => {
  const flats = noRent();
  assert.deepEqual(verdict(flats, { commute: 1 }, { rent: 900 }), { done: false });
  const [q] = questions(flats, { commute: 1 }, { rent: 900 });
  assert.deepEqual([q?.flat, q?.asks], ["a", ["rent"]]);
});

test("a rent learned through an answer counts against the limit", () => {
  const dear = settle(noRent(), "a", { rent: "high" });
  assert.equal(out(dear, { commute: 1 }, { rent: 900 }, "a"), true);
  assert.equal(verdict(dear, { commute: 1 }, { rent: 900 }).flat, "b");
  const cheap = settle(noRent(), "a", { rent: "low" });
  assert.equal(out(cheap, { commute: 1 }, { rent: 900 }, "a"), false);
});

// BH-025
test("an open rent that no answer takes over the limit is still named as something to check", () => {
  const end = verdict(noRent(), { commute: 1 }, { rent: 2000 });
  assert.equal(end.flat, "a");
  assert.deepEqual(end.check.map((c) => c.about), ["rent"]);
  assert.deepEqual(verdict(noRent(), { commute: 1 }).check, [], "with no limit the rent does not matter for the commute");
});

/** The three samples with "genuine" and "heating" answered, so only the bedroom side is open. */
const sidesOpen = () => FLATS.reduce((flats, f) => settle(flats, f.id, { genuine: "yes", heating: "yes" }), FLATS);

// BH-025
test("there is no win while answers about two flats together can put another flat first", () => {
  const w = { quiet: 1, commute: 2 };
  const flats = sidesOpen();
  const worst = settle(settle(flats, "kreuzberg", { side: "street" }), "karlshorst", { side: "yard" });
  assert.equal(rank(flats, w)[0].id, "kreuzberg");
  assert.equal(rank(worst, w)[0].id, "karlshorst");
  assert.deepEqual(verdict(flats, w), { done: false });
  const asked = questions(flats, w);
  assert.deepEqual(asked.map((q) => q.flat).slice(0, 2), ["kreuzberg", "karlshorst"]);
  for (const q of asked) assert.ok(q.changes.length && q.changes.every((c) => c.first !== "kreuzberg"), q.flat);
});

// BH-025
test("over many weights a win holds for every combination of the open answers, and without one there is a question", () => {
  const combos = FLATS.reduce((all, f) => all.flatMap((flats) => ["yard", "street"].map((side) => settle(flats, f.id, { side }))), [sidesOpen()]);
  const names = ["quiet", "sun", "commute", "cost", "late"];
  const wrong = [];
  for (let n = 1; n < 3 ** names.length; n++) {
    const w = Object.fromEntries(names.map((name, i) => [name, Math.floor(n / 3 ** i) % 3]));
    const end = verdict(sidesOpen(), w);
    const firsts = new Set(combos.map((flats) => rank(flats, w)[0].id));
    if (end.done !== (firsts.size === 1) || (!end.done && !questions(sidesOpen(), w).length)) wrong.push(JSON.stringify(w));
  }
  assert.deepEqual(wrong, []);
});
