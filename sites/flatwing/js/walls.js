// The walls of one house: which side each looks to, the night noise of a side, and whether the city calculated the
// road in front of it. No page, no network and no 3D in here. Coordinates are metres, east and north (EPSG:25833).

/**
 * The height rule, for the sun and for the 3D alike: floor n begins at `floor`, and a house of n floors ends at `roof`.
 * A house is 3.2 m plus 2.8 m for each floor (D-021), so the 3.2 m lie above the top floor.
 */
export const heights = (n) => ({ floor: (28 * n) / 10, roof: (32 + 28 * n) / 10 }); // in tenths, so that 12 m stay 12

export const edges = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** The middle value. */
export const median = (list) => { const s = [...list].sort((a, b) => a - b), half = s.length >> 1; return s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2; };

/** The walls of an outline: { a, b, long, mid, out }, `out` pointing away from the house with length 1. */
export function wallsOf(ring) {
  const [x, y] = ring[0]; // counted from a corner: the city's numbers are too large to multiply
  const turn = Math.sign(edges(ring).reduce((sum, [a, b]) => sum + (a[0] - x) * (b[1] - y) - (b[0] - x) * (a[1] - y), 0)) || 1;
  return edges(ring).map(([a, b]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, long, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out: [(turn * (b[1] - a[1])) / long, (turn * (a[0] - b[0])) / long] };
  });
}

/** The side a wall belongs to, for the direction `street` that streetOf (world/near.js) gives. */
export function sideOf({ out }, street) {
  const to = dot(out, street);
  return to > 0.7 ? "street" : to < -0.7 ? "yard" : "end";
}

const WINDS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
/** The compass word for a direction. */
export const compass = ([east, north]) => WINDS[(Math.round(Math.atan2(east, north) / (Math.PI / 4)) + 8) % 8];

/** Metres from a point to the line from a to b. */
function away([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

/** How far straight ahead of `from` the line from a to b is met, or Infinity. */
function ahead([x, y], [east, north], [[ax, ay], [bx, by]]) {
  const dx = bx - ax, dy = by - ay, cross = east * dy - north * dx;
  if (!cross) return Infinity;
  const way = ((ax - x) * dy - (ay - y) * dx) / cross, along = ((ax - x) * north - (ay - y) * east) / cross;
  return way > 0 && along >= 0 && along <= 1 ? way : Infinity;
}

const IN_FRONT = 45; // metres from the middle of the wall

/** The roads with traffic in an answer of the city: [{ name, lines: [[a, b]] }]. A tram track has no traffic. */
const carRoads = (features) => features.filter(({ properties: p }) => p?.kfz > 0).map(({ properties: p, geometry: g }) => ({
  name: p.str_name ?? null, lines: (g.type === "MultiLineString" ? g.coordinates : [g.coordinates]).flatMap((line) => line.slice(1).map((b, i) => [line[i], b])),
}));

const start = ({ mid, out }) => mid.map((v, i) => v + out[i] * 0.3); // just before the wall, so that it is not met itself

/**
 * The calculated road in front of one wall, { name, metres }, or null. It is met straight ahead of the middle of the
 * wall, does not run towards it (within 30 degrees: a side street, or one that ends at the house, is not in front), is
 * at most 45 m away, and no building stands between.
 */
function roadBefore(wall, roads, blocks) {
  const { mid, out } = wall, from = start(wall);
  let best = null;
  for (const { name, lines } of roads) for (const [a, b] of lines) {
    const way = away(mid, a, b) > IN_FRONT ? Infinity : ahead(from, out, [a, b]);
    if (way === Infinity || Math.abs(dot(out, [b[0] - a[0], b[1] - a[1]])) > 0.87 * Math.hypot(b[0] - a[0], b[1] - a[1])) continue;
    if (!best || way < best.way) best = { way, name, metres: Math.round(Math.min(...lines.map((line) => away(mid, ...line)))) };
  }
  if (!best || blocks.some((edge) => ahead(from, out, edge) < best.way)) return null;
  return { name: best.name, metres: best.metres };
}

/**
 * The nearest road in front of one side of a house, when a road runs in front of at least half of that side's walls: the cut
 * corner of a corner house also sees the side street. Walls under 3 m and those that look at the house's own wings are
 * not counted.
 */
function roadOf(outlines, side, street, roads, blocks) {
  const wings = outlines.flatMap(edges), open = (w) => !wings.some((edge) => ahead(start(w), w.out, edge) < IN_FRONT);
  const walls = outlines.flatMap(wallsOf).filter((w) => w.long >= 3 && sideOf(w, street) === side && open(w)).map((w) => ({ long: w.long, road: roadBefore(w, roads, blocks) }));
  const long = (list) => list.reduce((sum, w) => sum + w.long, 0), met = walls.filter((w) => w.road);
  return met.length && long(met) * 2 >= long(walls) ? met.map((w) => w.road).sort((a, b) => a.metres - b.metres)[0] : null;
}

/**
 * The night noise of the street side and of the yard side: { street, yard, sides }, the first two as in
 * docs/agent/CONTRACTS.md ("City figure"), `sides` the side of each point.
 *   points    [{ x, y, ges_n }], all on the walls of `outlines`
 *   outlines  the outer rings of the house the points belong to
 *   own       those of the house at the address. Another one when the house next door stands in: then the road must run
 *             in front of both, because the figure is of the one and the visitor asks about the other
 *   street    the direction from streetOf
 *   roads     the city's road lines as features, or null when they could not be read
 *   houses    the outer rings of all buildings around
 */
export function noiseSides({ points, outlines, own = outlines, street, roads, houses }) {
  const walls = outlines.flatMap(wallsOf), lines = roads && carRoads(roads), blocks = houses.flatMap(edges);
  const sides = points.map((p) => sideOf(walls.reduce((best, w) => { const d = away([p.x, p.y], w.a, w.b); return d < best.d ? { d, w } : best; }, { d: Infinity }).w, street));
  const figure = (side) => {
    const mine = points.filter((_, i) => sides[i] === side).map((p) => p.ges_n);
    if (!mine.length) return null;
    const road = lines && roadOf(own, side, street, lines, blocks);
    const calculated = lines && Boolean(road && (own === outlines || roadOf(outlines, side, street, lines, blocks)));
    // To a tenth first, as the city gives its points: 59.45 is 59.5, and that is 60.
    return { db: Math.round(Math.round(median(mine) * 10) / 10), points: mine.length, calculated, road: calculated ? road : null, faces: compass(side === "street" ? street : street.map((v) => -v)) };
  };
  return { street: figure("street"), yard: figure("yard"), sides };
}

/**
 * The night figure of a side ("street" or "yard") that may count: for the score, for "quiet", for a comparison. Null when
 * the city did not calculate the street in front of the house, or that could not be checked (D-018): the figure is then
 * only traffic from further away.
 */
export const nightOf = (noise, side) => (noise?.street?.calculated === true ? noise[side]?.db ?? null : null);

/** What a wall with a window keeps out, in dB(A): the median differences between outside and inside. */
export const WINDOW = { closed: 28, tilted: 16, open: 10 };
export const WINDOW_SOURCE = { source: "Locher et al. 2018, https://pmc.ncbi.nlm.nih.gov/articles/PMC5800248", date: "2018" };

/** An estimate of the night noise in the room, in words for each window: { closed: "29 dB", tilted: "41 dB", open: "47 dB" } for 57 dB outside. */
export const inRoom = (outside) => Object.fromEntries(Object.entries(WINDOW).map(([how, less]) => [how, outside - less < 25 ? "under 25 dB" : `${outside - less} dB`]));
