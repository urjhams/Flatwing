// The lane "real print" (Quân's additions of 1 January 2027), plan reader: the plan picture inside a long portal print,
// coloured plans, lofts, and the sales sheet of a new building. Every picture and PDF is invented and drawn by
// tests/print/make.mjs. A test without an id in its name holds today and has to go on holding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { readPdf } from "../pdf/read_pdf.js";
import { resized } from "../sheet/find_flat.js";
import { readSheet } from "../sheet/read_sheet.js";
import { toFlat } from "../to_flat.js";
import { readPicture, total } from "../ui/plan_math.js";
import { readPng } from "./png.mjs";

const at = (name) => new URL("print/" + name, import.meta.url);
const picture = (name) => readPng(at(name + ".png").pathname);
const WORDS = JSON.parse(readFileSync(at("words.json"), "utf8"));
/** The OCR's stand-in: the words as they were drawn, all of them or those inside a box. */
const ocrOf = (name) => async (image, box) => WORDS[name].words.filter((w) => !box || (w.box[0] >= box[0] && w.box[1] >= box[1] && w.box[2] <= box[2] && w.box[3] <= box[3]));
const LIMIT = { timeout: 60_000 };

// ---------------------------------------------------------------- section 2: the plan picture in a PDF

const ratio = ({ width, height }) => width / height;
const near = (a, b, by = 0.01) => Math.abs(a / b - 1) <= by;
/** The share of dark, colourless pixels (a wall) in the darkest row from top to bottom, both as shares of the height. */
function wallIn({ data, width, height }, top, bottom) {
  let most = 0;
  for (let y = Math.round(top * height); y < Math.round(bottom * height); y++) {
    let dark = 0;
    for (let x = 0; x < width; x++) { const o = (y * width + x) * 4; dark += data[o] < 120 && Math.abs(data[o] - data[o + 2]) < 16; }
    most = Math.max(most, dark / width);
  }
  return most;
}
const magentaCorner = ({ data }) => data[0] > 200 && data[1] < 80 && data[2] > 200;

test("BH-381 a long portal print hands on its floor plan: the whole embedded picture, and no logo, portrait or other flat's plan", LIMIT, async () => {
  const handed = [];
  const { no, pages } = await readPdf(new Uint8Array(readFileSync(at("portal_print.pdf"))), { onPicture: async (image) => { handed.push(image); return false; } });
  assert.equal(no, null);
  assert.ok(pages[0].text && pages[0].words.length > 100, "the words of the page are read as before");
  // The plan is 500 by 760 px and stands on 5 percent of a page of 1800 by 7900 pt, cut off at 73 percent of its height.
  const plans = handed.filter((image) => near(ratio(image), 500 / 760));
  assert.equal(plans.length, 1, "pictures handed on: " + handed.map((i) => i.width + "x" + i.height).join(", "));
  assert.ok(plans[0].width >= 500, "by its own pixels, not smaller");
  assert.ok(wallIn(plans[0], 0.04, 0.06) > 0.45, // a window takes the middle of this wall
    "the top wall is in the picture");
  assert.ok(wallIn(plans[0], 0.94, 0.96) > 0.45, "the bottom wall is in the picture: the part the page cuts off is handed on too");
  for (const image of handed) {
    assert.ok(!near(ratio(image), 1), "the agent's portrait");
    assert.ok(!near(ratio(image), 200 / 60), "the company's logo");
    assert.ok(!(near(ratio(image), 400 / 300) && magentaCorner(image)), "a plan of another flat, below Weitere Einheiten");
  }
  assert.ok(handed.length <= 16, "the number of pictures keeps its limit");
});

test("BH-381 the line that ends this flat's part is an argument: no picture under it is handed on", LIMIT, async () => {
  let handed = 0;
  const { no } = await readPdf(new Uint8Array(readFileSync(at("portal_print.pdf"))), { ends: /^Grundriss und Bilder$/, onPicture: async () => { handed++; return false; } });
  assert.deepEqual([no, handed], [null, 0]);
});

// ---------------------------------------------------------------- section 3: coloured plans

const COLOURED = [["plan_colour_1", 72, 5], ["plan_colour_2", 72, 5], ["plan_colour_3", 84, 6]];

test("BH-382 the three coloured plans are read: dark grey walls on wood and tiles, with furniture", LIMIT, () => {
  const unread = COLOURED.flatMap(([name, size, rooms]) => {
    const got = readPicture(picture(name), { kind: "scan", size });
    const said = got.flat ? got.flat.rooms.length + " rooms" : "no: " + got.no;
    return got.flat?.rooms.length === rooms && got.flat.rooms.every((room) => room.sure !== true) ? [] : [name + " (" + said + ", drawn with " + rooms + ")"];
  });
  assert.deepEqual(unread, [], "of three");
});

// BH-382
test("real print: a picture that is no plan is still refused", LIMIT, () => {
  for (const name of ["photo_like_1", "photo_like_2"]) assert.equal(readPicture(picture(name), { kind: "scan", size: 60 }).no, "plan", name);
});

// ---------------------------------------------------------------- addition 2, D: a loft is a floor plan too

test("BH-388 one large room around a bathroom core is a floor plan", LIMIT, () => {
  const got = readPicture(picture("loft_plan"), { kind: "scan", size: 119.85 });
  assert.equal(got.no, undefined, "main / floor is 0.36 on this plan");
  assert.equal(got.flat.rooms.length, 3, "the loft, the bathroom and the WC");
});

