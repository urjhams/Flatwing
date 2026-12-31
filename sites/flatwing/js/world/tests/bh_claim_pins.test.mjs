// BH-190, BH-191: where a claim is pinned on the building. No 3D is needed: a pin is a point in the house's own metres.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";
import { houseFrom } from "../houses.js";
import { heights } from "../../walls.js";

// An invented house: 20 m east to west, 12 m north to south, 5 floors. Its street is east of it.
const E = 400000, N = 5800000;
const outline = [[E - 10, N - 6], [E + 10, N - 6], [E + 10, N + 6], [E - 10, N + 6]];
const house = (floor) => houseFrom({ id: "h1", centre: [E, N], outline, floors: 5, floor, street: [1, 0] });
const claim = (kind, place) => ({ quote: `invented words about ${place}`, kind, place });
const CLAIMS = [claim("size", "flat"), claim("quiet", "street side"), claim("sun", "yard side"), claim("balcony", "roof"),
  claim("balcony", "ground floor"), claim("heating", "building")];

const near = (value, want, within, what) => assert.ok(Math.abs(value - want) <= within, `${what}: ${value} is not near ${want}`);
const onBuilding = ([east, north, up], what) => {
  assert.ok(Math.abs(east) <= 10.5 && Math.abs(north) <= 6.5 && up >= 0 && up <= heights(5).roof + 1, `${what} is not on the building: ${[east, north, up]}`);
};
const byPlace = (pins) => Object.fromEntries(pins.map((pin) => [pin.claim.place, pin.at]));

test("BH-190 a claim is pinned at its place on the building", async () => {
  const { pinsOf } = await import("../pins.js");
  const given = pinsOf(house(2), 2, CLAIMS);
  assert.equal(given.pins.length, CLAIMS.length);
  const at = byPlace(given.pins);
  for (const [place, point] of Object.entries(at)) onBuilding(point, place);
  near(at["street side"][0], 10, 0.5, "street side is on the east wall");
  near(at["yard side"][0], -10, 0.5, "yard side is on the west wall");
  assert.ok(at.flat[2] >= heights(2).floor - 0.5 && at.flat[2] <= heights(3).floor, `flat is not on storey 2: ${at.flat[2]}`);
  assert.ok(at.roof[2] >= heights(5).roof - 1, `roof is not at the top: ${at.roof[2]}`);
  assert.ok(at["ground floor"][2] < heights(1).floor, `ground floor is not at the bottom: ${at["ground floor"][2]}`);
  assert.deepEqual(pinsOf(house(2), 2, CLAIMS), given, "the same claim gets the same point every time");
  const unknown = byPlace(pinsOf(house(null), null, CLAIMS).pins);
  assert.deepEqual(unknown.flat, unknown.building, "with an unknown floor, flat is pinned as building");
});

test("BH-191 a claim about you has no point on the building", async () => {
  const { pinsOf } = await import("../pins.js");
  const pets = { quote: "Keine Haustiere", kind: "pets", place: "about you" };
  const given = pinsOf(house(2), 2, [pets, claim("size", "flat")]);
  assert.deepEqual(given.aboutYou, [pets]);
  assert.deepEqual(given.pins.map((pin) => pin.claim.place), ["flat"]);
});
