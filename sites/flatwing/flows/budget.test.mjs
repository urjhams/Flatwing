// The builder's plan of 2026-12-25, "Free model budget": what a question costs, what the page answers without a model,
// and what stands when the free amount is used up.
//   js/ui/views/answers.js       the questions the page's own code answers
//   js/ui/assistant.js           recent(): what the kit sends again; Answers.tell(): an answer of the page itself
//   js/ui/dom.js                 the refusal is remembered until the relay's day ends (00:00 UTC)
//   scripts/measure_calls.mjs    the requests of each flow, their size and the neurons the relay reserves
// The page is the real one. The document, the kit's runtime and the relay (it answers 429) are stand-ins: no network, no model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { DEMANDS } from "../js/decide.js";
import { recent } from "../js/ui/assistant.js";
import { createState, open, ranking, routeOf, setWeight } from "../js/ui/store.js";
import { answerTo, askedOf, USED_UP, usedUpView } from "../js/ui/views/answers.js";
import { FREE_OFFER } from "../js/ui/views/start.js";
import { worstNeurons } from "../../relay/src/limits.js";
import { BY_CODE, FLOWS, LIMITS, measure, needs, play, questionsIn, report, reserved } from "../scripts/measure_calls.mjs";
import { unfitKit } from "../tests/conversations/harness.mjs";
import { addText, seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 8000 };
const needsKit = { skip: unfitKit() ?? false, timeout: 25_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").replace(/ ([.:])/g, "$1").trim();
const ask = (state, line) => {
  const asked = askedOf(state, line);
  assert.ok(asked, `the page knows: ${line}`);
  return answerTo(state, asked);
};
const said = (state, line) => words(ask(state, line).html);
const change = (state, id, more) => ({ ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, ...more(f) } : f)) });

// ---- what the page answers itself ----
const KNOWN = [
  "Which flat is first?", "which flat is the best", "What is the cheapest flat?", "Which of my flats is quietest", "Which one is the sunniest?",
  "Which flat is best for sleep, and why?", "Which of my flats comes first, and why?", "show the ranking", "Can you show me the ranking again?",
  "Why is Kreuzberg first?", "why does the Marzahn flat come first", "Noise matters to me", "A short commute does not matter to me",
  "Short commute does not matter to me. Show me the ranking again.", "Groceries don't matter to me", "Low monthly cost is not important to me",
  "Does the Karlshorst listing fit its house?", "does the listing fit its house",
];
const UNKNOWN = [
  "Which flat is first for a family with a dog that barks?", "Which bedroom is the quietest?", "Why is Spandau first?", "Why is it so loud?", "My sister matters to me",
  "Does the sofa fit its house?", "Which flat is best for a musician?", "Show the ranking of Berlin's football clubs", "Hello. Please reply in one short sentence.",
];
test("the page knows these questions and leaves every other one to the assistant", LIMIT, () => {
  const state = createState();
  for (const line of KNOWN) assert.equal(routeOf(state, line), "page", line);
  for (const line of UNKNOWN) assert.equal(routeOf(state, line), "assistant", line);
  assert.equal(askedOf({ ...state, flats: [] }, "Which flat is first?"), undefined, "without a flat there is nothing to answer");
  assert.equal(askedOf(state, "Which flat is first?\nAnd which is last?"), undefined);
});

test("the first flat is named with its figure for each wish that is on, each with its source and date", LIMIT, () => {
  const state = createState();
  const top = state.flats.find((f) => f.id === ranking(state)[0].id);
  const { html } = ask(state, "Which flat is first?"), answer = words(html);
  assert.match(answer, new RegExp(`^${top.name} is first\\.`));
  for (const key of ["quiet", "sun", "commute", "cost"]) assert.ok(answer.includes(`${DEMANDS[key].label}:`), key);
  assert.ok(!answer.includes(DEMANDS.bike.label), "a wish that is off is not spoken of");
  assert.ok(answer.includes(`${top.facts.night_db.value} dB at night, outside the bedroom's wall. The city of Berlin: Berlin noise map 2022, calculated for each wall, night, 2022`), answer);
  assert.match(answer, /VBB timetable.*, 22 Dec 2026/);
  assert.equal(html.match(/<small class="src">/g).length, 4, "one source for each figure");
  assert.equal(said(state, "Why is " + top.name + " first?"), answer);
});

