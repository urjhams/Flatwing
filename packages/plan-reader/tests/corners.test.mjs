import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { flatten, toCorners } from "../flatten.js";
import { CORNERS, backing, clamp, findSheet, fit, inset, isSheet, keyStep, leastSide, lensPlace, lensSource, moveCorner, pullIn, snap, toPicture, toScreen, unplaced } from "../ui/corner_math.js";
import { fromCamera, isPlan, isShaded, joined, readPicture, stillOut, total, twoLevels, without } from "../ui/plan_math.js";

const W = 1500, H = 2000, SHEET = [[260, 420], [1230, 350], [1360, 1500], [130, 1620]];
const near = (a, b, d = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= d, `${a} against ${b}`));
const plan = readPng(new URL("../fixtures/own_with_bar.png", import.meta.url));
const scan = toFlat(plan, 80);

test("a point goes to the screen and back at every container size", () => {
  for (const [bw, bh] of [[302, 403], [334, 900], [742, 672], [120, 1000]]) {
    const v = fit(W, H, bw, bh);
    assert.ok(v.w <= bw + 1e-9 && v.h <= bh + 1e-9 && (Math.abs(v.w - bw) < 1e-9 || Math.abs(v.h - bh) < 1e-9));
    near([v.x * 2 + v.w, v.y * 2 + v.h], [bw, bh]);
    for (const p of [[0, 0], [W, H], [731.5, 12]]) near(toPicture(v, toScreen(v, p)), p);
  }
  near(toScreen(fit(1000, 500, 300, 300), [500, 250]), [150, 150]);
});

test("the pixel ratio changes the canvas, not where a finger points", () => {
  for (const dpr of [1, 1.5, 2, 3]) {
    const v = fit(W, H, 302, 800), [cw, ch] = backing(v.w, v.h, dpr);
    assert.ok(Math.abs(cw - v.w * dpr) <= 0.5 && Math.abs(ch - v.h * dpr) <= 0.5);
    near([(toScreen(v, SHEET[2])[0] / v.w) * cw], [(SHEET[2][0] / W) * cw]);
  }
  assert.deepEqual(backing(0.2, 0.2, 1), [1, 1]);
});

test("the magnifier shows the corner in its middle at three times the size", () => {
  const v = fit(W, H, 300, 400), s = lensSource(v, [260, 420], 136, 3);
  near([s.x + s.side / 2, s.y + s.side / 2], [260, 420]);
  near([136 / s.side], [3 * v.scale]);
});

test("a corner stays on the picture", () => {
  assert.deepEqual(clamp([-5, 2300], W, H), [0, H - 1]);
  assert.deepEqual(clamp([W, -1], W, H), [W - 1, 0]);
  assert.deepEqual(clamp([10.5, 20], W, H), [10.5, 20]);
  assert.deepEqual(moveCorner(SHEET, 0, [-90, -90], W, H), { corners: [[0, 0], ...SHEET.slice(1)], ok: true });
});

test("a sheet is convex, in order and not tiny", () => {
  assert.ok(isSheet(SHEET, W, H));
  assert.ok(isSheet(inset(W, H), W, H));
  assert.equal(moveCorner(SHEET, 0, [1400, 1700], W, H).ok, false, "crossed");
  assert.equal(moveCorner(SHEET, 2, [500, 800], W, H).ok, false, "a dent");
  assert.equal(moveCorner(SHEET, 2, [690, 990], W, H).ok, false, "almost a triangle");
  assert.equal(moveCorner(SHEET, 1, [300, 420], W, H).ok, false, "two corners on each other");
  assert.equal(isSheet([...SHEET].reverse(), W, H), false, "seen from behind");
  const s = leastSide(W, H), square = (a) => [[100, 100], [100 + a, 100], [100 + a, 100 + a], [100, 100 + a]];
  assert.ok(isSheet(square(s + 1), W, H));
  assert.equal(isSheet(square(s - 1), W, H), false);
});

test("a refused move leaves the old corners as they were", () => {
  const before = structuredClone(SHEET);
  moveCorner(SHEET, 0, [1400, 1700], W, H);
  assert.deepEqual(SHEET, before);
});

