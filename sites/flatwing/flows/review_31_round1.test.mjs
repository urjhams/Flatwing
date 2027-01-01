// Review round 1 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { answerHeard, hear } from "../js/ui/heard.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { checkedReply } from "../js/ui/turn.js";
import { createState, found, open, openReply } from "../js/ui/store.js";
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
    assert.match(page.html(), /cat yes, dogs no/);
    assert.match(page.html(), /Right\?/);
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

test("a long reply is shown whole, the words marked", LIMIT, async () => {
  const html = await asking(`${"Anfang ".repeat(80)}Haustiere sind nicht erlaubt. ${"Ende ".repeat(80)}`, "erlaubt");
  const shown = /From the reply: “(.*?)”<\/p>/s.exec(html)[1];
  assert.match(shown, /^Anfang .*nicht <mark>erlaubt<\/mark>\..*Ende ?$/s);
  assert.ok(shown.length > 900, String(shown.length));
});

// ---- 4: the ranking stands in only where the question chooses between flats ----
const HARD = "Karlshorst";
/** The model's words as they stand under the page's own lines, without the page's tags (review 31, round 2). */
const oneLine = (text) => text.replace(/\s+/g, " ").trim();
// Wherever the page's lines stand (D-037: the model's first sentence leads), the model's words are the rest.
const under = (text) => oneLine(text.split("\n").filter((line) => !line.startsWith("This page: ")).join("\n").replaceAll(" (not compared: do not pay yet)", ""));
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;

const flatOpen = (id) => open(createState(), id);

test("with a flat with a hard sign open, a question about that flat keeps its answer", () => {
  for (const [question, reply] of [
    ["Which side does the bedroom face?", "Karlshorst: the bedroom faces the street."],
    ["What should I ask first?", "For Karlshorst, ask first who the landlord is."],
    ["Which floor is it on?", "Karlshorst is on the first floor."],
    ["Which questions are still open?", "1. Karlshorst: is it still on offer?\n2. Karlshorst: are pets allowed?"],
    ["What is the best way to reach the owner?", "The best way is a message. **Karlshorst** has no company to ask."],
    ["Why should I not pay yet?", "Karlshorst: first you should see the flat before any money."],
    ["How loud is it at night?", "Karlshorst has 36 dB at night, the first figure the city gives."],
  ]) {
    const text = checkedReply(reply, question, flatOpen("karlshorst"));
    assert.equal(under(text), oneLine(reply), question);
    assert.match(text, /^This page: Karlshorst: do not pay yet: /, question);
    assert.doesNotMatch(text, REPLACED, question);
  }
});

test("a choice between flats is still checked, also with one flat open", () => {
  for (const [state, question] of [[flatOpen("karlshorst"), "Which of my flats should I take?"], [flatOpen("kreuzberg"), "Is Karlshorst or Kreuzberg better?"], [open(createState(), "list"), "Which should I take?"]]) {
    const text = checkedReply("I would pick Karlshorst.", question, state);
    assert.match(text, REPLACED, question);
    assert.doesNotMatch(text, /I would pick/, question);
  }
});

test("an open flat with a hard sign is not recommended: its facts stand in place, no ranking", () => {
  const got = checkedReply("Yes, I recommend Karlshorst.", "Is this a good flat?", flatOpen("karlshorst"));
  assert.match(got, /^This page: Karlshorst: do not pay yet: [^\n]*\nThis page: No, do not take it /);
  assert.doesNotMatch(got, /I recommend|ranking picks|\n1\. /);
});

// ---- 5: only a reply whose point is to ask for this flat's address or listing is answered from the facts ----
const ASKS_FOR_IT = [
  "Please provide the address or the text of the listing.",
  "Could you tell me the address of the flat?",
  "I don't know which flat you mean. Please paste the listing.",
  "Which flat are you asking about?",
  "To answer that, I need the address of the flat.",
  "Sure, I can help. Can you share the listing with me?",
  "Please send me the listing text so I can check the noise.",
  "I can't check that without the address.",
  "I would be happy to help. Please give me the address.",
  "I need the listing text to answer that.",
];
const ANSWERS_IT = [
  "You need to provide your address and your passport at the Bürgeramt within 14 days.",
  "Please send the owner your address and ask for a viewing.",
  "Kreuzberg has 39 dB at night. Please share the listing of another flat to compare.",
  "Register first: you need to give the address to the Bürgeramt.",
  "Please do not share your address before you have seen the flat.",
  "Can you tell me the address of the Bürgeramt you use? Bring your passport there.",
  "The address is Karl-Marx-Allee 90, so the register has the floor.",
  "Ask the landlord: could you send me the address of the viewing?",
  "The rent is in the range. Which flat are you moving to is up to you.",
  "Yes, pets are allowed. Please paste the reply if the owner says otherwise.",
];
test("ten replies that ask for the flat are answered from its facts, ten that answer stay", () => {
  const state = flatOpen("kreuzberg");
  for (const reply of ASKS_FOR_IT) assert.match(checkedReply(reply, "Is this flat quiet?", state), /^The page answered this/, reply);
  for (const reply of ANSWERS_IT) assert.equal(checkedReply(reply, "What do I need to register there?", state), reply, reply);
});

// ---- 6: names are matched whole, the longest first ----
test("a flat whose name is part of another flat's name is not taken for it", () => {
  const base = createState();
  const [a, b] = base.flats.filter((f) => f.id !== "karlshorst");
  const hard = base.flats.find((f) => f.id === "karlshorst");
  for (const [bad, good] of [["Oranienstraße 25", "Oranienstraße 25 (2)"], ["Oranienstraße 25", "Oranienstraße 25, 3. OG"], ["Oranienstraße 2", "Oranienstraße 25"]]) {
    const state = { ...open(base, "list"), flats: [{ ...hard, name: bad }, { ...a, name: good }, b] };
    const reply = `My pick is ${good}.`;
    assert.equal(under(checkedReply(reply, "Which flat should I take?", state)), reply, good);
    assert.match(checkedReply(`My pick is ${bad}.`, "Which flat should I take?", state), /\nThis page: No, /, bad);
  }
});

// ---- 7: the page's question about a twin is told to the model ----
test("add_listing of an address that is listed says that the page asks whether it is another flat there", LIMIT, async (t) => {
  const house = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "01100101" } };
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ features: String(url).includes("adressen_berlin") ? [house] : [] }) });
  t.after(() => (globalThis.fetch = before));
  const { page, run } = site(t);
  // The page asks the register for a flat that waits, as js/ui/dom.js does.
  let seen;
  page.update = ((update) => (next) => {
    update(next);
    const waiting = next.flats.find((f) => f.looking && f.id !== seen);
    if (!waiting) return;
    seen = waiting.id;
    setImmediate(() => update(found(page.get(), waiting.id, [{ label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", borough: "Friedrichshain-Kreuzberg" }])));
  })(page.update);
  assert.ok((await run("add_listing", { text: "Oranienstraße 25, 10999 Berlin" })).added);
  const out = await run("add_listing", { text: "Oranienstraße 25, 10999 Berlin" });
  assert.ok(page.get().twin, "the page asks");
  assert.equal(out.ok, false);
  assert.match(out.reason, /already in the list.*asks whether it is another flat there.*answer on the page/);
  assert.doesNotMatch(out.reason, /not on the page any more/);
});
