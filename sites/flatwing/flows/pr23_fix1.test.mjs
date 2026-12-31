// The first fix round of "Remember and continue": several tabs of one browser, forgetting in all of them, sources that did not
// answer, the questions each way of asking leaves behind, and an entry that is too large. The pages and the tabs are in
// remembered_page.mjs: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { DEVICE, FORGET, forgetAll, isSame, look, read, save, TAB, write } from "../js/keep.js";
import { page as running } from "../agents/page_link.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { isAnsweredBy, joined, noteChanges, putTo } from "../js/ui/remember.js";
import { createState, fromElsewhere, removeFlat, setWeight, undo } from "../js/ui/store.js";
import { BLOCKED, DROPPED, GONE, keepView, NO_ROOM, NOT_GONE } from "../js/ui/views/keep.js";
import { browser, daysAgo, device, El, flatOf, LIMIT, LISTING, model, PRIVATE, rewrite, soon, stand, store, today, until, visit } from "./remembered_page.mjs";

/** A question put to the owner by message, so that it waits for a reply. Where the copy button is gone (BH-274), the
 *  same entry is made as the button made it. */
async function waits(page) {
  if (page.html().includes('data-action="copy"')) return page.press("copy");
  const state = running.get();
  running.update(putTo(state, [state.at], state.card.fact, { kind: "message" }));
  await soon();
}

const A = "Karl-Marx-Allee 90", B = "Leipziger Straße 47", C = "Oranienstraße 25";
const ORDER = [A, B, C].sort();

// ---- 1. several tabs ----
// BH-061
test("a tab opened before the yes changes something: the tab that said yes loses nothing, and both flats are kept", LIMIT, async (t) => {
  const { open, device, entry, deliver } = browser(t), one = open(), other = open();
  other.add(B);
  one.add(A);
  one.press("keep-yes");
  assert.deepEqual(entry().flats.map((f) => f.name), [A]);
  // No event has come yet: the other tab sees the entry at its next change.
  other.change(B, { rent: 700 });
  assert.deepEqual(entry().flats.map((f) => f.name).sort(), [A, B].sort());
  assert.deepEqual([other.state.keep.since, other.state.keep.later, [...other.session.keys()]], [today(), false, []], "it took the yes over");
  await deliver();
  assert.deepEqual([one.names(), other.names(), one.wiped, other.wiped], [[A, B].sort(), [A, B].sort(), [], []]);
  assert.equal(new Set(entry().flats.map((f) => f.id)).size, 2, "both began to count at 1");
  assert.equal(one.flat(B).rent, 700);
  assert.deepEqual([...device.keys()], [DEVICE]);
  assert.deepEqual(open().names(), [A, B].sort(), "after a reload too");
});

// BH-061
test("a tab without a yes takes it over at the event, and without the entry it never touches the device", LIMIT, async (t) => {
  const { open, device, entry, deliver } = browser(t), one = open(), other = open();
  other.add(B);
  other.press("keep-later");
  other.update(removeFlat(other.state, "added-1"));
  other.add(C);
  assert.equal(device.size, 0);
  one.add(A);
  one.press("keep-yes");
  await deliver();
  assert.deepEqual([other.names(), one.names(), other.state.keep.since, other.session.size], [[A, C].sort(), [A, C].sort(), today(), 0]);
  assert.deepEqual(entry().flats.map((f) => f.name).sort(), [A, C].sort());
  assert.equal(other.state.at, other.flat(C).id, "it stays on its own screen");
});

test("three tabs each add a flat: all three are in each tab and after a reload, and Undo takes back only its own", LIMIT, async (t) => {
  const { open, entry, deliver } = browser(t), tabs = [open(), open({ hidden: true }), open()];
  tabs[0].add(A);
  tabs[0].press("keep-yes");
  await deliver();
  tabs[1].add(B);
  tabs[2].add(C); // before the event of the other
  await deliver();
  for (const tab of tabs) assert.deepEqual(tab.names(), ORDER);
  tabs[2].update(undo(tabs[2].state));
  await deliver();
  for (const tab of tabs) assert.deepEqual(tab.names(), [A, B].sort());
  assert.deepEqual(entry().flats.map((f) => f.name).sort(), [A, B].sort());
  assert.deepEqual(tabs[0].reload().names(), [A, B].sort());
  assert.deepEqual(open().names(), [A, B].sort());
});

