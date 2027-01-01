// Which pictures of a print a row asks about (Quân's addition 4 of 1 January 2027, part E). The look of a plan is the plan
// reader's own test (packages/plan-reader/tests/bh_print2_pictures.test.mjs); here it is handed in by width.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFlatFile } from "../js/ui/read_file.js";
import { fileRow, pickPlan, removeRow } from "../js/ui/rows.js";
import { createState } from "../js/ui/store.js";
import { rowView } from "../js/ui/views/rows.js";

const ADDRESS = "Wiener Straße 12, 10999 Berlin";
const picture = (width) => ({ width, height: 100, data: new Uint8ClampedArray(width * 400) });
/** A print whose pictures have these widths. likes: how much the one of a width looks like a plan. */
function print(widths, likes = {}, { text = true, walls = () => false, drawn } = {}) {
  const page = { width: 600, height: 800, text, words: text ? [{ text: "x", box: [0, 0, 9, 9], confidence: 100 }] : [], image: null, no: null, drawn };
  return readFlatFile(new File(["x"], "expose.pdf", { type: "application/pdf" }), {
    readPdf: async (_, { onPicture }) => { for (const w of widths) if (await onPicture(picture(w), page) === true) break; return { no: null, pages: [page] }; },
    readListing: async () => ({ place: {}, flat: {}, from: {}, both: {}, suggestedAddresses: [{ text: ADDRESS }] }),
    readSheet: async () => ({ no: "plan", facts: {} }),
    findWalls: async (image) => walls(image.width),
    looksLikePlan: async (image) => likes[image.width] ?? 0,
  });
}
const rowOf = (result) => fileRow(createState(), "expose.pdf", result);
const TWELVE = Array.from({ length: 12 }, (_, i) => 101 + i);

test("real print 2: of twelve pictures the row shows only the one that looks like a plan", async () => {
  const result = await print(TWELVE, { 107: 6 });
  assert.deepEqual([result.pictures.map((p) => p.width), result.noPlan], [[107], undefined]);
  const html = rowView(rowOf(result).rows[0]);
  assert.match(html, /Is this the floor plan\?/);
  assert.equal(html.match(/<canvas/g).length, 1);
});

test("real print 2: a row asks about three pictures at most, the likeliest first", async () => {
  const result = await print(TWELVE, { 102: 1, 104: 9, 105: 2, 110: 5, 112: 3 });
  assert.deepEqual(result.pictures.map((p) => p.width), [104, 110, 112]);
  assert.match(rowView(rowOf(result).rows[0]), /Which picture is the floor plan\?/);
});

test('real print 2: nothing looks like a plan: "No floor plan in this file." with a small link "Choose a picture"', async () => {
  const state = rowOf(await print(TWELVE)), html = rowView(state.rows[0]);
  assert.match(html, /Address found\. No floor plan in this file\./);
  assert.match(html, /<button type="button" class="lnk" data-action="files"[^>]*>Choose a picture<\/button>/);
  assert.doesNotMatch(html, /<canvas|Is this the floor plan|Which picture/);
  assert.equal(state.rows[0].opens, true, "the flat opens without a plan");
  assert.equal(removeRow(state, state.rows[0].id).rows.length, 0);
});

test("real print 2: a page with a drawing made of lines is never said to have no plan, and the link stays", async () => {
  const html = rowView(rowOf(await print([101], {}, { drawn: true })).rows[0]);
  assert.match(html, /A plan drawn as lines cannot be read: add a screenshot of the plan\./);
  assert.doesNotMatch(html, /No floor plan in this file/);
  assert.match(html, /data-action="files"[^>]*>Choose a picture</);
});

test("real print 2: a plan that is found, a flat elsewhere and a file without pictures get no such link", async () => {
  const found = await print(TWELVE, {}, { walls: (w) => w === 108 });
  assert.deepEqual([found.plan.width, found.pictures, found.noPlan], [108, undefined, undefined]);
  const away = { ...(await print(TWELVE)), elsewhere: { plz: "14467", town: "Potsdam" } };
  for (const result of [found, away, await print([])]) assert.doesNotMatch(rowView(rowOf(result).rows[0]), /Choose a picture|in this file/);
});

test("real print 2: a scanned page is asked about whatever it looks like, and None of these still answers", async () => {
  const result = await print([101], {}, { text: false });
  assert.equal(result.pictures.length, 1);
  const state = rowOf(result);
  assert.doesNotMatch(rowView(pickPlan(state, state.rows[0].id, null).rows[0]), /<canvas/);
});
