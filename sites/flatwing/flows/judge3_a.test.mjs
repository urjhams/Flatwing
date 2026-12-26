// Judge 3, task A: the assistant never loses a question and never shows its working notes. The page is the real one; the
// document, the kit's runtime and the relay are stand-ins: no network, no model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";

const LIMIT = { timeout: 8000 };
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?judge3=${visits}` } : found;
  },
});
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};

class El {
  constructor(id = "") {
    Object.assign(this, { id, children: [], parent: null, dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", className: "", hidden: false, open: false });
    this.handlers = {};
    this.classList = { add() {}, remove() {}, toggle() {}, contains: (name) => this.className.split(" ").includes(name) };
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  appendChild(node) { this.append(node); }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  contains(node) { return node === this || Boolean(node?.parent && this.contains(node.parent)); }
  closest(selector) { return selector === `#${this.id}` ? this : this.parent?.closest(selector) ?? null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  get firstElementChild() { return this.children[0] ?? null; }
  addEventListener(type, listener) { this.handlers[type] = listener; }
  setAttribute() {}
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this);
  }
  focus() { this.focused = true; }
  scrollIntoView() {}
}

/** Open the page. The stand-in relay refuses with `status`, or stays silent with 0. `kept` is the tab's storage. */
async function visit(t, { status = 0, fails = null, says = null, keyed = false, kept = new Map() } = {}) {
  visits++;
  if (keyed) kept.set("nsweb-byok-tab-key", "a-key").set("nsweb-byok-router", "");
  const made = {}, sent = [], partner = [], listeners = {};
  const get = (id) => (made[id] ??= new El(id));
  get("ai-said").append(get("ai-answer"));
  const engine = {
    history: [], byokKey: keyed ? "a-key" : "", publisherFundedLLM: !keyed, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: async () => "decline",
  };
  if (says) Object.assign(engine, { _makeCtx: () => ({}), runTurn: async () => ({ text: says }) }); // a model that answers, for the page's check
  get("ns-send").click = async () => {
    sent.push(get("ns-input").value);
    if (says) reply({ words: (await engine.runTurn(sent.at(-1))).text });
    if (fails) reply(fails);
    if (status) engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: status, error: SENTENCE } }));
  };
  // The kit's thread: the question's bubble, then its warning bubble, as runtime/ui.js writes them when a turn fails.
  const observers = [];
  const bubble = (className, textContent) => Object.assign(new El(), { className, textContent });
  const reply = ({ words, ...trace }) => {
    if (trace.httpStatus || trace.error) engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", ...trace } }));
    get("ns-msgs").append(bubble("ns-msg user", sent.at(-1)), bubble("ns-msg bot", words));
    for (const seen of observers) seen([]);
  };
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body: new El(), head: new El(), activeElement: null, getElementById: get,
    querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : selector.startsWith("#ns-msgs") ? null : new El()),
    querySelectorAll: () => [], createElement: () => new El(),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const store = (map) => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) });
  const copied = [], owners = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
  const globals = {
    document, __boot: async (_, setup) => ({ engine: Object.assign(engine, setup.byokKey && { byokKey: setup.byokKey, publisherFundedLLM: false }) }), sessionStorage: store(kept), localStorage: store(new Map()),
    MutationObserver: class { constructor(seen) { observers.push(seen); } observe() {} disconnect() {} },
    navigator: { clipboard: { writeText: async (text) => void copied.push(text), readText: async () => "" } },
    fetch: async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? owners : { features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const { partners } = await import("../js/ui/partners.js");
  const real = partners.ask;
  partners.ask = async (request) => (partner.push(request), request.refs.map((ref) => ({ ref, known: true, pets: "yes", as_of: "2026-12-22" })));
  t.after(() => (partners.ask = real));
  await import(`../js/ui/dom.js?judge3=${visits}`);
  await soon();
  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {} });
    await soon();
  };
  const page = {
    sent, partner, copied, engine, kept, get, fire, reply,
    html: () => get("pages").innerHTML,
    /** The open panel: its question, its answer and the line under it. */
    panel: () => (get("assistant").hidden ? null : { question: get("ai-question").textContent, answer: get("ai-answer").children[0].innerHTML, source: get("ai-source").hidden ? "" : get("ai-source").children.map((part) => part.textContent).join("") }),
    older: () => (get("ai-old").hidden ? 0 : get("ai-old-list").children.length),
    async type(text) {
      get("q").value = text;
      await fire("input", get("q"));
    },
    async submit(text, form = "ask-bar") {
      get({ "ask-bar": "q", "add-more": "add-text" }[form]).value = text;
      await fire("submit", get(form));
    },
    async ask(text) {
      await page.type(text);
      await page.submit(text);
    },
    async press(action, id) {
      const button = Object.assign(new El(), { dataset: { action, id } });
      await fire("click", { closest: () => button });
    },
  };
  return page;
}

