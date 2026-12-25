// The third fix round of "Remember and continue": "Start over" is one step that Undo takes back completely, and
// "Forget everything on this device" also reaches a tab that missed the signal. The page is the one of
// remembered_page.mjs: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { putTo } from "../js/ui/remember.js";
import { setWeight, startOver, undo } from "../js/ui/store.js";
import { browser, device, ENTRY, LIMIT, soon, today, visit } from "./remembered_page.mjs";

const KARL = "Karl-Marx-Allee 90", LEIPZIGER = "Leipziger Straße 47";
const CLEARS = "It clears your flats, wishes and answers in this comparison; Undo brings them back until you reload or close the page.";
const CLEARED = "Cleared: your flats, wishes and answers in this comparison. Undo brings them back until you reload or close the page.";
const PLAN = { w: 6, d: 5, walls: [[0, 0, 6, 0.2]], rooms: [], open: [] };
const GOT = { pets: { value: "yes", source: "visitor", by: "you", date: today() } };

/** Two flats of his own with a wish, an answer, a plan and a question that waits; a second tab nobody looks at. */
async function twoTabs(t) {
  const it = browser(t), a = it.open();
  a.add(KARL);
  a.add(LEIPZIGER);
  a.press("keep-yes");
  a.change(KARL, { got: GOT });
  a.update(setWeight(a.state, "bike", 3));
  a.update({ ...a.state, plans: { "added-1": PLAN } });
  a.update(putTo(a.state, ["added-2"], "pets", { kind: "message" }));
  await it.deliver();
  const b = it.open({ hidden: true });
  return { it, a, b };
}
const holds = (tab) => ({ names: tab.names(), bike: tab.state.wants.bike, got: tab.flat(KARL)?.got, plan: tab.state.plans?.["added-1"]?.w, put: (tab.state.put ?? []).map((one) => `${one.flat} ${one.fact}`) });
const ALL = { names: [KARL, LEIPZIGER], bike: 3, got: GOT, plan: 6, put: ["added-2 pets"] };

// BH-061
test("Start over, then Undo: flats, wishes, answers, plans and open questions are all back, here and in the other tab", LIMIT, async (t) => {
  const { it, a, b } = await twoTabs(t);
  assert.deepEqual([holds(a), holds(b)], [ALL, ALL]);
  a.update(startOver(a.state));
  await it.deliver();
  assert.deepEqual([a.names(), b.names(), it.entry().flats, it.entry().remember], [[], [], [], today()]);
  assert.equal(it.entry().gone.length, 2, "the other tabs are told that they are removed");
  a.update(undo(a.state));
  await it.deliver();
  assert.deepEqual([holds(a), holds(b)], [ALL, ALL]);
  assert.deepEqual([it.entry().flats.length, it.entry().gone ?? [], it.entry().put.length], [2, [], 1], "no mark says any more that they are gone");
  b.change(KARL, { rent: 900 });
  await it.deliver();
  assert.deepEqual([a.names(), a.flat(KARL).rent], [[KARL, LEIPZIGER], 900], "and they stay");
});

test("Start over pressed again with nothing new keeps the one step that brings the flats back", LIMIT, async (t) => {
  const { a } = await twoTabs(t);
  a.update(startOver(a.state));
  a.update(startOver(a.state));
  a.update(undo(a.state));
  assert.deepEqual(holds(a), ALL);
});

test("the button says what Start over clears, in 17 px; after the press Undo stands there and brings the flats back", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  await page.press("home");
  assert.ok(page.start().includes(`<p class="clears">${CLEARS}</p>`), page.shown());
  assert.match(readFileSync(new URL("../styles/page.css", import.meta.url), "utf8"), /#land p\.clears\{[^}]*font-size:17px/);
  await page.press("restart");
  assert.ok(page.shown().includes(CLEARED), page.shown());
  assert.match(page.start(), /data-action="undo">Undo</);
  assert.doesNotMatch(page.start(), /data-action="restart"/);
  await page.press("undo");
  assert.deepEqual([page.own().map((f) => f.name), ENTRY(page).flats.map((f) => f.name)], [[KARL], [KARL]]);
  assert.ok(page.shown().includes(CLEARS));
});

test("after a reload the cleared flats stay cleared, and the yes to remembering stays", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  await page.press("home");
  await page.press("restart");
  assert.match(page.start(), /data-action="undo"/, "until the reload");
  const back = await page.reload();
  assert.deepEqual([back.own().length, back.state().keep.since, ENTRY(back).flats], [0, today(), []]);
  assert.doesNotMatch(back.start(), /data-action="undo"/);
});

test("a visitor who did not say yes gets the same Undo", LIMIT, async (t) => {
  const page = await visit(t, device());
  await page.add(KARL);
  await page.press("home");
  await page.press("restart");
  assert.deepEqual([page.own().length, page.kept().includes(KARL)], [0, false]);
  await page.press("undo");
  assert.deepEqual([page.own().map((f) => f.name), ENTRY(page).flats.map((f) => f.name), page.on.device.size], [[KARL], [KARL], 0]);
});

test("Forget everything after Start over is for good: no Undo is left", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("home");
  await page.press("restart");
  assert.match(page.start(), /data-action="undo"/);
  await page.press("keep-forget");
  await page.press("keep-forget-yes");
  await soon();
  assert.deepEqual([page.own().length, page.state().history, page.kept().includes(KARL)], [0, [], false]);
  assert.doesNotMatch(page.start(), /data-action="undo"/);
});
