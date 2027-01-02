// Finds the flat on a sheet before anything is read: the group of thick connected walls that has gaps for doors and windows.
// A table, a frame or a small map has thick lines too, but no gaps. Where a thing stands on the page plays no part.
//
// The working form, one for sharp and soft pictures, in which everything is found: a coloured plan becomes black walls and
// dark ink on white (plain(), its colours told apart on a smoothed copy), a grainy scan is smoothed (degrained()), then straighten() evens out the light and inkOf()
// splits ink from paper where this picture's own greys part best. A scan or a screenshot
// is read twice (toFlatTwice() in to_flat.js), at its own size and at others. Only what two readings give is a flat; else
// there is none, which is better than a wrong one.
import { cover, inkOf, parts, scaleBar, solid, straighten } from "../read_plan.js";
import { toFlatTwice } from "../to_flat.js";

/** The middle of each pixel and its eight neighbours, colour by colour: grain and soft edges go, walls stay. */
function median({ data, width: w, height: h }) {
  const out = data.slice(), W = w * 4;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let o = (y * w + x) * 4, e = o + 3; o < e; o++) {
    let p0 = data[o - W - 4], p1 = data[o - W], p2 = data[o - W + 4], p3 = data[o - 4], p4 = data[o], p5 = data[o + 4], p6 = data[o + W - 4], p7 = data[o + W], p8 = data[o + W + 4], t;
      // the fixed exchanges that leave the middle one of nine in p4 (Paeth), no array and no loop
      if (p1 > p2) { t = p1; p1 = p2; p2 = t; }
      if (p4 > p5) { t = p4; p4 = p5; p5 = t; }
      if (p7 > p8) { t = p7; p7 = p8; p8 = t; }
      if (p0 > p1) { t = p0; p0 = p1; p1 = t; }
      if (p3 > p4) { t = p3; p3 = p4; p4 = t; }
      if (p6 > p7) { t = p6; p6 = p7; p7 = t; }
      if (p1 > p2) { t = p1; p1 = p2; p2 = t; }
      if (p4 > p5) { t = p4; p4 = p5; p5 = t; }
      if (p7 > p8) { t = p7; p7 = p8; p8 = t; }
      if (p0 > p3) { t = p0; p0 = p3; p3 = t; }
      if (p5 > p8) { t = p5; p5 = p8; p8 = t; }
      if (p4 > p7) { t = p4; p4 = p7; p7 = t; }
      if (p3 > p6) { t = p3; p3 = p6; p6 = t; }
      if (p1 > p4) { t = p1; p1 = p4; p4 = t; }
      if (p2 > p5) { t = p2; p2 = p5; p5 = t; }
      if (p4 > p7) { t = p4; p4 = p7; p7 = t; }
      if (p4 > p2) { t = p4; p4 = p2; p2 = t; }
      if (p6 > p4) { t = p6; p6 = p4; p4 = t; }
      if (p4 > p2) { t = p4; p4 = p2; p2 = t; }
    out[o] = p4;
  }
  return out;
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const plained = new WeakMap();
/** plainOnce(), once for a picture. Nothing may change image.data after the first call. */
export function plain(image) {
  const had = plained.get(image.data); if (had) return had === true ? image : had;
  const out = plainOnce(image); plained.set(image.data, out === image ? true : out); return out;
}

/**
 * The working form of a picture, the same for a sharp and a soft one. A coloured plan has a floor that can be as dark as its
 * walls. The walls are the other colour that borders on bare paper, the floor lies inside them. Colours are told apart on a
 * smoothed copy and near shades count as one, so grain and blur do not split a colour. Walls become black, everything else
 * that is not ink becomes paper. A picture without such a floor stays as it is. No colour is fixed in advance.
 */
