// Floor plan order, lane A2-thin: two room names inside one found room.
//   "Two room names inside one found room mean that a thin wall was missed. Look again for a thin wall between them. If
//    none is found, show one room with both names. Do not invent a wall."
//
// The seam, sheet/thin_walls.js:
//   thinWalls(image, flat, names) -> { flat, rooms: [{ id, names, m2, sure, note? }] }   (it may also return a promise)
// image is { data, width, height } (RGBA). flat is what toFlat() gives for that image. names is what readFacts() gives:
// [{ name, box }] in pixels of the image. rooms has one entry for each room of the returned flat, under its id.
// note is "two rooms, wall not read" on a room that keeps two names; no other room has a note. Nothing is sure.
//
// A test named "as today: ..." passes without the module and has to keep passing.
import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { SHEETS } from "./sheets/list.mjs";
import { drawOnce as draw } from "./sheets/once.mjs"; // also registers the font "Sheet Sans"
import { toFlat } from "../to_flat.js";
import { readFacts } from "../sheet/facts.js";

const NOTE = "two rooms, wall not read";
const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
/** Whether a point of the image lies on the floor of a room of the flat. */
function on({ px: { ppm, cx, cy } }, room, [x, y]) {
  const [mx, my] = [(x - cx) / ppm, (y - cy) / ppm];
  return room.floor.some(([x0, y0, x1, y1]) => mx >= x0 && mx <= x1 && my >= y0 && my <= y1);
}

// Without the module the page has today's rooms: the flat as it was found, each name in the room it is printed in.
const today = (image, flat, names) => ({
  flat,
  rooms: flat.rooms.map((r) => ({ id: r.id, names: names.filter((n) => on(flat, r, middle(n.box))).map((n) => n.name), m2: r.m2, sure: false })),
});
const { thinWalls } = await import("../sheet/thin_walls.js").catch((e) => {
  if (e.code !== "ERR_MODULE_NOT_FOUND" || !e.message.includes("thin_walls")) throw e;
  return { thinWalls: today };
});

// A flat of 900 by 600 px with walls of 24 px, two windows in the top wall and the front door in the bottom one.
// The inside runs from x 124 to 976 and from y 124 to 676. Whatever else is drawn comes from the test.
const INK = "#141414";
function plan({ names, lines = [], frames = [], doors = [], fills = [], turn = 0 }) {
  const ctx = createCanvas(1100, 800).getContext("2d");
  const rect = (x, y, w, h, color = INK) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const path = (points, w) => { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  const swing = (x, y, r, from, to) => { ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r, from, to); ctx.stroke(); };
  rect(0, 0, 1100, 800, "#ffffff");
  // the whole sheet turned by `turn` degrees around its middle, as a crooked scan is
  const a = (turn * Math.PI) / 180;
  ctx.translate(550, 400); ctx.rotate(a); ctx.translate(-550, -400);
  rect(100, 100, 900, 24); rect(100, 676, 900, 24); rect(100, 100, 24, 600); rect(976, 100, 24, 600);
  for (const x of [220, 700]) { rect(x, 100, 140, 24, "#ffffff"); for (const y of [101, 112, 123]) path([[x, y], [x + 140, y]], 2); }
  rect(200, 676, 80, 24, "#ffffff"); path([[200, 676], [200, 596]], 2); swing(200, 676, 80, -Math.PI / 2, 0);
  for (const { from, to, width, dash = [] } of lines) { ctx.setLineDash(dash); path([from, to], width); ctx.setLineDash([]); }
  for (const [x, y, w, h, color] of fills) rect(x, y, w, h, color);
  for (const [x, y, w, h] of frames) { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h); }
  // a door in an upright thin wall at x: the gap from y to y + 80, its leaf and its swing
  for (const [x, y] of doors) { rect(x - 8, y, 16, 80, "#ffffff"); path([[x, y], [x + 80, y]], 2); swing(x, y, 80, 0, Math.PI / 2); }
  ctx.font = '22px "Sheet Sans"'; ctx.fillStyle = INK; ctx.textAlign = "center";
  const printed = names.map(([name, x, y]) => {
    ctx.fillText(name, x, y);
    const w = ctx.measureText(name).width;
    // the word's box on the turned sheet: its middle turns with the sheet
    const u = x - 550, v = y - 6 - 400, mx = 550 + u * Math.cos(a) - v * Math.sin(a), my = 400 + u * Math.sin(a) + v * Math.cos(a);
    return { name, box: [Math.round(mx - w / 2), Math.round(my) - 11, Math.round(mx + w / 2), Math.round(my) + 11] };
  });
  return { image: { data: ctx.getImageData(0, 0, 1100, 800).data, width: 1100, height: 800 }, names: printed };
}

