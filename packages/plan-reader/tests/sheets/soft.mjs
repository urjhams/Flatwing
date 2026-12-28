// Soft copies of the drawn sheets: what a real picture looks like (scaled by a browser, saved as JPEG, scanned, grainy).
// Fixed and repeatable: the same sheet gives the same pixels on every run.
import jpeg from "jpeg-js";

/** Bilinear, as a browser scales a picture. */
export function resize({ data, width, height }, f) {
  const W = Math.round(width * f), H = Math.round(height * f), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.min(width - 1.001, x / f), v = Math.min(height - 1.001, y / f), i = u | 0, j = v | 0, p = u - i, q = v - j, a = (j * width + i) * 4, b = a + width * 4;
    for (let k = 0; k < 4; k++) out[(y * W + x) * 4 + k] = (data[a + k] * (1 - p) + data[a + 4 + k] * p) * (1 - q) + (data[b + k] * (1 - p) + data[b + 4 + k] * p) * q;
  }
  return { data: out, width: W, height: H };
}

/** A blur of these weights, across and then down. */
function blur({ data, width: w, height: h }, weights) {
  const r = weights.length >> 1, sum = weights.reduce((a, b) => a + b, 0);
  const pass = (from, dx, dy) => {
    const to = new Uint8ClampedArray(from.length).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let v = 0;
      for (let n = -r; n <= r; n++) v += weights[n + r] * from[(Math.max(0, Math.min(h - 1, y + n * dy)) * w + Math.max(0, Math.min(w - 1, x + n * dx))) * 4 + c];
      to[(y * w + x) * 4 + c] = v / sum;
    }
    return to;
  };
  return { data: pass(pass(data, 1, 0), 0, 1), width: w, height: h };
}
export const gauss = (sigma) => (image) => blur(image, Array.from({ length: 2 * Math.ceil(2.5 * sigma) + 1 }, (_, i) => Math.exp(-((i - Math.ceil(2.5 * sigma)) ** 2) / (2 * sigma * sigma))));
const box3 = (image) => blur(image, [1, 1, 1]);
export const jpg = (quality) => (image) => ({ ...image, data: new Uint8ClampedArray(jpeg.decode(jpeg.encode(image, quality).data, { useTArray: true }).data) });

/** Grain: each pixel lighter or darker by up to `most` greys, from a fixed series. */
export const noise = (most) => (image) => {
  let seed = 12345;
  const data = new Uint8ClampedArray(image.data);
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const d = Math.floor((seed / 2 ** 32) * (2 * most + 1)) - most;
    for (let c = 0; c < 3; c++) data[i + c] += d;
  }
  return { ...image, data };
};

/** [name, scale, ...steps] */
const COPIES = [
  ["blur 0.6", 1, gauss(0.6)], ["blur 1.0", 1, gauss(1)], ["blur 1.5", 1, gauss(1.5)],
  ["JPEG 60", 1, jpg(60)], ["JPEG 85", 1, jpg(85)],
  ["scale 0.5", 0.5], ["scale 0.7", 0.7], ["scale 1.5", 1.5],
  ["scale 0.55, box blur", 0.55, box3], ["scale 0.6, box blur", 0.6, box3], ["scale 0.7, box blur", 0.7, box3],
  ["scale 0.6, box blur, noise 6", 0.6, box3, noise(6)], ["scale 0.6, box blur, JPEG 80", 0.6, box3, jpg(80)], ["scale 0.7, box blur, JPEG 80", 0.7, box3, jpg(80)],
  ["noise 14", 1, noise(14)], ["noise 15", 1, noise(15)], ["noise 16", 1, noise(16)], ["noise 20", 1, noise(20)],
];

/** The names of the copies, and `softCopy(image, name)`, which gives { image, f } with f the scale against the sharp sheet. */
export const SOFT = COPIES.map(([name]) => name);
export function softCopy(image, name) {
  const [, f, ...steps] = COPIES.find(([n]) => n === name);
  return { image: steps.reduce((i, step) => step(i), f === 1 ? image : resize(image, f)), f };
}
