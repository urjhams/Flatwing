// A tall slab added by its address: which outline stands for it, which neighbour sinks before it, and where it is in the
// picture. The slab is invented, with the sizes of a usual one: 70 m long, 11 floors, one stairwell part 2 floors higher.
import test from "node:test";
import assert from "node:assert/strict";
import { eyeOf, screenOf, shot } from "../camera.js";
import { houseFrom, neighbours, widen } from "../houses.js";
import { sift } from "../near.js";
import { sunHours } from "../../sun.js";
import { ANSWERS, HOUSES } from "./answers.mjs";
import { T, openPage, openWorld } from "./stage.mjs";

const LIMIT = { timeout: 20_000 };
const AT = [392000, 5820000];
const box = (x, y, w, d) => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2], [x - w / 2, y - d / 2]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const building = (outline, aog, bezgfk = "Wohnhaus") => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [outline] }, properties: { aog, bezgfk } });
const read = (features, at = AT) => { const found = {}; for (const step of sift(features, at, found)) step(); return found; };

const SLAB = box(20, 5.7, 70, 11.5), RAISED = box(0, 5.7, 12, 11.5), BEFORE = box(20, -42.3, 70, 12);
const slabWith = (partFloors, floors = 11) => read([building(SLAB, floors), building(RAISED, partFloors, null), building(BEFORE, 11)]);

// BH-003
test("a slab with a slightly higher part stands as the slab", () => {
  const { floors, ground } = slabWith(13);
  assert.equal(floors, 13, "the listing check still counts the highest floor");
  assert.equal(ground.floors, 11);
  assert.equal(ground.outline, SLAB);
  assert.deepEqual(ground.around.map((b) => b.outline), [BEFORE], "the slab is not its own neighbour");
});

// BH-003
test("a part stands for its house from one and a half times the floors on, or when the house has no number", () => {
  assert.equal(slabWith(15, 10).ground.outline, RAISED);
  assert.equal(slabWith(14, 10).ground.outline, SLAB);
  const unknown = slabWith(13, null);
  assert.deepEqual([unknown.ground.outline, unknown.ground.floors], [RAISED, 13]);
});

test("the sun of such a slab is worked out for the slab: its middle floor, not that of the raised part", () => {
  assert.equal(sunHours(slabWith(13).ground).floor, 5);
});

test("a flat above the slab's own floors lets the whole house glow, one below has its storey", () => {
  const house = (floor) => houseFrom({ ...slabWith(13).ground, id: "s", floor });
  assert.deepEqual([house(10).z, house(10).any], [30, undefined]);
  assert.equal(house(12).any, 33);
});
