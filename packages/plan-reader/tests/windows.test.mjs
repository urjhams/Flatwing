import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";

// A window in the drawing is a gap in an outer wall with thin lines across it. It stays a window when
// that wall is set back from the rest of the flat, as the wall to the balcony is in 3-balcony.
const truth = JSON.parse(readFileSync(new URL("../fixtures/plans/truth.json", import.meta.url), "utf8"));
const read = (name) => {
  const flat = toFlat(readPng(new URL(`../fixtures/plans/${name}.png`, import.meta.url)), truth[name].size);
  assert.equal(flat.turn, 0, "a clean scan is not turned, so the places below hold");
  const { ppm, cx, cy } = flat.px;
  const open = flat.open.map((o) => ({ ...o, box: [o.r[0] * ppm + cx, o.r[1] * ppm + cy, o.r[2] * ppm + cx, o.r[3] * ppm + cy] }));
  return { flat, open };
};
// Places are read off the drawings, in picture pixels: a point inside the wall where the window is drawn.
const at = (open, x, y) => open.filter(({ box: [a, b, c, d] }) => a <= x && x <= c && b <= y && y <= d);
const windowAt = (open, x, y, side, what) =>
  assert.deepEqual(at(open, x, y).map((o) => [o.kind, o.side]), [["window", side]], what);

test("3-balcony: the wide window beside the balcony door is a window in the bottom wall", () => {
  const { open } = read("3-balcony");
  // drawn from x 125 to 270 in the wall at y 444 to 462: both ends and the middle
  for (const x of [135, 198, 260]) windowAt(open, x, 453, "bottom", `the wide window at x ${x}`);
});

test("3-balcony: every window is on its wall, inner doors stay doors and the areas stay right", () => {
  const { flat, open } = read("3-balcony");
  windowAt(open, 204, 87, "top", "Wohnen, top");
  windowAt(open, 462, 87, "top", "Schlafen, top");
  windowAt(open, 198, 453, "bottom", "Wohnen, to the balcony");
  windowAt(open, 468, 741, "bottom", "Zimmer, bottom");
  for (const [x, y] of [[459, 273], [357, 345], [429, 453]])
    assert.deepEqual(at(open, x, y).map((o) => o.kind), ["door"], `the inner door at ${x}, ${y}`);

  const got = flat.rooms.map((r) => r.m2).sort((a, b) => b - a), want = truth["3-balcony"].rooms;
  assert.equal(got.length, want.length, `rooms ${got}`);
  want.forEach((v, i) => assert.ok(Math.abs(got[i] - v) <= v * 0.03, `rooms ${got} against ${want}`));
  const living = flat.rooms.reduce((a, r) => (r.m2 > a.m2 ? r : a));
  assert.deepEqual([...living.sides].sort(), ["bottom", "top"], "the sides with windows of the living room");
});

// These two held before; they keep the other bottom walls as they are.
for (const [name, y, xs] of [["1-five-rooms", 585, [192, 582]], ["4-stairwell", 561, [174, 474]]])
  test(`${name}: the windows in the bottom wall are windows`, () => {
    const { open } = read(name);
    for (const x of xs) windowAt(open, x, y, "bottom", `the window at x ${x}`);
  });
