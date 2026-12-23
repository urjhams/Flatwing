import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { setImmediate as nextTurn } from "node:timers/promises";

// site.js mounts the assistant in the page. These tests give it a small stand-in for the
// document and for the runtime. The kit's runtime is never loaded and nothing is sent.
const SITE = new URL("../", import.meta.url).href;
const STAND_IN = "export const boot = (...args) => globalThis.standInBoot(...args);";
registerHooks({
  resolve: (specifier, context, next) => specifier === "./runtime/index.js"
    ? { url: `data:text/javascript,${encodeURIComponent(STAND_IN)}`, shortCircuit: true }
    : next(specifier, context),
});

const PAGE = "https://lindenhof.example";
const PARTNER = "https://partner.example";
const GREETING = "I can tell you whether Lindenhof Homes manages a flat, and book a demo viewing after you confirm it.";
const RUNTIME_GREETING = "Hello. Ask me anything about this site.";
const SLOT = "Thursday 7 January 17:30";

class Element {
  constructor(tag = "div") {
    Object.assign(this, { tag, children: [], attributes: {}, handlers: {}, textContent: "", returnValue: "", open: false });
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, handler) { (this.handlers[name] ??= []).push(handler); }
  fire(name) { for (const handler of this.handlers[name] ?? []) handler({ preventDefault() {} }); }
  showModal() { this.open = true; this.modal = true; }
  close(value) {
    if (value !== undefined) this.returnValue = value;
    this.open = false;
    this.fire("close");
  }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  focus() { globalThis.document.activeElement = this; }
  /** Every element inside this one with the tag, in page order. */
  all(tag) { return this.children.flatMap(child => [...(child.tag === tag ? [child] : []), ...child.all(tag)]); }
}

/** An element the visitor can stand on: inside the assistant section or elsewhere on the page. */
function focusable(inAssistant) {
  const element = new Element("input");
  element.closest = selector => selector === "#agent-app" && inAssistant ? {} : null;
  return element;
}

/** The page as site.js finds it. */
function newPage() {
  const parts = {
    "#assistant-status": new Element("p"),
    "#ns-msgs .ns-msg.bot": Object.assign(new Element(), { textContent: RUNTIME_GREETING }),
    "#ns-input": focusable(true),
    "#booking": new Element("form"),
    "#booking-result": new Element("p"),
  };
  const body = new Element("body");
  const cards = [];
  const document = {
    URL: `${PAGE}/index.html`,
    body,
    activeElement: body,
    querySelector: selector => parts[selector] ?? null,
    querySelectorAll: selector => selector === "#ns-msgs .ns-consent" ? cards : [],
    createElement: tag => new Element(tag),
  };
  return { document, body, cards, status: parts["#assistant-status"], message: parts["#ns-msgs .ns-msg.bot"], input: parts["#ns-input"] };
}

let visits = 0;
/** A visitor opens the page: a fresh copy of site.js boots the stand-in runtime. */
async function visit({ engine = { byokKey: "sk-sample" }, broken = false, answer = false, consent = "allow" } = {}) {
  const page = newPage();
  const calls = { boot: [], review: [], consent: [] };
  // The runtime's own dialog and consent card.
  engine.onActionConfirm = async items => { calls.review.push(items); return answer; };
  engine.onConsent = async info => { calls.consent.push(info); return consent; };
  globalThis.document = page.document;
  globalThis.window = globalThis;
  globalThis.standInBoot = async (...args) => {
    calls.boot.push(args);
    if (broken) throw new Error("runtime/index.js is missing");
    return { engine };
  };
  const { AssistantMount } = await import(`${SITE}site.js?visit=${++visits}`);
  return { ...page, engine, calls, AssistantMount };
}

const booking = (args = { ref: "WS-101", slot: SLOT }, origin = PAGE) => ({ action: "book_viewing", origin, effect: "irreversible", arguments: args });

/** Ask to run the actions, as the runtime does, and give the dialog that opened. */
async function ask(site, items) {
  const state = { settled: false };
  state.answer = site.engine.onActionConfirm(items);
  state.answer.finally(() => { state.settled = true; }).catch(() => {});
  await nextTurn();
  const [dialog] = site.body.all("dialog");
  return Object.assign(state, { dialog });
}