test("two tabs change one flat: the newer change wins in both, and the city's figures of both stay", LIMIT, async (t) => {
  const { open, deliver, entry } = browser(t), one = open(), other = open();
  one.add(A);
  one.press("keep-yes");
  await deliver();
  one.change(A, { rent: 800, city: { kitas: { value: 3, source: "s", date: "2026" } } });
  other.change(A, { rent: 900 }); // it has not heard of the 800
  await deliver();
  assert.deepEqual([one.flat(A).rent, other.flat(A).rent, entry().flats[0].rent], [900, 900, 900]);
  assert.equal(one.flat(A).city.kitas.value, 3, "a figure is nobody's change");
  one.change(A, { size: 60 });
  await deliver();
  assert.deepEqual([other.flat(A).rent, other.flat(A).size], [900, 60]);
  assert.ok(entry().flats[0].changed >= entry().flats[0].born.length);
});

test("a flat removed in one tab stays removed, also where another tab changes it meanwhile. Undo brings it back to both", LIMIT, async (t) => {
  const { open, deliver, entry } = browser(t), one = open(), other = open();
  one.add(A);
  one.add(B);
  one.press("keep-yes");
  await deliver();
  other.update({ ...other.state, at: other.flat(A).id });
  one.update(removeFlat(one.state, one.flat(A).id));
  other.change(A, { rent: 1 });
  await deliver();
  assert.deepEqual([one.names(), other.names(), entry().flats.length, entry().gone.length], [[B], [B], 1, 1]);
  assert.deepEqual([other.state.at, other.state.notice], ["list", A + " was removed in another tab."]);
  other.update(setWeight(other.state, "bike", 1));
  other.update(undo(other.state));
  assert.deepEqual(other.names(), [B], "Undo of something else does not bring it back");
  await deliver();
  one.update(undo(one.state));
  await deliver();
  assert.deepEqual([one.names(), other.names(), entry().gone], [[A, B].sort(), [A, B].sort(), undefined]);
  assert.deepEqual(open().names(), [A, B].sort());
});

test("wishes and waiting questions of two tabs are put together", LIMIT, async (t) => {
  const { open, deliver, entry } = browser(t), one = open(), other = open();
  one.add(A);
  one.press("keep-yes");
  await deliver();
  const id = one.flat(A).id, asked = (fact, date) => ({ flat: id, fact, to: { kind: "message" }, date });
  one.update({ ...setWeight(one.state, "bike", 1), put: [asked("pets", "2026-12-01")] });
  other.update({ ...setWeight(other.state, "late", 1), put: [asked("viewings", "2026-12-02")] });
  assert.deepEqual([entry().wants.bike, entry().wants.late], [1, 1]);
  assert.deepEqual(entry().put.map((p) => p.fact).sort(), ["pets", "viewings"]);
  await deliver();
  assert.equal(one.state.put.length, 2);
  assert.equal(one.state.wants.late, 0, "the visitor is looking at this one");
  one.change(A, { rent: 5 });
  assert.deepEqual([one.state.wants.bike, one.state.wants.late], [1, 1], "with its next change it has them");
});

// BH-064
test("one tab forgets: the others are empty too, with a yes and without one, and it is said once", LIMIT, async (t) => {
  const { open, deliver, device } = browser(t), one = open(), other = open();
  one.add(A);
  one.press("keep-yes");
  await deliver();
  const third = open({ blocked: true });
  third.add(C);
  one.press("keep-forget-yes");
  await soon();
  await deliver();
  for (const tab of [one, other, third]) assert.deepEqual([tab.names(), tab.wiped, tab.state.notice, [...tab.session.keys()].filter((k) => k !== "flatwing-forget-seen")], [[], [GONE], GONE, []]);
  assert.deepEqual([...device.keys()], [FORGET], "only the time of the forgetting stays");
  other.add(B);
  assert.deepEqual([[...device.keys()], other.state.keep.since], [[FORGET], null], "it is a first visit again");
  const late = open();
  late.add(C);
  assert.equal(late.state.keep.since, null);
  one.press("keep-forget-yes");
  await soon();
  await deliver();
  assert.deepEqual([other.names(), late.names()], [[], []], "without a yes too");
});

