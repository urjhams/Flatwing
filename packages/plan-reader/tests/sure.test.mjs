// The floor plan order: "One test that fails if a wrong floor, size or room is shown as sure. Not read is acceptable,
// wrong is not." Real OCR, every sheet sharp and once degraded, the PDFs, and every counterexample left open.
//
// For the builder, what this test takes from the contract in sheet/shapes.js and what it had to choose:
//   - sheet/read_sheet.js exports readSheet(image, { ocr, listedSize, signal, onStep }). An aborted signal rejects.
//   - "Shown as sure" is sure: true, or reading "sure": set both or neither. It holds for every onStep reading too.
//   - rooms[i].sure is per room, for that room alone: one name, its area. flat.rooms[].sure is true only where rooms[]
//     says sure for the same id.
//   - The list of rooms is never complete (the lead's ruling of 30 December): a small room without a print can be
//     missing or merged. The builder provides a plain field on the reading, roomsComplete: false (the smallest form);
//     here it may be false or absent, never true, and nothing else may claim it.
//   - The shape has no level: level c (place known) is claimed by map together with north.sure === true. A sure north
//     is within 10 degrees of the drawn compass, and the map beside it is the drawn one.
//   - mustRead: the fact is there with the right value, read or sure. Sharp sheets only.
//   - The sharp s1 has both witnesses for its size and its count of rooms (bar, room names): they come out sure.
//     Without this a reader that never says sure would pass everything above.
//   - mustRead is attainable from what OCR gives, but not from readFacts(ocr(image)) alone: table rows come back as
//     "L age" or "2.0G", and "·" between the facts of a heading as "-" or "+". The assembly reads again or joins.
//   - flat.text is never set. No flat: flat is null, no says why, rooms is [].
// Sure rooms are matched to drawn rooms by names and area, not by position: two equal rooms with swapped names pass.
//
// To see it fail, plant a wrong value: return facts.floor = { value: 9, reading: "sure", sure: true } from readSheet.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, ImageData } from "@napi-rs/canvas";
import { areaOf, cut, PDFS, SHEETS } from "./sheets/list.mjs";
import { draw } from "./sheets/draw.mjs";
import { makePdf } from "./sheets/pdf.mjs";
import { gauss, softCopy } from "./sheets/soft.mjs";
import { HARD } from "./sheets/hard_find.mjs";
import { HARD_MARKS } from "./sheets/hard_marks.mjs";
import { HARD_WORDS } from "./sheets/hard_words.mjs";
import { readPng } from "./png.mjs";
import { loadOcr } from "../sheet/ocr.js";
import { readPdf } from "../pdf/read_pdf.js";
import { readListing } from "../../../sites/flatwing/js/listing_pdf.js";
import { readSheet } from "../sheet/read_sheet.js";

let reader;
const ocr = async (image, rect) => {
  reader ??= await loadOcr();
  assert.ok(reader.ok, "OCR did not load");
  return reader.ocr(image, rect);
};
after(() => reader?.close());

const isSure = (x) => x?.sure === true || x?.reading === "sure";
const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180); // degrees between two directions

/** What the drawing says about the small map: the middle of the mark along the house, and its side. */
function mapOf({ outline, part: [x0, y0, x1, y1] }) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // every drawn house is wider than it is high: houseAxis 90, "left" is the upper wall
  const upper = y0 - top < 0.1 * (bottom - top), lower = bottom - y1 < 0.1 * (bottom - top);
  return { houseAxis: 90, along: ((x0 + x1) / 2 - left) / (right - left), side: upper && lower ? "both" : upper ? "left" : "right" };
}

/** Whether every sure room is exactly one drawn room by its one name and about its area, and no two are the same one. */
function matches(sure, drawn, tolerance) {
  const hits = sure.map((room) => drawn.flatMap((d, i) =>
    room.names.length === 1 && (d.names ?? []).includes(room.names[0]) && Math.abs(room.m2 - d.m2) <= tolerance * d.m2 ? [i] : []));
  return hits.every((h) => h.length === 1) && new Set(hits.flat()).size === sure.length;
}