test("the magnifier is above the finger, and below it near the top edge", () => {
  const room = { left: 6, right: 384, top: 6 }, size = 136;
  const up = lensPlace([200, 500], size, room);
  assert.equal(up.below, false);
  assert.ok(up.y + size / 2 < 500);
  const down = lensPlace([200, 60], size, room);
  assert.equal(down.below, true);
  assert.ok(down.y - size / 2 > 60 + 44, "clear of the finger");
  const edge = 6 + size + 34;
  assert.equal(lensPlace([200, edge], size, room).below, false);
  assert.equal(lensPlace([200, edge - 1], size, room).below, true);
  assert.equal(lensPlace([10, 500], size, room).x, 6 + size / 2);
  assert.equal(lensPlace([389, 500], size, room).x, 384 - size / 2);
});

test("arrow keys move by 1, with Shift by 10", () => {
  assert.deepEqual(keyStep("ArrowLeft"), [-1, 0]);
  assert.deepEqual(keyStep("ArrowDown"), [0, 1]);
  assert.deepEqual(keyStep("ArrowUp", true).map((v) => v + 0), [0, -10]);
  assert.deepEqual(keyStep("ArrowRight", true), [10, 0]);
  assert.equal(keyStep("Tab"), null);
});

test("the corners are in the order flatten() wants", () => {
  assert.deepEqual(CORNERS, ["Top left corner", "Top right corner", "Bottom right corner", "Bottom left corner"]);
  // each quarter of the picture has its own grey, so a wrong order shows
  const w = 100, h = 100, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.fill([10, 80, 230, 160][i % w < 50 ? (i < 5000 ? 0 : 3) : i < 5000 ? 1 : 2], i * 4, i * 4 + 4);
  const flat = flatten({ data, width: w, height: h }, inset(w, h), 100), at = (x, y) => flat.data[(Math.floor(y * flat.height) * flat.width + Math.floor(x * flat.width)) * 4];
  assert.deepEqual([at(0.2, 0.2), at(0.8, 0.2), at(0.8, 0.8), at(0.2, 0.8)], [10, 80, 230, 160]);
});

