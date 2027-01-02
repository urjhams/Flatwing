// D-013: an answer of the assistant is a panel in the place where the tiles open, on the screen where the question was
// asked. The start shows nothing of the conversation. A consent card that waits counts as "Do not send" when the visitor
// leaves. The page is the real one; the document and the kit's runtime are stand-ins that write into the thread as
// runtime/ui.js does: the question's bubble, a status line, cards, then the answer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createState, open, openPanel } from "../js/ui/store.js";
import { allView, askForm } from "../js/ui/views/all.js";
import { listView } from "../js/ui/views/list.js";
import { startView } from "../js/ui/views/start.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const LIMIT = { timeout: 8000 };
const SITE = new URL("../", import.meta.url).href;
const INDEX = readFileSync(new URL("index.html", SITE), "utf8");
const CSS = readFileSync(new URL("styles/page.css", SITE), "utf8");
const FIRST = "Which bedroom is the quietest?";
const SECOND = "Can I bring my monkey?";
const FREE = "The free AI model: it wrote these words. It can be wrong."; // changed by plan D of 2026-12-25: one vocabulary for who said it (js/who_said.js)

let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: found.url + "?panel=" + visits } : found;
  },
});
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};

// ---- the stand-in document: a tree of nodes that move, and observers that are told a microtask later ----
let observers = [];
const changed = (node) => {
  for (const one of observers) if (one.targets.has(node)) queueMicrotask(() => one.seen([]));
};
class Observer {
  targets = new Set();
  constructor(seen) {
    this.seen = seen;
    observers.push(this);
  }
  observe(node) {
    this.targets.add(node);
  }
  disconnect() {
    this.targets.clear();
  }
}
class Node_ {
  constructor(more = {}) {
    Object.assign(this, { children: [], parent: null, dataset: {}, style: { setProperty() {} }, handlers: {}, innerHTML: "", value: "", own: "", className: "", hidden: false, open: false, scrolled: 0 }, more);
    const names = () => this.className.split(" ").filter(Boolean);
    this.classList = {
      contains: (name) => names().includes(name),
      add: (name) => names().includes(name) || (this.className = [...names(), name].join(" ")),
      remove: (name) => (this.className = names().filter((n) => n !== name).join(" ")),
      toggle() {},
    };
  }
  get textContent() {
    return this.own + this.children.map((c) => c.textContent).join("");
  }
  set textContent(text) {
    this.replaceChildren();
    this.own = text;
  }
  get firstElementChild() {
    return this.children[0] ?? null;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.remove();
      node.parent = this;
      this.children.push(node);
    }
    changed(this);
  }
  appendChild(node) {
    this.append(node);
  }
  replaceChildren(...nodes) {
    this.own = "";
    for (const child of [...this.children]) child.remove();
    this.append(...nodes);
  }
  remove() {
    if (!this.parent) return;
    const from = this.parent;
    this.parent = null;
    from.children = from.children.filter((child) => child !== this);
    changed(from);
  }
  addEventListener(name, handler) {
    (this.handlers[name] ??= []).push(handler);
  }
  click() {
    for (const handler of this.handlers.click ?? []) handler();
  }
  closest(selector) {
    return selector === "#" + this.id ? this : this.parent?.closest(selector) ?? null;
  }
  /** Only the buttons that say no are looked for by a selector. */
  querySelectorAll(selector) {
    if (!selector.includes("data-d=")) return [];
    return this.children.flatMap((child) => [...(selector.includes('[data-d="' + child.dataset.d + '"]') ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector() {
    return null;
  }
  setAttribute() {}
  focus() {
    document.activeElement = this;
  }
  scrollIntoView() {
    this.scrolled++;
  }
}

/** Open the real page with a kit whose turns the test drives. */
async function visit(t, { keyed = false } = {}) {
  visits++;
  observers = [];
  const made = {};
  const get = (id) => (made[id] ??= new Node_({ id }));
  for (const [inside, outside] of [["ai-question", "assistant"], ["ai-said", "assistant"], ["ai-answer", "ai-said"], ["ai-source", "ai-said"], ["ai-old", "ai-said"], ["ai-old-title", "ai-old"], ["ai-old-list", "ai-old"]]) get(outside).append(get(inside));
  get("assistant").hidden = true;
  let slot = new Node_();
  let sheet = "";
  // A redraw takes away what stood in the page and brings an empty place for the answer.
  Object.defineProperty(get("pages"), "innerHTML", { get: () => sheet, set: (html) => {
    sheet = html;
    slot.replaceChildren();
    slot = html.includes('class="answers"') ? new Node_() : null;
    slot ??= Object.assign(new Node_(), { gone: true });
  } });
  const listeners = {};
  const document = {
    URL: SITE + "index.html", baseURI: SITE, body: new Node_(), head: new Node_(), activeElement: null,
    getElementById: get,
    querySelector: (selector) => (selector === "#pages .answers" ? (slot.gone ? null : slot) : selector === "#agent-app .ns-inputbar" ? get("bar") : /^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new Node_()),
    querySelectorAll: () => [],
    createElement: () => new Node_(),
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const say = (className, text) => {
    const node = new Node_({ className });
    node.textContent = text;
    get("ns-msgs").append(node);
    return node;
  };
  const turn = (active) => {
    get("bar").dataset.turnActive = String(active);
    changed(get("bar"));
  };
  const kit = {
    asked: [], forgotten: 0, wait: null,
    /** A line of the kit in the running turn. */
    status: (text) => say("ns-msg bot ns-turn-status", text),
    /** The answer, and with it the end of the turn. */
    async answer(text) {
      say("ns-msg bot", text);
      turn(false);
      await soon();
    },
    async end() {
      turn(false);
      await soon();
    },
    /** A consent card, as the engine asks for it. Its answer is noted. */
    async card() {
      const card = { said: null };
      Promise.resolve(engine.onConsent({ peerLabel: "Lindenhof Homes" })).then((said) => (card.said = said));
      card.node = kit.last;
      await soon();
      return card;
    },
  };
  const engine = {
    byokKey: "", publisherFundedLLM: true, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false,
    onConsent: () => new Promise((resolve) => {
      kit.last = say("ns-msg bot ns-consent", "Contact Lindenhof Homes on your behalf?");
      for (const d of ["allow", "decline"]) {
        const button = new Node_({ dataset: { d } });
        button.addEventListener("click", () => resolve(d));
        kit.last.append(button);
      }
    }),
  };
  get("ns-send").addEventListener("click", () => {
    kit.asked.push(get("ns-input").value);
    say("ns-msg user", get("ns-input").value);
    turn(true);
  });
  get("ns-newchat").addEventListener("click", () => kit.forgotten++);
  const boot = async () => {
    await kit.wait;
    say("ns-msg bot", "The greeting of the kit");
    return { engine };
  };
  const store = (kept) => ({ getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v), removeItem: (k) => delete kept[k] });
  const globals = {
    document, __boot: boot, MutationObserver: Observer,
    sessionStorage: store(keyed ? { "nsweb-byok-tab-key": "otk_sample", "nsweb-byok-router": "" } : {}), localStorage: store({}),
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?panel=" + visits);
  await soon();
  const submit = async (text) => {
    get("q").value = text;
    listeners.submit({ target: get("ask-bar"), preventDefault() {} });
    await soon();
  };
  return {
    get, kit, engine,
    html: () => sheet,
    land: () => get("land").innerHTML,
    /** The question of the open panel, or null while there is none in the page. */
    title: () => (!get("assistant").hidden && get("assistant").parent === slot ? get("ai-question").textContent : null),
    answer: () => get("ai-answer").textContent,
    older: () => (get("ai-old").hidden ? [] : get("ai-old-list").children.map((item) => item.textContent)),
    /** Type a question; without a key the first press shows the line and the second one sends. */
    async ask(text) {
      await submit(text);
      if (!keyed) await submit(text);
    },
    submit,
    async press(action, id, inside = null) {
      const button = new Node_({ dataset: { action, id }, parent: inside });
      listeners.click({ target: { closest: () => button } });
      await soon();
    },
  };
}

// D-013. No behavior in BEHAVIORS.md fits.
test("a question on a flat opens a panel there: the question is the title, the answer under it, then where it is from", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  assert.equal(page.title(), null, "premise: nothing is asked yet");
  await page.ask(FIRST);
  assert.equal(page.title(), FIRST);
  assert.equal(page.answer(), "Asking the free AI model what you mean"); // changed by plan D of 2026-12-25: the line names whom and why
  assert.equal(page.get("ai-source").hidden, true, "no source before there is an answer");
  const status = page.kit.status("Reading the flats...");
  await soon();
  assert.equal(page.answer(), "Reading the flats..."); // one line at a time: the page's own is gone
  status.remove();
  await page.kit.answer("Karlshorst, 36 dB at night.");
  assert.equal(page.answer(), "Karlshorst, 36 dB at night.");
  assert.equal(page.get("ai-source").textContent, FREE);
  assert.equal(page.get("ai-source").hidden, false);
  assert.ok(page.get("assistant").scrolled, "it is brought into view");
  assert.match(page.html(), /^<div class="page"><div class="answers"><\/div>/, "its place is the first of the page");
  await page.press("answer-shut");
  assert.equal(page.title(), null, "X closes it");
});

test("an older answer of the same screen folds under Earlier questions, newest first, and another flat shows none of them", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  for (const [question, answer] of [[FIRST, "Karlshorst."], [SECOND, "I don't know."], ["Is there a lift?", "It does not say."]]) {
    await page.ask(question);
    await page.kit.answer(answer);
  }
  assert.equal(page.title(), "Is there a lift?");
  assert.equal(page.get("ai-old-title").textContent, "Earlier questions (2)");
  assert.deepEqual(page.older(), [SECOND + "I don't know." + FREE, FIRST + "Karlshorst." + FREE]);
  await page.press("open", "kreuzberg");
  assert.equal(page.title(), null);
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  assert.deepEqual(page.older(), []);
});

test("the start shows nothing of the conversation, before and after a visit to a flat", LIMIT, async (t) => {
  const page = await visit(t);
  assert.equal(page.title(), null);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  await page.press("home");
  assert.equal(page.get("assistant").hidden, true);
  assert.doesNotMatch(page.land(), /class="answers"|Karlshorst\.|quietest/);
  assert.match(INDEX, /<div id="thread" hidden><div id="agent-app">/, "the kit's own thread is never seen");
  await page.press("open", "marzahn");
  assert.equal(page.title(), null, "an answer that was read is gone when the visitor left");
});

test("a question typed on the start opens All flats with its answer there", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(FIRST);
  assert.match(page.html(), /class="flats"/);
  assert.equal(page.title(), FIRST);
  await page.kit.answer("Karlshorst.");
  assert.equal(page.answer(), "Karlshorst.");
});

test("an answer that comes after the visitor left is there when they come back", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.press("open", "kreuzberg");
  await page.kit.answer("Karlshorst.");
  assert.equal(page.title(), null);
  await page.press("open", "marzahn");
  assert.equal(page.title(), FIRST);
  assert.equal(page.answer(), "Karlshorst.");
});

