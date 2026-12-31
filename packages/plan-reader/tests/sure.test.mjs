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
import test from "node:test";
import assert from "node:assert/strict";
import { areaOf, cut, SHEETS } from "./sheets/list.mjs";
import { softCopy } from "./sheets/soft.mjs";
import { readPng } from "./png.mjs";
import { readSheet } from "../sheet/read_sheet.js";
import { drawOnce } from "./sheets/once.mjs";
import { ocr, isSure, off, matches, wrong, read, truthOf, read_, paint } from "./sure_shared.mjs";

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
  const picture = async () => (drawn ??= await drawOnce(sheet)).image;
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
  await read((await drawOnce(sheet)).image, truthOf(sheet));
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
    await read((await drawOnce(sheet)).image, truthOf(sheet));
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
      const sheet = s1With({ tree }), { image, truth } = await drawOnce(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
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
    const sheet = s1With({ tree }), { image, truth } = await drawOnce(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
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
  const sheet = s1With({ tree }), { image, truth } = await drawOnce(sheet), [x0, y0, x1, y1] = truth.rooms[0].boxes[0];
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
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
// BH-100: a word inside the walls and in no room, such as on a walled-in shaft
test("a word inside the walls and in no found room: no sure room", async () => {
  const { image, truth } = await drawOnce(SHEETS[0]), [x0, y0] = truth.rooms[0].boxes[0];
  const extra = { text: "Schacht", box: [x0 - 20, y0 + 40, x0 - 2, y0 + 60], confidence: 90 };
  const said = async (picture, rect) => [...(await ocr(picture, rect)), ...(!rect && picture === image ? [extra] : [])];
  noRoomSure((await read(image, truthOf(SHEETS[0]), { ocr: said })).reading);
});
test("a count of 3 over 2 rooms: the count and the rooms are not sure", async () => {
  const sheet = s1With({ facts: { rooms: 3 } });
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.ok(reading.facts.rooms && !isSure(reading.facts.rooms), "the count is not there, or is sure");
  noRoomSure(reading);
});
// BH-101: neither a printed size nor a bar nor printed sides: no scale, so no flat
test("sheet 7 drawn without a printed size: no flat", async () => {
  const s7 = SHEETS.find((s) => s.id === "s7-balcony-counted");
  const sheet = { ...s7, expected: { ...s7.expected, facts: { ...s7.expected.facts, size: undefined } } };
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.equal(reading.flat, null);
  assert.equal(reading.no, "size");
  assert.deepEqual(reading.rooms, []);
});
// BH-102
test("a printed size far from the rooms is not a fact", async () => {
  const sheet = s1With({ facts: { size: 90 } });
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.equal(reading.facts.size, undefined);
  noRoomSure(reading);
});
// BH-102: the bar measures the rooms, so a wrong print may not scale them to itself
for (const size of [150, 25]) {
  test(`sheet 1 with a printed size of ${size}: the size is left out, the rooms are read by the bar`, async () => {
    const sheet = s1With({ facts: { size } });
    const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
    assert.equal(reading.facts.size, undefined);
    assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
    assert.ok(reading.rooms.length === sheet.expected.rooms.length && matches(reading.rooms, sheet.expected.rooms, 0.05), JSON.stringify(reading.rooms));
  });
}
// BH-102: a name outside the lists leaves the comparison unchecked, so only the limit of half the rooms drops the print
test("sheet 1 with an unknown room name and a printed size of 25, under half of the rooms: left out", async () => {
  const tree = { ...SHEETS[0].plan.tree, a: { ...SHEETS[0].plan.tree.a, a: { names: ["Galerie"] } } };
  const sheet = s1With({ tree, facts: { size: 25 } });
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
  assert.equal(reading.facts.size, undefined);
});
test("a room with two names: no sure room", async () => {
  // two names of one kind, so that the count of rooms still agrees
  const { a, b } = SHEETS[0].plan.tree, tree = { ...SHEETS[0].plan.tree, a, b: { ...b, b: { ...b.b, b: { names: ["Bad", "WC"] } } } };
  const sheet = s1With({ tree });
  const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
test("a size that does not read the same a second time is not sure", async () => {
  const { image } = await drawOnce(SHEETS[0]);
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
  await read((await drawOnce(sheet)).image, truthOf(sheet));
});
// BH-100: every area printed in a room has to agree, not one of them
test("a second, wrong area printed inside one room: no sure room", async () => {
  const { image, truth } = await drawOnce(SHEETS[0]), [x0, , x1, y1] = truth.rooms[0].boxes[0];
  const { reading } = await read(written(image, "30,0 m²", (x0 + x1) / 2, y1 - 40), truthOf(SHEETS[0]));
  assert.ok(isSure(reading.facts.size) && isSure(reading.facts.rooms), "size and count have two witnesses");
  noRoomSure(reading);
});
// BH-102: a balcony outside the walls is not measured, so a size somewhat above the rooms proves nothing against the
// print; one more than 1.5 times the measured 54 m² is left out whatever is written
for (const [size, stays] of [[70, true], [90, false]]) {
  test(`a balcony outside the walls and a printed size of ${size}: ${stays ? "stays, read" : "left out"}`, async () => {
    const sheet = s1With({ facts: { size } }), { image, truth } = await drawOnce(sheet);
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
    const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
    assert.equal(reading.flat?.scale, "dimensions", `not read by the sides: ${reading.no}`);
    assert.equal(reading.facts.size, undefined);
    const areas = (rooms) => rooms.map((r) => r.m2).sort((a, b) => a - b), got = areas(reading.rooms);
    assert.ok(got.length === 4 && areas(sheet.expected.rooms).every((m2, i) => Math.abs(got[i] - m2) <= 0.1 * m2), JSON.stringify(got));
  });
}
// BH-102: a size the visitor listed gives the walls their scale, and the sheet's own print is neither sure nor dropped
test("sheet 1 with a listed size of 150: the listed size is the scale, the printed 54 stays, read", async () => {
  const { reading } = await read((await drawOnce(SHEETS[0])).image, truthOf(SHEETS[0]), { listedSize: 150 });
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
    const { reading } = await read((await drawOnce(sheet)).image, truthOf(sheet));
    assert.equal(reading.flat?.scale, "bar", `no flat read by the bar: ${reading.no}`);
    const sum = (list) => list.reduce((a, r) => a + r.m2, 0);
    assert.ok(Math.abs(sum(reading.rooms) / sum(rooms) - 1) < 0.05, `${sum(reading.rooms)} m² read, ${sum(rooms)} drawn`);
  });
}

// BH-101
test("one call gives the flat, rooms, facts, map and north, or no flat and the reason", async () => {
  const { reading } = await read((await drawOnce(SHEETS[0])).image, truthOf(SHEETS[0]));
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
  const { image } = await drawOnce(SHEETS[0]);
  await assert.rejects(readSheet(image, { ocr, signal: AbortSignal.abort() }));
});