async function run(image, names) {
  const flat = toFlat(image, 40);
  assert.ok(flat, "the drawing is a flat");
  const before = structuredClone(flat), got = await thinWalls(image, flat, names);
  assert.deepEqual(got.rooms.map((r) => r.id).sort(), got.flat.rooms.map((r) => r.id).sort(), "one entry for each room of the flat");
  assert.equal(new Set(got.rooms.map((r) => r.id)).size, got.rooms.length, "no id twice");
  for (const r of got.rooms) assert.equal(r.sure, false, "nothing is sure");
  for (const r of got.flat.rooms) assert.equal(r.sure, false, "nothing is sure");
  for (const o of got.flat.open) for (const id of o.rooms) assert.ok(got.flat.rooms.some((r) => r.id === id), "a door leads to a room that is there");
  return { ...got, before };
}
const shapes = (flat) => flat.rooms.map((r) => ({ m2: r.m2, floor: r.floor }));
const namesOf = (rooms) => rooms.map((r) => [...r.names].sort().join("+")).sort();
const noted = (rooms) => rooms.filter((r) => r.note !== undefined);

// ---------------------------------------------------------------- no wall there: one room, both names, and say so

async function oneRoom(image, names, want) {
  const got = await run(image, names);
  assert.deepEqual(shapes(got.flat), shapes(got.before), "no wall is invented: the rooms stay as found");
  const marked = noted(got.rooms);
  assert.deepEqual(marked.map((r) => r.note), [NOTE]);
  assert.deepEqual([...marked[0].names].sort(), [...want].sort(), "one room with both names");
}
const TWO = [["Wohnen", 330, 400], ["Schlafen", 770, 400]];

