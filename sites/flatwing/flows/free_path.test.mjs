// The page's free path: a typed question reaches the assistant without a key, through the project's free relay.
// The real js/ui/dom.js runs on a stand-in document; the kit's runtime is a stand-in too, so no model is called
// and nothing is sent. Not proven here: the look, and a real call of the relay from a browser.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import { createState } from "../js/ui/store.js";
import { DOCK_BOX, FREE_OFFER, START_BOX, refusedView, startView } from "../js/ui/views/start.js";
import { READERS } from "./reader_files.mjs";

const RELAY = "https://relay.dimi-missing-moon.workers.dev";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// ---- the configuration ----
test("the manifest sends a visitor without a key to the free relay, and their own key elsewhere", () => {
  assert.deepEqual(JSON.parse(read("agent-manifest.json")).llm_router, {
    base_url: `${RELAY}/v1`, publisher_funded: true, mock: false, byok_router: "https://api.otari.ai/api/v1",
  });
});

test("both policy blocks of _headers let the page reach the relay", () => {
  const lines = read("_headers").split("\n").filter((line) => line.includes("default-src 'self'"));
  assert.equal(lines.length, 2);
  for (const line of lines) assert.ok(/connect-src ([^;]*)/.exec(line)[1].split(" ").includes(RELAY), line);
});

test("a deploy folder whose policy does not reach the relay is stopped", { timeout: 20_000 }, (t) => {
  const site = fileURLToPath(new URL("../", import.meta.url));
  const root = mkdtempSync(join(tmpdir(), "flatwing-free-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ["data/directory.json", "agent-manifest.json", "_headers", "404.html"]) cpSync(join(site, file), join(root, file), { recursive: true });
  for (const file of ["runtime/action-transport.js", "js/vendor/three.module.js", "js/vendor/three.core.js", "plan-reader/ui/plan_step.js", "plan-reader/ui/plan_step.css", "plan-reader/sheet/read_sheet.js", "plan-reader/sheet/ocr.js", "plan-reader/pdf/read_pdf.js", ...READERS.map((r) => r.to)]) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  const check = () => spawnSync(process.execPath, [join(site, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 10_000 });
  const whole = check();
  assert.equal(whole.status, 0, whole.stderr);
  writeFileSync(join(root, "_headers"), read("_headers").replaceAll(` ${RELAY}`, ""));
  const short = check();
  assert.equal(short.status, 1);
  assert.match(short.stderr, /^The file _headers .*relay.*\.\n$/);
});

// ---- the stand-in page and runtime ----
const SITE = new URL("../", import.meta.url).href;
const INDEX = read("index.html");
const KEY = "otk_sample-not-a-real-key";
const SENTENCE = "The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.";
// changed by the plan of 2026-12-25, free model budget: "Which of my flats comes first, and why?" is answered by the page itself now
const QUESTION = "Would any of my flats suit a musician?";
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

// ---- a question without a key ----
// BH-001
test("a typed question shows one line, the send control says so, and nothing is loaded or sent before the press", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.type(QUESTION);
  assert.equal(page.atBox(), FREE_OFFER);
  assert.equal(page.atBox().match(/<p/g).length, 1);
  assert.doesNotMatch(page.atBox(), /<button/, "no second button");
  assert.equal(page.byId("go").textContent, ASK);
  assert.deepEqual(page.boots, []);
  assert.deepEqual(loads, []);
  assert.deepEqual(page.asked, []);
});

test("one press sends the question, and a later one says so again with the first sentence of the line", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.type(QUESTION);
  await page.ask(QUESTION);
  assert.deepEqual(page.asked, [QUESTION]);
  assert.equal(page.boots.length, 1);
  assert.equal(page.atBox(), "");
  assert.doesNotMatch(page.byId("go").innerHTML, /Ask/); // D-013: the page is on All flats now, where the button holds an arrow
  await page.type("is there a lift?");
  assert.equal(page.byId("go").innerHTML, ASK);
  assert.match(words(page.atBox()), /^Your question .*Flatwing's relay\.$/);
  await page.ask("is there a lift?");
  assert.deepEqual(page.asked, [QUESTION, "is there a lift?"]);
});

test("words set without typing are not sent: the line and the label come first, and the next press sends", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  assert.equal(page.atBox(), FREE_OFFER);
  assert.equal(page.byId("go").textContent, ASK);
  assert.equal(page.byId("q").value, QUESTION, "the question stays in the box");
  assert.deepEqual(page.boots, []);
  assert.deepEqual(page.asked, []);
  await page.ask(QUESTION);
  assert.deepEqual(page.asked, [QUESTION]);
});

test("other words than those shown at the box are not sent, also after the visitor agreed once", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.type(QUESTION);
  await page.ask(QUESTION);
  await page.type("is there a lift?");
  await page.ask("is there a cellar?");
  assert.deepEqual(page.asked, [QUESTION]);
  await page.ask("is there a cellar?");
  assert.deepEqual(page.asked, [QUESTION, "is there a cellar?"]);
});

