// The shape of a house in the 3D city, and everything about houses that needs no WebGL.
//
// House = {
//   id,
//   hm       key into homes.js (detailed roofs), or null for a house built from footprints
//   at       [east, north] middle of the flat, in metres from the centre of the neighbourhood
//   z        height of the flat's floor, metres
//   street   [east, north] unit vector from the house to its street
//   yaw      where the camera stands: 0 is south of the house, turning towards the east
//   top      height of the house, metres
//   km       [east, north] of the neighbourhood in the city, kilometres (EPSG:25833)
//   n        floors, to draw their lines (without it every 3.2 m)
//   any      height of the part that glows when nobody knows where in the house the flat is
//   ghost    [from, to] height of a floor the city does not know
//   outline  [[east, north], ...] and around: [{ x, y, w, d, a, h }], only when hm is null
// }
//
// Box = { x, y, w, d, a, h }: middle (east, north), width, depth, angle from east against the clock, height.
import { HM } from "./homes.js";

export const FLOOR_M = 3;

/** The three samples. Numbers from prototype/world.js (HOMES), prototype/app.js (PLACE_KM and the ghost floor). */
export const HOMES = {
  kreuzberg: { id: "kreuzberg", hm: "kreuz", at: [2.05, -2.67], z: 8.6, street: [-0.4158, -0.9095], yaw: -0.45, top: 21, km: [392.82, 5817.94] },
  karlshorst: { id: "karlshorst", hm: "karl", at: [2.4, 3.6], z: 7.4, street: [-0.61, -0.79], yaw: -0.8, top: 20, any: 12.2, n: 3, ghost: [17.6, 20.4], km: [400.27, 5815.35] },
  marzahn: { id: "marzahn", hm: "marz", at: [-1.2, -1.4], z: 36.4, street: [0.113, -0.994], yaw: 0.5, top: 66, km: [401.35, 5822.37] },
};

/** A tower is looked at from further away. */
export const isTall = (house) => house.top > 40;

/** The angle from which the street side is seen from the front. */
export const facing = ([east, north]) => Math.atan2(east, -north);

const EDGE = { bottom: 0, right: Math.PI / 2, top: Math.PI, left: -Math.PI / 2 };
/** How the drawing is turned inside its house when this edge of it faces the street. */
export const flatTurn = (house, side = "bottom") => facing(house.street) - EDGE[side];

/** Which edge of a drawing faces the street when nobody has said so: the one where the largest room has its windows. */
export function streetSide(plan) {
  const outside = plan.rooms.filter((r) => r.sides?.length).sort((a, b) => b.m2 - a.m2);
  return outside[0]?.sides[0] ?? "bottom";
}

const n36 = (text, at, length = 2) => parseInt(text.slice(at, at + length), 36);
const pieces = (text, size) => Array.from({ length: Math.floor(text.length / size) }, (_, i) => i * size);

/** The neighbours of a sample, as boxes. */
export const sampleBoxes = (hm) => pieces(HM[hm].B, 8).map((o) => ({
  x: n36(HM[hm].B, o) - 400, y: n36(HM[hm].B, o + 2) - 400,
  w: n36(HM[hm].B, o + 4, 1) * 2.5, d: n36(HM[hm].B, o + 5, 1) * 2.5,
  a: (n36(HM[hm].B, o + 6, 1) * Math.PI) / 18, h: n36(HM[hm].B, o + 7, 1) * 2,
}));

/** The roof surfaces of a sample's house: polygons of [east, north, height]. */
export const sampleRoofs = (hm) => HM[hm].M.slice(2).split(",").map((p) =>
  pieces(p, 6).map((o) => [n36(p, o) / 4 - 90, n36(p, o + 2) / 4 - 90, n36(p, o + 4) / 4 - 5]));

/** The city's noise figures on the walls of a sample's house: [east, north, dB at night]. */
export const sampleNoise = (hm) => pieces(HM[hm].F, 6).map((o) =>
  [n36(HM[hm].F, o) / 4 - 90, n36(HM[hm].F, o + 2) / 4 - 90, n36(HM[hm].F, o + 4) / 10]);

/** The smallest box around a footprint, one of its sides along a wall. */
export function boxOf(outline, floors) {
  let best = null;
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length];
    if (x0 === x1 && y0 === y1) return;
    const a = Math.atan2(y1 - y0, x1 - x0), cos = Math.cos(a), sin = Math.sin(a);
    const u = outline.map(([x, y]) => x * cos + y * sin), v = outline.map(([x, y]) => y * cos - x * sin);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    const w = u1 - u0, d = v1 - v0, mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
    if (!best || w * d < best.w * best.d) best = { x: mu * cos - mv * sin, y: mu * sin + mv * cos, w, d, a, h: floors * FLOOR_M };
  });
  return best;
}

function middle(outline) {
  let area = 0, x = 0, y = 0;
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length], cross = x0 * y1 - x1 * y0;
    area += cross; x += (x0 + x1) * cross; y += (y0 + y1) * cross;
  });
  return [x / (3 * area), y / (3 * area)];
}

/**
 * A house at any other address, from footprints in metres of the city's grid (EPSG:25833).
 * floor: 0 is the ground floor. Left out, or higher than the house, the whole house glows.
 * street: from the house to its street. Left out, the house is seen from the south.
 * Returns null when the city gives no outline or no number of floors: a height is never made up.
 */
export function houseFrom({ id, centre, outline, floors, floor = null, street = [0, -1], around = [] }) {
  if (!(outline?.length >= 3) || !(floors > 0)) return null;
  const local = (points) => points.map(([e, n]) => [e - centre[0], n - centre[1]]);
  const own = local(outline), top = floors * FLOOR_M, placed = floor !== null && floor < floors;
  const length = Math.hypot(...street) || 1, to = street.map((v) => v / length);
  return {
    id, hm: null, at: middle(own), z: placed ? floor * FLOOR_M : top / 2, street: to, yaw: facing(to), top, n: floors,
    ...(placed ? {} : { any: top }), km: centre.map((m) => m / 1000), outline: own,
    around: around.filter((b) => b.floors > 0 && b.outline?.length >= 3).map((b) => boxOf(local(b.outline), b.floors)),
  };
}

/**
 * The boxes around a house: `dist` is the distance from the flat (the city grows outward by it), and
 * `clear` for the ones between the camera and the house, which sink when you look at the flat.
 */
export function neighbours(house) {
  const east = Math.sin(house.yaw), north = -Math.cos(house.yaw), list = [];
  (house.hm ? sampleBoxes(house.hm) : house.around).forEach((box, i) => {
    const x = box.x - house.at[0], y = box.y - house.at[1], dist = Math.hypot(x, y);
    if (!box.w || !box.d || !box.h || dist < 13) return;
    const ahead = x * east + y * north, aside = Math.abs(x * north - y * east);
    list.push({ ...box, i, dist, clear: ahead > 5 && ahead < 95 && aside < 30 && box.h > 6 });
  });
  return list;
}