test("a sheet on a darker desk is found, a scan is left alone", () => {
  const w = 300, h = 400, c = SHEET.map((p) => p.map((v) => v / 5)), data = new Uint8ClampedArray(w * h * 4);
  const inside = (x, y) => c.every((p, i) => { const q = c[(i + 1) % 4]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= 0; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.fill((inside(x, y) ? ((x >> 3) % 9 || (y >> 3) % 9 === 0 ? 250 : 20) : 128) * (0.75 + (0.25 * x) / w), (y * w + x) * 4, (y * w + x) * 4 + 4);
  findSheet({ data, width: w, height: h }).forEach((p, i) => near(p, c[i], 3));
  assert.equal(findSheet(plan), null);
  assert.equal(findSheet({ data: new Uint8ClampedArray(400).fill(255), width: 10, height: 10 }), null);
});

test("only a JPEG with an exposure time comes from a camera", () => {
  const jpeg = (tag) => { // SOI, APP1 with one entry that points to the Exif part, and one tag in there
    const b = new Uint8Array(60), v = new DataView(b.buffer);
    v.setUint32(0, 0xffd8ffe1); v.setUint16(4, 54); v.setUint32(6, 0x45786966); v.setUint32(12, 0x4d4d002a); v.setUint32(16, 8);
    v.setUint16(20, 1); v.setUint16(22, 0x8769); v.setUint32(30, 26);
    v.setUint16(38, 1); v.setUint16(40, tag);
    return b.buffer;
  };
  assert.equal(fromCamera(jpeg(0x829a)), true);
  assert.equal(fromCamera(jpeg(0xa002)), false);
  assert.equal(fromCamera(jpeg(0x829a).slice(0, 25)), false);
  assert.equal(fromCamera(new ArrayBuffer(0)), false);
});

test("a camera is recognised by either byte order, by exposure time or aperture alone", () => {
  const jpeg = (tag, le) => {
    const b = new Uint8Array(60), v = new DataView(b.buffer);
    // the JPEG around it is always big-endian, only the part from byte 12 on follows the camera
    v.setUint32(0, 0xffd8ffe1); v.setUint16(4, 54); v.setUint32(6, 0x45786966); v.setUint16(12, le ? 0x4949 : 0x4d4d); v.setUint16(14, 42, le); v.setUint32(16, 8, le);
    v.setUint16(20, 1, le); v.setUint16(22, 0x8769, le); v.setUint32(30, 26, le);
    v.setUint16(38, 1, le); v.setUint16(40, tag, le);
    return b.buffer;
  };
  for (const le of [false, true]) {
    assert.equal(fromCamera(jpeg(0x829a, le)), true, `exposure time, little-endian ${le}`);
    assert.equal(fromCamera(jpeg(0x829d, le)), true, `aperture, little-endian ${le}`);
    assert.equal(fromCamera(jpeg(0xa002, le)), false, `neither, little-endian ${le}`);
  }
});

test("a stairwell tapped away: a bar keeps the other rooms, a listed size is shared among them", () => {
  const id = scan.rooms[1].id, rest = scan.rooms.filter((r) => r.id !== id), bar = without(scan, new Set([id]));
  assert.deepEqual(bar.rooms.map((r) => r.m2), rest.map((r) => r.m2));
  assert.equal(total(bar.rooms), total(rest));
  assert.ok(bar.open.every((o) => !o.rooms.includes(id)));
  const sized = { ...scan, scale: "size" }, less = without(sized, new Set([id]));
  assert.ok(Math.abs(total(less.rooms) - total(scan.rooms)) < 0.3);
  assert.ok(less.w > scan.w && less.px.ppm < scan.px.ppm);
  assert.equal(without(sized, new Set()), sized);
});

test("the same picture read with another size: a room tapped away stays away, whatever its number is now", () => {
  const stairs = readPng(new URL("../fixtures/plans/4-stairwell.png", import.meta.url)), read = (size) => readPicture(stairs, { kind: "scan", size }).flat;
  const before = read(45), after = read(60), at = (flat, id) => flat.rooms.findIndex((r) => r.id === id), id = before.rooms[3].id;
  assert.deepEqual([before.scale, after.scale], ["size", "bar"], "the metres change, the picture does not");
  const out = stillOut(before, new Set([id]), after);
  assert.deepEqual([...out].map((v) => at(after, v)), [3]);
  assert.equal(without(after, out).rooms.length, after.rooms.length - 1);
  // the reader gives its numbers anew each time
  const other = { ...after, rooms: after.rooms.map((r) => ({ ...r, id: 20 - r.id })) };
  assert.deepEqual([...stillOut(before, new Set([id]), other)], [other.rooms[3].id]);
  assert.deepEqual([...stillOut(before, new Set(), after)], [], "nothing was left out");
});

test("a room that the new size cut or ran together stays out when most of it was left out", () => {
  const flat = (ppm, ...rooms) => ({ px: { ppm, cx: 100, cy: 50 }, rooms: rooms.map(([id, ...floor]) => ({ id, floor })) });
  const whole = flat(10, [1, [0, 0, 4, 4]], [2, [4, 0, 10, 4]]), cut = flat(20, [1, [0, 0, 1, 2]], [2, [1, 0, 2, 2]], [3, [2, 0, 5, 2]]);
  assert.deepEqual([...stillOut(whole, new Set([1]), cut)], [1, 2], "both parts");
  const three = flat(10, [1, [0, 0, 4, 4]], [2, [4, 0, 10, 4]], [3, [10, 0, 20, 4]]), run = flat(20, [7, [0, 0, 5, 2]], [8, [5, 0, 10, 2]]);
  assert.deepEqual([...stillOut(three, new Set([1]), run)], [], "the smaller part of a room");
  assert.deepEqual([...stillOut(three, new Set([2]), run)], [7], "the larger part of a room");
  assert.deepEqual([...stillOut(three, new Set([2, 3]), run)], [], "one room always counts, so none stays out when it would be all of them");
});

test("two drawings in one picture are two levels, beside or below each other, also when they stand in line", () => {
  assert.equal(twoLevels(scan, plan), false);
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url)), { width: w, height: h } = one;
  assert.equal(twoLevels(toFlat(one, 72), one), false);
  for (const [nx, ny] of [[2, 1], [1, 2]]) {
    const two = { width: w * nx, height: h * ny, data: new Uint8ClampedArray(w * h * 8) };
    for (let y = 0; y < h * ny; y++) for (let x = 0; x < w * nx; x++) for (let k = 0; k < 4; k++) two.data[(y * w * nx + x) * 4 + k] = one.data[((y % h) * w + (x % w)) * 4 + k];
    assert.equal(twoLevels(toFlat(two, 144), two), true);
    assert.deepEqual(readPicture(two, { kind: "scan", size: 144 }), { no: "levels" });
  }
});

