// What stands between the camera and an added house. No three.js in here, and no camera: its place is handed in.
const EVERY = 5; // metres between two points on a wall
const HIGH = [1, 3, 5, 7, 9, 11].map((part) => part / 24); // of the height of the house: the middles of six strips of its lower half

/**
 * The share of the lower half of a house, 0 to 1, that a shape hides from the eye: of points on the walls that face the
 * eye, at six heights, so it is a share of the area. eye: a place in the scene, [east, up, south], as eyeOf() gives it.
 */
export function hiddenBy({ outline, h }, house, [ex, up, south]) {
  const ey = -south, own = house.outline;
  let all = 0, hidden = 0;
  own.forEach(([ax, ay], i) => {
    const [bx, by] = own[(i + 1) % own.length], dx = bx - ax, dy = by - ay, parts = Math.ceil(Math.hypot(dx, dy) / EVERY);
    if (dy * (ex - ax) - dx * (ey - ay) <= 0) return; // this wall faces away: the house is on the left of its walls
    for (let k = 0.5; k < parts; k++) for (const high of HIGH) {
      all++;
      if (cuts(outline, h, [ax + (dx * k) / parts, ay + (dy * k) / parts, high * house.top], [ex, ey, up])) hidden++;
    }
  });
  return all ? hidden / all : 0;
}

/** The line from a point up to the eye goes through a wall that is `h` high. All are [east, north, height]. */
function cuts(outline, h, [x, y, z], [ex, ey, up]) {
  const dx = ex - x, dy = ey - y;
  return outline.some(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length], wx = bx - ax, wy = by - ay, turn = dx * wy - dy * wx;
    if (!turn) return false;
    const along = ((ax - x) * wy - (ay - y) * wx) / turn, across = ((ax - x) * dy - (ay - y) * dx) / turn;
    return along > 0.001 && along < 1 && across >= 0 && across <= 1 && z + along * (up - z) < h;
  });
}