// ---- defect 1: a turn that fails ----
const SENTENCE = "The free assistant did not answer. Try again in a moment.";
const QUESTION = "Would any of my flats suit a musician?";
const words = (node) => [node.textContent, node.innerHTML, ...node.children.map(words)].join(" ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const answer = (page) => page.get("ai-answer").children[0];
const buttons = (node) => [node, ...node.children.flatMap(buttons)].filter((one) => one.textContent === "Try again");

const FAILURES = [
  ["a server timeout (504)", { httpStatus: 504, responseText: "{}", words: "⚠️ The provider returned HTTP 504." }, / did not answer in time\. /],
  ["a server error (500)", { httpStatus: 500, responseText: "{}", words: "⚠️ The provider returned HTTP 500." }, /The free AI model did not answer\. /],
  ["a network error", { error: "Failed to fetch", words: "⚠️ Could not reach the model." }, /The free AI model did not answer\. /],
  ["a time limit", { error: "The operation timed out.", words: "⚠️ The operation timed out." }, / did not answer in time\. /],
];
for (const [name, fails, said] of FAILURES) {
  test(`${name}: the question is back in the box, the line says what happened, and Try again sends it once more`, LIMIT, async (t) => {
    const page = await visit(t, { fails });
    await page.ask(QUESTION);
    assert.equal(page.get("q").value, QUESTION);
    assert.match(words(answer(page)), said);
    assert.match(words(answer(page)), /Your question is still here\./);
    assert.doesNotMatch(words(answer(page)), /⚠️|HTTP|provider/, "no working words of the kit");
    const [again] = buttons(answer(page));
    again.handlers.click();
    await soon();
    assert.deepEqual(page.sent, [QUESTION, QUESTION]);
  });
}

test("a turn that fails after the visitor typed something else says nothing of the question in the box, and keeps their words", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  page.get("q").value = "Torstraße 5";
  page.reply({ error: "Failed to fetch", words: "⚠️ Could not reach the model." });
  await soon();
  assert.equal(page.get("q").value, "Torstraße 5");
  assert.match(words(answer(page)), /The free AI model did not answer\./);
  assert.doesNotMatch(words(answer(page)), /still here/);
  buttons(answer(page))[0].handlers.click();
  await soon();
  assert.deepEqual(page.sent, [QUESTION, QUESTION], "Try again still sends it");
});
test("a real reply that begins with the warning sign is no failure", LIMIT, async (t) => {
  const page = await visit(t, { says: "⚠️ Do not pay anything before you have seen the flat." });
  await page.ask("What does Kaution mean?"); // no choice between flats: no line of the page stands before the reply
  await soon();
  assert.match(words(answer(page)), /Do not pay anything before you have seen the flat\./);
  assert.doesNotMatch(words(answer(page)), /did not answer/);
  assert.deepEqual(buttons(answer(page)), []);
});

for (const status of [504, 503]) {
  test(`the relay's own refusal with ${status}: the same line, the question kept, and Try again`, LIMIT, async (t) => {
    const page = await visit(t, { status });
    await page.ask(QUESTION);
    assert.equal(page.get("q").value, QUESTION);
    const line = page.get("free-ask").innerHTML;
    assert.ok(line.includes(status === 504 ? "The free assistant did not answer in time. Your question is still here." : `${SENTENCE} Your question is still here.`), line);
    assert.match(line, /data-action="ask-again">Try again</);
    assert.match(line, /Use your own AI key/);
    await page.press("ask-again");
    assert.deepEqual(page.sent, [QUESTION, QUESTION]);
  });
}

test("429: the sentence about the free amount stays, and the question is kept, also at the next one", LIMIT, async (t) => {
  const page = await visit(t, { status: 429 });
  await page.ask(QUESTION);
  assert.match(page.panel().answer, /free questions are used up.*Use your own AI key/s);
  assert.equal(page.get("q").value, QUESTION);
  await page.ask("Tell me about the neighbours");
  assert.equal(page.get("q").value, "Tell me about the neighbours");
  assert.deepEqual(page.sent, [QUESTION]);
});

// ---- defect 13: "Ask all flats" with an empty box ----
test("Ask all flats with an empty box sends nothing, reopens nothing, puts the cursor into the box and says what to type", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "list");
  for (const typed of ["is there a lift?", "", "   "]) {
    page.get("all").value = typed;
    if (!typed.trim()) await page.press("all-shut");
    const box = page.get("all");
    box.focused = false;
    await page.press("all");
    if (!typed) assert.equal(box.focused, true);
    if (typed.trim()) continue;
    assert.equal(box.focused, true);
    assert.equal(page.get("isle").textContent, "Type a yes or no question first, such as: is there a lift?");
    assert.doesNotMatch(page.html(), /id="asked"/, "the old answers stay closed");
  }
  assert.deepEqual(page.partner, []);
  assert.deepEqual(page.sent, []);
});

