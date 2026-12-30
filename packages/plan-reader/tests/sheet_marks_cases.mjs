// Floor plan order, lane A6: the two marks of a sheet outside the flat, the small map and the compass.
//   "Many sheets have a small map of the house with the flat marked. It gives the place along the house, but from which end
//    depends on north."
//   "If the compass, turned with the sheet, does not fit the direction of the outline, it was misread."
//   "Logo, table, small map and scale bar are not rooms."  Not read is acceptable, wrong is not.
//
// The seam, sheet/marks.js:
//   readMarks(image, { flat, others, words }) -> { map, north, frames: { map, north } }   (it may also return a promise)
// image is { data, width, height } (RGBA). flat and others are what findFlat(image) gives (sheet/find_flat.js). words are
// the printed words as ocr() gives them, [{ text, box }], or [] where OCR did not load.
// map and north have the shape of sheet/shapes.js: map { along, side, houseAxis } | null, north { deg, sure: false } | null.
// frames.map and frames.north are the boxes they were read from, or null.
//
// A test named "as today: ..." passes before the change and has to keep passing.
import test, { full } from "./part.mjs";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { SHEETS } from "./sheets/list.mjs";
import { drawOnce as draw } from "./sheets/once.mjs";
import { softCopy } from "./sheets/soft.mjs";
import { findFlat } from "../sheet/find_flat.js";
import { flatten } from "../flatten.js";
import { toFlatTwice } from "../to_flat.js";

const sheet = (n) => SHEETS.find((s) => s.id.startsWith(`s${n}-`));

// the frame of the flat is taken as drawn, so a case here does not fail for the finder's sake
async function marks(image, flat, words = []) {
  const { readMarks } = await import("../sheet/marks.js");
  const { others } = await findFlat(image);
  return readMarks(image, { flat, others, words });
}
async function read(s, change) {
  const { image, truth, words } = await draw(s);
  change?.(image, truth);
  return { ...(await marks(image, truth.frames.flat, words)), image, truth, words };
}

const apart = (a, b, turn = 360) => Math.abs(((((a - b) % turn) + turn * 1.5) % turn) - turn / 2);

function mapIs(got, want, what) {
  assert.ok(got, `${what}: the small map was not read`);
  assert.ok(apart(got.houseAxis, want.axis, 180) <= 5 && got.houseAxis >= 0 && got.houseAxis < 180, `${what}: houseAxis ${got.houseAxis}, drawn ${want.axis}`);
  assert.ok(Math.abs(got.along - want.along) <= 0.07, `${what}: along ${got.along}, drawn ${want.along}`);
  assert.ok([want.side].flat().includes(got.side), `${what}: side ${got.side}, drawn ${want.side}`);
}
function northIs(got, deg, what) {
  assert.ok(got, `${what}: the compass was not read`);
  assert.ok(apart(got.deg, deg) <= 5 && got.deg >= 0 && got.deg < 360, `${what}: north at ${got.deg}, drawn at ${deg}`);
  assert.equal(got.sure, false, `${what}: one reading of a compass is never sure`);
}

// What list.mjs draws. s1: a long house, the flat on its left, right through. s4: an L shaped house, the flat in the upper
// right, where the house is only as deep as the flat, so "both" is as true as "left". s5, s6: upper left, no compass.
const MAPS = {
  1: { axis: 90, along: 0.215, side: "both" },
  4: { axis: 90, along: 0.75, side: ["left", "both"] },
  5: { axis: 90, along: 0.25, side: "left" },
  6: { axis: 90, along: 0.25, side: "left" },
};
const NORTHS = { 1: 0, 4: 135 };

function overlap([a, b, c, d], [e, f, g, h]) { return Math.max(0, Math.min(c, g) - Math.max(a, e)) * Math.max(0, Math.min(d, h) - Math.max(b, f)); }
const area = ([a, b, c, d]) => (c - a) * (d - b);

// ---------------------------------------------------------------- the small map