// BH-065
test("storage that is blocked in one tab only: that tab remembers nothing and takes nothing from the others", LIMIT, async (t) => {
  const { open, deliver, entry } = browser(t), one = open(), other = open({ blocked: true });
  one.add(A);
  one.press("keep-yes");
  other.add(B);
  await deliver();
  other.change(B, { rent: 3 });
  await deliver();
  assert.deepEqual([one.names(), other.names(), other.state.keep.can, one.wiped], [[A], [B], false, []]);
  assert.deepEqual(entry().flats.map((f) => f.name), [A]);
});

// BH-065
test("no room for a change: what the device kept before stays, and the page says so", LIMIT, async (t) => {
  const { open, entry, device } = browser(t), one = open();
  one.add(A);
  one.press("keep-yes");
  const full = store(device, { writeFails: true });
  one.enter = () => Object.assign(globalThis, { sessionStorage: store(one.session), localStorage: full });
  one.add(B);
  assert.deepEqual([one.names(), one.state.keep.can, entry().flats.length], [[A, B].sort(), false, 1]);
  assert.ok(keepView(one.state).includes(NO_ROOM));
});

test("the entry is removed by hand: the tabs keep what they show, say that they no longer remember, and do not write it again", LIMIT, async (t) => {
  const { open, deliver, device, removeByHand } = browser(t), one = open(), other = open();
  one.add(A);
  one.press("keep-yes");
  await deliver();
  removeByHand();
  other.change(A, { rent: 4 }); // before the event
  await deliver();
  for (const tab of [one, other]) assert.deepEqual([tab.names(), tab.wiped, tab.state.keep.since, tab.state.notice, [...tab.session.keys()]], [[A], [], null, DROPPED, [TAB]]);
  one.change(A, { rent: 5 });
  assert.equal(device.size, 0);
  assert.deepEqual(one.reload().names(), [A], "for the tab it is still kept");
  assert.doesNotMatch(keepView(one.state), /Remember my flats on this device\?/, "it asked once");
  one.press("keep-yes");
  assert.equal(device.size, 1, "a new yes holds");
});

test("a tab that comes back with flats of its own beside the device's shows both", LIMIT, async (t) => {
  const { open } = browser(t), one = open(), other = open();
  other.add(B);
  other.close();
  one.add(A);
  one.press("keep-yes");
  const back = open({ session: other.session });
  assert.deepEqual([back.names(), back.state.keep.since], [[A, B].sort(), today()]);
});

test("the parts of it: what counts as a change, what is taken over, and the storage's own calls", (t) => {
  const flat = flatOf("added-1", A), state = { ...createState(), flats: [flat], next: 2 }, marks = new Map();
  assert.ok(isSame(flat, { ...flat, asking: true }));
  assert.ok(!isSame(flat, { ...flat, rent: 5 }));
  assert.deepEqual(noteChanges(marks, state, 100), { removed: new Set(), returned: new Set(), changed: new Set() });
  const { born } = marks.get("added-1");
  assert.deepEqual([...noteChanges(marks, { ...state, flats: [] }, 200).removed], [born]);
  assert.deepEqual([...noteChanges(marks, state, 50).returned], [born]);
  assert.equal(marks.get("added-1").changed, 101, "a clock that goes back makes no change older");
  const entry = read(write(state, { remember: today(), today: today(), marks, gone: ["b1"] }));
  assert.deepEqual([entry.flats[0].born, entry.flats[0].changed, entry.gone], [born, 101, ["b1"]]);
  assert.equal(joined(state, entry, marks), state, "nothing newer: the same state");
  const next = fromElsewhere({ ...state, history: [{ flats: [], wants: state.wants }] }, { flats: new Map([["added-2", flatOf("added-2", B)]]), gone: new Set(["added-1"]), wants: { bike: 1 } });
  assert.deepEqual([next.flats.map((f) => f.id), next.history[0].flats.map((f) => f.id), next.history[0].wants.bike], [["added-2"], ["added-2"], 1]);
  const device = new Map([[DEVICE, "x"], ["other", "y"]]), written = [];
  const local = store(device), set = local.setItem;
  const full = true, heard = [];
  local.setItem = (k, v) => { if (k === FORGET) heard.push(device.has(DEVICE)); if (full && device.has(DEVICE)) throw new Error("QuotaExceededError"); written.push(k); set(k, v); };
  stand(t, { sessionStorage: store(new Map()), localStorage: local });
  assert.equal(look(), "x");
  assert.deepEqual([save("{}", false), save(null, false), device.get(DEVICE)], [true, true, "x"], "without a yes the device entry stays");
  forgetAll();
  assert.deepEqual([written, heard, [...device.keys()]], [[FORGET], [false], ["other", FORGET]], "the signal comes after the entry is gone, and has room then");
});

