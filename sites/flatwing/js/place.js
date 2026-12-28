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
const JOG = 4; // metres: a step this small does not end a front
const SAME = { hours: 1, db: 2 }; // places further apart than this are not one answer
const TIE = 1; // metres: a spot the visitor set that is this nearly as close to another side names none

const WHY = {
  floor: "Your floor is not known, so every floor of the house counts.",
  open: "Your floor is known, but not where on it the flat is. The figures cover every place it could be.",
  north: "The small map marks your flat, but north was not read for sure. Both ends and both sides count.",
  several: "The small map marks your flat, but more than one place fits the mark. The figures cover each of them.",
  hidden: "The small map marks a side with no open wall near the mark, such as one built against a neighbour. The figures cover what is near it.",
  misread: "The compass on the sheet does not fit the house, so it counts as not read. Both ends and both sides count.",
  sheet: "Read from the small map and the compass on your sheet.",
  visitor: "You placed it here.",
  between: "Your spot is halfway between two sides, or two places that look different ways, so each of them counts.",
  outside: "Your spot is not inside the house, so it was not used.",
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

/** How long the front is that wall i is a piece of: the walls that look the same way, across small jogs. */
function frontOf(walls, i) {
  const { a, b, long, out } = walls[i], along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  let low = 0, high = long;
  for (const step of [1, walls.length - 1]) {
    for (let k = 1; k < walls.length; k++) {
      const w = walls[(i + k * step) % walls.length];
      if (dot(w.out, out) > 0.9 && Math.abs(dot(add(w.mid, a, -1), out)) <= JOG) {
        for (const end of [w.a, w.b]) { const x = dot(add(end, a, -1), along); low = Math.min(low, x); high = Math.max(high, x); }
      } else if (w.long > JOG) break;
    }
  }
  return high - low;
}

/**
 * Every place a flat of this size could be: a rectangle behind a wall, one side deep or through the house, slid along the
 * wall. { at, sides: [{ a, b, out }] }, the sides being its outside walls with no other house built against them.
 */
function placesIn({ rings, inside, built }, size) {
  const all = rings.flatMap(edges);
  const find = (squeeze) => {
    const found = new Map();
    rings.forEach((ring, r) => wallsOf(straight(ring)).forEach(({ a, b, long, out }, i, walls) => {
      const front = frontOf(walls, i);
      const into = r ? out : [-out[0], -out[1]], along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      for (let s = STEP / 2; s < long; s += STEP) {
        const deep = depth(add(add(a, along, s), into, 0.05), into, all) + 0.05;
        if (!(deep >= 3 && deep < Infinity)) continue;
        for (const d of deep <= 8 ? [deep] : deep <= THROUGH ? [deep / 2, deep] : [SINGLE]) {
          if (!squeeze && size / d > front + 0.1) continue;
          const full = Math.min(size / d, long); // wider than this piece: it runs on along the front
          // the first and the last place of a wall stand against its ends
          const start = s - STEP < STEP / 2 ? full / 2 : s + STEP >= long ? long - full / 2 : Math.max(full / 2, Math.min(long - full / 2, s));
          const point = (x, y) => add(add(a, along, x), into, y);
          const fits = ([from, wide]) => {
            const left = from - wide / 2, right = from + wide / 2, x = Math.min(0.5, wide / 4);
            return left > -0.01 && right < long + 0.01 &&
              [point(from, d / 2), point(left + x, 0.3), point(right - x, 0.3), point(left + x, d - 0.3), point(right - x, d - 0.3)].every(inside);
          };
          // Where a front ends at a slant, a corner falls outside: the place is shifted inwards, or trimmed, not left out.
          let got = [start, full];
          for (let cut = 0.5; !fits(got) && cut <= full / 2; cut += 0.5) {
            got = [[start + cut, full], [start - cut, full], [start + cut / 2, full - cut], [start - cut / 2, full - cut]].find(fits) ?? got;
          }
          if (!fits(got)) continue;
          const [from, wide] = got, at = point(from, d / 2), left = from - wide / 2, right = from + wide / 2;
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

/** The places the small map allows, when the drawn house runs towards `degrees`, the nearest to its mark first; and
 * whether any of them is on the marked side. */
function marked(places, { along, side }, degrees, outline) {
  const u = towards(degrees), left = [-u[1], u[0]], ends = outline.map((p) => dot(p, u)), from = Math.min(...ends), long = Math.max(...ends) - from;
  const faces = (p, way) => p.sides.some((s) => dot(s.out, way) > 0.7), right = [u[1], -u[0]];
  const [mine, other] = side === "right" ? [right, left] : [left, right];
  // one side is also a half of the house: a courtyard wall of the other wing looks the same way (1 m for a flat right through).
  // The half is that of the house where the place is, across it: in an L the other wing's end does not count.
  const middle = (p) => {
    const x = dot(p.at, u);
    const wide = edges(outline).flatMap(([a, b]) => {
      const i = dot(a, u), j = dot(b, u);
      return (i > x) !== (j > x) ? [dot(a, mine) + ((dot(b, mine) - dot(a, mine)) * (x - i)) / (j - i)] : [];
    });
    return (Math.min(...wide) + Math.max(...wide)) / 2;
  };
  const here = (p) => faces(p, mine) && dot(p.at, mine) > middle(p) - 1;
  const tests = side === "both" ? [(p) => faces(p, left) && faces(p, right)] : [(p) => here(p) && !faces(p, other), here];
  // a side is read only where one of its places is at the mark: never one far along the house
  const off = (p) => Math.abs((dot(p.at, u) - from) / long - along);
  const hit = tests.map((test) => places.filter(test)).find((list) => list.some((p) => off(p) <= NEAR)), across = hit ?? places;
  const least = Math.min(...across.map(off));
  return { matched: Boolean(hit), near: across.filter((p) => off(p) <= Math.max(NEAR, least + 0.02)).sort((p, q) => off(p) - off(q)) };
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

/** The point of the line from a to b nearest to p, and the distance to it. */
const foot = (p, a, b) => {
  const way = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, dot([p[0] - a[0], p[1] - a[1]], way) / (dot(way, way) || 1)));
  return add(a, way, k);
};
const off = (p, a, b) => apart(p, foot(p, a, b));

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
  const outside = rings.flatMap((ring, r) => wallsOf(ring).map((w) => ({ ...w, out: r ? [-w.out[0], -w.out[1]] : w.out })));
  const known = floor?.sure && Number.isInteger(floor.value) && floor.value >= 0 && floor.value < floors ? floor.value : null;

  // The compass only decides between the ends and sides the outline has.
  const axes = map ? axesOf(rings[0], floors) : [];
  const fit = map && north ? axes.find((axis) => between(axis, map.houseAxis - north.deg) <= FITS) : undefined;
  const reading = map && north ? (fit === undefined ? "misread" : "fits") : null;
  const sheet = fit !== undefined && north.sure;

  const points = (noise ?? []).map(([e, n, db]) => ({ at: [e, n], db, out: outside.reduce((best, w) => (off([e, n], w.a, w.b) < off([e, n], best.a, best.b) ? w : best)).out }));
  const hours = wallSun(house);
  // a place trimmed at a slanted end has a side just inside the house: its sun is that of the real wall there
  const onWall = ({ mid, out }) => outside.filter((w) => dot(w.out, out) > 0.7).map((w) => foot(mid, w.a, w.b))
    .reduce((best, p) => (apart(p, mid) < apart(best, mid) ? p : best), [Infinity, Infinity]);
  const sunOn = (w, n) => { const at = onWall(w); return hours(add(add(apart(at, w.mid) < 1 ? at : w.mid, w.out, 0.5), centre), w.out, n); };
  const levels = known === null ? [0, floors - 1] : [known]; // a higher floor never has less sun: these two hold every floor between
  // Whether these places give one answer: the same outside walls, and about the same figures on each.
  const alike = (list) => new Set(list.map((p) => [...new Set(p.sides.map((s) => compass(s.out)))].sort().join())).size === 1 &&
    [...Map.groupBy(list.flatMap((p) => p.sides), (s) => compass(s.out)).values()].every((sides) => [
      ...levels.map((n) => [rangeOver(sides, (w) => sunOn(w, n)), SAME.hours]), [rangeOver(sides, (w) => nightOn(w, points)), SAME.db],
    ].every(([got, most]) => !got || got.high - got.low <= most));

  let found = placesIn(shape, size > 0 ? size : SMALL), one = false, hidden = false;
  // The visitor's spot places the flat only if it is in the house and names a side.
  let spot = null; // "visitor", "between" or "outside"
  const near = set ? outside.map((w) => ({ out: w.out, far: off(set.at, w.a, w.b) })).sort((p, q) => p.far - q.far) : [];
  if (set) spot = !shape.inside(set.at) && near[0].far > 0.5 ? "outside" : "visitor";
  if (spot === "visitor") {
    const byFar = [...found].sort((p, q) => apart(p.at, set.at) - apart(q.at, set.at));
    // as near to the wall across the house as to this one, or as near to a place that looks other ways
    // a flat right through reaches both, so its spot between them names no other place
    const reaches = (w) => byFar[0]?.sides.some((s) => dot(s.out, w.out) > 0.7);
    const across = near.find((w) => dot(w.out, near[0].out) < -0.7 && w.far - near[0].far < TIE && !(reaches(near[0]) && reaches(w)));
    const looks = (p) => [...new Set(p.sides.map((s) => compass(s.out)))].sort().join();
    const ties = byFar.filter((p) => apart(p.at, set.at) - apart(byFar[0].at, set.at) < TIE);
    if (across || new Set(ties.map(looks)).size > 1 || !byFar.length) {
      spot = "between";
      const sides = across ? [near[0], across].map((w) => byFar.find((p) => p.sides.some((s) => dot(s.out, w.out) > 0.7))) : [];
      found = [...new Set([...ties, ...sides.filter(Boolean)])];
    } else found = [{ at: [...set.at], sides: byFar[0].sides }];
  } else if (map) {
    const each = (sheet ? [fit] : axes).map((degrees) => marked(found, map, degrees, rings[0]));
    hidden = sheet && !each[0].matched;
    one = sheet && each[0].matched && alike(each[0].near);
    found = one ? each[0].near.slice(0, 1) : [...new Set(each.flatMap((m) => m.near))];
  }
  const placed = spot === "visitor";
  const level = known === null ? "a" : placed || one ? "c" : "b";
  const places = found.map(({ at, sides }) => ({ at, faces: [...new Set(sides.map((s) => compass(s.out)))] }));
  const walls = found.flatMap(({ sides }, i) => sides.map((side) => ({ ...side, place: places[i] })));

  const range = (list, figureOf, figures) => {
    const got = rangeOver(list, figureOf);
    return got && { low: got.low, high: got.high, lowAt: got.lowAt.place, highAt: got.highAt.place, figures };
  };
  const single = (figureOf, name) => (level === "c"
    ? [...new Map(walls.map((w) => [compass(w.out), figureOf(w)])).entries()].filter(([, v]) => v !== null).map(([faces, v]) => ({ faces, [name]: v }))
    : null);

  const onFloors = walls.flatMap((w) => levels.map((n) => ({ ...w, n })));

  // The one place marked "Estimate": the one the map's mark is nearest to, else the one nearest to the middle of the house.
  const estimate = level !== "b" ? null : map || spot === "between" ? places[0] ?? null : [...places].sort((p, q) => Math.hypot(...p.at) - Math.hypot(...q.at))[0] ?? null;
  const read = known === null ? WHY.floor : placed || spot === "between" ? WHY[spot] : one ? WHY.sheet : !map ? WHY.open : sheet ? WHY[hidden ? "hidden" : "several"] : reading === "misread" ? WHY.misread : WHY.north;
  // a spot outside the house changes nothing but the reason
  const why = spot === "outside" ? `${WHY.outside} ${read}` : read;
  // a wall the city gives no figure for: the range is not complete, and low equal to high is not the flat's figure
  const night = range(walls, (w) => nightOn(w, points), single((w) => nightOn(w, points), "db"));
  if (night) night.partial = walls.some((w) => nightOn(w, points) === null);
  return {
    level, why, from: placed ? "visitor" : level === "c" ? "sheet" : null, places, estimate, compass: reading,
    sun: range(onFloors, (w) => sunOn(w, w.n), single((w) => sunOn(w, known), "hours")),
    night,
  };
}

/** Printed on the plan against typed by the visitor: null when they agree, else ask once which one is right. */
export function disagree(fact, printed, typed) {
  if ([printed, typed].some((v) => v == null || v === "")) return null;
  // sizes and rooms may be typed with a German decimal comma
  const figure = fact === "size" || fact === "rooms", dotted = (v) => (figure ? String(v).trim().replace(",", ".") : String(v));
  const plain = (text) => dotted(text).trim().replace(/\s+/g, " ").toLowerCase();
  // a size counts as the same when the printed one, rounded to as many decimals as were typed, is what was typed
  const same = fact === "size" ? Number(Number(dotted(printed)).toFixed((dotted(typed).split(".")[1] ?? "").length)) === Number(dotted(typed)) : plain(printed) === plain(typed);
  return same ? null : { ask: "once", printed, typed };
}
