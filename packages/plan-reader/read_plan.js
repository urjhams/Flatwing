// Finds the walls of a floor plan in its pixels. No AI, no key, works on the visitor's own device.
// Walls are the thick dark strokes. Letters, door swings, dimension lines and hatching are thin, so they
// vanish when only pixels are kept that fit inside a solid square of ink.
import { flats, onlyFlats, plain } from "./sheet/find_flat.js";
/** A phone photo has shade and a slight turn. Both go first: divide by the local paper brightness, then turn it straight. */
export function straighten({ data, width: w, height: h }) {
  const B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B), g = new Float32Array(w * h), bg = new Float32Array(bw * bh);
  for (let i = 0; i < w * h; i++) { const o = i * 4, r = data[o], q = data[o + 1], b = data[o + 2], mx = Math.max(r, q, b); g[i] = mx - Math.min(r, q, b) > 0.28 * mx ? mx : 0.3 * r + 0.59 * q + 0.11 * b; }
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const v = []; for (let b = y * B; b < Math.min(h, (y + 1) * B); b += 2) for (let a = x * B; a < Math.min(w, (x + 1) * B); a += 2) v.push(g[b * w + a]); v.sort((p, q) => p - q); bg[y * bw + x] = v[(v.length * 0.88) | 0]; }
  // a block full of wall has no paper in it, so it takes the brightest neighbour
  const near = bg.map((_, i) => { const x = i % bw, y = (i / bw) | 0; let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < bw && y + b >= 0 && y + b < bh) m = Math.max(m, bg[(y + b) * bw + x + a]); return m; });
  const lum = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(bw - 1.001, x / B - 0.5)), v = Math.max(0, Math.min(bh - 1.001, y / B - 0.5)), a = u | 0, b = v | 0, p = u - a, q = v - b, j0 = Math.min(bh - 1, b) * bw, j1 = Math.min(bh - 1, b + 1) * bw, i0 = Math.min(bw - 1, a), i1 = Math.min(bw - 1, a + 1); lum[y * w + x] = Math.min(255, (255 * g[y * w + x]) / Math.max(40, (near[j0 + i0] * (1 - p) + near[j0 + i1] * p) * (1 - q) + (near[j1 + i0] * (1 - p) + near[j1 + i1] * p) * q)); }
  // the turn at which dark pixels line up best in rows and columns
  const pts = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lum[y * w + x] < 170 && Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 30 === 0) pts.push(x - w / 2, y - h / 2);
  let best = -1, turn = 0; const R = Math.ceil(Math.hypot(w, h)); for (let d = -8; d <= 8; d += 0.25) { const c = Math.cos((d * Math.PI) / 180), n = Math.sin((d * Math.PI) / 180), X = new Float64Array(R), Y = new Float64Array(R); for (let i = 0; i < pts.length; i += 2) { X[(pts[i] * c + pts[i + 1] * n + R / 2) | 0]++; Y[(-pts[i] * n + pts[i + 1] * c + R / 2) | 0]++; } let e = 0; for (let i = 0; i < R; i++) e += X[i] * X[i] + Y[i] * Y[i]; if (e > best * 1.004) { best = e; turn = d; } }
  if (!turn) return { lum, w, h, turn };
  const c = Math.cos((turn * Math.PI) / 180), n = Math.sin((turn * Math.PI) / 180), out = new Float32Array(w * h).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = x - w / 2, b = y - h / 2, u = a * c - b * n + w / 2, v = a * n + b * c + h / 2, i = u | 0, j = v | 0; if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue; const p = u - i, q = v - j; out[y * w + x] = (lum[j * w + i] * (1 - p) + lum[j * w + i + 1] * p) * (1 - q) + (lum[(j + 1) * w + i] * (1 - p) + lum[(j + 1) * w + i + 1] * p) * q; }
  return { lum: out, w, h, turn };
}

