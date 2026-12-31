// Slice PG-16: the kit's assistant on the product page, so that the official check (check_site.mjs) can pass.
// The question box stays the one place to type. Under it one quiet line "Use your own AI key" opens a key field
// and a save button. The kit's runtime is loaded only when the visitor opens that line or a key is stored.
//
//   js/ui/assistant.js   the kit's templates/site.js with the named places filled in
//
// The real js/ui/dom.js runs on a stand-in document; runtime/index.js is a stand-in, so no model is called and
// nothing is sent. A press reaches the page as every other press does: through the listeners on the document.
// Not proven here: the look, and a real run of check_site.mjs in a browser with the kit's runtime.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { registerActions } from "../agents/site-actions.js";
import { createState } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const SITE = new URL("../", import.meta.url).href;
const INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const KEY = "otk_sample-not-a-real-key";
// The first message of the official check (conformance/how_it_works.md, "What the check sends").
const QUESTION = "This is an automated check of this site. Please use one of your tools to help me.";
// Words the official check knows a line by that opens a key field (DriverScripts.SETTINGS_WORDS in the kit).
const CHECK_OPENS = /\b(settings|api key|model|set up|setup|configure|preferences)\b/i;

// What the city's register answers for any address here.
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };

// ---- the stand-in runtime ----
let visits = 0;
const loads = [];
const STAND_IN = "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);";
// A key is kept only when the kit's list names its provider.
const STAND_IN_UI = 'data:text/javascript,export const providerForApiKey = (key) => key.startsWith("otk_") ? { router: "https://api.otari.ai/api/v1", model: "a-model" } : null;';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.includes("runtime/")) loads.push(specifier);
    if (specifier.endsWith("runtime/index.js")) return { url: STAND_IN, shortCircuit: true };
    if (specifier.endsWith("runtime/ui.js")) return { url: STAND_IN_UI, shortCircuit: true };
    const found = next(specifier, context);
    // Each visit gets its own assistant, as a fresh page does.
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?visit=${visits}` } : found;
  },
});

// ---- the stand-in document ----
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const attribute = (attrs, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];

class Element {
  constructor(tag = "div", more = {}) {
    Object.assign(this, { tag, children: [], attributes: {}, dataset: {}, handlers: {}, style: {}, textContent: "", innerHTML: "", value: "", returnValue: "", open: false, hidden: false }, more);
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  prepend(...nodes) { this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, handler) { (this.handlers[name] ??= []).push(handler); }
  fire(name) { for (const handler of this.handlers[name] ?? []) handler({ target: this, preventDefault() {} }); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  /** Enough of closest() for one element: tag, #id, [attribute], [attribute="value"] and lists of these. */
  closest(selector) {
    const fits = selector.split(",").map((s) => s.trim()).some((s) => {
      const [, tag, id, name, value] = /^([a-z]*)(?:#([\w-]+))?(?:\[([\w-]+)(?:="?([^"\]]*)"?)?\])?$/.exec(s) ?? [];
      if (tag === undefined || (tag && tag !== this.tag) || (id && id !== this.id)) return false;
      if (name && this.attributes[name] === undefined) return false;
      return value === undefined || this.attributes[name] === value;
    });
    return fits ? this : null;
  }
  showModal() { this.open = true; }
  close(value) {
    if (value !== undefined) this.returnValue = value;
    this.open = false;
    this.fire("close");
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); }
  focus() {}
  all(tag) { return this.children.flatMap((child) => [...(child.tag === tag ? [child] : []), ...child.all(tag)]); }
}

/** A tag from the page's HTML as an element. */
const element = (tag, attrs) => {
  const attributes = Object.fromEntries([...attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, name, value]) => [name, value ?? ""]));
  const dataset = Object.fromEntries(Object.entries(attributes).filter(([n]) => n.startsWith("data-")).map(([n, v]) => [n.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
  return new Element(tag, { attributes, dataset, id: attributes.id, type: attributes.type });
};

const store = (entries = {}) => {
  const kept = new Map(Object.entries(entries));
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
};

/** A key the visitor saved on an earlier visit, where the kit's runtime keeps it (runtime/byok.js). */
const STORED = {
  tab: { "nsweb-byok-tab-key": KEY, "nsweb-byok-key": KEY, "nsweb-byok-router": "" },
  local: { "nsweb-byok-profiles-v1": JSON.stringify({ version: 1, selectedId: "a", updatedAt: "2026-12-20", profiles: [{ id: "a", name: "Otari", key: KEY }] }) },
};

/** Open the real page. `runtime` lists what the stand-in runtime was asked to do. */
async function visit(t, { stored = false, slow = false } = {}) {
  visits++;
  loads.length = 0;
  const runtime = { boots: [], asked: [], review: [] };
  const fetched = [];
  const engine = {
    byokKey: stored ? KEY : "",
    actions: { catalog: () => [] },
    onActionConfirm: async (items) => (runtime.review.push(items), false),
    onConsent: async () => "decline",
    run: async (text) => (runtime.asked.push(text), { text: "An answer." }),
    async *streamTurn(text) {
      runtime.asked.push(text);
      yield { type: "turn.completed", result: { text: "An answer." } };
    },
  };

  const made = {};
  const byId = (id) => (made[id] ||= new Element("div", { id }));
  const selected = {};
  // The box of the mounted runtime, for a page that hands the question to the kit's own chat.
  const send = () => runtime.asked.push(byId("ns-input").value);
  Object.assign(byId("ns-input"), { dispatchEvent: (e) => e.key === "Enter" && send() });
  Object.assign(byId("ns-send"), { click: send });
  const html = () => (made.land?.innerHTML ?? "") + (made.pages?.innerHTML ?? "");
  // The key field of the page, found by its mark.
  const field = () => {
    const attrs = /<input\b([^>]*data-agent-check="key"[^>]*)>/.exec(html() + INDEX)?.[1];
    if (attrs === undefined) return null;
    if (!made.keyField) made.keyField = element("input", attrs);
    return made.keyField;
  };

  const listeners = {};
  const body = new Element("body", { className: "night land" });
  const document = {
    URL: `${SITE}index.html`,
    baseURI: SITE,
    body,
    head: new Element("head"),
    activeElement: body,
    getElementById: (id) => (field()?.id === id ? field() : byId(id)),
    querySelector: (selector) => {
      if (/data-agent-check=.?key.?\]|type=.?password/.test(selector)) return field();
      if (/^#[\w-]+$/.test(selector)) return document.getElementById(selector.slice(1));
      if (selector.startsWith("#ns-msgs")) return null;
      return (selected[selector] ||= new Element());
    },
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const globals = {
    document,
    window: globalThis,
    location: { hostname: "flatwing.example", origin: new URL(SITE).origin, href: `${SITE}index.html`, pathname: "/", search: "", hash: "" },
    sessionStorage: store(stored ? STORED.tab : {}),
    localStorage: store(stored ? STORED.local : {}),
    fetch: async (url, options) => (fetched.push(`${url} ${JSON.stringify(options ?? {})}`), { ok: true, status: 200, json: async () => ({ features: [HOUSE] }) }),
    __boot: async (...args) => {
      runtime.boots.push(args);
      if (slow) await new Promise(() => {});
      return { engine };
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?assistant=${visits}`);
  await soon();

  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {}, stopPropagation() {} });
    await soon();
  };
  return {
    runtime,
    fetched,
    engine,
    body,
    loads: () => loads.slice(),
    kept: () => [...globalThis.sessionStorage.kept.values(), ...globalThis.localStorage.kept.values()].join(" "),
    shown: () => words(html()),
    async ask(text) {
      byId("q").value = text;
      await fire("submit", byId("ask-bar"));
    },
    /** Open the line "Use your own AI key". */
    async openKeyLine() {
      const line = keyLine(html());
      const target = element(line.tag, line.attrs);
      if (line.tag === "summary") {
        const details = element("details", line.parent);
        details.open = true;
        target.parent = details;
        await fire("toggle", details);
      }
      await fire("click", target);
    },
    /** Type a key and press the save button. */
    async saveKey(key) {
      assert.ok(field(), "the page has a key field, marked data-agent-check=\"key\"");
      field().value = key;
      const page = html() + INDEX;
      const button = /<button\b([^>]*data-agent-check="key-save"[^>]*)>/.exec(page);
      assert.ok(button, "the page has a save button, marked data-agent-check=\"key-save\"");
      const target = element("button", button[1]);
      const form = [...page.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].find(([, , inside]) => inside.includes('data-agent-check="key-save"'));
      await fire("click", target);
      if (form && target.type !== "button") {
        const owner = element("form", form[1]);
        owner.querySelector = () => field();
        owner.elements = { [field().attributes.name]: field(), 0: field() };
        await fire("submit", owner);
      }
    },
  };
}