// D-017
test("a flat with a red warning is never the answer, for any wish and any question, and its warning is said", LIMIT, () => {
  const wishes = Object.keys(DEMANDS).map((key) => ({ ...createState(), wants: { [key]: 1 } }));
  for (const state of [createState(), ...wishes]) {
    for (const line of ["Which flat is first?", "Which flat is quietest?", "Which flat is cheapest?", "Which flat is sunniest?", "Show the ranking", "Why is Karlshorst first?"]) {
      const answer = said(state, line);
      assert.doesNotMatch(answer, /Karlshorst (?:is|and \w+ are) (?:first|the)|\d\. Karlshorst|Karlshorst:/, line);
      assert.match(answer, /Karlshorst has no place: it has a red warning\. Don't pay/, line);
      assert.equal(answer.split("Karlshorst has no place").length, 2, `once: ${line}`);
    }
  }
  const only = { ...createState(), flats: createState().flats.filter((f) => f.id === "karlshorst") };
  assert.match(said(only, "Which flat is best?"), /^No flat is first\./);
  assert.match(said(only, "Which flat is cheapest?"), /^I can't say\./);
});

test("the quietest, the cheapest and the sunniest are read from the figures, and two that are level are both named", LIMIT, () => {
  const state = createState();
  assert.match(said(state, "Which flat is quietest?"), /^Marzahn is the quietest of the flats that can be compared\. Marzahn: 37 dB .*Kreuzberg: 39 dB/);
  assert.match(said(state, "Which flat is cheapest?"), /^Marzahn is the cheapest /);
  assert.match(said(state, "Which flat is sunniest?"), /^Marzahn is the sunniest .*Marzahn: 1\.3 h .*Kreuzberg: 0\.4 h/);
  const level = change(state, "kreuzberg", (f) => ({ facts: { ...f.facts, night_db: { ...f.facts.night_db, value: 37 } } }));
  assert.match(said(level, "Which flat is quietest?"), /^(?:Marzahn and Kreuzberg|Kreuzberg and Marzahn) are the quietest/);
});

test("a flat whose bedroom side is open is not compared: both figures are said", LIMIT, () => {
  const side = { id: "side", owner: "owner", options: [{ id: "yard", says: "", sets: { night_db: 37 } }, { id: "street", says: "", sets: { night_db: 58 } }] };
  const state = change(createState(), "marzahn", (f) => { const { night_db, ...facts } = f.facts; return { facts, open: [...f.open, side] }; });
  const answer = said(state, "Which flat is quietest?");
  assert.match(answer, /^Nothing to compare yet\. Only one flat/);
  assert.match(answer, /Marzahn is not compared: 37 or 58 dB at night, outside the bedroom's wall, the bedroom side is open\./);
});

// D-018
test("a flat on a street the city did not calculate is never called quiet", LIMIT, () => {
  const noise = { value: { quiet: 30, loud: 33, street: { db: 33, calculated: false, faces: "N" }, yard: { db: 30, calculated: false, faces: "S" } }, source: "City of Berlin, noise layer", date: "2022" };
  const state = change(createState(), "kreuzberg", (f) => ({ sample: false, info: {}, city: { noise }, facts: { ...f.facts, night_db: { value: 30 } } }));
  const answer = said(state, "Which flat is quietest?");
  assert.doesNotMatch(answer, /Kreuzberg is the quietest|Kreuzberg:/);
  assert.match(answer, /Kreuzberg is not compared: the city did not calculate the noise of its street\./);
  assert.doesNotMatch(said(state, "Which flat is first?"), /30 dB/);
  const second = change(state, "marzahn", (f) => ({ facts: { ...f.facts, monthly_eur: { ...f.facts.monthly_eur, value: 100 } } }));
  assert.match(said(second, "Which flat is first?"), /^Marzahn is first.*Kreuzberg stands behind the flats with a night figure/);
});

test("a flat of the visitor's own keeps its name as text and its figures keep their source", LIMIT, () => {
  const state = { ...addText(createState(), "2 Zimmer\nOranienstraße 25, 10999 Berlin\nWarmmiete 900 €\nWohnfläche 60 m²"), wants: { cost: 1 } };
  const id = state.flats.at(-1).id;
  const named = change(state, id, () => ({ name: "<img src=x>" }));
  const { html } = ask(named, "Which flat is first?");
  assert.doesNotMatch(html, /<img/);
  assert.match(words(html), /<img src=x> is the only flat to rank\. Low monthly cost: 900 € a month, all in\. An owner: The listing you pasted, not checked/);
});

test("why a flat is first that is not first says which one is", LIMIT, () => {
  const state = createState(), [top, second] = ranking(state).map((r) => state.flats.find((f) => f.id === r.id).name);
  assert.ok(said(state, `Why is ${second} first?`).startsWith(`${second} is not first. ${top} is first.`));
  assert.ok(said(open(state, top.toLowerCase()), "Why is it first?").startsWith(`${top} is first`));
});

test("a wish said in words is set as its button sets it, with Undo, and the answer says so", LIMIT, () => {
  const state = createState();
  const off = ask(state, "A short commute does not matter to me. Show me the ranking again.");
  assert.deepEqual(off.state, setWeight(state, "commute", 0));
  assert.match(words(off.html), /^Short commute does not count any more\. \w+ is first/);
  const same = ask(state, "Noise matters to me");
  assert.equal(same.state, state, "nothing changed, so there is nothing to undo");
  assert.match(words(same.html), /^Quiet nights already counts\./);
  assert.match(said(state, "Bike theft is not important"), /^Bike stays mine is already off\./);
  assert.equal(ask(state, "groceries matter to me").state.wants.groceries, 1);
});

test("the listing question opens the check of the flat that is named or open, and asks which where neither is", LIMIT, () => {
  const state = createState();
  assert.equal(ask(state, "Does the Karlshorst listing fit its house?").open, "karlshorst");
  assert.equal(ask(open(state, "marzahn"), "does the listing fit its house").open, "marzahn");
  assert.match(said(state, "does the listing fit its house"), /^Which flat\?/);
});

// ---- what is sent again ----
test("only the last six messages go again, from a question of the visitor on", () => {
  const talk = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }));
  assert.deepEqual(recent(talk(24)).map((m) => m.content), ["18", "19", "20", "21", "22", "23"]);
  assert.deepEqual(recent(talk(4)), talk(4));
  assert.deepEqual(recent(talk(23)).map((m) => m.content), ["18", "19", "20", "21", "22"], "an answer without its question goes too");
  assert.deepEqual(recent([]), []);
});