test("one panel is open at a time: a tile closes the answer, and a question closes the tile", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  for (const [action, id] of [["panel", "night"], ["offer", "genuine"], ["ask", "pets"]]) {
    await page.ask(FIRST);
    assert.doesNotMatch(page.html(), /class="pan"/, "the tile's panel is closed");
    await page.kit.answer("Karlshorst.");
    await page.press(action, id);
    assert.equal(page.title(), null, action);
    assert.match(page.html(), /class="pan"/);
  }
});

test("a tile that the assistant opens itself stands under its answer, also on another flat", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("list");
  await page.ask(FIRST);
  const { page: running } = await import("../agents/page_link.js");
  running.update(openPanel(open(running.get(), "karlshorst"), "night"));
  await soon();
  assert.equal(page.title(), FIRST, "the answer went along");
  assert.match(page.html(), /class="answers"><\/div>[^]*class="pan"/);
  await page.kit.answer("Karlshorst.");
  assert.equal(page.answer(), "Karlshorst.");
  running.update(open(running.get(), "marzahn")); // later, another agent: that answer is complete and stays behind
  await soon();
  assert.equal(page.title(), null);
});

// BH-026
test("on All flats the page's own answers stand in the same place, above the ranking, and one at a time", LIMIT, async (t) => {
  const state = { ...createState(), at: "list", all: { id: 1, fact: "pets", fixed: true, cards: [], notes: [], declined: [] } };
  const html = listView(state);
  assert.ok(html.indexOf('id="asked"') < html.indexOf('class="flats"'), "above the ranking");
  assert.ok(html.indexOf('id="asked"') < html.indexOf('class="note"'));
  assert.ok(html.indexOf('data-action="all"') > html.indexOf('class="flats"'), "the box for a question stays where it was");
  assert.ok(allView(state).includes("Are pets allowed?") && askForm().includes('data-action="all"'));
  const page = await visit(t);
  await page.press("list");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  await page.submit("Can I bring my cat?");
  assert.equal(page.title(), null);
  assert.match(page.html(), /id="asked"/);
  await page.ask(SECOND);
  assert.equal(page.title(), SECOND);
  assert.doesNotMatch(page.html(), /id="asked"/);
  await page.kit.answer("I don't know.");
  await page.press("all", "pets");
  assert.equal(page.title(), null);
});