/** The picture turned by `deg` around its middle, on white paper. The reader finds that turn and takes it back. */
function turned({ data: from, width: w, height: h }, deg) {
  const c = Math.cos((deg * Math.PI) / 180), n = Math.sin((deg * Math.PI) / 180), data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x - w / 2, b = y - h / 2, u = Math.round(a * c + b * n + w / 2), v = Math.round(b * c - a * n + h / 2);
    if (u >= 0 && v >= 0 && u < w && v < h) for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = from[(v * w + u) * 4 + k];
  }
  return { data, width: w, height: h };
}

test("two levels are seen on a scan that lies 4 degrees askew, and one level stays one", () => {
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url)), { width: w, height: h } = one, data = new Uint8ClampedArray(w * h * 8);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 2; x++) for (let k = 0; k < 4; k++) data[(y * w * 2 + x) * 4 + k] = one.data[(y * w + (x % w)) * 4 + k];
  for (const [image, size, want] of [[{ data, width: w * 2, height: h }, 144, true], [one, 72, false]]) {
    const askew = turned(image, 4), flat = toFlat(askew, size);
    assert.equal(flat.turn, 4);
    assert.equal(twoLevels(flat, askew), want);
  }
});

/** Two blocks of 5 m at 40 pixels a metre with `gap` metres of paper between them. The right one has `share` of the rooms. */
function blocks({ gap, share = 0.5, thick = 0.2, across = 0 }) {
  const ppm = 40, W = 10 + gap, w = Math.round(W * ppm) + 40, h = 5 * ppm + 40, data = new Uint8ClampedArray(w * h * 4).fill(255);
  const outline = (x) => [[x, 0, x + 5, thick], [x, 5 - thick, x + 5, 5], [x, 0, x + thick, 5], [x + 5 - thick, 0, x + 5, 5]];
  const walls = [...outline(0), ...outline(5 + gap), ...(across ? [[0, 2.5 - across / 2, W, 2.5 + across / 2]] : [])];
  for (const r of walls) { const [x0, y0, x1, y1] = r.map((v) => Math.round(v * ppm) + 20); for (let y = y0; y < y1; y++) data.fill(20, (y * w + x0) * 4, (y * w + x1) * 4); }
  const room = (id, x, m2) => ({ id, m2, at: [x, 1.2] });
  return [{ px: { ppm, cx: 20, cy: 20 }, walls, rooms: [room(1, 2.5, 100 * (1 - share)), room(2, 7.5 + gap, 100 * share)] }, { data, width: w, height: h }];
}

test("a strip of bare paper parts two levels only when it is wide and has enough rooms on both sides", () => {
  assert.equal(twoLevels(...blocks({ gap: 0.5 })), true);
  assert.equal(twoLevels(...blocks({ gap: 0.15 })), false, "a narrow strip");
  assert.equal(twoLevels(...blocks({ gap: 0.35 })), true, "just wide enough");
  assert.equal(twoLevels(...blocks({ gap: 0.5, share: 0.15 })), false, "one small room beside the flat");
  assert.equal(twoLevels(...blocks({ gap: 0.5, share: 0.25 })), true, "more than a fifth of the rooms");
});

test("a thick wall right through a flat is ink and no strip of bare paper", () => {
  const [flat, image] = blocks({ gap: 0.5, across: 0.5 });
  // rooms above and below that wall, so that it would part them if it counted as paper
  flat.rooms = [{ id: 1, m2: 50, at: [5, 1.2] }, { id: 2, m2: 50, at: [5, 3.8] }];
  assert.equal(twoLevels(flat, image), false);
});

test("patches in a photo of something else are no plan", () => {
  assert.ok(isPlan(scan));
  assert.equal(isPlan({ ...scan, rooms: scan.rooms.slice(-1) }), false, "hardly any floor");
  assert.equal(isPlan({ ...scan, walls: Array(6).fill(scan.walls).flat() }), false, "mostly wall");
  assert.equal(isPlan({ ...scan, rooms: scan.rooms.map((r) => ({ ...r, floor: Array(4).fill([0, 0, 2, 2]) })) }), false, "ragged rooms");
  // a dark thing with three light spots, which the reader takes for rooms
  const w = 600, data = new Uint8ClampedArray(w * w * 4).fill(255), spot = (x, y) => [100, 260, 420].some((s) => x >= s && x < s + 90 && y >= 250 && y < 340);
  for (let y = 40; y < 560; y++) for (let x = 40; x < 560; x++) if (!spot(x, y)) data.fill(20, (y * w + x) * 4, (y * w + x) * 4 + 3);
  const thing = { data, width: w, height: w };
  assert.ok(toFlat(thing, 60).rooms.length > 0);
  assert.deepEqual(readPicture(thing, { kind: "scan", size: 60 }), { no: "plan" });
});

