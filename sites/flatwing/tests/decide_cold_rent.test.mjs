// Slice CC-1: with a rent limit, a flat whose cold rent nobody knows is not ruled out, but there is no
// "Go and see it" that stays silent about it: the cold rent is named as the thing to ask. A full monthly
// figure is not the cold rent. All figures are samples.
import test from "node:test";
import assert from "node:assert/strict";
import { rank, verdict } from "../js/decide.js";

const made = (id, monthly_eur, night_db, more = {}) => ({ id, ...more, facts: { monthly_eur: { value: monthly_eur }, night_db: { value: night_db } }, open: [] });
const a = () => made("a", 1038, 50, { rent: 800 });
const e = () => made("e", 2400, 40);
const WEIGHTS = { quiet: 1 };

const asksColdRent = (end) => {
  const entry = end.check.find((c) => c.about === "rent");
  assert.ok(entry, `check does not name the rent: ${JSON.stringify(end.check)}`);
  assert.match(entry.says, /cold rent/i);
  assert.ok(!entry.says.includes(String.fromCharCode(8212)));
};

// BH-025
test("a winner whose cold rent is unknown is not presented as within the rent limit", () => {
  const rows = rank([a(), e()], WEIGHTS, { rent: 900 });
  assert.deepEqual(rows.map((r) => [r.id, r.out]), [["e", false], ["a", false]]);
  const end = verdict([a(), e()], WEIGHTS, { rent: 900 });
  assert.deepEqual([end.done, end.flat], [true, "e"]);
  asksColdRent(end);
});

// BH-025
test("a winner with only a warm figure under the limit still has its cold rent to ask", () => {
  const end = verdict([made("b", 850, 40)], WEIGHTS, { rent: 900 });
  assert.deepEqual([end.done, end.flat], [true, "b"]);
  asksColdRent(end);
});

// BH-025
test("there is nothing to ask about the rent when the cold rent is known or no limit is set", () => {
  assert.deepEqual(verdict([a()], WEIGHTS, { rent: 900 }).check, []);
  assert.deepEqual(verdict([a(), e()], WEIGHTS).check, []);
  const over = verdict([made("c", 1100, 38, { rent: 950 }), a()], WEIGHTS, { rent: 900 });
  assert.deepEqual([over.flat, over.check], ["a", []]);
});
