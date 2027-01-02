import test from "node:test";
import assert from "node:assert/strict";
import { heights } from "../../walls.js";
import { HOMES, boxOf, flatTurn, houseFrom, neighbours, sampleBoxes, sampleNoise, sampleRoofs, streetSide } from "../houses.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };
import { shot } from "../camera.js";
import { APPROVED, CITY, SCREEN, near, sameNumbers } from "./helpers.mjs";

test("the three samples stand where they stood in the prototype", () => {
  const { kreuzberg, karlshorst, marzahn } = HOMES;
  assert.deepEqual(kreuzberg, { id: "kreuzberg", hm: "kreuz", at: [2.05, -2.67], z: 8.6, street: [-0.4158, -0.9095], yaw: -0.45, top: 21, km: [392.82, 5817.94] });
  assert.deepEqual(karlshorst, { id: "karlshorst", hm: "karl", at: [2.4, 3.6], z: 7.4, street: [-0.61, -0.79], yaw: -0.8, top: 20, any: 12.2, n: 3, ghost: [17.6, 20.4], km: [400.27, 5815.35] });
  assert.deepEqual(marzahn, { id: "marzahn", hm: "marz", at: [-1.2, -1.4], z: 36.4, street: [0.113, -0.994], yaw: 0.5, top: 66, km: [401.35, 5822.37] });
});

test("the houses around a sample are the prototype's, and the same ones sink", () => {
  for (const [id, want] of Object.entries(APPROVED.around)) {
    const all = neighbours(HOMES[id]), sum = (f) => all.reduce((s, b) => s + f(b), 0);
    assert.equal(all.length, want.boxes, id);
    assert.equal(all.filter((b) => b.clear).length, want.sinking, id);
    near(sum((b) => b.dist), want.dist, "distances", 1e-3); near(sum((b) => b.w * b.d * b.h), want.volume, "volume", 1e-3);
    sameNumbers(all[0], want.first, id);
  }
});

test("the samples keep their roofs and their noise figures", () => {
  const facts = (hm) => { const roof = sampleRoofs(hm), z = roof.flat().map((p) => p[2]), db = sampleNoise(hm).map((p) => p[2]); return [roof.length, Math.min(...z), Math.max(...z), db.length, Math.min(...db), Math.max(...db)]; };
  assert.deepEqual(facts("kreuz"), [3, 18.75, 21.5, 21, 38.4, 59.5]);
  assert.deepEqual(facts("karl"), [2, 12.5, 18, 22, 34.7, 61.3]);
  assert.deepEqual(facts("marz"), [4, 55.25, 63.75, 46, 37.2, 58.1]);
});

test("every roof and every noise figure of a sample stands where it stood in the prototype", () => {
  for (const [id, want] of Object.entries(CITY.houses)) {
    assert.deepEqual(sampleRoofs(HOMES[id].hm), want.roofs, `roofs of ${id}`);
    assert.deepEqual(sampleNoise(HOMES[id].hm), want.noise, `noise of ${id}`);
  }
});

// an invented block, turned by 30 degrees, in the city's grid
const turn = (points, a, [e, n]) => points.map(([x, y]) => [e + x * Math.cos(a) - y * Math.sin(a), n + x * Math.sin(a) + y * Math.cos(a)]);
const block = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
const centre = [392000, 5820000], given = { id: "any", centre, outline: turn(block(20, 12), Math.PI / 6, centre), floors: 5, floor: 2, street: [0, -3] };

// changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
test("a footprint becomes a box along its walls, as high as its floors say", () => {
  const box = boxOf(turn(block(20, 12), Math.PI / 6, [40, -7]), 5);
  sameNumbers(box, { x: 40, y: -7, w: 20, d: 12, a: Math.PI / 6, h: 17.2 }, "box");
  assert.deepEqual(heights(5), { floor: 14, roof: 17.2 });
  const corner = boxOf([[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], 1);
  sameNumbers(corner, { x: 5, y: 5, w: 10, d: 10 }, "an L gets the box around it");
});

// BH-003
test("any other address has the same shape as a sample, in metres around itself", () => {
  const house = houseFrom({ ...given, around: [
    { outline: turn(block(10, 10), 0, [centre[0] + 50, centre[1] - 20]), floors: 4 },
    { outline: turn(block(3, 3), 0, [centre[0] + 60, centre[1]]), floors: null },
  ] });
  near(house.at[0], 0, "east"); near(house.at[1], 0, "north");
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([house.z, house.top, house.n, house.hm, house.any, house.street, house.km], [5.6, 17.2, 5, null, undefined, [0, -1], [392, 5820]]);
  assert.equal(house.around.length, 1, "a building without a number of floors is left out, not guessed");
  const [box] = neighbours(house);
  sameNumbers(box, { x: 50, y: -20, w: 10, d: 10, h: 14.4, dist: Math.hypot(50, 20) }, "neighbour");
  near(flatTurn(house, "bottom"), 0, "seen from its street");
  assert.ok(Object.values(shot("house", house, SCREEN.phone)).every(Number.isFinite));
});

test("a flat whose floor is unknown, or higher than the house, is not put on a floor: the whole house glows", () => {
  for (const floor of [undefined, null, 5, 9]) { const h = houseFrom({ ...given, floor }); assert.deepEqual([h.any, h.z], [17.2, 8.6], String(floor)); }
  assert.equal(houseFrom({ ...given, floor: 0 }).z, 0);
  assert.equal(houseFrom({ ...given, floor: 4 }).any, undefined);
});

// BH-008
test("the street is where the largest room has its windows, until somebody says otherwise", () => {
  const room = (m2, ...sides) => ({ m2, sides });
  assert.equal(streetSide({ rooms: [room(30), room(12, "left"), room(20, "top", "left")] }), "top");
  assert.equal(streetSide({ rooms: [room(30)] }), "bottom");
});

test("the sample flat is the prototype's, with sample furniture of its own", () => { // 16 things of the prototype until D-057: see furniture.test.mjs
  const { street, things, ...plan } = KREUZBERG_FLAT;
  assert.deepEqual(plan, plans.kreuz);
  assert.deepEqual([street, things.length], ["bottom", 25]);
});

test("without an outline or a number of floors there is no house, and no made-up height", () => {
  assert.equal(houseFrom({ ...given, floors: null }), null);
  assert.equal(houseFrom({ ...given, outline: null }), null);
  assert.equal(sampleBoxes("kreuz").length, 348);
});