/** Which pixels of a straightened picture are ink. `faint` also has the thin and pale lines. */
export function inkOf({ lum: soft, w, h }) {
  const N = w * h, lum = new Uint8Array(N); for (let i = 0; i < N; i++) { const v = soft[i]; lum[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
  // the grey that best splits ink from paper (Otsu)
  const H = new Array(256).fill(0); for (const v of lum) H[v]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i]; let sB = 0, wB = 0, best = 0, cut = 128;
  for (let i = 0; i < 256; i++) { wB += H[i]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += i * H[i]; const d = sB / wB - (sum - sB) / wF, v = wB * wF * d * d; if (v > best) { best = v; cut = i; } }
  const ink = new Uint8Array(N); for (let i = 0; i < N; i++) ink[i] = lum[i] <= cut ? 1 : 0;
  return { lum, ink, faint: lum.map((v) => (v < cut + (255 - cut) * 0.6 ? 1 : 0)), cut, w, h };
}

/** The ink that fits a k by k square, so thinner strokes are gone. */
export function solid(ink, w, h, k) {
  // rows: where a run of k starts; columns: where k such rows stand under each other; then the same two steps back
  const N = w * h, wall = new Uint8Array(N), at = new Uint8Array(N), col = new Int32Array(w);
  if (k > w || k > h) return wall;
  for (let y = 0; y < h; y++) for (let x = w - 1, i = y * w + x, r = 0; x >= 0; x--, i--) { r = ink[i] ? r + 1 : 0; if (r >= k) at[i] = 1; }
  const top = new Uint8Array(N);
  for (let y = h - 1; y >= 0; y--) for (let x = 0, i = y * w; x < w; x++, i++) { col[x] = at[i] ? col[x] + 1 : 0; if (col[x] >= k) top[i] = 1; }
  col.fill(0); at.fill(0);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) { if (top[i]) col[x] = k; if (col[x] > 0) { at[i] = 1; col[x]--; } }
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w, r = 0; x < w; x++, i++) { if (at[i]) r = k; if (r > 0) { wall[i] = 1; r--; } }
  return wall;
}

/** The connected parts of a mask. */
export function parts(mask, w, h) {
  const N = w * h, seen = new Uint8Array(N), stack = new Int32Array(N), out = [];
  for (let i = 0; i < N; i++) {
    if (!mask[i] || seen[i]) continue;
    const part = []; let top = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[top++] = i; seen[i] = 1;
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0; part.push(p); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[top++] = p - 1; } if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[top++] = p + 1; }
      if (y && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[top++] = p - w; } if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[top++] = p + w; }
    }
    out.push({ box: [x0, y0, x1, y1], ink: part.length, part });
  }
  return out;
}

/** Covers a mask with rectangles, the largest one from each corner first. */
export function cover(wall, w, h) {
  // how far the wall goes on to the right and down from each pixel, so that a side is checked in one step
  const left = wall.slice(), rects = [], R = new Int32Array(w * h), D = new Int32Array(w * h);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1, i = y * w + x; x >= 0; x--, i--) if (wall[i]) { R[i] = (x + 1 < w ? R[i + 1] : 0) + 1; D[i] = (y + 1 < h ? D[i + w] : 0) + 1; }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!left[i]) continue;
    const across = R[i], down = D[i]; let tall = 1, broad = 1;
    while (y + tall < h && R[i + tall * w] >= across) tall++;
    while (x + broad < w && D[i + broad] >= down) broad++;
    const [a, b] = broad * down > across * tall ? [broad, down] : [across, tall];
    for (let q = 0; q < b; q++) left.fill(0, i + q * w, i + q * w + a);
    if (Math.min(a, b) >= 3) rects.push([x, y, x + a - 1, y + b - 1]);
  }
  return rects;
}

