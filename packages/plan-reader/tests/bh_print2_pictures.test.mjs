// The pictures of real prints (Quân's addition 4 of 1 January 2027, part E): which of them look like a plan, a sales sheet whose
// small print the OCR misreads, and a coloured plan with thick grey walls. Every picture is invented (print/pictures.mjs).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readPdf } from "../pdf/read_pdf.js";
import { resized } from "../sheet/find_flat.js";
import { readSheet } from "../sheet/read_sheet.js";
import { readTable } from "../sheet/table.js";
import { looksLikePlan, readPicture } from "../ui/plan_math.js";
import { readPng } from "./png.mjs";
import { colouredPlan, pdf, photoLike } from "./print/make.mjs";
import { advert, asJpeg, empty, map, room, thickWalls } from "./print/pictures.mjs";

const LIMIT = { timeout: 60_000 };
const at = (name) => new URL("print/" + name, import.meta.url);

// ---------------------------------------------------------------- which pictures to ask about

const OTHERS = [advert(0), room(0), advert(1), room(1), map(), empty(), room(2), advert(2), photoLike(0), photoLike(1), advert(3)];
/** What looksLikePlan() says of each picture of a print with these, in their order. */
async function likes(canvases) {
  const bytes = pdf([1800, 4000], Array.from({ length: 30 }, (_, i) => ({ t: "Die Wohnung liegt ruhig zum Hof, Zeile " + i, x: 80, y: 60 + i * 30 })),
    canvases.map((canvas, i) => ({ canvas, at: [80 + (i % 3) * 560, 1000 + Math.floor(i / 3) * 420, 300, Math.round(300 * canvas.height / canvas.width)] })));
  const out = [];
  const { no } = await readPdf(new Uint8Array(bytes), { onPicture: (image, page) => { assert.ok(page.text); out.push(looksLikePlan(image)); return false; } });
  assert.equal(no, null);
  return out;
}

test("real print 2: of twelve pictures only the plan looks like one: no advert, room, map or empty picture", LIMIT, async () => {
  const said = await likes([...OTHERS.slice(0, 7), thickWalls([20, 15]), ...OTHERS.slice(7)]);
  assert.equal(said.length, 12);
  assert.deepEqual(said.map((n) => n > 0), Array.from({ length: 12 }, (_, i) => i === 7), String(said));
});

test("real print 2: in a print without a plan no picture looks like one, after a JPEG", LIMIT, () => {
  assert.deepEqual(OTHERS.map((canvas) => looksLikePlan(asJpeg(canvas))), OTHERS.map(() => 0));
});

test("real print 2: the gallery at the top of a print comes first, also where it is last in the file behind many pictures", LIMIT, async () => {
  const others = Array.from({ length: 18 }, (_, i) => ({ canvas: room(i % 3), at: [80 + (i % 5) * 320, 2600 + Math.floor(i / 5) * 220, 300, 200] }));
  const text = Array.from({ length: 30 }, (_, i) => ({ t: "Die Wohnung liegt ruhig zum Hof, Zeile " + i, x: 80, y: 1000 + i * 30 }));
  const handed = [];
  await readPdf(new Uint8Array(pdf([1800, 4000], text, [...others, { canvas: thickWalls([20, 15]), at: [700, 120, 200, 304] }])), { onPicture: ({ width, height }) => { handed.push(width < height); return false; } });
  assert.deepEqual(handed, [true, ...Array(15).fill(false)], "sixteen pictures, the plan first");
});

test("real print 2: a page that paints thousands of lines says that it holds a drawing", LIMIT, async () => {
  const text = Array.from({ length: 10 }, (_, i) => ({ t: "Datenblatt der Wohnung, Zeile " + i, x: 40, y: 720 + i * 7, s: 6 }));
  const drawn = async (n) => (await readPdf(new Uint8Array(pdf([600, 800], text, [{ canvas: map(), at: [40, 500, 300, 200] }], Array.from({ length: n }, (_, i) => [40 + (i % 500), 120, 41 + (i % 500), 400]))), { onPicture: () => false })).pages[0].drawn;
  assert.deepEqual([await drawn(900), await drawn(5100)], [undefined, true]);
});

test("real print 2: every plan drawn for the tests looks like one", LIMIT, () => {
  const plans = Object.keys(JSON.parse(readFileSync(new URL("../fixtures/plans/truth.json", import.meta.url), "utf8")));
  const pictures = [...plans.map((name) => [name, readPng(new URL("../fixtures/plans/" + name + ".png", import.meta.url).pathname)]),
    ...["loft_plan", "loft_L", "loft_ring", "sales_sheet"].map((name) => [name, readPng(at(name + ".png").pathname)]), ...[0, 1, 2].map((n) => ["colour " + n, asJpeg(colouredPlan(n))])];
  assert.deepEqual(pictures.filter(([, image]) => !looksLikePlan(image)).map(([name]) => name), []);
});

// ---------------------------------------------------------------- the sales sheet