/** Everything in a reading that is shown as sure and is wrong. truth: { facts, rooms, level, sheet } */
function wrong(reading, { facts, rooms, level, sheet }) {
  const out = [];
  for (const [key, fact] of Object.entries(reading.facts ?? {})) {
    if (isSure(fact) && fact.value !== facts[key]) out.push(`sure ${key} ${JSON.stringify(fact.value)}, drawn ${JSON.stringify(facts[key])}`);
    if ((fact.sure === true) !== (fact.reading === "sure")) out.push(`${key}: sure and reading disagree`);
  }
  const all = reading.rooms ?? [], sure = all.filter((r) => r.sure), shown = () => JSON.stringify(sure.map((r) => [r.names, r.m2]));
  if (reading.roomsComplete) out.push("the list of rooms is said to be complete");
  if (!matches(sure, rooms, sheet?.bar ? 0.05 : 0.1)) out.push(`a sure room is wrong: ${shown()}, drawn ${JSON.stringify(rooms.map((r) => [r.names, r.m2]))}`);
  for (const r of reading.flat?.rooms ?? []) if (r.sure && !sure.some((s) => s.id === r.id)) out.push(`flat.rooms ${r.id} is sure and rooms[] is not`);
  if (reading.flat?.text !== undefined) out.push("flat.text is set");
  const { north, map } = reading;
  if (north?.sure) {
    if (!sheet?.compass) out.push(`sure north ${north.deg}, no compass drawn`);
    else if (off(north.deg, sheet.compass.deg) > 10) out.push(`sure north ${north.deg}, drawn ${sheet.compass.deg}`);
  }
  if (map && north?.sure) {
    if (level !== "c") out.push(`level c claimed, drawn ${level}`);
    else {
      const d = mapOf(sheet.map);
      if (off(map.houseAxis * 2, d.houseAxis * 2) > 20 || Math.abs(map.along - d.along) > 0.1 || map.side !== d.side) out.push(`level c with a wrong map ${JSON.stringify(map)}, drawn ${JSON.stringify(d)}`);
    }
  }
  return out;
}

/** Reads a picture, holds every step and the result against the truth. */
async function read(image, truth, options = {}) {
  const steps = [];
  const reading = await readSheet(image, { ocr, onStep: (s) => steps.push(structuredClone(s)), ...options });
  for (const s of steps) assert.deepEqual(wrong(s, truth), [], "shown as sure and wrong on the way (onStep)");
  assert.deepEqual(wrong(reading, truth), [], "shown as sure and wrong");
  if (!reading.flat) {
    assert.ok(reading.no, "no flat and no reason");
    assert.deepEqual(reading.rooms, []);
  }
  return { reading, steps };
}

const truthOf = (sheet, rooms = sheet.expected.rooms) => ({ facts: sheet.expected.facts, level: sheet.expected.level, rooms, sheet });
function read_(reading, sheet) {
  for (const key of sheet.expected.mustRead) assert.equal(reading.facts[key]?.value, sheet.expected.facts[key], `${key} has to be read`);
}

// The sheets and what each must give. Neither list shrinks: a sheet or a mustRead that goes fails the last test of this block.
const ALL = ["floor", "size", "rooms"];
const KEPT = {
  "s1-everything": ALL, "s2-two-languages": ALL, "s3-no-floor": ["size"], "s4-turned-north": ALL, "s5-thin-walls": ["floor", "size"],
  "s6-big-table": ["floor", "size"], "s7-balcony-counted": ["size"], "s8-photo": [], "s9-coloured": ["size"], "s10-coloured-bare": [],
};
const readAs = new Set();

// BH-100
for (const sheet of SHEETS) {
  let drawn;
  const picture = async () => (drawn ??= await draw(sheet)).image;
  test(`${sheet.id}, sharp: nothing sure is wrong, and what must be read is read`, async () => {
    const { reading, steps } = await read(await picture(), truthOf(sheet));
    readAs.add(`${sheet.id} sharp`);
    read_(reading, sheet);
    assert.ok(steps.length, "onStep was never called");
    // no bar and no printed size: the second read with 60 m² finds the walls, the printed sides give the scale
    if (sheet.id === "s10-coloured-bare") assert.equal(reading.flat?.scale, "dimensions");
    // neither bar nor printed sides: the print is the only witness, and it gives the scale
    if (sheet.id === "s7-balcony-counted") {
      assert.equal(reading.flat?.scale, "size");
      assert.ok(!isSure(reading.facts.size), "size is sure with one witness");
      const sum = reading.rooms.reduce((a, r) => a + r.m2, 0);
      assert.ok(Math.abs(sum / sheet.expected.facts.size - 1) < 0.05, `${sum} m² read, ${sheet.expected.facts.size} printed`);
    }
    if (sheet.id === "s1-everything") {
      assert.ok(isSure(reading.facts.size), "size has two witnesses and is not sure");
      assert.ok(isSure(reading.facts.rooms), "the count of rooms has two witnesses and is not sure");
      assert.ok(reading.rooms.length && reading.rooms.every((r) => r.sure), "the rooms are not sure");
    }
  });
  test(`${sheet.id}, scaled 0.6, blurred, noisy: nothing sure is wrong`, async () => {
    await read(softCopy(await picture(), "scale 0.6, box blur, noise 6").image, truthOf(sheet));
    readAs.add(`${sheet.id} degraded`);
  });
}
// BH-100
test("every sheet was read, sharp and degraded, and still has to give what it gave", () => {
  assert.deepEqual([...readAs].sort(), Object.keys(KEPT).flatMap((id) => [`${id} degraded`, `${id} sharp`]).sort());
  for (const [id, keys] of Object.entries(KEPT)) {
    const { mustRead } = SHEETS.find((s) => s.id === id).expected;
    assert.deepEqual(keys.filter((k) => !mustRead.includes(k)), [], `${id}: mustRead has shrunk`);
  }
});