// ---- 2. forgetting, and the key ----
const KEY = "sk-ant-" + "abcdef0123456789".repeat(3);
/** The visitor saves his key in this tab. */
async function withKey(t, page) {
  t.mock.method(AssistantMount, "start", async () => { page.get("agent-app").innerHTML = "the runtime with the key"; return {}; });
  page.get("ai-key").value = KEY;
  await page.fire("submit", Object.assign(new El("form"), { id: "key-form" }));
  await until(() => AssistantMount.keyed, "the key is ready");
  assert.equal(page.on.tab.get("nsweb-byok-tab-key"), KEY);
}
const heardForget = (page) => { page.on.device.clear(); for (const listener of page.heard.storage) listener({ key: FORGET, newValue: "1" }); };

// BH-064
for (const yes of [true, false]) {
  test("Forget everything in another tab takes this tab's key, flats and questions, " + (yes ? "with" : "without") + " a yes, and says so once", LIMIT, async (t) => {
    const page = await visit(t);
    await page.add(A);
    if (yes) await page.press("keep-yes");
    await page.press("ask", "pets");
    await waits(page);
    assert.equal(page.state().put.length, 1);
    await withKey(t, page);
    page.get("ai-key").value = page.get("free-key").value = KEY; // typed again, and not saved
    heardForget(page);
    assert.deepEqual([AssistantMount.keyed, page.get("agent-app").innerHTML, page.on.tab.size, page.get("ai-key").value, page.get("free-key").value], [false, "", 0, "", ""], "at once");
    await soon();
    assert.deepEqual([page.own().length, page.state().put, page.state().at, page.on.device.size], [0, undefined, null, 0]);
    assert.equal(page.shown().split(GONE).length - 1, 1);
    await page.press("open", "kreuzberg");
    await page.press("home");
    assert.ok(!page.shown().includes(GONE), "once");
  });
}

test("Forget everything while the key is still being saved: the key does not come back", LIMIT, async (t) => {
  const page = await visit(t);
  let ready;
  AssistantMount.booting = new Promise((done) => (ready = done));
  const saved = AssistantMount.useKey(KEY);
  heardForget(page);
  ready(null);
  assert.equal(await saved, "Everything was forgotten, so your key was not saved.");
  assert.deepEqual([AssistantMount.keyed, page.on.tab.size, page.get("agent-app").innerHTML], [false, 0, ""]);
  t.mock.method(AssistantMount, "start", async () => { page.get("agent-app").innerHTML = "the runtime with the key"; heardForget(page); page.get("agent-app").innerHTML = "the runtime with the key"; return {}; });
  assert.equal(await AssistantMount.useKey(KEY), "Everything was forgotten, so your key was not saved.");
  assert.deepEqual([AssistantMount.keyed, AssistantMount.booting, page.on.tab.size, page.get("agent-app").innerHTML], [false, null, 0, ""]);
});

test("the houses that another tab's browser does not let go are said to be there", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(A);
  page.on.caches.delete = async () => { throw new Error("no"); };
  heardForget(page);
  await until(() => page.state().notice === NOT_GONE, "it says so");
  assert.equal(page.own().length, 0);
});

