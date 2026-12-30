// The floor plan order, lane A5: the scale of a sheet and the plain checks, the second witnesses of "two witnesses".
// The order's sentences: "Scale: the bar first", "Balcony and terrace normally", "A floor or size that fails".
//
// What sheet/checks.js has to export (pure functions of plain data, it reads no picture and marks nothing sure):
//   DIMENSION_TOLERANCE, SIZE_TOLERANCE   fractions, each stated in the code with its reason
//   scaleOf({ bar, words, rooms, size }) -> { from: "bar" | "dimensions" | "size" | null, ppm, checksSize, candidate?, dropped, reason }
//     bar: { stepPx } (one metre in pixels) or null. words: what ocr() gives, [{ text, box, confidence }].
//     rooms: [{ names: [], boxes: [[x0, y0, x1, y1]] }] in the pixels of the picture. size: the listed size in m², or absent.
//     from is the word flat.scale uses. ppm: pixels to the metre. checksSize: false where the room sizes can not check a size.
//     candidate: the pixels to the metre of one dimension that nothing confirms. dropped: the metres of the dimensions not used.
//   checkSize({ size, rooms, outdoor, from }) -> { verdict, reason, printed, low, high, included }
//     size: the printed size. rooms: [{ names, m2 }] as measured. outdoor: m² of balcony, loggia and terrace, 0 if left out;
//     a room named as one counts as outdoor too. from: what scaleOf() said. low, high: the rooms with a quarter and with a
//     half of outdoor. included: the m² of outdoor in the printed size.
//   checkRooms({ count, rooms }) -> { verdict, reason, printed, found }
//   checkFloor({ floor, floors, lowest }) -> { verdict, reason, printed, floors }
//     floors: the storeys of the house as the city counts them, the ground floor included. lowest: 0 if left out.
//   verdict is "agrees", "differs" or "cannot be checked". reason is a short text.
import test from "node:test";
import assert from "node:assert/strict";
import { SHEETS, areaOf } from "./sheets/list.mjs";
import { drawOnce as draw } from "./sheets/once.mjs";
import { toFlat } from "../to_flat.js";

const checks = () => import("../sheet/checks.js");
const AGREES = "agrees", DIFFERS = "differs", CANNOT = "cannot be checked";

const witness = (got, verdict, what) => {
  assert.equal(got.verdict, verdict, `${what}: ${JSON.stringify(got)}`);
  assert.ok(typeof got.reason === "string" && got.reason.length > 0, `${what}: no reason`);
  assert.ok(!got.reason.includes(String.fromCharCode(8212)), `${what}: a dash in the reason`);
  assert.ok(!got.sure && got.reading !== "sure", `${what}: a check marks nothing sure`);
};
const close = (got, want, share, what) => assert.ok(Math.abs(got / want - 1) <= share, `${what}: ${got} instead of ${want}`);

// Two rooms side by side, 4.70 x 3.10 and 3.00 x 3.10 m, drawn at 90 pixels to the metre.
const PPM = 90;
const box = (x, y, w, d) => [x, y, x + Math.round(w * PPM), y + Math.round(d * PPM)];
const A = box(100, 100, 4.7, 3.1), B = box(537, 100, 3, 3.1);
const ROOMS = [{ names: ["Wohnen"], boxes: [A] }, { names: ["Schlafen"], boxes: [B] }];
const AREA = 4.7 * 3.1 + 3 * 3.1;
const word = (text, x, y, w, h) => ({ text, box: [x - w / 2, y - h / 2, x + w / 2, y + h / 2].map(Math.round), confidence: 93 });
// a room's width is written level along its upper wall, its depth upright along its left wall
const wide = (room, text) => word(text, (room[0] + room[2]) / 2, room[1] + 24, 44, 16);
const deep = (room, text) => word(text, room[0] + 24, room[1] + (room[3] - room[1]) * 0.6, 16, 44);

const scale = async (more) => (await checks()).scaleOf({ bar: null, words: [], rooms: ROOMS, ...more });

// ---------------------------------------------------------------- "Scale: the bar first, then the listed size."

// BH-044
test("scale: the bar comes first, before dimensions and the listed size", async () => {
  for (const [what, more] of [
    ["a bar alone", {}],
    ["a bar and a listed size that counts part of a balcony", { size: AREA + 3 }],
    ["a bar and agreeing dimensions that say otherwise", { words: [wide(A, "5.20"), wide(B, "3.32")], size: AREA }],
    ["a bar and dimensions that agree with it", { words: [wide(A, "4.70"), wide(B, "3.00")] }],
  ]) {
    const got = await scale({ bar: { stepPx: PPM }, ...more });
    assert.equal(got.from, "bar", what);
    assert.equal(got.ppm, PPM, what);
    assert.equal(got.checksSize, true, what);
  }
});