test("a pasted question says so at once, and one press sends it", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  Object.assign(page.byId("q"), { value: "" });
  await page.paste(QUESTION);
  assert.equal(page.byId("go").textContent, ASK);
  await page.ask(QUESTION);
  assert.deepEqual(page.asked, [QUESTION]);
});

test("at the bottom box the icon button shows the words and is named by them, and goes back", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.press("list");
  await page.type(QUESTION);
  assert.equal(page.byId("go").innerHTML, ASK);
  assert.equal(page.byId("go").getAttribute("aria-label"), ASK);
  await page.type("");
  assert.equal(page.byId("go").getAttribute("aria-label"), "Send");
  assert.match(page.byId("go").innerHTML, /<svg/);
  assert.equal(page.atBox(), "");
});

test("a question the page answers by code stays in code and costs no model call", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.ask("Can I bring my cat?");
  assert.equal(page.atBox(), "");
  assert.match(page.html(), /One question for all flats/);
  await page.type(QUESTION);
  await page.ask(QUESTION);
  await page.ask("Can I bring my cat?");
  assert.deepEqual(page.asked, [QUESTION], "also after the visitor agreed to the free assistant");
});

test("an address, and words that ask nothing, are offered to no model", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  // changed by the plan of 2026-12-25, part A: every text of two words or more is offered, one word still is not
  await page.ask("hello there");
  assert.equal(page.atBox(), FREE_OFFER);
  await page.ask("hello");
  assert.equal(page.atBox(), "");
  await page.ask("Turmstr. 21, 10559 Berlin");
  assert.equal(page.atBox(), "");
  assert.deepEqual(page.boots, []);
});

test("changing the box takes the line and the label back", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.type(QUESTION);
  await page.type("Which");
  assert.equal(page.atBox(), "");
  assert.equal(page.byId("go").textContent, "Search");
  await page.ask("Which");
  assert.deepEqual(page.asked, []);
});

test("with a stored key the question goes straight to the assistant", { timeout: 5000 }, async (t) => {
  const page = await visit(t, { stored: true });
  await page.type(QUESTION);
  assert.equal(page.atBox(), "");
  assert.equal(page.byId("go").textContent, "Search");
  await page.ask(QUESTION);
  assert.equal(page.atBox(), "");
  assert.deepEqual(page.asked, [QUESTION]);
});

test("the offer has a place at both question boxes", () => {
  for (const box of [START_BOX, DOCK_BOX]) assert.equal(box.match(/id="free-ask"/g)?.length, 1);
  assert.ok(START_BOX.indexOf("free-ask") > START_BOX.indexOf("</form>"), "under the box of the start screen");
  assert.ok(DOCK_BOX.indexOf("free-ask") < DOCK_BOX.indexOf("<form"), "above the box at the bottom");
  assert.equal(startView(createState()).match(/id="free-ask"/g).length, 1);
});

// ---- the free assistant is used up ----
// changed by the plan of 2026-12-25, free model budget: 429 (used up) stands in the answer panel now (flows/budget.test.mjs); any other refusal still stands at the box
const USED_UP = { status: 502, sentence: SENTENCE };
const refusedVisit = async (t, refusal = USED_UP, question = QUESTION) => {
  const page = await visit(t, { refusal });
  await page.type(question);
  await page.ask(question);
  return page;
};

