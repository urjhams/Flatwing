import { readPlan, openings, rooms } from "./read_plan.js";
/** From a picture to a flat in metres. x runs right, y runs down, both from the middle of the drawing. */
export function toFlat(image, size, names = []) {
  const t0 = performance.now(), read = readPlan(image), { w, h } = read;
  const measure = (ppm) => { const open = openings(read, ppm * 3.3), found = rooms(read, open, ppm, 1.2); return { ppm, open, found, sum: found.list.reduce((a, r) => a + r.m2, 0) }; };
  // The listed size often counts part of a balcony, so a size alone draws every room a little too large. A bar made of one metre
  // stretches is exact. It is believed unless the rooms it gives are far away from the listed size: then it was no bar.
  let got = read.bar && measure(read.bar.step), scale = "bar";
  if (!got || got.sum < size * 0.45 || got.sum > size * 1.6) {
    scale = "size"; got = measure(Math.min(w, h) / 9);
    for (let i = 0; i < 4 && got.sum; i++) { const next = got.ppm * Math.sqrt(got.sum / size); if (Math.abs(next / got.ppm - 1) < 0.004) break; got = measure(next); }
    if (!got.sum) return null;
  }
  const { ppm, open, found } = got;
  const { list, lab } = found; let bx = [w, h, 0, 0]; for (const r of read.rects) bx = [Math.min(bx[0], r[0]), Math.min(bx[1], r[1]), Math.max(bx[2], r[2]), Math.max(bx[3], r[3])];
  const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2, M = (r) => [(r[0] - cx) / ppm, (r[1] - cy) / ppm, (r[2] + 1 - cx) / ppm, (r[3] + 1 - cy) / ppm].map((v) => +v.toFixed(3));
  const G = 4, gw = Math.ceil(w / G), gh = Math.ceil(h / G), ids = new Set(list.map((r) => r.id)), own = new Int16Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = lab[Math.min(h - 1, y * G + 2) * w + Math.min(w - 1, x * G + 2)]; if (ids.has(v)) own[y * gw + x] = v; }
  const grown = own.slice(); for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) if (!own[y * gw + x]) for (const d of [-1, 1, -gw, gw]) if (own[y * gw + x + d]) { grown[y * gw + x] = own[y * gw + x + d]; break; }
  const cover = (id) => { const left = grown.map((v) => (v === id ? 1 : 0)), out = []; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { if (!left[y * gw + x]) continue; let a = x; while (a + 1 < gw && left[y * gw + a + 1]) a++; let b = y; go: while (b + 1 < gh) { for (let k = x; k <= a; k++) if (!left[(b + 1) * gw + k]) break go; b++; } for (let j = y; j <= b; j++) for (let k = x; k <= a; k++) left[j * gw + k] = 0; out.push(M([x * G, y * G, (a + 1) * G - 1, (b + 1) * G - 1])); } return out; };
  const flat = {
    size, scale, w: +((bx[2] - bx[0] + 1) / ppm).toFixed(2), d: +((bx[3] - bx[1] + 1) / ppm).toFixed(2), ms: Math.round(performance.now() - t0), turn: read.turn, px: { ppm, cx, cy, w, h },
    walls: read.rects.map(M),
    rooms: list.map((r) => { const n = names.find(([, x, y]) => lab[Math.round(y * h) * w + Math.round(x * w)] === r.id); return { id: r.id, name: n?.[0] ?? null, m2: +r.m2.toFixed(1), at: [(r.at[0] - cx) / ppm, (r.at[1] - cy) / ppm].map((v) => +v.toFixed(2)), floor: cover(r.id), sides: [] }; }),
    open: open.filter((o) => !o.seam).map((o) => { const [p, q] = o.touch, inside = (v) => ids.has(v); let kind = "door", side = null; if (inside(p) !== inside(q) && o.out) { side = o.axis ? (inside(p) ? "right" : "left") : inside(p) ? "bottom" : "top"; const m = [(o.r[0] + o.r[2]) / 2, (o.r[1] + o.r[3]) / 2], gap = { left: m[0] - bx[0], right: bx[2] - m[0], top: m[1] - bx[1], bottom: bx[3] - m[1] }[side]; if (o.lined || gap < 0.16 * (side === "left" || side === "right" ? bx[2] - bx[0] : bx[3] - bx[1])) kind = "window"; else side = null; } return { r: M(o.r), axis: o.axis, kind, side, rooms: o.touch.filter(inside) }; }),
  };
  for (const o of flat.open) if (o.side) for (const id of o.rooms) { const r = flat.rooms.find((q) => q.id === id); if (r && !r.sides.includes(o.side)) r.sides.push(o.side); }
  return flat;
}
