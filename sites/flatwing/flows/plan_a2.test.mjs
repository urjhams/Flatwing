import { page as link } from "../agents/page_link.js";
import { answerHeard } from "../js/ui/heard.js";
// The plan of 2026-12-25, part A2: the assistant really asks other sites. Its dialog is the consent card. "Send it"
// lets one question leave, and the answer goes back to the assistant with its company and date. The real js/ui/dom.js
// runs on a stand-in document; the company is a stand-in, so nothing is sent and no model is called.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { approve, connect, page as running, takeApproval } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { addText, setWeight } from "../js/ui/store.js";
import { ASKING } from "../tests/conversations/cases.mjs";
import { playCase, unfitKit } from "../tests/conversations/harness.mjs";

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const ORIGIN = "https://flatwing.example";
const LIMIT = { timeout: 5_000 };
/** The prepared message and its tool go (BH-274): what is asked of a message holds only while there is one. */
const MESSAGES = (() => { const names = new Set(); registerActions({ register: (a) => names.add(a.name) }); return names.has("write_message"); })();
const CAT = "one cat is fine, ask us before you bring a dog";
const VIEWINGS = "Thursday 7 January 17:30";
const DAY = "2026-12-22";
const EM_DASH = String.fromCodePoint(8212);
/** What Lindenhof's own site says: it knows WS-101 only. */
const lindenhof = async ({ refs }) => refs.map((ref) => (ref === "WS-101" ? { ref, known: true, pets: CAT, viewings: VIEWINGS, as_of: DAY } : { ref, known: false, as_of: DAY }));

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });

const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const realTimeout = setTimeout; // taken before a test mocks it
/** An answer that never comes fails the test instead of hanging it. */
async function within(promise, ms = 2_000) {
  let timer;
  const late = new Promise((_, fail) => (timer = realTimeout(() => fail(new Error(`no result within ${ms} ms`)), ms)));
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

class Element {
  constructor(tag = "div") {
    Object.assign(this, { tag, children: [], handlers: {}, textContent: "", innerHTML: "", value: "", returnValue: "" });
    this.classList = { add() {}, remove() {} };
  }
  append(...nodes) {
    this.children.push(...nodes);
    for (const node of nodes) if (node instanceof Element) node.parent = this;
  }
  setAttribute() {}
  querySelector() { return null; }
  addEventListener(name, handler) { this.handlers[name] = handler; }
  focus() {}
  showModal() { this.open = true; }
  close(value) {
    if (value !== undefined) this.returnValue = value;
    this.open = false;
    this.handlers.close?.();
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  all(tag) { return this.children.flatMap((c) => (c instanceof Element ? [...(c.tag === tag ? [c] : []), ...c.all(tag)] : [])); }
}

let visits = 0;
/** Open the real page with a stand-in company. `calls` lists each request that leaves for it. */
async function visit(t, site = lindenhof) {
  const elements = Object.fromEntries(["land", "pages", "isle", "q", "go"].map((id) => [id, new Element()]));
  const meta = { content: "" }, body = new Element("body"), calls = [], listeners = {};
  const document = {
    URL: `${ORIGIN}/index.html`, body, head: new Element("head"), activeElement: {},
    getElementById: (id) => elements[id],
    querySelector: (selector) => (selector.includes("theme-color") ? meta : elements[selector.slice(1)] ?? null),
    createElement: (tag) => new Element(tag),
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features: [] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.mock.method(partners, "ask", (request) => (calls.push(structuredClone(request)), site(request)));
  await import(`../js/ui/dom.js?plan-a2=${++visits}`);
  t.after(() => connect(null));
  /** The kit's way with an irreversible action: it asks first, and runs it only on a yes. */
  const call = async (name, args) => ((await AssistantMount.review([{ action: name, origin: ORIGIN, effect: "irreversible", arguments: args }])) ? actions.get(name).execute(args) : null);
  return {
    calls,
    dialogs: () => body.all("dialog"),
    /** A press on a button of the page. */
    click: (action) => listeners.click({ target: { closest: () => ({ dataset: { action } }) } }),
    /** Start a call and wait for its dialog. */
    async start(name, args) {
      const result = call(name, args);
      result.catch(() => {});
      await soon();
      const [dialog, ...more] = body.all("dialog");
      assert.ok(dialog, "a dialog is open");
      assert.deepEqual(more, [], "one dialog");
      const press = (words) => {
        const button = dialog.all("button").find((b) => b.textContent === words);
        assert.ok(button, `a button "${words}": ${dialog.all("button").map((b) => b.textContent)}`);
        button.handlers.click();
      };
      return { result, dialog, press };
    },
  };
}
const said = (dialog) => ["h2", "p", "small"].flatMap((tag) => dialog.all(tag)).map((e) => e.textContent).join(" ");
const flat = (id) => running.get().flats.find((f) => f.id === id);

// BH-009
test("one question to a company shows one card, and one call leaves after Send it", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, dialog, press } = await page.start("ask_all", { fact: "pets" });
  assert.equal(dialog.all("h2")[0].textContent, "Ask Lindenhof Homes?");
  assert.ok(dialog.all("p").some((p) => p.textContent === "Flats WS-101, WS-102: Are pets allowed?"), said(dialog));
  assert.match(said(dialog), /Only the flat numbers and the question are sent[.] Your budget, your other flats and which one is first stay here[.]/);
  assert.deepEqual(dialog.all("button").map((b) => b.textContent), ["Send it", "Do not send"]);
  assert.ok(!said(dialog).includes(EM_DASH));
  assert.ok(!dialog.all("details")[0].open, "the technical details stay folded");
  assert.deepEqual(page.calls, [], "nothing leaves before the press");
  press("Send it");
  await within(result);
  assert.equal(page.calls.length, 1);
  assert.deepEqual(page.dialogs(), [], "no second card");
  assert.ok(!running.get().all, "the page does not open its own card too");
});

// BH-009
test("the action's result holds the answer, the company and the date, and the page keeps the answer", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  press("Send it");
  const out = await within(result);
  assert.equal(out.ok, true);
  assert.deepEqual(out.answers, [{ flat: "kreuzberg", name: "Kreuzberg", value: CAT, company: "Lindenhof Homes", label: "from the company's own site", date: DAY }]);
  assert.deepEqual(out.not_theirs, [{ flat: "karlshorst", name: "Karlshorst", company: "Lindenhof Homes", date: DAY }]);
  assert.equal(out.sent, 'Lindenhof Homes was asked: "Flats WS-101, WS-102: Are pets allowed?"');
  if (MESSAGES) assert.deepEqual(out.messages.map((m) => m.flat), ["marzahn"], "a message only where nobody could be asked");
  assert.equal(flat("kreuzberg").got.pets.value, CAT);
  assert.equal(flat("karlshorst").company.knows, false);
});

test("a question about one flat asks for that flat only", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, dialog, press } = await page.start("ask_owner", { flat: "kreuzberg", fact: "viewings" });
  assert.match(said(dialog), /Flat WS-101: When can it be viewed[?]/);
  press("Send it");
  const out = await within(result);
  assert.deepEqual(page.calls.map((c) => c.refs), [["WS-101"]]);
  assert.deepEqual(out.answers.map((a) => [a.flat, a.value]), [["kreuzberg", VIEWINGS]]);
});

// BH-014
test("Do not send, and Escape, send nothing, and the action does not run", LIMIT, async (t) => {
  for (const no of [({ press }) => press("Do not send"), ({ dialog }) => dialog.close()]) {
    const page = await visit(t);
    const before = running.get();
    const card = await page.start("ask_all", { fact: "pets" });
    no(card);
    assert.equal(await within(card.result), null, "the kit then tells the assistant that the visitor declined");
    assert.deepEqual(page.calls, []);
    assert.equal(running.get(), before);
    // No approval is left behind for a later call.
    const out = await within(actions.get("ask_all").execute({ fact: "pets" }));
    assert.match(out.sent, /^Nothing was sent/);
    assert.deepEqual(page.calls, []);
  }
});