function plainOnce(image) {
  const { data, width: w, height: h } = image, N = w * h;
  // a plan in grey and black has no floor colour, and needs none of what follows
  let coloured = 0;
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const r = data[o], g = data[o + 1], b = data[o + 2];
    if ((r > g ? (r > b ? r : b) : g > b ? g : b) - (r < g ? (r < b ? r : b) : g < b ? g : b) > 45) coloured++;
  }
  if (coloured < N * 0.02) return image;
  const count = new Int32Array(4096), sum = new Float64Array(4096 * 3), bin = (d, i) => ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4);
  for (let i = 0, o = 0; i < N; i++, o += 4) { const b = bin(data, i), s = b * 3; count[b]++; sum[s] += data[o]; sum[s + 1] += data[o + 1]; sum[s + 2] += data[o + 2]; }
  // the colours of the picture: the commonest bins first, each takes in its near shades
  const colours = [], of = new Int8Array(4096).fill(-1);
  for (const b of [...count.keys()].filter((b) => count[b]).sort((a, b) => count[b] - count[a])) {
    const rgb = [0, 1, 2].map((c) => sum[b * 3 + c] / count[b]);
    let n = colours.findIndex((o) => far(o.rgb, rgb) < 36);
    if (n < 0 && count[b] > N * 0.001 && colours.length < 100) n = colours.push({ rgb, n: 0, edge: 0 }) - 1;
    if (n >= 0) { of[b] = n; colours[n].n += count[b]; }
  }
  const soft = median(image), at = new Int8Array(N);
  for (let i = 0; i < N; i++) at[i] = of[bin(soft, i)];
  const paper = 0;
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) { const i = y * w + x; if (at[i] > 0 && (at[i - 4] === paper || at[i + 4] === paper || at[i - 4 * w] === paper || at[i + 4 * w] === paper)) colours[at[i]].edge++; }
  const fills = colours.slice(1).filter((f) => f.n > N * 0.005).sort((a, b) => b.n - a.n);
  const floor = fills.find((f) => f.edge < f.n * 0.04 && f.n > N * 0.03 && Math.max(...f.rgb) - Math.min(...f.rgb) > 60);
  const wall = floor && fills.find((f) => f.edge > f.n * 0.05 && far(f.rgb, floor.rgb) > 45);
  if (!wall) return image;
  const out = new Uint8ClampedArray(data.length).fill(255);
  const [wr, wg, wb] = wall.rgb;
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const r = data[o], g = data[o + 1], b = data[o + 2], x = soft[o] - wr, y = soft[o + 1] - wg, z = soft[o + 2] - wb;
    // Math.hypot(x, y, z) < 45 to the last bit, asked only next to the limit: a square root rounds (20, 20, 35) to 45, and the
    // wall's mean colour is not whole, so neither does "s === 2025" find every such pixel
    const s = x * x + y * y + z * z, v = s < 2024.999 || (s < 2025.001 && Math.hypot(x, y, z) < 45) ? 0 : 0.3 * r + 0.59 * g + 0.11 * b;
    // dark ink, and the grey of a thin line on bare paper, which a soft copy leaves pale: window lines join the wall ends
    if (v < 100 || (v < 200 && (r > g ? (r > b ? r : b) : g > b ? g : b) - (r < g ? (r < b ? r : b) : g < b ? g : b) < 30)) out[o] = out[o + 1] = out[o + 2] = v;
  }
  return { data: out, width: w, height: h };
}

/**
 * Only the dark lines without colour of a coloured picture, black on white: dark grey walls on a wood floor as dark as they are,
 * with tiles and furniture. At double size, as such walls are often 3 to 5 pixels thick. null where the picture has no colour.
 * ponytail: fixed limits of grey and colour. Walls paler than 130 or tinted stay unread; take them from the picture when one shows up.
 */
export function darkWalls(image) {
  const { data, width, height } = image, out = new Uint8ClampedArray(data.length).fill(255);
  let coloured = 0;
  for (let o = 0; o < data.length; o += 4) {
    const r = data[o], g = data[o + 1], b = data[o + 2], most = Math.max(r, g, b), by = most - Math.min(r, g, b);
    if (by > 45) coloured++;
    // a thin line of a window on paper comes out paler than it was drawn: it keeps its grey
    if (most < 160 && by < 32) out[o] = out[o + 1] = out[o + 2] = most < 130 ? 0 : most;
  }
  if (coloured < width * height * 0.02) return null;
  const walls = { data: out, width, height };
  return Math.max(width, height) <= 1400 ? resized(walls, 2) : walls;
}

/** Grain: most pixels differ from their neighbour. Paper and walls are even, so a clean or a soft picture has none. */
function grainy({ data, width: w, height: h }, share = 0.5) {
  let even = 0, n = 0;
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w - 1; x += 3, n++) { const o = (y * w + x) * 4; if (Math.abs(data[o + 1] - data[o + 5]) < 4) even++; }
  return even < n * share;
}

