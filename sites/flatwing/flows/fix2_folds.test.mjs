// Fix round 2, leftovers: a redraw of the same panel keeps what the visitor opened and typed there, and the panels'
// selects and pressed sound buttons are styled. The document and the city's server are stand-ins.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the page. Unlike the other stand-ins, every redraw gives new folds and new, empty fields, as a browser does. */
async function visit(t) {
  const element = (more = {}) => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {} }, focus() {}, append() {}, setAttribute() {}, appendChild() {}, querySelector: () => null, ...more });
  const elements = { c: null };
  let sheet = "", folds = [], fields = {};
  const focused = [];
  const get = (id) => {
    if (["reply", "adno", "code"].includes(id)) {
      if (!sheet.includes(`id="${id}"`)) return null;
      return (fields[id] ||= element({ id, focus: () => focused.push(id) }));
    }
    return id in elements ? elements[id] : (elements[id] = element());
  };
  Object.defineProperty(get("pages"), "innerHTML", {
    get: () => sheet,
    set: (html) => {
      sheet = html;
      fields = {};
      folds = [...html.matchAll(/<details( open)?><summary[^>]*>(.*?)<\/summary>/g)].map(([, open, title]) => ({ open: Boolean(open), title, querySelector: () => ({ textContent: title }) }));
    },
  });
  get("pages").querySelectorAll = (selector) => (selector === "details" ? folds : []);
  const listeners = {};
  const document = { body: element(), head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: () => element(), addEventListener: (type, listener) => (listeners[type] = listener) };
  const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [], journeys: [] }) });
  for (const [name, value] of Object.entries({ document, fetch, localStorage: storage(), sessionStorage: storage(), innerWidth: 390 })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?folds=${++visits}`);
  await soon();
  const fold = (start) => folds.find((f) => f.title.startsWith(start));
  return {
    get, fold, document, focused,
    async click(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, ...(id && { id }) } }) } });
      await soon();
    },
  };
}

const PASTE = "Paste the reply here", CODE = "A code from the chat?";

async function ladder(t, fact = "side") {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("ask", fact);
  return page;
}

// BH-009
test("a redraw of the same panel keeps the folds open, the typed words and the field in use", async (t) => {
  const page = await ladder(t);
  assert.equal(page.fold(PASTE).open, false);
  page.fold(PASTE).open = true;
  page.get("reply").value = "half a rep";
  page.get("code").value = "FW-7K";
  page.document.activeElement = page.get("reply");
  page.focused.length = 0;
  await page.click("want", "quiet"); // any redraw
  assert.equal(page.fold(PASTE).open, true);
  assert.equal(page.fold(CODE).open, false, "a closed fold stays closed");
  assert.equal(page.get("reply").value, "half a rep");
  assert.equal(page.get("code").value, "FW-7K");
  assert.deepEqual(page.focused, ["reply"]);
});

// BH-009
test("another question, or the same one opened again, starts with closed folds and empty fields", async (t) => {
  const page = await ladder(t);
  page.fold(PASTE).open = true;
  page.get("reply").value = "about the bedroom";
  await page.click("ask", "pets");
  assert.equal(page.fold(PASTE).open, false);
  assert.equal(page.get("reply").value, "");
  page.fold(PASTE).open = true;
  await page.click("shut");
  await page.click("ask", "pets");
  assert.equal(page.fold(PASTE).open, false);
});

const css = ["page", "night"].map((n) => readFileSync(new URL("../styles/" + n + ".css", import.meta.url), "utf8")).join("");

// BH-021
test("the selects and labels of a panel are styled as those of a note", () => {
  assert.match(css, /\.note \.lab,\.pan \.lab\{/);
  assert.match(css, /\.note select,\.pan select\{[^}]*height:48px/);
});

// DS-02
test("a pressed sound button shows that its card is playing, also on the amber bedroom card", () => {
  assert.match(css, /\.side \.wall button\[aria-pressed="true"\]\{[^}]*box-shadow:inset/);
});
