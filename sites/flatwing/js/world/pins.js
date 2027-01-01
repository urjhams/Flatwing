// Where a claim of the listing is pinned on the building (F1, BH-190, BH-191). No three.js in here.
import { roofsOf } from "./fronts.js";
import { wallsNamed } from "./sides.js";

const CHEST = 1.35; // metres over a floor: the middle of a storey

/**
 * { pins: [{ claim, at }], aboutYou: [claim] }, at = [east, north, up] in the house's own metres (houses.js).
 * floor: null when nobody knows it. Then, and when the house has no such floor, "flat" is the whole building.
 */
export function pinsOf(house, floor, claims) {
  const flat = floor == null || house.any ? house.top / 2 : house.z + CHEST;
  const wall = (side, up) => { // the longest wall of that side, or the middle of the house when none looks that way
    const [longest] = wallsNamed(house, side).sort((a, b) => b.long - a.long);
    return [...(longest?.mid ?? house.at).slice(0, 2), up];
  };
  const places = {
    flat: () => [...house.at, flat], building: () => [...house.at, house.top / 2], roof: () => [...house.at, Math.max(...roofsOf(house).flat().map((p) => p[2]))],
    "street side": () => wall("street", flat), "yard side": () => wall("yard", flat), "ground floor": () => wall("street", CHEST),
  };
  const pins = [], aboutYou = [];
  for (const claim of claims) if (Object.hasOwn(places, claim.place)) pins.push({ claim, at: places[claim.place]() }); else aboutYou.push(claim);
  return { pins, aboutYou };
}
