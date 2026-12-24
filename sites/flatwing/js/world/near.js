// The houses around any Berlin address, from the city's register of buildings (ALKIS).
// No three.js and no page in here: a cache or a worker can stand around it later.
//
// One request gives the floors of the house, its outline for the flat map, and the neighbourhood for the 3D.
import { middle } from "./houses.js";
import { runSteps } from "./steps.js";

/** Metres around the address. The samples reach 303 to 331 m (analysis-rendering, 24 December 2026). */
export const RADIUS = 300;
/** After this many ms the register counts as silent. */
export const PATIENCE = 10_000;
export const SOURCE = "Berlin city register of buildings (ALKIS, field aog)";

const GARAGE_OR_SHED = /garage|lager|schuppen|umform|carport/i;
const PART = 50; // m²: a higher part of a building that is smaller is a staircase or a lift, not the house
const WALL = 3; // metres: a shorter piece of wall says nothing about where the street is
const SLICE = 40; // records in one step
const BUDGET = 4; // ms of work at a time, as beside a moving picture (index.js)

/** Only three fields: with all of them the answer is about a fifth larger. */
export const requestFor = ([east, north], metres = RADIUS) => "https://gdi.berlin.de/services/wfs/alkis_gebaeude?service=WFS&version=2.0.0&request=GetFeature"
  + "&typeNames=alkis_gebaeude:gebaeude&outputFormat=application/json&count=5000&propertyName=geom,aog,bezgfk"
  + `&cql_filter=${encodeURIComponent(`DWITHIN(geom,POINT(${east} ${north}),${metres},meters)`)}`;

const edges = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
const areaOf = (ring) => edges(ring).reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0) / 2; // above 0: against the clock
const inRing = ([x, y], ring) => edges(ring).reduce((odd, [[ax, ay], [bx, by]]) => ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd), false);
const holds = ([outer, ...holes], point) => inRing(point, outer) && !holes.some((hole) => inRing(point, hole));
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
  const free = some(some(walls, (w) => w.long >= WALL), (w) => !others.some((ring) => inRing(w.before, ring)));
  const to = [at[0] - centre[0], at[1] - centre[1]], there = free.filter((w) => w.out[0] * to[0] + w.out[1] * to[1] > 0);
  if (Math.hypot(...to) < 1 || !there.length) return free.reduce((best, w) => (w.long > best.long ? w : best)).out;
  return there.reduce((best, w) => (away(at, w.wall) < away(at, best.wall) ? w : best)).out;
}

/**
 * Sorts an answer of the register in small steps for runSteps(). `found` gets
 *   floors   the most floors of a building that holds the address, for the listing check. Left out when none has a number
 *   outline  the outer rings of the buildings that hold the address, for the flat map
 *   ground   what houseFrom() needs: { centre, outline, floors, street, around: [{ outline, floors }] }, or null without floors
 *   around   the neighbours alone, for the flat map
 * and stays empty when no building holds the address. Left out of the neighbours: parts of buildings (the register
 * gives them no use, bezgfk is null), garages and sheds, and buildings without a number of floors.
 */
export function* sift(features, at, found) {
  const homes = [], near = [];
  const sort = ({ geometry, properties: { aog, bezgfk } }) => {
    const parts = partsOf(geometry), floors = aog > 0 ? aog : null, part = bezgfk === null;
    if (GARAGE_OR_SHED.test(bezgfk ?? "")) return;
    const own = parts.some((rings) => holds(rings, at));
    for (const rings of parts) {
      const one = { outline: rings[0], floors, part };
      if (own) homes.push({ ...one, here: holds(rings, at) });
      if (floors && !part) near.push(one);
    }
  };
  for (let i = 0; i < features.length; i += SLICE) yield () => features.slice(i, i + SLICE).forEach(sort);
  yield () => {
    if (!homes.length) return;
    // The whole building, or a part of it that stands higher, such as a tower: its outline goes with its own floors.
    const [own] = homes.filter((b) => b.here && b.floors && (!b.part || Math.abs(areaOf(b.outline)) >= PART)).sort((a, b) => b.floors - a.floors || a.part - b.part);
    const floors = Math.max(...homes.map((b) => b.floors ?? 0));
    const around = near.filter((b) => b.outline !== own?.outline).map(({ outline, floors }) => ({ outline, floors }));
    Object.assign(found, { ...(floors && { floors }), outline: homes.map((b) => b.outline), around, ground: null });
    if (own) found.ground = { centre: at, outline: own.outline, floors: own.floors, around };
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

/**
 * Asks the register once. A city figure { value, source, date }, where value is what sift() finds. It never rejects:
 * without a value there is a reason in words, and `why`: "late", "failed", or "none" when no building holds the address.
 * get: fetches a URL and gives the parsed JSON.
 */
export async function buildingsAt(at, get, { patience = PATIENCE } = {}) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("late")), patience); });
  try {
    const { features } = await Promise.race([get(requestFor(at)), late]), found = {}, date = today();
    await inTurns(sift(features, at, found));
    if (!found.outline) return { value: null, source: SOURCE, date, why: "none", reason: "the register has no building at this address" };
    return { value: found, source: SOURCE, date };
  } catch (error) {
    const slow = error.message === "late" || error.name === "TimeoutError";
    return { value: null, source: SOURCE, why: slow ? "late" : "failed", reason: slow ? "the source did not answer in time" : "the source could not be read" };
  } finally {
    clearTimeout(timer);
  }
}