/** scaleOf, then checkSize on the rooms measured with its scale, as the assembly runs them. */
async function chain({ size, ...more }) {
  const got = await scale({ size, ...more });
  const rooms = ROOMS.map(({ names, boxes: [[x0, y0, x1, y1]] }) => ({ names, m2: ((x1 - x0) * (y1 - y0)) / got.ppm ** 2 }));
  return { scale: got, size: (await checks()).checkSize({ size, rooms, from: got.from }) };
}

// BH-044
test("scale: the bar and agreeing dimensions stand whatever the listed size says, and a far size then differs", async () => {
  const words = [wide(A, "4.70"), wide(B, "3.00")];
  // 6, 12 and 14.6 m² are cellar and room areas found read as the flat's size
  for (const size of [6, 12, 14.6, 60, 500]) for (const [from, more] of [["bar", { bar: { stepPx: PPM } }], ["dimensions", { words }]]) {
    const got = await chain({ size, ...more });
    assert.equal(got.scale.from, from, `${size}`);
    close(got.scale.ppm, PPM, 0.01, `${from}, ${size}`);
    witness(got.size, DIFFERS, `${from}, ${size}`);
  }
});

// ---------------------------------------------------------------- "printed dimensions that agree with each other"

// BH-044
test("scale: two printed dimensions that agree give the scale, before the listed size", async () => {
  for (const [what, words] of [
    ["two widths", [wide(A, "4.70"), wide(B, "3.00")]],
    ["a width and an upright depth", [wide(A, "4.70"), deep(A, "3.10")]],
    ["two upright depths", [deep(A, "3.10"), deep(B, "3.10")]],
    ["written with a comma", [wide(A, "4,70"), deep(B, "3,10")]],
  ]) {
    const got = await scale({ words, size: AREA * 1.2 });
    assert.equal(got.from, "dimensions", what);
    close(got.ppm, PPM, 0.01, what);
    assert.equal(got.checksSize, true, what);
  }
  const without = await scale({ words: [wide(A, "4.70"), wide(B, "3.00")] });
  assert.equal(without.from, "dimensions", "no listed size is needed");
});

test("scale: a misread dimension disagrees with the others and is dropped", async () => {
  const { DIMENSION_TOLERANCE } = await checks();
  // 2.50 for 2.60 is what the OCR lane saw at small print: 4 percent
  assert.ok(DIMENSION_TOLERANCE >= 0.005 && DIMENSION_TOLERANCE < 0.038, String(DIMENSION_TOLERANCE));
  const C = box(100, 500, 2.6, 2);
  const rooms = [...ROOMS, { names: ["Bad"], boxes: [C] }];
  for (const [misread, at] of [["2.50", wide(C, "2.50")], ["8.00", wide(B, "8.00")], ["1.10", deep(A, "1.10")]]) {
    const others = [wide(A, "4.70"), deep(B, "3.10")];
    for (const words of [[at, ...others], [...others, at]]) {
      const got = await scale({ rooms, words });
      assert.equal(got.from, "dimensions", misread);
      close(got.ppm, PPM, 0.01, misread);
      assert.ok(got.dropped.includes(Number(misread)), `${misread} is not named as dropped: ${JSON.stringify(got.dropped)}`);
      assert.ok(!got.dropped.includes(4.7) && !got.dropped.includes(3.1), misread);
    }
  }
});

test("scale: one dimension alone is only a candidate", async () => {
  for (const [what, words] of [
    ["one width", [wide(A, "4.70")]],
    ["one depth", [deep(B, "3.10")]],
    ["the same word read twice", [wide(A, "4.70"), wide(A, "4.70")]],
  ]) {
    const got = await scale({ words, size: AREA });
    assert.equal(got.from, "size", what);
    assert.equal(got.checksSize, false, what);
    close(got.candidate, PPM, 0.01, what);
    const bare = await scale({ words });
    assert.equal(bare.from, null, what);
    assert.equal(bare.checksSize, false, what);
  }
});

test("scale: one room side read twice with different text is one witness", async () => {
  for (const words of [[wide(A, "4.70"), wide(A, "4.75")], [wide(A, "4.75"), wide(A, "4.70")]]) {
    const got = await scale({ words });
    assert.equal(got.from, null, words.map((w) => w.text).join(", "));
  }
  // another side still confirms either reading
  const got = await scale({ words: [wide(A, "4.75"), wide(A, "4.70"), wide(B, "3.00")] });
  assert.equal(got.from, "dimensions");
  close(got.ppm, PPM, 0.01, "with the second side");
});

