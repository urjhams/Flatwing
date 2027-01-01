// What the plan step works out about a picture and a flat. No DOM, so it can be tested in Node.
import { flatten } from "../flatten.js";
import { isSlanted } from "../slant.js";
import { clearEdge, squareCorners } from "../square.js";
import { toFlat, toFlatTwice } from "../to_flat.js";
import { pullIn, snap } from "./corner_math.js";

export { isSlanted };

/**
 * Reads a picture the way the plan step does. `kind` is "scan" or "photo", a photo needs its four `corners`. Gives { flat }, or { no }
 * with the reason: "corners", "plan", "slanted", "photo", "size" or "levels". `door` is for toFlat().
 */
export function readPicture(image, { kind, corners, size, door }) {
  // The walls put the corners right (square.js). Before and after, each corner goes to the edge of the paper where one is near.
  const paper = (c) => snap(image, c), exact = kind === "photo" && paper(corners), square = exact && paper(squareCorners(image, exact).corners);
  const flat0 = square && flatten(image, pullIn(square) ?? square), sheet = exact ? flat0 && clearEdge(flat0) : image, listed = size > 0 ? size : NaN;
  if (!sheet) return { no: "corners" };
  const reader = kind === "scan" ? toFlatTwice : toFlat; // a photo is flattened and checked in its own way
  const read = reader(sheet, listed, [], door), flat = read && joined(read, sheet);
  const any = flat ?? (listed > 0 ? null : reader(sheet, 60, [], door)); // without a bar and a size there is no scale, but there can be rooms
  if (!any || !isPlan(any)) return { no: "plan" };
  if (kind === "photo" && isSlanted(sheet)) return { no: "slanted" }; // areas of a slanted sheet are wrong, so none are shown
  if (kind === "scan" && isShaded(sheet, any.dark)) return { no: "photo" };
  if (!flat) return { no: "size" };
  return read.levels || twoLevels(flat, sheet) ? { no: "levels" } : { flat };
}

/** True when a JPEG says that a camera took it: its EXIF part has an exposure time or an aperture. Give it the first 128 kB. */
export function fromCamera(buffer) {
  const v = new DataView(buffer), n = v.byteLength;
  try {
    if (v.getUint16(0) !== 0xffd8) return false;
    for (let o = 2; o + 10 < n && v.getUint8(o) === 0xff; o += 2 + v.getUint16(o + 2)) {
      if (v.getUint16(o) !== 0xffe1 || v.getUint32(o + 4) !== 0x45786966) continue; // "Exif"
      const t = o + 10, le = v.getUint16(t) === 0x4949;
      const tags = (at) => Array.from({ length: v.getUint16(at, le) }, (_, i) => [v.getUint16(at + 2 + i * 12, le), at + 10 + i * 12]);
      const more = tags(t + v.getUint32(t + 4, le)).find(([id]) => id === 0x8769);
      return !!more && tags(t + v.getUint32(more[1], le)).some(([id]) => id === 0x829a || id === 0x829d);
    }
  } catch { /* cut off or damaged: not known */ }
  return false;
}

/** The grey of a point of the drawing, in the pixels of `flat.px`. The reader may have turned the picture straight, so this turns too. */
function greyOf({ turn = 0 }, { data, width: w, height: h }) {
  const c = Math.cos((turn * Math.PI) / 180), n = Math.sin((turn * Math.PI) / 180);
  return (x, y) => {
    const a = x - w / 2, b = y - h / 2, u = Math.round(a * c - b * n + w / 2), v = Math.round(a * n + b * c + h / 2);
    if (u < 0 || v < 0 || u >= w || v >= h) return 255;
    const o = (v * w + u) * 4;
    return 0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2];
  };
}

const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);

/**
 * False when the "rooms" are only patches in some other picture, an animal or a landscape. In a plan the rooms fill much of the
 * drawing, are mostly rectangles, and the walls take little of it. The limits lie well below the plans tried (rooms 59 percent of
 * the drawing, largest rectangle 64 percent of a room, walls 21 percent) and above twelve photos of other things. In a loft one
 * room goes round a core and no rectangle fills much of it: there straight walls along three sides of the drawing have to say it.
 */
export function isPlan(flat) {
  const all = flat.w * flat.d, floor = flat.rooms.flatMap((r) => r.floor).reduce((a, r) => a + area(r), 0), main = flat.rooms.reduce((a, r) => a + Math.max(0, ...r.floor.map(area)), 0);
  return floor > 0.2 * all && (main > 0.4 * floor || (main > 0.28 * floor && framed(flat))) && flat.walls.reduce((a, r) => a + area(r), 0) < 0.6 * all;
}