/** A photo of the plan with its sheet at `quad`, on a desk of one grey, darker to the left by `shade`, with grain. */
function photo(quad, { w = 1000, h = 1333, desk = 128, shade = 0.28, noise = 12 } = {}) {
  const [a, b, c, d, e, f, g, k] = toCorners(plan.width, plan.height, quad), data = new Uint8ClampedArray(w * h * 4);
  const back = [e - f * k, c * k - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * k - e * g, b * g - a * k, a * e - b * d];
  let s = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    s = (s * 16807) % 2147483647;
    const z = back[6] * x + back[7] * y + back[8], u = Math.round((back[0] * x + back[1] * y + back[2]) / z), v = Math.round((back[3] * x + back[4] * y + back[5]) / z);
    const on = u >= 0 && v >= 0 && u < plan.width && v < plan.height, grey = (on ? plan.data[(v * plan.width + u) * 4] : desk) * (1 - shade + (shade * x) / w) + (s / 2147483647 - 0.5) * noise;
    data.fill(grey, (y * w + x) * 4, (y * w + x) * 4 + 3); data[(y * w + x) * 4 + 3] = 255;
  }
  return { data, width: w, height: h };
}
const LAID = [[173, 280], [820, 233], [907, 1000], [87, 1080]];

test("corners on the placeholder count as not placed until each one is moved", () => {
  const start = inset(W, H);
  assert.deepEqual(unplaced(start, start), [true, true, true, true]);
  let now = start;
  for (let i = 0; i < 4; i++) {
    now = moveCorner(now, i, [now[i][0] + 1, now[i][1]], W, H).corners;
    assert.equal(unplaced(now, start).filter(Boolean).length, 3 - i);
  }
});

test("the corners go in by the same share of the sheet on every side, also at a slant", () => {
  near(pullIn([[0, 0], [100, 0], [100, 200], [0, 200]], 0.01).flat(), [1, 2, 99, 2, 99, 198, 1, 198]);
  const [a, b, c, d, e, f, g, k] = toCorners(1, 1, SHEET), z = g * 0.01 + k * 0.01 + 1;
  near(pullIn(SHEET, 0.01)[0], [(a * 0.01 + b * 0.01 + c) / z, (d * 0.01 + e * 0.01 + f) / z]);
  assert.ok(isSheet(pullIn(SHEET), W, H));
});

test("a photo gives the five rooms, also when the corners are a few pixels off", () => {
  const image = photo(LAID);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (const off of [0, 2, 2, 5, 5, 5]) {
    const { flat } = readPicture(image, { kind: "photo", corners: LAID.map((p) => p.map((v) => v + r() * off)) });
    assert.equal(flat.rooms.length, 5, flat.rooms.map((q) => q.m2).join());
    assert.ok(Math.abs(total(flat.rooms) / total(scan.rooms) - 1) < 0.05, String(total(flat.rooms)));
    const ids = new Set(flat.rooms.map((q) => q.id));
    assert.ok(flat.open.every((o) => o.rooms.every((id) => ids.has(id))));
  }
  assert.deepEqual(readPicture(image, { kind: "photo", corners: [LAID[0], LAID[2], LAID[1], LAID[3]] }), { no: "corners" });
});

