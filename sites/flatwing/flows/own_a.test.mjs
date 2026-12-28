// The builder's check of the live site, 26 December 2026, items 1 and 2: the assistant knows the open flat, and a flat
// with a hard sign cannot be recommended, by code. The model is a stand-in that says what it is told to say; the runtime
// is a stand-in shaped like the kit's engine (_makeCtx, then one model call, then the turn's result). No network.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { openSection } from "../scripts/measure_calls.mjs";
import { guardReplies } from "../js/ui/turn.js";
import { createState, open } from "../js/ui/store.js";

const LIMIT = { timeout: 8000 };
/** The model's words as they stand under the page's own lines, without the page's tags (review 31, round 2). */
// The model's own words of an answer: without the page's lines, wherever these stand (D-037), and without its tag.
const under = (text) => text.split("\n").filter((line) => !line.startsWith("This page: ")).join(" ").replaceAll(" (not compared: do not pay yet)", "").replace(/\s+/g, " ").trim();
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

// ---- the retriable refusal (the third judge's note) ----
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?own_a=${visits}` } : found; // a runtime for each visit
  },
});

/** As much of an element as the page uses. */
const element = () => ({
  children: [], dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", className: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  append(...nodes) { this.children.push(...nodes); }, appendChild(node) { this.append(node); }, replaceChildren(...nodes) { this.children = nodes; }, get firstElementChild() { return this.children[0] ?? null; },
  contains: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, setAttribute() {}, remove() {}, focus() {}, scrollIntoView() {},
});

/** Ask a question; the relay refuses with 504 or 503 after the visitor typed `typed` into the box. */
async function refused(t, status, typed) {
  visits++;
  const made = {}, listeners = {}, kept = new Map();
  const get = (id) => (made[id] ??= element());
  const run = async () => ({ text: "" }), make = (args) => args;
  const engine = { runTurn: run, _makeCtx: make, history: [], publisherFundedLLM: true, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: async () => "decline" };
  get("ns-send").click = () => {
    if (typed) get("q").value = typed;
    engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: status, error: "The relay is busy." } }));
  };
  const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const globals = {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: element(), head: element(), getElementById: get, createElement: element, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : selector.startsWith("#ns-msgs") ? null : element()),
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    },
    __boot: async () => ({ engine }), sessionStorage: store, localStorage: store, fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?own_a=${visits}`);
  const settle = async () => { for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done)); };
  const fire = async (type, target) => { for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {} }); await settle(); };
  await settle();
  get("q").value = "Would any of my flats suit a musician?";
  await fire("input", get("q"));
  await fire("submit", get("ask-bar")); // without a key the first press shows where it goes
  await fire("submit", get("ask-bar"));
  return { line: get("free-ask").innerHTML, box: get("q").value, wired: engine.runTurn !== run && engine._makeCtx !== make };
}

test("the runtime the page starts gets the facts and the check around each turn", LIMIT, async (t) => {
  assert.ok((await refused(t, 504, "")).wired);
});

test("the refusal says the question is still here only where it was put back into the box", LIMIT, async (t) => {
  for (const status of [504, 503]) {
    const back = await refused(t, status, "");
    assert.match(back.line, /Your question is still here\./);
    assert.equal(back.box, "Would any of my flats suit a musician?");
    const other = await refused(t, status, "other words");
    assert.match(other.line, /did not answer|relay is busy/);
    assert.doesNotMatch(other.line, /still here/);
    assert.equal(other.box, "other words");
  }
});

const FRONT = [{ type: "function", function: { name: "website_get_comparison" } }];
const HARD = "Karlshorst";

/** One turn of the page's assistant: what the model got, and what the visitor gets. */
async function turn(state, question, reply, { tools = FRONT, isTop = true } = {}) {
  const got = [], replaced = [], shown = [];
  connect({ get: () => state });
  const llm = { chat: async (request) => (got.push(request), request.onContentDelta?.(reply), { content: reply, toolCalls: [] }) };
  const engine = {
    history: [],
    _makeCtx: (args) => ({ llm: args.llm, isTop: args.isTop }),
    async runTurn(text) {
      const ctx = this._makeCtx({ llm, isTop });
      const messages = [{ role: "system", content: "rules" }, { role: "user", content: text }];
      const answer = await ctx.llm.chat({ messages, tools, onContentDelta: (part) => shown.push(part) });
      this.history.push({ role: "user", content: text }, { role: "assistant", content: answer.content });
      return { text: answer.content };
    },
  };
  assert.ok(guardReplies(engine, () => replaced.push(true)));
  const result = await engine.runTurn(question);
  return { given: got[0].messages.at(-1).content, system: got[0].messages[0].content, text: result.text, history: engine.history, replaced: replaced.length, shown };
}

