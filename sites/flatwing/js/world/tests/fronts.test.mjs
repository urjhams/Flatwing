import test from "node:test";
import assert from "node:assert/strict";
import { HOMES, houseFrom, neighbours } from "../houses.js";
import { PANES, frameOf, isMissingFloor, roofsOf, shadeOf, signHeight, stand, windowsOf } from "../fronts.js";
import { CITY, near, sameNumbers } from "./helpers.mjs";
import { mark } from "./mark.mjs";

const same = (rows, want, what) => { const got = mark(rows); assert.equal(got.count, want.count, what); near(got.sum, want.sum, what, 1e-3); };
const block = { id: "any", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6], [-10, -6]], floors: 5, floor: 2 };

for (const [id, want] of Object.entries(CITY.houses)) {
  test(`houses, windows and lights are the prototype's: ${id}`, () => {
    const boxes = neighbours(HOMES[id]), panes = boxes.flatMap((b) => windowsOf(b).map((w) => ({ w, b })));
    same(boxes.map((b) => [b.x, 0, -b.y, b.a, b.w, b.h, b.d, b.dist, +b.clear, b.h, ...shadeOf(b.i)]), want.boxes, "boxes");
    same(panes.map(({ w: [x, y, a, up], b }) => [x, 0, -y, a, b.dist, +b.clear, up]), want.windows, "windows");
    PANES.forEach((colour, i) => same(panes.flatMap(({ w }, k) => (w[4] === i ? [[k + 1]] : [])), want.lit[colour], colour));
  });
  test(`walls and lines of the flat's own house are the prototype's: ${id}`, () => {
    const { walls, lines } = frameOf(roofsOf(HOMES[id]), HOMES[id].n);
    same(walls, want.walls, "walls"); same(lines, want.lines, "lines");
  });
}

test("one step of the build is one house: the largest block of the samples has 1,012 of the 28,982 windows", () => {
  const most = Math.max(...Object.values(HOMES).flatMap((house) => neighbours(house).map((box) => windowsOf(box).length)));
  assert.equal(most, 1012);
});

test("a thing on the ground is turned against the clock, as large as asked, and north is away from the viewer", () => {
  const m = new Float32Array(32);
  stand(m, 1, 5, 7, Math.PI / 2, [2, 3, 4]);
  assert.deepEqual([...m.slice(0, 16)], Array(16).fill(0));
  const at = (x, y, z) => [0, 1, 2].map((r) => m[16 + r] * x + m[20 + r] * y + m[24 + r] * z + m[28 + r]);
  sameNumbers(at(0, 0, 0), [5, 0, -7], "middle"); sameNumbers(at(1, 1, 0), [5, 3, -9], "its width runs to the north", 1e-5);
});

// BH-003
test("any other house gets one flat roof and a line for every floor", () => {
  const house = houseFrom(block), roofs = roofsOf(house), { walls, lines } = frameOf(roofs, house.n);
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual(roofs, [[[-10, -6, 17.2], [10, -6, 17.2], [10, 6, 17.2], [-10, 6, 17.2]]], "the outline is closed once");
  assert.equal(walls.length, 4 * 6);
  assert.equal(lines.length, 4 * (4 + 2 * 4), "four lines between five floors on each wall");
});

// BH-034
test("a floor the city does not know floats on top of the house, in the sample as high as in the approved picture", () => {
  assert.deepEqual(signHeight(HOMES.karlshorst), [17.6, 20.4]);
  sameNumbers(signHeight({ ...HOMES.karlshorst, ghost: undefined }), [17.6, 20.4], "the rule gives the same");
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  sameNumbers(signHeight(houseFrom(block)), [16.8, 19.6], "any house");
});

// BH-034
test("the 5th floor is missing in a house with 3 or 5 floors, not in one with 6, and never without both numbers", () => {
  assert.deepEqual([3, 5, 6].map((register) => isMissingFloor({ listed: 5, register })), [true, true, false]);
  for (const facts of [undefined, null, {}, { listed: 5 }, { register: 3 }, { listed: null, register: 3 }]) assert.equal(isMissingFloor(facts), false);
});
