// Fix round 3: guards that no test held. The document, the network, the kit's bridge and the city are stand-ins:
// no browser, no model and nothing is sent.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { DEMANDS } from "../js/decide.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { createState, ranking, setWeight } from "../js/ui/store.js";
import { CATALOG, MANIFEST, ownFile } from "./peer_stand_in.mjs";

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor() { return globalThis.__kit; }
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

function standIn(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

// ---- the confirmation dialog ----
const PAGE = "https://flatwing.example";

/** A page on which dialogs can open, and the runtime's own dialog, which always says no. */
function review(t) {
  const dialogs = [];
  const runtime = [];
  const element = (tag) => ({
    tag, returnValue: "", handlers: {}, children: [],
    append(...nodes) { this.children.push(...nodes); },
    setAttribute() {},
    addEventListener(name, handler) { this.handlers[name] = handler; },
    showModal() { dialogs.push(this); },
    close(value) {
      if (value !== undefined) this.returnValue = value;
      this.handlers.close?.();
    },
    /** What a browser does on Escape: "cancel", then close() without a value. */
    escape() {
      this.handlers.cancel?.({ preventDefault() {} });
      this.close();
    },
    remove() {},
  });
  standIn(t, { document: { URL: `${PAGE}/index.html`, body: element("body"), activeElement: {}, createElement: element, querySelector: () => null } });
  let state = createState();
  connect({ get: () => state, update: (next) => (state = next) });
  const before = AssistantMount.defaultReview;
  AssistantMount.defaultReview = async (items) => (runtime.push(items), false);
  t.after(() => {
    connect(null);
    AssistantMount.defaultReview = before;
  });
  return { dialogs, runtime };
}

const item = (action, origin = PAGE, args = { flat: "kreuzberg", fact: "pets" }) => ({ action, origin, effect: "irreversible", arguments: args });

// BH-014
test("a page action bundled with another action is rejected and no dialog opens", async (t) => {
  for (const items of [[item("ask_owner"), item("book", "https://partner.example")], [item("book", "https://partner.example"), item("ask_owner")]]) {
    const { dialogs, runtime } = review(t);
    let refused = null;
    AssistantMount.review(items).catch((error) => (refused = error));
    await soon();
    assert.match(refused?.message ?? "", /^Nothing ran\./);
    assert.deepEqual([dialogs, runtime], [[], []]);
  }
});

// BH-014
test("a partner's action named ask_owner gets the runtime's dialog, not the page's", async (t) => {
  const { dialogs, runtime } = review(t);
  const items = [item("ask_owner", "https://partner.example")];
  let answer;
  AssistantMount.review(items).then((yes) => (answer = yes));
  await soon();
  assert.deepEqual(dialogs, []);
  assert.deepEqual(runtime, [items]);
  assert.equal(answer, false);
});

// BH-014
test("closing the dialog with Escape confirms nothing", async (t) => {
  const { dialogs } = review(t);
  let answer = "waiting";
  AssistantMount.review([item("ask_owner")]).then((yes) => (answer = yes));
  await soon();
  assert.equal(dialogs.length, 1);
  assert.equal(answer, "waiting");
  dialogs[0].escape();
  await soon();
  assert.equal(answer, false);
});

// ---- the answer card ----
const CARD = { ref: "WS-103", known: true, answers: { side: "yard" }, as_of: "2026-12-20T10:00:00.000Z", by: "card" };

function answersSite(t, reply) {
  standIn(t, {
    fetch: async (url) => ownFile(url) ?? Response.json(MANIFEST),
    __kit: { connect: async () => {}, request: async (type) => structuredClone(type === "catalog" ? CATALOG : reply), dispose() {} },
  });
  return partners.card({ code: "FW-7K2M", ref: "WS-103" });
}

// BH-029
test("a card reply for another listing number, or without by card, is rejected", async (t) => {
  assert.deepEqual(await answersSite(t, CARD), CARD);
  await assert.rejects(answersSite(t, { ...CARD, ref: "WS-101" }), /another shape/);
  const { by, ...unsigned } = CARD;
  await assert.rejects(answersSite(t, unsigned), /another shape/);
  await assert.rejects(answersSite(t, { ...CARD, by: "runner" }), /another shape/);
});

// ---- the announcement of a new first place ----
// BH-022
test("when first place moves, the live region names the flat", async (t) => {
  const first = (state) => ranking(state).find((r) => !r.out).id;
  const start = createState();
  const demand = Object.keys(DEMANDS).find((d) => !start.wants[d] && first(setWeight(start, d, 1)) !== first(start));
  assert.ok(demand, "one demand moves first place among the samples");
  const winner = start.flats.find((f) => f.id === first(setWeight(start, demand, 1))).name;

  const elements = {};
  const listeners = {};
  const shown = [];
  const get = (id) => (elements[id] ||= { innerHTML: "", textContent: "", value: "", classList: { add: (name) => id === "isle" && shown.push(name), remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  standIn(t, {
    document: { body: { className: "" }, getElementById: get, querySelector: () => ({}), addEventListener: (type, listener) => (listeners[type] = listener) },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
  });
  await import("../js/ui/dom.js?visit=fix3-announce");
  const press = async (action, id) => {
    listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
    await soon();
  };
  await press("open", first(start));
  assert.equal(get("isle").textContent, "");
  await press("want", demand);
  assert.equal(get("isle").textContent, `${winner} is now your first choice`);
  assert.deepEqual(shown, ["on"], "and it is shown");
});

// ---- the page's actions ----
const house = (adressid, plz, ort_name) => ({ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid, str_name: "Turmstraße", hnr: 21, plz, ort_name, plr_nr: "01100101" } });

// BH-020
test("address_facts refuses an address that exists twice and gives no figure for either", async (t) => {
  standIn(t, { fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [house("a1", "10559", "Mitte"), house("a2", "12623", "Mahlsdorf")] }) }) });
  const out = await ADDRESS_FACTS.execute({ address: "Turmstraße 21" });
  assert.equal(out.ok, false);
  assert.match(out.reason, /more than once/);
  assert.equal(out.matches.length, 2);
  assert.equal(out.noise, undefined, "no figure for a guessed house");
});

test("set_demand refuses a weight other than 0 and 1 and changes nothing", async (t) => {
  let state = createState();
  connect({ get: () => state, update: (next) => (state = next) });
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  const before = state;
  const demand = Object.keys(DEMANDS)[0];
  for (const weight of [2, -1, 0.5, "1"]) {
    const out = await actions.get("set_demand").execute({ demand, weight });
    assert.equal(out.ok, false, String(weight));
    assert.match(out.reason, /weight is 1/);
  }
  assert.equal(state, before);
});
