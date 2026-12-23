import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { screenOf } from "../camera.js";

/** What the approved prototype computes, see fixtures/make_prototype.mjs. */
export const APPROVED = JSON.parse(readFileSync(new URL("fixtures/prototype.json", import.meta.url), "utf8"));
/** Its houses, windows and map layers, see fixtures/make_city.mjs. */
export const CITY = JSON.parse(readFileSync(new URL("fixtures/prototype_city.json", import.meta.url), "utf8"));
export const SCREEN = Object.fromEntries(Object.entries(APPROVED.screens).map(([name, size]) => [name, screenOf(size)]));

export function near(got, want, what = "", gap = 1e-6) {
  assert.ok(Math.abs(got - want) <= gap, `${what}: ${got} is not ${want}`);
}
export function sameNumbers(got, want, what = "", gap) {
  for (const key in want) near(got[key], want[key], `${what} ${key}`, gap);
}
/** Runs the camera frame by frame at 60 frames a second and gives every state it shows. */
export function play(camera, ms, { from = 0, frame = 1000 / 60, each = () => {} } = {}) {
  const seen = [];
  for (let t = from; t <= from + ms + frame; t += frame) { camera.tick(t); seen.push({ t: t - from, ...camera.state }); each(t - from, camera); }
  return seen;
}
