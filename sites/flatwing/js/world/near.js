// The houses around any Berlin address, from the city's register of buildings (ALKIS).
// No three.js and no page in here, so it can run in a worker as it is.
//
// The first request gives the floors of the house, its outline for the flat map, and the houses within 150 m for the 3D.
// ringOf() asks for the rest, out to 300 m, while the visitor already looks. kept.js keeps both answers for 30 days.
import { middle } from "./houses.js";
import * as kept from "./kept.js";
import { areaOf, inside } from "./shapes.js";
import { runSteps } from "./steps.js";

/** Metres around the address. The samples reach 303 to 331 m (analysis-rendering, 24 December 2026). */
export const RADIUS = 300;
/** Metres that are asked for first: 8.5 to 36 kB instead of 33 to 117 (analysis-building-data, 24 December 2026). */
export const FIRST = 150;
/** After this many ms the register counts as silent. */
export const PATIENCE = 10_000;
export const SOURCE = "Berlin city register of buildings (ALKIS, field aog)";

const GARAGE_OR_SHED = /garage|lager|schuppen|umform|carport/i;
const PART = 50; // m²: a higher part of a building that is smaller is a staircase or a lift, not the house
const TOWER = 1.5; // a part this many times as high as its building is a tower on it. A lower one is only a raised piece of the roof
const WALL = 3; // metres: a shorter piece of wall says nothing about where the street is
const SLICE = 40; // records in one step
const BUDGET = 4; // ms of work at a time, as beside a moving picture (index.js)

const within = ([east, north], metres) => `DWITHIN(geom,POINT(${east} ${north}),${metres},meters)`;
/** Only three fields: with all of them the answer is about a fifth larger. beyond: without what is already there up to this distance. */
export const requestFor = (at, metres = RADIUS, beyond = 0) => "https://gdi.berlin.de/services/wfs/alkis_gebaeude?service=WFS&version=2.0.0&request=GetFeature"
  + "&typeNames=alkis_gebaeude:gebaeude&outputFormat=application/json&count=5000&propertyName=geom,aog,bezgfk"
  + `&cql_filter=${encodeURIComponent(within(at, metres) + (beyond ? ` AND NOT ${within(at, beyond)}` : ""))}`;

const edges = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
const holds = ([outline, ...holes], [x, y]) => inside(outline, x, y) && !holes.some((hole) => inside(hole, x, y));
const partsOf = (geometry) => (geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : []);