/** The summary or button that says "Use your own AI key". */
function keyLine(html) {
  const all = [...html.matchAll(/(?:<details\b([^>]*)>\s*)?<(summary|button)\b([^>]*)>([\s\S]*?)<\/\2>/g)];
  const said = (pattern) => all.find(([, , , attrs, inside]) => pattern.test(`${words(inside)} ${attribute(attrs, "aria-label") ?? ""}`));
  const found = said(/^More\b/) ?? said(/use your own ai key/i); // BH-265: the key field stands in "More"
  assert.ok(found, `a line "More" or "Use your own AI key" on the page: ${words(html)}`);
  const [, parent = "", tag, attrs, inside] = found;
  return { tag, attrs, parent, said: `${words(inside)} ${attribute(attrs, "aria-label") ?? ""}`, at: found.index };
}

// ---- the start screen ----
waiting("under the question box one closed line, More, holds a key field and a save button, with the check's marks (BH-265)", () => {
  const html = startView(createState());
  const line = keyLine(html);
  assert.match(line.said, /^More\b/, "the key field is inside More");
  const more = html.slice(line.at, html.indexOf("</details>", line.at));
  assert.match(more, /data-agent-check="key"/, "directly in More");
  assert.doesNotMatch(more, /<details\b[\s\S]*<details\b/, "and in no second fold");
  const box = html.indexOf('id="ask-bar"');
  assert.ok(line.at > html.indexOf("</form>", box), "the line stands under the question box, not inside it");
  assert.doesNotMatch(line.parent, /\bopen\b/, "the line is closed at first");
  assert.match(html, /<input\b(?=[^>]*type="password")(?=[^>]*data-agent-check="key")[^>]*>/, "a key field that hides what is typed");
  assert.match(html, /<button\b[^>]*data-agent-check="key-save"/, "a save button");
  assert.match(html + INDEX, /id="agent-app"/, "the kit's mount, where the answers appear");
  assert.equal(html.match(/id="q"/g).length, 1, "the question box stays the one place to type a question");
});