/** The walls of the flat in a picture, or null when no flat is found on it. */
export function readPlan(image, fine = false) {
  const read = straighten(plain(image)), { w, h, turn } = read, N = w * h;
  const { lum, ink, faint, cut } = inkOf(read);
  // the flat first: everything else on the sheet goes before the walls are measured
  const flat = flats(ink, faint, w, h, fine);
  if (!flat.frames.length) return null;
  const slimBar = thinBar(ink, faint, w, h, flat.frames);
  const sheetInk = fine && ink.slice();
  onlyFlats(flat, ink, lum, w);
  // a further group of walls with openings that stands apart from the flat is a second level
  const [[ax0, ay0, ax1, ay1], ...more] = flat.frames, levels = more.some(([x0, y0, x1, y1]) => x0 > ax1 || x1 < ax0 || y0 > ay1 || y1 < ay0);
  // The usual wall thickness: the width that most of the long strokes have. Inner walls can be much thinner than outer ones,
  // so the square follows the thinnest width with a real share.
  const widths = (ink) => {
    const runs = (n, m, at) => { const out = new Uint16Array(N); for (let a = 0; a < n; a++) for (let b = 0; b < m;) { if (!ink[at(a, b)]) { b++; continue; } let e = b; while (e < m && ink[at(a, e)]) e++; for (let k = b; k < e; k++) out[at(a, k)] = e - b; b = e; } return out; };
    const across = runs(h, w, (y, x) => y * w + x), down = runs(w, h, (x, y) => y * w + x), share = new Array(120).fill(0), long = Math.min(w, h) * 0.08;
    for (let i = 0; i < N; i++) if (ink[i]) { const a = Math.min(across[i], down[i]); if (a > 3 && a < 120 && Math.max(across[i], down[i]) > long) share[a]++; }
    const total = share.reduce((p, q) => p + q, 0), near = (t) => (share[t - 1] ?? 0) + share[t] + (share[t + 1] ?? 0), usual = share.indexOf(Math.max(...share));
    let thin = usual; for (let t = 5; t <= usual; t++) if (near(t) > total * 0.07) { thin = t; break; }
    return { usual, thin };
  };
  // Very thin walls can have too small a share of the flat alone and a real one of the sheet as it came: `fine` takes that.
  const alone = widths(ink), usual = alone.usual, thin = fine ? Math.min(alone.thin, widths(sheetInk).thin) : alone.thin;
  const k = Math.max(3, Math.round(thin * 0.45));
  const wall = solid(ink, w, h, k);
  // drop crumbs, such as the dashes of a balcony
  const pieces = parts(wall, w, h);
  for (const { part } of pieces) if (part.length < usual * usual * 1.7 && part.length < w * h * 0.0006) for (const p of part) wall[p] = 0;
  // The scale bar under a plan is as thick as a wall. It must not become one, and it gives the true size.
  const bar = scaleBar(pieces) ?? slimBar;
  const rects = cover(wall, w, h);
  if (bar) {
    const [x0, y0, x1, y1] = bar.box, within = (r) => r[0] >= x0 - 2 && r[1] >= y0 - 2 && r[2] <= x1 + 2 && r[3] <= y1 + 2;
    for (let i = rects.length - 1; i >= 0; i--) if (within(rects[i])) rects.splice(i, 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) wall[y * w + x] = 0;
  }
  return { levels, rects, wall, faint: lum.map((v) => (v < cut + (255 - cut) * 0.6 ? 1 : 0)), usual, k, cut, w, h, turn, bar: bar && { step: bar.step, steps: bar.steps } };
}

/** Black and white stretches of equal length on one line, touching nothing: a scale bar. `step` is one stretch in pixels. */
export function scaleBar(pieces) {
  for (const s of [0, 1]) { // lying, standing
    const m = 1 - s, long = (p) => p.box[s + 2] - p.box[s] + 1, thick = (p) => p.box[m + 2] - p.box[m] + 1, middle = (p) => (p.box[m] + p.box[m + 2]) / 2;
    const slim = pieces.filter((p) => long(p) > thick(p) * 2 && p.ink > long(p) * thick(p) * 0.75);
    for (const first of slim) {
      const line = slim.filter((p) => Math.abs(middle(p) - middle(first)) <= Math.max(2, thick(first) * 0.4) && Math.abs(thick(p) - thick(first)) <= Math.max(2, thick(first) * 0.4)).sort((p, q) => p.box[s] - q.box[s]);
      if (line.length < 2 || line[0] !== first) continue;
      const all = [...line.map(long), ...line.slice(1).map((p, i) => p.box[s] - line[i].box[s + 2] - 1)], step = (line.at(-1).box[s + 2] - first.box[s] + 1) / all.length;
      if (all.every((v) => Math.abs(v - step) <= Math.max(3, step * 0.1))) {
        const box = [0, 1].map((i) => Math.min(...line.map((p) => p.box[i]))).concat([2, 3].map((i) => Math.max(...line.map((p) => p.box[i]))));
        return { box, step, steps: all.length };
      }
    }
  }
  return null;
}