// BH-090
test("two names and nothing between them: one room with both names, wall not read", async () => {
  const { image, names } = plan({ names: TWO });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090
test("two names one above the other with nothing between them: one room with both names", async () => {
  const { image, names } = plan({ names: [["Wohnen", 550, 250], ["Essen", 550, 560]] });
  await oneRoom(image, names, ["Wohnen", "Essen"]);
});

// BH-090
test("three names and nothing between them: one room with all three", async () => {
  const { image, names } = plan({ names: [["Wohnen", 260, 400], ["Essen", 550, 400], ["Kochen", 840, 400]] });
  await oneRoom(image, names, ["Wohnen", "Essen", "Kochen"]);
});

// BH-090: "Do not invent a wall": what does not run from wall to wall is none
for (const [what, drawn] of [
  ["a counter from one wall to the middle", { lines: [{ from: [550, 124], to: [550, 400], width: 4 }] }],
  ["a stroke that touches no wall", { lines: [{ from: [550, 200], to: [550, 600], width: 4 }] }],
  ["the outline of a wardrobe", { frames: [[520, 180, 60, 420]] }],
  ["the hairlines of a floor pattern, wall to wall", { lines: [190, 250, 310, 370, 430, 490, 550, 610, 670, 730, 790, 850, 910].map((x) => ({ from: [x, 124], to: [x, 676], width: 1 })) }],
]) {
  test(`two names with only ${what}: not split, one room with both names`, async () => {
    const { image, names } = plan({ names: TWO, ...drawn });
    await oneRoom(image, names, ["Wohnen", "Schlafen"]);
  });
}

// BH-090
test("a thin wall that does not run between the two names is not the missed one", async () => {
  const { image, names } = plan({ names: [["Wohnen", 280, 300], ["Essen", 280, 520]], lines: [{ from: [700, 124], to: [700, 676], width: 4 }] });
  const got = await run(image, names);
  const both = noted(got.rooms);
  assert.deepEqual(both.map((r) => r.note), [NOTE]);
  assert.deepEqual([...both[0].names].sort(), ["Essen", "Wohnen"]);
});

// BH-090: sheet 5 prints "Wohnen" and "Essen" in one open room
test("sheet 5: the open living and dining room keeps both names and says so, the other rooms say nothing", async () => {
  const s = SHEETS.find((q) => q.id === "s5-thin-walls"), d = await draw(s);
  const got = await run(d.image, readFacts(d.words).names);
  assert.deepEqual(shapes(got.flat), shapes(got.before), "no wall is invented");
  assert.deepEqual(namesOf(got.rooms), ["Bad", "Essen+Wohnen", "Flur", "Schlafen"]);
  assert.deepEqual(noted(got.rooms).map((r) => [r.note, r.names.length]), [[NOTE, 2]]);
});

// BH-090: one hairline is a joint of the floor or a dimension line
test("two names with only one 1 px line from wall to wall: one room with both names", async () => {
  const { image, names } = plan({ names: TWO, lines: [{ from: [550, 124], to: [550, 676], width: 1 }] });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090: which of the two is the missed one is not known
test("two thin walls from wall to wall between the names: none is chosen, one room with both names", async () => {
  const { image, names } = plan({ names: TWO, lines: [500, 600].map((x) => ({ from: [x, 124], to: [x, 676], width: 4 })) });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090: two short stubs leave a gap wider than any doorway
test("two names with only two short stubs and a wide gap between them: one room with both names", async () => {
  const { image, names } = plan({ names: TWO, lines: [[124, 200], [600, 676]].map(([y0, y1]) => ({ from: [550, y0], to: [550, y1], width: 4 })) });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090: with the names taken as unturned, each would stand on the other side of this wall
test("on a turned sheet each name keeps its own side of the thin wall", async () => {
  const { image, names } = plan({ names: [["Wohnen", 920, 386], ["Schlafen", 180, 426]], lines: [{ from: [124, 400], to: [976, 400], width: 4 }], turn: 4 });
  const got = await run(image, names);
  const fromTop = [...got.flat.rooms].sort((p, q) => p.at[1] - q.at[1]).map((r) => got.rooms.find((q) => q.id === r.id).names);
  assert.deepEqual(fromTop, [["Wohnen"], ["Schlafen"]]);
});

// BH-090: 0.7 m of floor beside the line is a niche or a shaft, no room
test("a thin line that leaves under 0.9 m on one side: not split, one room with both names", async () => {
  const { image, names } = plan({ names: [["Bad", 160, 400], ["Wohnen", 600, 400]], lines: [{ from: [200, 124], to: [200, 676], width: 4 }] });
  await oneRoom(image, names, ["Bad", "Wohnen"]);
});

// BH-090: a band of 0.55 m is a built-in wardrobe or a mat, no thin wall
test("a grey band of 60 px from wall to wall between the names: not split, one room with both names", async () => {
  const { image, names } = plan({ names: TWO, fills: [[520, 124, 60, 552, "#c8c8c8"]] });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090: a gap under 0.5 m is no doorway
test("a line between the names with a gap of 40 px: not split, one room with both names", async () => {
  const { image, names } = plan({ names: TWO, lines: [[124, 380], [420, 676]].map(([y0, y1]) => ({ from: [550, y0], to: [550, y1], width: 4 })) });
  await oneRoom(image, names, ["Wohnen", "Schlafen"]);
});

// BH-090: a counter or peninsula is no wall with a doorway, however little room it leaves at its far end
for (const short of [60, 80, 100, 130]) {
  for (const [side, from, to] of [["top", [550, 124], [550, 676 - short]], ["bottom", [550, 676], [550, 124 + short]]]) {
    test(`two names with only a counter from the ${side} wall that ends ${short} px short: one room with both names`, async () => {
      const { image, names } = plan({ names: TWO, lines: [{ from, to, width: 4 }] });
      await oneRoom(image, names, ["Wohnen", "Schlafen"]);
    });
  }
}

// BH-090: a dashed line is a beam, a roof slope or an upper cabinet
for (const dash of [[12, 5], [10, 6], [20, 6], [8, 4]]) {
  test(`two names with only a dashed line, ${dash.join("/")} px, from wall to wall: one room with both names`, async () => {
    const { image, names } = plan({ names: TWO, lines: [{ from: [550, 124], to: [550, 676], width: 3, dash }] });
    await oneRoom(image, names, ["Wohnen", "Schlafen"]);
  });
}

// BH-090: a finely dashed line has many breaks of 1 or 2 px, a drawn wall has none
for (const dash of [[8, 2], [6, 2], [4, 2]]) {
  test(`two names with only a finely dashed line, ${dash.join("/")} px, from wall to wall: one room with both names`, async () => {
    const { image, names } = plan({ names: TWO, lines: [{ from: [550, 124], to: [550, 676], width: 3, dash }] });
    await oneRoom(image, names, ["Wohnen", "Schlafen"]);
  });
}

// ---------------------------------------------------------------- "Look again for a thin wall between them"

/** The thin wall is found where it is drawn: each name gets its own room, the two together as large as the one before. */
async function split(image, names, at, axis) {
  const got = await run(image, names);
  assert.equal(got.before.rooms.length, 1, "the finder misses this wall");
  assert.equal(got.flat.rooms.length, 2, "the thin wall is found");
  assert.deepEqual(namesOf(got.rooms), names.map((n) => n.name).sort(), "one name in each room");
  assert.deepEqual(noted(got.rooms), [], "nothing is left unread");
  const total = got.flat.rooms.reduce((a, r) => a + r.m2, 0), one = got.before.rooms[0].m2;
  assert.ok(Math.abs(total / one - 1) < 0.05, `${total} m² for ${one}`);
  const { ppm, cx, cy } = got.flat.px, wall = (at - (axis ? cy : cx)) / ppm;
  for (const r of got.flat.rooms) {
    const name = got.rooms.find((q) => q.id === r.id).names[0], point = middle(names.find((n) => n.name === name).box);
    assert.ok(on(got.flat, r, point), `${name} stands in its own room`);
    const low = Math.min(...r.floor.map((b) => b[axis])), high = Math.max(...r.floor.map((b) => b[axis + 2]));
    const edge = point[axis] < at ? high : low;
    assert.ok(Math.abs(edge - wall) * ppm < 15, `${name} ends at the drawn wall, not ${Math.round((edge - wall) * ppm)} px off`);
  }
  return got;
}

// BH-090
for (const width of [3, 4]) {
  test(`an upright wall of ${width} px between two names is found`, async () => {
    const { image, names } = plan({ names: TWO, lines: [{ from: [550, 124], to: [550, 676], width }] });
    await split(image, names, 550, 0);
  });
}

// BH-090
test("a level wall of 4 px between two names is found", async () => {
  const { image, names } = plan({ names: [["Wohnen", 550, 260], ["Schlafen", 550, 560]], lines: [{ from: [124, 420], to: [976, 420], width: 4 }] });
  await split(image, names, 420, 1);
});

// BH-090
test("a thin wall with a door in it, between two names, is found", async () => {
  const { image, names } = plan({ names: [["Wohnen", 300, 300], ["Schlafen", 800, 300]], lines: [{ from: [550, 124], to: [550, 676], width: 4 }], doors: [[550, 420]] });
  const got = await split(image, names, 550, 0);
  const { ppm, cx, cy } = got.flat.px;
  /** The box [x0, y0, x1, y1] in metres of the flat is the box want in pixels of the image, give or take 6 px. */
  const near = (box, want) => box.every((v, i) => Math.abs(v * ppm + (i % 2 ? cy : cx) - want[i]) < 6);
  const [left, right] = ["Wohnen", "Schlafen"].map((name) => got.rooms.find((r) => r.names[0] === name).id);
  assert.equal(got.flat.open.length, got.before.open.length + 1, "one door is added");
  const doors = got.flat.open.filter((o) => o.rooms.length === 2);
  assert.deepEqual(doors.map((o) => [o.kind, o.rooms]), [["door", [left, right]]]);
  assert.ok(near(doors[0].r, [548, 420, 552, 500]), `the door is where it is drawn: ${doors[0].r}`);
  const walls = got.flat.walls.slice(got.before.walls.length);
  assert.equal(walls.length, 2, "a wall on each side of the door");
  assert.ok(near(walls[0], [548, 124, 552, 420]) && near(walls[1], [548, 500, 552, 676]), `the walls are where they are drawn: ${JSON.stringify(walls)}`);
});

// BH-090
test("three names and one thin wall: that wall is found, the two names with none stay one room", async () => {
  const { image, names } = plan({ names: [["Wohnen", 260, 300], ["Essen", 260, 520], ["Schlafen", 800, 400]], lines: [{ from: [550, 124], to: [550, 676], width: 4 }] });
  const got = await run(image, names);
  assert.equal(got.flat.rooms.length, 2);
  assert.deepEqual(namesOf(got.rooms), ["Essen+Wohnen", "Schlafen"]);
  assert.deepEqual(noted(got.rooms).map((r) => [r.note, r.names.length]), [[NOTE, 2]]);
});

// ---------------------------------------------------------------- honest inputs: one name, or none, changes nothing

async function unchanged(image, names, want) {
  const got = await run(image, names);
  assert.deepEqual(shapes(got.flat), shapes(got.before), "the rooms stay as found");
  assert.deepEqual(noted(got.rooms), []);
  if (want) assert.deepEqual(namesOf(got.rooms), want);
}

test("as today: one name in a room changes nothing, with a thin line through it or without", async () => {
  for (const lines of [[], [{ from: [550, 124], to: [550, 676], width: 4 }]]) {
    const { image, names } = plan({ names: [["Wohnen", 330, 400]], lines });
    await unchanged(image, names, ["Wohnen"]);
  }
});

test("as today: a room without a name changes nothing", async () => {
  const { image, names } = plan({ names: [], lines: [{ from: [550, 124], to: [550, 676], width: 4 }] });
  await unchanged(image, names, [""]);
});

test("as today: two names with a wall the finder reads between them: one each, nothing said", async () => {
  const { image, names } = plan({ names: TWO, lines: [{ from: [550, 124], to: [550, 676], width: 14 }] });
  await unchanged(image, names, ["Schlafen", "Wohnen"]);
});

test("as today: a second word outside the flat is not a second name in the room", async () => {
  const { image, names } = plan({ names: [["Wohnen", 330, 400], ["Balkon", 330, 750], ["Terrasse", 1050, 400]] });
  await unchanged(image, names, ["Wohnen"]);
});

test("as today: the drawn sheets with every wall read, German alone and German with English, are unchanged", async () => {
  for (const id of ["s1-everything", "s2-two-languages"]) {
    const d = await draw(SHEETS.find((q) => q.id === id));
    await unchanged(d.image, readFacts(d.words).names);
  }
});
