// Two room names inside one found room mean that a thin wall was missed. It is looked for once more between the two
// names: a thin line that runs from wall to wall, at most with one doorway in it. None, or more than one, and the room
// stays one room with both names, "two rooms, wall not read". A wall's place is never guessed. Nothing is sure.
import { inkOf, straighten } from "../read_plan.js";
import { degrained, plain } from "./find_flat.js";

const NOTE = "two rooms, wall not read";

/**
 * The line across a room at column p (axis 0, upright) or row p (axis 1): { gap: [from, to] | null } when it is drawn from
 * wall to wall, else null. mine(q) and dark(q) are asked along the line.
 */
function through(n, mine, dark, ppm) {
  let from = 0, to = n - 1, gap = null, breaks = 0;
  while (from < n && !mine(from)) from++;
  while (to > from && !mine(to)) to--;
  // the floor of a room reaches a few pixels into its walls, so the line may start that much later
  for (let q = from, last = from - 1; q <= to + 1; q++) {
    if (q <= to && !dark(q)) continue;
    // inside the line a break of 2 px at most, and 3 such breaks at most: a dashed line (beam, roof slope, upper cabinet)
    // is no wall. ponytail: a dashed line with so long dashes that it breaks 3 times or less still passes for one.
    const open = q - last - 1, inside = last >= from && q <= to;
    if (open > (inside ? 2 : 6)) {
      // one doorway
      if (gap || !inside || open < ppm * 0.5 || open > ppm * 1.3) return null;
      gap = [last + 1, q - 1];
    }
    else if (inside && open && ++breaks > 3) return null;
    last = q;
  }
  // Drawn line on both sides of the doorway, more than the floor's few pixels of overlap into an outer wall: else a counter
  // that stops short of a wall would pass for a wall with a door.
  // ponytail: a real door with under 0.2 m of wall beside it stays unread.
  if (gap && Math.min(gap[0] - from, to - gap[1]) < ppm * 0.2) return null;
  return to > from ? { from, to, gap } : null;
}

/** The one thin wall between the points a and b in the room of this mask, else null: { axis, at, end, from, to, gap }. */
function between(mask, faint, w, h, ppm, a, b) {
  const found = [];
  for (const axis of [0, 1]) {
    const n = axis ? w : h, index = (p) => (q) => (axis ? p * w + q : q * w + p);
    let run = [];
    for (let p = Math.ceil(Math.min(a[axis], b[axis])); p <= Math.max(a[axis], b[axis]) + 1; p++) {
      const i = index(p), line = p <= Math.max(a[axis], b[axis]) && through(n, (q) => mask[i(q)], (q) => faint[i(q)], ppm);
      if (line) { run.push({ p, ...line }); continue; }
      // ponytail: under 3 px is a hairline of a floor or a dimension, over 0.25 m no thin wall. Thinner walls stay unread.
      if (run.length >= 3 && run.length <= ppm * 0.25) found.push({ ...run[run.length >> 1], axis, at: run[0].p, end: run.at(-1).p });
      run = [];
    }
  }
  return found.length === 1 ? found[0] : null;
}

/**
 * flat is what toFlat() gives for the image, names is readFacts(words).names, in pixels of the image. Gives the flat, with
 * a room cut in two where its thin wall was found, and for each of its rooms { id, names, m2, sure, note? }.
 */
export function thinWalls(image, flat, names) {
  const { ppm, cx, cy, w, h } = flat.px, turn = ((flat.turn ?? 0) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
  // the flat is measured on the straightened picture, so the names are turned with it
  const points = names.map(({ name, box: [x0, y0, x1, y1] }) => {
    const u = (x0 + x1 - w) / 2, v = (y0 + y1 - h) / 2;
    return { name, at: [u * c + v * s + w / 2, v * c - u * s + h / 2] };
  });
  const px = (m, axis) => m * ppm + (axis ? cy : cx), metres = (p, axis) => +((p - (axis ? cy : cx)) / ppm).toFixed(3);
  const out = structuredClone(flat), rooms = [], todo = [...out.rooms];
  let id = Math.max(0, ...todo.map((r) => r.id)), faint;
  out.rooms = [];
  while (todo.length) {
    const room = todo.shift(), mask = new Uint8Array(w * h);
    for (const [x0, y0, x1, y1] of room.floor)
      for (let y = Math.max(0, Math.round(px(y0, 1))); y < Math.min(h, Math.round(px(y1, 1))); y++) mask.fill(1, y * w + Math.max(0, Math.round(px(x0, 0))), y * w + Math.min(w, Math.round(px(x1, 0))));
    const inside = points.filter(({ at: [x, y] }) => mask[Math.round(y) * w + Math.round(x)]);
    let wall = null;
    for (let i = 0; i < inside.length && !wall; i++) for (let j = i + 1; j < inside.length && !wall; j++) {
      faint ??= inkOf(straighten(plain(degrained(image)))).faint;
      wall = between(mask, faint, w, h, ppm, inside[i].at, inside[j].at);
    }
    // the floor on both sides of the wall, each at least 0.9 m across
    const halves = wall && [0, 1].map((side) => {
      const { axis, at, end } = wall, line = metres(side ? end + 1 : at, axis);
      const floor = room.floor.map((b) => b.slice()).filter((b) => {
        if (side) b[axis] = Math.max(b[axis], line); else b[axis + 2] = Math.min(b[axis + 2], line);
        return b[axis + 2] > b[axis];
      });
      const size = (b) => (b[2] - b[0]) * (b[3] - b[1]), area = floor.reduce((a, b) => a + size(b), 0);
      const deep = floor.length && Math.max(...floor.map((b) => b[axis + 2])) - Math.min(...floor.map((b) => b[axis]));
      return { floor, area, deep, at: [0, 1].map((k) => +(floor.reduce((a, b) => a + ((b[k] + b[k + 2]) / 2) * size(b), 0) / area).toFixed(2)) };
    });
    if (!halves || halves.some((q) => q.deep < 0.9)) {
      out.rooms.push(room);
      rooms.push({ id: room.id, names: inside.map((q) => q.name), m2: room.m2, sure: false, ...(inside.length > 1 && { note: NOTE }) });
      continue;
    }
    const { axis, at, end, from, to, gap } = wall, total = halves[0].area + halves[1].area;
    const [first, second] = halves.map(({ floor, area, at: centre }) => ({ ...room, id: ++id, name: null, m2: +((room.m2 * area) / total).toFixed(1), at: centre, floor, sides: [] }));
    // a box of the wall's line, from q0 to q1 along it
    const box = (q0, q1) => (axis ? [metres(q0, 0), metres(at, 1), metres(q1 + 1, 0), metres(end + 1, 1)] : [metres(at, 0), metres(q0, 1), metres(end + 1, 0), metres(q1 + 1, 1)]);
    for (const o of out.open) o.rooms = o.rooms.map((q) => (q !== room.id ? q : (o.r[axis] + o.r[axis + 2]) / 2 < metres(at, axis) ? first.id : second.id));
    out.walls.push(...(gap ? [box(from, gap[0] - 1), box(gap[1] + 1, to)] : [box(from, to)]));
    // in toFlat's words the axis of an opening is the way its wall runs: 1 for an upright one
    if (gap) out.open.push({ r: box(...gap), axis: 1 - axis, kind: "door", side: null, rooms: [first.id, second.id] });
    for (const half of [first, second]) for (const o of out.open) if (o.side && o.rooms.includes(half.id) && !half.sides.includes(o.side)) half.sides.push(o.side);
    todo.push(first, second);
  }
  return { flat: out, rooms };
}
