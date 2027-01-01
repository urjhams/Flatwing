// The third review of pull request 32: three small findings.
import test from "node:test";
import assert from "node:assert/strict";
import { flatLines } from "../js/ui/answer_first.js";
import { addText as addListing, createState as freshState } from "../js/ui/store.js";
import { createState } from "../js/ui/store.js";
import { checkedReply } from "../js/ui/turn.js";
import { seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 8_000 };

// ---- 1. the page's lines about a flat stay off other screens ----
const LISTING = "Schöne Wohnung\nTurmstraße 21\n10559 Berlin\nWarmmiete: 900 €\nKeine Haustiere.";
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const soon = () => new Promise((done) => setImmediate(done));
/** A real-timer limit, so that no await can wait for ever. */
const within = (promise) => {
  let timer;
  const late = new Promise((_, fail) => (timer = setTimeout(() => fail(new Error("waited too long")), 3000)));
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
const element = () => ({ innerHTML: "", textContent: "", value: "", placeholder: "", classList: { add() {}, remove() {} }, focus() {}, append() {} });

/** The page in a stand-in document. The directory of owners, which the ladder reads first, comes only at release(). */
async function visit(t) {
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {};
  const document = {
    body: { className: "night land" },
    getElementById: (id) => elements[id],
    querySelector: () => ({ content: "" }),
    createElement: element,
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    if (String(url).includes("directory.json")) {
      await held;
      return { ok: true, status: 200, json: async () => [] };
    }
    return { ok: true, status: 200, json: async () => ({ features: [HOUSE] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?round4");
  const { AssistantMount } = await import("../js/ui/assistant.js");
  const submit = (text) => {
    elements.q.value = text;
    return listeners.submit({ preventDefault() {} });
  };
  const press = async (action, id) => {
    listeners.click({ target: { closest: (s) => (s === "[data-action]" ? { dataset: { action, id } } : null) } });
    await soon();
  };
  const told = () => AssistantMount.answers.asked.filter((one) => one.host.innerHTML.includes("This page:"));
  return { elements, submit, press, told, release };
}

test("the page's lines about a flat are not told on another screen, and are told on that flat", LIMIT, async (t) => {
  const page = await visit(t);
  await seeing(async () => { await within(page.submit(LISTING)); for (let turn = 0; turn < 50; turn++) await soon(); });
  assert.match(page.elements.pages.innerHTML, /Turmstr/, "the flat is open");

  const left = page.submit("Can I bring my cat?");
  await soon();
  await page.press("home");
  assert.equal(page.elements.pages.innerHTML, "", "the visitor has left the flat");
  page.release();
  await within(left);
  assert.deepEqual(page.told(), []);

  // The same question, asked on the flat and waited for there, is told.
  await page.press("open", "added-1");
  await within(page.submit("Can I bring my cat?"));
  assert.equal(page.told().length, 1);
});

// ---- 2. the page's own mark, in the shapes that still passed ----
const code = (n) => String.fromCharCode(n);
const NBSP = code(0xa0), INVISIBLE = [0x200b, 0x200c, 0x200d, 0xfeff, 0x2060].map(code), BULLET = code(0x2022);
const said = (reply) => checkedReply(reply, "Is it quiet?", createState(), { visit: {} });

test("the page's mark is taken out of the model's words with other spaces, invisible characters and tight bullets", LIMIT, () => {
  const marks = [
    `This${NBSP}page:`, `This page${NBSP}:`, `**This${NBSP}page**:`,
    ...INVISIBLE.flatMap((z) => [`This${z} page:`, `This ${z}page:`, `This${z}page:`, `Th${z}is pa${z}ge:`, `This page${z}:`]),
    "-This page:", `${BULLET}This page:`, "1.This page:", "-**This page:**", "- This page:", "** This page:", "**This page:**",
  ];
  // One reply holds them all, each on its own line: a call of checkedReply is slow enough to be worth saving.
  const text = said(marks.map((mark, n) => `${mark} House ${n} has a new roof.`).join("\n"));
  for (const [n, mark] of marks.entries()) {
    const line = text.split("\n").find((one) => one.includes(`House ${n} has`));
    assert.ok(line, `the sentence behind ${JSON.stringify(mark)} stays`);
    assert.doesNotMatch(line, /pa\p{Cf}*ge/u, JSON.stringify(mark));
  }
});

test("a long run of spaces, invisible characters, bullets or stars does not hold the page up", LIMIT, () => {
  for (const filler of [code(0xfeff), code(0x200b), NBSP, "*", BULLET, "* "]) {
    const reply = [filler.repeat(400) + "This page:", `This${filler.repeat(400)}page:`, filler.repeat(400) + "x"].join("\n");
    const started = performance.now();
    said(reply);
    assert.ok(performance.now() - started < 1000, `${filler.codePointAt(0).toString(16)}: ${Math.round(performance.now() - started)} ms`);
  }
});

// Found by the fixer of this round: the reason of an unclear month was never given, only its range.
test("a month whose cost is unclear is told as a range with its reason", () => {
  const state = addListing(freshState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nNebenkosten: 120 € ggf. inkl. Heizkosten\nHeizkosten: 90 €");
  const flat = state.flats.find((f) => !f.sample);
  const lines = flatLines(flat, "What does it cost a month?");
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.match(lines[0], /^Monthly cost: 820 to 910 € a month\. /);
  assert.match(lines[0], /heating/i);
});
