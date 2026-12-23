// The assistant's consent card and the details in its confirmation dialog, on the product page.
// The real js/ui/assistant.js runs on a small stand-in document; runtime/index.js is a stand-in, so no model is
// called and nothing is sent. The kit's runtime calls the two hooks the assistant sets: onConsent (runtime/
// engine.js, askVisitor) and onActionConfirm. Not proven here: the look, and what a real screen reader says.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { createState } from "../js/ui/store.js";

const SITE = new URL("../", import.meta.url).href;
const STAND_IN = "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);";
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js") ? { url: STAND_IN, shortCircuit: true } : next(specifier, context)),
});
const { AssistantMount } = await import("../js/ui/assistant.js");

const soon = () => new Promise((done) => setImmediate(done));
/** An answer that never comes fails the test instead of hanging it. */
async function within(promise, ms = 1000) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, fail) => (timer = setTimeout(() => fail(new Error(`no answer within ${ms} ms`)), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

/** Mount the assistant as the page does. `kit` holds what the stand-in runtime's own consent card was asked. */
async function mount(t) {
  const element = (tag, more = {}) => ({
    tag, children: [], attributes: {}, handlers: {}, textContent: "", innerHTML: "", returnValue: "", closest: () => null, ...more,
    append(...nodes) { for (const node of nodes) this.children.push(Object.assign(node, { parent: this })); },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, handler) { (this.handlers[name] ??= []).push(handler); },
    fire(name) { for (const handler of this.handlers[name] ?? []) handler(); },
    showModal() {},
    close(value) { this.returnValue = value; this.fire("close"); },
    remove() { this.parent.children = this.parent.children.filter((child) => child !== this); },
    all(wanted) { return this.children.flatMap((child) => [...(child.tag === wanted ? [child] : []), ...child.all(wanted)]); },
    focus() { document.activeElement = this; },
  });
  const body = element("body");
  const box = element("input");
  const cards = [];
  const document = {
    URL: `${SITE}index.html`,
    body,
    activeElement: body,
    createElement: (tag) => element(tag),
    querySelector: (selector) => (selector === "#q" ? box : element("div")),
    querySelectorAll: (selector) => (selector === "#ns-msgs .ns-consent" ? cards : []),
  };
  const kit = { asked: [] };
  const engine = {
    byokKey: "",
    onActionConfirm: async () => false,
    // Like runtime/ui.js: the card is in the chat at once, and the promise waits for a button.
    onConsent: (info) => {
      kit.asked.push(info);
      const title = element("div", { textContent: `Contact ${info.peerLabel} on your behalf?` });
      const card = element("div", { querySelector: (selector) => (selector === ".ns-consent-title" ? title : null) });
      cards.push(card);
      return new Promise((answer) => Object.assign(kit, { card, title, answer }));
    },
  };
  for (const [name, value] of Object.entries({ document, __boot: async () => ({ engine }) })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  assert.equal(await AssistantMount.start(), engine);
  return { engine, document, body, box, kit, element };
}

const PARTNER = { peerLabel: "Lindenhof Homes", peerOrigin: "https://lindenhof.example", requestText: "Are pets allowed?" };
/** The runtime asks before a partner is contacted. */
async function askConsent(page) {
  let failed;
  page.engine.onConsent(PARTNER).catch((error) => (failed = error)); // no button is pressed, so it stays waiting
  await soon();
  assert.ifError(failed);
}

// BH-028
test("before a partner is contacted the visitor gets the consent card, their answer goes back unchanged and focus returns to the box", async (t) => {
  for (const decision of ["allow", "always", "decline"]) {
    const page = await mount(t);
    let settled = false;
    const answer = page.engine.onConsent(PARTNER);
    answer.finally(() => (settled = true)).catch(() => {});
    await soon();
    assert.deepEqual(page.kit.asked, [PARTNER], "the runtime's card is shown, with what it was given");
    assert.equal(settled, false, "nothing is decided before the visitor presses a button");
    page.kit.answer(decision);
    page.document.activeElement = page.body; // the pressed button is gone, so focus falls to the page
    assert.equal(await within(answer), decision);
    assert.equal(page.document.activeElement, page.box);
  }
});

// BH-022
test("the waiting consent card is named for a screen reader and its title takes focus from the chat or the page", async (t) => {
  for (const from of ["page", "chat"]) {
    const page = await mount(t);
    if (from === "chat") page.document.activeElement = page.element("input", { closest: (selector) => (selector === "#agent-app" ? {} : null) });
    await askConsent(page);
    assert.equal(page.kit.card.attributes.role, "group");
    assert.equal(page.kit.card.attributes["aria-label"], "Contact Lindenhof Homes on your behalf?");
    assert.equal(page.document.activeElement, page.kit.title, `from the ${from}`);
    assert.equal(page.kit.title.tabIndex, -1, "the title can take focus and Enter cannot press it");
  }
});

// BH-022
test("a visitor who types in the page's own box keeps focus when a consent card appears", async (t) => {
  const page = await mount(t);
  page.document.activeElement = page.box;
  await askConsent(page);
  assert.equal(page.kit.card.attributes["aria-label"], "Contact Lindenhof Homes on your behalf?");
  assert.equal(page.document.activeElement, page.box);
});

const request = (action, args) => [{ action, origin: new URL(SITE).origin, effect: "irreversible", arguments: args }];
/** The confirmation dialog's readable lines for one action, as [label, value], after the visitor declines. */
async function dialogLines(page, action, args) {
  const answer = page.engine.onActionConfirm(request(action, args));
  answer.catch(() => {});
  await soon();
  const [dialog] = page.body.all("dialog");
  assert.ok(dialog, `${action} opens the dialog`);
  const values = dialog.all("dd").map((e) => e.textContent);
  const lines = dialog.all("dt").map((e, i) => [e.textContent, values[i]]);
  dialog.all("button").at(-1).fire("click");
  assert.equal(await within(answer), false);
  return lines;
}

// BH-028
test("the dialog says in words which question goes about which flat", async (t) => {
  const state = createState();
  connect({ get: () => state });
  t.after(() => connect(null));
  const page = await mount(t);
  const [first] = state.flats;
  assert.deepEqual(await dialogLines(page, "ask_owner", { flat: first.id, fact: "pets" }), [["Question", "Pets allowed?"], ["Flat", first.name]]);
  assert.deepEqual(await dialogLines(page, "ask_all", { fact: "side" }), [["Question", "Bedroom side?"], ["Flats", state.flats.map((f) => f.name).join(", ")]]);
});

// BH-028
test("a question about a flat that is not on the page is refused, with no dialog to confirm", async (t) => {
  connect({ get: () => createState() });
  t.after(() => connect(null));
  const page = await mount(t);
  await assert.rejects(within(page.engine.onActionConfirm(request("ask_owner", { flat: "nowhere", fact: "pets" }))), /There is no such flat on the page/);
  assert.deepEqual(page.body.all("dialog"), []);
});