// BH-006
for (const [n, want] of Object.entries(MAPS)) test(`s${n}: the small map says where the flat is in the house`, async () => {
  const { map, frames, truth } = await read(sheet(n));
  mapIs(map, want, `s${n}`);
  assert.ok(frames.map && overlap(frames.map, truth.frames.map) >= 0.5 * area(truth.frames.map), `frame of the map: ${frames.map}`);
});

/** A page with a flat box and one drawn outline at [x, y, w, h] with one filled rectangle in it. */
function page(outline, mark) {
  const c = createCanvas(1600, 1100), p = c.getContext("2d");
  p.fillStyle = "#fff"; p.fillRect(0, 0, 1600, 1100);
  p.strokeStyle = "#000"; p.lineWidth = 3; p.strokeRect(...outline);
  p.fillStyle = "rgb(90,90,90)"; p.fillRect(...mark);
  return { data: p.getImageData(0, 0, 1600, 1100).data, width: 1600, height: 1100 };
}

// BH-006
test("the map is no part of the flat", async () => {
  const image = page([300, 300, 240, 140], [315, 315, 90, 60]);
  assert.equal((await marks(image, [95, 95, 1005, 905])).map, null);
});

// BH-006
for (const [what, outline, mark] of [
  ["a dot too small to be a flat", [1100, 300, 300, 120], [1115, 308, 20, 20]],
  ["an outline that is mostly filled", [1100, 300, 300, 120], [1115, 310, 270, 100]],
  ["a square house, which has no long side", [1100, 300, 150, 150], [1110, 310, 60, 40]],
]) test(`no place is read from ${what}`, async () => {
  const { map, frames } = await marks(page(outline, mark), [50, 50, 900, 1000]);
  assert.deepEqual([map, frames.map], [null, null]);
});

// BH-006
test("the small map is found wherever it stands on the page", async () => {
  const s = sheet(4);
  for (const at of [[1150, 840, 320, 260], [1000, 420, 320, 260]]) mapIs((await read({ ...s, map: { ...s.map, at } })).map, MAPS[4], `map at ${at}`);
});

const L = sheet(4).map;
const TALL = [[0.2, 0], [0.7, 0], [0.7, 1], [0.2, 1]];
const PLACES = [
  ["the other wing of the L, below", { part: [0.05, 0.55, 0.5, 0.95] }, { axis: 90, along: 0.275, side: "right" }],
  ["right through the house near its left end", { part: [0.04, 0.05, 0.26, 0.95] }, { axis: 90, along: 0.15, side: "both" }],
  ["near the top of a house drawn from bottom to top", { at: [1150, 160, 260, 340], outline: TALL, part: [0.22, 0.08, 0.43, 0.36] }, { axis: 0, along: 0.78, side: "left" }],
  ["at the bottom right of a house drawn from bottom to top", { at: [1150, 160, 260, 340], outline: TALL, part: [0.47, 0.64, 0.68, 0.92] }, { axis: 0, along: 0.22, side: "right" }],
];
// BH-006
for (const [what, map, want] of PLACES) test(`the marked flat is placed: ${what}`, async () => {
  mapIs((await read({ ...sheet(4), map: { ...L, ...map } })).map, want, what);
});

/** Every pixel of the marked part (drawn in grey 90) in another colour. */
const recolour = (rgb) => (image, { frames: { map: [x0, y0, x1, y1] } }) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = (y * image.width + x) * 4;
    if (Math.abs(image.data[o] - 90) < 4 && Math.abs(image.data[o + 1] - 90) < 4) image.data.set(rgb, o);
  }
};
// BH-006
for (const [what, rgb] of [["black", [20, 20, 20]], ["red", [200, 40, 40]], ["blue", [40, 90, 200]]]) test(`a flat marked in ${what} on the small map is read`, async () => {
  mapIs((await read(sheet(5), recolour(rgb))).map, MAPS[5], what);
});

// BH-006
test("the small map is read without any printed word: OCR did not load", async () => {
  const { image, truth } = await draw(sheet(5));
  mapIs((await marks(image, truth.frames.flat, [])).map, MAPS[5], "s5 without words");
});

// ---------------------------------------------------------------- the compass

