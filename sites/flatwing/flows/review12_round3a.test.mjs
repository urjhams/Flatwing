// Fix round 3 on pull request 12: the refusal shown once, the notice before a free question, the flat tabs, and two
// ways a press or a retry went wrong. The stand-in page is the one of free_path.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { registerActions } from "../agents/site-actions.js";
import { createState } from "../js/ui/store.js";
import { DOCK_BOX, FREE_OFFER, START_BOX, refusedView, startView } from "../js/ui/views/start.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");
const LIMIT = { timeout: 5000 };

// ---- the stand-in page and runtime ----
const SITE = new URL("../", import.meta.url).href;
const INDEX = read("index.html");
const KEY = "otk_sample-not-a-real-key";
const SENTENCE = "The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.";
const QUESTION = "Which of my flats comes first, and why?";
const ASK = "Ask the free assistant";
const CHECK_MESSAGE = "This is an automated check of this site. Please use one of your tools to help me.";

let visits = 0;
const loads = [];
const STAND_IN = "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);";
const STAND_IN_UI = 'data:text/javascript,export const providerForApiKey = (key) => key.startsWith("otk_") ? { router: "https://api.otari.ai/api/v1", model: "a-default-model" } : null;';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.includes("runtime/")) loads.push(specifier);
    if (specifier.endsWith("runtime/index.js")) return { url: STAND_IN, shortCircuit: true };
    if (specifier.endsWith("runtime/ui.js")) return { url: STAND_IN_UI, shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?free=${visits}` } : found;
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

/**
 * Open the real page. The stand-in runtime notes each question it gets. With `refusal`, the relay refuses each one,
 * and the trace says so as runtime/llm.js does: httpStatus on the model call, and the sentence as its error.
 */
async function visit(t, { stored = false, refusal = null, relay = null } = {}) {
  visits++;
  loads.length = 0;
  const boots = [], asked = [], fetched = [];
  const trace = new EventTarget();
  const engine = { byokKey: stored ? KEY : "", publisherFundedLLM: !stored, trace, actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: async () => "decline" };
  const made = {};
  const byId = (id) => (made[id] ||= new Element("div", { id }));
  const send = () => {
    asked.push(byId("ns-input").value);
    if (relay) return void relay(byId("ns-input").value, trace);
    if (refusal) trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", status: "error", error: refusal.sentence, httpStatus: refusal.status, responseText: refusal.responseText } }));
  };
  Object.assign(byId("ns-send"), { click: send });
  const html = () => (made.land?.innerHTML ?? "") + (made.pages?.innerHTML ?? "");
  const listeners = {};
  const body = new Element("body", { className: "night land" });
  const document = {
    URL: `${SITE}index.html`,
    baseURI: SITE,
    body,
    head: new Element("head"),
    activeElement: body,
    getElementById: byId,
    querySelector: (selector) => {
      if (/^#[\w-]+$/.test(selector)) return byId(selector.slice(1));
      if (selector.startsWith("#ns-msgs")) return null;
      return new Element();
    },
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
    listeners,
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const kept = stored ? { "nsweb-byok-tab-key": KEY, "nsweb-byok-router": "" } : {};
  const globals = {
    document,
    window: globalThis,
    location: { hostname: "flatwing.example", origin: new URL(SITE).origin, href: `${SITE}index.html`, pathname: "/", search: "", hash: "" },
    sessionStorage: store(kept),
    localStorage: store(),
    fetch: async (url, options) => (fetched.push(`${url} ${JSON.stringify(options ?? {})}`), { ok: true, status: 200, json: async () => ({ features: [] }) }),
    __boot: async (...args) => (boots.push(args), { engine }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?free=${visits}`);
  await soon();

  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {}, stopPropagation() {} });
    await soon();
  };
  return {
    boots,
    asked,
    byId,
    engine,
    html,
    fire,
    /** What stands at the question box: the offer, or the refusal. */
    atBox: () => byId("free-ask").innerHTML,
    kept: () => Object.fromEntries(globalThis.sessionStorage.kept),
    async ask(text) {
      byId("q").value = text;
      await fire("submit", byId("ask-bar"));
    },
    async paste(text) {
      for (const listener of listeners.paste ?? []) listener({ target: byId("q"), preventDefault() {}, clipboardData: { getData: () => text } });
      await soon();
    },
    async type(text) {
      byId("q").value = text;
      await fire("input", byId("q"));
    },
    async press(action) {
      await fire("click", element("button", `data-action="${action}"`));
    },
  };
}


const USED_UP = { status: 429, sentence: SENTENCE };
const refused = async (t) => {
  const page = await visit(t, { refusal: USED_UP });
  await page.type(QUESTION);
  await page.ask(QUESTION);
  return page;
};