test("a clean plan is not joined, and a wide opening between two wall ends stays", () => {
  assert.equal(joined(scan, plan), scan);
  const paper = { data: new Uint8ClampedArray(420 * 220 * 4).fill(255), width: 420, height: 220 };
  const room = (id, x) => ({ id, name: null, m2: 16, at: [x + 2, 2], floor: [[x, 0, x + 4, 4]], sides: [] });
  const two = (ends) => ({ scale: "bar", w: 8, d: 4, px: { ppm: 50, cx: 0, cy: 0 }, rooms: [room(1, 0), room(2, 4.2)], walls: [[0, -0.3, 8.2, 0], [0, 4, 8.2, 4.3], ...ends], open: [{ axis: 1, kind: "door", side: null, r: [4, ends.length ? 1 : 0, 4.2, ends.length ? 3 : 4], rooms: [1, 2] }] });
  assert.equal(joined(two([[4, 0, 4.2, 1], [4, 3, 4.2, 4]]), paper).rooms.length, 2);
  const one = joined(two([]), paper);
  assert.deepEqual([one.rooms.length, one.rooms[0].m2, one.open.length], [1, 32.8, 0]);
  const strip = joined({ ...two([]), rooms: [room(1, 0)], walls: [[0, -0.3, 8.2, 0], [0, 4, 8.2, 4.3], [4.2, 0, 4.4, 4]], open: [{ axis: 1, kind: "door", side: null, r: [4, 0, 4.2, 4], rooms: [1] }] }, paper);
  assert.deepEqual([strip.rooms[0].m2, strip.open.length], [16.8, 0], "a strip along a wall goes back to its room");
  const sized = joined({ ...two([]), scale: "size" }, paper);
  assert.ok(Math.abs(total(sized.rooms) - 32) < 0.11, "a listed size stays the sum");
  // the reader lost the wall, but its ink is there: two rooms
  const inked = { ...paper, data: paper.data.slice() };
  for (let y = 0; y < 150; y++) inked.data.fill(20, (y * 420 + 200) * 4, (y * 420 + 210) * 4);
  assert.equal(joined(two([]), inked).rooms.length, 2);
  // the same on a scan that lies askew: the ink is looked for where it is in the picture, here far from its middle
  const large = { data: new Uint8ClampedArray(800 * 800 * 4).fill(255), width: 800, height: 800 }, drawn = { ...large, data: large.data.slice() };
  for (let y = 100; y < 250; y++) drawn.data.fill(20, (y * 800 + 300) * 4, (y * 800 + 310) * 4);
  const askew = { ...two([]), turn: 5, px: { ppm: 50, cx: 100, cy: 100 } };
  assert.equal(joined(askew, turned(drawn, 5)).rooms.length, 2);
  assert.equal(joined(askew, turned(large, 5)).rooms.length, 1);
  // open paper with no wall on its other side is not a strip of the room
  const wide = joined({ ...two([]), rooms: [room(1, 0)], open: [{ axis: 1, kind: "door", side: null, r: [4, 0, 4.2, 4], rooms: [1] }] }, paper);
  assert.equal(wide.rooms[0].m2, 16);
});

test("a photo is noticed by its light, a scan is not", () => {
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url));
  for (const image of [plan, one]) assert.equal(isShaded(image), false);
  // coloured rooms are no shade
  const tinted = { ...plan, data: plan.data.slice() };
  for (let y = 110; y < 375; y++) for (let x = 90; x < 445; x++) tinted.data[(y * plan.width + x) * 4 + 2] *= 0.7;
  assert.equal(isShaded(tinted), false);
  assert.equal(isShaded(photo(LAID, { desk: 225 })), true);
  // the limit: a sheet that gets a little darker to the left
  const dim = (by) => { const data = plan.data.slice(); for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] *= 1 - by + (by * ((i >> 2) % plan.width)) / plan.width; return { ...plan, data }; };
  assert.equal(isShaded(dim(0.025)), false, "2.5 percent, just below");
  assert.equal(isShaded(dim(0.03)), true, "3 percent, just above");
});

// The owner's five drawings and fifteen photos, read by the function that the page calls, against the bare reader.
const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const plans = json("plans/truth.json");
/** Share of the area whose rooms were found, as in photos.test.mjs. */
const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };
const sheets = json("photos/photos.json"), picture = (name) => jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true });
const photos = Object.entries(sheets).map(([name, p]) => {
  const { rooms, size } = plans[p.plan], image = picture(name);
  const bare = toFlat(flatten(image, p.corners), size), got = readPicture(image, { kind: "photo", corners: p.corners, size });
  // the drawing of the flat with a stairwell has one room more than the flat
  return { name, no: got.no, most: rooms.length + (p.plan === "4-stairwell"), rooms: got.flat?.rooms.length, bare: share(rooms, bare), step: share(rooms, got.flat), asScan: readPicture(image, { kind: "scan", size }).no };
});
const say = JSON.stringify(photos, null, 1);