// BH-006
for (const [n, deg] of Object.entries(NORTHS)) test(`s${n}: the compass gives north as an angle, never sure`, async () => {
  const { north, frames, truth } = await read(sheet(n));
  northIs(north, deg, `s${n}`);
  assert.ok(frames.north && overlap(frames.north, truth.frames.north) >= 0.5 * area(truth.frames.north), `frame of the compass: ${frames.north}`);
});

// BH-006
for (const [deg, at] of [[0, [1300, 640]], [90, [1300, 640]], [225, [1350, 1000]], [315, [1300, 640]]]) test(`a compass with north at ${deg} degrees is read as that`, async () => {
  northIs((await read({ ...sheet(4), compass: { deg, at } })).north, deg, `${deg}`);
});

// BH-006
test("without printed words the compass is right or not read", async () => {
  for (const [n, deg] of Object.entries(NORTHS)) {
    const { image, truth } = await draw(sheet(n)), { north } = await marks(image, truth.frames.flat, []);
    if (north) northIs(north, deg, `s${n} without words`);
  }
});

// ---------------------------------------------------------------- a sheet turned by 90 degrees: both marks turn with it

/** The picture, its words and boxes turned clockwise by a quarter. */
function quarter({ image, words, flat }) {
  const { data, width: w, height: h } = image, out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (x * h + h - 1 - y) * 4);
  const box = ([x0, y0, x1, y1]) => [h - y1, x0, h - y0, x1];
  return { image: { data: out, width: h, height: w }, words: words.map((o) => ({ ...o, box: box(o.box) })), flat: box(flat) };
}
const OTHER = { left: "right", right: "left", both: "both" };
// clockwise by a quarter, half, three quarters: a house from left to right comes to run down, left or up
const TURNED = {
  1: ({ along, side }) => ({ axis: 0, along: 1 - along, side: [side].flat().map((s) => OTHER[s]) }),
  2: ({ along, side }) => ({ axis: 90, along: 1 - along, side: [side].flat().map((s) => OTHER[s]) }),
  3: ({ along, side }) => ({ axis: 0, along, side }),
};
// BH-006
for (const quarters of [1, 2, 3]) test(`a sheet turned by ${quarters * 90} degrees: the small map and north turn with it`, async () => {
  for (const n of [4, 5]) {
    const d = await draw(sheet(n));
    let t = { image: d.image, words: d.words, flat: d.truth.frames.flat };
    for (let i = 0; i < quarters; i++) t = quarter(t);
    const { map, north } = await marks(t.image, t.flat, t.words);
    mapIs(map, TURNED[quarters](MAPS[n]), `s${n} turned`);
    if (NORTHS[n] !== undefined) northIs(north, (NORTHS[n] + quarters * 90) % 360, `s${n} turned`);
    else assert.equal(north, null, `s${n} has no compass`);
    // without words the turned N is matched by its strokes
    if (NORTHS[n] !== undefined) northIs((await marks(t.image, t.flat, [])).north, (NORTHS[n] + quarters * 90) % 360, `s${n} turned, no words`);
  }
});

// ---------------------------------------------------------------- not read is acceptable, wrong is not

const rightOrNot = ({ map, north }, n, what) => {
  if (map) mapIs(map, MAPS[n], what);
  if (north) northIs(north, NORTHS[n], what);
};
// BH-006
for (const name of ["blur 1.0", "blur 1.5", "JPEG 60", "scale 0.5", "noise 20", "scale 0.6, box blur, noise 6"]) (name === "blur 1.0" || name.endsWith("noise 6") ? test : full)(`soft copy (${name}): each mark is right or not read`, async () => {
  for (const n of [1, 4]) {
    const d = await draw(sheet(n)), { image, f } = softCopy(d.image, name), at = (box) => box.map((v) => v * f);
    rightOrNot(await marks(image, at(d.truth.frames.flat), d.words.map((o) => ({ ...o, box: at(o.box) }))), n, `s${n} ${name}`);
  }
});

// BH-044
test("on the flattened photo of paper each mark is right or not read", async () => {
  const d = await draw(sheet(8)), image = flatten(d.image, d.truth.corners, 2200), { flat, others } = await findFlat(image);
  const { readMarks } = await import("../sheet/marks.js");
  rightOrNot(await readMarks(image, { flat, others, words: [] }), 1, "s8");
});