const words = (dialog, tag) => dialog.all(tag).map(element => element.textContent);

test("the assistant mounts in the page's section and loads everything from the site's own folder", async () => {
  const site = await visit();
  assert.deepEqual(site.calls.boot, [["#agent-app", { originUrl: SITE, sandboxWorkerUrl: `${SITE}runtime/sandbox-worker.js` }]]);
  assert.equal(await site.AssistantMount.start(), site.engine);
});

test("with a key the visitor reads that the assistant is connected, and what it can do", async () => {
  const site = await visit();
  assert.equal(site.status.textContent, "Assistant connected to this page.");
  assert.equal(site.message.textContent, GREETING);
});

test("without a key of their own the visitor is told to add one, and gets no greeting", async () => {
  for (const byokKey of [undefined, "", "demo"]) {
    const site = await visit({ engine: { byokKey } });
    assert.equal(site.status.textContent, "Assistant needs your AI provider key. Add it in AI model settings below.", String(byokKey));
    assert.equal(site.message.textContent, RUNTIME_GREETING, String(byokKey));
  }
});

test("no key is asked for when the model is a mock or the publisher pays", async () => {
  for (const engine of [{ mockLLM: true }, { publisherFundedLLM: true }]) {
    const site = await visit({ engine });
    assert.equal(site.status.textContent, "Assistant connected to this page.");
    assert.equal(site.message.textContent, GREETING);
  }
});

test("a runtime that cannot load leaves a plain sentence, and the page stays usable", async t => {
  t.mock.method(console, "error", () => {});
  const site = await visit({ broken: true });
  assert.equal(site.status.textContent, "The assistant could not load. You can still use the page directly.");
  assert.equal(await site.AssistantMount.start(), null);
});

test("booking a viewing opens the site's own dialog with its words, the flat, the time and the exact call", async () => {
  const site = await visit();
  const { dialog, settled } = await ask(site, [booking()]);
  assert.equal(dialog.modal, true);
  assert.equal(settled, false, "nothing is decided before the visitor presses a button");
  assert.deepEqual(words(dialog, "h2"), ["Book this viewing?"]);
  assert.deepEqual(words(dialog, "p"), ["This is a demo: nothing is really booked and nobody is told."]);
  assert.deepEqual(words(dialog, "button"), ["Book the viewing", "Don't book"]);
  assert.deepEqual(words(dialog, "dt"), ["Flat", "Time"]);
  assert.deepEqual(words(dialog, "dd"), ["WS-101", SLOT]);
  assert.deepEqual(words(dialog, "summary"), ["Technical details"]);
  assert.deepEqual(words(dialog, "pre"), [`book_viewing on ${PAGE} (irreversible)\n{\n  "ref": "WS-101",\n  "slot": "${SLOT}"\n}`]);
  assert.equal(dialog.all("details")[0].open, false, "the readable details are enough");
  // The dialog is named after its question, and focus starts there, so a stray Enter books nothing.
  const [heading] = dialog.all("h2");
  assert.equal(dialog.attributes["aria-labelledby"], heading.id);
  assert.equal(heading.autofocus, true);
  assert.equal(heading.tabIndex, -1);
  assert.deepEqual(site.calls.review, [], "the runtime's own dialog is not shown too");
});

test("only the confirm button lets the booking run: declining and Escape run nothing", async () => {
  const site = await visit({ answer: true });
  const presses = [
    ["the confirm button", dialog => dialog.all("button")[0].fire("click"), true],
    ["the decline button", dialog => dialog.all("button")[1].fire("click"), false],
    ["Escape", dialog => dialog.close(), false],
  ];
  for (const [name, press, runs] of presses) {
    const { dialog, answer } = await ask(site, [booking()]);
    press(dialog);
    assert.equal(await answer, runs, name);
    assert.deepEqual(site.body.all("dialog"), [], `${name} takes the dialog away`);
    assert.equal(site.document.activeElement, site.input, `${name} leaves the visitor in the chat`);
    site.document.activeElement = site.body;
  }
});

test("a closed dialog does not move focus away from where the visitor is", async () => {
  const site = await visit();
  const elsewhere = focusable(false);
  const { dialog, answer } = await ask(site, [booking()]);
  elsewhere.focus();
  dialog.all("button")[1].fire("click");
  await answer;
  assert.equal(site.document.activeElement, elsewhere);
});

