// Slice PG-18: the page actions ask_owner and ask_all go the same way as the buttons. The visitor sees the
// consent card, and nothing is sent before the visitor agrees. The real js/ui/dom.js runs on a stand-in
// document; the partner is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { partners } from "../js/ui/partners.js";

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the real page. `calls` lists every request to a partner. */
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null, setAttribute() {}, append() {} });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {}, calls = [];
  const meta = { content: "" };
  const document = {
    body: element(), head: element(),
    getElementById: (id) => elements[id],
    querySelector: (selector) => (selector.includes("theme-color") ? meta : elements[selector.slice(1)] ?? null),
    createElement: element,
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features: [] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = partners.ask;
  partners.ask = async (request) => {
    calls.push(structuredClone(request));
    return request.refs.map((ref) => ({ ref, known: true, pets: "yes", as_of: "2026-12-22" }));
  };
  t.after(() => (partners.ask = real));
  await import(`../js/ui/dom.js?ask-actions=${++visits}`);

  const html = () => elements.land.innerHTML + elements.pages.innerHTML;
  const buttons = () => [...html().matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
    text: words(inside),
    data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  }));
  return {
    calls,
    shown: () => words(html()),
    button: (name) => buttons().find((b) => name.test(b.text)),
    async press(name) {
      const found = buttons().find((b) => name.test(b.text));
      assert.ok(found, `a button ${name} on the page: ${words(html())}`);
      listeners.click({ target: { closest: () => ({ dataset: found.data }) } });
      await soon();
    },
  };
}

async function run(name, args) {
  const out = await actions.get(name).execute(args, {});
  await soon();
  return out;
}

/** The consent card for Lindenhof is on the page, and nothing has left yet. */
function consentCard(page, agree = /^send it$/i) {
  assert.ok(page.button(agree) && page.button(/^do not send$/i), `a consent card: ${page.shown()}`);
  assert.match(page.shown(), /Lindenhof Homes/);
  assert.deepEqual(page.calls, [], "nothing is sent before the visitor agrees");
}

// BH-009
test("ask_owner shows the consent card and sends nothing until the visitor agrees", async (t) => {
  const page = await visit(t);
  await run("ask_owner", { flat: "kreuzberg", fact: "pets" });
  consentCard(page);
  await page.press(/^send it$/i);
  assert.equal(page.calls.length, 1, "one request, after the visitor agreed");
  assert.equal(page.calls[0].domain, "lindenhof.example");
  assert.deepEqual(page.calls[0].refs, ["WS-101"]);
});

// BH-026
test("ask_all shows the consent card and sends nothing until the visitor agrees", async (t) => {
  const page = await visit(t);
  await run("ask_all", { fact: "pets" });
  consentCard(page, /^ask all three$/i);
  await page.press(/^ask all three$/i);
  assert.equal(page.calls.length, 1, "one request for each company, after the visitor agreed");
  assert.equal(page.calls[0].domain, "lindenhof.example");
  assert.ok(page.calls[0].refs.includes("WS-101"));
});

// BH-014
test("\"Do not send\" after an action sends nothing", async (t) => {
  const page = await visit(t);
  await run("ask_owner", { flat: "kreuzberg", fact: "pets" });
  await page.press(/^do not send$/i);
  assert.deepEqual(page.calls, []);
});

test("the two actions no longer say that the page cannot contact a company", () => {
  for (const name of ["ask_owner", "ask_all"]) assert.doesNotMatch(actions.get(name).description, /cannot contact/i, name);
});