test("scale: dimensions that only disagree give no scale", async () => {
  for (const [what, words] of [
    ["two that disagree", [wide(A, "4.70"), wide(B, "2.50")]],
    ["two pairs that disagree", [wide(A, "4.70"), wide(B, "3.00"), deep(A, "4.00"), deep(B, "4.00")]],
  ]) {
    const got = await scale({ words, size: AREA });
    assert.equal(got.from, "size", what);
    assert.equal(got.checksSize, false, what);
    assert.equal((await scale({ words })).from, null, what);
  }
});

test("scale: areas, floors, counts and numbers outside the rooms are no dimensions", async () => {
  const unit = (room) => word("m²", (room[0] + room[2]) / 2 + 40, room[1] + 24, 24, 16);
  for (const [what, words] of [
    ["areas with their unit", [wide(A, "14,57"), unit(A), wide(B, "9,30"), unit(B)]],
    ["a floor and a count", [wide(A, "4."), wide(B, "2")]],
    ["sizes in a table beside the flat", [word("4.70", 1200, 300, 44, 16), word("3.00", 1200, 350, 44, 16)]],
  ]) {
    const got = await scale({ words, size: AREA });
    assert.equal(got.from, "size", what);
    assert.equal(got.candidate ?? null, null, what);
  }
});

// ---------------------------------------------------------------- "the room sizes come from the listed size and can then not check that size"

// BH-044
test("scale: from the listed size the result says that it can not check that size", async () => {
  for (const size of [AREA, 40, 61.5]) {
    const got = await scale({ size });
    assert.equal(got.from, "size");
    assert.equal(got.checksSize, false);
    close(got.ppm, Math.sqrt((AREA * PPM ** 2) / size), 0.02, `listed ${size}`);
    assert.match(got.reason, /listed size/i);
  }
  const none = await scale({});
  assert.equal(none.from, null, "no bar, no dimensions, no listed size");
  assert.equal(none.checksSize, false);
});

test("size: rooms scaled from the listed size do not check the printed size, however well it fits", async () => {
  const { checkSize } = await checks();
  const rooms = [{ names: ["Wohnen"], m2: 30 }, { names: ["Schlafen"], m2: 20 }];
  for (const size of [50, 51, 12]) for (const from of ["size", null]) witness(checkSize({ size, rooms, from }), CANNOT, `${size} from ${from}`);
  witness(checkSize({ size: 50, rooms: [], from: "bar" }), CANNOT, "no rooms measured");
  witness(checkSize({ rooms, from: "bar" }), CANNOT, "no printed size");
});

// ---------------------------------------------------------------- "Balcony and terrace normally count a quarter ..., at most half"

const FLAT = [{ names: ["Wohnen"], m2: 30 }, { names: ["Schlafen"], m2: 14 }, { names: ["Bad"], m2: 6 }];

test("size: balcony and terrace count at least a quarter and at most a half", async () => {
  const { checkSize, SIZE_TOLERANCE } = await checks();
  assert.ok(SIZE_TOLERANCE > 0 && SIZE_TOLERANCE <= 0.1, String(SIZE_TOLERANCE));
  // 50 m² inside, 6 m² of balcony: 51.5 with a quarter, 53 with a half
  for (const size of [51.5, 52, 53]) {
    const got = checkSize({ size, rooms: FLAT, outdoor: 6, from: "bar" });
    witness(got, AGREES, String(size));
    assert.deepEqual([got.printed, got.low, got.high].map((v) => +v.toFixed(2)), [size, 51.5, 53]);
    close(got.included, size - 50, 0.01, `the part of ${size} that is balcony`);
  }
  // 30 m² of terrace: 57.5 to 65. Left out altogether, or counted in full, is neither.
  for (const size of [50, 80]) witness(checkSize({ size, rooms: FLAT, outdoor: 30, from: "dimensions" }), DIFFERS, `${size} with a large terrace`);
  const part = checkSize({ size: 62, rooms: FLAT, outdoor: 30, from: "dimensions" });
  witness(part, AGREES, "part of a terrace");
  close(part.included, 12, 0.01, "says how much of the terrace");
});

test("size: a balcony, loggia or terrace found as a room is not counted in full", async () => {
  const { checkSize } = await checks();
  for (const name of ["Balkon", "Loggia", "Terrasse", "Balcony", "Terrace"]) {
    const rooms = [...FLAT, { names: [name], m2: 30 }];
    witness(checkSize({ size: 80, rooms, from: "bar" }), DIFFERS, `${name} in full`);
    const got = checkSize({ size: 60, rooms, from: "bar" });
    witness(got, AGREES, name);
    close(got.included, 10, 0.01, name);
  }
});