// ---------------------------------------------------------------- honest sheets without these marks

// BH-006
for (const n of [2, 3, 7, 9, 10]) test(`s${n} has no small map and no compass: its table, logo, bar and rooms are neither`, async () => {
  const { map, north, frames } = await read(sheet(n));
  assert.deepEqual({ map, north, frames: { map: frames.map, north: frames.north } }, { map: null, north: null, frames: { map: null, north: null } });
});

// BH-006
test("a sheet with a small map and no compass has no north", async () => {
  for (const n of [5, 6]) assert.equal((await read(sheet(n))).north, null, `s${n}`);
});

// BH-006
test("a sheet with a compass and no small map has no map", async () => {
  const got = await read({ ...sheet(4), map: false });
  assert.equal(got.map, null);
  northIs(got.north, 135, "s4 without its map");
});

const fill = (image, [x0, y0, x1, y1], v) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) image.data.fill(v, (y * image.width + x) * 4, (y * image.width + x) * 4 + 3); };

/** The drawn flat once more at (left, top), f times its size: a second level, with its rooms and doors. */
const second = (left, top, f) => (image, { frames: { flat: [x0, y0, x1, y1] } }) => {
  const from = image.data.slice(), w = image.width;
  for (let y = 0; y < (y1 - y0) * f; y++) for (let x = 0; x < (x1 - x0) * f; x++) {
    const o = ((y0 + Math.floor(y / f)) * w + x0 + Math.floor(x / f)) * 4;
    image.data.set(from.subarray(o, o + 4), ((top + y) * w + left + x) * 4);
  }
};
const LEVELS = [
  ["of the same size beside the flat", { ...sheet(3), size: [1600, 900] }, second(850, 120, 1)],
  ["at half the size under the table", sheet(2), second(150, 560, 0.5)],
  ["that is a bare outline with a door gap", sheet(3), (i) => { fill(i, [800, 150, 1100, 450], 20); fill(i, [814, 164, 1086, 436], 255); fill(i, [900, 436, 990, 450], 255); }],
  // three quarters of the flat's size and drawn like a small map: only its size tells them apart
  ["nearly the flat's size, a bare outline with one filled block", { ...sheet(3), size: [1600, 900] }, (i) => { fill(i, [800, 100, 1550, 600], 255); fill(i, [850, 150, 1450, 500], 20); fill(i, [854, 154, 1446, 496], 255); fill(i, [880, 180, 1030, 300], 90); }],
];
// BH-006
for (const [what, s, change] of LEVELS) test(`a second level ${what} is never read as a small map`, async () => {
  const { map, north } = await read(s, change);
  assert.deepEqual({ map, north }, { map: null, north: null });
});

/** The pixel box of a part, given in shares of the house, inside the drawn map. */
const inMap = ({ at: [x, y, w, h] }, [a, b, c, d]) => [x + 10 + a * (w - 20), y + 10 + b * (h - 20), x + 10 + c * (w - 20), y + 10 + d * (h - 20)];

// BH-006
test("a small map with no flat marked on it gives no place", async () => {
  assert.equal((await read({ ...sheet(5), map: { ...sheet(5).map, part: [0, 0, 0, 0] } })).map, null);
});

// BH-006
test("a small map with two parts marked alike gives no place: which one is the flat is not known", async () => {
  const s = sheet(5);
  assert.equal((await read(s, (i) => fill(i, inMap(s.map, [0.6, 0.05, 0.95, 0.4]), 90))).map, null);
});

// BH-006
test("a small map with an entrance in its outline is read right or not at all", async () => {
  const s = sheet(5), [x, y, w, h] = s.map.at;
  const { map } = await read(s, (i) => fill(i, [x + w / 2 - 80, y + h - 22, x + w / 2 - 40, y + h - 4], 255));
  if (map) mapIs(map, MAPS[5], "map with a gap");
});