test("a booking the site cannot take is refused with the reason, and no dialog opens", async () => {
  const site = await visit();
  const refused = [
    [{ ref: "WS-102", slot: SLOT }, "Lindenhof Homes does not manage WS-102."],
    [{ ref: "WS-101", slot: "Monday 1 January 00:00" }, "Viewings of WS-101 are Thursday 7 January 17:30, Saturday 9 January 11:00."],
  ];
  for (const [args, message] of refused) {
    await assert.rejects(site.engine.onActionConfirm([booking(args)]), { message });
  }
  assert.deepEqual(site.body.all("dialog"), []);
  assert.deepEqual(site.calls.review, []);
});

test("when the details cannot be worked out, the dialog shows the exact call opened", async t => {
  t.mock.method(console, "error", () => {});
  const site = await visit();
  const { dialog, answer } = await ask(site, [booking(null)]);
  assert.equal(dialog.all("details")[0].open, true);
  assert.deepEqual(dialog.all("dl"), []);
  assert.deepEqual(words(dialog, "pre"), [`book_viewing on ${PAGE} (irreversible)\nnull`]);
  dialog.all("button")[1].fire("click");
  assert.equal(await answer, false);
});

test("a partner's action gets the runtime's dialog, even under the same name", async () => {
  for (const answer of [true, false]) {
    const site = await visit({ answer });
    const lists = [
      [booking({ ref: "WS-102", slot: SLOT }, PARTNER)],
      [{ action: "send_message", origin: PAGE, effect: "irreversible", arguments: {} }],
      [booking(undefined, PARTNER), booking(undefined, PARTNER)],
    ];
    for (const items of lists) {
      assert.equal(await site.engine.onActionConfirm(items), answer);
    }
    assert.deepEqual(site.calls.review, lists);
    assert.deepEqual(site.body.all("dialog"), []);
  }
});

test("a booking bundled with another action runs nothing and says to ask for it alone", async () => {
  const site = await visit({ answer: true });
  await assert.rejects(site.engine.onActionConfirm([booking(undefined, PARTNER), booking()]), {
    message: 'Nothing ran. "Book the viewing" needs its own confirmation, so ask the assistant to do that on its own.',
  });
  assert.deepEqual(site.body.all("dialog"), []);
  assert.deepEqual(site.calls.review, []);
});

/** A consent card as the runtime adds it: a box with a title and no role. */
function consentCard(title) {
  const heading = focusable(true);
  heading.textContent = title;
  const card = new Element();
  card.querySelector = selector => selector === ".ns-consent-title" ? heading : null;
  return { card, heading };
}

test("the consent card is named after its title and takes focus, and its answer passes unchanged", async () => {
  for (const decision of ["allow", "always", "decline"]) {
    const site = await visit({ consent: decision });
    const older = consentCard("An earlier question");
    const newest = consentCard("Ask the partner site?");
    site.cards.push(older.card, newest.card);
    const info = { label: "Partner", host: "partner.example" };
    const answer = site.engine.onConsent(info);
    assert.deepEqual(newest.card.attributes, { role: "group", "aria-label": "Ask the partner site?" });
    assert.deepEqual(older.card.attributes, {});
    assert.equal(site.document.activeElement, newest.heading);
    assert.equal(newest.heading.tabIndex, -1);
    // Answering takes the card's buttons away, so focus falls to the page body.
    site.document.activeElement = site.body;
    assert.equal(await answer, decision);
    assert.deepEqual(site.calls.consent, [info]);
    assert.equal(site.document.activeElement, site.input);
  }
});

test("a visitor in the chat is moved to the consent card, one typing in the page's form is not", async () => {
  for (const inAssistant of [true, false]) {
    const site = await visit();
    const { card, heading } = consentCard("Ask the partner site?");
    site.cards.push(card);
    const typing = focusable(inAssistant);
    typing.focus();
    await site.engine.onConsent({});
    assert.equal(site.document.activeElement, inAssistant ? heading : typing);
    assert.equal(card.attributes["aria-label"], "Ask the partner site?");
  }
});
