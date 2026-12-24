// What a neighbourhood looks like before three.js draws it: shades, windows, the frame of the flat's own house.
// No three.js in here. Every number comes from prototype/world.js (home).
import { UNLIT } from "./budget.js";
import { sampleRoofs } from "./houses.js";

/** Always the same number between 0 and 1 for the same two numbers. */
const chance = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/** No two houses have quite the same white. [r, g, b] in linear light. */
export function shadeOf(i) {
  const tone = 0.94 + chance(i, 3) * 0.06;
  return [tone, tone, tone * (0.985 + chance(i, 4) * 0.015)];
}

/** The colours of a window: dark, or one of five kinds of warm light. */
export const PANES = ["#1b2752", "#ffcf7d", "#ffbe62", "#ffdfa3", "#ffc878", "#ffe9c4"];
export const PANE = [1.15, 1.5];

/**
 * The windows of one of neighbours(): rows of [east, north, angle, height, place in PANES]. From `unlit` metres on only the lit ones.
 * over: how high another house stands at a point (roofsOver in shapes.js). A window it covers is not made.
 */
export function windowsOf(house, unlit = UNLIT, over = null) {
  if (house.outline) return windowsAlong(house, unlit, over);
  const { x, y, w, d, a, h, i, dist } = house, list = [], rows = Math.floor((h - 1.6) / 3.2);
  for (let f = 0; f < 4; f++) {
    const long = f % 2 ? d : w, deep = (f % 2 ? w : d) / 2 + 0.05, columns = Math.floor((long - 1.2) / 2.9), angle = a + (f * Math.PI) / 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
      const lit = chance(i * 7 + f * 31 + c * 3.1, r * 5.7 + f) > 0.76;
      if (dist >= unlit && !lit) continue;
      const along = (c - (columns - 1) / 2) * 2.9;
      list.push([x + cos * along + sin * deep, y + sin * along - cos * deep, angle, 1.9 + r * 3.2, lit ? 1 + Math.floor(chance(i + c, r) * 5) : 0]);
    }
  }
  return list;
}

/** The same windows, as far apart and as often lit, along the true outer walls. None in a courtyard and none against the house next door. */
function windowsAlong({ outline, h, i, dist }, unlit, over) {
  const list = [], rows = Math.floor((h - 1.6) / 3.2), top = PANE[1] / 2;
  outline.forEach((a, f) => {
    const b = outline[(f + 1) % outline.length], east = b[0] - a[0], north = b[1] - a[1], long = Math.hypot(east, north), columns = Math.floor((long - 1.2) / 2.9);
    if (columns < 1) return;
    const cos = east / long, sin = north / long, angle = Math.atan2(north, east);
    for (let c = 0; c < columns; c++) {
      const along = long / 2 + (c - (columns - 1) / 2) * 2.9, x = a[0] + cos * along, y = a[1] + sin * along;
      const hidden = over ? over(x + sin * 0.4, y - cos * 0.4) : 0;
      for (let r = 0; r < rows; r++) {
        const up = 1.9 + r * 3.2, lit = chance(i * 7 + f * 31 + c * 3.1, r * 5.7 + f) > 0.76;
        if (up + top <= hidden || (dist >= unlit && !lit)) continue;
        list.push([x + sin * 0.05, y - cos * 0.05, angle, up, lit ? 1 + Math.floor(chance(i + c, r) * 5) : 0]);
      }
    }
  });
  return list;
}

/** Writes one thing that stands on the ground into a list of 4 by 4 matrices, as three.js keeps them. */
export function stand(matrices, i, east, north, angle, [w, h, d] = [1, 1, 1]) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  matrices.set([cos * w, 0, -sin * w, 0, 0, h, 0, 0, sin * d, 0, cos * d, 0, east, 0, -north, 1], i * 16);
}

/** The roofs of the flat's own house as polygons of [east, north, height]: detailed for a sample, one flat roof for any other. */
export function roofsOf(house) {
  if (house.hm) return sampleRoofs(house.hm);
  return [house.outline.map(([x, y]) => [x, y, house.top])];
}
/** The courtyards in that roof, in the same form. A sample has none. */
export const yardsOf = (house) => (house.holes ?? []).map((hole) => hole.map(([x, y]) => [x, y, house.top]));

/** The outer walls as triangles and the lines on them (edges and floors), both as points [east, height, south] of the scene. */
export function frameOf(roofs, floors) {
  const outer = new Map(), walls = [], lines = [], point = ([x, y, z]) => [x, z, -y];
  for (const roof of roofs) roof.forEach((a, i) => {
    const b = roof[(i + 1) % roof.length], key = [a.slice(0, 2), b.slice(0, 2)].map(String).sort().join("|");
    outer.set(key, outer.has(key) ? null : [a, b]); // an edge between two roofs is no outer wall
  });
  for (const edge of outer.values()) {
    if (!edge) continue;
    const [a, b] = edge, a0 = [a[0], a[1], 0], b0 = [b[0], b[1], 0], low = Math.min(a[2], b[2]), step = floors ? low / floors : 3.2;
    walls.push(...[a0, b0, b, a0, b, a].map(point));
    lines.push(...[a, b, a, a0].map(point));
    for (let z = floors ? step : 3.6; z < low - 1.5; z += step) lines.push(point([a[0], a[1], z]), point([b[0], b[1], z]));
  }
  return { walls, lines };
}

/** Where a floor floats that the city does not know: on top of the house, as high as in the approved picture (17_does_it_fit). */
export function signHeight(house) {
  if (house.ghost) return house.ghost;
  const roof = Math.max(...roofsOf(house).flat().map((p) => p[2]));
  return [roof - 0.4, roof + 2.4];
}
/** listed: floor in the listing, 0 is the ground floor. register: number of floors the city has. */
export const isMissingFloor = (facts) => Number.isFinite(facts?.listed) && facts.register > 0 && facts.listed >= facts.register;