// BH-019
test("a relay refusal stands at the box as written, with a key field that carries the check's marks", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t);
  const said = page.atBox();
  assert.ok(said.includes(SENTENCE), said);
  assert.match(said, /<input\b(?=[^>]*id="free-key")(?=[^>]*type="password")(?=[^>]*data-agent-check="key")[^>]*>/);
  assert.match(said, /<button\b[^>]*data-agent-check="key-save"/);
  assert.doesNotMatch(said, /\brequired\b/);
  assert.equal(said.match(/Everything that needs no AI still works\./g).length, 1);
});

// BH-019
test("any plain-text refusal of the relay shows the key field, its words read as text and never as markup", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t, { status: 502, sentence: "<b>No answer</b> from the model." });
  assert.match(page.atBox(), /No answer.{0,20}from the model\./);
  assert.doesNotMatch(page.atBox(), /<b>/);
  assert.match(page.atBox(), /data-agent-check="key"/);
});

// BH-019
test("after a refusal, what works without AI keeps working", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t);
  await page.ask("Can I bring my cat?");
  assert.match(page.html(), /One question for all flats/);
  assert.equal(page.atBox(), "");
});

// BH-019
test("the refusal stays at the box when the screen is drawn anew", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t);
  page.byId("free-ask").innerHTML = "";
  await page.press("list");
  assert.ok(page.atBox().includes(SENTENCE));
});

// BH-019
test("a key saved at the refusal is used, and the refused question is back in the box", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t);
  page.byId("free-key").value = KEY;
  await page.fire("submit", page.byId("free-key-form"));
  assert.equal(page.boots.at(-1)[1].byokKey, KEY);
  assert.equal(page.atBox(), "");
  assert.equal(page.byId("q").value, QUESTION);
});

test("a provider's error on the visitor's own key brings no second key field", { timeout: 5000 }, async (t) => {
  const page = await visit(t, { stored: true, refusal: { status: 401, sentence: "Bad key.", responseText: "{}" } });
  await page.ask(QUESTION);
  assert.equal(page.atBox(), "");
});

// ---- where the text goes ----
test("where the visitor decides, the page says what goes where, what is kept, and what a key changes", () => {
  const said = words(FREE_OFFER);
  for (const must of [/your question/i, /facts of the flats on this page/, /free AI model on Cloudflare/, /Flatwing's relay/, /[Nn]othing is stored there except a count per day/, /your own key.*(that|the) key's provider/]) assert.match(said, must);
});

test("the line under the own key says where the text goes with a key and without one", () => {
  const said = words(/<details id="more">([^]*?)<[/]details>/.exec(startView(createState()))[1]);
  for (const must of [/facts of (your|the) flats/, /company the key is from/, /free AI model on Cloudflare/, /Flatwing's relay/, /nothing is stored except a count per day/]) assert.match(said, must);
});

test("the field at a refusal says where the text goes with that key", () => {
  assert.match(words(refusedView("Used up.")), /facts of your flats go to the company the key is from/);
});

// ---- the visitor's own model ----
const save = async (page, key, model) => {
  page.byId("ai-key").value = key;
  page.byId("ai-model").value = model;
  await page.fire("submit", page.byId("key-form"));
};

test("an optional model field stands next to each key field", () => {
  for (const [html, id] of [[startView(createState()), "ai-model"], [refusedView("Used up."), "free-model"]]) {
    const field = new RegExp(`<input\\b[^>]*id="${id}"[^>]*>`).exec(html)?.[0];
    assert.match(field ?? "", /placeholder="Model name \(optional\)"/, id);
    assert.doesNotMatch(field, /required|data-agent-check|type="password"/);
    assert.match(html, new RegExp(`<label[^>]*for="${id}"`));
  }
});

test("a chosen model is kept with the key and is the one the runtime gets", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await save(page, KEY, "  my/chosen-model ");
  assert.equal(page.boots.at(-1)[1].model, "my/chosen-model");
  assert.equal(page.kept()["nsweb-byok-model"], "my/chosen-model");
  assert.equal(page.byId("ai-model").value, "");
});

test("an empty model field sends the provider's default", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await save(page, KEY, "");
  assert.equal(page.boots.at(-1)[1].model, "a-default-model");
});

