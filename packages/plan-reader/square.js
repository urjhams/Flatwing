// Nobody puts four corners exactly. The walls of a plan are straight, parallel and at right angles, so they show how far off
// the corners are. This finds the walls' edges in the roughly flattened picture and returns better corners. No AI, no network.
import { flatten, toCorners } from "./flatten.js";

/** Straight light to dark edges that run along one axis (0: from top to bottom, 1: from left to right), as [along0, across0, along1, across1]. */
function edges(lum, w, h, axis) {
  const L = axis ? w : h, A = axis ? h : w, at = axis ? (l, a) => a * w + l : (l, a) => l * w + a, done = [];
  let open = [];
  for (let l = 1; l < L - 1; l++) {
    const next = [];
    for (let a = 2; a < A - 2; a++) {
      const g = (k) => lum[at(l, k + 1)] - lum[at(l, k - 1)], v = g(a), m = Math.abs(v);
      if (m < 55 || m < Math.abs(g(a - 1)) || m <= Math.abs(g(a + 1))) continue;
      if (Math.abs(lum[at(l + 1, a)] - lum[at(l - 1, a)]) > m * 0.5) continue;
      const p = Math.abs(g(a - 1)), q = Math.abs(g(a + 1)), x = a + (p - q) / (2 * (p - 2 * m + q) || 1);
      let best = null;
      for (const c of open) if (c.sign === Math.sign(v) && Math.abs(c.last - x) < 1.6 && (!best || Math.abs(c.last - x) < Math.abs(best.last - x))) best = c;
      if (best && !best.used) { best.used = true; best.last = x; best.points.push([l, x]); best.gap = 0; next.push(best); } else next.push({ sign: Math.sign(v), last: x, points: [[l, x]], used: true, gap: 0 });
    }
    for (const c of open) if (!c.used) { if (++c.gap <= 2) next.push(c); else done.push(c); }
    for (const c of next) c.used = false;
    open = next;
  }
  const lines = [];
  for (const { points: p } of done.concat(open)) {
    const n = p.length; if (n < L * 0.035) continue;
    let sl = 0, sx = 0, sll = 0, slx = 0; for (const [l, x] of p) { sl += l; sx += x; sll += l * l; slx += l * x; }
    const k = (n * slx - sl * sx) / (n * sll - sl * sl), c = (sx - k * sl) / n, off = Math.sqrt(p.reduce((s, [l, x]) => s + (x - k * l - c) ** 2, 0) / n);
    if (off < 1.1 && Math.abs(k) < 0.3) lines.push([p[0][0], c + k * p[0][0], p[n - 1][0], c + k * p[n - 1][0]]);
  }
  return lines;
}

/** Fits across = c + along * (s + t * c'): how the direction of the edges changes over the picture. Outliers lose their weight. */
function lean(lines) {
  // For an edge at middle (l, a) the slope is s + t * a + u * l * slope, and u is small, so s and t are enough close to the answer.
  const m = lines.map(([l0, a0, l1, a1]) => ({ k: (a1 - a0) / (l1 - l0), a: (a0 + a1) / 2, n: l1 - l0 }));
  let s = 0, t = 0;
  for (let round = 0; round < 25; round++) {
    let W = 0, A = 0, K = 0, AA = 0, AK = 0;
    for (const e of m) { const r = e.k - s - t * e.a, w = round ? e.n / (1 + (r / 0.006) ** 2) : e.n; W += w; A += w * e.a; K += w * e.k; AA += w * e.a * e.a; AK += w * e.a * e.k; }
    const d = W * AA - A * A; if (!(d > 1e-6)) return null;
    const t1 = (W * AK - A * K) / d, s1 = (K - t1 * A) / W, still = Math.abs(t1 - t) < 1e-9 && Math.abs(s1 - s) < 1e-7; t = t1; s = s1; if (still) break;
  }
  const good = m.filter((e) => Math.abs(e.k - s - t * e.a) < 0.012), spread = good.length ? Math.max(...good.map((e) => e.a)) - Math.min(...good.map((e) => e.a)) : 0;
  return { s, t, length: good.reduce((q, e) => q + e.n, 0), all: m.reduce((q, e) => q + e.n, 0), spread };
}

/**
 * Better corners for a photo of a plan. Gives back the visitor's own corners when the walls do not say enough, or when they ask
 * for a change so large that something else is wrong. `moved` is the largest step of a corner, as a share of the longer side.
 */
export function squareCorners(photo, corners, rounds = 3) {
  let now = corners, moved = 0;
  for (let round = 0; round < rounds; round++) {
    const flat = flatten(photo, now, 900); if (!flat) return { corners, moved: 0 };
    const { data, width: w, height: h } = flat, lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) lum[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
    const down = lean(edges(lum, w, h, 0)), over = lean(edges(lum, w, h, 1));
    if (!down || !over || down.length < h * 0.8 || over.length < w * 0.8 || down.length < down.all * 0.4 || over.length < over.all * 0.4 || down.spread < w * 0.25 || over.spread < h * 0.25) break;
    // The four sides follow the walls: through the middle of each side of the picture, in the direction the walls have there.
    const side = (d, a) => d.s + d.t * a, L = [0, side(down, 0)], R = [w, side(down, w)], T = [0, side(over, 0)], B = [h, side(over, h)];
    const cross = ([x, k], [y, g]) => { const Y = (y + g * (x - (k * h) / 2 - w / 2)) / (1 - g * k); return [x + k * (Y - h / 2), Y]; };
    const m = toCorners(w, h, now), out = ([x, y]) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
    const inner = [cross(L, T), cross(R, T), cross(R, B), cross(L, B)], step = Math.max(...inner.map(([x, y], i) => Math.hypot(x - [0, w, w, 0][i], y - [0, 0, h, h][i]))) / Math.max(w, h);
    if (step > 0.16) return { corners, moved: 0 };
    now = inner.map(out); moved = Math.max(moved, step); if (step < 0.002) break;
  }
  return { corners: now, moved };
}

/**
 * Corners set a little outside the sheet let a strip of the desk or the dark frame of a screen into the picture, and it would be
 * read as walls. This paints such strips in the colour of the paper, in place. What reaches far into the picture is a wall of the drawing and stays.
 */
export function clearEdge(flat, depth = 0.09) {
  const { data, width: w, height: h } = flat, n = w * h, lum = (i) => data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  const some = []; for (let i = 0; i < n; i += 97) some.push(lum(i)); some.sort((a, b) => a - b);
  const paper = some[Math.floor(some.length * 0.6)], dark = paper * 0.5, seen = new Uint8Array(n), far = depth * Math.min(w, h);
  for (let s = 0; s < n; s++) {
    const sx = s % w, sy = (s - sx) / w; if (seen[s] || (sx > 1 && sy > 1 && sx < w - 2 && sy < h - 2) || lum(s) >= dark) continue;
    const part = [s]; seen[s] = 1; let deep = 0;
    for (let k = 0; k < part.length; k++) { const i = part[k], x = i % w, y = (i - x) / w; deep = Math.max(deep, Math.min(x, y, w - 1 - x, h - 1 - y));
      for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]]) if (ok && !seen[j] && lum(j) < dark) { seen[j] = 1; part.push(j); } }
    if (deep > far) continue;
    for (const i of part) { const x = i % w, y = (i - x) / w; for (let b = Math.max(0, y - 3); b <= Math.min(h - 1, y + 3); b++) for (let a = Math.max(0, x - 3); a <= Math.min(w - 1, x + 3); a++) { const o = (b * w + a) * 4; data[o] = data[o + 1] = data[o + 2] = paper; } }
  }
  return flat;
}
