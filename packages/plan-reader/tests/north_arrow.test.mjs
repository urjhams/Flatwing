import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPng } from "./png.mjs";
import { readPlan } from "../read_plan.js";
import { toFlat } from "../to_flat.js";

// The north arrow (a circle with a black needle) stands under the plan, outside the flat. It is not a wall.
const truth = JSON.parse(readFileSync(new URL("../fixtures/plans/truth.json", import.meta.url), "utf8"));
// Places are read off the drawings, in picture pixels: [left, top, right, bottom].
// Both scale bars show 5 m as 300 pixels, so the drawings have 60 pixels to the metre.
const PLANS = [
  { name: "1-five-rooms", arrow: [112, 640, 178, 705], house: [72, 78, 708, 594] },
  { name: "3-balcony", arrow: [112, 778, 178, 843], house: [72, 78, 588, 750] },
];

for (const { name, arrow: [x0, y0, x1, y1], house } of PLANS) {
  const image = readPng(new URL(`../fixtures/plans/${name}.png`, import.meta.url));

  test(`${name}: no wall ink is counted where the north arrow is`, () => {
    const { wall, rects, w, turn } = readPlan(image);
    assert.equal(turn, 0, "a clean scan is not turned, so the places above hold");
    let ink = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ink += wall[y * w + x];
    assert.equal(ink, 0, `${ink} wall pixels at the north arrow`);
    assert.deepEqual(rects.filter((r) => r[0] <= x1 && r[2] >= x0 && r[1] <= y1 && r[3] >= y0), [], "walls at the north arrow");
  });

  test(`${name}: the flat has no wall at the north arrow and its rooms stay right`, () => {
    const flat = toFlat(image, truth[name].size), { ppm, cx, cy } = flat.px;
    const at = flat.walls.map(([a, b, c, d]) => [a * ppm + cx, b * ppm + cy, c * ppm + cx, d * ppm + cy]);
    assert.deepEqual(at.filter((r) => r[0] < x1 && r[2] > x0 && r[1] < y1 && r[3] > y0), [], "walls at the north arrow");
    // the size of the flat ends at its outer walls
    for (const [got, want] of [[flat.w, (house[2] - house[0]) / 60], [flat.d, (house[3] - house[1]) / 60]]) assert.ok(Math.abs(got - want) < 0.2, `${got} m against ${want} m`);
    const got = flat.rooms.map((r) => r.m2).sort((a, b) => b - a), want = truth[name].rooms;
    assert.equal(got.length, want.length, `rooms ${got}`);
    want.forEach((v, i) => assert.ok(Math.abs(got[i] - v) <= v * 0.03, `rooms ${got} against ${want}`));
  });
}
