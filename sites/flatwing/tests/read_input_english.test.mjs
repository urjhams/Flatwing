// CO-07: judges read English, so an English listing is read too. German reading is pinned by the other files.
import test from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";

const flat = (text) => readInput(text).flat;
// Every case is compared at once, so a failure shows all the wordings that are not read.
const reads = (field, cases) => assert.deepEqual(cases.map(([text]) => [text, flat(text)[field]]), cases);

// BH-032
test("the floor in English words", () => {
  reads("floor", [
    ["Bright flat on the 5th floor.", 5],
    ["5th floor", 5],
    ["The flat is on the 3rd floor, 2 rooms.", 3],
    ["1st floor", 1],
    ["2nd floor, with balcony", 2],
    ["Ground floor flat with a small garden", 0],
    ["floor: 2", 2],
    ["Floor: 2\nRooms: 3", 2],
  ]);
});

// BH-032
test("'top floor of 5' gives the floors of the house and no floor of the flat", () => {
  const { floor, floors } = flat("Top floor of 5, very bright.");
  assert.deepEqual({ floor, floors }, { floor: undefined, floors: 5 });
});

// BH-032
test("'floor' in words about the building is not the floor of the flat", () => {
  reads("floor", [
    ["Floor heating in all 2 rooms", undefined],
    ["Underfloor heating, 2 rooms", undefined],
    ["Wooden floors, 3 rooms", undefined],
    ["Floor plan: 2 pages attached", undefined],
    ["See floor plan 1 below", undefined],
    ["Floor area: 72 sqm", undefined],
    ["Floor plan attached. Wooden floors. 4th floor.", 4],
  ]);
});

// BH-032
test("the cold rent in English words", () => {
  reads("rent", [
    ["cold rent 500 €", 500],
    ["Cold rent: 500 EUR", 500],
    ["rent (cold) 500", 500],
    ["500 € cold", 500],
    ["base rent 500 euros", 500],
  ]);
});

// BH-032
test("an English cold rent and warm rent each keep their own figure", () => {
  for (const text of ["Cold rent: 500 €\nWarm rent: 650 €", "Warm rent: 650 €\nCold rent: 500 €", "Base rent 500 euros\nWarm rent 650 euros"]) {
    const { rent, warm } = flat(text);
    assert.deepEqual({ rent, warm }, { rent: 500, warm: 650 }, JSON.stringify(text));
  }
});

// BH-032
test("the size in English words", () => {
  reads("size", [
    ["72 sqm", 72],
    ["Size: 72 m²", 72],
    ["72 square metres", 72],
    ["A flat of 72.5 sqm with 2 rooms", 72.5],
  ]);
});
