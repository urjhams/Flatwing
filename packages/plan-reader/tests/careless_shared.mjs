// What the plan_step_careless*.test.mjs files share.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { readPicture } from "../ui/plan_math.js";

export const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
export const plans = json("plans/truth.json"), photos = json("photos/photos.json");
export const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };
/** The careless corners of every photo, drawn in file order so that each photo keeps its offsets. */
export const careless = (seed) => {
  const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 120;
  return Object.fromEntries(Object.entries(photos).map(([name, p]) => [name, p.corners.map(([x, y]) => [x + off(), y + off()])]));
};
export const draws = [11, 23].map((seed) => ({ seed, corners: careless(seed) }));

/** One test for each flat sheet of one kind, "fold" or "screen". */
export function carelessSheets(kind) {
  for (const [name, p] of Object.entries(photos)) {
    if (p.kind === "curl") continue; // curled paper is the known limit
    if (p.kind !== kind) continue;
    // BH-044
    test(`the plan step reads a flat sheet with careless corners: ${name}`, () => {
      const photo = jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true }), { rooms, size } = plans[p.plan];
      for (const { seed, corners } of draws) {
        const { no, flat } = readPicture(photo, { kind: "photo", corners: corners[name], size });
        assert.equal(no, undefined, `seed ${seed}`);
        assert.ok(share(rooms, flat) >= 0.75, `seed ${seed}: ${flat.rooms.map((r) => r.m2).join(" ")} against ${rooms.join(" ")}`);
      }
    });
  }
}
