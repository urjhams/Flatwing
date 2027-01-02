// One picture of a sheet in, the flat, its rooms, the printed facts and the marks out (the contract is in shapes.js). On
// the device, no AI model. Only this file marks anything sure, and only where two witnesses agree (the lead's ruling):
// the printed size with the rooms measured by the bar or the printed dimensions, the printed count with the rooms named.
// A sure room says that this one room is right; the list of rooms is never said to be complete (roomsComplete).
// The floor, the address, the map and north have their second witness outside the sheet (the house, the city's address
// lookup, the city outline), so here they are only read.
import { findFlat, resized } from "./find_flat.js";
import { toFlat } from "../to_flat.js";
import { isPlan, isShaded, readPicture, total, twoLevels } from "../ui/plan_math.js";
import { checkRooms, checkSize, isOutdoor, scaleOf } from "./checks.js";
import { readFacts } from "./facts.js";
import { toLines } from "./lines.js";
import { readMarks } from "./marks.js";
import { MISREAD_UNIT, placed, readTable } from "./table.js";
import { thinWalls } from "./thin_walls.js";

// How far a room may lie under (STAMP) or over (MERGED) its own printed area to be sure. One-sided, because a room that
// took in a lost closet is always larger than its print.
// ponytail: a closet under about MERGED of its neighbour merges unseen.
const STAMP = 0.05, MERGED = 0.015;
const WITNESS = 0.3; // m², how far a room may lie from its own row in a table that adds up
const SMALL = 1000, LARGER = 3; // px: the print of a picture under this is read at so many times its size
const LABEL = /^(lage|etage|floor|zimmer|rooms|adresse|wohnfläche|fläche):?$/i;
const AREA = /^(\d{1,3}(?:[.,]\d{1,2})?) ?(?:m²|m2|m\?|qm)$/i;
const number = (s) => Number(s.replace(",", "."));

/**
 * What the OCR does to a table and to a heading: "L age" for "Lage", "2.0G" for "2. OG", and a "-" or "+" where "·" stands
 * between floor, size and rooms. Only after a floor or a unit, so "1. - 4. OG" stays a range. And "52,62 m*" is "52,62 m²".
 */
function mended(words) {
  const out = [];
  // by place, not by the OCR's order: a word read a second time comes back out of turn
  for (let { text, ...w } of [...words].sort((p, q) => p.box[0] - q.box[0])) {
    // the neighbour's height, as a dash has hardly any of its own
    const left = out.findLast((o) => {
      const high = o.box[3] - o.box[1], y = (w.box[1] + w.box[3]) / 2;
      return y > o.box[1] && y < o.box[3] && w.box[0] - o.box[2] < 2 * high;
    });
    text = text.replace(/^(\d{1,2})\.0G$/, "$1. OG").replace(/^0G$/, "OG");
    if (left && /^\d{1,3}[.,]\d\d$/.test(left.text) && MISREAD_UNIT.test(text)) text = "m²";
    text = text.replace(/^(\d{1,3}[.,]\d\d)(.+)$/, (all, n, unit) => (MISREAD_UNIT.test(unit) ? n + "m²" : all));
    const joined = left && left.text.replace(/:$/, "") + text;
    if (left && LABEL.test(joined) && !LABEL.test(text) && w.box[0] - left.box[2] < left.box[3] - left.box[1]) {
      left.text = joined;
      left.box = [left.box[0], Math.min(left.box[1], w.box[1]), w.box[2], Math.max(left.box[3], w.box[3])];
      continue;
    }
    if (/^[-+–—]$/.test(text) && left && /(OG|EG|m²|m2|m\?|qm)$/.test(left.text)) text = "·";
    out.push({ ...w, text });
  }
  return out;
}

/**
 * "4. OG" that still comes back as "4.06" after the OCR's own second look is read once more from a larger copy. The new
 * words stand only where they are a floor: the same number, then OG.
 */