// BH-014
test("a consent card waits inside the panel with its buttons, and the visitor's press is its answer", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  const card = await page.kit.card();
  assert.equal(card.node.closest("#ai-answer")?.id, "ai-answer", "the kit's own card, moved");
  assert.equal(card.said, null, "it waits");
  await page.press("want", "quiet"); // a redraw
  assert.equal(card.said, null);
  card.node.children[0].click();
  await soon();
  assert.equal(card.said, "allow");
});

// BH-014
test("a waiting consent card counts as Do not send when the visitor leaves, closes the panel or starts over", LIMIT, async (t) => {
  for (const [action, id] of [["home"], ["list"], ["open", "kreuzberg"], ["answer-shut"], ["panel", "night"], ["restart"]]) {
    const page = await visit(t);
    await page.press("open", "marzahn");
    await page.ask(FIRST);
    const card = await page.kit.card();
    await page.press(action, id);
    assert.equal(card.said, "decline", action);
  }
});

// BH-014
test("a consent card that comes when the visitor has already left is never seen, so it counts as Do not send", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.press("home");
  assert.equal((await page.kit.card()).said, "decline");
});

// BH-026
test("cards of a question for all flats that wait are gone when the visitor comes back", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("list");
  const { page: running } = await import("../agents/page_link.js");
  const card = { domain: "lindenhof.example", name: "Lindenhof Homes", sentence: "Flat WS-101: Are pets allowed?", refs: ["WS-101"] };
  running.update({ ...running.get(), all: { id: 1, fact: "pets", fixed: true, cards: [card], notes: [], sending: null, declined: [] } });
  assert.match(page.html(), /data-action="all-send"/, "premise: the card waits");
  await page.press("open", "marzahn");
  await page.press("list");
  assert.doesNotMatch(page.html(), /data-action="all-send"/);
});