// BH-019
test("a refusal stands once: the chat's own bubble with the same sentence goes, other replies stay", LIMIT, async (t) => {
  const page = await visit(t, { refusal: USED_UP });
  const bubble = (textContent) => ({ textContent, remove() { list.splice(list.indexOf(this), 1); } });
  const list = [bubble("An earlier answer")], watching = [];
  const real = document.querySelector;
  document.querySelector = (selector) => (selector === "#ns-msgs" ? { querySelectorAll: () => [...list] } : real(selector));
  const before = globalThis.MutationObserver;
  globalThis.MutationObserver = class {
    constructor(seen) { this.seen = seen; }
    observe() { watching.push(this); }
    disconnect() { watching.splice(watching.indexOf(this), 1); }
  };
  t.after(() => (globalThis.MutationObserver = before));
  await page.type(QUESTION);
  await page.ask(QUESTION);
  // The kit writes its bubble after the trace told the page.
  list.push(bubble(`⚠️ ${SENTENCE}`));
  for (const watch of [...watching]) watch.seen([]);
  assert.deepEqual(list.map((b) => b.textContent), ["An earlier answer"]);
  assert.equal(watching.length, 0, "it stops watching");
  assert.equal(page.atBox().split(SENTENCE).length, 2, "one refusal sentence at the box");
});

// BH-019
test("at a refusal the key fields are folded, closed, and the flat tabs are still there", LIMIT, async (t) => {
  const html = refusedView(SENTENCE);
  const fold = /<details id="free-key-line"><summary>Use your own AI key<\/summary>([^]*)<\/details>/.exec(html);
  assert.ok(fold, "a closed details element");
  assert.match(fold[1], /id="free-key-form"/);
  assert.match(fold[1], /company the key is from/);
  assert.doesNotMatch(html.replace(fold[0], ""), /<input|<form/);
  assert.match(declared(".free summary"), /min-height:44px/);
  const page = await visit(t, { refusal: USED_UP });
  const press = element("button", 'data-action="open" data-id="marzahn"');
  await page.fire("click", press);
  await page.type(QUESTION);
  await page.ask(QUESTION);
  assert.equal(page.atBox().split(SENTENCE).length, 2);
  assert.match(page.html(), /class="tabs"/);
});

// BH-019
test("an opened key fold is not written over by the next redraw, and stays open on a new start screen", LIMIT, async (t) => {
  const page = await refused(t);
  const opened = page.atBox().replace('id="free-key-line"', 'id="free-key-line" open=""');
  page.byId("free-ask").innerHTML = opened;
  page.byId("free-key-line").open = true;
  await page.press("list");
  assert.equal(page.atBox(), opened, "the same slot is left as the visitor has it");
  page.byId("free-key-line").open = true;
  await page.press("home");
  assert.equal(page.byId("free-key-line").open, true);
});