// ---- the page ----
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    if (specifier.endsWith("runtime/ui.js")) return { url: 'data:text/javascript,export const providerForApiKey = () => ({ router: "https://api.otari.ai/api/v1", model: "a-model" });', shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?budget=${visits}` } : found;
  },
});
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};

/** As much of an element as the page uses: a tree, so that what stands in an answer can be told from what is around it. */
class El {
  constructor(id = "") {
    Object.assign(this, { id, children: [], parent: null, dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", className: "", hidden: false, open: false });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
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
  addEventListener() {}
  setAttribute() {}
  remove() {}
  focus() {}
  scrollIntoView() {}
}

const SENTENCE = "You have used today's free questions from this connection.";
const QUESTION = "Would any of my flats suit a musician?", LATER = "Tell me about the neighbours";
const LISTING = "2 Zimmer\nOranienstraße 25, 10999 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²";

/** Open the page. The stand-in relay refuses with `status`, or stays silent with 0. `kept` is the tab's storage. */
async function visit(t, { status = 429, keyed = false, kept = new Map() } = {}) {
  visits++;
  if (keyed) kept.set("nsweb-byok-tab-key", "a-key").set("nsweb-byok-router", "");
  const made = {}, sent = [], partner = [], listeners = {};
  const get = (id) => (made[id] ??= new El(id));
  get("ai-said").append(get("ai-answer"));
  const engine = {
    history: [], byokKey: keyed ? "a-key" : "", publisherFundedLLM: !keyed, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: async () => "decline",
  };
  get("ns-send").click = () => {
    sent.push(get("ns-input").value);
    if (status) engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: status, error: SENTENCE } }));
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
  await import(`../js/ui/dom.js?budget=${visits}`);
  await soon();
  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {} });
    await soon();
  };
  const page = {
    sent, partner, copied, engine, kept, get, fire,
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
      await seeing(() => fire("submit", get(form)));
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

for (const keyed of [false, true]) {
  test(`the page's own answers stand in the answer panel and send nothing, ${keyed ? "with a key" : "without a key"}`, LIMIT, async (t) => {
    const page = await visit(t, { keyed });
    for (const line of ["Which flat is first?", "Which flat is cheapest?", "show the ranking", "Why is Marzahn first?", "A short commute does not matter to me"]) {
      await page.type(line);
      assert.equal(page.get("free-ask").innerHTML, "", "no line about the free model");
      await page.submit(line);
      assert.equal(page.panel().question, line);
      assert.match(words(page.panel().answer), /Marzahn/);
      assert.equal(page.panel().source, "This page: answered by its own code, without AI.");
      assert.equal(page.get("q").value, "");
    }
    assert.match(page.html(), /data-id="commute" aria-pressed="false"/, "the wish's button shows it");
    assert.equal(page.older(), 4, "the answers before it fold");
    await page.press("undo");
    assert.match(page.html(), /data-id="commute" aria-pressed="true"/);
    await page.submit("Does the Karlshorst listing fit its house?");
    assert.match(page.html(), /<b>Really on offer\?<\/b>/);
    assert.equal(page.panel(), null, "one panel at a time");
    assert.deepEqual(page.sent, []);
  });
}

