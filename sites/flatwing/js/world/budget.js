// How much one neighbourhood may cost a phone. No three.js in here.
// The limits are a proposal of the analysis of 24 December 2026 (analysis-rendering, "Proposed phone budget"), from the size
// of the Kreuzberg sample (62,248 triangles, 2.70 MB), which was in the flight test on the iPhone. They are not a measured limit.
// They count one picture without its shadows.
export const MOST_TRIANGLES = 65_000;
export const MOST_CALLS = 12;
export const MOST_BYTES = 3_000_000; // of instance data
/** One box or window for the graphics card: a matrix, a colour and four numbers (city.js, many). */
export const INSTANCE_BYTES = (16 + 3 + 4) * 4;
/** One corner of a true shape (shapes.js, emptyMesh): place, normal, colour and two numbers. And one triangle of its list. */
export const CORNER_BYTES = 12 + 4 + 4 + 8, TRIANGLE_BYTES = 3 * 4;
/** From this distance on only lit windows are made, metres. The samples keep the first. */
export const UNLIT = 210, UNLIT_LESS = 150;
/** The smaller neighbourhood, metres, and the step after it when even that is too much. */
export const REACH_LESS = 200, REACH_STEP = 25;

/** Triangles of the rest: the own house twice (solid and glass), its storey that glows, the glow, and the two floors of the city. */
const ownTriangles = (corners) => 2 * (3 * corners - 2) + 4 * corners - 4 + 2 + 64 + 48;
/**
 * boxes, windows: how many. corners: of the flat's own house, 0 without it. vertices, triangles: of the true shapes.
 * before: what is there already, as costOf() gave it.
 */
export function costOf({ boxes = 0, windows, corners, vertices = 0, triangles = 0 }, before = { triangles: 0, bytes: 0 }) {
  return {
    triangles: before.triangles + boxes * 12 + triangles + windows * 2 + (corners ? ownTriangles(corners) : 0),
    bytes: before.bytes + (boxes + windows) * INSTANCE_BYTES + vertices * CORNER_BYTES + triangles * TRIANGLE_BYTES,
  };
}
export const isOver = (parts, before) => { const { triangles, bytes } = costOf(parts, before); return triangles > MOST_TRIANGLES || bytes > MOST_BYTES; };

/** What to give up, one after the other: unlit windows from nearer on, then the houses furthest away. */
export function* savings() {
  yield { unlit: UNLIT_LESS, reach: Infinity };
  for (let reach = REACH_LESS; reach > 0; reach -= REACH_STEP) yield { unlit: UNLIT_LESS, reach };
}