/** Metres from a point to a piece of wall. */
function away([x, y], [[ax, ay], [bx, by]]) {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

/**
 * The street side of a house, as [east, north] of length 1 from the house to its street.
 * The register puts the address at the entrance, so the street is on the side of the middle where the address is: the
 * wall there that is nearest to it. With the address in the middle nothing can be told: then the longest wall. A wall
 * against another house never faces a street, unless there is no other.
 */
export function streetOf(outline, at, others = []) {
  const turn = Math.sign(areaOf(outline)) || 1, centre = middle(outline);
  const walls = edges(outline).map(([a, b]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [(turn * (b[1] - a[1])) / long, (turn * (a[0] - b[0])) / long];
    return { wall: [a, b], long, out, before: [(a[0] + b[0]) / 2 + out[0], (a[1] + b[1]) / 2 + out[1]] };
  });
  const some = (list, test) => { const left = list.filter(test); return left.length ? left : list; };
  const free = some(some(walls, (w) => w.long >= WALL), (w) => !others.some((ring) => inside(ring, ...w.before)));
  const to = [at[0] - centre[0], at[1] - centre[1]], there = free.filter((w) => w.out[0] * to[0] + w.out[1] * to[1] > 0);
  if (Math.hypot(...to) < 1 || !there.length) return free.reduce((best, w) => (w.long > best.long ? w : best)).out;
  return there.reduce((best, w) => (away(at, w.wall) < away(at, best.wall) ? w : best)).out;
}

/** The buildings of one record: { rings, outline, holes, floors or null, part }. None for a garage or a shed. */
function buildingsIn({ geometry, properties: { aog, bezgfk } }) {
  if (GARAGE_OR_SHED.test(bezgfk ?? "")) return [];
  return partsOf(geometry).map((rings) => ({ rings, outline: rings[0], ...(rings.length > 1 && { holes: rings.slice(1) }), floors: aog > 0 ? aog : null, part: bezgfk === null }));
}

/** The neighbours in the answer for the ring, sorted in small steps into `list`, without those that are there already. */
export function* siftRing(features, there, list) {
  const key = ({ outline, floors }) => `${outline[0]} ${outline[1]} ${outline.length} ${floors}`;
  let known;
  yield () => { known = new Set(there.map(key)); };
  const sort = (feature) => {
    for (const { rings, part, ...b } of buildingsIn(feature)) if (b.floors && !part && !known.has(key(b))) list.push(b);
  };
  for (let i = 0; i < features.length; i += SLICE) yield () => features.slice(i, i + SLICE).forEach(sort);
}

// What kept.js keeps of a record: [is it a part, floors or 0, its polygons as rings of whole millimetres from the centre,
// each corner counted from the one before]. No garages and sheds. It comes back exactly as the register gave it.
const packed = (feature, [east, north]) => {
  const all = buildingsIn(feature);
  if (!all.length) return null;
  return [all[0].part ? 1 : 0, all[0].floors ?? 0, ...all.map(({ rings }) => rings.map((ring) => {
    let x = 0, y = 0;
    return ring.flatMap(([e, n]) => { const to = [Math.round((e - east) * 1000), Math.round((n - north) * 1000)], step = [to[0] - x, to[1] - y]; [x, y] = to; return step; });
  }))];
};
const unpacked = ([part, floors, ...polygons], [east, north]) => ({
  properties: { bezgfk: part ? null : "", aog: floors || null },
  geometry: { type: "MultiPolygon", coordinates: polygons.map((rings) => rings.map((steps) => {
    const ring = [];
    for (let i = 0, x = 0, y = 0; i < steps.length; i += 2) { x += steps[i]; y += steps[i + 1]; ring.push([Math.round(east * 1000 + x) / 1000, Math.round(north * 1000 + y) / 1000]); }
    return ring;
  })) },
});
function* sliced(from, to, change) {
  for (let i = 0; i < from.length; i += SLICE) yield () => { for (const one of from.slice(i, i + SLICE)) { const got = change(one); if (got) to.push(got); } };
}

/**
 * The register's answer for one part of a tile: { features, centre, date }, from the browser's storage or from the network.
 * centre: the address it was asked for, at most 57 m from the one that is asked now. Rejects like the network does.
 */
async function answerFor(part, tile, centre, url, get, patience, since, usable = () => true) {
  const old = await kept.read(part, tile);
  if (old && usable(old)) {
    const features = [];
    const whole = await inTurns(sliced(old.rows, features, (row) => unpacked(row, old.centre))).then(() => true, () => false);
    if (whole) return { features, centre: old.centre, date: old.date };
  }
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("late")), patience); });
  try {
    const { features } = await Promise.race([get(url), late]), date = today(), rows = [];
    if (globalThis.caches && features.length) inTurns(sliced(features, rows, (f) => packed(f, centre))).then(() => kept.write(part, tile, { centre, date, rows }, { since })).catch(() => {});
    return { features, centre, date };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sorts an answer of the register in small steps for runSteps(). `found` gets
 *   floors   the most floors of a building that holds the address, for the listing check. Left out when none has a number
 *   outline  the outer rings of the buildings that hold the address, for the flat map
 *   ground   the whole building, or the tower on it that holds the address (TOWER). What houseFrom() needs: { centre, outline, floors, street, around: [{ outline, floors }] }, or null without floors
 *            `holes` stands beside an `outline` that has courtyards: their rings
 *   around   the neighbours alone, for the flat map
 * and stays empty when no building holds the address. Left out of the neighbours: parts of buildings (the register
 * gives them no use, bezgfk is null), garages and sheds, and buildings without a number of floors.
 */
export function* sift(features, at, found) {
  const homes = [], near = [];
  const sort = (feature) => {
    const parts = buildingsIn(feature), own = parts.some(({ rings }) => holds(rings, at));
    for (const { rings, ...one } of parts) {
      const { floors, part } = one;
      if (own) homes.push({ ...one, here: holds(rings, at) });
      if (floors && !part) near.push(one);
    }
  };
  for (let i = 0; i < features.length; i += SLICE) yield () => features.slice(i, i + SLICE).forEach(sort);
  yield () => {
    if (!homes.length) return;
    // The whole building, or a tower on it: its outline goes with its own floors.
    const here = homes.filter((b) => b.here && b.floors).sort((a, b) => b.floors - a.floors);
    const whole = here.find((b) => !b.part), part = here.find((b) => b.part && Math.abs(areaOf(b.outline)) >= PART);
    const own = part && (!whole || part.floors >= TOWER * whole.floors) ? part : whole;
    const floors = Math.max(...homes.map((b) => b.floors ?? 0));
    const around = near.filter((b) => b.outline !== own?.outline).map(({ part, ...b }) => b);
    Object.assign(found, { ...(floors && { floors }), outline: homes.map((b) => b.outline), around, ground: null });
    if (own) found.ground = { centre: at, outline: own.outline, floors: own.floors, around, ...(own.holes && { holes: own.holes }) };
  };
  yield () => {
    const { ground, around } = found;
    if (ground) ground.street = streetOf(ground.outline, at, around.map((b) => b.outline));
  };
}

/** Steps outside the frames of the picture: some ms of work, then the browser has its turn. Goes on in a hidden tab too. */
function inTurns(steps) {
  let first = true;
  return runSteps(steps, { budget: BUDGET, frame: (work) => { if (first) { first = false; work(); } else setTimeout(work); } }).done;
}

/** The day in Berlin, as 2026-12-24. */
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

const wide = new WeakMap(); // for ringOf(): how the ground of a house was asked for

/**
 * The house at an address and what stands within 150 m of it, with one request, or none when kept.js still has it.
 * A city figure { value, source, date }, where value is what sift() finds and date the day the register was read. It never
 * rejects: without a value there is a reason in words, and `why`: "late", "failed", or "none" when no building holds the address.
 * get: fetches a URL and gives the parsed JSON.
 */
export async function buildingsAt(at, get, { patience = PATIENCE } = {}) {
  try {
    const since = kept.mark(); // the ring belongs to this look-up too
    const tile = kept.tileOf(at), { features, centre, date } = await answerFor("near", tile, at, requestFor(at, FIRST), get, patience, since), found = {};
    await inTurns(sift(features, at, found));
    if (!found.outline) return { value: null, source: SOURCE, date, why: "none", reason: "the register has no building at this address" };
    if (found.ground) wide.set(found.ground, { tile, centre, get, patience, since });
    return { value: found, source: SOURCE, date };
  } catch (error) {
    const slow = error.message === "late" || error.name === "TimeoutError";
    return { value: null, source: SOURCE, why: slow ? "late" : "failed", reason: slow ? "the source did not answer in time" : "the source could not be read" };
  }
}

/**
 * The neighbours from there out to 300 m, for a `ground` that buildingsAt() gave: a promise of [{ outline, floors, holes }],
 * the same one for everybody who asks. Empty when the register does not answer: then the picture ends nearer, and the next
 * call asks again. Null for a ground from somewhere else.
 */
export function ringOf(ground) {
  const from = wide.get(ground);
  if (!from) return null;
  return (from.ring ??= (async () => {
    const list = [], { tile, centre, get, patience, since } = from;
    try {
      const { features } = await answerFor("far", tile, centre, requestFor(centre, RADIUS, FIRST), get, patience, since, (old) => String(old.centre) === String(centre));
      await inTurns(siftRing(features, [ground, ...ground.around], list));
      return list;
    } catch {
      from.ring = null;
      return [];
    }
  })());
}

/**
 * The ring for a `house` that buildingsAt() gave, as a city figure { value, source, date }. An empty ring and one that did
 * not come are not the same: the second has no value and a reason. It asks for nothing that ringOf() has asked for already.
 */
export async function ringFigure({ value, date }) {
  const ground = value?.ground, asked = ground ? ringOf(ground) : null, houses = asked ? await asked : [];
  if (asked && wide.get(ground).ring !== asked) return { value: null, source: SOURCE, reason: "the houses 150 to 300 m away could not be read, and a tall one can take the sun" };
  return { value: houses, source: SOURCE, date };
}