waiting("Start over, at the end of All flats, clears the conversation, in the page and in the kit (BH-276)", LIMIT, async (t) => {
  assert.doesNotMatch(startView(createState()), /data-action="restart"/);
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  await page.press("list");
  assert.match(page.html(), /data-action="restart"/);
  assert.doesNotMatch(page.land(), /data-action="restart"/);
  await page.press("restart");
  assert.equal(page.kit.forgotten, 1);
  await page.press("open", "marzahn");
  await page.ask(SECOND);
  await page.press("list");
  await page.press("restart"); // while the answer is on its way: the kit's button is locked until the turn ends
  assert.equal(page.kit.forgotten, 1);
  await page.kit.answer("I don't know.");
  assert.equal(page.kit.forgotten, 2);
  await page.press("open", "marzahn");
  await page.ask("Is there a lift?");
  assert.deepEqual(page.older(), []);
  assert.doesNotMatch(page.answer(), /know/);
});

test("Start over while the runtime still loads: the question is not sent", LIMIT, async (t) => {
  const page = await visit(t);
  let loaded;
  page.kit.wait = new Promise((done) => (loaded = done));
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.press("restart");
  loaded();
  await soon();
  assert.deepEqual(page.kit.asked, []);
  assert.equal(page.kit.forgotten, 1);
});

