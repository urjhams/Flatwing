// Finds the flat on a sheet before anything is read: the group of thick connected walls that has gaps for doors and windows.
// A table, a frame or a small map has thick lines too, but no gaps. Where a thing stands on the page plays no part.
import { cover, inkOf, parts, scaleBar, solid, straighten } from "../read_plan.js";

/**
 * A coloured plan has a floor that can be as dark as its walls. The walls are the other colour that borders on bare paper, the
 * floor lies inside them. Walls become black, everything else that is not ink becomes paper. No colour is fixed in advance.
 */
export function plain(image) {
  const { data, width: w, height: h } = image, N = w * h, key = (i) => ((data[i * 4] >> 4) << 8) | ((data[i * 4 + 1] >> 4) << 4) | (data[i * 4 + 2] >> 4);
  const count = new Int32Array(4096), sum = new Float64Array(4096 * 3);
  for (let i = 0; i < N; i++) { const b = key(i); count[b]++; for (let c = 0; c < 3; c++) sum[b * 3 + c] += data[i * 4 + c]; }
  const paper = count.indexOf(count.reduce((a, b) => Math.max(a, b), 0));
  const edge = new Int32Array(4096);
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { const i = y * w + x; if ([i - 3, i + 3, i - 3 * w, i + 3 * w].some((j) => key(j) === paper)) edge[key(i)]++; }
  const fills = [...count.keys()].filter((b) => b !== paper && count[b] > N * 0.005).map((b) => ({ n: count[b], edge: edge[b] / count[b], rgb: [0, 1, 2].map((c) => sum[b * 3 + c] / count[b]) })).sort((a, b) => b.n - a.n);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const floor = fills.find((f) => f.edge < 0.03 && f.n > N * 0.03 && Math.max(...f.rgb) - Math.min(...f.rgb) > 60);
  const wall = floor && fills.find((f) => f.edge > 0.05 && far(f.rgb, floor.rgb) > 45);
  if (!wall) return image;
  const out = new Uint8ClampedArray(data.length).fill(255);
  for (let i = 0; i < N; i++) {
    const rgb = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], v = far(rgb, wall.rgb) < 35 ? 0 : 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
    if (v < 100) out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
  }
  return { data: out, width: w, height: h };
}

/**
 * The flats in the ink of a picture: `frames`, the flat first and more than one only where something else looks like a second
 * level, which is then read with it and never left out without a word. Also the scale bar. `faint` also has the thin lines,
 * `shell` the strokes as thick as a wall.
 */
export function flats(ink, faint, w, h) {
  // A wall is first taken to be as thick as its share of the page. Where nothing qualifies so, the walls are slimmer than that.
  for (let k = Math.max(5, Math.round(Math.max(w, h) / 150)); ; k = Math.max(5, k - 3)) {
    const found = flatsOf(ink, faint, w, h, k);
    if (!found.frames.length && k > 5) continue;
    // a second level can be drawn in slimmer walls than the first, so what is left out is looked at once more with the slimmest
    const [main] = found.frames;
    if (!main) return found;
    for (const g of found.groups) if (isLevel(g, main)) found.frames.push(g.box);
    const slim = k > 5 ? flatsOf(ink, faint, w, h, 5) : null;
    for (const g of slim?.groups ?? []) {
      // what the first look already has, or has turned down, is as large here: only walls too slim for it are new
      if (!isLevel(g, main) || [...found.frames, ...found.groups.map((o) => o.box)].some((b) => overlaps(b, g.box))) continue;
      const [x0, y0, x1, y1] = g.box;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) found.shell[y * w + x] |= slim.shell[y * w + x];
      found.frames.push(g.box);
    }
    return found;
  }
}

const area = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Beside the flat, with room in it, and with a window, a door or two gaps. One break alone is no sign: logos, frames and small maps
 * have one. What reaches into the frame of the flat is a part of it that came apart, and there one gap is enough. What goes round
 * the flat is a frame of the page.
 */