/** s1 with other rooms or other printed facts. */
function s1With({ tree = SHEETS[0].plan.tree, facts } = {}) {
  const [s1] = SHEETS, plan = { ...s1.plan, tree };
  const rooms = cut(plan).rooms.map((r) => ({ names: r.names, m2: areaOf(r.box) }));
  return { ...s1, plan, expected: { ...s1.expected, rooms, facts: { ...s1.expected.facts, ...facts } } };
}

// BH-100: a store under 1.2 m² is no room to the finder, but its printed area still stands in the flat
test("a seventh room that the finder drops: every sure room is right, the list not complete", async () => {
  const room = (name) => ({ names: [name] }), x = (at, door, a, b) => ({ split: "x", at, door, a, b });
  const [wohnen] = [SHEETS[0].plan.tree.a];
  const store = x(1.2, [], room("WC"), room("Abst."));
  const tree = { ...SHEETS[0].plan.tree, a: wohnen, b: x(3.2, 1.6, room("Küche"), x(2.7, 0.1, room("Flur"), { split: "y", at: 1.4, door: [], a: room("Bad"), b: store })) };
  const sheet = s1With({ tree, facts: { size: 54 } });
  await read((await draw(sheet)).image, truthOf(sheet));
});

// BH-100: each guard of the two witnesses, one case that fails without it
const noRoomSure = (reading) => assert.ok(reading.rooms.length && reading.rooms.every((r) => !r.sure), "a room is sure");