async function floorAgain(ocr, image, words, signal) {
  const k = 1.5, out = [];
  // ponytail: a bound on the work a sheet full of such words can cause; a floor after the tenth stays as first read
  let left = 10;
  const redone = [];
  let large;
  for (const word of words) {
    const [x0, y0, x1, y1] = word.box, pad = y1 - y0;
    if (!/^\d\.0[6G]$/.test(word.text) || !left) {
      out.push(word);
      continue;
    }
    signal?.throwIfAborted();
    left--;
    const again = await ocr((large ??= resized(image, k)), [x0 - pad, y0 - pad, x1 + pad, y1 + pad].map((v) => v * k));
    const floor = again.length === 2 && again[0].text === word.text.slice(0, 2) && /^[0O]G$/.test(again[1].text);
    out.push(...(floor ? again.map((w) => ({ ...w, box: w.box.map((v) => Math.round(v / k)) })) : [word]));
    if (floor) redone.push(word.box);
  }
  // a speck inside the old word would stand between its two new halves
  const speck = ({ text, box }) => !/[\p{L}\p{N}]/u.test(text) && redone.some(([a, b, c, d]) => box[0] >= a && box[2] <= c && box[1] >= b && box[3] <= d);
  return out.filter((w) => !speck(w));
}

/** A box of the flat (metres) in pixels of the picture. */
const inPicture = ([x0, y0, x1, y1], { ppm, cx, cy }) => [x0 * ppm + cx, y0 * ppm + cy, x1 * ppm + cx, y1 * ppm + cy];
const frameOf = ({ walls, px }) => {
  const all = walls.map((r) => inPicture(r, px));
  return [0, 1, 2, 3].map((k) => Math.round((k < 2 ? Math.min : Math.max)(...all.map((r) => r[k]))));
};

/** The same flat at ppm pixels to the metre. */
function rescaled(flat, ppm, scale = "dimensions") {
  const k = flat.px.ppm / ppm, by = (list) => list.map((v) => +(v * k).toFixed(3));
  return {
    ...flat, scale, w: +(flat.w * k).toFixed(2), d: +(flat.d * k).toFixed(2), px: { ...flat.px, ppm },
    walls: flat.walls.map(by), open: flat.open.map((o) => ({ ...o, r: by(o.r) })),
    rooms: flat.rooms.map((r) => ({ ...r, m2: +(r.m2 * k * k).toFixed(1), at: by(r.at), floor: r.floor.map(by) })),
  };
}

/** A copy of the picture with one box of it made paper. */
function without({ data, width, height }, [x0, y0, x1, y1]) {
  const out = data.slice();
  for (let y = Math.max(0, y0 - 2); y <= Math.min(height - 1, y1 + 2); y++) out.fill(255, (y * width + Math.max(0, x0 - 2)) * 4, (y * width + Math.min(width, x1 + 3)) * 4);
  return { data: out, width, height };
}

/** Whether the middle of the second box lies in the first. */
const inside = ([a, b, c, d], [x0, y0, x1, y1]) => (x0 + x1) / 2 >= a && (x0 + x1) / 2 <= c && (y0 + y1) / 2 >= b && (y0 + y1) / 2 <= d;

