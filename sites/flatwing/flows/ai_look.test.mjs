// "Let AI look at this picture" (part E of Quân's additions of 1 January 2027): a picture leaves the device only on
// that tap, the row says where it goes, and of the model's answer only a yes or no and names with printed figures are
// used. Stand-ins only: no network, no real model, invented pictures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readFlatFile } from "../js/ui/read_file.js";
import { askPicture, lookAt } from "../js/ui/read_send.js";
import { fileRow, lookedRow, lookingRow, lookOf, pickPlan, search } from "../js/ui/rows.js";
import { planView } from "../js/ui/plan.js";
import { createState } from "../js/ui/store.js";
import { rowView } from "../js/ui/views/rows.js";
import { startView } from "../js/ui/views/start.js";

const picture = (width = 3) => ({ width, height: 2, data: new Uint8ClampedArray(width * 8).fill(255) });
const result = (more = {}) => ({ facts: {}, unsure: {}, streets: [], plan: null, why: null, ...more });
const BUTTON = /<button[^>]*data-action="ai-look"[^>]*>Let AI look at (this picture|these pictures)<\/button>/;
const ADDRESS = "Gartenstraße 9A, 10115 Berlin";
const ROOMS = [{ name: "Wohnen", area: "29,18" }, { name: "Bad", area: "4,70" }];
/** fetch as a stand-in that notes every request. */
function net(t, reply) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push([String(url), init]);
    if (String(url).endsWith("agent-manifest.json")) return { json: async () => ({ llm_router: { base_url: "https://relay.example/v1" } }) };
    return reply();
  });
  return calls;
}

test("the button and the line about leaving the device stand where the plan reader could not use the picture, and nowhere else", () => {
  const several = fileRow(createState(), "expose.pdf", result({ text: "x", pictures: [picture(), picture(4)] })).rows[0];
  assert.match(rowView(several), BUTTON);
  assert.ok(rowView(several).includes("These 2 pictures are sent to an AI model at Cloudflare."));
  const sheet = fileRow(createState(), "sheet.png", result({ plan: picture(), sheet: picture(5) })).rows[0];
  assert.ok(rowView(sheet).includes(">Let AI look at this picture</button>"));
  assert.ok(rowView(sheet).includes("The picture is sent to an AI model at Cloudflare."));
  assert.deepEqual(lookOf(sheet), { ask: "table", pictures: [sheet.sheet] });
  for (const more of [{ plan: picture() }, { pictures: [picture()] }, { text: "x", noPlan: true }, { text: "x", pictures: [picture()], elsewhere: { town: "Potsdam" } }, {}]) {
    const [row] = fileRow(createState(), "a.pdf", result(more)).rows;
    assert.doesNotMatch(rowView(row), /ai-look|AI model at Cloudflare/, JSON.stringify(Object.keys(more)));
  }
});

test("a sales sheet whose table was not read keeps its picture for the question, and one whose table was read does not", async () => {
  const file = new File(["x"], "sheet.png", { type: "image/png" }), image = picture(9);
  const read = (sheet) => readFlatFile(file, { decode: async () => image, findWalls: async () => true, readSheet: async () => sheet });
  assert.equal((await read({ no: null, facts: { size: { value: 47.5, sure: true } }, rooms: [{ id: 1, names: [], m2: 29.6 }] })).sheet, image);
  assert.equal((await read({ no: null, facts: { size: { value: 47.5, sure: true } }, rooms: [{ id: 1, names: ["Wohnen"], m2: 29.6, printed: 29.18 }] })).sheet, undefined);
  assert.equal((await read({ no: "plan", facts: {}, rooms: [] })).sheet, undefined, "a picture without printed facts is no sales sheet");
});