test("a key the page does not recognise stays refused, also with a model", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await save(page, "zz_unknown", "my/chosen-model");
  assert.deepEqual(page.boots, []);
  assert.deepEqual(page.kept(), {});
});

test("the model field at a refusal is used too", { timeout: 5000 }, async (t) => {
  const page = await refusedVisit(t);
  page.byId("free-key").value = KEY;
  page.byId("free-model").value = "my/chosen-model";
  await page.fire("submit", page.byId("free-key-form"));
  assert.equal(page.boots.at(-1)[1].model, "my/chosen-model");
});

// ---- the official check's path ----
/** The stand-in chat calls the relay as the kit does: the manifest's address and the guide's instructions. */
const relayStandIn = (status, sentence) => {
  const calls = [];
  const guide = JSON.parse(read("flatwing.network.json")).tools.find((tool) => tool.name === "flatwing_guide");
  const relay = (question, trace) => {
    const body = { messages: [{ role: "system", content: guide.instructions }, { role: "user", content: question }] };
    calls.push({ url: `${JSON.parse(read("agent-manifest.json")).llm_router.base_url}/chat/completions`, body });
    if (status !== 200) trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", status: "error", error: sentence, httpStatus: status } }));
  };
  return { calls, relay, instructions: guide.instructions };
};

/** As the check types (page_driver.mjs, typeInto): a click in the marked box, then the text put in, which fires "input". */
const checkPath = async (page, message) => {
  assert.equal(page.byId("q").getAttribute("data-agent-check"), "input");
  assert.equal(page.byId("go").getAttribute("data-agent-check"), "send");
  await page.fire("pointerdown", page.byId("q"));
  await page.fire("click", page.byId("q"));
  await page.type(message);
  // One press of the marked send control, which submits the form of the box.
  await page.fire("submit", page.byId("ask-bar"));
};

test("the official check's path: its message typed, one press, one request to the relay with the guide's instructions", { timeout: 5000 }, async (t) => {
  const stand = relayStandIn(200);
  const page = await visit(t, { relay: stand.relay });
  assert.doesNotMatch(/<button[^>]*id="go"[^>]*>/.exec(START_BOX)[0], /type=/, "a press of it submits the box");
  await checkPath(page, CHECK_MESSAGE);
  assert.equal(stand.calls.length, 1);
  assert.equal(stand.calls[0].url, `${RELAY}/v1/chat/completions`);
  assert.deepEqual(stand.calls[0].body.messages, [{ role: "system", content: stand.instructions }, { role: "user", content: CHECK_MESSAGE }]);
  assert.ok(stand.instructions.length > 0);
});

// BH-019
test("on the check's path a relay that is used up shows its sentence and the key field", { timeout: 5000 }, async (t) => {
  const stand = relayStandIn(429, SENTENCE);
  const page = await visit(t, { relay: stand.relay });
  const made = [], create = document.createElement;
  document.createElement = (tag) => (made.push(create(tag)), made.at(-1));
  await checkPath(page, CHECK_MESSAGE);
  assert.equal(stand.calls.length, 1);
  // changed by the plan of 2026-12-25, free model budget: the page's own sentence stands in the answer panel, not the relay's at the box
  const said = made.filter((one) => one.className === "ai-one").at(-1).innerHTML;
  assert.ok(said.includes("Today's free questions are used up."), said);
  assert.match(said, /data-agent-check="key"/);
});

test("the check's second message goes too, and a few words that ask nothing still do not", { timeout: 5000 }, async (t) => {
  const page = await visit(t);
  await page.type("Please go ahead and finish the task now.");
  assert.equal(page.atBox(), FREE_OFFER);
  // changed by the plan of 2026-12-25, part A: two words go to the assistant too
  await page.type("Thank you.");
  assert.equal(page.atBox(), FREE_OFFER);
  await page.type("Thanks.");
  assert.equal(page.atBox(), "");
});