function isLevel({ box, gaps, opening }, main) {
  if (area(box) < area(main) * 0.05 || (box[0] <= main[0] && box[1] <= main[1] && box[2] >= main[2] && box[3] >= main[3])) return false;
  return overlaps(box, main) ? gaps >= 1 : !!opening || gaps >= 2;
}

/** True where the quarter circle of a door swing starts at one end of a gap, on either face of the wall. */
function swings(faint, w, h, axis, p0, p1, faces) {
  const r = p1 - p0 + 1, drawn = (p, m) => { const x = Math.round(axis ? m : p), y = Math.round(axis ? p : m); return x >= 0 && y >= 0 && x < w && y < h && faint[y * w + x]; };
  return [[p0, 1], [p1, -1]].some(([hinge, along]) => faces.some((face, side) => {
    for (let a = 20; a <= 70; a += 5) {
      const u = along * Math.cos((a * Math.PI) / 180), v = (side ? 1 : -1) * Math.sin((a * Math.PI) / 180);
      if (![-3, -2, -1, 0, 1, 2, 3].some((d) => drawn(hinge + u * (r + d), face + v * (r + d)))) return false;
    }
    return true;
  }));
}

/** The flats whose outer walls survive a square of k pixels. */
function flatsOf(ink, faint, w, h, k) {
  const shell = solid(ink, w, h, k);
  const pieces = parts(shell, w, h), bar = scaleBar(pieces), drawn = parts(faint, w, h);
  const of = new Int32Array(w * h).fill(-1);
  drawn.forEach((d, n) => { for (const p of d.part) of[p] = n; });
  const inBar = ([x0, y0, x1, y1]) => !!bar && x0 >= bar.box[0] - 2 && y0 >= bar.box[1] - 2 && x1 <= bar.box[2] + 2 && y1 <= bar.box[3] + 2;
  // what is drawn in one go belongs together, and so do two wall ends on one line with a door or a window between them
  const up = drawn.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, gaps = [];
  const rects = cover(shell, w, h).filter((r) => !inBar(r));
  for (const axis of [0, 1]) {
    const c = 1 - axis, thick = (r) => r[c + 2] - r[c] + 1;
    // as in openings(): a rectangle much wider across than it is long is a slice of a crossing wall, not the end of a wall
    const ends = rects.filter((r) => thick(r) <= 2 * (r[axis + 2] - r[axis] + 1));
    for (const a of ends) {
      let next = null;
      for (const b of ends) {
        const gap = b[axis] - a[axis + 2] - 1, t = Math.min(thick(a), thick(b));
        if (gap < t * 0.9 || gap > t * 40 || Math.max(thick(a), thick(b)) > t * 1.35 || Math.abs(a[c] + a[c + 2] - b[c] - b[c + 2]) > t * 0.6) continue;
        if (!next || gap < next.gap) next = { b, gap };
      }
      if (!next) continue;
      let thickInk = 0, anyInk = 0, lined = 0, n = 0, lines = 0, lineInk = 0;
      for (let p = a[axis + 2] + 1; p < next.b[axis]; p++) {
        let line = 0;
        for (let m = a[c]; m <= a[c + 2]; m++, n++) { const q = axis ? p * w + m : m * w + p; thickInk += shell[q]; anyInk += ink[q]; line |= faint[q]; }
        lined += line;
      }
      // a window has a line along each face of the wall; a gap in a frame with one more line beside it has not
      const faced = (r, p0, p1) => {
        const along = (m) => { let have = 0; for (let p = p0; p <= p1; p++) have += faint[axis ? p * w + m : m * w + p]; return have >= (p1 - p0 + 1) * 0.9; };
        const reach = Math.floor(thick(r) / 4), near = (from, step) => Array.from({ length: reach + 1 }, (_, n) => from + n * step).some(along);
        return near(r[c], 1) && near(r[c + 2], -1);
      };
      // the lines that run through the whole gap, such as those of a window, are no filling of it
      for (let m = a[c]; m <= a[c + 2]; m++) {
        let dark = 0;
        for (let p = a[axis + 2] + 1; p < next.b[axis]; p++) dark += ink[axis ? p * w + m : m * w + p];
        if (dark >= next.gap * 0.9) { lines++; lineInk += dark; }
      }
      const bridged = lined >= next.gap * 0.9, few = lines <= thick(a) * 0.75;
      if (bridged && few) { anyInk -= lineInk; n -= lines * next.gap; }
      // a gap far longer than a door is one only where lines bridge it
      if (next.gap > Math.min(thick(a), thick(next.b)) * 15 && !bridged) continue;
      // The two ends belong together when they are drawn in one go or a line, also a broken one, runs between them. A gap that is
      // mostly ink is none: a thick stroke, or a thin line of a table that is only broken in places.
      const i = of[a[1] * w + a[0]], j = of[next.b[1] * w + next.b[0]];
      if ((i !== j && lined < next.gap * 0.5) || thickInk >= n * 0.25 || anyInk >= n * 0.6) continue;
      up[root(i)] = root(j);
      const p0 = a[axis + 2] + 1, p1 = next.b[axis] - 1;
      // the same gap can be met again from a second rectangle of the same wall
      if (!gaps.some((o) => o.axis === axis && o.p0 <= p1 && o.p1 >= p0 && o.c0 <= a[c + 2] && o.c1 >= a[c]))
        gaps.push({ i, axis, p0, p1, c0: a[c], c1: a[c + 2], opening: (bridged && few && faced(a, p0, p1)) || swings(faint, w, h, axis, p0, p1, [a[c], a[c + 2]]) });
    }
  }
  const groups = new Map();
  for (const p of pieces) {
    if (inBar(p.box) || of[p.part[0]] < 0) continue;
    const id = root(of[p.part[0]]), g = groups.get(id) ?? { box: [w, h, 0, 0], ink: 0, gaps: 0 };
    g.box = g.box.map((v, k) => (k < 2 ? Math.min : Math.max)(v, p.box[k]));
    g.ink += p.ink;
    groups.set(id, g);
  }
  for (const { i, opening } of gaps) { const g = groups.get(root(i)); if (g) { g.gaps++; g.opening ||= opening; } }
  // A picture that is mostly one dark thing has no gaps to show. It is read, and isPlan() says whether its rooms are any.
  const dark = ({ box: [x0, y0, x1, y1], ink: n }) => (x1 - x0) * (y1 - y0) > w * h * 0.25 && n > (x1 - x0) * (y1 - y0) * 0.5;
  const [main] = [...groups.values()].filter((g) => g.gaps >= 2 || dark(g)).sort((a, b) => b.ink - a.ink);
  return { frames: main ? [main.box] : [], groups: [...groups.values()].filter((g) => g !== main), bar, shell, drawn };
}