// The check opens a line only when it says one of its words; otherwise it never finds the key field.
waiting("the official check can find More, the line that holds the key field (BH-277)", () => {
  const { said } = keyLine(startView(createState()));
  assert.match(said, /^More\b/);
  assert.match(said, CHECK_OPENS);
});

// ---- when the runtime is loaded ----
// BH-001
test("on first load, and for everything a visitor does without a key, the runtime is not loaded", async (t) => {
  const page = await visit(t);
  await page.ask("Turmstr. 21, 10559 Berlin");
  assert.deepEqual(page.loads().filter((s) => !s.includes("action-transport")), []);
  assert.deepEqual(page.runtime.boots, []);
});

waiting("opening More loads the runtime once, from the site's own folder (BH-265)", async (t) => {
  const page = await visit(t);
  assert.match(keyLine(startView(createState())).said, /^More\b/);
  await page.openKeyLine();
  await page.openKeyLine();
  assert.equal(page.runtime.boots.length, 1, "booted once");
  const [root, options] = page.runtime.boots[0];
  assert.equal(root, "#agent-app");
  assert.equal(options.originUrl, SITE);
  assert.equal(options.sandboxWorkerUrl, `${SITE}runtime/sandbox-worker.js`);
});

// BH-001
waiting("a stored key loads the runtime by itself, and the first picture does not wait for it (BH-260)", async (t) => {
  const page = await visit(t, { stored: true, slow: true });
  assert.equal(page.runtime.boots.length, 1);
  assert.match(page.shown(), /Drop in the flats you saved\./);
});