// BH-006
test("a huge filled part beside a huge compass ring is no crash: the picture is a visitor's own", async () => {
  const R = 400, c = createCanvas(3300, 2200), p = c.getContext("2d"), x = 2500, y = 1000, a = (135 * Math.PI) / 180;
  const on = (r, turn = 0) => [x + r * Math.sin(a + turn), y - r * Math.cos(a + turn)];
  p.fillStyle = "#fff"; p.fillRect(0, 0, 3300, 2200);
  p.strokeStyle = p.fillStyle = "#000"; p.lineWidth = 4; p.beginPath(); p.arc(x, y, R, 0, 2 * Math.PI); p.stroke();
  p.beginPath(); for (const [u, v] of [on(0.9 * R), on(0.4 * R, 2.5), [x, y], on(0.4 * R, -2.5)]) p.lineTo(u, v); p.fill();
  const [u, v] = on(1.7 * R);
  p.fillRect(u - 0.45 * R, v - 0.45 * R, 0.9 * R, 0.9 * R);
  const image = { data: p.getImageData(0, 0, 3300, 2200).data, width: 3300, height: 2200 };
  assert.equal((await marks(image, [50, 50, 1400, 2100])).north, null);
});

/** draws on top of the picture */
function paint(image, draw) {
  const c = createCanvas(image.width, image.height), p = c.getContext("2d"), all = p.createImageData(image.width, image.height);
  all.data.set(image.data); p.putImageData(all, 0, 0);
  draw(p);
  image.data.set(p.getImageData(0, 0, image.width, image.height).data);
}
// s4's compass stands at (1300, 640) with north at 135 degrees
const N4 = (r, deg = 135) => [1300 + r * Math.sin((deg * Math.PI) / 180), 640 - r * Math.cos((deg * Math.PI) / 180)];
const noN = (p) => { const [x, y] = N4(68); p.fillStyle = "#fff"; p.fillRect(x - 16, y - 16, 32, 32); };

// BH-006
for (const word of ["Nord", "North"]) test(`a compass labelled ${word}, which the strokes do not match, is read from the word`, async () => {
  const { image, truth } = await draw(sheet(4)), [x, y] = N4(72), box = [x - 24, y - 10, x + 24, y + 12].map(Math.round);
  paint(image, (p) => {
    noN(p); p.fillStyle = "#000"; p.font = 'bold 20px "Sheet Sans"'; p.textAlign = "center"; p.fillText(word, x, y + 7);
    p.fillRect(x - 24, y + 6, 48, 3); // the underline joins the letters: no part of it is an N
  });
  assert.equal((await marks(image, truth.frames.flat, [])).north, null);
  northIs((await marks(image, truth.frames.flat, [{ text: word, box }])).north, 135, word);
});

// BH-006
for (const [what, r] of [["inside the ring", 20], ["too far out", 120]]) test(`an N ${what} is not the compass's N`, async () => {
  const { image, truth } = await draw(sheet(4)), [x, y] = N4(r);
  paint(image, noN);
  assert.equal((await marks(image, truth.frames.flat, [{ text: "N", box: [x - 8, y - 10, x + 8, y + 10] }])).north, null);
});

// BH-006
test("an N far larger than a compass letter is no north", async () => {
  const { image, truth } = await draw(sheet(4)), [x, y] = N4(90); // clear of the ring
  paint(image, (p) => {
    noN(p); p.strokeStyle = "#000"; p.lineWidth = 5; p.beginPath();
    for (const [u, v] of [[-20, 28], [-20, -28], [20, 28], [20, -28]]) p.lineTo(x + u, y + v);
    p.stroke();
  });
  assert.equal((await marks(image, truth.frames.flat, [])).north, null);
});

/** Copies the pixels of a box to (left, top). */
const copy = (image, [x0, y0, x1, y1], left, top) => {
  const from = image.data.slice(), w = image.width;
  for (let y = 0; y < y1 - y0; y++) image.data.set(from.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1) * 4), ((top + y) * w + left) * 4);
};
const path = (p, points) => { p.beginPath(); for (const [x, y] of points) p.lineTo(x, y); p.closePath(); p.fill(); };

