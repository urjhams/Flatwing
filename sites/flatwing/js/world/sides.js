// The walls of a house in the 3D by the way they look: which one is the street, which one the yard, and which one a compass
// word means. No three.js in here. The rule for a side is the one of the noise and the sun (js/walls.js, D-019).
import { compass, sideOf, wallsOf } from "../walls.js";
import { sampleRoofs } from "./houses.js";
import { inside } from "./shapes.js";

/** The colour of the noise on each side, in the 3D and on the flat map (D-019), and where the city calculated none (D-018). */
export const SIDE = { street: "#ee5a2a", yard: "#3d7bff", end: "#ffb52e" }, PALE = "#e3e7ee";

/** The colour of one noise point on this side: pale without a value of its own (null). */
export const colourOf = (db, side) => (db === null ? PALE : SIDE[side]);

const kept = new WeakMap();
/** The outer walls of a house: { a, b, long, mid, out, high }, as wallsOf() gives them. A sample has only its roofs: an edge with no other roof behind it is a wall. */
function wallsIn(house) {
  if (!kept.has(house)) {
    const rings = house.hm ? sampleRoofs(house.hm) : [house.outline];
    const open = ({ mid, out }) => !house.hm || !rings.some((ring) => inside(ring, mid[0] + out[0] * 0.4, mid[1] + out[1] * 0.4));
    kept.set(house, rings.flatMap(wallsOf).filter(open).map((w) => ({ ...w, high: house.hm ? Math.min(w.a[2], w.b[2]) : house.top })));
  }
  return kept.get(house);
}

/** Metres from a point to a wall. Two walls of a corner are as far away: then the one in whose line the point lies counts (a sample is drawn shorter than its house). */
function away([x, y], { a, b, long, out }) {
  const along = Math.max(0, Math.min(long, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / long)) / long;
  return Math.hypot(x - a[0] - along * (b[0] - a[0]), y - a[1] - along * (b[1] - a[1])) + Math.abs((x - a[0]) * out[0] + (y - a[1]) * out[1]) / 100;
}
const nearest = (house, at) => wallsIn(house).reduce((best, w) => { const d = away(at, w); return d < best.d ? { d, w } : best; }, { d: Infinity }).w;

/** "street", "yard" or "end": the side of the wall this point of the noise map belongs to. */
export const sideAt = (house, at) => sideOf(nearest(house, at), house.street);
/** The compass word of that wall. */
export const windAt = (house, at) => compass(nearest(house, at).out);

/**
 * What the page calls a wall, as this house has it: "street" or "yard", also for the compass word of that side, or the
 * compass word of another wall of 3 m or more. Null when no wall looks that way.
 */
export function wallNamed(house, name) {
  if (name === "street" || name === compass(house.street)) return "street";
  if (name === "yard" || name === compass(house.street.map((v) => -v))) return "yard";
  return wallsIn(house).some((w) => w.long >= 3 && compass(w.out) === name) ? name : null;
}

/** The walls that a name from wallNamed() means. */
export const wallsNamed = (house, name) => wallsIn(house).filter((w) => (name === "street" || name === "yard" ? sideOf(w, house.street) : compass(w.out)) === name);