for (const [name, { rooms, size }] of Object.entries(plans)) test(`the plan step reads drawing ${name} and refuses nothing`, () => {
  const image = readPng(at(`plans/${name}.png`)), bare = toFlat(image, size), got = readPicture(image, { kind: "scan", size });
  assert.equal(got.no, undefined);
  assert.equal(got.flat.rooms.length, bare.rooms.length);
  assert.ok(share(rooms, got.flat) > 0.999);
  assert.equal(findSheet(image), null, "no desk around it");
});

test("the plan step reads no photo worse than the bare reader, and all 15 reach 75 percent", () => {
  assert.equal(photos.length, 15);
  for (const p of photos) assert.ok(!p.no && p.step >= p.bare - 1e-9 && p.step >= 0.75, say);
});

test("no photo has a room cut in two or run together with the next", () => {
  for (const p of photos) assert.equal(p.rooms, p.most, say);
});

test("a photo is not read as if it were a scan", () => {
  for (const p of photos) assert.ok(p.asScan === "photo" || p.asScan === "plan", say);
});

test("a plan without a bar and without a size asks for the size", () => {
  assert.deepEqual(readPicture(readPng(at("plans/5-no-bar.png")), { kind: "scan" }), { no: "size" });
});

// Fingers are not exact. On a phone of 390 pixels these photos are 302 wide, so 6 pixels there are 24 in the photo.
const OUT = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const off = (corners, css) => {
  const k = (css * 1200) / 302 / Math.SQRT2, by = (f) => corners.map((p, i) => { const [x, y] = f(OUT[i], i); return [p[0] + x * k, p[1] + y * k]; });
  return [by((v) => v), by(([x, y]) => [-x, -y]), by(() => [1, -1]), by(([x, y], i) => (i % 2 ? [-x, -y] : [x, y])), by(([x, y], i) => (i % 2 ? [x, y] : [-x, -y]))];
};

test("corners that are 6 pixels off on a phone go to the edge of the paper", () => {
  for (const [name, { corners }] of Object.entries(sheets)) {
    const image = picture(name), right = snap(image, corners);
    right.forEach((p, i) => near(p, corners[i], 19));
    for (const css of [3, 6]) for (const c of off(corners, css)) snap(image, c).forEach((p, i) => near(p, right[i], 3));
  }
});

test("where no edge of paper is near, the corners stay where the person put them", () => {
  const image = { data: new Uint8ClampedArray(W * H * 4).fill(200), width: W, height: H };
  assert.deepEqual(snap(image, SHEET), SHEET);
  const crossed = [SHEET[0], SHEET[2], SHEET[1], SHEET[3]];
  assert.deepEqual(snap(photo(LAID), crossed), crossed);
});

test("the rooms are right with every corner 6 pixels off on a phone", () => {
  for (const name of ["2-studio-screen", "4-stairwell-curl", "5-no-bar-fold"]) {
    const image = picture(name), { rooms, size } = plans[sheets[name].plan];
    for (const corners of off(sheets[name].corners, 6)) {
      const { no, flat } = readPicture(image, { kind: "photo", corners, size });
      assert.equal(no, undefined, name);
      assert.equal(flat.rooms.length, photos.find((p) => p.name === name).most, name);
      assert.ok(share(rooms, flat) >= 0.75, name + " " + flat.rooms.map((r) => r.m2).join());
      assert.equal(flat.scale, name.startsWith("5") ? "size" : "bar", name);
    }
  }
});

test("a sheet is found where it lies or not at all, also with a fold and a shadow", () => {
  let found = 0;
  for (const [name, { corners }] of Object.entries(sheets)) {
    const big = picture(name), w = big.width >> 2, h = big.height >> 2, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 16; k++) s += big.data[((y * 4 + (k >> 2)) * big.width + x * 4 + (k & 3)) * 4 + c];
      data[(y * w + x) * 4 + c] = s / 16;
    }
    const c = findSheet({ data, width: w, height: h });
    if (!c) continue;
    found++;
    c.forEach((p, i) => assert.ok(Math.hypot(p[0] * 4 - corners[i][0], p[1] * 4 - corners[i][1]) < 40, `${name} ${c}`));
  }
  assert.ok(found >= 10, String(found));
});