// ---------------------------------------------------------------- "size far from the measured rooms"

test("size: the printed size agrees within the reading's error and differs when far off, with both figures", async () => {
  const { checkSize } = await checks();
  for (const size of [48.6, 49.5, 50, 50.5, 51.5]) witness(checkSize({ size, rooms: FLAT, from: "bar" }), AGREES, `${size} against 50 measured`);
  for (const size of [6, 14, 30, 42.5, 57.5, 500]) {
    const got = checkSize({ size, rooms: FLAT, from: "bar" });
    witness(got, DIFFERS, `${size} against 50 measured`);
    assert.deepEqual([got.printed, +got.low.toFixed(2), +got.high.toFixed(2)], [size, 50, 50]);
  }
});

test("size: the edge of the tolerance, from both sides", async () => {
  const { checkSize } = await checks();
  for (const [size, verdict] of [[47, DIFFERS], [48, AGREES], [52, AGREES], [53, DIFFERS]])
    witness(checkSize({ size, rooms: FLAT, from: "bar" }), verdict, `${size} against 50 measured`);
});

test("size: a balcony passed once counts the same as a found room or as outdoor", async () => {
  const { checkSize } = await checks();
  const asRoom = checkSize({ size: 52, rooms: [...FLAT, { names: ["Balkon"], m2: 7 }], from: "bar" });
  assert.deepEqual(asRoom, checkSize({ size: 52, rooms: FLAT, outdoor: 7, from: "bar" }));
  assert.deepEqual([asRoom.low, asRoom.high], [51.75, 53.5]);
});

test("size: nothing given is changed", async () => {
  const { checkSize } = await checks();
  const rooms = [...FLAT, { names: ["Balkon"], m2: 4 }], before = structuredClone(rooms);
  checkSize({ size: 51, rooms, from: "bar" });
  assert.deepEqual(rooms, before);
});

// ---------------------------------------------------------------- the printed count of rooms

const named = (...rooms) => rooms.map((names) => ({ names: [names].flat().filter(Boolean), m2: 10 }));

test("rooms: living rooms and bedrooms count; kitchen, bath, hall, storage and balcony do not", async () => {
  const { checkRooms } = await checks();
  for (const [count, rooms] of [
    [2, named("Wohnen", "Schlafen", "Küche", "Flur", "Bad")],
    [2, named("WOHNZIMMER", "Schlafzimmer", "Kochen", "Diele", "WC", "Abstellraum", "Balkon", "Terrasse", "Loggia")],
    [2, named("Living room", "Bedroom", "Kitchen", "Hall", "Bathroom", "Bath", "Storage", "Balcony", "Terrace")],
    [3, named("Wohnen", "Schlafen", "Kind", "Küche", "Bad")],
    [3, named("Zimmer 1", "Zimmer 2", "Arbeitszimmer", "Küche", "Bad")],
  ]) {
    const got = checkRooms({ count, rooms }), what = `${count}: ${rooms.map((r) => r.names.join("/")).join(", ")}`;
    witness(got, AGREES, what);
    assert.deepEqual([got.printed, got.found], [count, count], what);
  }
  // two kinds in one room, or a word outside the lists, make the room unknown
  witness(checkRooms({ count: 1, rooms: named(["Wohnen", "Küche"], "Bad") }), CANNOT, "two kinds");
  witness(checkRooms({ count: 2, rooms: named(["Wohnen", "Essen"], "Schlafen", "Flur", "Bad") }), CANNOT, "an unknown word");
});

test("rooms: another count differs, with both figures", async () => {
  const { checkRooms } = await checks();
  const rooms = named("Wohnen", "Schlafen", "Küche", "Flur", "Bad");
  for (const count of [1, 3, 5]) {
    const got = checkRooms({ count, rooms });
    witness(got, DIFFERS, `printed ${count}`);
    assert.deepEqual([got.printed, got.found], [count, 2]);
  }
});

test("rooms: without names, or without a printed count, it can not be checked", async () => {
  const { checkRooms } = await checks();
  for (const [what, count, rooms] of [
    ["no names at all", 2, named(null, null, null, null)],
    ["as many rooms as the count, none named", 2, named(null, null)],
    ["one room has no name", 2, named("Wohnen", null, "Küche", "Bad")],
    ["no rooms found", 2, []],
    ["no count printed", undefined, named("Wohnen", "Schlafen")],
  ]) witness(checkRooms({ count, rooms }), CANNOT, what);
});

