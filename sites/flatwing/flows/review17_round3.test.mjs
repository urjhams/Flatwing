// Review round 3 on pull request 17: who an answer is from, the values a refusal names, two houses joined by "and", a
// sentence about an open flat, one question at a time, no red flat called first, and the start for a returning visitor.
// No browser, no network, no model: the company is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { approve, connect, page } from "../agents/page_link.js";
import { partners } from "../js/ui/partners.js";
import { openPage as openRealPage } from "../tests/conversations/harness.mjs";
import { addText, checkFlat, createState, found, hardSign, open, ranking, removeFlat, routeOf, undo } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { startView } from "../js/ui/views/start.js";

const LIMIT = { timeout: 5_000 };
const DAY = "2026-12-22";

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => actions.get(name).execute(args);

// ---- 1. who an answer is from ----
// BH-010
test("after Send it only an answer from the company's own site is labelled with the company", LIMIT, async (t) => {
  t.after(() => connect(null));
  const answer = (flat, source, by) => ({ flat, value: "yes", source, by, date: DAY });
  const answers = [answer("kreuzberg", "site", "Lindenhof Homes"), answer("marzahn", "listing", "the listing"),
    answer("karlshorst", "open", "Berlin open data"), answer("kreuzberg", "message", "the owner, by message"), answer("marzahn", "card", "answer card")];
  const state = createState();
  connect({ get: () => state, update() {}, send: async () => ({ answers, messages: [], companies: [], notes: [], reached: [] }) });
  approve("ask_all", { fact: "pets" }, []);
  const out = await run("ask_all", { fact: "pets" });
  assert.deepEqual(out.answers.map((a) => a.company), ["Lindenhof Homes", undefined, undefined, undefined, undefined]);
  assert.deepEqual(out.answers.map((a) => Object.hasOwn(a, "company")), [true, false, false, false, false]);
});

// ---- 2. the values a refusal names ----
test("a refusal of set_demand and ask_owner gives the accepted value beside each label", LIMIT, async (t) => {
  t.after(() => connect(null));
  const state = createState();
  connect({ get: () => state, update() {} });
  const values = (reason) => [...reason.matchAll(/\(([a-z]+)\)/g)].map((m) => m[1]);
  for (const [name, args, key] of [["set_demand", { demand: "Quiet nights", weight: 1 }, "demand"], ["ask_owner", { flat: "marzahn", fact: "really on offer" }, "fact"], ["ask_all", { fact: "nothing" }, "fact"]]) {
    const { ok, reason } = await run(name, args);
    assert.equal(ok, false, name);
    assert.deepEqual(values(reason), actions.get(name === "set_demand" ? name : "ask_owner").inputSchema.properties[key].enum, name);
  }
  assert.match((await run("set_demand", { demand: "x", weight: 1 })).reason, /Quiet nights \(quiet\)/);
});

// ---- 3. two houses joined by "and" ----
// BH-003
test('two house numbers joined by "and" or "und" are read as a range: the first is looked up, and the page says so', LIMIT, () => {
  for (const [line, street, typed] of [["Turmstraße 21 and 23", "Turmstraße 21", "21 and 23"], ["Turmstraße 21 und 23", "Turmstraße 21", "21 und 23"],
    ["Oranienstraße 25 and 27, 10999 Berlin", "Oranienstraße 25", "25 and 27"], ["Karl-Marx-Allee 90 und 92", "Karl-Marx-Allee 90", "90 und 92"]]) {
    assert.equal(routeOf(createState(), line), "look", line);
    const state = addText(createState(), line);
    assert.equal(state.history.length, 1, line);
    const flat = state.flats.at(-1);
    assert.deepEqual([flat.name, flat.query.split(",")[0]], [street, street], line);
    const there = found(state, flat.id, [{ id: "a1", label: `${street}, 10999 Berlin`, district: "Mitte", at: [13.4, 52.5] }]);
    assert.match(there.notice, new RegExp(`You typed ${typed}, so I took ${typed.split(" ")[0]}\\.`), line);
  }
});

test('a sentence with "and", and numbers that are no neighbours, are no range', LIMIT, () => {
  for (const line of ["Compare Turmstraße 21 and 23", "Is Turmstraße 21 and 23 quiet", "I like Turmstraße 21 and 23", "Room 2 and 3",
    "Turmstraße 21 and a balcony", "Turmstraße 23 and 21", "Budget Turmstraße 5 und 7"]) {
    assert.equal(addText(createState(), line).history.length, 0, line);
  }
});