/** What is seen while the folds are closed. */
const seen = (html) => html.replace(/<details[^]*?<\/details>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// No behavior in BEHAVIORS.md fits: it is a look ("what a person reads to decide is at least 17 px").
test("the notice before a free question and the refusal are 17 px", () => {
  for (const selector of [".free", ".free p", "#land .free p"]) {
    const sizes = [...declared(selector).matchAll(/font-size:([\d.]+)px/g)].map(([, px]) => Number(px));
    assert.ok(sizes.length && sizes.every((px) => px >= 17), `${selector}: ${sizes}`);
  }
});

test("the notice says where the question goes, that it is free and that a count is kept, and folds the rest", () => {
  const said = seen(FREE_OFFER);
  assert.equal(said, "Your question and the facts of the flats on this page go to a free AI model on Cloudflare through Flatwing's relay. The relay keeps a count.");
  const fold = /<details><summary>What is stored<\/summary>([^]*)<\/details>$/.exec(FREE_OFFER)?.[1] ?? "";
  assert.match(fold, /salted hash of their internet address, kept for one day/);
  assert.match(fold, /With your own key they go to that key's provider instead\./);
});

const LONG = "Is this a good street for a child who walks to school alone?";

test("while the send control is the free one, the whole question stands in the page, and goes with the control", LIMIT, async (t) => {
  for (const box of [START_BOX, DOCK_BOX]) assert.equal(box.match(/id="free-words"/g)?.length, 1);
  assert.ok(DOCK_BOX.indexOf("free-words") < DOCK_BOX.indexOf("<form"), "above the box at the bottom, not behind it");
  const page = await visit(t);
  await page.type(LONG);
  assert.equal(page.byId("free-words").textContent, `Your words: “${LONG}”`);
  await page.type("");
  assert.equal(page.byId("free-words").textContent, "");
  assert.match(declared(".asked:empty"), /display:none/);
  assert.match(declared(".asked"), /font-size:17px/);
});

// No behavior in BEHAVIORS.md fits: it is a look ("nothing overlaps or cuts off").
test("the strip of flat tabs comes to rest at the start of a tab, clear of All, also at its end", () => {
  const strip = declared(".tabs");
  assert.match(strip, /scroll-snap-type:x mandatory/);
  assert.match(declared(".tabs button:not(.all)"), /scroll-snap-align:start/);
  // All ends 90 px from the strip's left edge and the first tab rests at 114 px. The snap has to rest a tab there.
  const padding = Number(/scroll-padding-left:(\d+)px/.exec(strip)?.[1]);
  const margin = Number(/scroll-margin-left:(\d+)px/.exec(declared(".tabs button"))[1]);
  assert.equal(padding + margin, 114);
  assert.match(declared(".tabs::after"), /content:"";flex:none;width:calc\(100% - \d+px\)/, "room behind the last tab, so that it too can rest at the start");
  // The tab before ends 7 px short of the resting one: the edge beside All is solid up to there, so nothing of it shows.
  const solid = Number(/var\(--sheet\) (\d+)%,transparent\) right\/24px/.exec(declared(".tabs .all::before"))?.[1]);
  assert.ok(solid / 100 * 24 >= 17, `${solid}% of 24 px`);
});

test("an opened tab that the snap left cut at the right edge is rested at the start of the strip", LIMIT, async (t) => {
  const page = await visit(t);
  const box = (right) => () => ({ right });
  const calls = [];
  let right = 419;
  const tab = { parentElement: { getBoundingClientRect: box(390) }, getBoundingClientRect: () => ({ right }), scrollIntoView: (options) => calls.push(options.inline) };
  page.byId("pages").querySelector = (selector) => (selector === '.tabs [aria-current="true"]' ? tab : null);
  await page.fire("click", element("button", 'data-action="open" data-id="marzahn"'));
  assert.deepEqual(calls, ["nearest", "start"]);
  calls.length = 0;
  right = 374;
  await page.fire("click", element("button", 'data-action="open" data-id="kreuzberg"'));
  assert.deepEqual(calls, ["nearest"], "a tab that is whole stays where it is");
});

// BH-019
test("at a refusal the sheet's page comes back to its flat tabs, past the chat above them", LIMIT, async (t) => {
  const page = await visit(t, { refusal: USED_UP });
  await page.fire("click", element("button", 'data-action="open" data-id="marzahn"'));
  const calls = [];
  page.byId("pages").querySelector = (selector) => (selector === ".tabs" ? { scrollIntoView: (options) => calls.push(options.block) } : null);
  await page.type(QUESTION);
  await page.ask(QUESTION);
  assert.deepEqual(calls, ["start"]);
});

const LINES = "Which of my flats\ncomes first, and why?";
const SHOWN = "Which of my flats comes first, and why?";

// BH-001
test("a pasted or script-filled question with a line break goes at the first press, as it is shown", LIMIT, async (t) => {
  const page = await visit(t);
  for (const listener of [...document.listeners.paste]) listener({ target: page.byId("q"), preventDefault() {}, clipboardData: { getData: () => LINES } });
  assert.equal(page.byId("q").value, SHOWN, "premise: the box holds it on one line");
  await page.fire("submit", page.byId("ask-bar"));
  assert.deepEqual(page.asked, [SHOWN]);
});

/** The action of an agent, as the page registers it. */
const addListing = (args) => {
  let execute;
  registerActions({ register: (action) => action.name === "add_listing" && (execute = action.execute) });
  return execute(args);
};
/** The register does not answer: every call to it fails, and is noted. */
const silent = () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    throw new Error("no network");
  };
  return calls;
};

test("after an agent's address met a silent register, Try again asks for that address again", LIMIT, async (t) => {
  const page = await visit(t);
  const calls = silent();
  await addListing({ text: "Turmstr. 21, 10559 Berlin" });
  assert.match(page.html(), /data-action="retry">Try again</);
  assert.equal(page.byId("q").value, "", "premise: nothing was typed");
  const before = calls.length;
  await page.press("retry");
  assert.ok(calls.length > before, "the register is asked again");
  assert.match(decodeURIComponent(calls.at(-1).replaceAll("+", " ")), /Turmstr/);
  assert.doesNotMatch(page.html(), /find an address/);
});

test("after an agent's map link met a silent register there is nothing to send again, so no retry is offered", LIMIT, async (t) => {
  const page = await visit(t);
  silent();
  await addListing({ text: "https://www.google.com/maps/@52.5251,13.3431,17z" });
  assert.match(page.html(), /role="status"/);
  assert.doesNotMatch(page.html(), /data-action="retry"/);
});
