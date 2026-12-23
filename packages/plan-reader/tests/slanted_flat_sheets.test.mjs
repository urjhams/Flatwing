import test from "node:test";
import assert from "node:assert/strict";
import { flatten } from "../flatten.js";
import { clearEdge, squareCorners } from "../square.js";
import * as math from "../ui/plan_math.js";
import { isSlanted, photoOf, photos, plans } from "./slanted_shared.mjs";

// This one test takes longer than 8 s on its own, so it has a file to itself. The others are in slanted.test.mjs.

// BH-044
test("flat sheets with exact corners, and with careless corners after the correction, give areas and no sentence", () => {
  // the same seeded offsets as careless.test.mjs: up to 60 px in a photo 1200 px wide
  let seed = 11; const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 120;
  for (const [name, p] of Object.entries(photos)) {
    const careless = p.corners.map(([x, y]) => [x + off(), y + off()]); // drawn for every photo, so that each one keeps its offsets
    if (p.kind === "curl") continue; // curled paper is the known limit
    const photo = photoOf(name), { size } = plans[p.plan];
    for (const [how, corners] of [["exact", p.corners], ["careless", careless]]) {
      const got = math.readPicture(photo, { kind: "photo", corners, size });
      assert.equal(got.no, undefined, `${name}, ${how}`);
      assert.ok(got.flat.rooms.length > 0, `${name}, ${how}`);
      assert.equal(isSlanted(clearEdge(flatten(photo, squareCorners(photo, corners).corners))), false, `${name}, ${how}`);
    }
  }
});
