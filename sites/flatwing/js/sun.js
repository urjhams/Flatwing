// Hours of sun on the walls of one house on 21 March under a clear sky, from the outlines and floors the city's
// register gives (world/near.js). No page and no 3D in here.
// Coordinates are metres, east and north (EPSG:25833; its north is about 1 degree off true north in Berlin).

export const FLOOR_M = 3;
const LATITUDE = 52.52; // Berlin
const DECLINATION = 0.2; // the sun on 21 March, degrees north of the equator
const STEP = 10; // minutes
const WINDOW = 1.5; // metres above the floor
const BEFORE = 0.5; // metres in front of the wall
const rad = Math.PI / 180;

/** Where the sun stands on 21 March, every 10 minutes it is up: [east, north, climb], climb in metres per metre of way. */
const PATH = Array.from({ length: (24 * 60) / STEP }, (_, i) => (-180 + (i + 0.5) * STEP * 0.25) * rad).map((hour) => {
  const sinD = Math.sin(DECLINATION * rad), cosD = Math.cos(DECLINATION * rad), sinL = Math.sin(LATITUDE * rad), cosL = Math.cos(LATITUDE * rad);
  const up = sinL * sinD + cosL * cosD * Math.cos(hour);
  const east = -cosD * Math.sin(hour), north = sinD * cosL - cosD * sinL * Math.cos(hour), flat = Math.hypot(east, north);
  return [east / flat, north / flat, up / flat];
}).filter(([, , climb]) => climb > 0);

const edges = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
const inRing = ([x, y], ring) => edges(ring).reduce((odd, [[ax, ay], [bx, by]]) => ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd), false);

/** Does this house stand between the point and the sun? The sun only climbs on the way, so the nearest wall decides. */
function shades({ walls, height }, [x, y, z], [east, north, climb]) {
  return walls.some(([[ax, ay], [bx, by]]) => {
    const dx = bx - ax, dy = by - ay, cross = east * dy - north * dx;
    if (!cross) return false;
    const way = ((ax - x) * dy - (ay - y) * dx) / cross, along = ((ax - x) * north - (ay - y) * east) / cross;
    return way > 0 && along >= 0 && along <= 1 && z + way * climb < height;
  });
}

/** The walls of the house that look to `side` and have nothing built against them, as { at, out }. */
function wallsTo(outline, side, others) {
  const turn = Math.sign(edges(outline).reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0)) || 1;
  return edges(outline).map(([a, b]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [(turn * (b[1] - a[1])) / long, (turn * (a[0] - b[0])) / long];
    return { long, out, at: [(a[0] + b[0]) / 2 + out[0] * BEFORE, (a[1] + b[1]) / 2 + out[1] * BEFORE] };
  }).filter((w) => w.long >= 3 && w.out[0] * side[0] + w.out[1] * side[1] > 0.7 && !others.some((ring) => inRing(w.at, ring)));
}

/**
 * The hours of sun for the middle floor of the street side and of the yard side: { street, yard, floor }. On each side
 * it is the wall nearest to the address. A side without a free wall is null. `ground` is near.js's:
 * { centre, outline, floors, street, around: [{ outline, floors }] }.
 */
export function sunHours({ centre, outline, floors, street, around }) {
  const floor = Math.floor(floors / 2), height = floor * FLOOR_M + WINDOW;
  const houses = [{ outline, floors }, ...around].map((h) => ({ walls: edges(h.outline), height: h.floors * FLOOR_M }));
  const others = around.map((h) => h.outline);
  const far = ({ at }) => Math.hypot(at[0] - centre[0], at[1] - centre[1]);
  const hours = (side) => {
    const [wall] = wallsTo(outline, side, others).sort((a, b) => far(a) - far(b));
    if (!wall) return null;
    const point = [...wall.at, height];
    const lit = PATH.filter((sun) => sun[0] * wall.out[0] + sun[1] * wall.out[1] > 0 && !houses.some((h) => shades(h, point, sun)));
    return Math.round((lit.length * STEP) / 6) / 10;
  };
  return { street: hours(street), yard: hours([-street[0], -street[1]]), floor };
}

const SUN = "Our own calculation from the register's outlines and floors, 21 March, clear sky";
const workedOut = new WeakMap(); // the last figure for each answer of the register, with the ring it was worked out from

/**
 * The sun of an added address as a city figure, from the house (city.house) and the houses out to 300 m (city.ring, both
 * from world/near.js). Undefined until both are there: a figure from the nearest houses alone would change when a tall
 * house further out arrives.
 */
export function sunOf({ city, asking }) {
  const { house, ring } = city ?? {}, ground = house?.value?.ground;
  if (!house) return undefined;
  const none = (reason) => ({ value: null, source: SUN, date: house.date, reason });
  if (!ground) return none(house.value ? "the register gives no number of floors for this house" : house.reason);
  if (!ring && asking) return undefined;
  if (ring && !ring.value) return none(ring.reason);
  if (workedOut.get(house)?.ring !== ring || !workedOut.has(house)) {
    workedOut.set(house, { ring, figure: { value: sunHours({ ...ground, around: [...ground.around, ...(ring?.value ?? [])] }), source: SUN, date: house.date } });
  }
  return workedOut.get(house).figure;
}
