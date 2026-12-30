// sure.test.mjs, second half: the lows of the walls and marks, the words that fooled the checkers, the PDFs.
import test from "node:test";
import assert from "node:assert/strict";
import { ImageData } from "@napi-rs/canvas";
import { PDFS, SHEETS } from "./sheets/list.mjs";
import { makePdf } from "./sheets/pdf.mjs";
import { gauss, softCopy } from "./sheets/soft.mjs";
import { HARD_MARKS } from "./sheets/hard_marks.mjs";
import { HARD_WORDS } from "./sheets/hard_words.mjs";
import { readPdf } from "../pdf/read_pdf.js";
import { readListing } from "../../../sites/flatwing/js/listing_pdf.js";
import { readSheet } from "../sheet/read_sheet.js";
import { drawOnce } from "./sheets/once.mjs";
import { ocr, isSure, off, wrong, read, truthOf, read_, paint } from "./sure_shared.mjs";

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
    const sheet = SHEETS.find((s) => s.id === "s3-no-floor"), { image, truth } = await drawOnce(sheet);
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
    await read(paint((await drawOnce(s4)).image, fn), truthOf(s4));
  });
}
/** A small sheet with a flat: without one readSheet ends before anything could be marked sure. */
const small = (more) => drawOnce({ ...SHEETS.find((s) => s.id === "s3-no-floor"), size: [700, 600], ppm: 60, origin: [60, 110], bar: { at: [60, 540], steps: 4 }, ...more });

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
