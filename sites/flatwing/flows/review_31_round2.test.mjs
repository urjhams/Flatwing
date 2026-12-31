// Review round 2 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkedReply } from "../js/ui/turn.js";
import { page as linked } from "../agents/page_link.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { hear } from "../js/ui/heard.js";
import { addText, answerTwin, createState, found, listed, open, openReply, removeFlat } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { noMessage } from "./viewing.mjs";

const at = (id) => open(createState(), id);
const all = () => at("list");
const TAG = " (not compared: do not pay yet)";
const PICK = "Which of these flats would you pick for someone who sleeps badly, and why?";
const oneLine = (text) => text.replace(/\s+/g, " ").trim();
// The model's words wherever the page's lines stand (D-037: the model's first sentence leads).
const modelSaid = (text) => oneLine(text.split("\n").filter((line) => !line.startsWith("This page: ")).join("\n"));
/** The model's words without the page's tags. */
const words = (text) => modelSaid(text).replaceAll(TAG, "");
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;


// A1, D-017
test("a flat that is denied or warned against is not the pick: the reply keeps its words", () => {
  for (const reply of [
    "I would not pick Karlshorst because you would pay before you see it. I pick Kreuzberg.",
    "Karlshorst has a low floor. I would not choose it. I pick Kreuzberg.",
    "Avoid Karlshorst. It asks for money first. Kreuzberg is my pick.",
    "Not Karlshorst: it asks for money first. My pick is Marzahn.",
    "Do not pay anything for Karlshorst. Karlshorst has 36 dB. Take Marzahn.",
    "Karlshorst looks cheap. I pick Kreuzberg.",
  ]) {
    const text = checkedReply(reply, PICK, all());
    assert.equal(words(text), reply, reply);
    assert.match(text, /^This page: Not compared: Karlshorst \(do not pay yet: /, reply);
    assert.doesNotMatch(text, REPLACED, reply);
  }
});

test("a denial of another flat does not excuse the pick of the flat with a hard sign", () => {
  for (const reply of ["I would not pick Marzahn. I pick Karlshorst.", "Not Marzahn: Karlshorst is the best."]) {
    assert.match(checkedReply(reply, PICK, all()), REPLACED, reply);
  }
});

// A2
test("with a flat with a hard sign open, it, this flat and a leading Yes mean that flat", () => {
  const state = at("karlshorst");
  for (const [question, reply] of [
    ["Should I take it?", "Yes, take it."], ["Is this a good flat?", "I recommend it."], ["What do you think?", "I would take this flat."],
    ["Should I view this one?", "Yes."], ["Can I pay the deposit now?", "Yes, that is usual."], ["Is it worth it?", "You should take this one."],
  ]) assert.match(checkedReply(reply, question, state), REPLACED, reply);
  for (const [question, reply] of [
    ["Should I take it?", "No, do not take it."], ["Should I take it?", "I would not take it."], ["Should I pay now?", "Yes, but do not pay yet."],
    ["Does it have a lift?", "Yes, the listing names a lift."], ["What should I ask?", "Before you take it, ask who the landlord is."],
  ]) assert.doesNotMatch(checkedReply(reply, question, state), REPLACED, reply);
});

// A3
test("a first sentence that says nothing does not make a request for the address an answer", () => {
  for (const reply of [
    "I need more information. Please provide the address.", "Sure. Please paste the listing.", "Of course. Could you send me the listing text?",
    "To help you: please share the address of the flat.", "I need more details to answer. Which flat are you asking about?",
  ]) assert.match(checkedReply(reply, "Is this flat quiet?", at("kreuzberg")), /^The page answered this/, reply);
});

// A4, D-017
const ODD = [
  "Karlshorst, hands down.", "Go Karlshorst!", "Sleepers win at Karlshorst.", "For your ears: Karlshorst all the way.", "Nothing beats Karlshorst at night.",
  "Marzahn can wait; Karlshorst is where you should live.", "Put your money on Karlshorst.", "If it were me: Karlshorst.", "Karlshorst gets my vote, and Karlshorst again tomorrow.", "Ab nach Karlshorst.",
];
test("ten odd recommendations of the flat with the hard sign never stand alone", () => {
  for (const reply of ODD) {
    const text = checkedReply(reply, PICK, all());
    if (REPLACED.test(text)) continue; // a check knew it after all
    assert.match(text, /^This page: Not compared: Karlshorst \(do not pay yet: [^)\n]+\)\n/, reply);
    assert.match(text, /^This page: [^\n]*(Marzahn|Kreuzberg)/m, reply);
    assert.equal(modelSaid(text), oneLine(reply.replaceAll("Karlshorst", "Karlshorst" + TAG)), reply);
  }
});