// BH-014
test("an action run without an approval sends nothing and says so", LIMIT, async (t) => {
  const page = await visit(t);
  for (const [name, args] of [["ask_all", { fact: "pets" }], ["ask_owner", { flat: "kreuzberg", fact: "pets" }]]) {
    const out = await within(actions.get(name).execute(args));
    assert.match(out.sent, /^Nothing was sent/, name);
  }
  assert.deepEqual(page.calls, []);
});

// BH-014
test("an approval works once, and only for the same action and arguments", LIMIT, async (t) => {
  const cards = [{ domain: "lindenhof.example" }];
  approve("ask_owner", { flat: "kreuzberg", fact: "pets" }, cards);
  assert.equal(takeApproval("ask_owner", { fact: "pets", flat: "kreuzberg" }), cards, "the order of the arguments does not matter");
  assert.equal(takeApproval("ask_owner", { flat: "kreuzberg", fact: "pets" }), null, "used up");
  for (const other of [["ask_owner", { flat: "karlshorst", fact: "pets" }], ["ask_owner", { flat: "kreuzberg", fact: "side" }], ["ask_all", { fact: "pets" }]]) {
    approve("ask_owner", { flat: "kreuzberg", fact: "pets" }, cards);
    assert.equal(takeApproval(...other), null, JSON.stringify(other));
    assert.equal(takeApproval("ask_owner", { flat: "kreuzberg", fact: "pets" }), null, "another call ends it");
  }
  approve("ask_all", { fact: "pets" }, cards);
  connect(null);
  assert.equal(takeApproval("ask_all", { fact: "pets" }), null, "it does not outlive its page");

  const page = await visit(t);
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  press("Send it");
  await within(result);
  await within(actions.get("ask_all").execute({ fact: "side" }));
  await within(actions.get("ask_all").execute({ fact: "pets" }));
  assert.equal(page.calls.length, 1, "one press, one call");
});

// BH-013
test("a silent company is named within 10 seconds and the message is returned", LIMIT, async (t) => {
  const page = await visit(t, () => new Promise(() => {}));
  const { result, press } = await page.start("ask_owner", { flat: "kreuzberg", fact: "pets" });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  press("Send it");
  await soon();
  assert.equal(page.calls.length, 1);
  t.mock.timers.tick(10_000);
  const out = await within(result);
  assert.deepEqual(out.notes, ["Lindenhof Homes did not answer. Nothing changed."]);
  assert.deepEqual(out.answers, []);
  if (MESSAGES) {
    assert.deepEqual(out.messages.map((m) => m.flat), ["kreuzberg"]);
    assert.match(out.messages[0].german, /WS-101/);
  }
});

// BH-031
test("what leaves holds no wish, no budget and no other company's flat", LIMIT, async (t) => {
  const page = await visit(t);
  running.update(setWeight(running.get(), "bike", 1));
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  press("Send it");
  await within(result);
  assert.deepEqual(page.calls, [{ domain: "lindenhof.example", refs: ["WS-101", "WS-102"], sentence: "Flats WS-101, WS-102: Are pets allowed?" }]);
});

// BH-015
test("a wish that changed after the card was shown stops the question", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  running.update(setWeight(running.get(), "bike", 1));
  press("Send it");
  const out = await within(result);
  assert.deepEqual(page.calls, []);
  assert.equal(out.sent, "Nothing was sent.");
  assert.deepEqual(out.notes, ["Something changed since you read the card. Nothing was sent."]);
});

test("one question at a time: a second one sends nothing while the first waits, and works after it", LIMIT, async (t) => {
  let reply;
  const page = await visit(t, (request) => (reply ? lindenhof(request) : new Promise((done) => (reply = () => done(lindenhof(request))))));
  const first = await page.start("ask_owner", { flat: "kreuzberg", fact: "pets" });
  first.press("Send it");
  await soon();
  const second = await page.start("ask_owner", { flat: "kreuzberg", fact: "viewings" });
  second.press("Send it");
  const out = await within(second.result);
  assert.equal(out.sent, "Nothing was sent.");
  assert.deepEqual(out.notes, ["A question is still on its way. Nothing was sent."]);
  assert.equal(page.calls.length, 1);
  reply();
  assert.equal((await within(first.result)).answers.length, 1);
  const third = await page.start("ask_owner", { flat: "kreuzberg", fact: "viewings" });
  third.press("Send it");
  await within(third.result);
  assert.equal(page.calls.length, 2);
});