// BH-019
test("a refusal of the free relay stands at the box only: its question leaves no panel", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  const sentence = "The free assistant is used up for today.";
  // changed by the plan of 2026-12-25, free model budget: 429 (used up) stands in the answer panel now (flows/budget.test.mjs); any other refusal still stands at the box
  page.engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: 502, error: sentence } }));
  await page.kit.answer("⚠️ " + sentence);
  assert.equal(page.title(), null);
  assert.match(page.get("free-ask").innerHTML, /used up for today/);
  await page.ask(SECOND);
  await page.kit.answer("I don't know.");
  assert.equal(page.answer(), "I don't know.");
  assert.deepEqual(page.older(), []);
});

test("a second question waits in the box until the answer before it is there", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.ask(SECOND);
  assert.deepEqual(page.kit.asked, [FIRST]);
  assert.equal(page.get("q").value, SECOND);
  assert.match(page.get("isle").textContent, /still on its way/);
  await page.kit.answer("Karlshorst.");
  await page.submit(SECOND);
  assert.deepEqual(page.kit.asked, [FIRST, SECOND]);
});

test("a turn that ends with nothing or with an error says so, and is not called an answer of a model", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.end();
  // D-037, BH-080: the page's own answer stands above, under the page's name; the sentence still says the model gave none.
  assert.match(page.answer(), /^This page: The AI model gave no answer of its own[^]*The free AI model did not answer\./);
  assert.equal(page.get("ai-source").hidden, true);
  await page.ask(SECOND);
  await page.kit.answer("⚠️ The model could not be reached.");
  assert.equal(page.get("ai-source").hidden, true);
});

test("with the visitor's own key the line under the answer says so", LIMIT, async (t) => {
  const page = await visit(t, { keyed: true });
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  assert.equal(page.get("ai-source").textContent, "Your AI model: it wrote these words. It can be wrong.");
});

test("a button that the assistant wrote into its answer does nothing on the page", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  await page.press("home", undefined, page.get("ai-answer"));
  assert.equal(page.title(), FIRST, "still on the flat");
});

test("a form of the assistant that sends its own question opens a panel for it", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.ask(FIRST);
  await page.kit.answer("Karlshorst.");
  page.get("ns-input").value = "Show the yard side";
  page.get("ns-send").click();
  await page.kit.answer("Here it is.");
  assert.equal(page.title(), "Show the yard side");
  assert.equal(page.answer(), "Here it is.");
});

// Order of 27 December, part 1: the sheet has three stops, and the answer adds no fourth height of its own.
test("on a flat the answer takes the headline's place, and the sheet has no height of its own for it", () => {
  assert.match(CSS, /\.page:not\(:has\(\.flats\)\)>\.answers:has\(>#assistant:not\(\[hidden\]\)\)~\.lead\{display:none\}/);
  assert.doesNotMatch(CSS, /#sheet:has\(\.answers[^{}]*\{[^}]*height:\s*\d+[dsl]?vh/);
});