export async function readSheet(image, { ocr, listedSize, signal, onStep } = {}) {
  const out = { no: null, flat: null, frames: { flat: null, table: null, map: null, north: null }, rooms: [], roomsComplete: false, facts: {}, map: null, north: null };
  // ponytail: the walls are read in one go and cannot be stopped half way. The page runs this in a worker and ends it.
  const step = () => {
    signal?.throwIfAborted();
    onStep?.(structuredClone(out));
  };
  signal?.throwIfAborted();
  const larger = Math.max(image.width, image.height) <= SMALL ? LARGER : 1;
  const words = mended(await floorAgain(ocr, image, await ocr(image, undefined, larger), signal));
  const { facts, names } = readFacts(words);
  out.facts = facts;
  step();

  const printed = facts.size?.value, table = readTable(words, printed), indoor = table?.indoor;
  // a listing that gives the sheet's own size counts the balcony as the sheet does
  const listed = listedSize > 0 ? (indoor && Math.abs(listedSize - printed) < 0.5 ? indoor : listedSize) : undefined;
  let flat, rooms, sheet = image;
  // A table names kitchen and hallway apart also where no wall parts them. Near the usual limit of a door one size of the
  // picture then reads two rooms and the next size one, no two readings agree, and there is no flat.
  const door = table ? 1.2 : undefined;
  const boxes = (r) => r.floor.map((b) => inPicture(b, flat.px));
  const named = () => rooms.map((r) => ({ names: r.names, boxes: boxes(flat.rooms.find((q) => q.id === r.id)) }));
  // A sales sheet can read only once, at its own size. Its table is then the other witness: at most one wall between two of
  // its rooms may be missing.
  const scan = (picture, size) => {
    const read = readPicture(picture, { kind: "scan", size, door });
    if (read.no !== "plan" || !table) return read;
    const once = toFlat(picture, size ?? 60, [], door);
    if (!once || !isPlan(once) || isShaded(picture) || once.rooms.length < table.rows.filter((r) => !isOutdoor(r.name)).length - 1) return read;
    return once.levels || twoLevels(once, picture) ? { no: "levels" } : { flat: once };
  };
  // The walls, the rooms and, where there is no bar, the scale of the printed room sides. Returns why there is no flat.
  const find = async (size) => {
    let read = scan(sheet, size);
    if (read.no === "levels" && table && sheet === image) {
      // the small house plan of a sales sheet, its one flat marked, is no second level: read once more without it
      const map = readMarks(image, { flat: findFlat(image).flat, words }).frames.map;
      if (map) {
        sheet = without(image, map);
        read = scan(sheet, size);
      }
    }
    // neither bar nor size: any size does for finding the walls. Not tried first, as a bar far from it is refused.
    if (read.no === "size" && !size) read = readPicture(sheet, { kind: "scan", size: 60, door });
    signal?.throwIfAborted();
    if (!read.flat) {
      flat = null;
      return read.no;
    }
    let here = names;
    if (table) {
      flat = read.flat;
      const set = await placed(table, { image, words, ocr, signal, roomAt: (box) => flat.rooms.find((r) => boxes(r).some((b) => inside(b, box)))?.id });
      here = [...names.filter(({ box }) => !table.rows.some((r) => inside(r.box, box))), ...set];
    }
    ({ flat, rooms } = thinWalls(image, read.flat, here));
    // Rows that add up to the printed size say how much of it lies inside the walls, and that size sets the scale. A bar
    // far from it stays: then a room is missing.
    const share = indoor && total(rooms) / indoor;
    if (share && Math.abs(share - 1) < 0.15) {
      flat = rescaled(flat, flat.px.ppm * Math.sqrt(share), "size");
      rooms = rooms.map((r) => ({ ...r, m2: flat.rooms.find((q) => q.id === r.id).m2 }));
      return null;
    }
    if (flat.scale !== "size") return null;
    const scale = scaleOf({ words, rooms: named() });
    if (scale.from !== "dimensions") return null;
    flat = rescaled(flat, scale.ppm);
    rooms = rooms.map((r) => ({ ...r, m2: flat.rooms.find((q) => q.id === r.id).m2 }));
    return null;
  };
  // The printed size is a witness, never a guide: the walls are read without it, and it gives the scale only where
  // neither a bar nor printed sides do. A size the visitor listed is used from the start.
  let no = await find(listed ?? indoor ?? undefined);
  if (!listed && !indoor && printed && (!flat || flat.scale === "size")) no = await find(printed);
  // the areas of a flat found with the stand-in size mean nothing
  if (!no && flat.scale === "size" && !listed && !printed) no = "size";
  if (no) {
    out.no = no;
    step();
    return out;
  }
  // the checks of the plan step once more, on the rooms as they are now
  if (!isPlan(flat) || twoLevels(flat, sheet)) {
    out.no = isPlan(flat) ? "levels" : "plan";
    step();
    return out;
  }
  out.flat = flat;
  // what the table prints for a room stands beside what was measured, and never in its place
  const row = (name) => table?.rows.find((r) => r.name === name);
  out.rooms = rooms.map(({ id, names, m2 }) => ({ id, names, m2, sure: false, ...(names.length && names.every(row) && { printed: +names.reduce((a, n) => a + row(n).m2, 0).toFixed(2) }) }));
  const marks = readMarks(image, { flat: frameOf(flat), words });
  Object.assign(out, { map: marks.map, north: marks.north, frames: { flat: frameOf(flat), table: null, ...marks.frames } });
  step();

  const size = checkSize({ size: printed, rooms: out.rooms, from: flat.scale, outdoor: indoor ? 2 * (printed - indoor) : 0 });
  // a balcony or terrace drawn outside the walls is not measured, and part of it may count: then "differs" proves nothing
  const unmeasured = names.some((n) => /balkon|balcony|terrasse|terrace|loggia/i.test(n.name)) && printed > total(out.rooms);
  let sizeSure = size.verdict === "agrees";
  if (sizeSure) {
    // the printed figure is read once more, alone: the check above lets a misread last digit through
    const [x0, y0, x1, y1] = facts.size.box, pad = y1 - y0;
    const again = (await ocr(image, [x0 - pad, y0 - pad, x1 + pad, y1 + pad], larger)).flatMap((w) => w.text.match(/\d+(?:[.,]\d+)?/g) ?? []);
    signal?.throwIfAborted();
    sizeSure = again.some((t) => number(t) === printed);
  }
  // A printed size that is far from the measured rooms is not read, never a fact. Where unnamed or unmeasured rooms
  // weaken the check, one above 1.5 times or under half of the measured total is still left out.
  const measured = total(out.rooms);
  const far = flat.scale !== "size" && (printed > 1.5 * measured || printed < measured / 2);
  if (size.verdict !== "agrees" && ((size.verdict === "differs" && !unmeasured) || far)) delete facts.size;
  const countSure = checkRooms({ count: facts.rooms?.value, rooms: out.rooms }).verdict === "agrees";
  const sure = (key) => (facts[key] = { ...facts[key], reading: "sure", sure: true });
  if (sizeSure) sure("size");
  if (countSure) sure("rooms");

  // A room is sure only with size and count sure, one name per room and every room's own printed area agreeing. A small
  // room without a print can still be missing or merged, so this is never a claim that there is no other room.
  // ponytail: all or none, and a sheet without an area per room gets no sure room. The visitor confirms them.
  const roomAt = (box) => flat.rooms.find((r) => boxes(r).some((b) => inside(b, box)));
  const areas = toLines(words).flat().flatMap(({ text, box }) => {
    const m = AREA.exec(text);
    return m ? [{ box, id: roomAt(box)?.id, m2: number(m[1]) }] : [];
  });
  const stamps = areas.filter((a) => a.id !== undefined);
  // A word inside the walls and in no found room: the rooms found are not the ones drawn.
  const frame = frameOf(flat);
  const stray = () => words.some(({ text, box }) => /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(text) && inside(frame, box) && !roomAt(box));
  const stamped = out.rooms.every(({ id, m2 }) => {
    const own = stamps.filter((t) => t.id === id);
    return own.length && own.every((t) => m2 - t.m2 <= MERGED * t.m2 && t.m2 - m2 <= STAMP * t.m2);
  });
  if (sizeSure && countSure && stamped && rooms.every((r) => r.names.length === 1) && !stray()) {
    for (const r of [...out.rooms, ...flat.rooms]) r.sure = true;
  }
  // The other witness: a table that adds up to the printed size. One scale for all rooms cannot fit three of them by chance,
  // so each room that has its own row and fits it is sure by itself, the others are not.
  const fits = indoor ? out.rooms.filter((r) => r.names.length === 1 && Math.abs(r.m2 - r.printed) <= WITNESS) : [];
  if (fits.length >= 3) for (const { id } of fits) for (const r of [...out.rooms, ...flat.rooms]) if (r.id === id) r.sure = true;
  step();
  return out;
}