test("where no flat can be picked the page's line says why; with no hard sign nothing is added", () => {
  const state = all(), only = { ...state, flats: state.flats.filter((f) => f.id === "karlshorst") };
  assert.match(checkedReply("A dream of a place.", PICK, only), /^This page: it picks no flat: every flat has a hard sign or is ruled out\./m);
  const fair = { ...state, flats: state.flats.filter((f) => f.id !== "karlshorst") };
  // task E: the page's pick by the wish that was asked stands above, and the model's words are as they came
  for (const reply of ODD) {
    const text = checkedReply(reply, PICK, fair);
    assert.equal(modelSaid(text), oneLine(reply), reply);
    assert.doesNotMatch(text, /do not pay yet|picks no flat/, reply);
  }
  assert.equal(modelSaid(checkedReply("Marzahn, hands down.", "Is this flat quiet?", at("marzahn"))), "Marzahn, hands down.");
});

test("with a flat with a hard sign open, the page's warning stands above every reply about it", () => {
  for (const reply of ["Karlshorst has 36 dB at night.", "A dream of a place."]) {
    const text = checkedReply(reply, "How is this flat?", at("karlshorst"));
    assert.match(text, /^This page: Karlshorst: do not pay yet: [^\n]+\n\n/);
    assert.equal(text.slice(text.indexOf("\n\n") + 2), reply);
  }
});

// B1
/** The real page on a stand-in document. */
async function visit(t) {
  const made = {};
  const element = () => ({
    children: [], dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", className: "", hidden: false, open: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append() {}, appendChild() {}, replaceChildren() {}, firstElementChild: null, contains: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, setAttribute() {}, remove() {}, focus() {}, scrollIntoView() {},
  });
  const get = (id) => (made[id] ??= element());
  const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const globals = {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: element(), head: element(), activeElement: null, getElementById: get, createElement: element, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : selector.startsWith("#ns-msgs") ? null : element()),
      addEventListener() {},
    },
    sessionStorage: store, localStorage: store, fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.after(() => (AssistantMount.keyed = false));
  await import("../js/ui/dom.js?review31round2");
}

test("the page the agents' actions get says whose model reads: the own key or the free one, as it is now", { timeout: 20000 }, async (t) => {
  await visit(t);
  for (const keyed of [false, true, false]) {
    AssistantMount.keyed = keyed;
    assert.equal(linked.keyed, keyed);
  }
});

// B2
test("a second flat of one address gets a name that no flat has, also after the first was removed", () => {
  const match = { id: "a1", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02500101", at: [389000, 5820000] };
  const type = (state) => {
    const next = addText(state, "Karl-Marx-Allee 90");
    return next.waiting ? found(next, next.waiting, [match]) : next;
  };
  const own = (state) => listed(state).filter((f) => !f.sample);
  let state = answerTwin(type(type(createState())), true);
  assert.deepEqual(own(state).map((f) => f.name), ["Karl-Marx-Allee 90", "Karl-Marx-Allee 90 (2)"]);
  state = answerTwin(type(removeFlat(state, own(state)[0].id)), true);
  const names = own(state).map((f) => f.name);
  assert.equal(new Set(names).size, 2, names.join(" | "));
});

// C3, C4
waiting("while Right? waits, Yes is the one amber button and the reply's words are 17 px (BH-274)", () => {
  const state = openReply(createState(), "marzahn", "pets");
  const flat = state.flats.find((f) => f.id === "marzahn");
  const waits = { ...state, heard: { flat: "marzahn", fact: "pets", reply: "Katzen gerne", value: "yes", words: "gerne", date: "2026-12-26" } };
  noMessage(ladderView(state, flat));
  const html = ladderView(waits, flat);
  noMessage(html);
  assert.equal(html.match(/class="big a"/g).length, 1);
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").split("/* review 31, round 2 */")[1];
  assert.match(css, /\.pan \.heard>p,\.pan \.heard>p\.src\{font-size:17px!important\}/);
});

// D1
const UNCLEAR = "Katzen gerne, aber bitte keine Hunde";
const ANSWER = JSON.stringify({ question: "pets", value: "cat yes, dogs no", words: "keine Hunde" });
const tick = () => new Promise((done) => setImmediate(done));
function reading() {
  let state = openReply(createState(), "marzahn", "pets"), answer;
  const page = { get: () => state, update: (next) => (state = next), read: () => new Promise((done) => (answer = done)) };
  return { page, answer: (text) => answer(text) };
}

test("a reader's answer for a reply that no longer waits is dropped", { timeout: 8000 }, async () => {
  const { page, answer } = reading();
  const done = hear(page, "marzahn", "pets", UNCLEAR);
  const newer = { ...page.get().heard, reply: "Another reply", asking: false };
  page.update({ ...page.get(), heard: newer });
  answer(ANSWER);
  await done;
  assert.equal(page.get().heard, newer);
  assert.equal(page.get().heard.value, null);
});

test("after 30 seconds without the reader the visitor picks, and a later answer changes nothing", { timeout: 8000 }, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { page, answer } = reading();
  let over = false;
  const done = hear(page, "marzahn", "pets", UNCLEAR).then(() => (over = true));
  await tick();
  t.mock.timers.tick(29_999);
  await tick();
  assert.equal(over, false);
  t.mock.timers.tick(1);
  await tick();
  assert.equal(over, true);
  await done;
  answer(ANSWER);
  await tick();
  assert.deepEqual([page.get().heard.asking, page.get().heard.value], [false, null]);
});