// ---- 4. a sentence about the open flat ----
const DEMAND = "The owner wants 500 EUR before the viewing";
const LISTING = "2 Zimmer\nOranienstraße 25, 10999 Berlin\nKaltmiete 900 €";

// BH-035, BH-018
test("with a flat open, a demand for money the visitor types is a reply about that flat, with its warning and Undo", LIMIT, () => {
  const before = createState();
  assert.equal(routeOf(before, DEMAND), "assistant", "with no flat open it goes where it went before");
  assert.equal(routeOf(open(before, "kreuzberg"), DEMAND), "look");
  const state = addText(open(before, "kreuzberg"), DEMAND, { attach: "kreuzberg" });
  assert.equal(state.flats.length, before.flats.length, "no new flat");
  assert.equal(state.at, "kreuzberg");
  assert.equal(state.notice, "I took this as what the owner of Kreuzberg wrote.");
  const flat = state.flats.find((f) => f.id === "kreuzberg");
  assert.deepEqual(flat.replies.map((r) => [r.words, r.clear]), [[DEMAND, false]]);
  assert.deepEqual(checkFlat(flat).ask.map((a) => [a.check, a.from]), [["money_before_viewing", "reply"]], "the words leave it open, so it is asked");
  assert.equal(state.panel, "offer", "the line is shown where it is marked");
  const html = fitView(state);
  assert.match(html, /500 EUR before the viewing/);
  assert.match(html, /role="status">I took this as what the owner of Kreuzberg wrote\./);
  assert.match(html, /data-action="undo"/);
  assert.equal(undo(state).flats.find((f) => f.id === "kreuzberg").replies, undefined);
});

// BH-035
test("a plain demand about the open flat turns it red", LIMIT, () => {
  const state = addText(open(createState(), "kreuzberg"), "Please send 500 EUR before the viewing", { attach: "kreuzberg" });
  assert.equal(state.notice, "I took this as what the owner of Kreuzberg wrote.");
  assert.equal(hardSign(state.flats.find((f) => f.id === "kreuzberg")), true);
});

test("a question or another sentence about the open flat is no reply", LIMIT, () => {
  const state = open(createState(), "kreuzberg");
  for (const line of ["Is it normal that the owner wants 500 EUR before the viewing?", "I can pay 900 EUR a month"]) {
    const next = addText(state, line, { attach: "kreuzberg" });
    assert.equal(next.history.length, 0, line);
    assert.equal(routeOf(state, line), "assistant", line);
  }
});

test("with no flat open, on All flats, or in the form that adds a flat, such a line stays a pasted listing", LIMIT, () => {
  const state = createState();
  for (const [from, options] of [[state, {}], [open(state, "list"), { attach: "list" }], [open(state, "kreuzberg"), { attach: "kreuzberg", join: true }]]) {
    const added = addText(from, "Please send 500 EUR before the viewing", options);
    assert.equal(added.flats.at(-1).name, "Pasted listing");
    assert.equal(added.flats.find((f) => f.id === "kreuzberg").replies, undefined);
  }
  const listing = addText(open(state, "kreuzberg"), "Kaltmiete 900 €, please send 500 EUR before the viewing", { attach: "kreuzberg" });
  assert.equal(listing.flats.at(-1).name, "Pasted listing", "a line with a rent is a listing");
});

/** The real page on a stand-in document that hears a submit. Nothing may leave. */
let visits = 0;
async function openPage(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, removeAttribute() {}, append() {}, scrollIntoView() {} });
  const made = {}, listeners = {};
  const byId = (id) => (made[id] ||= { ...element(), id });
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body: element(), head: element(),
    getElementById: byId,
    querySelector: (s) => (/^#[\w-]+$/.test(s) ? byId(s.slice(1)) : element()),
    querySelectorAll: () => [],
    createElement: element,
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  for (const [name, value] of [["document", document], ["fetch", async () => ({ ok: false, json: async () => ({}) })]]) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.after(() => connect(null));
  await import(`../js/ui/dom.js?round3=${++visits}`);
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
  return {
    byId, settle, running: page,
    async send(text) {
      byId("q").value = text;
      for (const listener of listeners.submit ?? []) listener({ type: "submit", target: byId("ask-bar"), preventDefault() {}, stopPropagation() {} });
      await settle();
    },
  };
}

