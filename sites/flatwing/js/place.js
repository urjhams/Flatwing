// Where the flat is in its house, on three levels, and what follows for its sun and night noise. a: the floor is unknown.
// b: the floor is known, the place is not: every place the flat could be, and ranges over them. c: the place is known, from
// the sheet's small map and compass or set by the visitor: single figures. No page and no 3D in here. The page calls
// placeOf() where it took the middle of the house (world/houses.js). Metres are east and north, `at` from house.centre.
import { inRing, wallSun } from "./sun.js";
import { compass, edges, wallsOf } from "./walls.js";
import { boxOf } from "./world/houses.js";

const STEP = 3; // metres between two places along a wall
const SMALL = 25; // m2, when no size is known: a small flat has the most places, so the ranges leave none out
const THROUGH = 18; // metres: up to this depth a flat can reach from one long wall to the other
const SINGLE = 9; // metres: the depth at most of a flat on one side
const FITS = 20; // degrees between the compass, turned with the sheet, and the outline
const NEAR = 0.1; // of the house's length, around the place the small map marks

const WHY = {
  floor: "Your floor is not known, so every floor of the house counts.",
  open: "Your floor is known, but not where on it the flat is. The figures cover every place it could be.",
  north: "The small map marks your flat, but north was not read for sure. Both ends and both sides count.",
  misread: "The compass on the sheet does not fit the house, so it counts as not read. Both ends and both sides count.",
  sheet: "Read from the small map and the compass on your sheet.",
  visitor: "You placed it here.",
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const towards = (degrees) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];