/**
 * A scale bar thinner than any wall, beside the flat: three black stretches or more, and the white ones between them framed.
 * Dashes of a line have bare paper between them, and the print of a table is far shorter than a metre.
 */
function thinBar(ink, faint, w, h, frames) {
  const beside = ({ box: b }) => frames.every((f) => b[2] < f[0] || b[0] > f[2] || b[3] < f[1] || b[1] > f[3]);
  const bar = scaleBar(parts(solid(ink, w, h, 3), w, h).filter((p) => beside(p) && Math.max(p.box[2] - p.box[0], p.box[3] - p.box[1]) >= Math.max(w, h) * 0.025));
  if (!bar || bar.steps < 5) return null;
  const [x0, y0, x1, y1] = bar.box;
  let drawn = 0;
  const axis = x1 - x0 > y1 - y0 ? 0 : 1, long = bar.box[axis + 2] - bar.box[axis] + 1;
  for (let p = bar.box[axis]; p <= bar.box[axis + 2]; p++) for (let m = axis ? x0 : y0; m <= (axis ? x1 : y1); m++) if (faint[axis ? p * w + m : m * w + p]) { drawn++; break; }
  return drawn >= long * 0.95 ? bar : null;
}

/**
 * Doors, windows and rooms. An opening is a gap between two wall ends that lie on one line.
 * From one wall end to a crossing wall a door has 1.2 m at most: a wider passage, as between kitchen and hallway, joins them.
 * An opening on the outside with thin lines across it is a window, every other opening is a door, so the front door too.
 */