test("BH-388 a core that stands free in the room is still there: the ring is not one empty room", LIMIT, () => {
  const got = readPicture(picture("loft_ring"), { kind: "scan", size: 119 });
  assert.ok(got.flat, "no: " + got.no);
  assert.ok(got.flat.rooms.length >= 2, "rooms: " + got.flat.rooms.map((r) => r.m2));
});

// BH-388
test("real print: the L-shaped loft is a floor plan", LIMIT, () => {
  const got = readPicture(picture("loft_L"), { kind: "scan", size: 110 });
  assert.equal(got.flat?.rooms.length, 3, "no: " + got.no);
});

test('BH-388 the scale bar "0 1 2 3 4 5m" of thin black and white blocks is found and gives the scale', LIMIT, () => {
  const missed = ["loft_plan", "loft_L", "loft_ring"].filter((name) => {
    const flat = toFlat(picture(name), 119.85);
    return !(flat?.scale === "bar" && near(flat.px.ppm, WORDS[name].ppm, 0.03));
  });
  assert.deepEqual(missed, []);
});

test("BH-388 bathroom and WC are two rooms, or one room that is not sure", LIMIT, async () => {
  const out = await readSheet(picture("loft_plan"), { ocr: ocrOf("loft_plan"), listedSize: 119.85 });
  assert.equal(out.no, null);
  const holds = (name) => out.rooms.filter((room) => room.names.includes(name));
  assert.equal(holds("Bad").length, 1);
  assert.equal(holds("WC").length, 1);
  if (holds("Bad")[0] === holds("WC")[0]) assert.notEqual(holds("Bad")[0].sure, true, "one room with both names is not sure");
  assert.ok(!out.rooms.some((room) => room.sure && room.names.length !== 1), "no room is sure without one name of its own");
});

// ---------------------------------------------------------------- addition 3, I: the sales sheet as floor plan

const SHEET = WORDS.sales_sheet;
const printed = (german) => SHEET.areas.find(([, name]) => name === german)[3];
const readSales = () => readSheet(picture("sales_sheet"), { ocr: ocrOf("sales_sheet") });

test("BH-394 a sales sheet gives its flat: four rooms, named through the numbers of the table", LIMIT, async () => {
  assert.equal(SHEET.total, 52.62, "the fixture prints 52,62 m²");
  const out = await readSales();
  assert.equal(out.no, null, "the small house plan is no second level, and the sheet is a plan");
  const names = out.rooms.map((room) => room.names.filter((name) => SHEET.areas.some(([, german]) => german === name)).sort().join("+")).sort();
  assert.deepEqual(names, ["Bad", "Flur+Küche", "Schlafen", "Wohnen"], "kitchen and hallway have no wall between them: one room with two names");
  assert.ok(!out.rooms.some((room) => room.names.includes("Balkon")), "the balcony stands outside the walls");
});

test("BH-394 the balcony's half is taken off before the size sets the scale, and the printed areas are the witness", LIMIT, async () => {
  const out = await readSales();
  assert.equal(out.no, null);
  assert.ok(Math.abs(total(out.rooms) - (SHEET.total - printed("Balkon"))) <= 1, "the rooms make " + total(out.rooms) + " m², the sheet prints " + SHEET.total + " with " + printed("Balkon") + " of balcony");
  for (const room of out.rooms) {
    const print = room.names.reduce((sum, name) => sum + (SHEET.areas.find(([, german]) => german === name)?.[3] ?? 0), 0);
    assert.ok(print > 0, "a room without a printed area: " + room.names);
    assert.ok(Math.abs(room.m2 - print) <= 0.5 || room.sure !== true, room.names + ": measured " + room.m2 + ", printed " + print);
  }
});

test("real print: a room is sure only where its own row in the table fits what was measured", LIMIT, async () => {
  // the same sheet with a table that prints what the drawing holds between its walls, and one row that does not fit
  const rows = { "21,62": "22,10", "12,60": "12,70", "4,42": "4,10", "4,68": "4,50", "6,90": "6,90", "52,62": "52,70" };
  const ocr = async (image, box) => (await ocrOf("sales_sheet")(image, box)).map((w) => ({ ...w, text: rows[w.text] ?? w.text }));
  const sure = async (ocr) => Object.fromEntries((await readSheet(picture("sales_sheet"), { ocr })).rooms.map((r) => [r.names.join("+"), r.sure]));
  assert.deepEqual(await sure(ocr), { Wohnen: true, Schlafen: true, Bad: true, "Küche+Flur": false });
  const wrong = async (image, box) => (await ocr(image, box)).map((w) => ({ ...w, text: { "4,10": "5,10", "6,90": "5,90" }[w.text] ?? w.text }));
  assert.ok(Object.values(await sure(wrong)).every((s) => !s), "two rooms that fit are no witness");
});

test("real print: a sales sheet reads the same smaller and larger, its small house plan is no second level", LIMIT, async () => {
  for (const f of [0.9, 2]) {
    const ocr = async (image, box) => (await ocrOf("sales_sheet")()).map((w) => ({ ...w, box: w.box.map((v) => v * f) })).filter((w) => !box || (w.box[0] >= box[0] && w.box[1] >= box[1] && w.box[2] <= box[2] && w.box[3] <= box[3]));
    const out = await readSheet(resized(picture("sales_sheet"), f), { ocr });
    assert.deepEqual([out.no, out.rooms.length, out.facts.size?.value], [null, 4, 52.62], "at " + f);
  }
});

test('BH-394 the last line of the sheet gives floor, rooms and size: "3. OG | 2 Zimmer | 52,62 m² | Balkon"', LIMIT, async () => {
  const { facts } = await readSales();
  assert.deepEqual([facts.floor?.value, facts.rooms?.value, facts.size?.value], [3, 2, 52.62]);
});
