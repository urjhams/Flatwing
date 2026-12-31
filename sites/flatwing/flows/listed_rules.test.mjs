// Where the samples step aside (D-014) and a flat has only an address (D-015): what is said about the listed flats.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { createState, found, open } from "../js/ui/store.js";
import { addText, seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js") ? { url: "data:text/javascript,export const boot = () => {};", shortCircuit: true } : next(specifier, context)),
});
const { AssistantMount } = await import("../js/ui/assistant.js");

const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const addressFlat = () => found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]);

// BH-026
test("the assistant's confirmation of Ask all names the listed flats only", (t) => {
  t.after(() => connect(null));
  const names = (state) => (connect({ get: () => state }), AssistantMount.reviewDetails("ask_all", { fact: "pets" }).Flats);
  assert.equal(names(createState()), "Kreuzberg, Karlshorst, Marzahn");
  assert.equal(names(addressFlat()), "Oranienstraße 25");
  assert.equal(names(open(addressFlat(), "samples")), "Kreuzberg, Karlshorst, Marzahn, Oranienstraße 25");
});

// ---- the running page ----
const HOUSE = { geometry: { type: "Point", coordinates: [392000, 5818000] }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02010100" } };
const LISTING = "2-Zimmer-Wohnung\nLeipziger Straße 47, 10117 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²";
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
let visits = 0;
/** The real js/ui/dom.js on a stand-in page. */
async function visit(t) {
  const element = () => {
    const on = new Set();
    return { innerHTML: "", textContent: "", value: "", placeholder: "", on, classList: { add: (name) => on.add(name), remove: (name) => on.delete(name), toggle() {} }, focus() {} };
  };
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element(), all: element() };
  const listeners = {}, meta = { content: "" };
  const document = { body: { className: "night land" }, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [HOUSE] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?listed_rules=${++visits}`);
  return {
    submit: async (text) => {
      elements.q.value = text;
      await seeing(async () => { await listeners.submit({ target: {}, preventDefault() {} }); await soon(); });
    },
    press: async (action, id) => {
      listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } });
      await soon();
    },
    html: () => elements.pages.innerHTML,
    /** The ids of the rows of All flats, best first. */
    rows: () => [...elements.pages.innerHTML.matchAll(/<button class="flat[^>]*data-id="([^"]+)"/g)].map((m) => m[1]),
    pill: () => (elements.isle.on.has("on") ? elements.isle.textContent : ""),
    said: () => elements.isle.textContent,
  };
}

// BH-022
test("a new first place is not announced when only the samples left or came back", async (t) => {
  const page = await visit(t);
  await page.press("list");
  assert.equal(page.rows()[0], "marzahn", "premise: a sample is first");
  await page.submit(LISTING);
  await page.press("list");
  assert.deepEqual(page.rows(), ["added-1"], "premise: the samples left");
  assert.doesNotMatch(page.said(), /first choice/);

  await page.press("open", "samples");
  assert.equal(page.rows().length, 4);
  assert.equal(page.rows()[0], "marzahn", "premise: another flat stands first now");
  assert.deepEqual([page.said(), page.pill()], ["", ""]);
  await page.press("open", "samples");
  assert.deepEqual(page.rows(), ["added-1"]);
  assert.deepEqual([page.said(), page.pill()], ["", ""]);

  // A change of rank among flats that stay listed is still said.
  await page.press("open", "samples");
  await page.press("want", "cost");
  assert.equal(page.rows()[0], "kreuzberg", "premise: the demand moves first place");
  assert.equal(page.pill(), "Kreuzberg is now your first choice");

  await page.press("undo");
  await page.press("undo");
  assert.equal(page.rows().length, 3, "premise: Undo took his flat away");
  assert.doesNotMatch(page.pill(), /first choice/);
});

// BH-026
waiting("with one address-only flat: Ask all names it as needing the listing, a pasted listing fills it, and the samples stay aside (BH-026)", async (t) => {
  const page = await visit(t);
  const samples = /Kreuzberg|Karlshorst|Marzahn|WS-10\d/;
  const lanes = () => [...page.html().matchAll(/<section class="lane[^>]*data-flat="([^"]+)"[\s\S]*?<\/section>/g)];
  const asked = () => /<div class="pan" id="asked">([\s\S]*?)<div class="note">/.exec(page.html())[1];
  await page.submit("Oranienstraße 25, 10999 Berlin");
  await page.press("list");
  await page.press("all", "pets");
  assert.deepEqual(lanes().map((lane) => lane[1]), ["added-1"]);
  assert.match(words(lanes()[0][0]), /^Oranienstraße 25 No owner yet needs the listing/);
  assert.doesNotMatch(asked(), samples);
  assert.doesNotMatch(asked(), /all-copy|all-send|message/i, "nobody to write to or to ask yet");

  await page.press("open", "added-1");
  await page.submit("Kaltmiete: 700 €\n60 m²\nHaustiere sind erlaubt.");
  assert.match(words(page.html()), /60 m²/, "the listing is on the open flat");
  assert.doesNotMatch(words(page.html()), /needs the listing/);
  await page.press("list");
  assert.deepEqual(page.rows(), ["added-1"], "no second flat, and no sample came back");
  assert.match(words(page.html()), /The three samples left your list/);
  await page.press("all", "pets");
  assert.deepEqual(lanes().map((lane) => lane[1]), ["added-1"]);
  noMessage(page.html());
  assert.doesNotMatch(asked(), samples);
  await page.press("open", "added-1");
  atViewing(page.html(), /pets|cat|dog/i);
  await page.press("list");

  await page.press("open", "samples");
  assert.deepEqual(page.rows().sort(), ["added-1", "karlshorst", "kreuzberg", "marzahn"]);
});