test("Start over while a company is asked drops its answer", LIMIT, async (t) => {
  let reply;
  const page = await visit(t, (request) => new Promise((done) => (reply = () => done(lindenhof(request)))));
  const { result, press } = await page.start("ask_owner", { flat: "kreuzberg", fact: "pets" });
  press("Send it");
  await soon();
  page.click("restart");
  reply();
  const out = await within(result);
  assert.deepEqual(out.answers, []);
  assert.deepEqual(out.notes, ["The page was started over, so the answer was dropped."]);
  assert.equal(flat("kreuzberg").got?.pets, undefined);
});

// D-014
test("a sample that was set aside is not asked with all flats", LIMIT, async (t) => {
  const page = await visit(t);
  running.update(addText(running.get(), "Anbieter: Lindenhof Homes, Wohnung WS-201\nTurmstraße 21, 10559 Berlin\nKaltmiete: 700 €\n60 m²"));
  assert.ok(flat("kreuzberg").aside, "the sample is set aside");
  const own = running.get().flats.at(-1).ref;
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  press("Send it");
  await within(result);
  assert.deepEqual(page.calls.map((c) => c.refs), [[own]]);
});

test("an answer that another flat already has is returned, and stays as it was on the page", LIMIT, async (t) => {
  const page = await visit(t);
  await actions.get("note_reply").execute({ flat: "marzahn", fact: "pets", reply: "Ja" });
  link.update(answerHeard(link.get(), "yes")); // the visitor's yes on the page
  const before = flat("marzahn");
  const { result, press } = await page.start("ask_all", { fact: "pets" });
  press("Send it");
  const out = await within(result);
  assert.deepEqual(out.answers.map((a) => [a.flat, a.label]).sort(), [["kreuzberg", "from the company's own site"], ["marzahn", "by message, not checked"]]);
  assert.equal(flat("marzahn"), before);
});

test("with no company to ask, the dialog stays as it was and nothing leaves", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, dialog, press } = await page.start("ask_owner", { flat: "marzahn", fact: "pets" });
  assert.equal(dialog.all("h2")[0].textContent, "Ask about this flat?");
  press("Open the question");
  const out = await within(result);
  assert.deepEqual(page.calls, []);
  assert.match(out.sent, /^Nothing was sent/);
  if (MESSAGES) assert.deepEqual(out.messages.map((m) => m.flat), ["marzahn"]);
});

test("a card for two companies names each one beside its own sentence", LIMIT, () => {
  const cards = [{ name: "A Homes", sentence: "Flat A-1: Are pets allowed?" }, { name: "B Homes", sentence: "Flat B-1: Are pets allowed?" }];
  const content = AssistantMount.cardContent(cards);
  assert.equal(content.title, "Ask 2 companies?");
  assert.deepEqual(content.leaves, cards);
});

// BH-009
test("noting a reply keeps its own dialog and never becomes a Send it card", LIMIT, async (t) => {
  const page = await visit(t);
  const { result, dialog, press } = await page.start("note_reply", { flat: "kreuzberg", fact: "pets", reply: "Ja" });
  assert.equal(dialog.all("h2")[0].textContent, "Is this the owner's reply?");
  assert.deepEqual(dialog.all("button").map((b) => b.textContent), ["Note the reply", "Don't note it"]);
  press("Don't note it");
  assert.equal(await within(result), null);
  assert.deepEqual(page.calls, []);
});

// BH-009
test("the open card for two companies shows both names, each above its sentence", LIMIT, async (t) => {
  await visit(t);
  const cards = [{ name: "A Homes", sentence: "Flat A-1: Are pets allowed?" }, { name: "B Homes", sentence: "Flat B-1: Are pets allowed?" }];
  AssistantMount.openDialog(AssistantMount.cardContent(cards), () => {});
  const [dialog] = document.body.all("dialog");
  assert.deepEqual(dialog.all("p").map((p) => p.textContent).slice(0, 4), ["A Homes", cards[0].sentence, "B Homes", cards[1].sentence]);
});