test("rooms: a half room on an honest sheet never counts against it", async () => {
  const { checkRooms } = await checks();
  for (const [count, rooms] of [[1.5, named("Wohnen", "Schlafen", "Bad")], [2.5, named("Wohnen", "Schlafen", "Kind", "Bad")], [2.5, named("Wohnen", "Schlafen", "Bad")]])
    assert.notEqual(checkRooms({ count, rooms }).verdict, DIFFERS, String(count));
  witness(checkRooms({ count: 1.5, rooms: named("Wohnen", "Schlafen", "Kind", "Arbeiten") }), DIFFERS, "1.5 printed, 4 found");
});

// ---------------------------------------------------------------- "A floor or size that fails a plain check (floor above the house ...)"

// BH-034
test("floor: a floor the house has agrees", async () => {
  const { checkFloor } = await checks();
  for (const [floor, floors, lowest] of [[0, 1], [0, 5], [4, 5], [2, 6], [-1, 5, -1]]) {
    const got = checkFloor({ floor, floors, lowest });
    witness(got, AGREES, `floor ${floor} of ${floors}`);
    assert.deepEqual([got.printed, got.floors], [floor, floors]);
  }
});

// BH-034
test("floor: a floor above the house or below its lowest fails", async () => {
  const { checkFloor } = await checks();
  for (const [floor, floors, lowest] of [[4, 3], [6, 5], [30, 5], [-1, 5], [-2, 5, -1]]) {
    const got = checkFloor({ floor, floors, lowest });
    witness(got, DIFFERS, `floor ${floor} of ${floors}, lowest ${lowest ?? 0}`);
    assert.deepEqual([got.printed, got.floors], [floor, floors]);
  }
});

// BH-034: one level is allowed for the attic, so it is no proof either way
test("floor: one above the counted storeys is never a witness for the floor", async () => {
  const { checkFloor } = await checks();
  for (const floors of [1, 3, 5]) assert.notEqual(checkFloor({ floor: floors, floors }).verdict, AGREES, `floor ${floors} of ${floors}`);
});

test("floor: without a floor or without the house's floors it can not be checked", async () => {
  const { checkFloor } = await checks();
  for (const given of [{ floors: 5 }, { floor: 2 }, { floor: 2, floors: null }, { floor: 2, floors: 0 }, { floor: 0 }])
    witness(checkFloor(given), CANNOT, JSON.stringify(given));
});

// ---------------------------------------------------------------- guards, each with its own case

// BH-044
test("guards: outdoor rooms in the scale, an area with its sign, the balcony figure, impossible figures, a qualified room", async () => {
  const { checkSize, checkRooms, checkFloor } = await checks();
  // a balcony found as a room takes no share of the listed size
  const balcony = { names: ["Balkon"], boxes: [box(100, 500, 3, 1.5)] };
  close((await scale({ rooms: [...ROOMS, balcony], size: AREA })).ppm, PPM, 0.01, "the listed size over the indoor rooms");
  // a number with its square metre sign is an area: nothing unclear was left out
  for (const text of ["14,57 m²", "14,57m2", "14,57 qm"]) assert.deepEqual((await scale({ words: [wide(A, text)] })).leftOut, [], text);
  // no more balcony counted than there is
  assert.equal(checkSize({ size: 52.5, rooms: FLAT, outdoor: 2, from: "bar" }).included, 2);
  for (const size of [0, -5]) witness(checkSize({ size, rooms: FLAT, from: "bar" }), CANNOT, `size ${size}`);
  witness(checkFloor({ floor: 1.5, floors: 5 }), CANNOT, "floor 1.5");
  for (const name of ["Dach Zimmer", "Dach Schlafzimmer", "Süd Wohnen"]) witness(checkRooms({ count: 1, rooms: named(name) }), CANNOT, name);
});

// ---------------------------------------------------------------- the drawn sheets' truth

const drawnSheets = SHEETS.filter((s) => !s.photo);
const sheet = (id) => SHEETS.find((s) => s.id.startsWith(id + "-"));
const indoorOf = (s) => s.expected.rooms.reduce((a, r) => a + r.m2, 0);
/** The truth of a sheet as the find and OCR lanes would give it, and the checks run over it. */
async function run(s, { bar, floors = 6 } = {}) {
  const lib = await checks(), { truth, words } = await draw(s), { facts } = s.expected;
  const scale = lib.scaleOf({
    bar: bar === undefined ? truth.bar : bar,
    words: words.map(({ text, box }) => ({ text, box, confidence: 95 })),
    rooms: truth.rooms.map((r) => ({ names: r.names, boxes: r.boxes })),
    size: facts.size,
  });
  const rooms = truth.rooms.map((r) => ({ names: r.names, m2: r.boxes.reduce((a, b) => a + areaOf(b), 0) / scale.ppm ** 2 }));
  const b = s.plan.balcony, outdoor = b ? b.len * b.depth : 0;
  return {
    scale, rooms, outdoor,
    size: lib.checkSize({ size: facts.size, rooms, outdoor, from: scale.from }),
    count: lib.checkRooms({ count: facts.rooms, rooms }),
    floor: lib.checkFloor({ floor: facts.floor, floors }),
  };
}