/** The corners where the outline turns: a straight front in several pieces is one wall. */
const straight = (ring) => {
  const points = edges(ring).map(([a]) => a);
  return points.filter((p, i) => {
    const a = points.at(i - 1), b = points[(i + 1) % points.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.05 * apart(a, p) * apart(p, b);
  });
};

/** How far it is from a point to the next wall of the house, straight on. */
const depth = (from, way, walls) => Math.min(...walls.map(([[ax, ay], [bx, by]]) => {
  const dx = bx - ax, dy = by - ay, cross = way[0] * dy - way[1] * dx;
  const far = ((ax - from[0]) * dy - (ay - from[1]) * dx) / cross, along = ((ax - from[0]) * way[1] - (ay - from[1]) * way[0]) / cross;
  return cross && far > 0 && along >= 0 && along <= 1 ? far : Infinity;
}));

/**
 * Every place a flat of this size could be: a rectangle behind a wall, one side deep or through the house, slid along the
 * wall. { at, sides: [{ a, b, out }] }, the sides being its outside walls with no other house built against them.
 */
function placesIn({ rings, inside, built }, size) {
  const all = rings.flatMap(edges);
  const find = (squeeze) => {
    const found = new Map();
    rings.forEach((ring, r) => wallsOf(straight(ring)).forEach(({ a, b, long, out }) => {
      const into = r ? out : [-out[0], -out[1]], along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      for (let s = STEP / 2; s < long; s += STEP) {
        const deep = depth(add(add(a, along, s), into, 0.05), into, all) + 0.05;
        if (!(deep >= 3 && deep < Infinity)) continue;
        for (const d of deep <= 8 ? [deep] : deep <= THROUGH ? [deep / 2, deep] : [SINGLE]) {
          const wide = squeeze ? Math.min(size / d, long) : size / d;
          if (wide > long + 0.1) continue;
          // the first and the last place of a wall stand against its ends
          const from = s - STEP < STEP / 2 ? wide / 2 : s + STEP >= long ? long - wide / 2 : Math.max(wide / 2, Math.min(long - wide / 2, s));
          const point = (x, y) => add(add(a, along, x), into, y);
          const at = point(from, d / 2), left = from - wide / 2, right = from + wide / 2, x = Math.min(0.5, wide / 4);
          if (![at, point(left + x, 0.3), point(right - x, 0.3), point(left + x, d - 0.3), point(right - x, d - 0.3)].every(inside)) continue;
          const sides = [[point(left, 0), point(right, 0), [-into[0], -into[1]]], [point(left, d), point(right, d), into],
            [point(left, 0), point(left, d), [-along[0], -along[1]]], [point(right, 0), point(right, d), along]]
            .map(([p, q, way]) => ({ a: p, b: q, out: way, mid: add(p, q).map((v) => v / 2) }))
            .filter(({ mid, out: way }) => { const before = add(mid, way, 0.5); return !inside(before) && !built(before); });
          if (sides.length) found.set([...at, d].map((v) => Math.round(v)).join(), { at, sides });
        }
      }
    }));
    return [...found.values()];
  };
  const fit = find(false);
  return fit.length ? fit : find(true); // a flat wider than every wall takes the whole of one
}

/** The directions the drawn house can have in the city: both ends of the outline's long side; all four of a square one. */
function axesOf(outline, floors) {
  const { a, w, d } = boxOf(outline, floors), long = 90 - (a * 180) / Math.PI + (w >= d ? 0 : 90);
  return (Math.min(w, d) > 0.9 * Math.max(w, d) ? [0, 90, 180, 270] : [0, 180]).map((turn) => long + turn);
}
const between = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** The places the small map allows, when the drawn house runs towards `degrees`; the nearest to its mark first. */
function marked(places, { along, side }, degrees, outline) {
  const u = towards(degrees), left = [-u[1], u[0]], ends = outline.map((p) => dot(p, u)), from = Math.min(...ends), long = Math.max(...ends) - from;
  const faces = (p, way) => p.sides.some((s) => dot(s.out, way) > 0.7), right = [u[1], -u[0]];
  const [mine, other] = side === "right" ? [right, left] : [left, right];
  const tests = side === "both" ? [(p) => faces(p, left) && faces(p, right)] : [(p) => faces(p, mine) && !faces(p, other), (p) => faces(p, mine)];
  const across = tests.map((test) => places.filter(test)).find((list) => list.length) ?? places;
  const off = (p) => Math.abs((dot(p.at, u) - from) / long - along), least = Math.min(...across.map(off));
  return across.filter((p) => off(p) <= Math.max(NEAR, least + 0.02)).sort((p, q) => off(p) - off(q));
}

/** The lowest and highest figure of these candidates (places, or rooms), and which gives each. Null without any figure. */
export function rangeOver(candidates, figureOf) {
  let range = null;
  for (const one of candidates) {
    const value = figureOf(one);
    if (value == null) continue;
    range ??= { low: value, high: value, lowAt: one, highAt: one };
    if (value < range.low) Object.assign(range, { low: value, lowAt: one });
    if (value > range.high) Object.assign(range, { high: value, highAt: one });
  }
  return range;
}

/** The distance from a point to the line from a to b. */
const off = (p, a, b) => {
  const way = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, dot([p[0] - a[0], p[1] - a[1]], way) / (dot(way, way) || 1)));
  return apart(p, add(a, way, k));
};

/** The loudest of the city's points on this side of a flat: each point belongs to the wall of the house nearest to it. */
function nightOn({ a, b, out }, points) {
  const here = points.filter((p) => dot(p.out, out) > 0.7 && off(p.at, a, b) <= 1.5);
  return here.length ? Math.max(...here.map((p) => p.db)) : null;
}

/**
 * house: the register's ground, as sunHours() takes it. noise: the night figure's places. floor: { value, sure } or null,
 * 0 the ground floor. size: m2 or null. map, north: as packages/plan-reader/sheet/shapes.js gives them, or null.
 * set: { at }, where the visitor put it, or null. See tests/place.test.mjs for what comes back.
 */