/** Whether walls, windows and doors run along at least 90 percent of three sides of the drawing. */
function framed({ walls, open }) {
  const [x0, y0, x1, y1] = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...walls.map((r) => r[k])));
  const lines = [...walls, ...open.map((o) => o.r)], near = 0.15;
  const along = (a, from, to, at) => {
    let met = 0;
    for (let i = 0; i < 100; i++) { const p = from + ((to - from) * (i + 0.5)) / 100; met += lines.some((r) => r[a] <= p && r[a + 2] >= p && r[1 - a] <= at + near && r[3 - a] >= at - near); }
    return met >= 90;
  };
  return [along(0, x0, x1, y0), along(0, x0, x1, y1), along(1, y0, y1, x0), along(1, y0, y1, x1)].filter(Boolean).length >= 3;
}

/**
 * True when the picture holds two drawings, one for each level: a strip of bare paper runs right through it, with a fifth of the
 * rooms or more on both sides. Through one flat no such strip exists, because its outer walls and windows cross it. The rooms
 * alone do not tell, because the reader closes the gap between two drawings that stand in line. `image` is what toFlat() read.
 */
export function twoLevels(flat, image) {
  const { ppm, cx, cy } = flat.px, all = total(flat.rooms), end = [image.width, image.height], grey = greyOf(flat, image);
  const box = [0, 1, 2, 3].map((k) => { const v = flat.walls.map((r) => r[k] * ppm + (k % 2 ? cy : cx)); return k < 2 ? Math.max(0, Math.round(Math.min(...v))) : Math.min(end[k - 2] - 1, Math.round(Math.max(...v))); });
  // The paper of each row, so that shade does not count as ink. A row that is all wall has none and takes the usual one.
  const high = (v) => v.sort((a, b) => a - b)[Math.floor(v.length * 0.9)], paper = [];
  for (let y = box[1]; y <= box[3]; y++) { const v = []; for (let x = box[0]; x <= box[2]; x += 3) v.push(grey(x, y)); paper[y] = high(v); }
  const usual = paper.slice(box[1]).sort((a, b) => a - b)[(box[3] - box[1]) >> 1];
  for (let y = box[1]; y <= box[3]; y++) paper[y] = Math.max(paper[y], 0.7 * usual);
  return [0, 1].some((axis) => {
    const c = 1 - axis, m = axis ? cy : cx;
    const bare = (p) => { for (let q = box[c]; q <= box[c + 2]; q++) { const x = axis ? q : p, y = axis ? p : q; if (grey(x, y) < 0.75 * paper[y]) return false; } return true; };
    for (let p = box[axis], from = p; p <= box[axis + 2]; p++) {
      if (bare(p)) continue;
      if (p - from > 0.25 * ppm) {
        const sum = (f) => total(flat.rooms.filter((r) => f(r.at[axis] * ppm + m)));
        if (Math.min(sum((v) => v < from), sum((v) => v > p)) > 0.2 * all) return true;
      }
      from = p + 1;
    }
    return false;
  });
}

export const total = (rooms) => +rooms.reduce((a, r) => a + r.m2, 0).toFixed(1);

/** The same flat, f times as long and as wide. */
function scaled(flat, f) {
  if (f === 1) return flat;
  const m = (v) => +(v * f).toFixed(3), box = (r) => r.map(m);
  return {
    ...flat, w: +(flat.w * f).toFixed(2), d: +(flat.d * f).toFixed(2), px: { ...flat.px, ppm: flat.px.ppm / f },
    walls: flat.walls.map(box),
    rooms: flat.rooms.map((r) => ({ ...r, m2: +(r.m2 * f * f).toFixed(1), at: r.at.map(m), floor: r.floor.map(box) })),
    open: flat.open.map((o) => ({ ...o, r: box(o.r) })),
  };
}

/**
 * The flat without the rooms that are none, such as a stairwell. With a scale bar the others keep their size. With the listed size
 * they grow, because that size now belongs to fewer rooms.
 */
export function without(flat, gone) {
  if (!gone.size) return flat;
  const rooms = flat.rooms.filter((r) => !gone.has(r.id)), f = flat.scale === "size" ? Math.sqrt(total(flat.rooms) / total(rooms)) : 1;
  return scaled({ ...flat, rooms, open: flat.open.map((o) => ({ ...o, rooms: o.rooms.filter((id) => !gone.has(id)) })) }, f);
}

