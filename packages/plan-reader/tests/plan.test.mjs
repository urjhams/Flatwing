import test from "node:test";
import assert from "node:assert/strict";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { readPlan, scaleBar } from "../read_plan.js";
import { flatten, sheetRatio, toCorners } from "../flatten.js";

const png = (name) => readPng(new URL(`../fixtures/${name}`, import.meta.url));
const plan = png("own_with_bar.png");
// Drawn at 60 pixels to the metre: living room, bathroom, bedroom, kitchen, hall.
const ROOMS = [27, 17.3, 12.1, 11.4, 9];
const areas = (flat) => flat.rooms.map((r) => r.m2).sort((a, b) => b - a);
const close = (got, want, share) => { assert.equal(got.length, want.length, `rooms ${got}`); want.forEach((v, i) => assert.ok(Math.abs(got[i] - v) <= v * share, `${got} against ${want}`)); };

/** A photo of the sheet lying on a desk: a camera above it, leaning by `lean` and `side` degrees, with shade and grain. */
function photo(sheet, lean, side = 0, W = 1000, H = 1300) {
  const a = (lean * Math.PI) / 180, b = (side * Math.PI) / 180, f = 1.25 * H, w = sheet.width, h = sheet.height, d = f * Math.max(w / (W * 0.82), h / (H * 0.82));
  const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => { const X = x * Math.cos(b), z = -x * Math.sin(b), Y = y * Math.cos(a) - z * Math.sin(a), Z = y * Math.sin(a) + z * Math.cos(a) + d; return [(f * X) / Z + W / 2, (f * Y) / Z + H / 2]; });
  const m = [...toCorners(w, h, corners), 1], [p, q, r, s, t, u, v, x9, o] = m;
  const inv = [t * o - u * x9, r * x9 - q * o, q * u - r * t, u * v - s * o, p * o - r * v, r * s - p * u, s * x9 - t * v, q * v - p * x9, p * t - q * s];
  const data = new Uint8ClampedArray(W * H * 4); let seed = 5; const grain = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 14;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = inv[6] * x + inv[7] * y + inv[8], X = Math.round((inv[0] * x + inv[1] * y + inv[2]) / k), Y = Math.round((inv[3] * x + inv[4] * y + inv[5]) / k);
    const on = X >= 0 && Y >= 0 && X < w && Y < h, light = 0.6 + 0.4 * (0.7 * (x / W) + 0.3 * (y / H)), i = (y * W + x) * 4, g = grain();
    for (let c = 0; c < 3; c++) data[i + c] = (on ? sheet.data[(Y * w + X) * 4 + c] : [140, 118, 92][c]) * light + g;
    data[i + 3] = 255;
  }
  return { image: { data, width: W, height: H }, corners };
}

test("a scan with a scale bar gives every room to within 3 percent", () => {
  const flat = toFlat(plan, 80);
  assert.equal(flat.scale, "bar");
  close(areas(flat), ROOMS, 0.03);
});

test("the bar beats the listed size, which counts part of the balcony", () => {
  close(areas(toFlat(plan, 88)), ROOMS, 0.03);
});

test("the scale bar is not a wall of the house", () => {
  const { rects, bar } = readPlan(plan);
  assert.equal(bar.steps, 5);
  assert.ok(Math.abs(bar.step - 60) < 1);
  assert.ok(rects.every((r) => r[3] < 90 + 8.6 * 60 + 2));
});

test("three pieces that are not evenly spaced are no scale bar", () => {
  const piece = (x0, x1) => ({ box: [x0, 100, x1, 107], ink: (x1 - x0 + 1) * 8 });
  assert.equal(scaleBar([piece(0, 59), piece(120, 179), piece(300, 359)]), null);
  assert.equal(scaleBar([piece(0, 59), piece(120, 179), piece(240, 299)]).steps, 5);
});

test("without a bar the listed size gives the scale", () => {
  const flat = toFlat(png("own_drawing.png"), 19.9);
  assert.equal(flat.scale, "size");
  assert.ok(Math.abs(areas(flat).reduce((a, b) => a + b, 0) - 19.9) < 0.4);
});

for (const [lean, side] of [[4, -3], [18, 6], [-32, 10]]) test(`a photo leaning ${lean} and ${side} degrees, with the four corners set`, () => {
  const { image, corners } = photo(plan, lean, side);
  assert.ok(Math.abs(sheetRatio(corners, image.width, image.height) / (plan.width / plan.height) - 1) < 0.03);
  close(areas(toFlat(flatten(image, corners), 80)), ROOMS, 0.07);
});

test("the same photo without corners is not read as if it were a scan", () => {
  const { image } = photo(plan, 18, 6), flat = toFlat(image, 80);
  assert.notDeepEqual(flat && areas(flat).length, ROOMS.length);
});

test("corners that cross are refused", () => {
  assert.equal(flatten({ data: new Uint8ClampedArray(400), width: 10, height: 10 }, [[0, 0], [9, 9], [9, 0], [0, 9]]), null);
});