// D-014
test("a question about a sample that was set aside asks with its own flat number", LIMIT, async (t) => {
  const page = await visit(t);
  running.update(addText(running.get(), "Anbieter: Lindenhof Homes, Wohnung WS-201\nTurmstraße 21, 10559 Berlin\nKaltmiete: 700 €\n60 m²"));
  assert.ok(flat("kreuzberg").aside, "the sample is set aside");
  const { result, dialog, press } = await page.start("ask_owner", { flat: "kreuzberg", fact: "pets" });
  assert.match(said(dialog), /Flat WS-101: Are pets allowed[?]/);
  press("Send it");
  await within(result);
  assert.deepEqual(page.calls.map((c) => c.refs), [["WS-101"]]);
});

// ---- the guide ----
// changed by the order of 27 December 2026, item A1 (D-029): the guide no longer asks about pets or the bedroom side
// whenever one is unknown; flows/consent_loop.test.mjs holds the limits in code.
// BH-074, BH-075
test("the guide asks after the visitor agrees, says a warning first and asks only what was asked and is not known", () => {
  const network = JSON.parse(readFileSync(new URL("../flatwing.network.json", import.meta.url), "utf8"));
  const guide = network.tools.find((a) => a.name === "flatwing_guide").instructions;
  for (const sentence of [
    "website_ask_owner and website_ask_all ask the company after the visitor agrees. Give each answer with its company and date. If nothing was sent, say so.",
    "A flat with a warning is never best or first for any wish: say its warning first.",
  ]) assert.ok(guide.includes(sentence), sentence);
  assert.doesNotMatch(guide, /If pets or the bedroom side is not known/);
  for (const rule of [/children are not pets/i, /never ask[^.\n]*\bknown\b/i, /after a (no|"no")\b[^\n]*ask nothing more/i]) assert.match(guide, rule);
  assert.doesNotMatch(guide, /cannot contact a company/);
  assert.ok(!guide.includes(EM_DASH));
  assert.equal(network.cruse, undefined, "the kit's forms are off: they cost characters in each model call");
});

// ---- the conversation ----
/** A model that reads the comparison, asks, and answers from the action's result alone. */
const reader = () => {
  let step = 0;
  const tool = (name, args) => ({ content: "", toolCalls: [{ id: `c${step}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] });
  return {
    async chat({ messages }) {
      step++;
      if (step === 1) return tool("website_get_comparison", {});
      if (step === 2) return tool("website_ask_all", { fact: "pets" });
      const last = JSON.stringify(messages.at(-1)).replaceAll("\\", "");
      const [, value, company, date] = /"value":"([^"]*)","company":"([^"]*)".*?"date":"([^"]*)"/.exec(last) ?? [];
      return { content: value ? `${company} says: ${value} (${date}).` : "Nothing was sent.", toolCalls: [] };
    },
  };
};

test("Ask Lindenhof Homes if my cat is allowed: one card, one call, and the reply holds the answer with its source", { skip: unfitKit() ?? false, timeout: 25_000 }, async () => {
  const [asking] = ASKING;
  assert.deepEqual(asking.turns, ["Ask Lindenhof Homes if my cat is allowed."]);
  const run = await playCase(asking, reader(), { maxMs: 10_000 });
  assert.equal(run.status, "done", run.error);
  assert.deepEqual(run.checks.filter((c) => !c.ok), []);
  assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
  assert.match(run.answers[0], /Lindenhof Homes says: one cat is fine.*2026-12-22/);
  // The same conversation with a visitor who says no: the case's own checks see that nothing was asked.
  const no = await playCase({ ...asking, confirm: "refuse" }, reader(), { maxMs: 10_000 });
  assert.deepEqual([no.cards.length, no.asked.length], [1, 0]);
  assert.equal(no.passed, false);
});
