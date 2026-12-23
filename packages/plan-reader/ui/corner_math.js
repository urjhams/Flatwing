// The arithmetic behind the four corners. No DOM, so it can be tested in Node.
import { toCorners } from "../flatten.js";
// Corners are always [x, y] pairs in picture pixels, in the order flatten() wants: top left, top right, bottom right, bottom left.

export const CORNERS = ["Top left corner", "Top right corner", "Bottom right corner", "Bottom left corner"];

/** How a picture of w by h lies in a box: scaled to fit, in the middle. Lengths are CSS pixels, `scale` is CSS pixels per picture pixel. */
export function fit(w, h, boxW, boxH) {
  const scale = Math.min(boxW / w, boxH / h);
  return { scale, x: (boxW - w * scale) / 2, y: (boxH - h * scale) / 2, w: w * scale, h: h * scale };
}

export const toScreen = (view, [x, y]) => [view.x + x * view.scale, view.y + y * view.scale];
export const toPicture = (view, [x, y]) => [(x - view.x) / view.scale, (y - view.y) / view.scale];

/** The size of a canvas in its own pixels, so that it is sharp on a screen with this device pixel ratio. */
export const backing = (cssW, cssH, dpr = 1) => [Math.max(1, Math.round(cssW * dpr)), Math.max(1, Math.round(cssH * dpr))];

/** The square of the picture that a magnifier of `size` CSS pixels shows at `zoom` times the size on the screen. */
export function lensSource(view, [x, y], size, zoom = 3) {
  const side = size / zoom / view.scale;
  return { x: x - side / 2, y: y - side / 2, side };
}

/** Keeps a corner on the picture. The last pixel is w - 1, as in flatten(). */
export const clamp = ([x, y], w, h) => [Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))];

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
const side = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The shortest side a sheet may have in a picture of w by h. Shorter, and two handles would lie on each other. */
export const leastSide = (w, h) => 0.15 * Math.min(w, h);

/** True for a sheet that can be computed flat: clockwise from the top left, no crossing, no dent, no corner that is almost flat, not tiny. */
export function isSheet(corners, w, h) {
  return corners.every((p, i) => {
    const q = corners[(i + 1) % 4], r = corners[(i + 2) % 4], a = side(p, q), b = side(q, r);
    return a >= leastSide(w, h) && b >= leastSide(w, h) && cross(p, q, r) > Math.sin(Math.PI / 12) * a * b;
  });
}

/** The corners with one of them moved and kept on the picture, and whether that is still a sheet. */
export function moveCorner(corners, i, to, w, h) {
  const next = corners.map((p, k) => (k === i ? clamp(to, w, h) : p));
  return { corners: next, ok: isSheet(next, w, h) };
}

/** One press of an arrow key: 1 picture pixel, 10 with Shift. Null for any other key. */
export function keyStep(key, shift = false) {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  return d ? d.map((v) => v * (shift ? 10 : 1)) : null;
}

/** Which corners still lie where they were put before anyone looked at the sheet. Such a photo is not read. */
export const unplaced = (corners, start) => corners.map((p, i) => p[0] === start[i][0] && p[1] === start[i][1]);

/**
 * The corners a little further in, along the sheet as it lies in the photo. A ring that is a pixel or two outside the
 * paper brings a strip of desk with it, and that strip reads as a wall. An outer wall is thicker than what this cuts off.
 */
export function pullIn(corners, share = 0.008) {
  const m = toCorners(1, 1, corners), a = share, b = 1 - share;
  return m && [[a, a], [b, a], [b, b], [a, b]].map(([x, y]) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; });
}

/**
 * The edge of the paper beside the line from p to q, looked for up to `reach` pixels to both sides, between the shares `from` and `to` of
 * its length. Paper is brighter than what lies outside it, and its colour counts too, because in shade the grey is almost the same.
 * Gives { share, line }: how much of the length has the edge on one straight line, and two points of that line.
 */
function paperEdge({ data, width: w, height: h }, p, q, reach, from, to, count = 36) {
  const long = side(p, q), dx = (q[0] - p[0]) / long, dy = (q[1] - p[1]) / long, WIDE = 5, LEAST = 18, points = [];
  /** The colour `out` pixels outside the line, over five pixels along it. Null outside the picture. */
  const colour = (t, out) => {
    let n = 0; const sum = [0, 0, 0];
    for (let a = -2; a <= 2; a++) {
      const x = Math.round(p[0] + dx * (t + a) + dy * out), y = Math.round(p[1] + dy * (t + a) - dx * out), o = (y * w + x) * 4;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      n++; for (let c = 0; c < 3; c++) sum[c] += data[o + c];
    }
    return n ? sum.map((v) => v / n) : null;
  };
  for (let i = 0; i < count; i++) {
    const t = (from + ((to - from) * (i + 0.5)) / count) * long, far = reach + WIDE, row = [];
    for (let out = -far; out <= far; out++) row.push(colour(t, out));
    let best = LEAST, at = null;
    for (let m = WIDE; m < row.length - WIDE; m++) {
      const step = [0, 0, 0];
      let whole = true;
      for (let k = 1; k <= WIDE && whole; k++) { const a = row[m - k], b = row[m + k]; if (!a || !b) whole = false; else for (let c = 0; c < 3; c++) step[c] += (a[c] - b[c]) / WIDE; }
      const size = Math.hypot(...step);
      if (whole && size > best && 0.3 * step[0] + 0.59 * step[1] + 0.11 * step[2] > 0) { best = size; at = m - far; }
    }
    if (at !== null) points.push([t, at]);
  }
  // the straight line that most of the points lie on
  let on = [];
  for (const a of points) for (const b of points) {
    const k = (b[1] - a[1]) / (b[0] - a[0]);
    if (b[0] - a[0] < 0.3 * (to - from) * long || Math.abs(k) > 0.12) continue;
    const near = points.filter((z) => Math.abs(z[1] - a[1] - k * (z[0] - a[0])) <= 1.6);
    if (near.length > on.length) on = near;
  }
  if (!on.length) return { share: 0 };
  const mean = (k) => on.reduce((s, z) => s + z[k], 0) / on.length, mt = mean(0), mo = mean(1);
  const k = on.reduce((s, z) => s + (z[0] - mt) * (z[1] - mo), 0) / on.reduce((s, z) => s + (z[0] - mt) ** 2, 0);
  const point = (t) => { const out = mo + k * (t - mt); return [p[0] + dx * t + dy * out, p[1] + dy * t - dx * out]; };
  return { share: on.length / count, line: [point(0), point(long)] };
}

