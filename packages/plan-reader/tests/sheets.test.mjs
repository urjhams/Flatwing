// The floor plan order: the reader's own test sheets and PDFs, all drawn by code with invented addresses.
// The other lanes read these sheets, so this file proves that the sheets are what they say they are.
//
// What tests/sheets/ has to export (everything is data or a pure function of it):
//   list.mjs  SHEETS, PDFS
//     sheet: { id, size: [width, height], lang: "de" | "de+en", table, map, compass: null | { deg }, bar, thin, photo, coloured, balcony,
//              expected: { level: "a" | "b" | "c", facts: { address?, floor?, size?, rooms? } (numbers, address a string),
//                          rooms: [{ names: [], m2 }], mustRead: ["rooms" or a fact key] } }
//              table, map, bar, thin, photo, coloured, balcony are true or an object when the sheet has that thing, else falsy.
//              table.bigger is true on the sheet whose table is bigger than the flat.
//              compass.deg is where north points, clockwise from the top of the sheet.
//     pdf:   { id, kind: "listing" | "others" | "scan", sheet? (the id of the sheet a scan shows), expected,
//              items: [{ text, x, y, page? }] (every text of all pages: PDF points, baseline, from the lower left; page from 1) }
//              listing: expected = { address, rent, total, size, floor, rooms, heating: "included", parking, year }
//              others:  expected = { address, rent, size, rooms }, others: [{ rent, size }], loggedIn: "First Last"
//              a printed label and its value are two items with one y; the value item carries { label: "..." }.
//   draw.mjs  draw(sheet) -> { image: { data, width, height }, words: [{ text, box, upright? }], truth }
//     truth: { ppm (pixels to the metre, before a photo), walls: [{ box, outer }], rooms: [{ names, m2, boxes }],
//              frames: { flat, table, map, north, bar, logo } (a box or null), bar: null | { stepPx, steps },
//              wallColor?, furniture?: [box], openings: [{ box, kind: "door" | "window" | "glass" }], corners? (photo) }
//     Every box is [x0, y0, x1, y1] in pixels of the flat drawing. On a photo, words and frames are boxes on the photo,
//     corners are the four corners of the paper on it, and walls, rooms and openings stay in the drawing's pixels.
//   pdf.mjs   makePdf(pdf, { order?: "columns" }) -> Uint8Array
//             "columns" writes all labels first and then all values, at the same positions.
// And sheet/shapes.js, the contract, exports FACTS (the fact keys of a reading) and LEVELS (["a", "b", "c"]).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHEETS_DIR = join(ROOT, "tests", "sheets");
const need = async (path) => {
  assert.ok(existsSync(join(ROOT, path)), `${path} is missing`);
  return import(new URL(`../${path}`, import.meta.url));
};
const list = () => need("tests/sheets/list.mjs");
const drawn = new Map();
async function draw(sheet) {
  const { draw } = await need("tests/sheets/draw.mjs");
  if (!drawn.has(sheet.id)) drawn.set(sheet.id, await draw(sheet));
  return drawn.get(sheet.id);
}
async function sheetsWhere(want, what) {
  const found = (await list()).SHEETS.filter(want);
  assert.ok(found.length, `no sheet ${what}`);
  return found;
}
const flatSheets = () => sheetsWhere((s) => !s.photo, "that is not a photo");