// BH-060
test("no key gets into the entry, wherever the page holds one", () => {
  for (const key of [KEY, "sk-proj-" + "Ab1_".repeat(10), "otk_v1_eu_" + "Ab1".repeat(10), "tk-" + "Ab1".repeat(10)]) {
    const said = { value: "yes " + key, source: "message", by: key, label: key, note: key, quote: "see " + key };
    const flat = flatOf("added-1", "Flat " + key, {
      text: "Kaltmiete 900\n" + key, query: key, district: key, ref: key.slice(0, 30), adNumber: key.slice(0, 30), key, got: { pets: said, [key]: said }, fix: { note: key }, facts: { night_db: { value: 1, source: key, by: key } },
      replies: [{ words: key, clear: true, fact: "pets" }], apart: [{ fact: "pets", ...said }], company: { name: key, knows: true }, dismissed: [key], confirmed: [key],
      city: { kitas: { value: 1, source: key, date: key }, hints: [{ text: key, why: key, source: key }], odd: { value: { a: key }, source: key }, [key]: { value: key, source: key } },
    });
    const state = {
      ...createState(), flats: [flat], next: 2, at: key, wants: { bike: 1, [key]: 1, late: key }, notice: key, key, card: { said: key }, keep: { since: key, key }, rents: { a: key },
      plans: { "added-1": { w: 1, d: 1, walls: [], rooms: [{ id: 1, m2: 9, at: [0, 0], floor: [], sides: [], name: key }], open: [], key }, [key]: {} },
      put: [{ flat: "added-1", fact: "pets", to: { kind: "site", name: key, domain: "a.example", key }, date: "2026-12-01" }],
    };
    const entry = write(state, { remember: key, later: key, today: today() });
    assert.ok(!entry.includes(key) && !entry.includes(key.slice(0, 30)), entry);
    const back = read(entry);
    assert.deepEqual([back.flats.length, back.flats[0].got.pets.value, back.wants.bike], [1, "yes [left out: looks like a key]", 1], "the rest is kept");
  }
  assert.throws(() => write({ ...createState(), next: KEY }, { today: today() }));
  const listing = "2-Zi.-Whg., S-Bahn, 85 m2, Objekt WS-201, TK-Anschluss";
  assert.equal(read(write({ ...createState(), flats: [flatOf("added-1", A, { text: listing })], next: 2 }, { today: today() })).flats[0].text, listing);
});

// ---- 3. a source that did not answer ----
const bvgDown = (url) => url.includes("bvg.transport");

