// Review round 3 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { pageData } from "../agents/site-actions.js";
import { checkedReply, turnLlm } from "../js/ui/turn.js";
import { connect } from "../agents/page_link.js";
import { createState, listed, open } from "../js/ui/store.js";

const at = (id) => open(createState(), id);
const PICK_LINE = /Name one pick, or why not/;

// 1, D-017
const PLAIN = [
  "What do I need to register?", "What does warm rent mean?", "How does the rent check work?", "What is a Schufa report?", "Hello!",
  "How much deposit is usual?", "Can I keep a cat in Berlin?", "What is the night noise figure?", "Where does the city's data come from?", "How do I write to an owner?",
];
test("a question that chooses nothing, answered without a flat's name, gets no page line", () => {
  for (const state of [at("list"), createState()]) for (const question of PLAIN) {
    const reply = "A short plain answer.";
    assert.equal(checkedReply(reply, question, state), reply, question);
  }
});

test("a question that chooses, or a reply that names a flat, keeps the page's lines", () => {
  for (const question of ["Which would you pick?", "What is best?", "Rank them.", "Kreuzberg or Marzahn?"]) {
    assert.match(checkedReply("A short plain answer.", question, at("list")), /^This page: /, question);
  }
  assert.match(checkedReply("Marzahn is calm.", "Tell me about the nights.", at("list")), /^This page: /);
});

test("the model is told to name one pick only for a question that chooses", { timeout: 8000 }, async (t) => {
  const state = at("list");
  connect({ get: () => state });
  t.after(() => connect(null));
  const sent = async (question) => {
    let got;
    await turnLlm({ chat: async (request) => (got = request) }).chat({ tools: [{ function: { name: "website_get_comparison" } }], messages: [{ role: "user", content: question }] });
    return got.messages[0].content;
  };
  assert.match(await sent("Which would you pick?"), PICK_LINE);
  assert.doesNotMatch(await sent("What do I need to register?"), PICK_LINE);
  assert.match(await sent("What do I need to register?"), /All flats is open/);
  assert.match(pageData(state), PICK_LINE);
  assert.ok(listed(state).length);
});

// 3
test("a cautious sentence about the flat with a hard sign is no recommendation", () => {
  const state = at("karlshorst");
  for (const reply of [
    "You should view it only after the company confirms.", "You can view it, but not before the company has answered.",
    "You could rent it once the company confirms the offer.", "I would take it if the company confirms it is theirs.", "Yes, but only after the owner confirms.",
  ]) assert.doesNotMatch(checkedReply(reply, "Should I view this one?", state), REPLACED, reply);
  for (const reply of ["You should view it.", "Yes, take it.", "Only one thing: you should take it."]) {
    assert.match(checkedReply(reply, "Should I view this one?", state), REPLACED, reply);
  }
});

// 2
import { answerHeard, askReader, hear } from "../js/ui/heard.js";
import { read, saveSamples, withSamples, write as entryOf } from "../js/keep.js";
import { LABELS } from "../js/ladder.js";
import { addText, openReply, startOver } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";

const LIMIT = { timeout: 8000 };
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;

const CLEAR = "Haustiere sind erlaubt."; // code reads this one by itself
const UNCLEAR = "Katzen gerne, aber bitte keine Hunde";
const ANSWER = JSON.stringify({ question: "pets", value: "cat yes, dogs no", words: "keine Hunde" });
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
const view = (state, id, fact) => {
  const opened = openReply(state, id, fact);
  return ladderView(opened, flatOf(opened, id));
};
function holder(state = createState(), more = {}) {
  const page = { get: () => state, update: (next) => (state = next), ...more };
  return page;
}
function tab(t) {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const value = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  Object.defineProperty(globalThis, "sessionStorage", { value, configurable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "sessionStorage", before) : delete globalThis.sessionStorage));
}