export function openings({ rects, usual, wall, faint, w, h }, maxGap, doorMax = maxGap * 0.364) {
  const thick = usual * 2.4, out = [];
  // Thin lines all the way across make a window. A window beside a balcony door can be wider than any single opening, and only so it counts.
  const lined = (axis, r) => { const c = 1 - axis; let have = 0; for (let p = r[axis]; p <= r[axis + 2]; p++) for (let m = r[c]; m <= r[c + 2]; m++) if (faint[(axis ? p : m) * w + (axis ? m : p)]) { have++; break; } return have > (r[axis + 2] - r[axis]) * 0.8; };
  for (const axis of [0, 1]) {
    // a rectangle much wider across than it is long is a slice of a crossing wall, not the end of a wall
    const c = 1 - axis, ends = rects.filter((r) => r[c + 2] - r[c] + 1 <= thick && r[c + 2] - r[c] > 3 && r[c + 2] - r[c] <= 2 * (r[axis + 2] - r[axis]));
    for (const a of ends) {
      let next = null; for (const b of ends) { const gap = b[axis] - a[axis + 2]; if (a === b || gap < usual * 0.9 || gap > maxGap * (faint ? 1.5 : 1)) continue; if (Math.abs(a[c] + a[c + 2] - b[c] - b[c + 2]) / 2 > usual * 0.62) continue; if (!next || gap < next.gap) next = { b, gap }; }
      if (!next) continue;
      const lo = Math.min(a[c], next.b[c]), hi = Math.max(a[c + 2], next.b[c + 2]), r = []; r[axis] = a[axis + 2] + 1; r[axis + 2] = next.b[axis] - 1; r[c] = lo; r[c + 2] = hi;
      let ink = 0, n = 0; for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) { n++; ink += wall[y * w + x]; } if (ink > n * 0.25 || (next.gap > maxGap && !lined(axis, r))) continue;
      if (!out.some((o) => o.axis === axis && Math.min(o.r[axis + 2], r[axis + 2]) - Math.max(o.r[axis], r[axis]) > 4 && Math.abs(o.r[c] - r[c]) < thick)) out.push({ axis, r, lined: lined(axis, r) });
    }
  }
  // a door beside a crossing wall: from a wall end straight on until the next wall
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && wall[y * w + x];
  for (const axis of [0, 1]) for (const a of rects) {
    const c = 1 - axis, t = a[c + 2] - a[c] + 1, l = a[axis + 2] - a[axis] + 1; if (t > thick || t < 4 || l < t * 1.2) continue;
    for (const dir of [1, -1]) {
      const from = dir > 0 ? a[axis + 2] + 1 : a[axis] - 1, mid = [0.25, 0.5, 0.75].map((f) => Math.round(a[c] + (t - 1) * f)), hit = (p, m) => (axis ? at(m, p) : at(p, m));
      let d = 0; while (d < doorMax && !mid.some((m) => hit(from + dir * d, m))) d++;
      if (d > 0 && d < usual) { const r = []; r[axis] = dir > 0 ? from : from - d + 1; r[axis + 2] = dir > 0 ? from + d - 1 : from; r[c] = a[c]; r[c + 2] = a[c + 2]; out.push({ axis, r, seam: true }); continue; }
      if (d >= doorMax || d < doorMax * 0.42 || mid.filter((m) => hit(from + dir * (d + 2), m)).length < 2) continue;
      const r = []; r[axis] = dir > 0 ? from : from - d + 1; r[axis + 2] = dir > 0 ? from + d - 1 : from; r[c] = a[c]; r[c + 2] = a[c + 2];
      if (!out.some((o) => o.axis === axis && Math.min(o.r[axis + 2], r[axis + 2]) - Math.max(o.r[axis], r[axis]) > 4 && Math.min(o.r[c + 2], r[c + 2]) - Math.max(o.r[c], r[c]) > -4)) out.push({ axis, r, lined: lined(axis, r) });
    }
  }
  return out;
}
const flooded = new WeakMap();
/** The fields of free floor, worked out once for a wall mask and its openings. Nothing may change the mask after the first call. */
function flood(wall, w, h, open) {
  const key = JSON.stringify(open.map((o) => o.r)), had = flooded.get(wall); if (had && had.key === key) return had;
  const N = w * h, lab = new Int16Array(N); for (let i = 0; i < N; i++) lab[i] = wall[i] ? -1 : 0;
  for (const { r } of open) for (let y = Math.max(0, r[1]); y <= Math.min(h - 1, r[3]); y++) for (let x = Math.max(0, r[0]); x <= Math.min(w - 1, r[2]); x++) if (!lab[y * w + x]) lab[y * w + x] = -2;
  const st = new Int32Array(N), list = []; let id = 0;
  for (let i = 0; i < N; i++) {
    if (lab[i]) continue; id++; let top = 0, n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; st[top++] = i; lab[i] = id;
    while (top) { const p = st[--top], a = p % w, b = (p / w) | 0; n++; sx += a; sy += b; if (a < x0) x0 = a; if (b < y0) y0 = b; if (a > x1) x1 = a; if (b > y1) y1 = b;
      if (a && !lab[p - 1]) { lab[p - 1] = id; st[top++] = p - 1; } if (a < w - 1 && !lab[p + 1]) { lab[p + 1] = id; st[top++] = p + 1; }
      if (b && !lab[p - w]) { lab[p - w] = id; st[top++] = p - w; } if (b < h - 1 && !lab[p + w]) { lab[p + w] = id; st[top++] = p + w; } }
    list.push({ id, px: n, at: [sx / n, sy / n], box: [x0, y0, x1, y1], edge: !x0 || !y0 || x1 === w - 1 || y1 === h - 1 });
  }
  const got = { key, lab, list }; flooded.set(wall, got); return got;
}
export function rooms({ wall, w, h, usual }, open, ppm, least = 1.2) {
  const { lab, list: raw } = flood(wall, w, h, open), list = raw.map((r) => ({ id: r.id, px: r.px, m2: r.px / ppm / ppm, at: r.at, box: r.box, edge: r.edge }));
  const real = list.filter((r) => !r.edge && r.m2 >= least), outside = new Set(list.filter((r) => r.edge).map((r) => r.id));
  for (const o of open) { const c = 1 - o.axis, m = (o.r[o.axis] + o.r[o.axis + 2]) / 2 | 0; o.touch = [o.r[c] - 3, o.r[c + 2] + 3].map((v) => { const x = o.axis ? v : m, y = o.axis ? m : v; return x < 0 || y < 0 || x >= w || y >= h ? 0 : lab[y * w + x]; }); o.out = o.touch.some((t) => !t || outside.has(t)); }
  return { list: real, lab };
}