// BH-063
test("a source that failed gives no day to the figures, and the next visit offers to read them again", LIMIT, async (t) => {
  const page = await visit(t, device(), { city: { down: bvgDown } });
  const { id } = await page.add(A);
  assert.deepEqual([page.own()[0].read, page.own()[0].city.commute.value], [undefined, null]);
  assert.doesNotMatch(page.shown(), /were not all read/, "not on the visit that has just tried");
  const still = await page.reload({ city: { down: bvgDown } });
  assert.match(still.shown(), /The city's figures were not all read\. Read them now\?/);
  assert.deepEqual(still.seen.fetched, [], "nothing before the press");
  await still.press("keep-again", id);
  await until(() => still.state().reread?.lines, "it was tried");
  assert.match(still.shown(), /Could not be read: To Alex\./);
  assert.doesNotMatch(still.shown(), /The old figures stay/, "there are none");
  assert.equal(still.own()[0].read, undefined);
  const back = await still.reload();
  assert.match(back.shown(), /were not all read/);
  await back.press("keep-again", id);
  await until(() => back.own()[0].read === today(), "all of them are there");
  assert.match(back.shown(), /To Alex: 13 min, before no figure\./);
  assert.doesNotMatch((await back.reload()).shown(), /were not all read/);
});

test("which figures count as answered: an honest no does, a failure and a part that failed do not", () => {
  const down = { value: null, source: "s", reason: "the source could not be read" }, none = { value: null, source: "s", date: "2026", reason: "the source has no figure for this place" }, good = { value: 3, source: "s", date: "2026" };
  assert.deepEqual([good, none, down, { ...down, reason: "the source did not answer in time" }, null, undefined].map((figure) => isAnsweredBy("kitas", figure)), [true, true, false, false, false, false]);
  assert.deepEqual([isAnsweredBy("crime", { area: good, berlin: good }), isAnsweredBy("crime", { area: good, berlin: down })], [true, false]);
  assert.deepEqual([isAnsweredBy("commute", { ...good, places: { stops: good } }), isAnsweredBy("commute", good)], [true, false], "the stops come with it, or could not be read");
});

// ---- 4. the questions each way of asking leaves open, and undoing one press ----
const ONE_OPEN = /1 question is still open\. Check now\?/;
const silent = async () => { throw new Error("down"); };
const nothing = async ({ refs }) => refs.map((ref) => ({ ref, known: true }));
const OFF = { navigator: { onLine: false, clipboard: { writeText: async () => {}, readText: async () => "" } } };

// BH-062
for (const [name, ask] of [["did not know", nothing], ["did not answer", silent]]) {
  test("a question for all flats that a site " + name + " is open after a reload, once", LIMIT, async (t) => {
    const page = await visit(t, device(), { ask });
    await page.addListed(A, LISTING);
    await page.press("list");
    await page.press("all", "pets");
    await page.press("all-send");
    assert.equal(page.seen.asked.length, 1);
    const back = await page.reload();
    assert.match(back.shown(), ONE_OPEN);
    assert.deepEqual(back.state().put.map(({ fact, to }) => [fact, to.kind, to.domain]), [["pets", "site", "lindenhof.example"]]);
  });
}

// BH-062
test("a question the assistant asked for the visitor is open after a reload, once", LIMIT, async (t) => {
  const page = await visit(t, device(), { ask: nothing });
  await page.addListed(A, LISTING);
  const { id } = page.own()[0], cards = await running.cards("pets", id);
  const { reached } = await running.send("pets", id, cards);
  assert.equal(reached.length, 1);
  const back = await page.reload();
  assert.match(back.shown(), ONE_OPEN);
  assert.deepEqual(back.state().put.map(({ flat, fact, to }) => [flat, fact, to.domain]), [[id, "pets", "lindenhof.example"]]);
});

// BH-062
test("a question on an answer card that could not be read is open after a reload, once", LIMIT, async (t) => {
  const page = await visit(t, device(), { card: silent });
  await page.addListed(B, PRIVATE);
  await page.press("ask", "heating");
  page.get("code").value = "FW-7K2M";
  await page.press("code");
  await page.press("card-send");
  assert.equal(page.seen.cards.length, 1);
  assert.match(page.shown(), /The answers site did not answer\. Nothing changed\./);
  const back = await page.reload();
  assert.match(back.shown(), ONE_OPEN);
  assert.deepEqual(back.state().put.map(({ fact, to }) => [fact, to]), [["heating", { kind: "card", code: "FW-7K2M" }]]);
});

// BH-016
test("without a network nothing was asked, so nothing waits after a reload: one flat, all flats, the assistant and a card", LIMIT, async (t) => {
  const page = await visit(t, device(), { more: OFF });
  await page.addListed(A, LISTING);
  const { id } = page.own()[0];
  await page.press("ask", "pets");
  await page.press("send");
  assert.match(page.shown(), /Asking needs a connection/);
  await page.press("list");
  await page.press("all", "pets");
  await page.press("all-send");
  await running.send("pets", id, await running.cards("pets", id));
  await page.addListed(B, PRIVATE);
  await page.press("ask", "heating");
  page.get("code").value = "FW-7K2M";
  await page.press("code");
  await page.press("card-send");
  assert.deepEqual([page.seen.asked, page.seen.cards], [[], []]);
  const back = await page.reload();
  assert.deepEqual([back.own().length, back.state().put], [2, []]);
  assert.doesNotMatch(back.shown(), /still open/);
});

// BH-064
test("Forget everything in this tab takes the key and the runtime that holds it", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(A);
  await withKey(t, page);
  await page.press("home");
  await page.press("keep-forget");
  await page.press("keep-forget-yes");
  await until(() => page.own().length === 0, "forgotten");
  assert.deepEqual([AssistantMount.keyed, page.get("agent-app").innerHTML, [...page.on.tab.keys()]], [false, "", ["flatwing-forget-seen"]]);
});

test("two answers of one press are one step: Undo takes both back", LIMIT, async (t) => {
  const page = await visit(t, device(), { ask: nothing });
  await page.addListed(A, LISTING);
  for (const fact of ["pets", "viewings"]) {
    await page.press("ask", fact);
    await page.press("send");
  }
  const back = await page.reload({ ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true, pets: "yes", viewings: "Tuesday 18:00", as_of: today() })) });
  await back.press("keep-check");
  await back.press("keep-send", "lindenhof.example");
  assert.equal(back.seen.asked.length, 1);
  assert.deepEqual([back.own()[0].got?.pets?.value, back.own()[0].got?.viewings?.value], ["yes", "Tuesday 18:00"]);
  await back.press("undo");
  assert.deepEqual([back.own()[0].got?.pets, back.own()[0].got?.viewings], [undefined, undefined]);
});

