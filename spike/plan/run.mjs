// Checkpoint 0, question 8. Throwaway. node run.mjs <size m²> <picture>...  Runs the prototype's plan reader in Node.
// ponytail: macOS sips turns any picture into an uncompressed BMP, so no image library is needed. Longest side 1100 px, as the prototype does.
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toFlat } from "../../prototype/to_flat.js";
const [size, ...files] = process.argv.slice(2);
if (!+size || !files.length) { console.log("usage: node run.mjs <size in m²> <picture>..."); process.exit(1); }
const tmp = mkdtempSync(join(tmpdir(), "plan-"));
const load = (path) => {
  const out = join(tmp, "p.bmp"); execFileSync("sips", ["-Z", "1100", "-s", "format", "bmp", path, "--out", out], { stdio: "ignore" });
  const b = readFileSync(out), off = b.readUInt32LE(10), w = b.readInt32LE(18), hh = b.readInt32LE(22), h = Math.abs(hh), bpp = b.readUInt16LE(28) / 8;
  if (bpp !== 3 && bpp !== 4) throw new Error("unexpected BMP depth " + bpp * 8);
  const row = Math.ceil((w * bpp) / 4) * 4, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = off + (hh > 0 ? h - 1 - y : y) * row + x * bpp, d = (y * w + x) * 4; data[d] = b[s + 2]; data[d + 1] = b[s + 1]; data[d + 2] = b[s]; data[d + 3] = 255; }
  return { data, width: w, height: h };
};
let ok = 0;
for (const f of files) {
  try {
    const flat = toFlat(load(f), +size);
    if (!flat || flat.rooms.length < 2 || flat.rooms.length > 40) { console.log(f, "NOT READ"); continue; }
    ok++; console.log(f, "rooms " + flat.rooms.length, JSON.stringify(flat.rooms.map((r) => [r.name ?? r.id ?? "?", r.m2 ?? r.area ?? "?"])), "keys", Object.keys(flat).join(","));
  } catch (e) { console.log(f, "ERROR", e.message); }
}
console.log(ok + " of " + files.length + " read. Rule for phone photos: 3 of 5, and a person must still check rooms and sides by eye.");
