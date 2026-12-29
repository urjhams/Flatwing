// A floor plan the visitor adds to an address that is not a sample: its rooms stand in that house, as in a sample's.
import test from "node:test";
import assert from "node:assert/strict";
import { houseIn, openWorld, partsIn } from "./stage.mjs";
import { TIMES, eyeOf, screenOf, shot } from "../camera.js";
import { houseFrom } from "../houses.js";
import { sift } from "../near.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import { ANSWERS, within } from "./answers.mjs";
import { sameNumbers } from "./helpers.mjs";

// BH-006
test("the plan of an added address is stood up in 3D in its own house, with and without a known floor", { timeout: 60_000 }, async () => {
  const { features, at, address } = ANSWERS.spandau, found = {};
  for (const step of sift(features, at, found)) step();
  for (const floor of [1, null]) {
    const { page, world } = await openWorld([{ id: "kreuzberg", name: "Kreuzberg" }]);
    const house = houseFrom({ ...found.ground, id: "added-1", floor, later: true });
    const landed = world.flyTo({ id: "added-1", name: address, house });
    await page.play(TIMES.arriveThere + 1500);
    assert.equal(await within(landed), true);
    assert.ok(!houseIn(page.scene).flat, "no rooms before a plan is read");
    world.setFlat("added-1", KREUZBERG_FLAT);
    world.look("flat");
    await page.play(3500);
    assert.ok(partsIn(houseIn(page.scene).flat).length > 10, `the rooms, floor ${floor}`);
    const s = shot("flat", house, screenOf({ width: 390, height: 844 }), { plan: KREUZBERG_FLAT, side: "bottom" });
    sameNumbers(page.lens.position.toArray(), eyeOf(s, house).position, "the camera is inside", 1e-3);
    world.dispose();
  }
});