// ---- 5. an entry that is too large, and the small ones ----
const MOST = 4_500_000;
/** Houses with many corners, so that a few flats are more than a browser keeps. */
const many = (n) => Array.from({ length: n }, (_, i) => ({ floors: 5, outline: Array.from({ length: 1000 }, (_, k) => [391000 + i + (k % 2) * 300 + k / 1000, 5819000 + (k < 500 ? k : 1000 - k)]) }));
const ringOf = (n) => ({ value: many(n), source: "the register", date: "2026-12-25" });
const groundOf = (n) => ({ value: { floors: 5, outline: many(1).map((h) => h.outline), around: many(n), ground: null }, source: "the register", date: "2026-12-25" });
const kitas = { value: 4, source: "the Kitas", date: "2026-12-25" };

test("an entry that would be too large loses the houses around first, then other figures of the city, and never an answer", () => {
  const got = { pets: { value: "yes", source: "message", by: "B", date: "2026-12-25" } };
  const own = { got, text: "x".repeat(5000), replies: [{ words: "y".repeat(5000), clear: true }] };
  const flats = [["added-1", A, 250], ["added-2", B, 150]].map(([id, name, n]) => flatOf(id, name, { ...own, city: { kitas, ring: ringOf(n), house: groundOf(20) } }));
  const state = { ...createState(), flats, next: 3 }, left = [];
  const entry = write(state, { today: today(), left }), back = read(entry);
  assert.ok(entry.length <= MOST && entry.length > 1_000_000, String(entry.length));
  assert.deepEqual(left, ["added-1"], "the largest goes, and it is enough");
  assert.deepEqual(back.flats.map((f) => [Object.keys(f.city).sort(), f.read]), [[["house", "kitas"], undefined], [["house", "kitas", "ring"], today()]], "without its day the page offers to read it again");
  for (const [i, flat] of back.flats.entries()) assert.deepEqual([flat.got, flat.text, flat.replies, flat.address], [got, own.text, own.replies, flats[i].address]);
  const other = flatOf("added-1", A, { ...own, city: { kitas, ring: ringOf(150), house: groundOf(500) } }), more = [];
  assert.deepEqual(Object.keys(read(write({ ...state, flats: [other] }, { today: today(), left: more })).flats[0].city), ["kitas"], "then the largest of the others");
  assert.deepEqual([more, Object.keys(other.city)], [["added-1"], ["kitas", "ring", "house"]], "the page itself keeps them");
  const small = [];
  write({ ...state, flats: [flatOf("added-1", A)] }, { today: today(), left: small });
  assert.deepEqual(small, []);
  const long = Array.from({ length: 100 }, () => ({ words: "z".repeat(5000), clear: true }));
  assert.throws(() => write({ ...state, flats: Array.from({ length: 10 }, (_, i) => flatOf("added-" + (i + 1), A + i, { replies: long })) }, { today: today() }), /too large/);
});

test("the page says once whose figures it could not keep, and offers them after a reload. The other tab keeps its own", LIMIT, async (t) => {
  const { open, deliver, entry } = browser(t), one = open(), other = open();
  one.add(A, { city: { kitas, ring: ringOf(200) } });
  one.press("keep-yes");
  await deliver();
  assert.equal(one.state.notice, null);
  one.add(B, { city: { kitas, ring: ringOf(220) } });
  assert.match(one.state.notice, new RegExp("no room for all of the city's figures\\. Some of " + B + " are left out, and the page offers to read them again when you come back\\. Your own entries and answers are kept\\."));
  one.change(B, { rent: 5 });
  assert.doesNotMatch(one.state.notice ?? "", /no room[\s\S]*no room/);
  one.update({ ...one.state, notice: null, at: "list" });
  assert.equal(one.state.notice, null, "once");
  assert.ok(one.flat(B).city.ring && !entry().flats.find((f) => f.name === B).city.ring);
  await deliver();
  other.change(B, { rent: 6 });
  await deliver();
  assert.ok(one.flat(B).city.ring, "a change from a tab without them does not take them away");
  assert.equal(one.flat(B).rent, 6);
  const back = open();
  back.update({ ...back.state, at: back.flat(B).id });
  assert.match(keepView(back.state), /figures were not all read\.[\s\S]*Read them now\?/);
});