/** Each pixel mixed with its eight neighbours, the middle one counted most: grain goes, a thin line stays as a grey one. */
function smooth({ data, width: w, height: h }) {
  const out = data.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0, o = (y * w + x) * 4; c < 3; c++) {
    let v = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += data[o + (b * w + a) * 4 + c] * (2 - Math.abs(a)) * (2 - Math.abs(b));
    out[o + c] = v / 16;
  }
  return { data: out, width: w, height: h };
}

/**
 * A grainy scan or screenshot is smoothed before anything is found, a coloured plan already at a little grain. A photo goes
 * through flatten() and is not: smoothed, a photo without its corners set could pass for a scan.
 */
export function degrained(image) {
  if (plain(image) === image) return grainy(image) ? smooth(image) : image;
  // Grain that splits the wood floor or eats a thin wall starts much lower than what a grey scan needs, and it has to go
  // before the colours are told apart: smoothed, then the middle of nine.
  return grainy(image, 0.9) ? plain({ ...image, data: median(smooth(image)) }) : image;
}

/**
 * The flats in the ink of a picture: `frames`, the flat first and more than one only where something else looks like a second
 * level, which is then read with it and never left out without a word. Also the scale bar. `faint` also has the thin lines,
 * `shell` the strokes as thick as a wall. With `fine` a core of slimmer walls that stands free inside the flat is kept too, if it has a door.
 */
export function flats(ink, faint, w, h, fine = false) {
  // A wall is first taken to be as thick as its share of the page. Where nothing qualifies so, the walls are slimmer than that.
  for (let k = Math.max(5, Math.round(Math.max(w, h) / 150)); ; k = Math.max(5, k - 3)) {
    let found = flatsOf(ink, faint, w, h, k);
    if (found.crowded) return found;
    if (!found.frames.length && k > 5) continue;
    // A page with only one drawing, its walls slim for the door or the gap in them: that gap may be longer than 15 of them.
    if (!found.frames.length) { const wide = flatsOf(ink, faint, w, h, k, 30); if (wide.main && !wide.groups.length) found = wide; }
    // a second level can be drawn in slimmer walls than the first, so what is left out is looked at once more with the slimmest
    const { main } = found;
    if (!main) return found;
    for (const g of found.groups) if (isLevel(g, main)) found.frames.push(g.box);
    const slim = k > 5 ? flatsOf(ink, faint, w, h, 5) : found;
    if (slim.crowded) return slim; // or a second level could be left out without a word
    // in walls as thin as that a doorway is long for the wall: an outline with one gap is looked for with up to 20 widths too
    const wide = flatsOf(ink, faint, w, h, 5, 20).groups.filter((g) => g.gaps === 1);
    for (const g of [...slim.groups, ...wide]) {
      // what the first look already has, or has turned down, is as large here: only walls too slim for it are new
      if (!isLevel(g, main) || [...found.frames, ...found.groups.filter((o) => g.gaps !== 1 || g.opening || (o.gaps && area(o.box) >= area(g.box) * 0.9)).map((o) => o.box)].some((b) => overlaps(b, g.box))) continue;
      const [x0, y0, x1, y1] = g.box;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) found.shell[y * w + x] |= slim.shell[y * w + x];
      found.frames.push(g.box);
    }
    if (fine) for (const { box, gaps } of [...slim.groups, ...wide]) {
      if (!gaps || box[0] < main.box[0] || box[1] < main.box[1] || box[2] > main.box[2] || box[3] > main.box[3] || area(box) < area(main.box) * 0.02) continue;
      for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) found.shell[y * w + x] |= slim.shell[y * w + x];
    }
    return found;
  }
}

const area = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Beside the flat, with room in it, and with a gap: it counts as a level. Nothing here can tell for sure that such an outline is
 * a logo, a small map or a table, so none is left out for how it is drawn: a refusal is better than a level left out. What is
 * far too small to hold a room is none. What reaches into the frame of the flat is a part of it that came apart. What goes
 * round the flat is a frame of the page.
 */