/**
 * The corners on the paper itself. A finger is easily 6 pixels off on a phone, and then a strip of desk reads as a room. Each corner goes
 * to where the two edges of the paper beside it meet. It stays where the person put it when no edge is near, or when it would go far.
 */
export function snap(image, corners) {
  const { width: w, height: h } = image, reach = Math.round(0.03 * Math.max(w, h));
  if (!isSheet(corners, w, h)) return corners;
  const next = corners.map((p, i) => {
    // half of each side, so that a curled edge does not bend the line at its other end
    const a = paperEdge(image, corners[(i + 3) % 4], p, reach, 0.5, 0.98), b = paperEdge(image, p, corners[(i + 1) % 4], reach, 0.02, 0.5);
    if (Math.min(a.share, b.share) < 0.55) return p;
    const [a0, a1] = a.line, [b0, b1] = b.line, t = cross(b0, b1, a0) / (cross(b0, b1, a0) - cross(b0, b1, a1));
    const at = clamp([a0[0] + t * (a1[0] - a0[0]), a0[1] + t * (a1[1] - a0[1])], w, h);
    return side(at, p) <= 1.6 * reach ? at : p;
  });
  return isSheet(next, w, h) ? next : corners;
}

/** Where to start when nothing is known about the sheet. */
export function inset(w, h, share = 0.1) {
  const x = Math.round(w * share), y = Math.round(h * share);
  return [[x, y], [w - 1 - x, y], [w - 1 - x, h - 1 - y], [x, h - 1 - y]];
}

/**
 * The middle of the magnifier. It is above the finger. Near the top edge it goes below, and further away, because the hand is there.
 * Everything is measured in the window. `room` is the part of the window that is not cut off.
 */
export function lensPlace([x, y], size, room, above = 34, below = 74) {
  const half = size / 2, under = y - above - size < room.top;
  return { x: Math.min(room.right - half, Math.max(room.left + half, x)), y: under ? y + below + half : y - above - half, below: under };
}

/**
 * A cheap guess: the largest bright patch with something darker around it. Give it a small picture, 400 pixels are plenty.
 * Null when no sheet stands out, for a scan, or when the light is too uneven: every side must lie on an edge of paper, not of a shadow.
 */
export function findSheet(image) {
  const { data, width: w, height: h } = image;
  const n = w * h, grey = new Uint8Array(n), count = new Array(256).fill(0);
  for (let i = 0; i < n; i++) { const o = i * 4; grey[i] = 0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]; count[grey[i]]++; }
  // the grey that best splits paper from desk (Otsu)
  let sum = 0, sumB = 0, nB = 0, best = 0, cut = 255;
  count.forEach((c, v) => (sum += c * v));
  for (let v = 0; v < 256; v++) {
    nB += count[v]; sumB += v * count[v];
    if (!nB || nB === n) continue;
    const d = sumB / nB - (sum - sumB) / (n - nB), s = nB * (n - nB) * d * d;
    if (s > best) { best = s; cut = v; }
  }
  const seen = new Uint8Array(n), stack = [];
  let patch = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || grey[i] <= cut) continue;
    const part = [];
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % w;
      part.push(p);
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && !seen[q] && grey[q] > cut) { seen[q] = 1; stack.push(q); }
    }
    if (part.length > patch.length) patch = part;
  }
  if (!patch.length) return null;
  // its four outermost points along the diagonals
  const most = (f) => { let top = -Infinity, at; for (const p of patch) { const v = f(p % w, (p / w) | 0); if (v > top) { top = v; at = p; } } return [at % w, (at / w) | 0]; };
  const c = [most((x, y) => -x - y), most((x, y) => x - y), most((x, y) => x + y), most((x, y) => y - x)];
  if (!isSheet(c, w, h)) return null;
  // The patch must fill the four corners, and what lies around them must be desk.
  const inside = (x, y) => c.every((p, i) => { const q = c[(i + 1) % 4]; return cross(p, q, [x, y]) >= -1.5 * side(p, q); });
  let area = 0, paperIn = 0, paperOut = 0;
  for (let i = 0; i < n; i++) { const isIn = inside(i % w, (i / w) | 0), paper = grey[i] > cut; area += isIn; paperIn += isIn && paper; paperOut += !isIn && paper; }
  const desk = n - area;
  if (area <= 0.15 * n || desk <= 0.06 * n || paperIn <= 0.6 * area || paperOut >= 0.15 * desk) return null;
  // on the photos tried, right sides have 88 percent or more, and each wrong guess has a side below 40
  return c.every((p, i) => paperEdge(image, p, c[(i + 1) % 4], 4, 0.03, 0.97).share > 0.7) ? c : null;
}