export function placeOf({ house, noise, floor, size, map, north, set }) {
  const { centre, floors } = house, local = (ring) => ring.map(([e, n]) => [e - centre[0], n - centre[1]]);
  const rings = [house.outline, ...(house.holes ?? [])].map(local), others = house.around.map((h) => local(h.outline));
  const shape = {
    rings,
    inside: (p) => inRing(p, rings[0]) && !rings.slice(1).some((hole) => inRing(p, hole)),
    built: (p) => others.some((ring) => inRing(p, ring)),
  };
  const known = floor?.sure && Number.isInteger(floor.value) && floor.value >= 0 && floor.value < floors ? floor.value : null;

  // The compass only decides between the ends and sides the outline has.
  const axes = map ? axesOf(rings[0], floors) : [];
  const fit = map && north ? axes.find((axis) => between(axis, map.houseAxis - north.deg) <= FITS) : undefined;
  const reading = map && north ? (fit === undefined ? "misread" : "fits") : null;
  const sheet = fit !== undefined && north.sure;

  let found = placesIn(shape, size > 0 ? size : SMALL);
  if (set) {
    const near = [...found].sort((p, q) => apart(p.at, set.at) - apart(q.at, set.at))[0];
    found = near ? [{ at: [...set.at], sides: near.sides }] : [];
  } else if (map) {
    const each = (sheet ? [fit] : axes).map((degrees) => marked(found, map, degrees, rings[0]));
    found = sheet ? each[0].slice(0, 1) : [...new Set(each.flat())];
  }
  const level = known === null ? "a" : set || sheet ? "c" : "b";
  const places = found.map(({ at, sides }) => ({ at, faces: [...new Set(sides.map((s) => compass(s.out)))] }));
  const walls = found.flatMap(({ sides }, i) => sides.map((side) => ({ ...side, place: places[i] })));

  const range = (list, figureOf, figures) => {
    const got = rangeOver(list, figureOf);
    return got && { low: got.low, high: got.high, lowAt: got.lowAt.place, highAt: got.highAt.place, figures };
  };
  const single = (figureOf, name) => (level === "c"
    ? [...new Map(walls.map((w) => [compass(w.out), figureOf(w)])).entries()].filter(([, v]) => v !== null).map(([faces, v]) => ({ faces, [name]: v }))
    : null);

  const hours = wallSun(house), sunOn = (w, n) => hours(add(add(w.mid, w.out, 0.5), centre), w.out, n);
  // A higher floor never has less sun, so the lowest and the highest floor hold every floor between.
  const onFloors = walls.flatMap((w) => (known === null ? [0, floors - 1] : [known]).map((n) => ({ ...w, n })));

  const outside = rings.flatMap((ring, r) => wallsOf(ring).map((w) => ({ ...w, out: r ? [-w.out[0], -w.out[1]] : w.out })));
  const points = (noise ?? []).map(([e, n, db]) => ({ at: [e, n], db, out: outside.reduce((best, w) => (off([e, n], w.a, w.b) < off([e, n], best.a, best.b) ? w : best)).out }));

  // The one place marked "Estimate": the one the map's mark is nearest to, else the one nearest to the middle of the house.
  const estimate = level !== "b" ? null : map ? places[0] ?? null : [...places].sort((p, q) => Math.hypot(...p.at) - Math.hypot(...q.at))[0] ?? null;
  const why = known === null ? WHY.floor : set ? WHY.visitor : sheet ? WHY.sheet : !map ? WHY.open : reading === "misread" ? WHY.misread : WHY.north;
  return {
    level, why, from: set ? "visitor" : level === "c" ? "sheet" : null, places, estimate, compass: reading,
    sun: range(onFloors, (w) => sunOn(w, w.n), single((w) => sunOn(w, known), "hours")),
    night: range(walls, (w) => nightOn(w, points), single((w) => nightOn(w, points), "db")),
  };
}

/** Printed on the plan against typed by the visitor: null when they agree, else ask once which one is right. */
export function disagree(fact, printed, typed) {
  if ([printed, typed].some((v) => v == null || v === "")) return null;
  const plain = (text) => String(text).trim().replace(/\s+/g, " ").toLowerCase();
  // a size counts as the same when the printed one, rounded to as many decimals as were typed, is what was typed
  const same = fact === "size" ? Number(Number(printed).toFixed((String(typed).split(".")[1] ?? "").length)) === Number(typed) : plain(printed) === plain(typed);
  return same ? null : { ask: "once", printed, typed };
}