function isLevel({ box, gaps }, { box: main }) {
  if (area(box) < area(main) * 0.05 || (box[0] <= main[0] && box[1] <= main[1] && box[2] >= main[2] && box[3] >= main[3])) return false;
  return gaps >= 1;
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

/** The most wall rectangles of a picture that is searched. The own sheets and their soft copies have 1035 at most. */
const MOST_RECTS = 5000;

/** The flats whose outer walls survive a square of k pixels. */
function flatsOf(ink, faint, w, h, k, long = 15) {
  const shell = solid(ink, w, h, k);
  const pieces = parts(shell, w, h), bar = scaleBar(pieces), drawn = parts(faint, w, h);
  const of = new Int32Array(w * h).fill(-1);
  drawn.forEach((d, n) => { for (const p of d.part) of[p] = n; });
  const inBar = ([x0, y0, x1, y1]) => !!bar && x0 >= bar.box[0] - 2 && y0 >= bar.box[1] - 2 && x1 <= bar.box[2] + 2 && y1 <= bar.box[3] + 2;
  // what is drawn in one go belongs together, and so do two wall ends on one line with a door or a window between them
  const up = drawn.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, gaps = [];
  const rects = cover(shell, w, h).filter((r) => !inBar(r)), bare = [];
  // a crafted or heavily textured picture: what follows is quadratic in the rectangles, so it is not searched
  if (rects.length > MOST_RECTS) return { frames: [], groups: [], crowded: true, bar, shell, drawn };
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
      // the lines that run through the whole gap, such as those of a window, are no filling of it
      for (let m = a[c]; m <= a[c + 2]; m++) {
        let dark = 0;
        for (let p = a[axis + 2] + 1; p < next.b[axis]; p++) dark += ink[axis ? p * w + m : m * w + p];
        if (dark >= next.gap * 0.9) { lines++; lineInk += dark; }
      }
      const bridged = lined >= next.gap * 0.9, few = lines <= thick(a) * 0.75;
      // the lines across the gap, each with paper before the next: a window has two or more, or one thin one
      let runs = 0, widest = 0, middle = false;
      for (let m = a[c], run = 0; m <= a[c + 2] + 1; m++) {
        let have = 0;
        for (let p = a[axis + 2] + 1; m <= a[c + 2] && p < next.b[axis]; p++) have += faint[axis ? p * w + m : m * w + p];
        if (have >= next.gap * 0.9) { if (!run++) runs++; widest = Math.max(widest, run); continue; }
        // one run of lines, and about in the middle of the wall
        if (run) middle = Math.abs(m - a[c] - run / 2 - thick(a) / 2) <= thick(a) * 0.2;
        run = 0;
      }
      if (bridged && few) { anyInk -= lineInk; n -= lines * next.gap; }
      // a gap far longer than a door is one only where lines bridge it
      if (next.gap > Math.min(thick(a), thick(next.b)) * long && !bridged) continue;
      // A gap that is mostly ink is none: a thick stroke, or a thin line of a table that is only broken in places.
      if (thickInk >= n * 0.25 || anyInk >= n * 0.6) continue;
      // The two ends belong together when they are drawn in one go, or a line, also a broken one, or a door swing runs between them.
      const i = of[a[1] * w + a[0]], j = of[next.b[1] * w + next.b[0]], p0 = a[axis + 2] + 1, p1 = next.b[axis] - 1;
      if (i !== j && lined < next.gap * 0.5 && !swings(faint, w, h, axis, p0, p1, [a[c], a[c + 2]])) {
        // Or two bare gaps join the same two pieces, each between two free wall ends: corners of two drawings are no such ends.
        const t = thick(a), mid = (a[c] + a[c + 2]) >> 1;
        const free = (p) => [mid - t, mid + t].every((m) => { const x = axis ? m : p, y = axis ? p : m; return x < 0 || y < 0 || x >= w || y >= h || !shell[y * w + x]; });
        if (free(p0 - 1 - (t >> 1)) && free(p1 + 1 + (t >> 1))) bare.push({ i, j, gap: { axis, p0, p1, c0: a[c], c1: a[c + 2], opening: false } });
        continue;
      }
      up[root(i)] = root(j);
      // one broad line running on is a line that is only thinner there, as in a table of a soft picture: no gap
      if (long === 15 && bridged && runs === 1 && widest >= thick(a) * 0.4) continue;
      // the same gap can be met again from a second rectangle of the same wall
      if (!gaps.some((o) => o.axis === axis && o.p0 <= p1 && o.p1 >= p0 && o.c0 <= a[c + 2] && o.c1 >= a[c]))
        gaps.push({ i, axis, p0, p1, c0: a[c], c1: a[c + 2], opening: (bridged && few && (runs >= 2 || (runs === 1 && middle))) || swings(faint, w, h, axis, p0, p1, [a[c], a[c + 2]]) });
    }
  }
  const pairs = new Map(), pair = ({ i, j }) => (i < j ? `${i} ${j}` : `${j} ${i}`);
  for (const o of bare) { const list = pairs.get(pair(o)); if (list) list.push(o); else pairs.set(pair(o), [o]); }
  for (const { i, j, gap } of bare) {
    const same = pairs.get(pair({ i, j }));
    // the same gap can be met twice, so two that lie apart are wanted
    if (!same.some((o) => o.gap.axis !== gap.axis || o.gap.p0 > gap.p1 || o.gap.p1 < gap.p0 || o.gap.c0 > gap.c1 || o.gap.c1 < gap.c0)) continue;
    up[root(i)] = root(j);
    if (!gaps.some((o) => o.axis === gap.axis && o.p0 <= gap.p1 && o.p1 >= gap.p0 && o.c0 <= gap.c1 && o.c1 >= gap.c0)) gaps.push({ i, ...gap });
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
  // a flat has two gaps or more. Where nothing has, one window or door swing is enough, and after that one bare doorway in an
  // outline that goes round no other thick drawing, as a frame of the page does.
  const holds = ({ box: a }) => [...groups.values()].some(({ box: b }) => b !== a && b[0] >= a[0] && b[1] >= a[1] && b[2] <= a[2] && b[3] <= a[3]);
  const most = (test) => [...groups.values()].filter(test).sort((a, b) => b.ink - a.ink)[0];
  const main = most((g) => g.gaps >= 2 || dark(g)) ?? most((g) => g.opening) ?? most((g) => g.gaps && !holds(g));
  return { main, frames: main ? [main.box] : [], groups: [...groups.values()].filter((g) => g !== main), bar, shell, drawn };
}