/**
 * Which rooms stay left out when the same picture is read again, with another size: those that lie mostly on rooms left out before.
 * The place in the picture tells, because metres and numbers can change with the size, and a room can be cut or run together with
 * the next. Empty when it would be all of them, because one room always counts.
 */
export function stillOut(before, gone, now) {
  const inPicture = ({ px }, rooms) => rooms.flatMap((r) => r.floor).map((r) => r.map((v, k) => v * px.ppm + (k % 2 ? px.cy : px.cx)));
  const left = inPicture(before, before.rooms.filter((r) => gone.has(r.id)));
  const shared = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const out = now.rooms.filter((r) => {
    const floor = inPicture(now, [r]);
    return floor.reduce((s, a) => s + left.reduce((t, b) => t + shared(a, b), 0), 0) > 0.5 * floor.reduce((s, a) => s + area(a), 0);
  });
  return new Set(out.length < now.rooms.length ? out.map((r) => r.id) : []);
}

/**
 * Puts a room together that the reader cut in two. In a grainy photo a crumb on one wall and a crumb on the wall across look like
 * the two ends of a wall with a wide door. A real opening of that width has a wall that runs up to it on both sides, so one that
 * starts flat on a crossing wall is none. There must be bare paper in it: on curled paper a real wall can break up for the reader, and
 * its ink is still there. `image` is what toFlat() read.
 */
export function joined(flat, image) {
  const { ppm, cx, cy } = flat.px, grey = greyOf(flat, image);
  /** True when less than 42 percent of the length has ink. A wall with a door in it has 48 percent or more, crumbs mostly below 40. */
  const isBare = ({ axis, r }) => {
    const c = 1 - axis, b = r.map((v, k) => Math.round(v * ppm + (k % 2 ? cy : cx))), around = [];
    for (let y = b[1] - 20; y < b[3] + 20; y += 2) for (let x = b[0] - 20; x < b[2] + 20; x += 2) around.push(grey(x, y));
    const paper = around.sort((p, q) => p - q)[Math.floor(around.length * 0.8)];
    let inked = 0;
    for (let q = b[axis]; q < b[axis + 2]; q++) {
      let dark = 0;
      for (let m = b[c]; m < b[c + 2]; m++) dark += (axis ? grey(m, q) : grey(q, m)) < 0.7 * paper;
      inked += dark >= 3;
    }
    return inked < 0.42 * (b[axis + 2] - b[axis]);
  };
  const wall = (x, y) => flat.walls.some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  const flush = ({ axis, r }, end) => {
    const c = 1 - axis, p = end ? r[axis + 2] + 0.06 : r[axis] - 0.06;
    return [r[c] - 0.25, r[c + 2] + 0.25].some((q) => (axis ? wall(q, p) : wall(p, q)));
  };
  // along a grainy wall the two crumbs can also cut a strip off one room, with the wall itself on its other side
  const hugs = ({ axis, r }) => { const c = 1 - axis, p = (r[axis] + r[axis + 2]) / 2; return [r[c] - 0.06, r[c + 2] + 0.06].some((q) => (axis ? wall(q, p) : wall(p, q))); };
  let { rooms, open } = flat;
  for (const o of flat.open) {
    if (o.kind !== "door" || o.r[o.axis + 2] - o.r[o.axis] < 1.5 || !(flush(o, 0) || flush(o, 1)) || !isBare(o)) continue;
    open = open.filter((q) => q.r !== o.r);
    const [a, b] = o.rooms.map((id) => rooms.find((r) => r.now?.includes(id) || r.id === id));
    if (a && !b && hugs(o)) { rooms = rooms.map((r) => (r === a ? { ...a, m2: +(a.m2 + area(o.r)).toFixed(1), floor: [...a.floor, o.r] } : r)); continue; }
    if (!a || !b || a === b) continue;
    const m2 = a.m2 + b.m2 + area(o.r), at = [0, 1].map((k) => +((a.at[k] * a.m2 + b.at[k] * b.m2) / (a.m2 + b.m2)).toFixed(2));
    rooms = rooms.filter((r) => r !== b).map((r) => (r === a ? { ...a, m2: +m2.toFixed(1), at, name: a.name ?? b.name, floor: [...a.floor, ...b.floor, o.r], sides: [...new Set([...a.sides, ...b.sides])], now: [...(a.now ?? [a.id]), ...(b.now ?? [b.id])] } : r));
  }
  if (open === flat.open) return flat;
  const id = (v) => rooms.find((r) => r.now?.includes(v))?.id ?? v;
  open = open.map((o) => ({ ...o, rooms: [...new Set(o.rooms.map(id))] }));
  const next = { ...flat, open, rooms: rooms.map(({ now, ...r }) => r) };
  return flat.scale === "size" ? scaled(next, Math.sqrt(total(flat.rooms) / total(next.rooms))) : next;
}

