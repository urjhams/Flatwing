// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, listed, found } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { action, asText, buttons, LISTING, PORTAL_LINK, TAG, words } from "./bh_26_page.mjs";

const rows = () => import("../js/ui/rows.js");
const rowHtml = async () => (await import("../js/ui/views/rows.js")).rowView;
const directory = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const OWNER = (ref) => `https://lindenhof-2zx.pages.dev/?flat=${ref}`;
const HAS_AGENT = "This owner has an agent. I can ask it.";
const PORTAL = "It does not let me in. Print that page as a PDF and add it here.";
const noFetch = (t) => t.mock.method(globalThis, "fetch", async () => { throw new Error("nothing is fetched"); });
const form = (html) => html.match(/<form id="ask-bar"[\s\S]*?<\/form>/)?.[0] ?? "";
const checkUnit = async ({ refs }) => ({ units: refs.map((ref) => (ref === "WS-101" ? { ref, known: true, as_of: "2026-12-31" } : { ref, known: false })) });
const sample = (state, id) => state.flats.find((f) => f.id === id);

test("BH-266 each thing is a row in the box with one line and a remove button that takes only that row", async () => {
  const { putInBox, removeRow } = await rows();
  const rowView = await rowHtml();
  for (const count of [1, 5]) {
    let state = createState();
    for (let i = 0; i < count; i++) state = putInBox(state, LISTING.replace("Allee 90", `Allee ${90 + 2 * i}`), { directory });
    assert.equal(state.rows.length, count);
    const box = form(startView(state));
    for (const row of state.rows) {
      const html = rowView(row);
      assert.ok(box.includes(html), "the row stands in the box");
      assert.equal(html.match(/class="found"/g)?.length, 1, "one line says what was found");
      assert.deepEqual(action(html, "remove-row").map((b) => b.attrs.match(/data-id="([^"]*)"/)[1]), [row.id]);
    }
    assert.match(box, /<textarea\b[^>]*id="q"/, "a field to paste another stays");
    const gone = state.rows[Math.floor(count / 2)].id;
    const after = removeRow(state, gone);
    assert.deepEqual(after.rows, state.rows.filter((r) => r.id !== gone));
    assert.deepEqual(after.flats, state.flats);
  }
});

test("BH-266 a row shows a file's name, a link and a street as text, never as markup", async () => {
  const { putInBox, fileRow } = await rows();
  const rowView = await rowHtml();
  const result = { facts: {}, unsure: {}, streets: [], plan: null, why: null };
  asText(rowView(fileRow(createState(), `${TAG}.pdf`, result).rows[0]), "a file's name");
  asText(rowView(putInBox(createState(), `${PORTAL_LINK}/${TAG}`, { directory }).rows[0]), "a pasted link");
  asText(rowView(fileRow(createState(), "file.pdf", { ...result, streets: [TAG] }).rows[0]), "a street");
});

test("BH-267 a PDF row says what was found, what is missing, or asks which street, and never guesses it", async () => {
  const { fileRow, pickStreet, pickPlan } = await rows();
  const rowView = await rowHtml();
  const add = (result) => fileRow(createState(), "expose.pdf", { facts: {}, unsure: {}, streets: [], plan: null, why: null, ...result }).rows[0];
  const full = rowView(add({ facts: { address: "Karl-Marx-Allee 90, 10243 Berlin" }, plan: { width: 2, height: 2 } }));
  assert.ok(words(full).includes("Address and floor plan found"));
  const NO_PICTURE = "Address found. No floor plan picture found. A plan drawn as lines cannot be read: add a screenshot of the plan.";
  assert.ok(words(rowView(add({ facts: { address: "Karl-Marx-Allee 90, 10243 Berlin" } }))).includes(NO_PICTURE));
  const streets = ["Karl-Marx-Allee 90", "Karl-Marx-Straße 90", "Karl-Marx-Platz 9"];
  const state = fileRow(createState(), "expose.pdf", { facts: {}, streets, plan: { width: 2, height: 2 }, why: null });
  const [row] = state.rows;
  assert.equal(row.address, undefined, "no address before a press");
  const asked = action(rowView(row), "street");
  assert.deepEqual(asked.map((b) => b.text), streets);
  assert.match(words(rowView(row)), /which (address|street)/i);
  assert.equal(pickStreet(state, row.id, streets[1]).rows[0].address, streets[1]);

  const pictures = [{ width: 2, height: 1 }, { width: 3, height: 1 }, { width: 4, height: 1 }];
  const choose = fileRow(createState(), "expose.pdf", { facts: { address: "Karl-Marx-Allee 90, 10243 Berlin" }, unsure: {}, streets: [], plan: null, pictures, why: null });
  const [asks] = choose.rows;
  const before = rowView(asks);
  assert.ok(words(before).includes("Which picture is the floor plan?"));
  const offered = buttons(before).filter((b) => !/data-action="remove-row"/.test(b.attrs));
  // and, since part E of 1 January 2027, the one that lets the AI model look
  assert.equal(offered.filter((b) => !/data-action="ai-look"/.test(b.attrs)).length, pictures.length + 1, "one button for each picture and one more");
  assert.deepEqual(offered.filter((b) => /data-action="ai-look"/.test(b.attrs)).map((b) => b.text), ["Let AI look at these pictures"]);
  assert.equal(offered.filter((b) => b.text === "None of these").length, 1);
  assert.doesNotMatch(words(before), /floor plan found/i);
  const picked = pickPlan(choose, asks.id, 1).rows[0];
  assert.ok(words(rowView(picked)).includes("Address and floor plan found"));
  assert.deepEqual(picked.plan, pictures[1], "that picture is the flat's plan");
  assert.ok(words(rowView(pickPlan(choose, asks.id, null).rows[0])).includes(NO_PICTURE));
});

test("BH-268 a link to an owner with an agent is a row, Search confirms it, and the link is never fetched", async (t) => {
  const fetched = noFetch(t);
  const { putInBox, search, seeFlat } = await rows();
  const rowView = await rowHtml();
  const known = putInBox(createState(), OWNER("WS-101"), { directory });
  assert.ok(words(rowView(known.rows[0])).includes(HAS_AGENT));
  assert.doesNotMatch(words(rowView(known.rows[0])), /can't open this site/i);
  const flown = await search(known, { checkUnit });
  assert.equal(flown.flying, "kreuzberg", "the sample WS-101");
  assert.equal(flown.flats.length, createState().flats.length);
  assert.equal(seeFlat(flown, flown.flying).at, "kreuzberg");

  const unknown = putInBox(createState(), OWNER("WS-999"), { directory });
  assert.ok(words(rowView(unknown.rows[0])).includes(HAS_AGENT));
  const stayed = await search(unknown, { checkUnit });
  assert.ok(words(rowView(stayed.rows[0])).includes("Lindenhof does not know this flat"));
  assert.ok(!stayed.flying && !stayed.at, "no building is shown");
  assert.equal(stayed.flats.length, createState().flats.length);
  assert.equal(fetched.mock.callCount(), 0);
});

test("BH-269 a portal link says to print a PDF, is never fetched and does not block the other row", async (t) => {
  const fetched = noFetch(t);
  const { putInBox, search } = await rows();
  const rowView = await rowHtml();
  let state = putInBox(createState(), PORTAL_LINK, { directory });
  state = putInBox(state, "Karl-Marx-Allee 90, 10243 Berlin", { directory });
  assert.ok(words(rowView(state.rows[0])).includes(PORTAL));
  const flown = await search(state, { checkUnit });
  const flat = flown.flats.find((f) => f.name.startsWith("Karl-Marx-Allee 90"));
  assert.ok(flat, "the flat of the address");
  assert.equal(flown.flying, flat.id);
  // A bare address has no listing to read: it opens when the register answers (D-012).
  const match = { id: "a1", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "025001", at: [394000, 5819000], lonLat: [13.44, 52.52] };
  assert.equal(found(flown, flat.id, [match]).at, flat.id);
  assert.equal(fetched.mock.callCount(), 0);
});

test("BH-270 the same listing twice is one row and one flat, and a typed question goes to the assistant", async () => {
  const { putInBox, search } = await rows();
  const asked = [];
  const ask = (text) => asked.push(text);
  let state = putInBox(createState(), LISTING, { directory, ask });
  state = putInBox(state, `${LISTING}\n`, { directory, ask });
  assert.equal(state.rows.length, 1);
  const flown = await search(state, { checkUnit });
  assert.equal(flown.flats.filter((f) => !f.sample).length, 1);
  const address = putInBox(createState(), "Karl-Marx-Allee 90, 10243 Berlin", { directory, ask });
  assert.equal(address.rows.length, 1);
  assert.deepEqual(asked, []);
  const question = putInBox(state, "Can I bring my cat?", { directory, ask });
  assert.deepEqual(asked, ["Can I bring my cat?"]);
  assert.equal(question.rows.length, 1, "a question is no row");
});

test("BH-271 Search flies to the first row that opens and keeps the others, or says in the row what to do", async () => {
  const { putInBox, search, seeFlat } = await rows();
  const rowView = await rowHtml();
  let state = createState();
  for (const text of [PORTAL_LINK, LISTING, LISTING.replace("Allee 90", "Allee 92")]) state = putInBox(state, text, { directory });
  const flown = await search(state, { checkUnit });
  const mine = listed(flown).filter((f) => !f.sample);
  assert.equal(mine.length, 2, "both stand in the row of flats");
  assert.equal(flown.flying, mine.find((f) => f.name.includes("Allee 90")).id);
  assert.equal(seeFlat(flown, flown.flying).at, flown.flying);

  const stuck = await search(putInBox(createState(), PORTAL_LINK, { directory }), { checkUnit });
  assert.ok(!stuck.flying && !stuck.at);
  assert.ok(words(rowView(stuck.rows[0])).includes(PORTAL));
  assert.ok(form(startView(stuck)).includes(rowView(stuck.rows[0])), "the start page still shows");
});

test("BH-272 Try three samples puts three rows in the box, and Search opens an existing sample", async () => {
  const { addSamples, search, seeFlat } = await rows();
  const start = createState();
  assert.ok(action(startView(start), "samples").some((b) => b.text.includes("Try three samples")));
  const state = addSamples(start);
  assert.equal(state.rows.length, 3);
  assert.ok(!state.at && !state.flying, "nothing opens");
  const flown = await search(state, { checkUnit });
  const open = seeFlat(flown, flown.flying);
  assert.equal(open.at, "kreuzberg");
  assert.deepEqual(open.flats.map((f) => f.id), start.flats.map((f) => f.id), "no new flat");
  assert.equal(sample(open, open.at).sample, true);
  assert.match(words(flatView(open)), /\bsample\b[^.]*\binvented\b|\binvented sample\b/i);
});
