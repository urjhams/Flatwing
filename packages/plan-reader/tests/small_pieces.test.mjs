import test from "node:test";
import assert from "node:assert/strict";
import { readPng } from "./png.mjs";
import { readPlan } from "../read_plan.js";
import { toFlat } from "../to_flat.js";

// A small piece apart from the flat, such as the needle of a north arrow, is no wall, whichever way it points.
// A small corner of the flat between two windows is one.
const plan = (name) => readPng(new URL(`../fixtures/plans/${name}.png`, import.meta.url));

/** The drawing with what lies in the circle around (cx, cy) turned by `degrees` clockwise. */
function turnedRound({ data, width, height }, cx, cy, radius, degrees) {
  const out = data.slice(), c = Math.cos((degrees * Math.PI) / 180), s = Math.sin((degrees * Math.PI) / 180);
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++) for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
    const a = x - cx, b = y - cy;
    if (Math.hypot(a, b) > radius) continue;
    const u = Math.round(cx + a * c + b * s), v = Math.round(cy - a * s + b * c);
    out.set(data.subarray((v * width + u) * 4, (v * width + u) * 4 + 4), (y * width + x) * 4);
  }
  return { data: out, width, height };
}

// The needle of both arrows points about 45 degrees away from straight up. These turns put it up, down, sideways and between.
const TURNS = [-45, -30, -15, 15, 25, 45, 90, 135, 180, 225];
for (const [name, cx, cy, deep] of [["1-five-rooms", 145, 672.5, 8.6], ["3-balcony", 145, 810.5, 11.2]])
  test(`${name}: the north arrow is no wall, whichever way it points`, () => {
    const image = plan(name);
    for (const degrees of TURNS) {
      const turned = turnedRound(image, cx, cy, 33, degrees), { wall, w, turn } = readPlan(turned);
      assert.equal(turn, 0, "the scan stays straight");
      let ink = 0;
      for (let y = Math.floor(cy - 33); y <= cy + 33; y++) for (let x = cx - 33; x <= cx + 33; x++) ink += wall[y * w + x];
      assert.equal(ink, 0, `turned by ${degrees}: ${ink} wall pixels at the north arrow`);
      const flat = toFlat(turned, name === "3-balcony" ? 66 : 80);
      assert.ok(Math.abs(flat.d - deep) < 0.2, `turned by ${degrees}: ${flat.d} m deep against ${deep} m`);
    }
  });

/** A clean drawing at 60 pixels to the metre: walls 18 thick in black, windows as a gap with three thin lines. */
function drawing(walls, windows) {
  const width = 800, height = 660, data = new Uint8ClampedArray(width * height * 4).fill(255);
  const fill = ([x0, y0, x1, y1]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.fill(17, (y * width + x) * 4, (y * width + x) * 4 + 3); };
  walls.forEach(fill);
  for (const [x0, y0, x1, y1] of windows) for (const k of [0, 8, 16]) fill(x1 - x0 > y1 - y0 ? [x0, y0 + k, x1, y0 + k + 2] : [x0 + k, y0, x0 + k + 2, y1]);
  return { data, width, height };
}

// Outer walls from (72, 78) to `bottom` and x 708, one wall in the middle with a door at `door`.
const leftHalf = (bottom, door) => [[72, 78, 90, bottom], [72, bottom - 18, 390, bottom], [372, 78, 390, door], [372, door + 60, 390, bottom]];
/** Two rooms with these windows. The listed size is what the rooms measure in the drawing, so it gives 60 pixels to the metre. */
const check = (image, size, sides, deep) => {
  const flat = toFlat(image, size);
  assert.equal(flat.rooms.length, 2, `rooms ${flat.rooms.map((r) => r.m2)}`);
  for (const r of flat.rooms) assert.ok(Math.abs(r.m2 - size / 2) < 2.5, `rooms ${flat.rooms.map((q) => q.m2)}`);
  assert.deepEqual([...new Set(flat.open.filter((o) => o.kind === "window").map((o) => o.side))].sort(), sides);
  assert.ok(Math.abs(flat.w - 10.6) < 0.2 && Math.abs(flat.d - deep) < 0.2, `${flat.w} x ${flat.d} m`);
};

for (const arm of [54, 60, 72]) test(`a corner with arms of ${arm} pixels between two windows stays a wall`, () => {
  const x = 708 - arm, y = 78 + arm;
  const walls = [...leftHalf(594, 300), [72, 78, x - 120, 96], [390, 576, 708, 594], [690, y + 120, 708, 594], [x, 78, 708, 96], [690, 78, 708, y]];
  check(drawing(walls, [[x - 120, 78, x, 96], [690, y, 708, y + 120]]), 77.6, ["right", "top"], 8.6);
});

test("the two corners of a glazed side stay walls", () => {
  const walls = [...leftHalf(408, 200), [72, 78, 528, 96], [390, 390, 528, 408], [648, 78, 708, 96], [690, 78, 708, 138], [648, 390, 708, 408], [690, 348, 708, 408]];
  check(drawing(walls, [[528, 78, 648, 96], [528, 390, 648, 408], [690, 138, 708, 348]]), 47.5, ["bottom", "right", "top"], 5.5);
});