const SHEET = JSON.parse(readFileSync(at("words.json"), "utf8")).sales_sheet;
/** The sheet's words, its unit as the OCR misreads it. */
const misread = (unit) => SHEET.words.map((w) => ({ ...w, text: w.text === "m²" ? unit : w.text }));

test("real print 2: a table is read with the unit as the OCR misreads it, behind two decimals only", () => {
  for (const unit of ["m*", "m'", "m’", "m‘", "m?", 'm"', "m”", "m“", "sam", "sqm"]) {
    const table = readTable(misread(unit), 52.62);
    assert.deepEqual([table?.rows.length, table?.indoor], [6, 50.22], unit);
  }
  assert.equal(readTable(misread("kg"), 52.62), null);
  assert.equal(readTable(misread("sam").map((w) => ({ ...w, text: w.text.replace(/^(\d+),\d\d$/, "$1") })), 52.62), null, "a whole number is no area");
});

test("real print 2: a table beside a headline, in two languages and with two units, is read, also where one number was lost", () => {
  const rows = SHEET.words.filter((w) => w.text === "m²").map((w) => w.box);
  const beside = (text, y) => ({ text, box: [8, y, 50, y + 12], confidence: 90 });
  const words = [
    ...SHEET.words.toReversed().map((w) => ({ ...w, text: { "/": "|", "m²": "m*" }[w.text] ?? w.text })), // in no order
    ...rows.slice(0, 6).flatMap(([, y, x, b]) => ["|", "sqm"].map((text, i) => ({ text, box: [x + 6 + i * 10, y, x + 12 + i * 30, b], confidence: 90 }))),
    beside("WOHNUNG", rows[0][1]), beside("20", rows[1][1]), beside("3", rows[2][1]),
  ];
  const names = (table) => table?.rows.map((r) => [r.n, r.name, r.m2]);
  const all = SHEET.areas.map(([n, german, , m2]) => [String(n), german, m2]);
  assert.deepEqual(names(readTable(words, 52.62)), all);
  const lost = (n) => words.filter((w) => !(w.text === n && w.box[1] > 540));
  assert.deepEqual(names(readTable(lost("4"), 52.62)), all, "the line between 3 and 5 is 4: the table then adds up");
  assert.equal(names(readTable(lost("4"), 60)).length, 5, "where it does not add up, the row stays out");
});

/** The sheet with the grain of a poor copy, and its OCR. */
function copyOf(grain, f = 1) {
  const image = resized(readPng(at("sales_sheet.png").pathname), f), words = misread("m*").map((w) => ({ ...w, box: w.box.map((v) => v * f) }));
  let seed = 5;
  for (let i = 0; i < image.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const d = (seed / 2147483647 - 0.5) * grain; for (let k = 0; k < 3; k++) image.data[i + k] += d; }
  return [image, { ocr: async (_, b) => words.filter((w) => !b || (w.box[0] >= b[0] && w.box[1] >= b[1] && w.box[2] <= b[2] && w.box[3] <= b[3])) }];
}

test("real print 2: a sales sheet that reads only once is read with its table as the other witness", LIMIT, async () => {
  const [image, how] = copyOf(24);
  assert.equal(readPicture(image, { kind: "scan", size: 50.22, door: 1.2 }).no, "plan", "the scan way fails on this copy");
  const out = await readSheet(image, how);
  assert.equal(out.no, null);
  assert.deepEqual(out.rooms.map((r) => r.names.join("+")).sort(), ["Bad", "Küche+Flur", "Schlafen", "Wohnen"]);
  for (const r of out.rooms) assert.ok(Math.abs(r.m2 - r.printed) <= 0.5, r.names + ": " + r.m2 + ", printed " + r.printed);
  assert.equal(out.facts.size?.value, 52.62, "the size behind the same misread unit");
});

test("real print 2: a single reading that lost a wall between two rooms of the table is refused", LIMIT, async () => {
  assert.equal((await readSheet(...copyOf(0, 0.7))).no, "plan"); // living room and hallway run together
});

// ---------------------------------------------------------------- the coloured plan

test("real print 2: thick grey walls on a grained wood floor are read, after a JPEG", LIMIT, () => {
  for (const [walls, quality] of [[[15, 12], 80], [[15, 15], 70], [[20, 15], 75], [[25, 18], 60]]) {
    const got = readPicture(asJpeg(thickWalls(walls), quality), { kind: "scan", size: 60 });
    assert.equal(got.flat?.rooms.length, 5, walls + ": " + got.no);
    // as drawn, between the walls
    const areas = got.flat.rooms.map((r) => r.m2).sort((a, b) => a - b), drawn = [6, 7.9, 8.3, 13.1, 24.7];
    assert.ok(areas.every((v, i) => Math.abs(v - drawn[i]) <= 0.5), walls + ": " + areas);
  }
});

test("real print 2: the same plan photographed in uneven light is still refused as a scan", LIMIT, () => {
  assert.ok(readPicture(asJpeg(thickWalls([20, 15], { shadow: true })), { kind: "scan", size: 60 }).no);
});