test("before each question the page cuts what the kit sends again to six messages", LIMIT, async (t) => {
  const page = await visit(t, { status: 0, keyed: true });
  page.engine.history = Array.from({ length: 24 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }));
  await page.ask(QUESTION);
  assert.deepEqual(page.sent, [QUESTION]);
  assert.equal(page.engine.history.length, 6);
  assert.equal(page.engine.history.at(-1).content, "23");
});

// ---- the free amount is used up ----
/** D-037, BH-080: the page's own answer stands above the sentence, every line of it under the page's name. */
function underOwnAnswer(answer) {
  assert.ok(answer.endsWith(usedUpView), answer);
  const above = answer.slice(0, -usedUpView.length);
  assert.match(above, /^(?:<p><b>This page:<\/b> [^<]*<\/p>)+$/);
  assert.match(above, /The AI model gave no answer of its own/);
  assert.equal(answer.split("Today's free questions are used up").length, 2, "the sentence stands once");
}
// BH-019
test("used up: one sentence and the key field, where the answer would stand and not at the box", LIMIT, async (t) => {
  assert.equal(USED_UP, "Today's free questions are used up. Everything with a button still works, and you can use your own AI key.");
  assert.match(usedUpView, /<summary>Use your own AI key<\/summary>/);
  assert.match(usedUpView, /data-agent-check="key"/);
  const page = await visit(t);
  await page.ask(QUESTION);
  assert.deepEqual(page.sent, [QUESTION]);
  const { answer, ...panel } = page.panel();
  assert.deepEqual(panel, { question: QUESTION, source: "" });
  underOwnAnswer(answer);
  assert.equal(page.get("free-ask").innerHTML, "");
  await page.press("answer-shut");
  assert.equal(page.panel(), null, "X closes it");
});