/** Leaves only the flats and the scale bar: what lies beside them goes, and loose thin strokes in them, which are furniture. */
export function onlyFlats({ frames, bar, shell, drawn }, ink, lum, w) {
  const keep = new Uint8Array(ink.length), inside = (p, [x0, y0, x1, y1]) => { const x = p % w, y = (p / w) | 0; return x >= x0 - 2 && x <= x1 + 2 && y >= y0 - 2 && y <= y1 + 2; };
  const boxes = bar ? [...frames, bar.box] : frames;
  for (const d of drawn) if (d.part.some((p) => shell[p])) for (const p of d.part) if (boxes.some((b) => inside(p, b))) keep[p] = 1;
  if (bar) for (let p = 0; p < ink.length; p++) if (inside(p, bar.box)) keep[p] = 1;
  for (let p = 0; p < ink.length; p++) if (!keep[p]) { ink[p] = 0; lum[p] = 255; }
}

/**
 * The second reading of a picture is at one of these shares of its size, the first of them that agrees with the first
 * reading. What only one size shows is not there to stay.
 */
export const SECONDS = [0.8, 1.25];

/** The picture at f times its size, each pixel mixed from the four that it lies between. */
export function resized({ data, width, height }, f) {
  const W = Math.round(width * f), H = Math.round(height * f), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.min(width - 1.001, x / f), v = Math.min(height - 1.001, y / f), i = u | 0, j = v | 0, p = u - i, q = v - j, a = (j * width + i) * 4, b = a + width * 4;
    for (let k = 0; k < 4; k++) out[(y * W + x) * 4 + k] = (data[a + k] * (1 - p) + data[a + 4 + k] * p) * (1 - q) + (data[b + k] * (1 - p) + data[b + 4 + k] * p) * q;
  }
  return { data: out, width: W, height: H };
}

/**
 * { flat, others } in pixels of the picture: the frame of the flat's outer walls, and the frames of what is drawn and is not the
 * flat. There is no flat where toFlatTwice() finds none. The size only sets a scale, and any does for that.
 */
export function findFlat(image) {
  const { ink, faint, w, h } = inkOf(straighten(plain(degrained(image))));
  const { frames: [first = null], drawn } = flats(ink, faint, w, h);
  const flat = first && toFlatTwice(image, 60) ? first : null;
  const apart = (b) => !flat || b[2] < flat[0] || b[0] > flat[2] || b[3] < flat[1] || b[1] > flat[3];
  return { flat, others: drawn.map((d) => d.box).filter((b) => apart(b) && Math.min(b[2] - b[0], b[3] - b[1]) >= 10) };
}