test("nothing is sent before the tap: reading, the row, its view, a pick and Search make no request", async (t) => {
  const calls = net(t, () => assert.fail("a request before the tap"));
  const read = await readFlatFile(new File(["x"], "plan.png", { type: "image/png" }), { decode: async () => picture(), findWalls: async () => false, readSheet: async () => ({ no: "plan", facts: { address: { value: ADDRESS, sure: true } }, rooms: [] }) });
  let state = fileRow(createState(), "plan.png", read);
  assert.ok(read.sheet && read.pictures.length === 1);
  rowView(state.rows[0]);
  startView(state);
  state = pickPlan(state, state.rows[0].id, 0);
  rowView(state.rows[0]);
  assert.equal(lookOf(state.rows[0]).ask, "table", "the button stands, and still nothing went out");
  await search(state, {});
  assert.deepEqual(calls, []);
  // the one call of the page's code that sends a picture is the press on that button
  const dom = readFileSync(new URL("../js/ui/dom.js", import.meta.url), "utf8");
  assert.equal(dom.split("lookAt(").length - 1, 1);
  assert.match(dom, /action === "ai-look"\) \{[^}]*lookOf\([^}]*\{\s*update\(lookingRow\(state, id\)\);\s*lookAt\(look\)/);
  for (const name of ["rows.js", "read_file.js", "views/rows.js", "plan.js"]) assert.doesNotMatch(readFileSync(new URL("../js/ui/" + name, import.meta.url), "utf8"), /askPicture|lookAt\(|fetch\(/, name);
});

test("after the tap: one request for each picture, with the picture and the question and nothing else", async (t) => {
  const calls = net(t, () => ({ ok: true, json: async () => ({ plan: true }) }));
  const row = fileRow(createState(), "expose.pdf", result({ text: "Kaltmiete 1.000 €", facts: { rent: 1000, address: ADDRESS }, pictures: [picture(), picture(4)] })).rows[0];
  const got = await lookAt(lookOf(row), (ask, image) => askPicture(ask, image, async ({ width }) => "jpeg of " + width));
  assert.deepEqual(got, { yes: [0, 1] });
  const sent = calls.filter(([url]) => !url.endsWith("agent-manifest.json"));
  assert.deepEqual(sent.map(([url, { method, headers, body }]) => [url, method, headers, body]), [3, 4].map((width) => ["https://relay.example/v1/look-at-picture?ask=plan", "POST", { "Content-Type": "image/jpeg" }, "jpeg of " + width]));
});

test("which picture is the plan: the row says what is happening, then offers the picture the model named, and he still answers", async () => {
  const pictures = [picture(3), picture(4), picture(5)];
  const first = fileRow(createState(), "expose.pdf", result({ text: "x", pictures })), { id } = first.rows[0];
  const looking = lookingRow(first, id).rows[0];
  assert.match(looking.line, /The AI model is looking\./);
  assert.doesNotMatch(rowView(looking), /ai-look/, "no second tap while it looks");
  const said = [{ plan: false }, { plan: true, walls: [[0, 0, 9, 0]], rooms: [{ name: "Wohnen", m2: 30 }] }, { plan: "yes" }];
  const got = await lookAt(lookOf(first.rows[0]), async () => said.shift());
  assert.deepEqual(got, { yes: [1] }, "only a true counts, and nothing else of the answer is kept");
  const [row] = lookedRow(lookingRow(first, id), id, got).rows;
  assert.deepEqual(row.pictures, [pictures[1]]);
  assert.equal(row.plan, null, "the model chooses nothing: the row asks him");
  assert.match(row.line, /Is this the floor plan\? The AI model says this picture is a floor plan\./);
  assert.match(rowView(row), />Yes<\/button>.*>No<\/button>/);
  assert.doesNotMatch(rowView(row), /ai-look/);
  const none = lookedRow(first, id, { yes: [] }).rows[0];
  assert.deepEqual(none.pictures, pictures);
  assert.match(none.line, /The AI model sees no floor plan in these pictures\./);
  assert.doesNotMatch(rowView(none), /ai-look/);
});

test("the table of a sheet: only a name and the figure as printed pass, and they stand beside the measured rooms, marked", async () => {
  const answer = { rooms: [...ROOMS.map((r) => ({ ...r, x: 12, y: 40, walls: [[0, 0, 5, 0]], m2: 31.2 })), { name: "Flur", area: "2 m wide" }, { name: "Diele 3,20 m x 1,10 m", area: "3,52" }, { name: "Küche", area: 8 }, null], walls: [[0, 0, 9, 0]], size: 47.5 };
  const first = fileRow(createState(), "sheet.png", result({ facts: { address: ADDRESS }, plan: picture(), sheet: picture(5) })), { id } = first.rows[0];
  const got = await lookAt(lookOf(first.rows[0]), async () => answer);
  assert.deepEqual(got, { rooms: ROOMS });
  assert.deepEqual(await lookAt(lookOf(first.rows[0]), async () => ({ walls: [] })), { failed: "The AI model did not answer. Nothing was changed." });
  const state = lookedRow(first, id, got), [row] = state.rows;
  assert.match(row.line, /Printed on the sheet, read by the AI model: Wohnen 29,18 m², Bad 4,70 m²\./);
  assert.equal(row.plan, first.rows[0].plan, "the plan is the reader's own");
  assert.doesNotMatch(rowView(row), /ai-look/);
  const after = await search(state, {});
  const flatId = after.flying;
  assert.deepEqual(after.aiRooms, { [flatId]: ROOMS });
  // beside the rooms the plan reader measured, which keep their own sizes
  const measured = { w: 8, d: 6, rooms: [{ id: 1, m2: 29.6, at: [0, 0], sides: [] }, { id: 2, m2: 4.6, at: [5, 0], sides: [] }] };
  const html = planView({ ...after, plans: { [flatId]: measured } }, flatId);
  assert.match(html, /Room 1: <b>29\.6 m²<\/b>/);
  assert.match(html, /Wohnen: <b>29,18 m²<\/b> printed, read by the AI model/);
  assert.match(html, /Bad: <b>4,70 m²<\/b> printed, read by the AI model/);
  assert.doesNotMatch(planView(after, flatId), /read by the AI model/, "without measured rooms nothing of the model stands there");
  const empty = lookedRow(first, id, { rooms: [] }).rows[0];
  assert.match(empty.line, /The AI model read no table of rooms on this picture\./);
  assert.equal(empty.aiRooms, undefined);
});

test("a fault or the used-up free amount is said plainly, and the row stays as it was", async (t) => {
  const first = fileRow(createState(), "expose.pdf", result({ text: "x", pictures: [picture(), picture(4)] })), { id } = first.rows[0], [was] = first.rows;
  const replies = [{ ok: false, status: 429 }, { ok: false, status: 502 }];
  net(t, () => replies.shift() ?? Promise.reject(new Error("offline")));
  const encode = async () => "jpeg";
  const send = (ask, image) => askPicture(ask, image, encode);
  for (const sentence of ["The free amount of the AI model is used up for today. Nothing was changed.", "The AI model did not answer. Nothing was changed.", "The AI model did not answer. Nothing was changed."]) {
    const got = await lookAt(lookOf(was), send);
    assert.deepEqual(got, { failed: sentence });
    const [row] = lookedRow(lookingRow(first, id), id, got).rows;
    assert.equal(row.line, was.line + " " + sentence);
    const { line, ai, ...rest } = row, { line: _, ...before } = was;
    assert.deepEqual(rest, before, "pictures, questions and the button are as they were");
    assert.match(rowView(row), BUTTON);
  }
  // a row that is gone, or one he answered meanwhile, is left alone
  assert.deepEqual(lookedRow(createState(), id, { yes: [0] }).rows ?? [], []);
  const picked = pickPlan(lookingRow(first, id), id, 1);
  assert.equal(lookedRow(picked, id, { yes: [0] }).rows[0].plan, was.pictures[1]);
});

test('"More" names that a picture goes to the model only after this tap', () => {
  const more = startView(createState()).split('<details id="more">')[1];
  assert.ok(more.includes('A picture of yours goes to an AI model at Cloudflare through Flatwing\'s relay only after you press "Let AI look at this picture" at its row, and only that picture.'));
});
