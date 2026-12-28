// Hours of sun on the walls of one house on three days under a clear sky, from the outlines and floors the city's
// register gives (world/near.js). No page and no 3D in here.
// Coordinates are metres, east and north (EPSG:25833; its north is about 1 degree off true north in Berlin).
import { edges, heights, median, sideOf, wallsOf } from "./walls.js";

const LATITUDE = 52.52; // Berlin
/** The sun on the 21st of these months, degrees north of the equator. */
const DECLINATION = { march: 0.2, june: 23.44, december: -23.44 };
const STEP = 10; // minutes
const WINDOW = 1.5; // metres above the floor
const BEFORE = 0.5; // metres in front of the wall
const rad = Math.PI / 180;

/** Where the sun stands on a day, every 10 minutes it is up: [east, north, climb], climb in metres per metre of way. */
const pathOn = (declination) => Array.from({ length: (24 * 60) / STEP }, (_, i) => (-180 + (i + 0.5) * STEP * 0.25) * rad).map((hour) => {
  const sinD = Math.sin(declination * rad), cosD = Math.cos(declination * rad), sinL = Math.sin(LATITUDE * rad), cosL = Math.cos(LATITUDE * rad);
  const up = sinL * sinD + cosL * cosD * Math.cos(hour);
  const east = -cosD * Math.sin(hour), north = sinD * cosL - cosD * sinL * Math.cos(hour), flat = Math.hypot(east, north);
  return [east / flat, north / flat, up / flat];
}).filter(([, , climb]) => climb > 0);
const PATHS = Object.entries(DECLINATION).map(([date, declination]) => [date, pathOn(declination)]);

/** Whether a point lies inside an outline. */
export const inRing = ([x, y], ring) => edges(ring).reduce((odd, [[ax, ay], [bx, by]]) => ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd), false);

/** The height above which a point has the sun: what the houses in the way leave. The sun only climbs, so each wall counts where the way meets it. */
function shadeAt([x, y], [east, north, climb], walls) {
  let shade = 0;
  for (const { ax, ay, dx, dy, roof } of walls) {
    if (roof <= shade) continue;
    const cross = east * dy - north * dx;
    if (!cross) continue;
    const way = ((ax - x) * dy - (ay - y) * dx) / cross, along = ((ax - x) * north - (ay - y) * east) / cross;
    if (way > 0 && along >= 0 && along <= 1) shade = Math.max(shade, roof - way * climb);
  }
  return shade;
}

const windowOf = (n) => heights(n).floor + WINDOW;
/** The walls of these houses that can shade, each with its roof. */
const shading = (houses) => houses.flatMap((h) => edges(h.outline).map(([[ax, ay], [bx, by]]) => ({ ax, ay, dx: bx - ax, dy: by - ay, roof: heights(h.floors).roof })));
/** For a point before a wall that looks `out`: the shade at each step of this path on which the sun is in front of the wall. */
function shadesOn(path, at, out, houses) {
  const before = houses.filter(({ ax, ay, dx, dy }) => Math.max((ax - at[0]) * out[0] + (ay - at[1]) * out[1], (ax + dx - at[0]) * out[0] + (ay + dy - at[1]) * out[1]) > 0);
  return path.filter((sun) => sun[0] * out[0] + sun[1] * out[1] > 0).map((sun) => shadeAt(at, sun, before));
}
const hoursOn = (shades, n) => Math.round((shades.filter((shade) => shade <= windowOf(n)).length * STEP) / 6) / 10;

/** For any point before a wall of this ground (place.js): (at, out, floor) gives its hours of sun on 21 March. */
export function wallSun({ outline, holes = [], floors, around }) {
  const houses = shading([{ outline, floors }, ...holes.map((hole) => ({ outline: hole, floors })), ...around]), seen = new Map();
  return (at, out, n) => {
    const key = [...at, ...out].map((v) => v.toFixed(1)).join();
    if (!seen.has(key)) seen.set(key, shadesOn(PATHS[0][1], at, out, houses));
    return hoursOn(seen.get(key), n);
  };
}

/**
 * The hours of sun on the street side and on the yard side: { street, yard, floor, dates }, as docs/agent/CONTRACTS.md
 * says it ("City figure"). `ground` is near.js's: { centre, outline, floors, street, around: [{ outline, floors }] }.
 * floor: 0 is the ground floor. Without one, or with one the house does not have, dates run from the lowest to the
 * highest floor. A side is all its walls of 3 m or more with nothing built against them; without one it is null.
 */
export function sunHours({ centre, outline, floors, street, around }, floor = null) {
  const known = Number.isInteger(floor) && floor >= 0 && floor < floors ? floor : null;
  const others = around.map((h) => h.outline), houses = shading([{ outline, floors }, ...around]);
  const far = ({ at }) => Math.hypot(at[0] - centre[0], at[1] - centre[1]);
  const walls = wallsOf(outline).map((w) => ({ out: w.out, long: w.long, side: sideOf(w, street), at: w.mid.map((v, i) => v + w.out[i] * BEFORE) }))
    .filter((w) => w.long >= 3 && w.side !== "end" && !others.some((ring) => inRing(w.at, ring))).sort((a, b) => far(a) - far(b));
  for (const wall of walls) {
    wall.shades = Object.fromEntries(PATHS.map(([date, path]) => [date, shadesOn(path, wall.at, wall.out, houses)]));
  }
  const hours = (wall, date, n) => hoursOn(wall.shades[date], n);
  const of = (side) => walls.filter((w) => w.side === side);
  const range = (side, date) => (of(side).length ? { low: Math.min(...of(side).map((w) => hours(w, date, known ?? 0))), high: Math.max(...of(side).map((w) => hours(w, date, known ?? floors - 1))) } : null);
  // One number for 21 March: the middle of the side's walls. Without a floor it is what the page showed before it asked for
  // one, the middle floor at the wall nearest to the address, and no score may take it.
  const one = (side) => {
    if (!of(side).length) return null;
    return known === null ? hours(of(side)[0], "march", Math.floor(floors / 2)) : Math.round(median(of(side).map((w) => hours(w, "march", known))) * 10) / 10;
  };
  return {
    street: one("street"), yard: one("yard"), floor: known,
    dates: Object.fromEntries(PATHS.map(([date]) => [date, { street: range("street", date), yard: range("yard", date) }])),
  };
}

const SUN = "Our own calculation from the city of Berlin's building model, clear sky, 21 March, 21 June and 21 December";
const workedOut = new WeakMap(); // for each answer of the register the last ring, and the figure of each floor worked out from it

/**
 * The sun of an added address as a city figure, from the house (city.house) and the houses out to 300 m (city.ring, both
 * from world/near.js). Undefined until both are there: a figure from the nearest houses alone would change when a tall
 * house further out arrives. floor: the flat's own, as sunHours() takes it.
 */
export function sunOf({ city, asking }, floor = null) {
  const { house, ring } = city ?? {}, ground = house?.value?.ground;
  if (!house) return undefined;
  const none = (reason) => ({ value: null, source: SUN, date: house.date, reason });
  if (!ground) return none(house.value ? "the register gives no number of floors for this house" : house.reason);
  if (!ring && asking) return undefined;
  if (ring && !ring.value) return none(ring.reason);
  if (!workedOut.has(house) || workedOut.get(house).ring !== ring) workedOut.set(house, { ring, figures: new Map() });
  const { figures } = workedOut.get(house);
  if (!figures.has(floor)) figures.set(floor, { value: sunHours({ ...ground, around: [...ground.around, ...(ring?.value ?? [])] }, floor), source: SUN, date: house.date });
  return figures.get(floor);
}
