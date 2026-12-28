// Reads the two marks of a sheet outside the flat: the small map of the house and the compass. A mark that is not clearly
// one is not read, which is better than a wrong one.
import { parts, solid } from "../read_plan.js";

// pixels: a shape thicker than this is filled (the mark on a map); ink deeper than this inside a house is not its outline
const THICK = 9, EDGE = 6;
// a channel under this is no paper: a highlighter in any colour, a light grey
const PAPER = 232;

const size = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);
const apart = (a, b) => a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3];
const around = ([x0, y0, x1, y1], [a, b, c, d]) => x0 <= a && y0 <= b && x1 >= c && y1 >= d;
const bearing = (dx, dy) => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** What a drawn line goes round, itself included: a mask over its box with one pixel to spare. */
function fill({ box: [x0, y0, x1, y1], part }, w) {
  const W = x1 - x0 + 3, H = y1 - y0 + 3, at = new Uint8Array(W * H).fill(1), stack = [0];
  const line = new Uint8Array(W * H);
  for (const p of part) line[(((p / w) | 0) - y0 + 1) * W + (p % w) - x0 + 1] = 1;
  at[0] = 0;
  while (stack.length) {
    const p = stack.pop();
    for (const q of [p % W ? p - 1 : -1, p % W < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && at[q] && !line[q]) { at[q] = 0; stack.push(q); }
  }
  const has = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && at[(y - y0 + 1) * W + x - x0 + 1] === 1;
  return { has, area: at.reduce((a, b) => a + b, 0) };
}

/** { along, side, houseAxis } of a mark in a house, as sheet/shapes.js says, or null where the drawing does not tell. */
function place(house, mark, w) {
  // the smallest box around the house: at a degrees u runs along it and v to the left of u
  const project = (p, a) => { const r = (a * Math.PI) / 180, x = p % w, y = (p / w) | 0; return [x * Math.sin(r) - y * Math.cos(r), -x * Math.cos(r) - y * Math.sin(r)]; };
  const span = (points, a) => {
    const out = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of points) {
      const [u, v] = project(p, a);
      out[0] = Math.min(out[0], u); out[1] = Math.max(out[1], u); out[2] = Math.min(out[2], v); out[3] = Math.max(out[3], v);
    }
    return out;
  };
  let best = null;
  for (let a = 0; a < 180; a++) {
    const [u0, u1, v0, v1] = span(house, a), area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { a, area };
  }
  let axis = [0, 90, 180].find((a) => Math.abs(best.a - a) <= 2) ?? best.a;
  let [u0, u1, v0, v1] = span(house, axis);
  if (v1 - v0 > u1 - u0) { axis = (axis + 90) % 180; [u0, u1, v0, v1] = span(house, axis); }
  axis %= 180;
  [u0, u1, v0, v1] = span(house, axis);
  // a house about as deep as it is long has no long side
  if (u1 - u0 < (v1 - v0) * 1.1) return null;
  const [a, b, c, d] = span(mark, axis);
  // the mark fills its own box, turned as the house is: a wall or a triangle does not
  if (mark.length < (b - a + 1) * (d - c + 1) * 0.8) return null;
  const lo = (c - v0) / (v1 - v0), hi = (d - v0) / (v1 - v0), across = (lo + hi) / 2;
  const side = lo < 0.2 && hi > 0.8 ? "both" : across > 0.6 ? "left" : across < 0.4 ? "right" : null;
  return side && { along: ((a + b) / 2 - u0) / (u1 - u0), side, houseAxis: axis };
}

/** The one outline with nothing in it but one filled part. tint is all that is not paper, ink or a light colour. */
function smallMap(ink, tint, w, h, drawn, outside) {
  const patches = solid(tint, w, h, THICK), near = new Uint8Array(w * h);
  const filled = parts(solid(ink, w, h, THICK), w, h).filter((m) => outside(m.box));
  const outlines = drawn.filter((d) => outside(d.box) && Math.min(d.box[2] - d.box[0], d.box[3] - d.box[1]) >= 30)
    .map((d) => ({ ...d, ...fill(d, w) })).filter((d) => d.area >= size(d.box) * 0.4);
  // the mark is no house round itself
  const holds = (o, m) => around(o.box, m.box) && o.area > m.part.length * 1.2 && o.has(m.part[m.part.length >> 1] % w, (m.part[m.part.length >> 1] / w) | 0);
  const found = new Map();
  for (const m of filled) {
    const house = outlines.filter((o) => holds(o, m)).sort((a, b) => a.area - b.area)[0];
    if (house) found.set(house, [...(found.get(house) ?? []), m]);
  }
  const maps = [];
  for (const [house, [mark, ...more]] of found) {
    const n = mark.part.length;
    // two filled parts: which is the flat is not known
    if (more.length || n < house.area * 0.02 || n > house.area * 0.7) continue;
    for (const p of mark.part) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) near[p + y * w + x] = 1;
    // rooms, words or a second outline inside: a level, a table or a frame, no small map. A second patch in any
    // colour: the dark one may be a stair and the light one the flat
    let other = 0;
    for (let y = house.box[1]; y <= house.box[3]; y++) for (let x = house.box[0]; x <= house.box[2]; x++) {
      if ((!ink[y * w + x] && !patches[y * w + x]) || near[y * w + x]) continue;
      // deep: inside on all eight sides. The diagonals keep the inner corner of an L-shaped house out of it.
      if ([-EDGE, 0, EDGE].every((a) => [-EDGE, 0, EDGE].every((b) => house.has(x + a, y + b)))) other++;
    }
    if (other > 10) continue;
    const map = place(house.part, mark.part, w);
    if (map) maps.push({ map, house: house.box });
  }
  if (maps.length !== 1) return null;
  // the thin frame that some sheets draw round the map belongs to it
  const [{ map, house }] = maps, framed = outlines.filter((o) => around(o.box, house)).sort((a, b) => b.area - a.area)[0];
  return { map, box: framed?.box ?? house };
}

