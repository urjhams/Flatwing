// The third fix round of "Remember and continue": "Start over" is one step that Undo takes back completely, and
// "Forget everything on this device" also reaches a tab that missed the signal. The page is the one of
// remembered_page.mjs: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEVICE, FORGET } from "../js/keep.js";
import { putTo } from "../js/ui/remember.js";
import { setWeight, startOver, undo } from "../js/ui/store.js";
import { GONE } from "../js/ui/views/keep.js";
import { browser, device, ENTRY, LIMIT, soon, today, visit } from "./remembered_page.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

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

waiting("Start over is at the end of All flats, with its Undo, which brings the flats back (BH-276)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  await page.press("list");
  assert.match(page.html(), /data-action="restart"/, "at the end of All flats");
  assert.doesNotMatch(page.start(), /data-action="restart"|class="clears"/, "nothing of it on the start page");
  await page.press("restart");
  await page.press("list");
  assert.match(page.html(), /data-action="undo"/);
  await page.press("undo");
  assert.deepEqual([page.own().map((f) => f.name), ENTRY(page).flats.map((f) => f.name)], [[KARL], [KARL]]);
});

waiting("Start over at the end of All flats: after a reload the cleared flats stay cleared, and the yes to remembering stays (BH-276)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  await page.press("list");
  await page.press("restart");
  await page.press("list");
  assert.match(page.html(), /data-action="undo"/, "until the reload");
  assert.doesNotMatch(page.start(), /data-action="(undo|restart)"/);
  const back = await page.reload();
  assert.deepEqual([back.own().length, back.state().keep.since, ENTRY(back).flats], [0, today(), []]);
  await back.press("list");
  assert.doesNotMatch(back.html(), /data-action="undo"/);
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

waiting("Clear my data after Start over, at the end of All flats, is for good: no Undo is left (BH-276)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("list");
  await page.press("restart");
  await page.press("list");
  assert.match(page.html(), /data-action="undo"/);
  assert.doesNotMatch(page.start(), /data-action="(undo|restart)"/);
  await page.press("keep-forget");
  await page.press("keep-forget-yes");
  await soon();
  assert.deepEqual([page.own().length, page.state().history, page.kept().includes(KARL)], [0, [], false]);
  assert.doesNotMatch(page.start() + page.html(), /data-action="undo"/);
});

// ---- a tab that missed "Forget everything" ----
/** A second tab that the browser had frozen: the other one forgets, and no event reaches it. */
async function frozen(t, { yes = true } = {}) {
  const it = browser(t), a = it.open(), b = it.open();
  for (const tab of [a, b]) tab.session.set("nsweb-byok-tab-key", "otk-SECRET");
  b.add(KARL);
  if (yes) b.press("keep-yes");
  await it.deliver();
  a.press("keep-forget-yes");
  await soon();
  return { it, a, b };
}
const left = (it, tab) => [tab.names(), tab.wiped, it.entry(), [...tab.session.values()].some((v) => v.includes(KARL) || v.includes("SECRET"))];

// BH-064
for (const [name, yes] of [["with the yes", true], ["without the yes", false]]) {
  test(`a tab ${name} that missed "Forget everything" writes nothing back when it saves: it wipes itself and says so`, LIMIT, async (t) => {
    const { it, b } = await frozen(t, { yes });
    b.add(LEIPZIGER);
    assert.equal(it.device.has(DEVICE), false, "nothing is written, not even for a moment");
    await soon();
    assert.deepEqual(left(it, b), [[], [GONE], null, false]);
  });
}

test("the time of the forgetting is all that stays on the device, and it says nothing about the visitor", LIMIT, async (t) => {
  const before = Date.now(), { it } = await frozen(t);
  assert.deepEqual([...it.device.keys()], [FORGET]);
  assert.match(it.device.get(FORGET), /^\d+$/);
  assert.ok(Number(it.device.get(FORGET)) >= before);
});

test("a late storage event after the tab has wiped itself takes nothing that is new", LIMIT, async (t) => {
  const { it, b } = await frozen(t);
  b.add(LEIPZIGER);
  await soon();
  b.add(KARL);
  await it.deliver();
  assert.deepEqual([b.names(), b.wiped], [[KARL], [GONE]]);
});

test("a new yes after a forgetting is kept, by the tab that forgot and by the one that missed it", LIMIT, async (t) => {
  const { it, a, b } = await frozen(t);
  a.add(LEIPZIGER);
  a.press("keep-yes");
  await soon();
  assert.deepEqual([a.names(), a.wiped, it.entry().remember, it.entry().flats.map((f) => f.name)], [[LEIPZIGER], [GONE], today(), [LEIPZIGER]]);
  const again = a.reload();
  assert.deepEqual([again.names(), again.wiped, again.state.keep.since], [[LEIPZIGER], [], today()]);
  b.add(KARL); // the frozen one wakes: what it held goes, and the new entry stays
  await soon();
  assert.deepEqual([b.names(), b.wiped, it.entry().flats.map((f) => f.name)], [[LEIPZIGER], [GONE], [LEIPZIGER]]);
});

/** Somewhere else "Forget everything" was pressed, and this tab did not hear it. */
const forgottenElsewhere = (on) => { on.device.clear(); on.device.set(FORGET, String(Date.now())); };

test("a page that comes back from the back/forward cache after a forgetting wipes itself and says so", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  page.on.tab.set("nsweb-byok-tab-key", "otk-SECRET");
  const show = async () => { for (const listener of page.heard.pageshow ?? []) listener({ persisted: true }); await soon(); };
  await show();
  assert.equal(page.own().length, 1, "nothing was forgotten, so nothing changes");
  forgottenElsewhere(page.on);
  await show();
  assert.deepEqual([page.own().length, page.state().at, page.state().notice, page.on.tab.has("nsweb-byok-tab-key"), page.kept().includes(KARL)], [0, null, GONE, false, false]);
});

test("a tab loaded again after a forgetting it missed starts clean and says so, and only that once", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  page.on.tab.set("nsweb-byok-tab-key", "otk-SECRET");
  forgottenElsewhere(page.on);
  const back = await page.reload();
  assert.deepEqual([back.own().length, back.state().notice, back.on.tab.has("nsweb-byok-tab-key"), back.kept().includes(KARL)], [0, GONE, false, false]);
  await back.add(LEIPZIGER);
  const third = await back.reload();
  assert.deepEqual([third.own().map((f) => f.name), third.state().notice], [[LEIPZIGER], null]);
});
