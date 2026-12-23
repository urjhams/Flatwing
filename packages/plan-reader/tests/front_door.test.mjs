import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";

// The front door is a gap in an outer wall without thin lines across it. It is a door, and it gives its room no side with a window.
const truth = JSON.parse(readFileSync(new URL("../fixtures/plans/truth.json", import.meta.url), "utf8"));
// A point inside the wall where the front door is drawn, in picture pixels.
for (const [name, x, y] of [["1-five-rooms", 396, 585], ["3-balcony", 579, 360], ["4-stairwell", 342, 561]])
  test(`${name}: the front door is a door, not a window`, () => {
    const flat = toFlat(readPng(new URL(`../fixtures/plans/${name}.png`, import.meta.url)), truth[name].size), { ppm, cx, cy } = flat.px;
    const at = flat.open.filter(({ r: [a, b, c, d] }) => a * ppm + cx <= x && x <= c * ppm + cx && b * ppm + cy <= y && y <= d * ppm + cy);
    assert.deepEqual(at.map((o) => [o.kind, o.side]), [["door", null]]);
    for (const room of at[0].rooms.map((id) => flat.rooms.find((r) => r.id === id))) assert.deepEqual(room.sides, [], "the hall has no window");
  });
