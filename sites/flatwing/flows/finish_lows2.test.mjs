// The two low notes of the last review of pull request 23. 1: "Forget everything" while an answer is running with the
// visitor's own key stops that turn. The kit's runtime has no way to stop a turn (and is not edited), so the engine here
// is a stand-in with the members of the kit's engine that the page uses for it, and its turn stays pending. The page is
// the real one. 2: the storage keeps as much as it gives back, the newest, and says
// so when something does not fit. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { FORGET, read, write } from "../js/keep.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { createState } from "../js/ui/store.js";
import { browser, device, El, flatOf, LIMIT, soon, today, until, visit } from "./remembered_page.mjs";

const KEY = "otk_sample", QUESTION = "Which bedroom is the quietest?";

/** The kit's engine as far as a turn needs it: its key, its LLM client, its turn and what the turn may call. */
function standInEngine() {
  const engine = {
    byokKey: KEY, publisherFundedLLM: false, trace: new EventTarget(), top: { llm: { apiKey: KEY } }, consent: new Map([["partner.example", "always"]]),
    actions: { catalog: () => [], execute: async () => "ran" }, onActionConfirm: async () => true, onConsent: async () => "allow",
    turns: [], // the context of each turn, as the kit's loop holds it
    _makeCtx: ({ llm, composition }) => ({ llm, composition, apiKey: engine.byokKey }),
    runTurn() {
      engine.turns.push(engine._makeCtx({ llm: engine.top.llm, composition: { clock: { controller: new AbortController() } } }));
      return new Promise((resolve) => { engine.answer = resolve; });
    },
  };
  return engine;
}

/** A tab with the visitor's own key, its runtime a stand-in. boot() lets the runtime finish loading. */
async function keyedPage(t, { caches } = {}) {
  const on = device(), engine = standInEngine(), observers = [];
  if (caches) on.caches = caches;
  on.tab.set("nsweb-byok-tab-key", KEY);
  on.tab.set("nsweb-byok-router", "");
  let load;
  const loaded = new Promise((done) => { load = done; }), before = globalThis.__noModel;
  globalThis.__noModel = () => loaded.then(() => ({ engine }));
  t.after(() => { globalThis.__noModel = before; });
  class Observer {
    constructor(seen) { this.seen = seen; this.on = false; observers.push(this); }
    observe() { this.on = true; }
    disconnect() { this.on = false; }
  }
  const page = await visit(t, on, { more: { MutationObserver: Observer } });
  const thread = page.get("ns-msgs"), bar = new El(), find = document.querySelector;
  document.querySelector = (selector) => (selector === "#agent-app .ns-inputbar" ? bar : find(selector));
  const tell = () => observers.filter((one) => one.on).forEach((one) => one.seen([]));
  const say = (text, kind = "bot") => {
    const node = Object.assign(new El(), { textContent: text });
    node.classList.contains = (name) => name === kind;
    thread.children.push(node);
    tell();
    return node;
  };
  let turn = null;
  page.get("ns-send").click = () => {
    bar.dataset.turnActive = "true";
    turn = engine.runTurn(page.get("ns-input").value);
    turn.catch(() => {});
    say(page.get("ns-input").value, "user");
  };
  const boot = async () => { load(); await soon(); };
  return { page, engine, say, boot, turn: () => turn };
}

/** A keyed page whose question is on its way: the turn is pending. */
async function running(t, options) {
  const it = await keyedPage(t, options);
  await it.boot();
  await it.page.type(QUESTION);
  await until(() => it.engine.turns.length === 1, "the turn");
  assert.equal(AssistantMount.answers.busy(), true);
  return it;
}

const stored = (page) => JSON.stringify([[...page.on.tab], [...page.on.device]]);

/** What holds once everything is forgotten, while the old turn goes on. */
async function cutOff({ page, engine, say }) {
  const [ctx] = engine.turns;
  assert.deepEqual([engine.byokKey, engine.top.llm.apiKey, ctx.apiKey, ctx.llm.apiKey], ["", "", "", ""], "no key is left");
  assert.equal(ctx.composition.clock.controller.signal.aborted, true, "the model call on its way is aborted");
  await assert.rejects(engine.runTurn("again"), /forgotten/i);
  await assert.rejects(engine.actions.execute({}), /forgotten/i);
  assert.deepEqual([await engine.onActionConfirm([]), await engine.onConsent({}), engine.consent.size], [false, "decline", 0]);
  const kept = stored(page), state = page.state(), answers = AssistantMount.answers;
  assert.deepEqual([answers.running, answers.busy()], [null, false], "the next question is not held up");
  const next = answers.begin("The next question");
  const late = say("LATE ANSWER");
  engine.answer({ text: "LATE ANSWER" });
  await soon();
  assert.equal(next.host.children.includes(late), false, "the late answer reaches no answer of the page");
  assert.deepEqual([stored(page), page.state()], [kept, state], "and changes and writes nothing");
  answers.drop(next);
}

// BH-064
test('"Forget everything" while an answer runs with the visitor\'s key stops that turn', LIMIT, async (t) => {
  const it = await running(t);
  await it.page.press("keep-forget-yes");
  await soon();
  await cutOff(it);
});