const lum = ({ data, width }, x, y) => { const i = (Math.round(y) * width + Math.round(x)) * 4; return 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]; };
const rgb = ({ data, width }, x, y) => { const i = (Math.round(y) * width + Math.round(x)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
const range = (image, [x0, y0, x1, y1]) => { let lo = 255, hi = 0; for (let y = Math.max(0, y0 | 0); y <= Math.min(image.height - 1, y1); y++) for (let x = Math.max(0, x0 | 0); x <= Math.min(image.width - 1, x1); x++) { const v = lum(image, x, y); if (v < lo) lo = v; if (v > hi) hi = v; } return { lo, hi }; };
const mid = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const area = ([x0, y0, x1, y1]) => Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
const overlap = (a, b) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const inside = ([x0, y0, x1, y1], w, h) => x0 >= 0 && y0 >= 0 && x1 > x0 && y1 > y0 && x1 <= w && y1 <= h;
const squash = (s) => s.toLowerCase().replace(/[\s,:]/g, "");
const textOf = (words) => squash(words.map((w) => w.text).join(" "));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const FLOOR_WORD = /\d\.(og|obergeschoss|etage)|\d(st|nd|rd|th) floor|erdgeschoss|dachgeschoss|etage|(^|\s)(eg|dg)(\s|$)/i;
// Invented: no street of Berlin has one of these names.
const STREETS = ["Nirgendwogasse", "Erfundene Allee", "Beispielzeile", "Papierweg", "Musterhofstieg", "Kreidekreisweg", "Luftschlossring", "Zeichenbrettgasse"];
const invented = (address) => STREETS.some((s) => address.startsWith(s + " "));

// ---------------------------------------------------------------- the sheets the order names

// BH-006
test("there are at least six own sheets with different layouts", async () => {
  const { SHEETS } = await list();
  const plain = SHEETS.filter((s) => !s.photo);
  assert.equal(new Set(SHEETS.map((s) => s.id)).size, SHEETS.length, "ids are unique");
  const layouts = new Set(), pixels = new Set();
  for (const s of plain) {
    const { image, truth } = await draw(s);
    layouts.add(JSON.stringify([truth.frames.flat, truth.frames.table, truth.frames.map]));
    pixels.add(hash(image.data));
  }
  assert.ok(layouts.size >= 6, `${layouts.size} layouts`);
  assert.equal(pixels.size, plain.length, "no two sheets are the same picture");
});

for (const [what, want] of [
  ["with a table", (s) => s.table], ["without a table", (s) => !s.table],
  ["with a small map", (s) => s.map], ["without a small map", (s) => !s.map],
  ["in German only", (s) => s.lang === "de"], ["in German with English", (s) => s.lang === "de+en"],
  ["with a turned compass", (s) => s.compass && s.compass.deg % 360 !== 0],
  ["with thin inner walls", (s) => s.thin], ["with a table bigger than the flat", (s) => s.table?.bigger],
  ["that is a photo of paper", (s) => s.photo], ["in colour with furniture", (s) => s.coloured],
  ["with everything: table, small map, compass and scale bar", (s) => s.table && s.map && s.compass && s.bar && !s.photo],
]) test(`one of the sheets is a sheet ${what}`, async () => { await sheetsWhere(want, what); });

// BH-006
test("every sheet draws to pixels of the stated size", async () => {
  for (const s of (await list()).SHEETS) {
    const { image } = await draw(s), [w, h] = s.size;
    assert.deepEqual([image.width, image.height, image.data.length], [w, h, w * h * 4], s.id);
    assert.ok(w >= 600 && h >= 600, `${s.id} is too small to be a sheet`);
    const { lo, hi } = range(image, [0, 0, w - 1, h - 1]);
    assert.ok(lo < 90 && hi > 180, `${s.id} is blank`);
  }
});

test("the same sheet gives the same pixels and word boxes on every run, with or without system fonts", async () => {
  const { SHEETS } = await list(), { draw: again } = await need("tests/sheets/draw.mjs");
  const here = [];
  for (const s of SHEETS) {
    const a = await draw(s), b = await again(s);
    assert.equal(hash(b.image.data), hash(a.image.data), `${s.id} twice in one run`);
    assert.deepEqual(b.words, a.words, s.id);
    here.push(hash(a.image.data));
  }
  const code = `const { createHash } = await import("node:crypto");
    const { SHEETS } = await import("./tests/sheets/list.mjs"), { draw } = await import("./tests/sheets/draw.mjs");
    const out = []; for (const s of [...SHEETS].reverse()) out.push(createHash("sha256").update((await draw(s)).image.data).digest("hex"));
    console.log(JSON.stringify(out.reverse()));`;
  const other = execFileSync(process.execPath, ["--input-type=module", "-e", code], { cwd: ROOT, encoding: "utf8", env: { ...process.env, DISABLE_SYSTEM_FONTS_LOAD: "1" } });
  assert.deepEqual(JSON.parse(other.trim().split("\n").at(-1)), here);
});

test("every word box is true: inside the picture, with its own ink from end to end", async () => {
  for (const s of (await list()).SHEETS) {
    const { image, words } = await draw(s);
    assert.ok(words.length, `${s.id} has no words`);
    for (const { text, box, upright } of words) {
      const at = `${s.id} "${text}"`;
      assert.ok(inside(box, image.width, image.height), at);
      // with the paper around it: a box cut tight to a dash is all ink
      const [x0, y0, x1, y1] = box, all = range(image, [x0 - 2, y0 - 2, x1 + 2, y1 + 2]);
      assert.ok(all.hi - all.lo > 60, `${at}: no ink in the box`);
      // the ink reaches both ends of the writing, so the box is not far wider than the word
      const along = upright ? y1 - y0 : x1 - x0, across = upright ? x1 - x0 : y1 - y0, q = along / 4;
      // one letter has no two ends to compare (the sides of an "i" are only blur): it may just not be wider than it is high
      if ([...text].length < 2) { assert.ok(along <= across * 1.5 || text === "-", `${at}: the box is far wider than the letter`); continue; }
      for (const end of upright ? [[x0, y0, x1, y0 + q], [x0, y1 - q, x1, y1]] : [[x0, y0, x0 + q, y1], [x1 - q, y0, x1, y1]])
        assert.ok(range(image, end).lo < all.lo + (all.hi - all.lo) * 0.75, `${at}: an end of the box is empty`);
    }
  }
});

test("walls are in the pixels where the truth says", async () => {
  for (const s of await flatSheets()) {
    const { image, truth } = await draw(s);
    assert.ok(truth.walls.some((w) => w.outer) && truth.walls.some((w) => !w.outer), `${s.id}: outer and inner walls`);
    for (const { box } of truth.walls) {
      assert.ok(inside(box, image.width, image.height), s.id);
      if (s.coloured) rgb(image, ...mid(box)).forEach((v, i) => assert.ok(Math.abs(v - truth.wallColor[i]) <= 8, `${s.id}: wall colour at ${mid(box)}`));
      else assert.ok(lum(image, ...mid(box)) < 128, `${s.id}: no wall at ${mid(box)}`);
    }
  }
});

test("each sheet states its rooms, their areas computed from the drawing", async () => {
  for (const s of (await list()).SHEETS) {
    const { truth } = await draw(s), want = s.expected.rooms;
    assert.ok(want.length >= 2, `${s.id}: rooms`);
    assert.deepEqual(truth.rooms.map((r) => r.names), want.map((r) => r.names), s.id);
    truth.rooms.forEach((r, i) => {
      const m2 = r.boxes.reduce((a, b) => a + area(b), 0) / truth.ppm ** 2;
      assert.ok(Math.abs(want[i].m2 - m2) <= Math.max(0.1, m2 * 0.01), `${s.id} room ${i}: ${want[i].m2} stated, ${m2.toFixed(2)} drawn`);
      for (const b of r.boxes) for (const w of truth.walls) assert.ok(overlap(b, w.box) <= area(b) * 0.01, `${s.id} room ${i} lies on a wall`);
    });
  }
});

test("each sheet states a level a, b or c that its drawing allows, and all three occur", async () => {
  const { SHEETS } = await list(), seen = new Set();
  for (const s of SHEETS) {
    const { level, facts } = s.expected;
    seen.add(level);
    assert.ok(["a", "b", "c"].includes(level), s.id);
    if (facts.floor === undefined) assert.equal(level, "a", `${s.id}: floor unknown`);
    else assert.notEqual(level, "a", `${s.id}: floor printed`);
    if (level === "c") assert.ok(s.map && s.compass, `${s.id}: a sure place needs the small map and north`);
  }
  assert.deepEqual([...seen].sort(), ["a", "b", "c"]);
});

// The count beside the Zimmer word, in a line of text or in a table row. The labels of the scale bar, on it and under it, do not count.
function printsRooms(words, rooms, bar) {
  const count = new RegExp(`^${String(rooms).replace(".", "[.,]")}$`);
  const scale = (w) => bar && w.box[0] < bar[2] + 40 && w.box[2] > bar[0] - 20 && w.box[1] >= bar[1] && w.box[1] < bar[3] + 40;
  const beside = (a, b) => a.box[1] < b.box[3] && b.box[1] < a.box[3];
  return words.filter((w) => /^(zimmer|rooms)$/i.test(w.text)).some((label) => words.some((w) => count.test(w.text) && beside(w, label) && !scale(w)));
}

test("a sheet that prints no room count does not pass the rooms check by its scale bar", async () => {
  const { draw: redraw } = await need("tests/sheets/draw.mjs");
  for (const s of await sheetsWhere((q) => q.bar && !q.photo && q.expected.facts.rooms, "with a scale bar and a room count")) {
    const { rooms, ...facts } = s.expected.facts, { words, truth } = await redraw({ ...s, expected: { ...s.expected, facts } });
    assert.equal(printsRooms(words, rooms, truth.frames.bar), false, s.id);
  }
});

test("every expected fact is printed on its sheet, and a sheet without a floor prints none", async () => {
  for (const s of (await list()).SHEETS) {
    const { words, truth } = await draw(s), all = textOf(words), { address, floor, size, rooms } = s.expected.facts;
    const word = (re) => words.some((w) => re.test(w.text));
    if (address !== undefined) assert.ok(all.includes(squash(address)), `${s.id}: address`);
    if (floor !== undefined) assert.match(all, floor === 0 ? /erdgeschoss|eg/ : new RegExp(`${floor}(\\.(og|obergeschoss|etage)|(st|nd|rd|th)floor)`), `${s.id}: floor`);
    else assert.doesNotMatch(words.map((w) => w.text).join(" ").replace(/(\d\.)\s+/g, "$1"), FLOOR_WORD, `${s.id}: a floor is printed but not expected`);
    if (size !== undefined) assert.ok(word(new RegExp(`^${String(size).replace(".", "[.,]")}([.,]00|0)?(m²)?$`)), `${s.id}: size ${size}`);
    if (rooms !== undefined) assert.ok(printsRooms(words, rooms, truth.frames.bar), `${s.id}: rooms`);
  }
});

test("what a reader must read on a sheet is something the sheet states", async () => {
  const { SHEETS } = await list();
  for (const s of SHEETS) {
    const { facts, mustRead } = s.expected;
    assert.ok(Array.isArray(mustRead), s.id);
    for (const key of mustRead) assert.ok(key === "rooms" || facts[key] !== undefined, `${s.id}: ${key}`);
  }
  assert.ok(SHEETS.some((s) => s.expected.mustRead.includes("floor") && s.expected.mustRead.includes("size")), "a reader that reads nothing must not pass");
});

test("the contract names the facts and levels the sheets use", async () => {
  const { FACTS, LEVELS } = await need("sheet/shapes.js");
  assert.deepEqual([...LEVELS], ["a", "b", "c"]);
  for (const key of ["address", "floor", "size", "rooms", "heating"]) assert.ok(FACTS.includes(key), key);
  for (const s of (await list()).SHEETS) for (const key of Object.keys(s.expected.facts)) assert.ok(FACTS.includes(key), `${s.id}: ${key}`);
});

test("a table is drawn apart from the flat and holds words", async () => {
  for (const s of await sheetsWhere((q) => q.table && !q.photo, "with a table")) {
    const { words, truth } = await draw(s), { table, flat } = truth.frames;
    assert.equal(overlap(table, flat), 0, `${s.id}: table on the flat`);
    assert.ok(words.filter((w) => overlap(w.box, table) >= area(w.box) * 0.99).length >= 4, `${s.id}: an empty table`);
  }
  for (const s of await sheetsWhere((q) => !q.table && !q.photo, "without a table")) assert.equal((await draw(s)).truth.frames.table, null, s.id);
});

test("the table bigger than the flat is bigger", async () => {
  for (const s of await sheetsWhere((q) => q.table?.bigger && !q.photo, "with a table bigger than the flat")) {
    const { truth } = await draw(s);
    assert.ok(area(truth.frames.table) > area(truth.frames.flat) * 1.2, s.id);
  }
});

test("a small map is drawn apart from the flat, and a sheet without one has none", async () => {
  for (const s of await flatSheets()) {
    const { image, truth } = await draw(s), { map, flat } = truth.frames;
    if (!s.map) { assert.equal(map, null, s.id); continue; }
    assert.ok(area(map) > 0 && area(map) < area(flat) && overlap(map, flat) === 0, `${s.id}: small map`);
    assert.ok(range(image, map).lo < 140, `${s.id}: nothing in the map`);
  }
});

test("the compass is drawn at its angle", async () => {
  const { draw: redraw } = await need("tests/sheets/draw.mjs");
  for (const s of await sheetsWhere((q) => q.compass && q.compass.deg % 360 !== 0 && !q.photo, "with a turned compass")) {
    const { image, truth } = await draw(s), straight = (await redraw({ ...s, compass: { ...s.compass, deg: 0 } })).image;
    const [x0, y0, x1, y1] = truth.frames.north.map(Math.round);
    let changed = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Math.abs(lum(image, x, y) - lum(straight, x, y)) > 60) changed++;
    assert.ok(changed > 20, `${s.id}: the needle does not turn`);
  }
});

test("a scale bar has even stretches of one metre, and a sheet without one has none", async () => {
  await sheetsWhere((s) => !s.bar, "without a scale bar");
  for (const s of await flatSheets()) {
    const { image, truth } = await draw(s);
    if (!s.bar) { assert.equal(truth.bar, null, s.id); assert.equal(truth.frames.bar, null, s.id); continue; }
    assert.ok(Math.abs(truth.bar.stepPx - truth.ppm) < 1 && truth.bar.steps >= 3, `${s.id}: one stretch is one metre`);
    assert.ok(range(image, truth.frames.bar).lo < 100, `${s.id}: no bar in its frame`);
    assert.ok(Math.abs(truth.frames.bar[2] - truth.frames.bar[0] - truth.bar.stepPx * truth.bar.steps) < truth.bar.stepPx, `${s.id}: bar length`);
  }
});

test("thin inner walls are far thinner than the outer walls", async () => {
  const thick = ({ box }) => Math.min(box[2] - box[0], box[3] - box[1]);
  for (const s of await sheetsWhere((q) => q.thin && !q.photo, "with thin walls")) {
    const { truth } = await draw(s), outer = Math.min(...truth.walls.filter((w) => w.outer).map(thick));
    assert.ok(truth.walls.some((w) => !w.outer && thick(w) >= 1 && thick(w) <= outer * 0.35), s.id);
  }
});

test("German only sheets have German words, and the two language sheet has both", async () => {
  const german = /^(wohnen|wohnzimmer|schlafen|schlafzimmer|küche|kochen|flur|diele|bad)$/i, english = /^(living|bedroom|kitchen|hall|bath|bathroom|floor|rooms?)$/i;
  for (const s of (await list()).SHEETS) {
    const texts = (await draw(s)).words.map((w) => w.text.replace(/[,:/]/g, ""));
    if (s.lang === "de") assert.ok(!texts.some((t) => english.test(t)), `${s.id}: English on a German sheet`);
    else assert.ok(texts.some((t) => german.test(t)) && texts.some((t) => english.test(t)), `${s.id}: both languages`);
  }
});

// BH-044
test("the photo of paper lies on a desk, leans and has noise", async () => {
  for (const s of await sheetsWhere((q) => q.photo, "that is a photo")) {
    const { image, truth } = await draw(s), c = truth.corners;
    assert.equal(c.length, 4, s.id);
    for (const [x, y] of c) assert.ok(x > 12 && y > 12 && x < image.width - 12 && y < image.height - 12, `${s.id}: a corner off the picture`);
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lean = Math.max(Math.abs(len(c[0], c[1]) / len(c[3], c[2]) - 1), Math.abs(len(c[0], c[3]) / len(c[1], c[2]) - 1));
    assert.ok(lean > 0.02, `${s.id}: no perspective`);
    const desk = [2, 3, 4, 5, 6, 7, 8, 9].map((x) => lum(image, x, 2)), mean = desk.reduce((a, b) => a + b) / desk.length;
    assert.ok(mean < 200, `${s.id}: no desk around the paper`);
    assert.ok(new Set(desk.map(Math.round)).size > 2, `${s.id}: no noise`);
  }
});

// ---------------------------------------------------------------- flats somebody could live in

test("on every sheet the front door opens into a hall, and no room lies behind the bathroom", async () => {
  const { SHEETS, cut, areaOf } = await list();
  for (const s of SHEETS) {
    const { W, D, T, outer } = s.plan, { rooms, walls } = cut(s.plan);
    const at = (x, y) => rooms.findIndex(({ box: [x0, y0, x1, y1] }) => x > x0 && x < x1 && y > y0 && y < y1);
    // the one room that the whole width of an opening looks into
    const into = (point, from, len) => {
      const [a, b] = [from + 0.01, from + len - 0.01].map((v) => at(...point(v)));
      assert.ok(a >= 0 && a === b, `${s.id}: the opening at ${from} does not lie in one room`);
      return a;
    };
    const doors = walls.flatMap(({ box: [x0, y0, x1, y1], gaps }) => gaps.map(({ from, len }) =>
      (y1 - y0 > x1 - x0 ? [x0 - 0.01, x1 + 0.01].map((x) => into((v) => [x, v], from, len)) : [y0 - 0.01, y1 + 0.01].map((y) => into((v) => [v, y], from, len)))));
    const inward = { top: (v) => [v, T + 0.01], bottom: (v) => [v, D - T - 0.01], left: (v) => [T + 0.01, v], right: (v) => [W - T - 0.01, v] };
    const faces = outer.map((o) => ({ kind: o.kind, room: into(inward[o.side], o.from, o.len) }));
    const hall = faces.find((f) => f.kind === "door").room, names = rooms[hall].names;
    if (names.length) assert.ok(names.some((n) => /^(flur|diele)$/i.test(n)), `${s.id}: the front door opens into ${names}`);
    else assert.ok(doors.filter((d) => d.includes(hall)).length >= 2 && areaOf(rooms[hall].box) < 8, `${s.id}: the front door opens into no hall`);
    const seen = new Set([hall]);
    for (const room of seen) if (!rooms[room].names.includes("Bad")) for (const d of doors) if (d.includes(room)) d.forEach((next) => seen.add(next));
    assert.equal(seen.size, rooms.length, `${s.id}: a room is cut off or lies behind the bathroom`);
  }
});

test("in the small map every windowed wall of the flat lies on the edge of the house", async () => {
  const within = ([x, y], ring) => ring.reduce((odd, [ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
  }, false);
  for (const s of await sheetsWhere((q) => q.map, "with a small map")) {
    const { outline, part: [x0, y0, x1, y1] } = s.map, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const out = { top: (d) => [cx, y0 - d], bottom: (d) => [cx, y1 + d], left: (d) => [x0 - d, cy], right: (d) => [x1 + d, cy] };
    // from just past the gap the drawing leaves, to the edge of the map: no part of the house
    for (const { side, kind } of s.plan.outer) if (kind !== "door") for (let d = 0.07; d < 1; d += 0.01) assert.ok(!within(out[side](d), outline), `${s.id}: the ${side} windows face the house`);
  }
});

// ---------------------------------------------------------------- the two coloured, furnished plans

test("two coloured plans: walls of one even colour that is not black, on a wood floor", async () => {
  const two = await sheetsWhere((s) => s.coloured && !s.photo, "in colour");
  assert.ok(two.length >= 2, "two of them");
  const colours = new Set();
  for (const s of two) {
    const { image, truth } = await draw(s), [r, g, b] = truth.wallColor;
    colours.add(truth.wallColor.join());
    assert.ok(Math.max(r, g, b) > 70, `${s.id}: the walls are black`);
    let wood = 0, seen = 0;
    for (const { boxes } of truth.rooms) for (const [x0, y0, x1, y1] of boxes) for (let y = y0 + 3; y < y1; y += 7) for (let x = x0 + 3; x < x1; x += 7) {
      const [p, q, t] = rgb(image, x, y); seen++; if (p > q && q > t && p - t > 30 && p > 90) wood++;
    }
    assert.ok(wood > seen * 0.3, `${s.id}: no wood floor (${wood} of ${seen})`);
  }
  assert.ok(colours.size >= 2, "two different wall colours, so no colour can be hard-coded");
});

test("the furniture on the coloured plans is drawn in thin strokes that touch no wall", async () => {
  for (const s of await sheetsWhere((q) => q.coloured && !q.photo, "in colour")) {
    const { image, truth } = await draw(s);
    assert.ok(truth.furniture.length >= 3, s.id);
    for (const box of truth.furniture) {
      for (const w of truth.walls) assert.equal(overlap(box, w.box), 0, `${s.id}: furniture touches a wall`);
      assert.ok(range(image, box).lo < 110, `${s.id}: furniture not drawn`);
      let ink = 0, all = 0;
      for (let y = box[1] | 0; y < box[3]; y++) for (let x = box[0] | 0; x < box[2]; x++) { all++; if (lum(image, x, y) < 110) ink++; }
      assert.ok(ink < all * 0.35, `${s.id}: furniture is filled, not drawn in thin strokes`);
    }
  }
});

const unnamed = (s) => s.coloured && s.expected.rooms.every((r) => !r.names.length);

test("one coloured plan has no room names, and printed dimensions that match the drawing", async () => {
  const bare = await sheetsWhere(unnamed, "in colour without room names");
  await sheetsWhere((s) => s.coloured && s.expected.rooms.every((r) => r.names.length), "in colour with room names");
  for (const s of bare) {
    const { words, truth } = await draw(s);
    assert.ok(!words.some((w) => /^(wohnen|wohnzimmer|schlaf|küche|koch|flur|diele|bad$|wc$|abstell|kinder|living|bed|kitchen|hall|bath)/i.test(w.text)), `${s.id}: a room is named`);
    const sides = truth.rooms.flatMap((r) => r.boxes).flatMap(([x0, y0, x1, y1]) => [(x1 - x0) / truth.ppm, (y1 - y0) / truth.ppm]);
    const dims = words.filter((w) => /^\d[.,]\d\d$/.test(w.text));
    for (const n of ["4.70", "3.10"]) assert.ok(dims.some((w) => w.text.replace(",", ".") === n), `${s.id}: ${n} is not printed`);
    for (const w of dims) assert.ok(sides.some((m) => Math.abs(m - +w.text.replace(",", ".")) < 0.03), `${s.id}: no room side is ${w.text} m`);
    assert.ok(dims.some((w) => w.upright && w.box[3] - w.box[1] > w.box[2] - w.box[0]), `${s.id}: no upright number`);
    assert.equal(truth.bar, null, `${s.id}: the dimensions are the scale, not a bar`);
  }
});

test("that plan has a wide glass door to a balcony, and the balcony is not a room", async () => {
  for (const s of await sheetsWhere(unnamed, "in colour without room names")) {
    const { truth } = await draw(s);
    const glass = truth.openings.filter((o) => o.kind === "glass");
    assert.ok(glass.some(({ box }) => Math.max(box[2] - box[0], box[3] - box[1]) >= 2 * truth.ppm), `${s.id}: no glass door of 2 m`);
    assert.ok(s.balcony, `${s.id}: no balcony`);
  }
});

// ---------------------------------------------------------------- the PDFs

async function pdfOf(kind) {
  const { PDFS } = await list(), pdf = PDFS.find((p) => p.kind === kind);
  assert.ok(pdf, `no PDF of kind ${kind}`);
  const { makePdf } = await need("tests/sheets/pdf.mjs");
  return { pdf, makePdf };
}
async function parse(bytes) {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs").catch((e) => assert.fail(`pdfjs-dist is not installed in packages/plan-reader: ${e.code}`));
  const doc = await lib.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise, items = [], images = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    for (const i of (await page.getTextContent()).items) if (i.str?.trim()) items.push({ text: i.str.trim(), x: i.transform[4], y: i.transform[5], page: n });
    const ops = await page.getOperatorList();
    ops.fnArray.forEach((f, k) => { if (f === lib.OPS.paintImageXObject) images.push(ops.argsArray[k].slice(1)); });
  }
  const pages = doc.numPages;
  await doc.loadingTask.destroy();
  return { items, images, pages };
}
const holds = (got, want, id) => {
  for (const w of want) assert.ok(got.some((g) => g.text === w.text && g.page === (w.page ?? 1) && Math.abs(g.x - w.x) < 1 && Math.abs(g.y - w.y) < 1), `${id}: "${w.text}" is not at ${w.x}, ${w.y}`);
};
// 1234 also as 1.234, with or without ",00", followed by the euro sign
const money = (n) => new RegExp(`(^|[^\\d.])${String(n).replace(/\B(?=(\d{3})+$)/, "\\.?")}(,00)? ?€`);

test("the PDFs expect the floor and the room count they print", async () => {
  for (const pdf of (await list()).PDFS.filter((p) => p.items.length)) {
    for (const [label, key] of [["Etage", "floor"], ["Zimmer", "rooms"]]) {
      const printed = pdf.items.find((i) => i.label === label);
      if (printed) assert.equal(pdf.expected[key], parseInt(printed.text, 10), `${pdf.id}: ${key}`);
    }
  }
});

test("there are two listing PDFs and one page without a text layer", async () => {
  const { PDFS } = await list();
  for (const kind of ["listing", "others", "scan"]) assert.ok(PDFS.some((p) => p.kind === kind), kind);
});

for (const kind of ["listing", "others"]) test(`the "${kind}" PDF parses again and holds its texts at their positions`, async () => {
  const { pdf, makePdf } = await pdfOf(kind), bytes = await makePdf(pdf);
  assert.equal(hash(await makePdf(pdf)), hash(bytes), "the same bytes twice");
  const { items } = await parse(bytes);
  assert.ok(pdf.items.length >= 8, pdf.id);
  holds(items, pdf.items, pdf.id);
  assert.equal(items.length, pdf.items.length, `${pdf.id}: it holds more or less than it states`);
});

test("the listing PDF has a garage rent, heating inside the Nebenkosten and a year from 2014", async () => {
  const { pdf } = await pdfOf("listing"), e = pdf.expected;
  const value = (label) => { const v = pdf.items.find((i) => label.test(i.label ?? "")); assert.ok(v, `${pdf.id}: no value for ${label}`); return v; };
  assert.equal(e.heating, "included");
  assert.match(value(/heizkosten/i).text, /in Nebenkosten enthalten/);
  assert.match(value(/garage|stellplatz/i).text, money(e.parking));
  assert.match(value(/kaltmiete/i).text, money(e.rent));
  assert.ok(e.total > e.rent, "the total rent is another figure than the cold rent");
  assert.match(value(/gesamtmiete|warmmiete/i).text, money(e.total));
  assert.match(value(/baujahr/i).text, new RegExp(String(e.year)));
  assert.ok(e.year >= 2014 && e.parking > 0 && invented(e.address), pdf.id);
  assert.ok(squash(pdf.items.map((i) => i.text).join(" ")).includes(squash(e.address)), "the address is printed");
  for (const v of pdf.items.filter((i) => i.label)) assert.ok(pdf.items.some((l) => l.text.replace(/:$/, "") === v.label && l.y === v.y && l.x < v.x && (l.page ?? 1) === (v.page ?? 1)), `${v.label} is not on one line with its value`);
});

test("the listing PDF can also be written in the other reading order, at the same positions", async () => {
  const { pdf, makePdf } = await pdfOf("listing");
  const a = await parse(await makePdf(pdf)), b = await parse(await makePdf(pdf, { order: "columns" }));
  holds(b.items, pdf.items, pdf.id);
  assert.notDeepEqual(b.items.map((i) => i.text), a.items.map((i) => i.text), "the order in the file differs");
});

test("the second PDF has other flats and their prices below, and an invented logged-in person", async () => {
  const { pdf } = await pdfOf("others"), e = pdf.expected;
  const at = (re) => pdf.items.filter((i) => re.test(i.text));
  const below = (a, b) => (a.page ?? 1) > (b.page ?? 1) || ((a.page ?? 1) === (b.page ?? 1) && a.y < b.y);
  const own = at(money(e.rent))[0];
  assert.ok(own && invented(e.address) && e.size > 0, pdf.id);
  assert.ok(pdf.others.length >= 2, "other flats");
  for (const o of pdf.others) {
    assert.ok(o.rent !== e.rent && o.size !== e.size, "another flat has its own figures");
    const hit = at(money(o.rent));
    assert.ok(hit.length && hit.every((i) => below(i, own)), `the price ${o.rent} is not below this flat`);
    assert.ok(pdf.items.some((i) => i.text.includes(String(o.size).replace(".", ",")) && below(i, own)), `the size ${o.size} is not printed below`);
  }
  assert.match(pdf.loggedIn, /(Beispiel|Muster|Probe|Erfunden)/, "the person is invented");
  assert.ok(pdf.items.some((i) => i.text.includes(pdf.loggedIn)), "the name is printed");
});

test("the third PDF is a page without a text layer: the picture of a sheet and nothing else", async () => {
  const { pdf, makePdf } = await pdfOf("scan"), { SHEETS } = await list(), sheet = SHEETS.find((s) => s.id === pdf.sheet);
  assert.ok(sheet, "it shows one of the sheets");
  const got = await parse(await makePdf(pdf));
  assert.equal(got.pages, 1);
  assert.deepEqual(got.items, []);
  assert.deepEqual(got.images, [sheet.size]);
});

// ---------------------------------------------------------------- never commit his sheet, listing, address or name

const walk = (dir) => readdirSync(dir).sort().flatMap((n) => (n === "node_modules" ? [] : statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));

test("the test sheets are code and data only: no picture, no PDF, no packed file", async () => {
  await list();
  for (const f of walk(SHEETS_DIR)) {
    const name = relative(ROOT, f), body = readFileSync(f, "utf8");
    assert.match(name, /\.mjs$/, name);
    assert.ok(!/[\x00-\x08\x0e-\x1f]/.test(body) && !body.includes(String.fromCharCode(0xfffd)), `${name} is not text`);
    assert.ok(!/[A-Za-z0-9+/]{400,}|data:(image|application)\//.test(body), `${name} holds a packed file`);
  }
});

test("every address on a sheet or PDF is invented, and nothing names a listing site, a mail address or the committer", async () => {
  const { SHEETS, PDFS } = await list();
  for (const s of [...SHEETS, ...PDFS]) { const address = (s.expected?.facts ?? s.expected)?.address; if (address) assert.ok(invented(address), `${s.id}: ${address}`); }
  assert.ok(SHEETS.some((s) => s.expected.facts.address), "some sheet prints an address");
  let user = "";
  try { user = execFileSync("git", ["config", "user.name"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { /* no git name set, as on CI */ }
  const all = walk(SHEETS_DIR).map((f) => readFileSync(f, "utf8")).join("\n");
  assert.doesNotMatch(all, /immoscout|immobilienscout|kleinanzeigen/i);
  assert.doesNotMatch(all, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  for (const part of user.split(/\s+/).filter((p) => p.length > 2)) assert.ok(!all.toLowerCase().includes(part.toLowerCase()), "the committer's name is in the test sheets");
});

test("drawing every sheet and PDF writes no file into the package", async () => {
  const { SHEETS, PDFS } = await list(), { draw: again } = await need("tests/sheets/draw.mjs"), { makePdf } = await need("tests/sheets/pdf.mjs");
  const before = walk(ROOT);
  for (const s of SHEETS) await again(s);
  for (const p of PDFS) await makePdf(p);
  assert.deepEqual(walk(ROOT), before);
});

// ---------------------------------------------------------------- the approved packages

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const PINS = { "tesseract.js": "7.0.0", "tesseract.js-core": "7.0.0", "@tesseract.js-data/deu": "1.0.0", "pdfjs-dist": "6.5.438" };

test("the approved packages are declared here at exactly these versions, and no other", () => {
  const p = json("../package.json"), all = { ...p.dependencies, ...p.devDependencies };
  for (const [name, version] of Object.entries(PINS)) assert.equal(all[name], version, name);
  const extra = Object.keys(all).filter((n) => !(n in PINS) && n !== "jpeg-js" && n !== "@napi-rs/canvas");
  assert.deepEqual(extra, []);
  const lock = json("../package-lock.json").packages;
  for (const [name, version] of Object.entries(PINS)) assert.equal(lock[`node_modules/${name}`]?.version, version, `${name} in the lock file`);
});

// ---------------------------------------------------------------- as today

test("no install script of a package runs, here or in CI", () => {
  assert.match(readFileSync(join(ROOT, ".npmrc"), "utf8"), /^ignore-scripts=true$/m);
});

test("as today: jpeg-js stays a test package, and npm test runs the test files", () => {
  const p = json("../package.json");
  assert.equal(p.devDependencies["jpeg-js"], "0.4.4");
  assert.equal(p.scripts.test, "node --test tests/*.test.mjs");
});

test("as today: the site declares none of the reading packages", () => {
  const p = json("../../../sites/flatwing/package.json");
  for (const name of [...Object.keys(PINS), "@napi-rs/canvas"]) assert.ok(!(name in { ...p.dependencies, ...p.devDependencies }), name);
});

const png = (name) => readPng(new URL(`../fixtures/${name}`, import.meta.url));
// The stairwell plan gives one room more than the flat has: the visitor taps the stairwell away.
const TODAY = { "1-five-rooms": 5, "2-studio": 3, "3-balcony": 4, "4-stairwell": 6, "5-no-bar": 3 };
for (const [name, { size }] of Object.entries(json("../fixtures/plans/truth.json"))) test(`as today: the committed drawn plan ${name} gives its ${TODAY[name]} rooms`, () => {
  assert.equal(toFlat(png(`plans/${name}.png`), size)?.rooms.length, TODAY[name]);
});

// ---------------------------------------------------------------- today's reader on the new sheets: the later lanes' start

// Marked todo, so it does not fail the gate. The numbers in its name are measured on each run.
async function probe() {
  const out = [];
  for (const [what, want] of [["sheet with table", (s) => s.table && !s.thin && !s.photo && !s.coloured], ["thin walls sheet", (s) => s.thin && !s.photo]]) {
    const [s] = await sheetsWhere(want, what), { image, truth } = await draw(s);
    const flat = toFlat(image, s.expected.facts.size ?? truth.rooms.reduce((a, r) => a + r.m2, 0));
    out.push({ what, id: s.id, want: truth.rooms.map((r) => +r.m2.toFixed(1)), got: flat ? flat.rooms.map((r) => r.m2) : [] });
  }
  return out;
}
const measured = await probe().catch(() => null);
const numbers = measured?.map((m) => `${m.what} (${m.id}): ${m.got.length} rooms of ${m.want.length}, read [${m.got.join(" ")}] m², drawn [${m.want.join(" ")}] m²`).join("; ");
test(`known state of today, read_plan.js: ${numbers ?? "not measured, the sheets are missing"}`, { todo: "the later lanes of the floor plan order" }, () => {
  assert.ok(measured, "the sheets are missing");
  for (const m of measured) assert.equal(m.got.length, m.want.length, m.what);
});
