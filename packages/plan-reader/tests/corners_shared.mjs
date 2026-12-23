// What the corners*.test.mjs files share. The reading of the photos is slow, so each file reads only what its own tests use.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { toCorners } from "../flatten.js";

export const W = 1500, H = 2000, SHEET = [[260, 420], [1230, 350], [1360, 1500], [130, 1620]];
export const near = (a, b, d = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= d, `${a} against ${b}`));
export const plan = readPng(new URL("../fixtures/own_with_bar.png", import.meta.url));
export const scan = toFlat(plan, 80);

/** The picture turned by `deg` around its middle, on white paper. The reader finds that turn and takes it back. */
export function turned({ data: from, width: w, height: h }, deg) {
  const c = Math.cos((deg * Math.PI) / 180), n = Math.sin((deg * Math.PI) / 180), data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x - w / 2, b = y - h / 2, u = Math.round(a * c + b * n + w / 2), v = Math.round(b * c - a * n + h / 2);
    if (u >= 0 && v >= 0 && u < w && v < h) for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = from[(v * w + u) * 4 + k];
  }
  return { data, width: w, height: h };
}

/** A photo of the plan with its sheet at `quad`, on a desk of one grey, darker to the left by `shade`, with grain. */
export function photo(quad, { w = 1000, h = 1333, desk = 128, shade = 0.28, noise = 12 } = {}) {
  const [a, b, c, d, e, f, g, k] = toCorners(plan.width, plan.height, quad), data = new Uint8ClampedArray(w * h * 4);
  const back = [e - f * k, c * k - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * k - e * g, b * g - a * k, a * e - b * d];
  let s = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    s = (s * 16807) % 2147483647;
    const z = back[6] * x + back[7] * y + back[8], u = Math.round((back[0] * x + back[1] * y + back[2]) / z), v = Math.round((back[3] * x + back[4] * y + back[5]) / z);
    const on = u >= 0 && v >= 0 && u < plan.width && v < plan.height, grey = (on ? plan.data[(v * plan.width + u) * 4] : desk) * (1 - shade + (shade * x) / w) + (s / 2147483647 - 0.5) * noise;
    data.fill(grey, (y * w + x) * 4, (y * w + x) * 4 + 3); data[(y * w + x) * 4 + 3] = 255;
  }
  return { data, width: w, height: h };
}
export const LAID = [[173, 280], [820, 233], [907, 1000], [87, 1080]];

// The owner's five drawings and fifteen photos, read by the function that the page calls, against the bare reader.
export const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
export const plans = json("plans/truth.json");
/** Share of the area whose rooms were found, as in photos.test.mjs. */
export const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };
export const sheets = json("photos/photos.json"), picture = (name) => jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true });
/** One entry for each photo: its name, the number of rooms it should give, and what `read` adds to it. */
export const readPhotos = (read = () => ({})) => Object.entries(sheets).map(([name, p]) => {
  const { rooms, size } = plans[p.plan];
  // the drawing of the flat with a stairwell has one room more than the flat
  return { name, most: rooms.length + (p.plan === "4-stairwell"), ...read({ name, p, rooms, size }) };
});

// Fingers are not exact. On a phone of 390 pixels these photos are 302 wide, so 6 pixels there are 24 in the photo.
export const OUT = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export const off = (corners, css) => {
  const k = (css * 1200) / 302 / Math.SQRT2, by = (f) => corners.map((p, i) => { const [x, y] = f(OUT[i], i); return [p[0] + x * k, p[1] + y * k]; });
  return [by((v) => v), by(([x, y]) => [-x, -y]), by(() => [1, -1]), by(([x, y], i) => (i % 2 ? [-x, -y] : [x, y])), by(([x, y], i) => (i % 2 ? [x, y] : [-x, -y]))];
};