// BH-019
test("used up: later questions show the sentence at once, once, and send nothing, also after a reload of the tab", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  await page.type(LATER);
  assert.equal(page.get("free-ask").innerHTML, "", "nothing goes to a model, so the page does not say so");
  await page.submit(LATER);
  assert.equal(page.panel().question, LATER);
  underOwnAnswer(page.panel().answer);
  assert.equal(page.older(), 0, "the sentence does not pile up under Earlier questions");
  assert.deepEqual(page.sent, [QUESTION]);
  assert.deepEqual([...page.kept.keys()], ["flatwing-free-used-up"], "one date is kept, and nothing that was typed");
  const again = await visit(t, { kept: page.kept });
  await again.ask(LATER);
  underOwnAnswer(again.panel().answer);
  assert.deepEqual(again.sent, []);
});

// BH-019
test("used up: with 00:00 UTC a new day begins, and questions go out again", LIMIT, async (t) => {
  const page = await visit(t, { status: 0, kept: new Map([["flatwing-free-used-up", "2026-12-24"]]) });
  await page.type(QUESTION);
  assert.equal(page.get("free-ask").innerHTML, FREE_OFFER);
  await page.submit(QUESTION);
  assert.deepEqual(page.sent, [QUESTION]);
});

// BH-019
test("another refusal than 429 is not remembered", LIMIT, async (t) => {
  const page = await visit(t, { status: 502 });
  await page.ask(QUESTION);
  await page.ask(LATER);
  assert.deepEqual(page.sent, [QUESTION, LATER]);
  assert.deepEqual([...page.kept.keys()], []);
});

// BH-019
test("used up: with the visitor's own key nothing of it applies, and a key given there brings the question back", LIMIT, async (t) => {
  const day = new Date().toISOString().slice(0, 10);
  const own = await visit(t, { status: 0, keyed: true, kept: new Map([["flatwing-free-used-up", day]]) });
  await own.ask(QUESTION);
  assert.deepEqual(own.sent, [QUESTION]);
  const page = await visit(t, { status: 0, kept: new Map([["flatwing-free-used-up", day]]) });
  await page.ask(QUESTION);
  underOwnAnswer(page.panel().answer);
  const form = new El("free-key-form");
  page.get("ai-answer").children[0].append(form); // the form stands in the page's own answer
  page.get("free-key").value = "a-key";
  await page.fire("submit", form);
  assert.equal(page.panel(), null);
  assert.equal(page.get("q").value, QUESTION);
  await page.submit(QUESTION);
  assert.deepEqual(page.sent, [QUESTION]);
});

test("a form that stands in the assistant's own answer is still never the page's", LIMIT, async (t) => {
  const page = await visit(t, { status: 0 });
  await page.ask(QUESTION);
  const form = new El("free-key-form");
  page.get("ai-answer").children[0].append(form);
  page.get("free-key").value = "a-key";
  await page.fire("submit", form);
  assert.equal(page.get("free-key").value, "a-key", "nothing was taken");
  assert.equal(page.panel().question, QUESTION);
});

// BH-019
test("used up: tiles, wishes, consent cards, Ask all, messages, adding a flat and the page's own answers still work", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  await page.press("open", "marzahn");
  assert.equal(page.panel(), null, "the sentence does not follow");
  await page.press("panel", "night");
  assert.match(page.html(), /class="pan"><header>.*<b>Night noise<\/b>/);
  await page.press("offer", "genuine");
  assert.match(page.html(), /Really on offer\?/);
  await page.press("open", "kreuzberg");
  await page.press("ask", "pets");
  assert.match(page.html(), /data-action="send"/, "the consent card of one company");
  await page.press("send");
  assert.deepEqual(page.partner.map((r) => r.refs), [["WS-101"]]);
  await page.press("list");
  await page.press("want", "commute");
  assert.match(page.html(), /data-id="commute" aria-pressed="false"/);
  await page.press("all", "floor"); // the samples' plans already say the side
  await page.press("all-send");
  assert.equal(page.partner.length, 2);
  if (page.html().includes('data-action="all-copy"')) { // the message goes (BH-274)
    await page.press("all-copy", "marzahn");
    assert.match(page.copied[0], /WS-103/);
  }
  await page.submit("Can I bring my cat?");
  assert.match(page.html(), /Are pets allowed\?/);
  await page.submit("Which flat is cheapest?");
  assert.match(words(page.panel().answer), /is the cheapest/);
  await page.press("add-flat");
  await page.submit(LISTING, "add-more");
  assert.match(page.html(), /Oranienstraße 25/);
  assert.doesNotMatch(page.html(), /free questions are used up/, "no press says it again");
  assert.deepEqual(page.sent, [QUESTION], "no second request to the relay");
});