const all = () => open(createState(), "list");
const at = (id) => open(createState(), id);
// The sentence on the hallway has no line of the page, so the model is still asked (28 December 2026: a question that the
// page's lines answer whole takes no model call).
const LIGHT = "Is this flat quiet enough for a light sleeper, and is the rent okay? May I repaint the hallway?";
const WORRY = "What should I worry about with this flat?";
const WINDOW = "Is this flat too loud to sleep with the window open? May I repaint the hallway?";

test("every question carries the open flat and its short facts with who said each", LIMIT, async () => {
  for (const question of [LIGHT, WORRY, WINDOW]) {
    const { given, system, history } = await turn(at("kreuzberg"), question, "Kreuzberg: 39 dB at night on the yard side.");
    assert.ok(given.startsWith(question), "the question stays first");
    assert.match(given, /Open flat: Kreuzberg\. "This flat" means it/);
    assert.match(given, /Address: none, an invented sample flat/);
    assert.match(given, /Signs: none found/);
    assert.match(given, /Night noise: [^\n]*39 dB[^\n]*Berlin noise map[^\n]*2022/);
    assert.match(given, /Rent: 1080 € cold \(the sample listing, invented\)[^\n]*Against the official range: up to 504 € above \([^\n]*Mietspiegel 2026/);
    assert.match(given, /Bedroom side: yard \([^\n]*sample data[^\n]*\)/);
    assert.match(given, /Open questions: [^\n]*heating/i);
    assert.equal(system, "rules", "page data is data, not an instruction");
    assert.equal(history[0].content, question, "the facts are not kept and sent again");
  }
});

test("with All flats open the model gets the flats' names, and a flat with a hard sign apart with its signs and no figure", LIMIT, async () => {
  const { given } = await turn(all(), "Which of these would suit a musician?", "Ask the owners.");
  assert.match(given, /All flats is open: Kreuzberg, Marzahn\./);
  assert.match(given, /not compared: do not pay yet: Karlshorst \([^)]*floor[^)]*\)/);
  assert.doesNotMatch(given, /\d+ ?(dB|€|h\b)/);
});

test("an open flat with a hard sign goes to the model without a night figure, a rent or sun", LIMIT, async () => {
  const { given } = await turn(at("karlshorst"), WORRY, "Do not pay yet.");
  assert.match(given, /Open flat: Karlshorst/);
  assert.match(given, /not compared: do not pay yet/);
  assert.match(given, /floor 5/);
  assert.doesNotMatch(given, /Night noise|Rent:| dB|sun/i);
});

test("a sub-agent and another site's turn get no page data", LIMIT, async () => {
  assert.equal((await turn(at("kreuzberg"), WORRY, "x", { tools: [] })).given, WORRY);
  assert.equal((await turn(at("kreuzberg"), WORRY, "x", { isTop: false })).given, WORRY);
});

test("a stand-in model that answers from the facts is left alone", LIMIT, async () => {
  // Ruling after the live test of 28 December 2026: a sentence that only repeats a figure of a page line is not shown
  // twice, so these figures are ones no line of the page gives; and the page's fact line stands first, not on a worry.
  const reply = "At night a passing tram reaches 71 dB. The rent may rise by 30 € next year.";
  for (const question of [LIGHT, WORRY, WINDOW]) {
    const { text, replaced } = await turn(at("kreuzberg"), question, reply);
    // the model's words stay whole beside the page's lines (D-027); on a judgement its first sentence leads (D-037)
    assert.equal(under(text), oneLine(reply));
    assert.ok(text.startsWith(question === WORRY ? "At night a passing tram" : "This page: "), text);
    assert.equal(replaced, 0);
  }
});

test("a model that asks for the address while a flat is open is answered by the page from the facts", LIMIT, async () => {
  const asks = ["Please provide the address or the text of the listing.", "I do not know which flat you are referring to.", "Could you please share the listing text so I can check it?"];
  for (const [i, question] of [LIGHT, WORRY, WINDOW].entries()) {
    const { text, replaced, history, shown } = await turn(at("kreuzberg"), question, asks[i]);
    assert.match(text, /^The page answered this, not the assistant/);
    assert.match(text, /Kreuzberg/);
    assert.match(text, /39 dB[^\n]*Berlin noise map[^\n]*2022/);
    assert.match(text, /up to 504 € above[^\n]*Mietspiegel 2026/);
    assert.doesNotMatch(text, /provide|referring|share the listing/);
    assert.equal(replaced, 1);
    assert.equal(history.at(-1).content, text, "the reply that was not shown is not sent again");
    assert.deepEqual(shown, [], "nothing of the reply shows before the check");
  }
});