/**
 * Whether the pixels of a shape, turned back by deg, are the strokes of an N: two stems and the stroke from the top of the
 * left one to the foot of the right one.
 */
function isN(part, w, deg) {
  const r = (deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const turned = part.map((p) => { const x = p % w, y = (p / w) | 0; return [x * cos + y * sin, y * cos - x * sin]; });
  // a loop: a part can be the whole picture, too many pixels to spread into Math.min
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of turned) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const wide = x1 - x0, high = y1 - y0;
  if (wide < high * 0.55 || wide > high * 1.2 || high < 8) return false;
  const has = (x, y) => turned.some(([a, b]) => Math.hypot((a - x0) / wide - x, (b - y0) / high - y) < 0.08);
  return [0.1, 0.5, 0.9].every((y) => has(0.08, y) && has(0.92, y))
    && has(0.35, 0.3) && has(0.5, 0.5) && has(0.65, 0.7) && !has(0.66, 0.14) && !has(0.34, 0.86);
}

/** A ring with a needle in it and an N outside: north is from its middle to the N, where the needle points too. */
function compass(ink, w, h, drawn, outside, words) {
  const found = [];
  for (const { box, part } of drawn) {
    const [x0, y0, x1, y1] = box, wide = x1 - x0 + 1, high = y1 - y0 + 1, R = (wide + high) / 4;
    if (!outside(box) || R < 12 || Math.abs(wide - high) > R * 0.2) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, round = new Set();
    for (const p of part) {
      const dx = (p % w) - cx, dy = ((p / w) | 0) - cy;
      if (Math.abs(Math.hypot(dx, dy) - R) <= Math.max(2, R * 0.08)) round.add((bearing(dx, dy) / 5) | 0);
    }
    if (round.size < 66) continue;
    let sx = 0, sy = 0, n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ink[y * w + x] && Math.hypot(x - cx, y - cy) < R * 0.88) { sx += x - cx; sy += y - cy; n++; }
    // a needle that leans to neither end points nowhere
    if (!n || Math.hypot(sx, sy) / n < R * 0.08) continue;
    const tip = bearing(sx, sy);
    const at = ([a, b, c, d]) => {
      const dx = (a + c) / 2 - cx, dy = (b + d) / 2 - cy, far = Math.hypot(dx, dy), deg = bearing(dx, dy);
      return far < R || far > R * 2 || turn(deg, tip) > 15 ? null : { deg, r: far + Math.max(c - a, d - b) / 2 };
    };
    // The OCR rarely gives a lone slanted N, so its strokes are matched too: upright on the page, turned by quarters
    // with the sheet, or turned with the needle.
    const letter = words.filter((o) => /^(N|Nord|North)$/.test(o.text)).map((o) => at(o.box)).find(Boolean)
      ?? drawn.filter((d) => size(d.box) <= R * R && at(d.box) && [tip, 0, 90, 180, 270].some((a) => isN(d.part, w, a))).map((d) => at(d.box))[0];
    if (letter) found.push({ north: { deg: letter.deg, sure: false }, box: [cx - letter.r, cy - letter.r, cx + letter.r, cy + letter.r].map(Math.round) });
  }
  return found.length === 1 ? found[0] : null;
}

/**
 * { map, north, frames: { map, north } } of a picture, each as in sheet/shapes.js or null. flat is the frame that findFlat()
 * gives, without it nothing is outside the flat and nothing is read. words are those of the OCR, [] without it: the N is
 * matched by its strokes alone.
 */
export function readMarks({ data, width: w, height: h }, { flat, words = [] }) {
  const ink = new Uint8Array(w * h), tint = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    ink[i] = 0.3 * r + 0.59 * g + 0.11 * b < 170 ? 1 : 0;
    tint[i] = Math.min(r, g, b) < PAPER ? 1 : 0;
  }
  const drawn = flat ? parts(ink, w, h) : [];
  // a mark is far smaller than the flat: what is near its size may be a second level
  const outside = (box) => apart(box, flat) && size(box) < size(flat) * 0.35;
  const m = flat && smallMap(ink, tint, w, h, drawn, outside), n = flat && compass(ink, w, h, drawn, outside, words);
  return { map: m?.map ?? null, north: n?.north ?? null, frames: { map: m?.box ?? null, north: n?.box ?? null } };
}
