// The two low notes of the last review of pull request 23. 1: "Forget everything" while an answer is running with the
// visitor's own key stops that turn. The kit's runtime has no way to stop a turn (and is not edited), so the engine here
// is a stand-in with the members of the kit's engine that the page uses for it, and its turn stays pending. The page is
// the real one. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { FORGET } from "../js/keep.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { device, El, LIMIT, soon, until, visit } from "./remembered_page.mjs";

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