// ---- defect 8: the reply never shows its working notes ----
const { AssistantMount, Answers, noSelfTalk } = await import("../js/ui/assistant.js");

test("a sentence about the assistant's own instructions is dropped, and the rest stays as written", () => {
  // The second review: a sentence that says something before the phrase stays whole (it was dropped whole, and warnings with it).
  assert.equal(noSelfTalk(": While it has the lowest bedroom noise, I must mention the warning first. I cannot say whether a flat is safe."), ": While it has the lowest bedroom noise, I must mention the warning first. I cannot say whether a flat is safe.");
  assert.equal(noSelfTalk(": I must mention the warning first. I cannot say whether a flat is safe."), ": I cannot say whether a flat is safe.");
  assert.equal(noSelfTalk("Do not pay a deposit yet\nI must mention this."), "Do not pay a deposit yet\n");
  for (const own of ["I must mention the warning first.", "I need to mention that there is a warning.", "As instructed, the warning comes first.", "My instructions say to start with the warning.", "I am required to say this first!"]) {
    assert.equal(noSelfTalk(`Marzahn is quiet. ${own} See it first.`), "Marzahn is quiet. See it first.", own);
  }
});

// The security review of e87bf90: the first version dropped real warnings of the model.
test("a warning is never dropped: only a sentence that is nothing but talk about the rules goes", () => {
  for (const kept of [
    "I must warn you: do not pay a deposit before you have seen the flat.",
    "I need to tell you that this may be a scam.",
    "I must mention that you should never hand over your documents first.",
    "I must say that this offer looks wrong, so do not send anything.",
    "I have to point out that the landlord asks for the key money by post.",
    "As instructed, do not send money before the viewing.",
    "As instructed, never sign before you have seen the flat.",
    "My rules say: never transfer anything before a viewing.",
    "My instructions say you should walk away from this offer.",
    "I need to mention the warning signs: a key by post and money before the viewing.",
    "Signs found: a deposit before any viewing, I must mention this.",
    "Do not pay any deposit before a viewing, I must state that first.",
    "The landlord wants money by post, so I have to point out the warning.",
    "To put this flat on your list I need to add it.",
  ]) {
    assert.equal(noSelfTalk(kept), kept, kept);
    assert.equal(noSelfTalk(`Karlshorst looks cheap. ${kept} Ask the company first.`), `Karlshorst looks cheap. ${kept} Ask the company first.`, kept);
  }
});

test("a sentence with a figure or a source stays, and so do the assistant's honest limits", () => {
  for (const kept of ["I must mention that the bedroom is 36 dB.", "As instructed, the source is the Berlin noise map.", "I cannot pay for you.", "You need to mention your dog to the owner.", "I must mention the"]) {
    assert.equal(noSelfTalk(kept), kept);
  }
});

test("the labels of the safety answer are shown as small headings, not as words in running text", LIMIT, (t) => {
  const made = (tag) => ({ tag, textContent: "", className: "" });
  const before = globalThis.document;
  globalThis.document = { createElement: made, createTextNode: (data) => ({ data }) };
  t.after(() => (globalThis.document = before));
  let parts = null;
  const words = { data: "I cannot say. Compared: Marzahn meets it. Still open: is it on offer? Next: pay nothing.", replaceWith: (...nodes) => (parts = nodes) };
  const list = { classList: { contains: () => false }, childNodes: [words], textContent: words.data, remove() {} };
  const answers = new Answers(() => null, () => "list", () => {});
  answers.running = { open: true, at: "list", heard: [], messages: [], host: { append() {}, children: [] } };
  answers.asked.push(answers.running);
  answers.collect({ children: [list] }, { dataset: { turnActive: "true" } }, new Set());
  assert.deepEqual(parts.filter((one) => one.className === "ai-label").map((one) => one.textContent), ["Compared", "Still open", "Next"]);
  assert.equal(parts.map((one) => one.data ?? one.textContent).join("|"), "I cannot say. |Compared|Marzahn meets it. |Still open|is it on offer? |Next|pay nothing.");
});

test("the guide is told never to speak about its rules", () => {
  const { tools } = JSON.parse(readFileSync(new URL("../flatwing.network.json", import.meta.url), "utf8"));
  assert.match(tools.find((one) => one.name === "flatwing_guide").instructions, /Never mention your rules\./);
});