test("on every drawn sheet the right scale is used and no true fact is called wrong", async (t) => {
  const want = {
    s1: ["bar", AGREES, AGREES, AGREES], s2: ["bar", AGREES, AGREES, AGREES], s3: ["bar", AGREES, AGREES, CANNOT],
    s4: ["bar", AGREES, AGREES, AGREES], s5: ["size", CANNOT, CANNOT, AGREES], s6: ["size", CANNOT, AGREES, AGREES],
    s7: ["size", CANNOT, AGREES, AGREES], s9: ["size", CANNOT, AGREES, AGREES], s10: ["dimensions", CANNOT, CANNOT, CANNOT],
  };
  assert.deepEqual(drawnSheets.map((s) => s.id.split("-")[0]), Object.keys(want), "every sheet has its expectation");
  for (const s of drawnSheets) {
    const got = await run(s);
    t.diagnostic(`${s.id}: scale ${got.scale.from}; size ${got.size.verdict}; rooms ${got.count.verdict}; floor ${got.floor.verdict}`);
    assert.deepEqual([got.scale.from, got.size.verdict, got.count.verdict, got.floor.verdict], want[s.id.split("-")[0]], s.id);
    if (got.scale.from !== "size") close(got.scale.ppm, s.ppm, 0.01, s.id);
  }
});

test("the sheet with printed dimensions is scaled by them, and its rooms can then check a listed size", async () => {
  const { checkSize } = await checks(), s = sheet("s10"), got = await run(s);
  assert.equal(got.scale.checksSize, true);
  const size = Math.round(indoorOf(s) + 0.25 * got.outdoor);
  // its rooms have no names, so none is known as indoor or outdoor
  witness(checkSize({ size, rooms: got.rooms, outdoor: got.outdoor, from: got.scale.from }), CANNOT, "s10, its own size");
  witness(checkSize({ size: 12, rooms: got.rooms, outdoor: got.outdoor, from: got.scale.from }), CANNOT, "s10, a cellar's area");
});

test("the sheet whose balcony is counted agrees once its rooms are measured, and says how much is balcony", async () => {
  const s = sheet("s7"), got = await run(s, { bar: { stepPx: s.ppm } });
  witness(got.size, AGREES, "s7");
  assert.ok(Math.abs(got.size.included - (s.expected.facts.size - indoorOf(s))) <= 0.2, `${got.size.included} m² of balcony`);
});

test("a cellar's or a room's area printed as the flat's size differs on every sheet", async () => {
  const { checkSize } = await checks();
  for (const s of drawnSheets) {
    const got = await run(s, { bar: { stepPx: s.ppm } }), indoor = indoorOf(s);
    // 6, 12 and 14.6 m² are cellar and room areas the checkers found read as the flat's size
    for (const size of [6, 12, 14.6, ...(indoor > 30 ? [18.4] : [])]) witness(checkSize({ size, rooms: got.rooms, outdoor: got.outdoor, from: "bar" }), /^s(5|10)-/.test(s.id) ? CANNOT : DIFFERS, `${s.id}: ${size}`);
  }
});

// ---------------------------------------------------------------- as today

// BH-044
test("as today: the reader takes the bar where there is one and the listed size where there is none", async () => {
  const s = sheet("s1"), { image } = await draw(s);
  assert.equal(toFlat(image, s.expected.facts.size).scale, "bar");
  const bare = await draw({ ...s, bar: false, id: "s1-without-bar" });
  const flat = toFlat(bare.image, 57);
  assert.equal(flat.scale, "size");
  close(flat.rooms.reduce((a, r) => a + r.m2, 0), 57, 0.02, "the rooms add up to the listed size");
});

test("as today: the sheets state what these checks are held to", async () => {
  for (const s of drawnSheets) {
    const { truth } = await draw(s);
    close(truth.rooms.reduce((a, r) => a + areaOf(r.boxes[0]), 0) / s.ppm ** 2, indoorOf(s), 0.01, s.id);
  }
  assert.ok(sheet("s7").plan.balcony.counted && sheet("s10").dimensions);
});