// BH-064
for (const [name, hear] of [
  ["in another tab", (page, at) => page.heard.storage.forEach((listener) => listener({ key: FORGET, newValue: at }))],
  ["while the page was away, seen when it is shown again", (page) => page.heard.pageshow.forEach((listener) => listener({ persisted: true }))],
]) {
  test(`a forgetting ${name} stops the running turn too`, LIMIT, async (t) => {
    const it = await running(t), at = String(Date.now());
    it.page.on.device.set(FORGET, at);
    hear(it.page, at);
    await soon();
    await cutOff(it);
  });
}

// BH-064
test("the turn is stopped at the press, not only once the browser has removed the kept houses", LIMIT, async (t) => {
  let removed;
  const slow = { has: async () => false, delete: () => new Promise((done) => { removed = done; }), open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [], delete: async () => true }) };
  const it = await running(t, { caches: slow });
  await it.page.press("keep-forget-yes");
  assert.deepEqual([it.engine.byokKey, it.engine.turns[0].composition.clock.controller.signal.aborted], ["", true]);
  removed?.(true);
  await soon();
});

// BH-064
test("a runtime that is still loading with the key when everything is forgotten comes up without it", LIMIT, async (t) => {
  const it = await keyedPage(t);
  await it.page.press("keep-forget-yes");
  await it.boot();
  assert.equal(it.engine.byokKey, "");
  await assert.rejects(it.engine.runTurn("x"), /forgotten/i);
});

// BH-064
test("a confirmation dialog of the stopped turn is closed as a no", LIMIT, async (t) => {
  const it = await running(t), closed = [], find = document.querySelector;
  document.querySelector = (selector) => (selector === "dialog.assistant-review" ? { close: (value) => closed.push(value) } : find(selector));
  await it.page.press("keep-forget-yes");
  await soon();
  assert.equal(closed[0], "decline");
});

// ---- 2. what does not fit ----
const nameOf = (i) => "Flat " + i;
const ownFlats = (count) => Array.from({ length: count }, (_, i) => flatOf("added-" + (i + 1), nameOf(i + 1)));
const notes = (count, flat = "added-1") => Array.from({ length: count }, (_, i) => ({ flat, fact: "f" + (i + 1), to: { kind: "message" }, date: today() }));
/** What write() keeps of so many flats and notes, as read() gives it back, and what it says did not fit. */
function kept({ flats = 1, put = 0, at = null }) {
  const state = createState(), full = [], plan = { w: 5, d: 4, walls: [], rooms: [], open: [] };
  const own = ownFlats(flats), plans = Object.fromEntries(own.map((f) => [f.id, plan]));
  const text = write({ ...state, flats: [...state.flats, ...own], plans, put: notes(put, own.at(-1).id), at, next: flats + 1 }, { today: today(), full });
  return { entry: read(text), written: JSON.parse(text), full };
}

// BH-061
test("60 flats are all kept with their plans, and nothing is said", () => {
  const { entry, full } = kept({ flats: 60 });
  assert.deepEqual([entry.flats.length, Object.keys(entry.plans).length, full], [60, 60, []]);
});

// BH-061
test("of 61 flats the newest 60 are kept, with their plans, and it is said", () => {
  const { entry, written, full } = kept({ flats: 61, at: "added-1" });
  assert.deepEqual([written.flats.length, Object.keys(written.plans).length], [60, 60], "no more is written than is read back");
  assert.deepEqual([entry.flats.length, entry.flats[0].id, entry.flats.at(-1).id, Object.keys(entry.plans).length, entry.at, entry.next], [60, "added-2", "added-61", 60, "list", 62]);
  assert.deepEqual(full, ["flats"]);
});

// BH-061
test("500 open questions are all kept, and of 501 the newest 500, and it is said", () => {
  const all = kept({ put: 500 }), more = kept({ put: 501 });
  assert.deepEqual([all.entry.put.length, all.full], [500, []]);
  assert.deepEqual([more.written.put.length, more.entry.put.length, more.entry.put[0].fact, more.entry.put.at(-1).fact, more.full], [500, 500, "f2", "f501", ["put"]]);
});

// BH-061
test("the page says once, in a plain sentence, that the oldest flats and questions are not kept", LIMIT, async (t) => {
  const tab = browser(t).open();
  tab.press("keep-yes");
  const many = ownFlats(60);
  tab.update({ ...tab.state, flats: [...tab.state.flats, ...many], put: notes(500), next: 61 });
  assert.equal(tab.state.notice, null, "all of it fits");
  tab.add(nameOf(61));
  assert.equal(tab.state.notice, "The page keeps your newest 60 flats. Older ones are not kept, so they are gone when you close or reload it.");
  tab.update({ ...tab.state, notice: null });
  tab.add(nameOf(62));
  assert.equal(tab.state.notice, null, "said once");
  tab.update({ ...tab.state, put: notes(501, "added-62") });
  assert.equal(tab.state.notice, "The page keeps your newest 500 questions to owners and companies. Older ones are not kept.");
});

// BH-061
test("two tabs with more than 60 flats between them do not answer each other for ever", LIMIT, async (t) => {
  const it = browser(t), a = it.open(), b = it.open();
  a.press("keep-yes");
  await it.deliver();
  const seventy = (tab, name) => tab.update({ ...tab.state, flats: [...tab.state.flats, ...Array.from({ length: 70 }, (_, i) => flatOf("added-" + (tab.state.next + i), name + " " + (i + 1)))], next: tab.state.next + 70 });
  seventy(a, "A");
  seventy(b, "B");
  await it.deliver();
  assert.equal(it.entry().flats.length, 60);
});
