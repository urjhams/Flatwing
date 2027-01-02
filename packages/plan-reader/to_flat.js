import { readPlan, openings, rooms } from "./read_plan.js";
import { SECONDS, darkWalls, degrained, plain, resized } from "./sheet/find_flat.js";
import { isPlan, isShaded, joined } from "./ui/plan_math.js";
/**
 * From a picture to a flat in metres. x runs right, y runs down, both from the middle of the drawing. A flat that comes out as
 * one room is read once more for very thin inner walls, and that reading stands where it finds more than one. Where a
 * coloured picture gives no plan, its dark grey lines are looked at alone (darkWalls()). `door`: the widest door in metres
 * from a wall end to a crossing wall, left out 1.4. A wider passage joins two rooms.
 */
export function toFlat(image, size, names = [], door) {
  const flat = closer(image, size, names, door);
  return flat && isPlan(flat) ? flat : greyWalls(image, size, names, door) ?? flat;
}

/** The flat that the dark grey lines of a coloured picture give, read twice, or null. */
function greyWalls(image, size, names, door) {
  const walls = darkWalls(image), read = walls && !isShaded(image, true) ? agreedFlat(walls, size, names, door) : null;
  const dark = read && joined(read, walls); // on the walls alone: the grain of a wood floor looks like ink between two crumbs
  // every room of a flat has a way in, window frames in a photo have none
  if (!dark || !isPlan(dark) || dark.open.length < Math.max(1, dark.rooms.length - 1)) return null;
  const f = walls.width / image.width, { ppm, cx, cy } = dark.px;
  return { ...dark, dark: true, px: { ppm: ppm / f, cx: cx / f, cy: cy / f, w: image.width, h: image.height } };
}

function closer(image, size, names, door) {
  const flat = reading(image, size, names, door);
  const fine = flat?.rooms.length === 1 && reading(image, size, names, door, true);
  return fine && fine.rooms.length > 1 ? fine : flat;
}

/** Counts the passes over a picture, so that a test sees when a change adds one. */
export const tally = { readings: 0 };

function reading(image, size, names, door, fine) {
  tally.readings++;
  const t0 = performance.now(), read = readPlan(image, fine);
  if (!read) return null;
  const { w, h } = read;
  const measure = (ppm) => { const open = openings(read, ppm * 3.3, door && ppm * door), found = rooms(read, open, ppm, 1.2); return { ppm, open, found, sum: found.list.reduce((a, r) => a + r.m2, 0) }; };
  // The listed size often counts part of a balcony, so a size alone draws every room a little too large. A bar made of one metre
  // stretches is exact. It is believed unless the rooms it gives are far away from the listed size: then it was no bar.
  let got = read.bar && measure(read.bar.step), scale = "bar";
  if (!got || got.sum < size * 0.45 || got.sum > size * 1.6) {
    scale = "size"; got = measure(Math.min(w, h) / 9);
    for (let i = 0; i < 4 && got.sum; i++) { const next = got.ppm * Math.sqrt(got.sum / size); if (Math.abs(next / got.ppm - 1) < 0.004) break; got = measure(next); }
    if (!got.sum) return null;
  }
  const { ppm, open, found } = got;
  const { list, lab } = found; let bx = [w, h, 0, 0]; for (const r of read.rects) bx = [Math.min(bx[0], r[0]), Math.min(bx[1], r[1]), Math.max(bx[2], r[2]), Math.max(bx[3], r[3])];
  const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2, M = (r) => [(r[0] - cx) / ppm, (r[1] - cy) / ppm, (r[2] + 1 - cx) / ppm, (r[3] + 1 - cy) / ppm].map((v) => +v.toFixed(3));
  const G = 4, gw = Math.ceil(w / G), gh = Math.ceil(h / G), ids = new Set(list.map((r) => r.id)), own = new Int16Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = lab[Math.min(h - 1, y * G + 2) * w + Math.min(w - 1, x * G + 2)]; if (ids.has(v)) own[y * gw + x] = v; }
  const grown = own.slice(); for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) if (!own[y * gw + x]) for (const d of [-1, 1, -gw, gw]) if (own[y * gw + x + d]) { grown[y * gw + x] = own[y * gw + x + d]; break; }
  const cover = (id) => { const left = grown.map((v) => (v === id ? 1 : 0)), out = []; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { if (!left[y * gw + x]) continue; let a = x; while (a + 1 < gw && left[y * gw + a + 1]) a++; let b = y; go: while (b + 1 < gh) { for (let k = x; k <= a; k++) if (!left[(b + 1) * gw + k]) break go; b++; } for (let j = y; j <= b; j++) for (let k = x; k <= a; k++) left[j * gw + k] = 0; out.push(M([x * G, y * G, (a + 1) * G - 1, (b + 1) * G - 1])); } return out; };
  const flat = {
    size, scale, found: "walls", ...(read.levels && { levels: true }), w: +((bx[2] - bx[0] + 1) / ppm).toFixed(2), d: +((bx[3] - bx[1] + 1) / ppm).toFixed(2), ms: Math.round(performance.now() - t0), turn: read.turn, px: { ppm, cx, cy, w, h },
    walls: read.rects.map(M),
    rooms: list.map((r) => { const n = names.find(([, x, y]) => lab[Math.round(y * h) * w + Math.round(x * w)] === r.id); return { id: r.id, name: n?.[0] ?? null, m2: +r.m2.toFixed(1), sure: false, at: [(r.at[0] - cx) / ppm, (r.at[1] - cy) / ppm].map((v) => +v.toFixed(2)), floor: cover(r.id), sides: [] }; }),
    open: open.filter((o) => !o.seam).map((o) => { const [p, q] = o.touch, inside = (v) => ids.has(v); let kind = "door", side = null; if (inside(p) !== inside(q) && o.out) { side = o.axis ? (inside(p) ? "right" : "left") : inside(p) ? "bottom" : "top"; if (o.lined) kind = "window"; else side = null; } return { r: M(o.r), axis: o.axis, kind, side, rooms: o.touch.filter(inside) }; }),
  };
  for (const o of flat.open) if (o.side) for (const id of o.rooms) { const r = flat.rooms.find((q) => q.id === id); if (r && !r.sides.includes(o.side)) r.sides.push(o.side); }
  return flat;
}