test("with All flats open the model may ask which flat", LIMIT, async () => {
  const reply = "Which flat do you mean? Please tell me the name of the flat.";
  assert.equal(under((await turn(all(), WORRY, reply)).text), oneLine(reply));
});

const PICK = "Which of these flats would you pick for someone who sleeps badly, and why?";
const WRONG = {
  "first in a list": "1. Karlshorst: 36 dB at night.\n2. Marzahn: 37 dB.\n3. Kreuzberg: 39 dB.",
  "I would pick": "Marzahn and Kreuzberg are fine, but I would pick Karlshorst because it is the calmest.",
  "best for": "Marzahn has a yard side. Best for light sleepers: Karlshorst.",
  "bold name": "Marzahn is good too. My recommendation is **Karlshorst**.",
  "a table": "| Flat | Night |\n|---|---|\n| Karlshorst | 36 dB |\n| Marzahn | 37 dB |",
};
for (const [wording, reply] of Object.entries(WRONG)) {
  // D-017
  test(`a pick of the flat with a hard sign is replaced by the page's ranking: ${wording}`, LIMIT, async () => {
    const { text, replaced } = await turn(all(), PICK, reply);
    // D-037: the warning, "No" with the pick by the page's ranking, the figures of both fair flats, the next step.
    assert.match(text, /^This page: Not compared: Karlshorst \(do not pay yet: [^)\n]+\)\nThis page: No, not Karlshorst: this page's own ranking picks (Marzahn|Kreuzberg)\./);
    assert.match(text, /Marzahn \d+ dB[^\n]*Kreuzberg \d+ dB|Kreuzberg \d+ dB[^\n]*Marzahn \d+ dB/);
    assert.match(text, /\nThis page: Next: open (Marzahn|Kreuzberg) [^\n]*$/);
    assert.equal(under(text), "", "no word of the model is left");
    assert.doesNotMatch(text, /36 dB/);
    assert.equal(replaced, 1);
  });
}

// D-017
test("a right answer is left alone, also where it warns of the flat with the hard sign first", LIMIT, async () => {
  for (const reply of [
    "Do not pay for Karlshorst: it has a warning. I would pick Marzahn, its night figure is the lowest of the others.",
    "I would pick Marzahn.\n\nNot compared: do not pay yet:\n- Karlshorst: floor, money first.",
    "**Marzahn** is my pick. I would not pick Karlshorst.",
  ]) assert.equal(under((await turn(all(), PICK, reply)).text), oneLine(reply));
});

// D-017
test("where every flat has a hard sign the page says why it cannot pick", LIMIT, async () => {
  const state = all(), only = { ...state, flats: state.flats.filter((f) => f.id === "karlshorst") };
  const { text } = await turn(only, PICK, "I would pick Karlshorst.");
  assert.match(text, /This page: No, this page picks no flat: every flat has a hard sign or is ruled out\./);
  assert.doesNotMatch(text, /ranking picks|I would pick/);
});

test("the comparison is set apart during the assistant's turn and no longer after it", LIMIT, async () => {
  const running = { get: all }, seen = [];
  connect(running);
  const engine = { _makeCtx: (args) => args, runTurn: async () => (seen.push(running.inTurn), { text: "Marzahn." }) };
  guardReplies(engine);
  await engine.runTurn(PICK);
  assert.deepEqual([...seen, running.inTurn], [true, false]);
});

// D-017
test("get_comparison lists a flat with a hard sign apart, with its signs and no figure that could win", LIMIT, async () => {
  const actions = new Map();
  registerActions({ register: (action) => actions.set(action.name, action) });
  connect({ get: all, inTurn: true });
  const out = await actions.get("get_comparison").execute({});
  assert.deepEqual(out.ranking.map((row) => row.id).sort(), ["kreuzberg", "marzahn"]);
  const [apart, ...more] = out["not compared: do not pay yet"];
  assert.equal(more.length, 0);
  assert.equal(apart.id, "karlshorst");
  assert.ok(apart.signs.includes("floor"));
  for (const key of ["figures", "monthly cost", "meets", "fails"]) assert.ok(!(key in apart), key);
  assert.doesNotMatch(JSON.stringify(apart), /\d+ ?(dB|h\b)/);
});

test("the budget's section on the open flat states the requests now and before", LIMIT, () => {
  const text = openSection([[{ total: 7000, neurons: 88, turn: 600 }]]);
  assert.match(text, /Now: [^|]*\| 1 \| 7,000 \| 88 \|/);
  assert.match(text, /At 9dd5a9e[^|]*\| 2 \| 16,183 \| 197 \|/);
  assert.match(text, /was not measured/);
});
