// Makes a photo of a plan flat again. The visitor puts four corners on the sheet (or on the outline of the drawing), and the
// slant is computed away. No AI, no network.
const solve = (A, b) => { // Gauss with pivot, small systems only
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
};
/** The map that takes the square 0..W, 0..H to four points: top left, top right, bottom right, bottom left. */
export function toCorners(W, H, c) {
  const from = [[0, 0], [W, 0], [W, H], [0, H]], A = [], b = [];
  from.forEach(([x, y], i) => { const [u, v] = c[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(u, v); });
  return solve(A, b);
}
/** Width divided by height of the real sheet, from how its corners look to a camera whose centre is the middle of the picture. */
export function sheetRatio(c, w, h) {
  const p = c.map(([x, y]) => [x - w / 2, y - h / 2, 1]), [m1, m2, m4, m3] = p; // m3 bottom left, m4 bottom right
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3), k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
  const side = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), plain = (side(c[0], c[1]) + side(c[3], c[2])) / (side(c[0], c[3]) + side(c[1], c[2]));
  const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  // Seen almost straight from above the camera's angle cannot be read, and is not needed.
  if (Math.abs(n2[2]) < 0.02 || Math.abs(n3[2]) < 0.02 || !(f2 > (0.4 * w) ** 2 && f2 < (6 * w) ** 2)) {
    const f = 1.2 * Math.max(w, h) * 0.75, g = f * f, r = Math.sqrt(((n2[0] ** 2 + n2[1] ** 2) / g + n2[2] ** 2) / ((n3[0] ** 2 + n3[1] ** 2) / g + n3[2] ** 2));
    return Number.isFinite(r) ? r : plain;
  }
  return Math.sqrt(((n2[0] ** 2 + n2[1] ** 2) / f2 + n2[2] ** 2) / ((n3[0] ** 2 + n3[1] ** 2) / f2 + n3[2] ** 2));
}
/** A flat picture of what lies between the four corners. `most` is its longer side in pixels. Returns null if the corners cross. */
export function flatten({ data, width: w, height: h }, corners, most = 1100, ratio = sheetRatio(corners, w, h)) {
  const turn = corners.map((p, i) => { const q = corners[(i + 1) % 4], r = corners[(i + 2) % 4]; return Math.sign((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])); });
  if (new Set(turn).size > 1 || !turn[0]) return null;
  const W = Math.round(ratio >= 1 ? most : most * ratio), H = Math.round(ratio >= 1 ? most / ratio : most), m = toCorners(W, H, corners);
  if (!m) return null;
  const out = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = m[6] * x + m[7] * y + 1, u = (m[0] * x + m[1] * y + m[2]) / d, v = (m[3] * x + m[4] * y + m[5]) / d, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue;
    const p = u - i, q = v - j, o = (y * W + x) * 4, a = (j * w + i) * 4, b = a + w * 4;
    for (let k = 0; k < 3; k++) out[o + k] = (data[a + k] * (1 - p) + data[a + 4 + k] * p) * (1 - q) + (data[b + k] * (1 - p) + data[b + 4 + k] * p) * q;
  }
  return { data: out, width: W, height: H };
}
