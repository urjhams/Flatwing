// A sheet as a photo of paper: it lies on a desk in perspective, in uneven light and with grain.
import { toCorners } from "../../flatten.js";

export function photograph({ image, words, truth }, [w, h], quad) {
  const [a, b, c, d, e, f, g, k] = toCorners(image.width, image.height, quad);
  const to = ([x, y]) => { const z = g * x + k * y + 1; return [(a * x + b * y + c) / z, (d * x + e * y + f) / z]; };
  const back = [e - f * k, c * k - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * k - e * g, b * g - a * k, a * e - b * d];
  const data = new Uint8ClampedArray(w * h * 4), from = image.data, row = image.width * 4;
  let seed = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    seed = (seed * 16807) % 2147483647;
    const z = back[6] * x + back[7] * y + back[8], u = (back[0] * x + back[1] * y + back[2]) / z, v = (back[3] * x + back[4] * y + back[5]) / z;
    const on = u >= 0 && v >= 0 && u < image.width - 1 && v < image.height - 1;
    const light = 0.78 + (0.22 * x) / w, grain = (seed / 2147483647 - 0.5) * 14, at = (y * w + x) * 4;
    const i = (v | 0) * row + (u | 0) * 4, p = u - (u | 0), q = v - (v | 0);
    for (let n = 0; n < 3; n++) {
      const paper = on ? (from[i + n] * (1 - p) + from[i + n + 4] * p) * (1 - q) + (from[i + row + n] * (1 - p) + from[i + row + n + 4] * p) * q : [126, 98, 74][n];
      data[at + n] = paper * light + grain;
    }
    data[at + 3] = 255;
  }
  const box = ([x0, y0, x1, y1]) => { const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(to), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  return {
    image: { data, width: w, height: h },
    words: words.map((word) => ({ ...word, box: box(word.box) })),
    truth: { ...truth, frames: Object.fromEntries(Object.entries(truth.frames).map(([key, v]) => [key, v && box(v)])), corners: quad },
  };
}