test("a reply for another flat or question waits beside the first, each with its own Right?", LIMIT, async () => {
  const page = holder();
  await hear(page, "marzahn", "pets", CLEAR, { ask: false });
  await hear(page, "kreuzberg", "side", "1", { ask: false });
  assert.match(view(page.get(), "marzahn", "pets"), /Right\?/);
  assert.match(view(page.get(), "kreuzberg", "side"), /bedroom on the yard/);
  assert.match(view(page.get(), "kreuzberg", "side"), /Right\?/);
  page.update(answerHeard(openReply(page.get(), "marzahn", "pets"), "yes"));
  assert.ok(flatOf(page.get(), "marzahn").got.pets);
  assert.equal(flatOf(page.get(), "kreuzberg").got?.side?.source === "message", false);
  assert.match(view(page.get(), "kreuzberg", "side"), /Right\?/);
  assert.doesNotMatch(view(page.get(), "marzahn", "pets"), /Right\?/);
  page.update(answerHeard(openReply(page.get(), "kreuzberg", "side"), "yes"));
  assert.equal(flatOf(page.get(), "kreuzberg").got.side.value, "yard");
});

test("a second reply for the same flat and question replaces the first and says so", LIMIT, async () => {
  const page = holder();
  await hear(page, "marzahn", "side", "Hofseite, sehr ruhig", { ask: false });
  assert.doesNotMatch(view(page.get(), "marzahn", "side"), /replaces/);
  await hear(page, "marzahn", "side", "2", { ask: false });
  const html = view(page.get(), "marzahn", "side");
  assert.match(html, /This reply replaces the one you pasted before/);
  assert.match(html, /bedroom on the street/);
  assert.match(html, /Right\?/);
  assert.doesNotMatch(html, /Hofseite, sehr ruhig”<\/p><button/);
  assert.equal(flatOf(page.get(), "marzahn").unread.length, 1);
});

test("a pasted reply that waits for its yes stays with a sample after a reload, as not read yet", LIMIT, async (t) => {
  tab(t);
  const page = holder();
  await hear(page, "marzahn", "pets", CLEAR, { ask: false });
  assert.equal(flatOf(page.get(), "marzahn").got?.pets?.source === "message", false);
  saveSamples(page.get().flats, createState().flats);
  let again = { ...createState(), flats: withSamples(createState().flats) };
  const html = view(again, "marzahn", "pets");
  assert.match(html, /Not read yet/);
  assert.match(html, /Haustiere sind erlaubt/);
  assert.match(html, /Right\?/);
  again = answerHeard(openReply(again, "marzahn", "pets"), "yes");
  assert.ok(flatOf(again, "marzahn").got.pets);
  assert.equal(flatOf(again, "marzahn").unread, undefined);
});

test("a waiting reply to the visitor's own flat is kept in its entry, and a No stays a No", LIMIT, async () => {
  const page = holder(addText(createState(), "Schöne 2-Zimmer-Wohnung, Kaltmiete 700 €, 55 m², 3. OG. Bitte melden."), { read: async () => null });
  const id = listed(page.get()).find((f) => !f.sample).id;
  await hear(page, id, "pets", CLEAR, { ask: false });
  await hear(page, id, "side", "Rufen Sie mich an", { ask: false });
  page.update(answerHeard(openReply(page.get(), id, "pets"), "no"));
  const kept = read(entryOf(page.get(), { today: "2026-12-26" })).flats[0];
  assert.deepEqual(kept.unread.map((r) => [r.fact, r.words, Boolean(r.no)]).sort(), [["pets", CLEAR, true], ["side", "Rufen Sie mich an", false]]);
  const again = { ...createState(), flats: [{ ...flatOf(page.get(), id), unread: kept.unread }] };
  assert.doesNotMatch(view(again, id, "pets"), /Right\?/);
  assert.match(view(again, id, "side"), /Send these words to the free AI model/);
});

// 4
test("the yes or no question shows the whole of a long reply, with the words marked", LIMIT, async () => {
  const reply = `Wir geben die Wohnung nicht an Raucher. ${"Viele Grüße aus dem Haus. ".repeat(15)}Katzen gerne. ${"Bis bald. ".repeat(30)}Ende der Nachricht.`;
  const state = { ...createState(), heard: { flat: "marzahn", fact: "pets", reply, value: "yes", words: "Katzen gerne", date: "2026-12-26" } };
  const html = view(state, "marzahn", "pets");
  assert.match(html, /class="src whole" tabindex="0"/);
  assert.ok(html.includes(`From the reply: “${reply.replace("Katzen gerne", "<mark>Katzen gerne</mark>")}”`));
});

