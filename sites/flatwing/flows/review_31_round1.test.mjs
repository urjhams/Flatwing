// Review round 1 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { answerHeard, hear } from "../js/ui/heard.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { createState, openReply } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";

const LIMIT = { timeout: 8000 };
const PAY = "Bitte überweisen Sie 500 Euro Kaution auf mein Konto.";
const FACTS = ["genuine", "side", "pets", "heating", "floor", "viewings"];

function site(t, more = {}) {
  let state = createState();
  const wrote = [];
  const page = { get: () => state, update: (next) => (state = next), wrote: (m) => wrote.push(m), ...more };
  connect(page);
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  return { page, actions, wrote, run: (name, args) => actions.get(name).execute(args) };
}

// ---- 1: a fact name is one of the page's own list ----
test("note_reply with a sentence as fact is refused: nothing is shown, stored or put into a message", LIMIT, async (t) => {
  let asked = 0;
  const { page, actions, wrote, run } = site(t, { read: async () => void asked++ });
  const before = page.get();
  for (const fact of [PAY, "night", "built", "constructor"]) {
    const out = await run("note_reply", { flat: "marzahn", fact, reply: "Ja" });
    assert.equal(out.ok, false, fact);
  }
  assert.equal(page.get(), before);
  assert.deepEqual([wrote.length, asked], [0, 0]);
  assert.deepEqual(actions.get("note_reply").inputSchema.properties.fact.enum, FACTS);
});

test("note_reply takes each of the page's own facts as before", LIMIT, async (t) => {
  const { page, run } = site(t);
  for (const fact of FACTS) {
    await run("note_reply", { flat: "marzahn", fact, reply: "Rufen Sie mich an" });
    assert.equal(page.get().card?.fact, fact);
  }
});

// ---- 2: nothing goes to a model before the visitor's press ----
const UNCLEAR = "Katzen gerne, aber bitte keine Hunde";
const soon = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };

/** The real page on a stand-in document. The second reader is counted, not run. */
async function visit(t) {
  const made = {}, listeners = {}, asked = [];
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
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    },
    sessionStorage: store, localStorage: store, fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.mock.method(AssistantMount, "reader", async (request) => (asked.push(request), JSON.stringify({ question: "pets", value: "cat yes, dogs no", words: "keine Hunde" })));
  t.after(() => (AssistantMount.keyed = false));
  await import("../js/ui/dom.js?review31");
  await soon();
  const press = async (action, id) => {
    const button = { ...element(), dataset: { action, id } };
    for (const listener of listeners.click ?? []) listener({ type: "click", target: { closest: () => button }, preventDefault() {} });
    await soon();
  };
  return { press, asked, get, html: () => get("pages").innerHTML };
}

test("Read it sends nothing to a model: the page says it could not read the reply and offers the press or the tap, for both models", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.press("ask", "pets");
  for (const [keyed, button] of [[false, "Send these words to the free AI model"], [true, "Send these words to the AI model with your own key"]]) {
    AssistantMount.keyed = keyed;
    const sent = page.asked.length;
    page.get("reply").value = UNCLEAR;
    await page.press("read");
    const html = page.html();
    assert.equal(page.asked.length, sent, "nothing left before the press");
    assert.match(html, /Flatwing could not read this reply itself\./);
    assert.ok(html.includes(`data-action="heard-model">${button}</button>`), button);
    assert.match(html, /No model is used[\s\S]*data-action="heard" data-id="is-no">No pets</);
    assert.doesNotMatch(html, /Asking the/);
    if (keyed) assert.doesNotMatch(html, /free AI model/);
    await page.press("heard-model");
    assert.equal(page.asked.length, sent + 1, "one request after the press");
    assert.match(page.html(), /I read: cat yes, dogs no\. Right\?/);
  }
});

test("the one tap Yes and No count where no model was asked", () => {
  for (const [fact, press] of [["heating", "yes"], ["heating", "no"], ["genuine", "no"], ["pets", "no"], ["pets", "yes"]]) {
    const state = { ...openReply(createState(), "marzahn", fact), heard: { flat: "marzahn", fact, reply: "Hm", value: null, words: "Hm", date: "2026-12-26" } };
    const id = `is-${press}`;
    assert.ok(ladderView(state, state.flats.find((f) => f.id === "marzahn")).includes(`data-action="heard" data-id="${id}"`), `${fact} ${id} is a button`);
    assert.equal(answerHeard(state, id).flats.find((f) => f.id === "marzahn").got?.[fact]?.value, press, `${fact} ${id}`);
  }
});

// ---- 3: the whole reply is shown, the words of the value marked ----
const asking = async (reply, words) => {
  let state = openReply(createState(), "marzahn", "pets");
  const page = { get: () => state, update: (next) => (state = next), read: async () => JSON.stringify({ question: "pets", value: "yes", words }) };
  await hear(page, "marzahn", "pets", reply);
  return ladderView(state, state.flats.find((f) => f.id === "marzahn"));
};

test("the question shows the whole reply with the words marked, so a dropped not is seen", LIMIT, async () => {
  assert.match(await asking("Haustiere sind bei uns nicht <b>erlaubt</b>, fragen Sie nicht.", "erlaubt"), /From the reply: “Haustiere sind bei uns nicht &(?:#60|lt);b&(?:#62|gt);<mark>erlaubt<\/mark>/);
});

test("a long reply is shortened around the marked words", LIMIT, async () => {
  const html = await asking(`${"Anfang ".repeat(80)}Haustiere sind nicht erlaubt. ${"Ende ".repeat(80)}`, "erlaubt");
  const shown = /From the reply: “(.*?)”<\/p>/s.exec(html)[1];
  assert.match(shown, /^….*nicht <mark>erlaubt<\/mark>\..*…$/s);
  assert.ok(shown.length < 340, String(shown.length));
});
