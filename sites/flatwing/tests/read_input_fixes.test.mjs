// Review findings on reading English listings (slice CO-07).
import test from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";

const flat = (text) => readInput(text).flat;
const money = (text) => { const { rent, warm } = flat(text); return { rent, warm }; };

// BH-032
test("an English rent written per month is read", () => {
  for (const text of [
    "Cold rent: 500 €/month", "Cold rent: 500 € / month", "Cold rent: 500 € per month", "The cold rent is 500 € per month",
    "Cold rent: €500 / month", "cold rent per month: 500 €",
  ]) assert.equal(flat(text).rent, 500, text);
  for (const text of [
    "cold rent 500 EUR per month, warm rent 650 EUR per month", "Cold rent 500 € / Warm rent 650 €",
    "Cold rent: 500 €/month\nWarm rent: 650 €/month",
  ]) assert.deepEqual(money(text), { rent: 500, warm: 650 }, text);
});

// BH-032
test("a price per square metre is still no rent", () => {
  for (const text of ["Cold rent: 12,50 €/m²", "Cold rent 14 € per sqm", "Cold rent: 15 €/sq m", "cold rent 13 € per square metre", "Cold rent 12 €/m2"]) {
    assert.equal(flat(text).rent, undefined, text);
  }
});

// BH-032
test("an English label and its figure on separate lines", () => {
  for (const text of [
    "Cold rent\n500 €\nWarm rent\n650 €",
    "Cold rent\n500 €\nAdditional costs\n150 €\nWarm rent\n650 €",
    "Cold rent:\n€500\nWarm rent:\n€650",
    "500 €\nCold rent\n650 €\nWarm rent",
    "Warm rent\n650 €\nCold rent\n500 €",
  ]) assert.deepEqual(money(text), { rent: 500, warm: 650 }, JSON.stringify(text));
  assert.deepEqual(money("Cold rent\n500 €"), { rent: 500, warm: undefined });
});

const floors = (cases) => assert.deepEqual(cases.map(([text]) => [text, flat(text).floor]), cases);

// BH-034
test("a floor that belongs to a shop or a laundry in the house is not the flat's floor", () => {
  floors([
    ["Shop on the ground floor. Bright 2-room flat, 72 sqm", undefined],
    ["Florist on the ground floor. Bright 2-room flat, 72 sqm", undefined],
    ["The ground floor has a bakery.", undefined],
    ["Ground floor shop, quiet house", undefined],
    ["Gym on the 1st floor, the flat is on the 4th floor", 4],
    ["Bakery on the ground floor of the house. The flat is on the fifth floor.", 5],
    ["Laundry room on the 1st floor. The flat is on the 5th floor.", 5],
    ["Supermarket on the ground floor, flat on the third floor", 3],
    ["Fourth floor, lift, shop on the ground floor", 4],
  ]);
});

// BH-032
test("the flat's floor is still read, in digits and in words", () => {
  floors([
    ["Third floor", 3],
    ["The flat is on the second floor.", 2],
    ["Bright flat with balcony on the 5th floor", 5],
    ["Sunny, quiet, on the 4th floor", 4],
    ["Located on the 2nd floor", 2],
    ["5th floor, with bike storage", 5],
    ["Ground floor flat next to a bakery", 0],
    ["Charming 3rd floor walk-up", 3],
  ]);
});