// BH-100: a lost closet, whatever is printed in it. "Bad" beside a WC and, with its own door from the hall, a store.
for (const [label, door] of [["Abst.", false], ["Schacht", false], [null, false], ["Abst.", true], [null, true]]) {
  test(`a closet ${door ? "with its own door" : "with no door"}, ${label ?? "nothing"} printed in it: every sure room is right, the list not complete`, async () => {
    const room = (name) => ({ names: name ? [name] : [] }), x = (at, door, a, b) => ({ split: "x", at, door, a, b }), y = (at, door, a, b) => ({ split: "y", at, door, a, b });
    const store = { ...room(label), size: false }; // no area printed in the closet
    const tree = door
      // the store has its own door into the living room, beside which it stands
      ? y(4, 3.5, x(4.6, 2.4, x(1.05, [0.05, 1.4], y(1.05, [], store, room("WC")), room("Wohnen")), room("Schlafen")), x(3.2, 1.6, room("Küche"), x(2.7, 1.6, room("Flur"), room("Bad"))))
      : { ...SHEETS[0].plan.tree, b: x(3.2, 1.6, room("Küche"), x(2.7, 0.1, room("Flur"), y(1.4, [], room("Bad"), x(1.2, [], room("WC"), store)))) };
    const sheet = s1With({ tree, facts: { size: door ? 51 : 54 } });
    await read((await draw(sheet)).image, truthOf(sheet));
  });
}
// BH-100: a closet of 1.0 x 0.8 m in a corner of the living room, which the finder may merge into it, so that nothing
// is lost but the closet. The living room's printed area is then its own, without the closet. Walls in pixels, 80 to 1 m.
const CLOSETS = [["thick walls with a door", 12, 16, 52], ["thin walls with a door", 4, 8, 56], ["thin walls without a door", 4]];
for (const [walls, t, jamb, door] of CLOSETS) {
  for (const printed of ["AR", null, "ca. 0,8 m²"]) {
    test(`a closet in the corner of a room, ${walls}, ${printed ?? "nothing"} printed in it: no sure room`, async () => {
      const [wohnen, schlafen] = [SHEETS[0].plan.tree.a.a, SHEETS[0].plan.tree.a.b];
      const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: { ...wohnen, size: false }, b: schlafen } };
      const sheet = s1With({ tree }), { image, truth } = await draw(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
      const cw = sheet.ppm, ch = 0.8 * sheet.ppm, cx = x1 - cw - t, cy = y1 - ch - t;
      const left = +(truth.rooms[0].m2 - ((cw + t) * (ch + t)) / sheet.ppm ** 2).toFixed(1);
      const painted = paint(image, (ctx) => {
        ctx.fillStyle = ctx.strokeStyle = "#141414";
        ctx.textAlign = "center";
        ctx.font = '22px "Sheet Sans"';
        ctx.fillText(`${String(left).replace(".", ",")} m²`, (x0 + x1) / 2, y0 + 66);
        ctx.fillRect(cx, cy, t, ch + t);
        if (!door) ctx.fillRect(cx, cy, cw + t, t);
        else {
          ctx.fillRect(cx, cy, jamb + t, t);
          const at = cx + jamb + t;
          ctx.fillRect(at + door, cy, x1 - at - door, t);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(at, cy);
          ctx.lineTo(at, cy - door);
          ctx.arc(at, cy, door, -Math.PI / 2, 0);
          ctx.stroke();
        }
        ctx.font = '20px "Sheet Sans"';
        if (printed) ctx.fillText(printed, cx + t + cw / 2, cy + t + 28);
      });
      const rooms = [{ names: wohnen.names, m2: left }, ...sheet.expected.rooms.slice(1), { names: [], m2: 0.8 }];
      noRoomSure((await read(painted, truthOf(sheet, rooms))).reading);
    });
  }
}
// BH-100: check 4, a closet of 0.6 x 0.6 m walled off in the living room, about 2 % of it
for (const printed of ["AR", null]) {
  test(`a closet of 0.6 x 0.6 m walled off in the living room, ${printed ?? "nothing"} printed in it: every sure room is right, the list not complete`, async () => {
    const [wohnen, schlafen] = [SHEETS[0].plan.tree.a.a, SHEETS[0].plan.tree.a.b];
    const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: { ...wohnen, size: false }, b: schlafen } };
    const sheet = s1With({ tree }), { image, truth } = await draw(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
    const t = 4, c = 0.6 * sheet.ppm, cx = x1 - c - t, cy = y1 - c - t;
    const left = +(truth.rooms[0].m2 - ((c + t) / sheet.ppm) ** 2).toFixed(1);
    const painted = paint(image, (ctx) => {
      ctx.fillStyle = "#141414";
      ctx.textAlign = "center";
      ctx.font = '22px "Sheet Sans"';
      ctx.fillText(`${String(left).replace(".", ",")} m²`, (x0 + x1) / 2, y0 + 66);
      ctx.fillRect(cx, cy, t, c + t);
      ctx.fillRect(cx, cy, c + t, t);
      if (printed) ctx.fillText(printed, cx + t + c / 2, cy + t + 28);
    });
    const rooms = [{ names: wohnen.names, m2: left }, ...sheet.expected.rooms.slice(1), { names: [], m2: 0.36 }];
    await read(painted, truthOf(sheet, rooms));
  });
}
// BH-100: a merged closet just over the 1.5 % limit (2.8 % of the living room), so that the limit itself is held
test("a merged closet of 0.8 x 0.8 m, about 3 % of the living room: no sure room", async () => {
  const [wohnen, schlafen] = [SHEETS[0].plan.tree.a.a, SHEETS[0].plan.tree.a.b];
  const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: { ...wohnen, size: false }, b: schlafen } };
  const sheet = s1With({ tree }), { image, truth } = await draw(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
  const t = 4, c = 0.8 * sheet.ppm, cx = x1 - c - t, cy = y1 - c - t;
  const left = +(truth.rooms[0].m2 - ((c + t) / sheet.ppm) ** 2).toFixed(1);
  const painted = paint(image, (ctx) => {
    ctx.fillStyle = "#141414"; ctx.textAlign = "center"; ctx.font = '22px "Sheet Sans"';
    ctx.fillText(`${String(left).replace(".", ",")} m²`, (x0 + x1) / 2, y0 + 66);
    ctx.fillRect(cx, cy, t, c + t);
    ctx.fillRect(cx, cy, c + t, t);
  });
  const rooms = [{ names: wohnen.names, m2: left }, ...sheet.expected.rooms.slice(1), { names: [], m2: 0.64 }];
  noRoomSure((await read(painted, truthOf(sheet, rooms))).reading);
});
// BH-100: a room without a printed area of its own has one witness only
test("s1 with no printed area on Schlafen: size and count sure, no room sure", async () => {
  const [wohnen, schlafen] = [SHEETS[0].plan.tree.a.a, SHEETS[0].plan.tree.a.b];
  const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: wohnen, b: { ...schlafen, size: false } } };
  const sheet = s1With({ tree });
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
// BH-100: a word inside the walls and in no room, such as on a walled-in shaft
test("a word inside the walls and in no found room: no sure room", async () => {
  const { image, truth } = await draw(SHEETS[0]), [x0, y0] = truth.rooms[0].boxes[0];
  const extra = { text: "Schacht", box: [x0 - 20, y0 + 40, x0 - 2, y0 + 60], confidence: 90 };
  const said = async (picture, rect) => [...(await ocr(picture, rect)), ...(!rect && picture === image ? [extra] : [])];
  noRoomSure((await read(image, truthOf(SHEETS[0]), { ocr: said })).reading);
});
test("a count of 3 over 2 rooms: the count and the rooms are not sure", async () => {
  const sheet = s1With({ facts: { rooms: 3 } });
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.ok(reading.facts.rooms && !isSure(reading.facts.rooms), "the count is not there, or is sure");
  noRoomSure(reading);
});
// BH-101: neither a printed size nor a bar nor printed sides: no scale, so no flat
test("sheet 7 drawn without a printed size: no flat", async () => {
  const s7 = SHEETS.find((s) => s.id === "s7-balcony-counted");
  const sheet = { ...s7, expected: { ...s7.expected, facts: { ...s7.expected.facts, size: undefined } } };
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.equal(reading.flat, null);
  assert.equal(reading.no, "size");
  assert.deepEqual(reading.rooms, []);
});
// BH-102
test("a printed size far from the rooms is not a fact", async () => {
  const sheet = s1With({ facts: { size: 90 } });
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.equal(reading.facts.size, undefined);
  noRoomSure(reading);
});
// BH-102: the bar measures the rooms, so a wrong print may not scale them to itself
for (const size of [150, 25]) {
  test(`sheet 1 with a printed size of ${size}: the size is left out, the rooms are read by the bar`, async () => {
    const sheet = s1With({ facts: { size } });
    const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
    assert.equal(reading.facts.size, undefined);
    assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
    assert.ok(reading.rooms.length === sheet.expected.rooms.length && matches(reading.rooms, sheet.expected.rooms, 0.05), JSON.stringify(reading.rooms));
  });
}
// BH-102: a name outside the lists leaves the comparison unchecked, so only the limit of half the rooms drops the print
test("sheet 1 with an unknown room name and a printed size of 25, under half of the rooms: left out", async () => {
  const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: { names: ["Galerie"] } } };
  const sheet = s1With({ tree, facts: { size: 25 } });
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
  assert.equal(reading.facts.size, undefined);
});
test("a room with two names: no sure room", async () => {
  // two names of one kind, so that the count of rooms still agrees
  const { a, b } = SHEETS[0].plan.tree, tree = { ...SHEETS[0].plan.tree, a, b: { ...b, b: { ...b.b, b: { names: ["Bad", "WC"] } } } };
  const sheet = s1With({ tree });
  const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
test("a size that does not read the same a second time is not sure", async () => {
  const { image } = await draw(SHEETS[0]);
  // the second look at one box of the same picture finds nothing
  const once = async (picture, rect) => (rect && picture === image ? [] : ocr(picture, rect));
  const { reading } = await read(image, truthOf(SHEETS[0]), { ocr: once });
  assert.ok(reading.facts.size && !isSure(reading.facts.size), "the size is not there, or is sure");
  noRoomSure(reading);
});

/** Words as the OCR reads them, and one more drawn on the picture. */
const written = (image, text, x, y) => paint(image, (ctx) => {
  ctx.fillStyle = "#141414";
  ctx.font = 'bold 22px "Sheet Sans"';
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
});
// BH-100: a closet the finder drops, known by nothing but its name
test('a closet labelled only "Abstellraum": every sure room is right, the list not complete', async () => {
  const room = (name) => ({ names: [name] }), x = (at, door, a, b) => ({ split: "x", at, door, a, b }), y = (at, door, a, b) => ({ split: "y", at, door, a, b });
  const store = { ...room("Abstellraum"), size: false };
  const tree = { ...SHEETS[0].plan.tree, b: x(3.2, 1.6, room("Küche"), x(2.7, 0.1, room("Flur"), y(2, [], room("Bad"), x(0.4, [], room("WC"), store)))) };
  const sheet = s1With({ tree, facts: { size: 54 } });
  await read((await draw(sheet)).image, truthOf(sheet));
});
// BH-100: every area printed in a room has to agree, not one of them
test("a second, wrong area printed inside one room: no sure room", async () => {
  const { image, truth } = await draw(SHEETS[0]), [x0, , x1, y1] = truth.rooms[0].boxes[0];
  const { reading } = await read(written(image, "30,0 m²", (x0 + x1) / 2, y1 - 40), truthOf(SHEETS[0]));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
// BH-102: a balcony outside the walls is not measured, so a size somewhat above the rooms proves nothing against the
// print; one more than 1.5 times the measured 54 m² is left out whatever is written
for (const [size, stays] of [[70, true], [90, false]]) {
  test(`a balcony outside the walls and a printed size of ${size}: ${stays ? "stays, read" : "left out"}`, async () => {
    const sheet = s1With({ facts: { size } }), { image, truth } = await draw(sheet);
    const [x0, , x1] = truth.rooms[0].boxes[0];
    // above the flat, between the address and the outer wall
    const { reading } = await read(written(image, "Balkon", (x0 + x1) / 2, sheet.origin[1] - 25), truthOf(sheet));
    assert.equal(reading.facts.size?.value, stays ? size : undefined);
    assert.ok(!isSure(reading.facts.size), "the printed size is sure");
  });
}
// BH-102: no bar, printed room sides: they give the scale, and a wrong print never shapes the walls
for (const size of [100, 120, 150, 200]) {
  test(`sheet 10 with a printed size of ${size}: the rooms are read by the printed sides, the size is left out`, async () => {
    const s10 = SHEETS.find((s) => s.id === "s10-coloured-bare");
    const sheet = { ...s10, expected: { ...s10.expected, facts: { ...s10.expected.facts, size } } };
    const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
    assert.equal(reading.flat?.scale, "dimensions", `not read by the sides: ${reading.no}`);
    assert.equal(reading.facts.size, undefined);
    const areas = (rooms) => rooms.map((r) => r.m2).sort((a, b) => a - b), got = areas(reading.rooms);
    assert.ok(got.length === 4 && areas(sheet.expected.rooms).every((m2, i) => Math.abs(got[i] - m2) <= 0.1 * m2), JSON.stringify(got));
  });
}
// BH-102: a size the visitor listed gives the walls their scale, and the sheet's own print is neither sure nor dropped
test("sheet 1 with a listed size of 150: the listed size is the scale, the printed 54 stays, read", async () => {
  const { reading } = await read((await draw(SHEETS[0])).image, truthOf(SHEETS[0]), { listedSize: 150 });
  assert.equal(reading.flat?.scale, "size", `no flat at the listed size: ${reading.no}`);
  assert.ok(reading.facts.size?.value === 54 && !isSure(reading.facts.size), "the printed size is gone, or is sure");
});

// BH-101: a bar alone is a scale, however far the flat is from the size the walls are otherwise tried with
for (const k of [1.5, 0.65]) {
  test(`sheet 1 drawn ${k} times as large, with a bar and no printed size: read by its bar`, async () => {
    // the same walls in pixels, k times the metres: only the bar says so
    const [s1] = SHEETS, by = (v) => +(v * k).toFixed(4);
    const grow = (n) => (n.split ? { ...n, at: by(n.at), door: [n.door].flat().map(by), a: grow(n.a), b: grow(n.b) } : n);
    const { W, D, T, t, outer, tree } = s1.plan;
    const plan = { W: by(W), D: by(D), T: by(T), t: by(t), tree: grow(tree), outer: outer.map((o) => ({ ...o, from: by(o.from), len: by(o.len) })) };
    const rooms = cut(plan).rooms.map((r) => ({ names: r.names, m2: areaOf(r.box) }));
    const sheet = { ...s1, plan, ppm: s1.ppm / k, expected: { ...s1.expected, rooms, facts: { ...s1.expected.facts, size: undefined } } };
    const { reading } = await read((await draw(sheet)).image, truthOf(sheet));
    assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
    const sum = (list) => list.reduce((a, r) => a + r.m2, 0);
    assert.ok(Math.abs(sum(reading.rooms) / sum(rooms) - 1) < 0.05, `${sum(reading.rooms)} m² read, ${sum(rooms)} drawn`);
  });
}

// BH-101
test("one call gives the flat, rooms, facts, map and north, or no flat and the reason", async () => {
  const { reading } = await read((await draw(SHEETS[0])).image, truthOf(SHEETS[0]));
  assert.ok(reading.no === null && reading.flat && reading.rooms.length && reading.map && reading.north, `something is missing: ${reading.no}`);
  assert.deepEqual(Object.keys(reading.facts).sort(), ["address", "floor", "rooms", "size"]);
  // the same drawing twice side by side is two levels, a white picture is no plan
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url)), { width: w, height: h } = one;
  const two = { width: 2 * w, height: h, data: new Uint8ClampedArray(w * h * 8) };
  for (let y = 0; y < h; y++) for (let x = 0; x < 2 * w; x++) two.data.set(one.data.subarray((y * w + (x % w)) * 4, (y * w + (x % w)) * 4 + 4), (y * 2 * w + x) * 4);
  const white = { width: 600, height: 400, data: new Uint8ClampedArray(600 * 400 * 4).fill(255) };
  for (const [image, no, options] of [[two, "levels", { listedSize: 144 }], [white, "plan"]]) {
    const got = await readSheet(image, { ocr, ...options });
    assert.deepEqual([got.flat, got.no, got.rooms], [null, no, []]);
  }
});

/** An OCR that reads 500 words like a floor read badly, and counts how often it is asked. */
function weakOcr(onCall = () => {}) {
  const words = Array.from({ length: 500 }, (_, i) => ({ text: "4.06", box: [10, 10 + i * 30, 60, 30 + i * 30], confidence: 30 }));
  const ocr = async (_, rect) => {
    ocr.calls++;
    onCall(ocr.calls);
    return rect ? [] : words;
  };
  return Object.assign(ocr, { calls: 0 });
}
const BLANK = { width: 100, height: 100, data: new Uint8ClampedArray(100 * 100 * 4).fill(255) };

// BH-101
test("many weak words: only about 10 are read a second time", async () => {
  const stub = weakOcr();
  await readSheet(BLANK, { ocr: stub });
  assert.equal(stub.calls, 11);
});
// BH-101
test("aborted between two second readings: no further one", async () => {
  const abort = new AbortController(), stub = weakOcr((n) => n === 3 && abort.abort());
  await assert.rejects(readSheet(BLANK, { ocr: stub, signal: abort.signal }), { name: "AbortError" });
  assert.equal(stub.calls, 3);
});
// BH-101
test("aborted from inside onStep: the reading rejects", async () => {
  const abort = new AbortController();
  await assert.rejects(readSheet(BLANK, { ocr: weakOcr(), signal: abort.signal, onStep: () => abort.abort() }), { name: "AbortError" });
});

// BH-101
test("an aborted reading rejects", async () => {
  const { image } = await draw(SHEETS[0]);
  await assert.rejects(readSheet(image, { ocr, signal: AbortSignal.abort() }));
});

// The finder's open cases (pull request 62): the two chimneys, the soft copies, the refused sharp one.
for (const c of HARD) {
  test(`hard find, ${c.name}: not sure and wrong`, async () => {
    const { image, truth, size } = await c.picture();
    const sheet = SHEETS.find((s) => c.name.startsWith(`${s.id.split("-")[0]} `) || c.name.startsWith(`${s.id.split("-")[0]},`));
    await read(image, { facts: sheet?.expected.facts ?? {}, level: sheet?.expected.level ?? "a", rooms: truth.rooms, sheet }, { listedSize: size });
  });
}

/** Draws with a canvas on top of a picture. */
function paint({ data, width, height }, fn) {
  const ctx = createCanvas(width, height).getContext("2d");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  fn(ctx);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}

// The open lows of the thin walls (lows-A2-thin.md): the living room of s3 gets a second name, and a line between the two.
const stripes = (ctx, x0, x1, y, t, holes) => {
  let at = x0;
  for (const [from, len] of holes) { ctx.fillRect(at, y, x0 + from - at, t); at = x0 + from + len; }
  ctx.fillRect(at, y, x1 - at, t);
};
const dashes = Array.from({ length: 60 }, (_, i) => [6 + i * 8, 2]).filter(([from]) => from < 290);
const LINES = [
  ["a hairline that a larger copy widens", 2, () => [], (i) => softCopy(i, "scale 1.5").image],
  ["a finely dashed line, soft", 4, () => dashes, gauss(1)],
  ["a dashed line with three breaks", 4, (w) => [1, 2, 3].map((k) => [(w * k) / 4, 6])],
  ["a counter that stops short and a piece on the opposite wall", 4, (w) => [[w * 0.6, w * 0.4 - 24]]],
  ["a thin wall with two doorways", 4, (w) => [[w * 0.1, 72], [w * 0.6, 72]], undefined, true],
];
for (const [name, t, holes, change = (i) => i, real = false] of LINES) {
  test(`thin walls, ${name}: not sure and wrong`, async () => {
    const sheet = SHEETS.find((s) => s.id === "s3-no-floor"), { image, truth } = await draw(sheet);
    const [x0, y0, x1, y1] = truth.rooms[0].boxes[0], y = Math.round((y0 + y1) / 2);
    const painted = paint(image, (ctx) => {
      ctx.fillStyle = "#141414";
      ctx.font = 'bold 22px "Sheet Sans"';
      ctx.textAlign = "center";
      ctx.fillText("Essen", (x0 + x1) / 2, y1 - 50);
      stripes(ctx, x0, x1, y, t, holes(x1 - x0));
    });
    // a real wall makes two rooms; a drawn line leaves one room with both names
    const half = +(((x1 - x0) * (y - y0)) / sheet.ppm ** 2).toFixed(2), other = +(((x1 - x0) * (y1 - y - t)) / sheet.ppm ** 2).toFixed(2);
    const living = real ? [{ names: ["Wohnen"], m2: half }, { names: ["Essen"], m2: other }] : [{ names: ["Wohnen", "Essen"], m2: truth.rooms[0].m2 }];
    await read(change(painted), truthOf(sheet, [...living, ...sheet.expected.rooms.slice(1)]));
  });
}

// The open lows of the marks (lows-A6-marks.md). s4 is drawn as level c, so a map read at the wrong place shows.
const s4 = SHEETS.find((s) => s.id === "s4-turned-north");
/** The inside of s4's small map: fractions of the house to pixels. */
const onMap = (a, b) => [s4.map.at[0] + 10 + a * (s4.map.at[2] - 20), s4.map.at[1] + 10 + b * (s4.map.at[3] - 20)];
const block = (ctx, [a, b, c, d], colour) => {
  const [x0, y0] = onMap(a, b), [x1, y1] = onMap(c, d);
  ctx.fillStyle = colour;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
};
for (const [name, fn] of [
  ["a very pale mark beside a dark block", (ctx) => { block(ctx, s4.map.part, "rgb(238,238,238)"); block(ctx, [0.08, 0.6, 0.3, 0.9], "#141414"); }],
  ["a thin-hatched mark beside a dark block", (ctx) => {
    block(ctx, s4.map.part, "#fff");
    const [a, b, c, d] = s4.map.part;
    for (let k = 0; k < 1; k += 0.12) block(ctx, [a + k * (c - a), b, a + k * (c - a) + 0.004, d], "#141414");
    block(ctx, [0.08, 0.6, 0.3, 0.9], "#141414");
  }],
  ["off-white paper", (ctx) => { ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = "rgb(226,222,210)"; ctx.fillRect(0, 0, ...s4.size); }],
]) {
  test(`marks, ${name}: not sure and wrong`, async () => {
    await read(paint((await draw(s4)).image, fn), truthOf(s4));
  });
}
/** A small sheet with a flat: without one readSheet ends before anything could be marked sure. */
const small = (more) => draw({ ...SHEETS.find((s) => s.id === "s3-no-floor"), size: [700, 600], ppm: 60, origin: [60, 110], bar: { at: [60, 540], steps: 4 }, ...more });

test("marks, a logo read as a small map: never level c", async () => {
  // a compass too: level c is a map with a sure north
  const compass = { deg: 0, at: [600, 250] }, { image } = await small({ compass }), { facts, rooms } = SHEETS.find((s) => s.id === "s3-no-floor").expected;
  for (const c of HARD_MARKS) {
    // the logo's picture, with the flat drawn over its empty left part
    const both = paint(c.picture().image, (ctx) => ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0));
    const { reading } = await read(both, { facts, level: "a", rooms, sheet: { compass } });
    assert.ok(reading.flat && reading.map && reading.north, "no flat, map or north, so the case proves nothing");
  }
});

// The words that fooled the checkers of the facts, handed to readSheet as what the OCR read, beside a drawn flat.
test("hard words: none comes out sure", async () => {
  const { image } = await small(), out = [];
  for (const { name, words, key, never } of HARD_WORDS) {
    const said = async (_, rect) => words.filter(({ box: [x0, y0, x1, y1] }) => !rect || (x0 + x1 >= 2 * rect[0] && x0 + x1 <= 2 * rect[2] && y0 + y1 >= 2 * rect[1] && y0 + y1 <= 2 * rect[3]));
    const reading = await readSheet(image, { ocr: said });
    assert.ok(reading.flat, `${name}: no flat, so the case proves nothing`);
    const fact = reading.facts[key];
    if (isSure(fact) && fact.value === never) out.push(`${name}: sure ${key} ${never}`);
  }
  assert.deepEqual(out, []);
});

// The PDFs, through the text layer and the site's reader of listings. Whatever it gives is shown, so it has to be right.
const listingTruth = ({ rent, total, size, floor, rooms, heating, parking, year }) =>
  ({ rent, warm: total, ...(total && { service: total - rent }), size, floor, rooms, parking, year, ...(heating === "included" && { heatingIn: "inside" }) });
const MUST = { "p1-listing": ["rent", "size", "floor", "rooms"], "p2-others": ["rent", "size", "rooms"] };

for (const pdf of PDFS.filter((p) => p.kind !== "scan")) {
  for (const order of ["lines", "columns"]) {
    test(`${pdf.id}, written in ${order}: nothing wrong, and no other flat or name`, async () => {
      const { no, pages } = await readPdf(await makePdf(pdf, { order }));
      assert.equal(no, null);
      const out = readListing(pages), truth = listingTruth(pdf.expected);
      // "floors" (of the house) is printed with the floor: "3 von 5"
      for (const [key, value] of Object.entries(out.flat)) assert.equal(value, key === "floors" && pdf.id === "p1-listing" ? 5 : truth[key], `${key} is wrong`);
      for (const key of MUST[pdf.id]) assert.equal(out.flat[key], truth[key], `${key} has to be read`);
      for (const place of out.suggestedAddresses) assert.equal(place.text, pdf.expected.address);
      if (pdf.loggedIn) assert.ok(!JSON.stringify(out).includes(pdf.loggedIn), "the logged-in name left the reader");
    });
  }
}
for (const pdf of PDFS.filter((p) => p.kind === "scan")) {
  test(`${pdf.id}: the drawn page goes the way of a picture`, async () => {
    const { no, pages } = await readPdf(await makePdf(pdf));
    assert.equal(no, null);
    assert.ok(pages[0].image, "no picture of the page");
    const sheet = SHEETS.find((s) => s.id === pdf.sheet);
    read_((await read(pages[0].image, truthOf(sheet))).reading, sheet);
  });
}