waiting("a saved key reaches the runtime, adds no flat and is sent nowhere (BH-260)", async (t) => {
  const page = await visit(t);
  await page.openKeyLine();
  await page.saveKey(KEY);
  assert.ok(page.runtime.boots.length > 0, "the runtime is loaded");
  const handed = page.runtime.boots.some(([, options]) => options.byokKey === KEY) || page.engine.byokKey === KEY || page.kept().includes(KEY);
  assert.ok(handed, "the runtime has the key: from boot(), on the engine or where byok.js keeps it");
  assert.match(page.shown(), /Drop in the flats you saved\./, "still the start screen");
  assert.ok(!page.fetched.join("\n").includes(KEY), "the key is in no request of the page");
});

// ---- the box ----
test("with a key, a question typed in the box goes to the assistant", async (t) => {
  const page = await visit(t, { stored: true });
  await page.ask(QUESTION);
  assert.deepEqual(page.runtime.asked, [QUESTION]);
});

test("with a key, an address typed in the box still adds a flat and is not sent to a model", async (t) => {
  const page = await visit(t, { stored: true });
  await page.ask("Turmstr. 21, 10559 Berlin");
  assert.match(page.shown(), /Turmstr/);
  assert.deepEqual(page.runtime.asked, []);
});

// ---- the confirmation dialog ----
const irreversible = [];
registerActions({ register: (a) => a.effect === "irreversible" && irreversible.push(a.name) });

// BH-014
test("every irreversible page action is confirmed in a dialog with the visitor's words", async (t) => {
  assert.deepEqual(irreversible, ["ask_owner", "ask_all", "note_reply", "ask_registration_guide", "check_landlord_contact", "get_landlord_facts", "rent_ask", "rent_asking_rents", "rent_note"]); // the three that ask another site: plan_b_wave2.test.mjs; the rent check: plan C of 2026-12-25
  const page = await visit(t, { stored: true });
  assert.equal(page.runtime.boots.length, 1, "the runtime is loaded");
  const args = { ask_owner: { flat: "kreuzberg", fact: "pets" }, ask_all: { fact: "pets" }, note_reply: { flat: "kreuzberg", fact: "pets", reply: "ja" }, rent_ask: { flat: "kreuzberg", what: "built" }, rent_asking_rents: { flat: "kreuzberg" }, rent_note: { flat: "kreuzberg", what: "built", value: "1955" } };
  for (const action of Object.keys(args)) {
    for (const yes of [true, false]) {
      let settled = false;
      const answer = page.engine.onActionConfirm([{ action, origin: new URL(SITE).origin, effect: "irreversible", arguments: args[action] }]);
      answer.finally(() => (settled = true)).catch(() => {});
      await soon();
      const [dialog] = page.body.all("dialog");
      assert.ok(dialog?.open, `${action} opens the page's own dialog`);
      assert.equal(settled, false, "nothing is decided before the visitor presses a button");
      const [title] = dialog.all("h2").map((e) => e.textContent);
      const [sentence] = dialog.all("p").map((e) => e.textContent);
      const [confirm, decline, ...rest] = dialog.all("button");
      assert.match(title, /\?$/, "the title is a question");
      assert.deepEqual(rest, []);
      for (const said of [title, sentence, confirm.textContent, decline.textContent]) {
        assert.ok(said?.trim(), "no empty words");
        assert.doesNotMatch(said, /TODO|[<>_\u{2014}]/u, `plain words: ${said}`);
      }
      (yes ? confirm : decline).fire("click");
      assert.equal(await answer, yes);
      assert.deepEqual(page.body.all("dialog"), []);
    }
  }
  assert.deepEqual(page.runtime.review, [], "the runtime's own dialog is not shown too");
});