/**
 * The same, read twice: only what a second reading, at another working size, finds again is a flat, else null. A second level
 * that either reading sees is kept. This is what a scan or a screenshot goes through, because a soft copy can read wrong.
 * Grain in a coloured plan can fool both sizes alike, so there every other size has to agree. Where the smoothed plan gives
 * nothing, the plan as it came is read the same way.
 */
export function toFlatTwice(picture, size, names = [], door) {
  const flat = twice(picture, size, names, door);
  // uneven to the eye can be the grain of a floor, which also cuts rooms in two: the grey walls then say it better
  return flat && isPlan(flat) && !isShaded(picture) ? flat : greyWalls(picture, size, names, door) ?? flat;
}

function twice(picture, size, names, door) {
  const image = degrained(picture);
  if (image === picture || plain(picture) === picture) return agreedFlat(image, size, names, door);
  const smoothed = agreedFlat(image, size, names, door, true);
  if (!smoothed) return agreedFlat(picture, size, names, door, true);
  // smoothing can eat a thin wall: not to be trusted where the plan as it came reads, twice over, as more rooms
  return agreedFlat(picture, size, names, door, false, smoothed.rooms.length) ? null : smoothed;
}

/** With `least`, only a flat of more rooms than that counts: the first reading tells, and no other is made where it has not. */
function agreedFlat(image, size, names, door, all, least = 0) {
  const flat = closer(image, size, names, door);
  if (!flat || flat.rooms.length <= least) return null;
  // two readings are two witnesses: the first, and any one of the others that gives the same, or with `all` every one
  let agreed = 0;
  for (const f of SECONDS) {
    if (flat.levels) break; // that is the answer, whatever a further reading gives
    const second = closer(resized(image, f), size, names, door);
    if (second) {
      flat.ms += second.ms;
      if (second.levels) flat.levels = true;
      if (agree(flat, second, f)) agreed++;
    }
    if (all ? agreed <= SECONDS.indexOf(f) : agreed) break;
  }
  if (flat.levels) return flat;
  if (agreed < (all ? SECONDS.length : 1)) return null;  // Very thin inner walls vanish at a small working size. A flat of one room is looked at once more, larger: where that finds
  // more rooms, the one room is not to be trusted and there is no flat.
  const larger = Math.min(2, 2400 / Math.max(image.width, image.height));
  if (flat.rooms.length === 1 && larger > 1.4) {
    const third = closer(resized(image, larger), size, names, door);
    if (third) flat.ms += third.ms;
    if (third?.rooms.length > 1) return null;
  }
  return flat;
}

/**
 * Whether two readings are of one flat: the same width and depth to 3 percent and 6 px, as many rooms, and each to 10 percent
 * and 0.3 m² as large. Both are compared in pixels of the picture, so the scale of the second is taken out.
 */
function agree(a, b, f) {
  const near = (p, q, by) => Math.abs(p - q) <= by;
  // pixels of the picture for one metre
  const ppm = (r) => (r === b ? r.px.ppm / f : r.px.ppm);
  const frame = (r) => [r.w * ppm(r), r.d * ppm(r)];
  const rooms = (r) => r.rooms.map((q) => q.m2 * ppm(r) ** 2).sort((p, q) => p - q);
  if (a.rooms.length !== b.rooms.length || !frame(a).every((v, i) => near(v, frame(b)[i], v * 0.03 + 6))) return false;
  const other = rooms(b);
  return rooms(a).every((v, i) => near(v, other[i], v * 0.1 + 0.3 * a.px.ppm * a.px.ppm));
}
