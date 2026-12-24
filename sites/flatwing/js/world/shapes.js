// The true shape of a building: clean corners, a roof cut into triangles, walls around it, and which roof covers a point.
// No three.js and no page in here: plain numbers and typed arrays, so all of it can run in a worker as it is.
//
// Shape = Box of houses.js and { outline, holes, roof }
//   outline  the corners against the clock, not closed, metres east and north of the neighbourhood's centre
//   holes    its courtyards, each with the clock: so the outside of every wall is on the right
//   roof     triangles, as places in the list [...outline, ...holes]

const GAP = 0.1; // metres: a corner nearer than this to the straight line between its neighbours is none
const CELL = 25; // metres: the squares in which roofsOver() looks

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Above 0 for a ring against the clock. Counted from its first corner: the city's numbers are too large to multiply. */
export function areaOf(ring) {
  let sum = 0;
  for (let i = 1; i + 1 < ring.length; i++) sum += cross(ring[0], ring[i], ring[i + 1]);
  return sum / 2;
}

export function inside(ring, x, y) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}
/** In the building: inside its outline and in none of its courtyards. */
export const covers = ({ outline, holes = [] }, x, y) => inside(outline, x, y) && !holes.some((hole) => inside(hole, x, y));

/** Metres from a point to a piece of wall. */
function away([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

/** The corners of a ring that count, turned against the clock, or with it for a courtyard. The register also has corners inside straight walls. */
export function clean(ring, hole = false) {
  const all = ring.filter((p, i) => !same(p, ring[(i + 1) % ring.length]));
  if (all.length < 3) return all;
  // It begins at the corner furthest from the first one, which is never inside a straight wall.
  let first = 0, far = 0;
  all.forEach((p, i) => { const d = Math.hypot(p[0] - all[0][0], p[1] - all[0][1]); if (d > far) { far = d; first = i; } });
  const line = [...all.slice(first), ...all.slice(0, first), all[first]], kept = [line[0]];
  for (let from = 0, to = 2; to < line.length; to++) {
    let straight = true;
    for (let i = from + 1; i < to && straight; i++) straight = away(line[i], line[from], line[to]) < GAP;
    if (!straight) { from = to - 1; kept.push(line[from]); }
  }
  const start = kept.indexOf(all.find((p) => kept.includes(p))); // the same first corner as in the register, if it counts
  const corners = kept.length < 3 ? all : [...kept.slice(start), ...kept.slice(0, start)];
  return areaOf(corners) > 0 === hole ? corners.reverse() : corners;
}

/** Do two pieces of wall cross, ends not counted? */
const crosses = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

/** Cuts a roof into triangles, courtyards left open. Places in [...outline, ...holes], three for each triangle. */
export function triangulate(outline, holes = []) {
  const points = [...outline, ...holes.flat()];
  let loop = outline.map((_, i) => i), start = outline.length;
  // Each courtyard is joined to the outline by a cut that crosses no wall. The easternmost comes first.
  const rings = holes.map((hole) => { const ring = hole.map((_, i) => start + i); start += hole.length; return ring; });
  const east = (ring) => Math.max(...ring.map((i) => points[i][0]));
  rings.sort((a, b) => east(b) - east(a));
  while (rings.length) {
    const ring = rings.shift(), at = ring.findIndex((i) => points[i][0] === east(ring)), from = points[ring[at]], walls = [loop, ring, ...rings];
    const free = (i) => !walls.some((wall) => wall.some((a, k) => crosses(from, points[i], points[a], points[wall[(k + 1) % wall.length]])));
    const near = loop.map((i, place) => ({ i, place, d: Math.hypot(points[i][0] - from[0], points[i][1] - from[1]) })).sort((a, b) => a.d - b.d);
    // At a corner that is in the loop twice, the cut has to leave on the inner side.
    const inner = ({ i, place }) => {
      const p = points[i], before = points[loop.at(place - 1)], after = points[loop[(place + 1) % loop.length]];
      return cross(before, p, after) > 0 ? cross(before, p, from) > 0 && cross(p, after, from) > 0 : cross(before, p, from) > 0 || cross(p, after, from) > 0;
    };
    const { place } = near.find((one) => inner(one) && free(one.i)) ?? near[0];
    loop = [...loop.slice(0, place + 1), ...ring.slice(at), ...ring.slice(0, at + 1), ...loop.slice(place)];
  }
  const roof = [];
  // Only a corner that points inward can lie in an ear.
  const inward = new Set(loop.filter((_, i) => cross(points[loop.at(i - 1)], points[loop[i]], points[loop[(i + 1) % loop.length]]) < 1e-9));
  for (let i = 0, tried = 0; loop.length > 2;) {
    const n = loop.length, ia = loop[(i + n - 1) % n], ib = loop[i % n], ic = loop[(i + 1) % n], a = points[ia], b = points[ib], c = points[ic], turn = cross(a, b, c);
    let ear = turn > 0;
    if (ear) for (const k of inward) { const p = points[k]; if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0 && !same(p, a) && !same(p, b) && !same(p, c)) { ear = false; break; } }
    if (ear || Math.abs(turn) < 1e-9 || tried > n) { // after a whole round without an ear the outline crosses itself: go on anyway
      if (ear || tried > n) roof.push(ia, ib, ic);
      loop.splice(i % n, 1); tried = 0; i = i % n;
    } else { i = (i + 1) % n; tried++; }
  }
  return roof;
}

/** The true shape for a box: what the city draws of an added address's neighbour. outline: from clean(). */
export function shapeOf(box, corners, holes = []) {
  const yards = holes.map((hole) => clean(hole, true)).filter((hole) => hole.length > 2);
  return { ...box, outline: corners, holes: yards, roof: triangulate(corners, yards) };
}

/** What the mesh of a shape needs: four corners for each wall, one for each corner of the roof. */
export function sizeOf({ outline, holes, roof }) {
  const corners = holes.reduce((sum, hole) => sum + hole.length, outline.length);
  return { vertices: corners * 5, triangles: corners * 2 + roof.length / 3 };
}

/** Empty lists for one mesh of many shapes. fillMesh() puts one shape in after the other. */
export const emptyMesh = ({ vertices, triangles }) => ({
  position: new Float32Array(vertices * 3), normal: new Int8Array(vertices * 4), color: new Uint8Array(vertices * 4),
  aD: new Float32Array(vertices), aB: new Float32Array(vertices), index: new Uint32Array(triangles * 3), vertices: 0, corners: 0,
});

/** shade: [r, g, b] from 0 to 1. The points are the scene's: x east, y up, z south. */
export function fillMesh(mesh, shape, shade) {
  const { h, dist, clear, outline, holes, roof } = shape, first = mesh.vertices;
  const put = ([east, north], up, nx, ny, nz) => {
    const v = mesh.vertices++;
    mesh.position.set([east, up, -north], v * 3); mesh.normal.set([nx * 127, ny * 127, nz * 127, 0], v * 4);
    mesh.color.set([shade[0] * 255, shade[1] * 255, shade[2] * 255, 255], v * 4);
    mesh.aD[v] = dist; mesh.aB[v] = clear ? 1 : 0;
    return v;
  };
  const face = (...three) => { for (const v of three) mesh.index[mesh.corners++] = v; };
  for (const ring of [outline, ...holes]) for (const p of ring) put(p, h, 0, 1, 0);
  for (const place of roof) face(first + place);
  for (const ring of [outline, ...holes]) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [(b[1] - a[1]) / long, 0, (b[0] - a[0]) / long];
    const [a0, b0, b1, a1] = [put(a, 0, ...out), put(b, 0, ...out), put(b, h, ...out), put(a, h, ...out)];
    face(a0, b0, b1, a0, b1, a1);
  });
}

/** Knows how high the city stands at a point: over(east, north), 0 on open ground. add() takes more shapes in. */
export function roofsOver() {
  const cells = new Map(), key = (x, y) => x * 100_003 + y;
  return {
    add(shape) {
      const x = shape.outline.map((p) => p[0]), y = shape.outline.map((p) => p[1]), at = (metres) => Math.floor(metres / CELL);
      for (let i = at(Math.min(...x)); i <= at(Math.max(...x)); i++) for (let j = at(Math.min(...y)); j <= at(Math.max(...y)); j++) {
        const k = key(i, j);
        if (cells.has(k)) cells.get(k).push(shape); else cells.set(k, [shape]);
      }
    },
    over(x, y) {
      let high = 0;
      for (const shape of cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) if (shape.h > high && covers(shape, x, y)) high = shape.h;
      return high;
    },
  };
}