// ---------------------------------------------------------------- checker findings, repair round 1

// BH-044
test("scale: an area whose square metre sign was misread is no side of a room", async () => {
  // two rooms of equal depth, their areas printed, no bar: they would agree with each other at 29 pixels to the metre
  const after = (room, text) => word(text, (room[0] + room[2]) / 2 + 40, room[1] + 24, 24, 16);
  for (const unit of ["m?", "m", "m*", "mz", "M?"]) {
    const words = [wide(A, "14,57"), after(A, unit), wide(B, "9,30"), after(B, unit)];
    const got = await scale({ words, size: 23.9 });
    assert.equal(got.from, "size", unit);
    assert.equal(got.checksSize, false, unit);
    assert.equal(got.candidate ?? null, null, unit);
  }
});

test("rooms: a combined name of two kinds in one word can not be checked", async () => {
  const { checkRooms } = await checks();
  for (const name of ["Kochen/Wohnen", "Küche/Essen/Wohnen", "Kochen / Wohnen", "Kochen/Schlafen", "Küche,Wohnen", "Kochen & Wohnen", "Küche+Wohnen"]) {
    witness(checkRooms({ count: 2, rooms: named(name, "Schlafen", "Bad") }), CANNOT, name);
  }
  const got = checkRooms({ count: 1, rooms: named("Wohnen", "Bad/WC", "Flur/Abstellraum") });
  witness(got, AGREES, "every part is another room");
});

test("size: a roof terrace, a south balcony and a Freisitz are not indoor area", async () => {
  const { checkSize, checkRooms } = await checks();
  for (const name of ["Dachterrasse", "Südbalkon", "Freisitz", "Dach-Terrasse", "Wohnbalkon"]) {
    const rooms = [...FLAT, { names: [name], m2: 30 }];
    const got = checkSize({ size: 58, rooms, from: "bar" });
    witness(got, AGREES, name);
    assert.deepEqual([got.low, got.high], [57.5, 65], name);
    witness(checkRooms({ count: 2, rooms }), AGREES, name);
  }
  // a room that only has a balcony beside it stays indoors
  for (const name of ["Wohnen/Balkon", "Zimmer mit Balkon"]) {
    witness(checkSize({ size: 50, rooms: [{ names: [name], m2: 50 }], from: "bar" }), CANNOT, name);
  }
});

// BH-044
test("rooms: a living room joined to the kitchen by a hyphen, a word, a bar or a space can not be checked", async () => {
  const { checkRooms } = await checks();
  for (const name of [
    "Kochen-Wohnen", "Kochen-Essen-Wohnen", "Küche - Wohnen", "Kochen – Wohnen", "Kochen und Wohnen", "Küche | Wohnen",
    "Küche|Wohnen", "Kochen Wohnen", "Küche mit Wohnbereich", "Bad-WC und Schlafen",
  ]) {
    witness(checkRooms({ count: 2, rooms: named(name, "Schlafen", "Bad") }), CANNOT, name);
  }
  // still other rooms, whole or joined
  for (const name of ["Gäste-WC", "Gäste WC", "Bath room", "Storage room", "Abstell-Raum", "Bad-WC", "Flur und Abstellraum", "Bad 2", "Balkon Süd"]) {
    const got = checkRooms({ count: 1, rooms: named("Wohnen", name) });
    witness(got, AGREES, name);
    assert.equal(got.found, 1, name);
  }
  witness(checkRooms({ count: 1, rooms: named("Wohnen", "Küche mit Balkon") }), CANNOT, "Küche mit Balkon");
});

// ---------------------------------------------------------------- checker findings, repair round 3, and the closed lists

test("rooms: a service room with 'room' or 'Zimmer' in its name is never counted as a living room", async () => {
  const { checkRooms } = await checks();
  const run = (name) => checkRooms({ count: 2, rooms: named("Wohnen", "Schlafen", name, "Bad") });
  for (const name of ["Utility room", "Utility-Room", "Dressing room", "Storage room", "Bath room"]) witness(run(name), AGREES, name);
  for (const name of [
    "Shower room", "Laundry room", "Boiler room", "Powder room", "Cloak room", "Store room", "Wasch Zimmer", "Bade-Zimmer",
    "Dining room", "Esszimmer", "Room with a view", "Wohnen Zimmer", "Kochen Zimmer", "Balkonzimmer", "Hobby",
  ]) witness(run(name), CANNOT, name);
  for (const name of ["Zimmer", "Zimmer 3", "Room 2", "2. Zimmer", "Living room", "Child's room", "Study"])
    witness(checkRooms({ count: 3, rooms: named("Wohnen", "Schlafen", name, "Bad") }), AGREES, name);
});