// BH-006
test("a triangle on the small map is no marked flat", async () => {
  const s = sheet(5), [x0, y0, x1, y1] = inMap(s.map, [0, 0, 0.45, 0.9]);
  const { map } = await read({ ...s, map: { ...s.map, part: [0, 0, 0, 0] } }, (i) => paint(i, (p) => { p.fillStyle = "rgb(90,90,90)"; path(p, [[x0, y0], [x1, y1], [x0, y1]]); }));
  assert.equal(map, null);
});

// BH-006
test("two small maps give no place: which one is meant is not known", async () => {
  assert.equal((await read(sheet(5), (i, { frames }) => copy(i, frames.map, 1230, 700))).map, null);
});

// BH-006
test("two compasses give no north", async () => {
  assert.equal((await read(sheet(4), (i, { frames }) => copy(i, frames.north, 1218, 850))).north, null);
});

// BH-006
test("a broken ring is no compass", async () => {
  assert.equal((await read(sheet(4), (i) => fill(i, [1251, 591, 1281, 621], 255))).north, null);
});

// BH-006
test("a needle that leans to neither end gives no north", async () => {
  // a little longer towards the N, far less than a needle that points
  const { north } = await read(sheet(4), (i) => paint(i, (p) => {
    p.fillStyle = "#fff"; p.beginPath(); p.arc(1300, 640, 45, 0, 2 * Math.PI); p.fill();
    p.fillStyle = "#000"; path(p, [N4(44), N4(10, 225), N4(40, 315), N4(10, 45)]);
  }));
  assert.equal(north, null);
});

// BH-006
test("an N where the needle does not point is no north", async () => {
  const { image, truth } = await draw(sheet(4));
  paint(image, (p) => {
    noN(p); const [x, y] = N4(68, 0); p.fillStyle = "#000"; p.font = 'bold 26px "Sheet Sans"'; p.textAlign = "center"; p.fillText("N", x, y + 9);
  });
  // no words: the drawn sheet's word box still sits where the old N was
  assert.equal((await marks(image, truth.frames.flat, [])).north, null);
});

// BH-006
test("a needle pointing at a solid block is no north", async () => {
  const { image, truth } = await draw(sheet(4));
  paint(image, (p) => { noN(p); const [x, y] = N4(68); p.fillStyle = "#000"; p.fillRect(x - 9, y - 9, 18, 18); });
  assert.equal((await marks(image, truth.frames.flat, [])).north, null);
});

// ---------------------------------------------------------------- one case for each refusal

// BH-006
test("a compass inside the flat is not the sheet's compass", async () => {
  const { image } = await draw(sheet(4)), { north, frames } = await marks(image, [0, 0, image.width, image.height]);
  assert.deepEqual([north, frames.north], [null, null]);
});

// BH-006
test("without the frame of the flat nothing is read", async () => {
  const { image } = await draw(sheet(4));
  assert.deepEqual(await marks(image, null), { map: null, north: null, frames: { map: null, north: null } });
});

/** A page with one outline through the points and one filled rectangle. */
function shape(points, mark) {
  const image = page([0, 0, 0, 0], mark);
  paint(image, (p) => { p.strokeStyle = "#000"; p.lineWidth = 3; p.beginPath(); for (const q of points) p.lineTo(...q); p.closePath(); p.stroke(); });
  return image;
}
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// BH-006
for (const [what, points, mark] of [
  ["a filled part in the notch of an L, outside the house", [[1100, 300], [1300, 300], [1300, 425], [1500, 425], [1500, 550], [1100, 550]], [1380, 320, 90, 60]],
  ["an outline of thin arms that goes round little of its box", [[1100, 300], [1140, 300], [1140, 460], [1500, 460], [1500, 500], [1100, 500]], [1150, 468, 80, 24]],
  ["an outline too thin to be a house", box(1100, 300, 300, 26), [1110, 302, 60, 14]],
  ["a filled part in the middle of the house, on neither side", box(1100, 300, 300, 150), [1120, 355, 80, 40]],
]) test(`no place is read from ${what}`, async () => {
  assert.equal((await marks(shape(points, mark), [50, 50, 900, 1000])).map, null);
});