test("a sentence about an open flat that holds a card code opens no answer card, and the box is free again", LIMIT, async (t) => {
  const ui = await openPage(t);
  const added = addText(ui.running.get(), `${LISTING}\nAnswer card: FW-7K2M`);
  ui.running.update(added);
  await ui.settle();
  await ui.send(DEMAND);
  const state = ui.running.get();
  assert.match(state.notice, /^I took this as what the owner of /);
  assert.equal(state.panel, "offer", "no consent card for the listing's code");
  assert.equal(ui.byId("q").value, "");
  assert.match(ui.byId("isle").textContent, /I took this as what the owner of /);
});

// ---- 5. one question at a time, and no red flat called first ----
/** A real question to the company on the real page: partners.ask is the stand-in. */
// BH-014
test("a third question before the first answer sends nothing more than the first did", LIMIT, async (t) => {
  const opened = await openRealPage();
  t.after(() => opened.close());
  let calls = 0, answer;
  const held = new Promise((done) => (answer = done));
  t.mock.method(partners, "ask", async ({ refs }) => {
    calls++;
    await held;
    return refs.map((ref) => ({ ref, known: true, pets: "one cat is fine", as_of: DAY }));
  });
  const cards = await opened.running.cards("pets");
  const first = opened.running.send("pets", undefined, cards);
  const second = await opened.running.send("pets", undefined, cards);
  const third = await Promise.race([opened.running.send("pets", undefined, cards), new Promise((done) => setTimeout(done, 500, "sent, and waiting for the company"))]);
  answer();
  await first;
  assert.equal(calls, 1);
  for (const out of [second, third]) assert.deepEqual(out.notes, ["A question is still on its way. Nothing was sent."]);
});

// BH-022, D-017
test("with only red and ruled-out flats left, no notice calls a red flat first", LIMIT, async (t) => {
  const opened = await openRealPage();
  t.after(() => opened.close());
  const { running } = opened;
  const red = (rent) => `2 Zimmer, Kaltmiete ${rent} €. Bitte überweisen Sie die Kaution vor der Besichtigung per Western Union.`;
  let state = running.get();
  for (const { id } of state.flats) state = removeFlat(state, id);
  state = addText(addText(state, red(700)), red(1900));
  running.update({ ...open(state, "list"), notice: null, history: [] });
  const [top, next] = ranking(running.get());
  assert.ok(running.get().flats.every(hardSign), "premise: both are red");
  assert.ok(!top.out && !next.out, "premise: neither is ruled out, so only the warning keeps them from being called first");
  document.getElementById("isle").textContent = "";
  running.update(removeFlat(running.get(), top.id));
  assert.doesNotMatch(document.getElementById("isle").textContent, /first choice/);
});

// ---- 6. the start for a returning visitor ----
// BH-022
test("the start's headline rests where it does on a first visit: Your flats and Start over take their room below (guards the rule text only)", LIMIT, () => {
  const added = addText(createState(), "Oranienstraße 25, 10999 Berlin");
  const back = startView({ ...added, at: null, waiting: null });
  const block = /<div class="yours">([\s\S]*?)<\/div><\/div>$/.exec(back);
  assert.ok(block, "the block is the last thing of the start, on its own");
  for (const words of ['data-action="list">Your flats', 'data-action="restart">Start over', "Start over forgets"]) assert.ok(block[1].includes(words), words);
  // "Forget everything on this device" stands out of the flow in the same place, also on a first visit.
  const first = startView(createState()).replace(/<div class="device">[\s\S]*?<\/div>/, "");
  assert.doesNotMatch(first, /class="yours"/);
  assert.equal(back.replace(block[0], "</div>"), first.replace(/$/, ""), "all above the block is the first visit's");
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const round = css.slice(css.indexOf("/* review 17 round 3 */"));
  // Out of the flow, under the last thing of a first visit: it moves nothing above it, and the start scrolls to it.
  assert.match(round, /\.tries\{position:relative\}/);
  assert.match(round, /\.tries \.yours\{position:absolute;top:100%;left:0;right:0;/);
});
