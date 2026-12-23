// Review finding on the rent limit (slice CO-05): it is a limit on the rent. The listing's own monthly figure is
// the full cost, so it never rules a flat out against that limit. All figures are samples.
import test from "node:test";
import assert from "node:assert/strict";
import { rank, verdict } from "../js/decide.js";

const made = (id, monthly_eur, more = {}) => ({ id, ...more, facts: { monthly_eur: { value: monthly_eur } }, open: [] });

// BH-025
test("a flat with only a warm figure is not ruled out while a dearer flat stays", () => {
  const flats = [made("a", 1038, { rent: 800 }), made("b", 950)];
  const rows = rank(flats, { cost: 1 }, { rent: 900 });
  assert.deepEqual(rows.map((r) => [r.id, r.out]), [["b", false], ["a", false]]);
  assert.equal(verdict(flats, { cost: 1 }, { rent: 900 }).flat, "b");
});
