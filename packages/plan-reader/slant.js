// Do walls that should be parallel still lean towards each other in a flattened picture? Then its areas would be wrong.
// This reads the straight edges of the walls, much as square.js does, but only measures: it moves no corner. No AI, no network.

/** Straight light to dark edges along one axis (0: from top to bottom, 1: from left to right): slope, place across and length. */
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
      for (const c of open) if (!c.used && c.sign === Math.sign(v) && Math.abs(c.last - x) < 1.6 && (!best || Math.abs(c.last - x) < Math.abs(best.last - x))) best = c;
      if (best) { best.used = true; best.last = x; best.points.push([l, x]); best.gap = 0; next.push(best); } else next.push({ sign: Math.sign(v), last: x, points: [[l, x]], used: true, gap: 0 });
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
    if (off < 1.1 && Math.abs(k) < 0.5) lines.push({ k, a: c + k * (p[0][0] + p[n - 1][0]) / 2, n });
  }
  return lines;
}

/**
 * How the walls of one direction lean: slope = s + t * across, as most of their edge length has it. Every pair of long edges is
 * tried and the best is refined, because one corner far off changes the slope a lot from one wall to the next. Gives the angle in
 * degrees between the outermost walls that follow this, and the share of all edge length that they are.
 */
function lean(lines, tol = 0.006) {
  const weight = (e, s, t) => e.n * Math.max(0, 1 - ((e.k - s - t * e.a) / tol) ** 2);
  const long = [...lines].sort((p, q) => q.n - p.n).slice(0, 60);
  let best = 0, s = 0, t = 0;
  for (const p of long) for (const q of long) {
    if (p.a - q.a < 40) continue; // two edges of one wall say little about the next wall
    const slope = (p.k - q.k) / (p.a - q.a), at0 = p.k - slope * p.a, v = lines.reduce((sum, e) => sum + weight(e, at0, slope), 0);
    if (v > best) { best = v; s = at0; t = slope; }
  }
  if (!best) return { degrees: 0, share: 0 };
  for (let round = 0; round < 8; round++) {
    let W = 0, A = 0, K = 0, AA = 0, AK = 0;
    for (const e of lines) { const w = weight(e, s, t); W += w; A += w * e.a; K += w * e.k; AA += w * e.a * e.a; AK += w * e.a * e.k; }
    const d = W * AA - A * A; if (!(d > 1e-6)) break;
    t = (W * AK - A * K) / d; s = (K - t * A) / W;
  }
  const good = lines.filter((e) => weight(e, s, t) > 0), total = (list) => list.reduce((sum, e) => sum + e.n, 0);
  const angle = (a) => (Math.atan(s + t * a) * 180) / Math.PI;
  return { degrees: Math.abs(angle(Math.max(...good.map((e) => e.a))) - angle(Math.min(...good.map((e) => e.a)))), share: total(good) / total(lines) };
}

/**
 * True when the walls from top to bottom, or those from left to right, lean towards each other by more than 1 degree. It counts
 * only when most of the edge length leans in that one way: on curled paper each wall bends its own way, and no corner would help.
 */
export function isSlanted({ data, width: w, height: h }) {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  return [0, 1].some((axis) => { const { degrees, share } = lean(edges(lum, w, h, axis)); return share >= 0.6 && degrees > 1; });
}