/** Leaves only the flats and the scale bar: what lies beside them goes, and loose thin strokes in them, which are furniture. */
export function onlyFlats({ frames, bar, shell, drawn }, ink, lum, w) {
  const keep = new Uint8Array(ink.length), inside = (p, [x0, y0, x1, y1]) => { const x = p % w, y = (p / w) | 0; return x >= x0 - 2 && x <= x1 + 2 && y >= y0 - 2 && y <= y1 + 2; };
  const boxes = bar ? [...frames, bar.box] : frames;
  for (const d of drawn) if (d.part.some((p) => shell[p])) for (const p of d.part) if (boxes.some((b) => inside(p, b))) keep[p] = 1;
  if (bar) for (let p = 0; p < ink.length; p++) if (inside(p, bar.box)) keep[p] = 1;
  for (let p = 0; p < ink.length; p++) if (!keep[p]) { ink[p] = 0; lum[p] = 255; }
}

/** { flat, others } in pixels of the picture: the frame of the flat's outer walls, and the frames of what is drawn and is not the flat. */
export function findFlat(image) {
  const { lum, ink, faint, w, h } = inkOf(straighten(plain(image)));
  const { frames: [flat = null], drawn } = flats(ink, faint, w, h);
  const apart = (b) => !flat || b[2] < flat[0] || b[0] > flat[2] || b[3] < flat[1] || b[1] > flat[3];
  return { flat, others: drawn.map((d) => d.box).filter((b) => apart(b) && Math.min(b[2] - b[0], b[3] - b[1]) >= 10) };
}