/**
 * How much the light changes across the paper, in greys from one block to one a sixteenth of the picture away. Paper in a scan or a
 * screenshot has the same grey nearly everywhere, also with coloured rooms, so half of the steps are zero. In a photo hardly one is.
 * The grain of a wood floor is not light: with `bare` the coloured blocks are left out, unless hardly any other is there.
 */
function shade(image, bare) {
  const { data, width: w, height: h } = image, B = Math.max(4, Math.round(Math.max(w, h) / 48)), bw = Math.floor(w / B), bh = Math.floor(h / B), paper = [];
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const v = [];
    let tinted = 0;
    for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) {
      const o = ((y * B + b) * w + x * B + a) * 4;
      v.push(0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]);
      if (bare && Math.max(data[o], data[o + 1], data[o + 2]) - Math.min(data[o], data[o + 1], data[o + 2]) > 45) tinted++;
    }
    v.sort((p, q) => p - q);
    const top = v.slice(v.length >> 1, Math.ceil(v.length * 0.95)); // the brighter half without glints: paper, not ink
    paper.push(tinted > v.length * 0.1 ? NaN : top.reduce((p, q) => p + q, 0) / top.length);
  }
  if (bare && paper.filter((p) => p >= 0).length < paper.length * 0.1) return shade(image);
  const middle = (dx, dy) => { const v = []; for (let y = 0; y + dy < bh; y++) for (let x = 0; x + dx < bw; x++) { const step = Math.abs(paper[(y + dy) * bw + x + dx] - paper[y * bw + x]); if (step >= 0) v.push(step); } return v.sort((p, q) => p - q)[v.length >> 1] ?? 0; };
  return Math.max(middle(3, 0), middle(0, 3));
}
/** True for paper in uneven light. Scans and screenshots give 0, a sheet that is 5 percent darker on one side gives 1. */
export const isShaded = (image, bare) => shade(image, bare) > 0.7;

/**
 * How much a picture looks like a floor plan: the number of its walls' joints, 0 for none. For a picture whose walls were not read,
 * before anybody is asked about it. Most of what is dark and grey has to be long straight strokes as thick as a wall, both ways,
 * and a wall meets another from the side: the frame of an advert has corners only, a photo and a map have few such strokes.
 * ponytail: walls that are pale, coloured, slanted or thinner than 3 px are not seen. The row then says that there is no plan.
 */
export function looksLikePlan({ data, width: w, height: h }) {
  const N = w * h, L = Math.max(w, h), grey = new Uint8Array(N), count = new Int32Array(256);
  for (let i = 0, o = 0; i < N; i++, o += 4) { grey[i] = 0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]; count[grey[i]]++; }
  let paper = 255;
  for (let n = count[255]; n < N * 0.1; n += count[--paper]);
  const dark = grey.map((v, i) => (v < 0.55 * paper && Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) - Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < 40 ? 1 : 0));
  // how long the dark run through each pixel is, across and down
  const runs = (n, m, at) => { const out = new Int32Array(N); for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { let e = b; while (e < m && dark[at(a, e)]) e++; for (let k = b; k < e; k++) out[at(a, k)] = e - b; b = e; } return out; };
  const across = runs(h, w, (y, x) => y * w + x), down = runs(w, h, (x, y) => y * w + x);
  const wall = (x, y, along, over) => { const i = y * w + x; return x >= 0 && y >= 0 && x < w && y < h && along[i] >= 0.08 * L && over[i] >= 3 && over[i] <= 0.06 * L; };
  const ways = [0, 0], far = Math.round(0.05 * L), joints = [];
  let inked = 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!dark[i]) continue;
    inked++;
    if (wall(x, y, across, down)) ways[0]++;
    else if (wall(x, y, down, across)) ways[1]++;
    else if (Math.min(across[i], down[i]) >= 0.08 * L && !joints.some(([a, b]) => Math.abs(a - x) < far && Math.abs(b - y) < far)
      && [wall(x - far, y, across, down), wall(x + far, y, across, down), wall(x, y - far, down, across), wall(x, y + far, down, across)].filter(Boolean).length > 2) joints.push([x, y]);
  }
  return ways[0] + ways[1] >= 0.4 * inked && Math.min(...ways) >= 0.1 * inked ? joints.length : 0;
}