// ---- the measuring script ----
test("the script plays each flow on the page's own code and counts its requests", needsKit, async () => {
  const { flows, byCode, server } = await measure();
  assert.deepEqual(flows.map(({ id, played }) => [id, played.at(-1).length]), [["question", 2], ["fifth", 2], ["company", 3], ["rent", 6], ["register", 4]]); // the rent check: plan C of 2026-12-25; the registration guide: plan B, wave 2
  const [first] = flows[0].played[0], fifth = flows[1].played.at(-1)[0];
  assert.ok(first.total < 6500, `the first request: ${first.total} characters`);
  assert.equal(first.history, 0);
  assert.ok(fifth.history > 1500 && fifth.history < 2000, `three questions with their answers: ${fifth.history}`);
  assert.ok(byCode.every(({ route }) => route === "page"), JSON.stringify(byCode));
  assert.equal(byCode.length, BY_CODE.length);
  const text = report({ flows, byCode, server }, { date: "2026-12-25", commit: "abc1234" });
  assert.match(text, /\| One rent check with a missing year from its tile and buttons[^|]*\| none \| 0 \| 0 \| 0 \| 0 \| \*\*0\*\* \| 0 \|/);
  assert.match(server.refused, /too long/i, "the relay refuses a call that carries the 37 tools of GUTHMANN's server");
  assert.match(text, /These are reserved neurons/);
  assert.match(text, /about 46 a call/);
  assert.doesNotMatch(text, /undefined|NaN/);
  assert.ok(!text.includes(String.fromCharCode(8212)), "no em dash");
});

test("a flow that asks more than its script holds fails instead of being counted", needsKit, async () => {
  await assert.rejects(play({ ...FLOWS[0], steps: FLOWS[0].steps.slice(0, 1) }), /question: /);
});

test("the neurons are the relay's own reservation for the request, and a request it refuses is an error", LIMIT, async () => {
  const body = { model: "@cf/google/gemma-4-26b-a4b-it", messages: [{ role: "user", content: "x".repeat(4000) }] };
  const got = await reserved(body);
  assert.ok(got > worstNeurons(4000, 700) && got <= worstNeurons(4300, 700), String(got));
  await assert.rejects(reserved({ ...body, model: "another" }), /only for the model/);
});

test("how many questions fit: by calls or by neurons, with the last call's whole reservation", () => {
  assert.deepEqual(LIMITS, { connection: { calls: 60, neurons: 2500 }, everybody: { calls: 240, neurons: 9000 } }); // 2,500 since 26 December 2026 (option B)
  const call = { perQuestion: 2, used: 46, reserve: 130 };
  assert.equal(questionsIn({ calls: 60, neurons: 900 }, call), 8); // 17 calls: 16 x 46 + 130 = 866
  assert.equal(questionsIn({ calls: 10, neurons: 900 }, call), 5);
  assert.equal(questionsIn({ calls: 60, neurons: 100 }, call), 0);
  assert.deepEqual(needs(1, call), { calls: 51, neurons: 50 * 46 + 130 });
  assert.deepEqual(needs(3, call), { calls: 153, neurons: 152 * 46 + 130 });
});
