import test from "node:test";
import assert from "node:assert/strict";
import { createSkyReport, fogAt, glowAt, glowPixels, hexOf, nightShare, skyAt, skyCss, sunAngle, themeColor } from "../sky.js";
import { APPROVED, near } from "./helpers.mjs";

test("night, first light, day and the way between have the approved colours", () => {
  for (const [day, want] of Object.entries(APPROVED.sky)) {
    const got = skyAt(Number(day));
    for (const [key, value] of Object.entries(want)) {
      if (typeof value === "number") near(got[key], value, `${key} at ${day}`);
      else for (const i of [1, 3, 5]) near(parseInt(hexOf(got[key]).slice(i, i + 2), 16), parseInt(value.slice(i, i + 2), 16), `${key} at ${day}`, day % 0.5 ? 1 : 0);
    }
  }
});

test("the browser's bars follow the sky: the approved dark blue at night, the top of the sky by day", () => {
  assert.equal(themeColor(0), "#050a1f");
  assert.equal(themeColor(0.5), "#6d86c4");
  assert.equal(themeColor(1), "#b4d0ec");
  assert.equal(themeColor(-1), "#050a1f");
  assert.equal(themeColor(2), "#b4d0ec");
});

test("the page behind the houses starts with the colour of the bars", () => {
  assert.equal(skyCss(0), "linear-gradient(#050a1f, #24376f 46%, #182551 62%)");
  assert.equal(skyCss(1), "linear-gradient(#b4d0ec, #eaf0f4 46%, #dfe6ec 62%)");
});

test("the page hears of the sky when it changes, and only then", () => {
  const heard = [], report = createSkyReport((s) => heard.push(s));
  report(0); report(0); report(0.0000001);
  assert.deepEqual(heard, [{ night: true, themeColor: "#050a1f" }]);
  report(0.49); report(0.5); report(1); report(1);
  assert.deepEqual(heard.slice(1).map((s) => s.night), [true, false, false]);
  assert.deepEqual(heard.at(-1), { night: false, themeColor: "#b4d0ec" });
  createSkyReport()(1); // nobody listens: no error
});

test("haze and glow are as strong as in the prototype", () => {
  for (const [day, dist, haze, start, end] of APPROVED.fog) { const got = fogAt(day, dist, haze); near(got.near, start, "haze starts"); near(got.far, end, "haze ends"); }
  for (const [day, dist, haze, opacity, scale, lamp] of APPROVED.glow) { const got = glowAt(day, { dist, haze }); near(got.opacity, opacity, "glow"); near(got.scale, scale, "size"); near(got.lamp, lamp, "lamp"); }
  assert.deepEqual([glowAt(0, { dist: 200, flat: 1 }).opacity, glowAt(1, { dist: 200 }).opacity], [0, 0]);
});

test("the glow is solid colour that ends in black, as bright as the prototype's: no alpha is left for a phone to round", () => {
  const n = 128, pixels = glowPixels(n), at = (x, y) => [...pixels.slice((y * n + x) * 4, (y * n + x) * 4 + 4)];
  assert.equal(pixels.length, n * n * 4);
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255);
  for (const [x, y] of [[0, 0], [127, 0], [0, 127], [127, 127], [0, 64], [64, 127]]) assert.ok(Math.max(...at(x, y).slice(0, 3)) <= 1, `the rim at ${x}, ${y} is ${at(x, y)}`);
  // what the prototype's canvas adds to a pixel: its colour as the screen shows it, times its alpha
  const screen = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055), stops = [[0, 255, 205, 120, 0.8], [0.3, 255, 176, 80, 0.32], [1, 255, 150, 60, 0]];
  for (const x of [64, 70, 80, 90, 100, 110, 120]) {
    const r = Math.hypot(x + 0.5 - 64, 0.5) / 64, [a, b] = r < 0.3 ? stops : stops.slice(1), k = (r - a[0]) / (b[0] - a[0]), v = a.map((from, i) => from + (b[i] - from) * k);
    for (const c of [1, 2, 3]) near(at(x, 64)[c - 1], screen(v[c] / 255) * v[4] * 255, `colour ${c} at ${x}`, 1);
  }
});

test("the house glows at night only, and the moon and the sun stand where they stood", () => {
  assert.deepEqual([nightShare(0), nightShare(0.625), nightShare(1)], [1, 0, 0]);
  assert.deepEqual([sunAngle(0), sunAngle(1)], [[-2.2, 0.62], [-0.95, 0.66]]);
});