/** The N of s4 replaced by strokes through the points, given from the place of the N. */
const letterOf = (points) => (p) => {
  const [x, y] = N4(75);
  noN(p); p.strokeStyle = "#000"; p.lineWidth = 4; p.beginPath();
  for (const [u, v] of points) p.lineTo(x + u, y + v);
  p.stroke();
};
// BH-006
for (const [what, points] of [
  ["a narrow N", [[-8, 18], [-8, -18], [8, 18], [8, -18]]],
  ["an N with a bar over it", [[-11, 14], [-11, -14], [11, 14], [11, -14], [-11, -14]]],
  ["an N with a bar under it", [[-11, 14], [-11, -14], [11, 14], [11, -14], [11, 14], [-11, 14]]],
]) test(`${what} is not read as the compass's N`, async () => {
  const { image, truth } = await draw(sheet(4));
  paint(image, letterOf(points));
  assert.equal((await marks(image, truth.frames.flat, [])).north, null);
});

// BH-006
for (const text of ["WOHNEN", "Nordweg"]) test(`the word ${text} by the ring is no N`, async () => {
  const { image, truth } = await draw(sheet(4)), [x, y] = N4(72);
  paint(image, noN);
  assert.equal((await marks(image, truth.frames.flat, [{ text, box: [x - 8, y - 10, x + 8, y + 10] }])).north, null);
});

/** A page with a ring of radii rx, ry at (1300, 640), a needle of length r pointing at deg, and the word box of an N at 1.5 r. */
function ring(rx, ry, deg, r = rx, wide = 0.3, line = 2) {
  const c = createCanvas(1600, 1100), p = c.getContext("2d"), a = (deg * Math.PI) / 180;
  const on = (far, turn = 0) => [1300 + far * Math.sin(a + turn), 640 - far * Math.cos(a + turn)];
  p.fillStyle = "#fff"; p.fillRect(0, 0, 1600, 1100);
  p.strokeStyle = p.fillStyle = "#000"; p.lineWidth = line; p.beginPath(); p.ellipse(1300, 640, rx, ry, 0, 0, 2 * Math.PI); p.stroke();
  // a stubby needle is a short one too: at this size a long one leans too little
  if (r) path(p, [on((wide > 0.3 ? 0.6 : 0.85) * r), on(wide * r, Math.PI / 2), on(wide * r, -Math.PI / 2)]);
  const [x, y] = on(1.5 * rx), words = [{ text: "N", box: [x - 4, y - 5, x + 4, y + 5] }];
  return [{ data: p.getImageData(0, 0, 1600, 1100).data, width: 1600, height: 1100 }, words];
}
// BH-006
for (const [what, ...shapeOf] of [
  ["too small to be a compass", 9, 9, 135, 9, 0.45, 1.5],
  ["that is an oval", 54, 47, 135],
  // nothing to lean: the angle of no needle would be straight down, where the N stands
  ["with nothing in it", 45, 45, 180, 0],
]) test(`a ring ${what} gives no north`, async () => {
  const [image, words] = ring(...shapeOf);
  assert.equal((await marks(image, [50, 50, 900, 1000], words)).north, null);
});

// BH-006
test("an N lower than 8 pixels is too small to tell from a blot", async () => {
  const [image] = ring(45, 45, 50, 45, 0.25, 4);
  paint(image, (p) => {
    p.translate(1300, 640); p.rotate((50 * Math.PI) / 180); p.translate(0, -70);
    p.strokeStyle = "#000"; p.lineWidth = 1; p.beginPath();
    for (const q of [[-3.5, 3.5], [-3.5, -3.5], [3.5, 3.5], [3.5, -3.5]]) p.lineTo(...q);
    p.stroke();
  });
  assert.equal((await marks(image, [50, 50, 900, 1000], [])).north, null);
});

// ---------------------------------------------------------------- as today

// BH-006
test("as today: the marks are no rooms and no second level, the flat keeps its rooms", async () => {
  for (const n of [1, 4, 5]) {
    const { image, truth } = await draw(sheet(n)), flat = toFlatTwice(image, truth.rooms.reduce((sum, r) => sum + r.m2, 0));
    assert.ok(flat && !flat.levels, `s${n}: ${flat ? "levels" : "no flat"}`);
    assert.equal(flat.rooms.length, truth.rooms.length, `s${n}`);
  }
});

