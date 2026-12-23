// Reads an 8 bit PNG without a package, so the tests run with plain Node.
import { inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
export function readPng(file) {
  const b = readFileSync(file); let at = 8, w = 0, h = 0, type = 0, table = null; const parts = [];
  while (at < b.length) {
    const size = b.readUInt32BE(at), name = b.toString("latin1", at + 4, at + 8), body = b.subarray(at + 8, at + 8 + size); at += size + 12;
    if (name === "IHDR") { w = body.readUInt32BE(0); h = body.readUInt32BE(4); type = body[9]; if (body[8] !== 8 || body[12]) throw new Error("only plain 8 bit PNG"); }
    if (name === "PLTE") table = body;
    if (name === "IDAT") parts.push(body);
  }
  const n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = inflateSync(Buffer.concat(parts)), row = w * n, px = new Uint8Array(row * h), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) {
    const v = raw[y * (row + 1) + 1 + x], a = x >= n ? px[y * row + x - n] : 0, u = y ? px[(y - 1) * row + x] : 0, c = x >= n && y ? px[(y - 1) * row + x - n] : 0, p = a + u - c, pa = Math.abs(p - a), pu = Math.abs(p - u), pc = Math.abs(p - c);
    px[y * row + x] = v + [0, a, u, (a + u) >> 1, pa <= pu && pa <= pc ? a : pu <= pc ? u : c][f];
  } }
  for (let i = 0; i < w * h; i++) { const s = i * n, g = n < 3; for (let k = 0; k < 3; k++) data[i * 4 + k] = table ? table[px[s] * 3 + k] : px[g ? s : s + k]; data[i * 4 + 3] = 255; }
  return { data, width: w, height: h };
}