test("answers that alone are too large are not dropped: the page says that it cannot keep them", LIMIT, async (t) => {
  t.mock.method(console, "error", () => {});
  const { open } = browser(t), one = open(), long = Array.from({ length: 100 }, () => ({ words: "z".repeat(5000), clear: true }));
  for (let i = 0; i < 12 && one.state.keep.can; i++) one.add("Flat " + (i + 1), { replies: long });
  assert.deepEqual([one.state.keep.can, one.names().length], [false, 9], "nothing is taken from the page");
  assert.ok(keepView(one.state).includes(BLOCKED));
});

// BH-062
test("the open questions that were closed with X can be opened again without a reload", LIMIT, async (t) => {
  const page = await visit(t);
  await page.addListed(A, LISTING);
  await page.press("ask", "pets");
  await waits(page);
  const back = await page.reload();
  await back.press("keep-check");
  assert.match(back.shown(), /Your open questions/);
  assert.doesNotMatch(back.shown(), ONE_OPEN);
  await back.press("keep-shut");
  assert.match(back.shown(), ONE_OPEN);
  await back.press("keep-check");
  assert.match(back.shown(), /Your open questions/);
});

test("a site that left the directory is not asked, and the page says so", LIMIT, async (t) => {
  const page = await visit(t, device(), { ask: nothing });
  await page.addListed(A, LISTING);
  await page.press("keep-yes");
  await page.press("ask", "pets");
  await page.press("send");
  rewrite(page.on, (entry) => { entry.flats[0].text = entry.flats[0].text.replace("Lindenhof Homes", "Gone Homes"); entry.put[0].to = { kind: "site", name: "Gone Homes", domain: "gone.example" }; });
  const back = await page.reload();
  await back.press("keep-check");
  assert.match(back.shown(), /Gone Homes cannot be asked any more\. You can still send the owner a message\./);
  assert.doesNotMatch(back.html(), /data-action="keep-send"/);
});

// BH-063
test("old figures without a network: nothing is asked, the page says why, and the offer stays", LIMIT, async (t) => {
  const page = await visit(t);
  const { id } = await page.add(A);
  await page.press("keep-yes");
  rewrite(page.on, (entry) => void (entry.flats[0].read = daysAgo(40)));
  const back = await page.reload({ more: OFF });
  await back.press("keep-again", id);
  assert.deepEqual([back.seen.fetched, back.state().reread, back.own()[0].read], [[], undefined, daysAgo(40)]);
  assert.match(back.pill(), /needs a connection/);
  assert.match(back.shown(), /Read them again\?/);
});

for (const [name, leave] of [["Start over", (page) => page.press("restart")], ["Forget everything", (page) => page.press("keep-forget-yes")], ["Forget everything in another tab", (page) => heardForget(page)]]) {
  test(name + " while the figures are read again: what comes later is dropped", LIMIT, async (t) => {
    const page = await visit(t);
    const { id } = await page.add(A);
    await page.press("keep-yes");
    rewrite(page.on, (entry) => void (entry.flats[0].read = daysAgo(40)));
    const back = await page.reload(), { fetch } = globalThis, waiting = [];
    globalThis.fetch = (url) => new Promise((done) => waiting.push(() => done(fetch(url))));
    back.press("keep-again", id);
    await until(() => waiting.length > 0, "the city is asked");
    await leave(back);
    await until(() => back.own().length === 0, "it is left");
    globalThis.fetch = fetch;
    for (const go of waiting) go();
    await soon(200);
    assert.deepEqual([back.own().length, back.state().reread, back.state().at], [0, undefined, null]);
  });
}

test("a storage event of something else, or without an entry, changes nothing in a tab without a yes", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(A);
  const before = page.state();
  for (const event of [{ key: "another-key", newValue: "1" }, { key: DEVICE, newValue: null }, { key: null, newValue: null }, { key: FORGET, newValue: null }]) for (const listener of page.heard.storage) listener(event);
  page.on.device.set(DEVICE, "{broken");
  for (const listener of page.heard.storage) listener({ key: DEVICE, newValue: "{broken" });
  assert.equal(page.state(), before);
  assert.ok(page.on.tab.has(TAB));
});

test("none of this called a model", () => assert.equal(model.calls, 0));
