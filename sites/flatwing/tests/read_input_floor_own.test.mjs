// CB-R2: the guard against a shop's floor must not drop the floor of an honest English listing.
import test from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";

// Every case is compared at once, so a failure shows all the wordings that are not read.
const floors = (cases) => assert.deepEqual(cases.map(([text]) => [text, readInput(text).flat.floor]), cases);

// BH-034
test("a thing named earlier in the clause does not take the floor from a flat that is named too", () => {
  floors([
    ["Lovely 2-room flat with bike storage on the 3rd floor, 54 sqm", 3],
    ["Flat with parking on the 4th floor", 4],
    ["Flat close to shops on the 3rd floor", 3],
    ["2 rooms, 54 sqm, furnished on the 3rd floor", 3],
  ]);
});

// BH-034
test("a café on the ground floor and the flat on the 3rd floor in one sentence gives 3", () => {
  floors([["The building has a café on the ground floor and the flat is on the 3rd floor", 3]]);
});

// BH-034
test("a yoga studio on the ground floor is not a studio flat", () => {
  floors([["Yoga studio on the ground floor. Bright 2-room flat.", undefined]]);
});