test("size: an outdoor room with a qualifier before or after is not indoor area", async () => {
  const { checkSize, checkRooms } = await checks();
  const flat = (name) => [...FLAT, { names: [name], m2: 30 }];
  for (const name of [
    "Roof terrace", "Roof Terrace", "Süd Balkon", "Balkon Süd", "West Loggia", "Balcony south", "Dachgarten", "Garten",
    "Dachterrassenanteil", "Terrasse 2",
  ]) {
    witness(checkSize({ size: 60, rooms: flat(name), from: "bar" }), AGREES, name);
    witness(checkSize({ size: 80, rooms: flat(name), from: "bar" }), DIFFERS, name);
    witness(checkRooms({ count: 2, rooms: named("Wohnen", "Schlafen", name) }), AGREES, name);
  }
  for (const name of ["Wintergarten", "Veranda", "Balkonzimmer", "Dachterrassenzimmer", "Süd", "Roof", "Wohnen Terrasse", null])
    for (const size of [60, 80]) witness(checkSize({ size, rooms: flat(name).map((r) => ({ ...r, names: r.names.filter(Boolean) })), from: "bar" }), CANNOT, String(name));
});

// BH-044
test("scale: a number beside a room's name is an area, however near the wall it stands", async () => {
  const at = (room, text, down) => word(text, (room[0] + room[2]) / 2, room[1] + down, 44, 16);
  const words = [at(A, "Wohnen", 24), at(A, "14,57", 40), at(B, "Schlafen", 24), at(B, "9,30", 40)];
  const got = await scale({ words });
  assert.equal(got.from, null);
  assert.deepEqual(got.leftOut, [14.57, 9.3]);
});

// BH-044
test("scale: a number with a glued or lost unit is no dimension, and the result says a figure was left out", async () => {
  const mid = (room, text) => word(text, (room[0] + room[2]) / 2, (room[1] + room[3]) / 2, 44, 16);
  const after = (room, text) => word(text, (room[0] + room[2]) / 2 + 40, room[1] + 24, 24, 16);
  const under = (room, text) => word(text, (room[0] + room[2]) / 2, room[1] + 44, 44, 16);
  for (const [what, words] of [
    ["m glued", [wide(A, "14,57m"), wide(B, "9,30m")]],
    ["m? glued", [wide(A, "14,57m?"), wide(B, "9,30m?")]],
    ["m apart in the same word", [wide(A, "14,57 m"), wide(B, "9,30 m")]],
    ["m as its own word", [wide(A, "14,57"), after(A, "m"), wide(B, "9,30"), after(B, "m")]],
    ["no unit, in the middle of the room", [mid(A, "14,57"), mid(B, "9,30")]],
    ["no unit, under the room's name", [wide(A, "Wohnen"), under(A, "14,57"), wide(B, "Schlafen"), under(B, "9,30")]],
  ]) for (const size of [23.9, undefined]) {
    const got = await scale({ words, size });
    assert.equal(got.from, size ? "size" : null, what);
    assert.equal(got.candidate ?? null, null, what);
    assert.equal(got.leftOut.length, 2, what);
    assert.match(got.reason, /left out/, what);
  }
});

// ---------------------------------------------------------------- checker finding, repair round 4: two names, one room

// BH-044
test("rooms: one found room with two living room names cannot be counted", async () => {
  const { checkRooms, checkSize } = await checks();
  for (const names of [
    ["Schlafen", "Kind"], ["Zimmer 1", "Zimmer 2"], ["Schlafen/Kind"], ["Wohnen und Schlafen"], ["Living / Bedroom"],
    ["Schlafen Kind"], ["Kind 1 + Kind 2"], ["Arbeiten, Gästezimmer"], ["Child's room", "Study room"],
  ]) for (const count of [1, 2, 3, 4]) {
    const got = checkRooms({ count, rooms: named("Wohnen", names, "Bad") });
    witness(got, CANNOT, `${count}: ${names.join(" | ")}`);
    assert.match(got.reason, /two room names/);
  }
  for (const name of ["Living room", "Living-Room", "Child's room", "Study room", "Zimmer 2"])
    witness(checkRooms({ count: 2, rooms: named("Wohnen", name, "Bad") }), AGREES, name);
  // two names indoors leave the size as checkable as one
  witness(checkSize({ size: 60, rooms: [...FLAT, { names: ["Schlafen", "Kind"], m2: 30 }], from: "bar" }), DIFFERS, "indoor still");
});
