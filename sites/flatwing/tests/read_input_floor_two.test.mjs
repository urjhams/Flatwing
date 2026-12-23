// Review of CB-R2: the flat's own floor and a thing's floor in one listing. The thing's floor must never be taken for the
// flat's, and it must not leave a stated floor open. The texts are invented.
import test from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";

const floors = (cases) => assert.deepEqual(cases.map(([text]) => [text, readInput(text).flat.floor]), cases);

// BH-034
test("the flat's floor holds when a thing on another floor follows in the same clause", () => {
  floors([
    ["2-room flat on the 3rd floor with bike storage on the 1st floor", 3],
    ["Apartment on the 4th floor with parking on the first floor, 60 sqm", 4],
    ["Lovely 3rd floor flat with bike storage on the 1st floor, 54 sqm", 3],
    ["The flat is on the 2nd floor with a storage room on the 5th floor", 2],
    ["Bright 2-room flat on the 3rd floor with parking on the 1st floor", 3],
  ]);
});

// BH-034
test("a storage room in a later sentence does not move the flat", () => {
  floors([
    ["Bright 2-room flat, 54 sqm, 4th floor. It comes with a storage room on the 6th floor.", 4],
    ["4th floor. The flat comes with storage on the 1st floor.", 4],
  ]);
});

// BH-034
test("words about the ground floor do not outrank the floor named with the flat", () => {
  floors([
    ["Flat with parking on the 4th floor. Large cellar, ground floor access", 4],
    ["Ground floor. The flat comes with storage on the 1st floor.", 0],
  ]);
});

// BH-034
test("a state-of-the-art studio is a studio flat, not an art studio", () => {
  floors([
    ["State-of-the-art studio on the 4th floor, 32 sqm", 4],
    ["We rent a state-of-the-art studio on the 2nd floor. Cold rent 700 EUR", 2],
    ["Modern state-of-the-art studio apartment on the 4th floor, 32 sqm", 4],
    ["State of the art studio on the 4th floor", 4],
    ["The art studio on the 1st floor is open to all. 2-room flat.", undefined],
  ]);
});

// BH-034
test("the floor of a gym or a laundry that something is next to is not the flat's floor", () => {
  floors([
    ["2-room flat, 54 sqm. There is a common room next to the gym on the 6th floor.", undefined],
    ["2-room flat, 54 sqm. The apartment is close to a gym on the 1st floor.", undefined],
    ["Flat on the 3rd floor. It has a guest room next to the laundry on the 5th floor.", 3],
    ["Your room is near the office on the 2nd floor.", undefined],
  ]);
});