// 5a
const later = () => {
  let answer;
  const page = holder(openReply(createState(), "marzahn", "pets"), { read: () => new Promise((done) => (answer = done)) });
  return { page, answer: () => answer(ANSWER) };
};

test("a reader's late answer is dropped after a tap, after a newer reply and after Start over", LIMIT, async () => {
  for (const act of [
    async (page) => page.update(answerHeard(page.get(), "is-yes")),
    async (page) => void (await hear(page, "marzahn", "pets", "Haustiere sind leider nicht erwünscht.", { ask: false })),
    async (page) => page.update(startOver(page.get())),
  ]) {
    const { page, answer } = later();
    const done = hear(page, "marzahn", "pets", UNCLEAR);
    await act(page);
    const after = page.get();
    answer();
    await done;
    assert.equal(page.get(), after);
  }
});

test("the reader's answer reaches a reply that waits beside a newer one", LIMIT, async () => {
  const { page, answer } = later();
  const done = hear(page, "marzahn", "pets", UNCLEAR);
  await hear(page, "kreuzberg", "side", "Hofseite, sehr ruhig", { ask: false });
  answer();
  await done;
  assert.match(view(page.get(), "marzahn", "pets"), /I read this\. Right\?[\s\S]*cat yes, dogs no/);
});

// 5b
test("after a change of the key, the first press only renames the model and sends nothing", LIMIT, async () => {
  let asked = 0;
  const page = holder(createState(), { read: async () => (asked++, ANSWER), keyed: false });
  await hear(page, "marzahn", "pets", UNCLEAR, { ask: false });
  page.keyed = true;
  await askReader(page);
  assert.equal(asked, 0);
  assert.match(view(page.get(), "marzahn", "pets"), /Send these words to the AI model with your own key/);
  await askReader(page);
  assert.equal(asked, 1);
});

// 5c
test("a restored answer of a trial card about a sample that is a day old is dropped", LIMIT, (t) => {
  tab(t);
  const now = Date.now(), date = new Date(now).toISOString();
  const flats = createState().flats.map((f) => (f.id === "marzahn"
    ? { ...f, got: { pets: { value: "yes", source: "trial", label: LABELS.trial, date } } } : f));
  saveSamples(flats, createState().flats);
  const restored = (at) => withSamples(createState().flats, at).find((f) => f.id === "marzahn").got?.pets;
  assert.equal(restored(now)?.value, "yes");
  assert.equal(restored(now + 2 * 86_400_000), undefined);
});

test("a reply the model passes on is kept with the flat only once it waits for a yes", LIMIT, async () => {
  const unclear = holder(createState(), { read: async () => null });
  await hear(unclear, "marzahn", "side", "Rufen Sie mich an");
  assert.equal(flatOf(unclear.get(), "marzahn").unread, undefined);
  const readByModel = holder(createState(), { read: async () => ANSWER });
  await hear(readByModel, "marzahn", "pets", UNCLEAR);
  assert.deepEqual(flatOf(readByModel.get(), "marzahn").unread.map((r) => r.words), [UNCLEAR]);
});

// The taste review of ddd1f6c
test("a long reply in its box says that it scrolls, a short one does not; the marked words are amber, the answers level", LIMIT, async () => {
  const { readFileSync } = await import("node:fs");
  const long = `${"Viele Grüße aus dem Haus. ".repeat(15)}Katzen gerne.`;
  const heard = (reply) => ({ ...createState(), heard: { flat: "marzahn", fact: "pets", reply, value: "yes", words: "Katzen gerne", date: "2026-12-26" } });
  assert.match(view(heard(long), "marzahn", "pets"), /Scroll inside the box to read all of it\.<\/p><p class="src whole"/);
  assert.doesNotMatch(view(heard("Katzen gerne."), "marzahn", "pets"), /Scroll inside the box/);
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css, /\.heard mark\{background:rgba\(255,181,46,[^)]+\);color:inherit/);
  assert.match(css, /\.pan \.heard>\.big\{margin:0\}/);
});