// BH-006
test("reading the marks leaves the picture as it was", async () => {
  const { image, truth, words } = await draw(sheet(1)), before = Buffer.from(image.data).toString("base64");
  await marks(image, truth.frames.flat, words);
  assert.ok(Buffer.from(image.data).toString("base64") === before, "the picture was changed");
});

// ---------------------------------------------------------------- the checker's cases

/** 30 px of dark in the upper right of the drawn map of s5: a stair or a lift. */
const block = (image, { frames: { map: [, y0, x1] } }) => fill(image, [x1 - 70, y0 + 30, x1 - 40, y0 + 60], 20);
// BH-006
for (const [what, rgb] of [["yellow", [255, 215, 0]], ["pale yellow", [255, 255, 150]], ["grey", [200, 200, 200]], ["orange", [250, 170, 60]], ["green", [140, 220, 140]]]) {
  test(`a flat highlighted in ${what} beside a dark block is never placed at the block`, async () => {
    const { image, truth } = await draw(sheet(5));
    recolour(rgb)(image, truth);
    block(image, truth);
    const { map } = await marks(image, truth.frames.flat);
    if (map) mapIs(map, MAPS[5], what);
  });
}

// BH-006
for (const deg of [0, 45, 90, 135, 180, 270]) test(`with the words of the real OCR, north at ${deg} degrees is read`, async () => {
  const { loadOcr } = await import("../sheet/ocr.js"), reader = await loadOcr();
  try {
    const { image, truth } = await draw({ ...sheet(4), compass: { deg, at: [1300, 640] } });
    northIs((await marks(image, truth.frames.flat, await reader.ocr(image))).north, deg, `${deg}`);
  } finally {
    await reader.close();
  }
});

// BH-006
for (const letter of ["H", "M", "S", "Z"]) test(`a ring and needle pointing at a ${letter} is no north`, async () => {
  const { image, truth } = await draw(sheet(4)), [x0, y0, x1, y1] = truth.frames.north, at = [(x0 + x1) / 2, (y0 + y1) / 2];
  const a = (135 * Math.PI) / 180, c = createCanvas(40, 40).getContext("2d"), nx = at[0] + 68 * Math.sin(a), ny = at[1] - 68 * Math.cos(a);
  c.fillStyle = "#fff"; c.fillRect(0, 0, 40, 40);
  c.fillStyle = "#000"; c.font = "bold 26px sans-serif"; c.textAlign = "center"; c.fillText(letter, 20, 29);
  const glyph = c.getImageData(0, 0, 40, 40).data;
  for (let y = 0; y < 40; y++) image.data.set(glyph.subarray(y * 160, y * 160 + 160), ((Math.round(ny) - 20 + y) * image.width + Math.round(nx) - 20) * 4);
  assert.equal((await marks(image, truth.frames.flat)).north, null);
});

/** One rectangular house with one rectangular marked part, turned by deg on an empty page beside a flat. */
function slanted(deg) {
  const c = createCanvas(1200, 700), p = c.getContext("2d");
  p.fillStyle = "#fff"; p.fillRect(0, 0, 1200, 700);
  p.translate(850, 350); p.rotate((deg * Math.PI) / 180);
  p.strokeStyle = "#000"; p.lineWidth = 3; p.strokeRect(-150, -60, 300, 120);
  p.fillStyle = "rgb(90,90,90)"; p.fillRect(-135, -48, 90, 50);
  return { data: p.getImageData(0, 0, 1200, 700).data, width: 1200, height: 700 };
}
// BH-006
for (const deg of [8, 15, 20, 30, 45, 60, 120]) test(`a house drawn at ${deg} degrees on the small map is read`, async () => {
  // past 90 degrees the long side is read the other way round
  const want = deg < 90 ? { axis: 90 + deg, along: 0.2, side: "left" } : { axis: deg - 90, along: 0.8, side: "right" };
  mapIs((await marks(slanted(deg), [20, 20, 500, 680])).map, want, `${deg}`);
});
