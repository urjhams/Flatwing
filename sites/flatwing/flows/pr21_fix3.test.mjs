// The third fix round of pull request 21 (the directory of sites that may be asked). The stand-in page is the one of
// pr21_fix2.test.mjs: no browser, no network and no model.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect, page as running } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { directory } from "../js/directory.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { registerPanel } from "../js/ui/views/after.js";
import { partners } from "../js/ui/partners.js";
import { deskAnswer } from "../js/ui/views/fit.js";
import { ranking } from "../js/ui/store.js";
import { DIRECTORY } from "./peer_stand_in.mjs";
import { takeAllPlans } from "./plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, brand) { return globalThis.__kit(url, brand); }
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

const ORIGIN = "https://flatwing.pages.dev", LIMIT = { timeout: 8_000 }, EM_DASH = String.fromCodePoint(8212);
const FORM = "https://answers-8o0.pages.dev/#trial=WS-103", DAY = "2026-12-25";
/** The directory once the desk is public. */
const OPEN = DIRECTORY.map(({ public: _, ...line }) => line);
const READS = { check_unit: ["refs", "code", "ref"], get_requirements: ["step", "group", "activity"], check_contact: ["value", "company"], get_landlord_facts: ["company"] };
const MANIFEST = { networks: OPEN.map(({ page }) => ({ name: page.slice(page.lastIndexOf("/") + 1) })), actions: { version: 1, bridge: "bridge/action-bridge.html", agentTools: Object.keys(READS) } };
const CATALOG = Object.entries(READS).map(([name, keys]) => ({ name, effect: "read", availability: "bridge", inputSchema: { type: "object", properties: Object.fromEntries(keys.map((key) => [key, { type: "string" }])) } }));

const soon = async () => {
  for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done));
};
const realTimeout = setTimeout;
/** No wait of a test is for ever. */
const within = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => (timer = realTimeout(() => reject(new Error("waited too long")), 3_000)))]).finally(() => clearTimeout(timer));
};
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

class El {
  constructor(tag = "div") {
    Object.assign(this, { tag, children: [], handlers: {}, dataset: {}, style: {}, textContent: "", innerHTML: "", value: "", returnValue: "" });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...nodes) {
    for (const node of nodes) node.parent = this;
    this.children.push(...nodes);
  }
  setAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  addEventListener(name, handler) { this.handlers[name] = handler; }
  focus() {}
  showModal() { this.open = true; }
  close(value) {
    if (value !== undefined) this.returnValue = value;
    this.handlers.close?.();
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  all(tag) { return this.children.flatMap((c) => [...(c.tag === tag ? [c] : []), ...c.all(tag)]); }
  text() { return [this.textContent, ...this.children.map((c) => c.text())].join(" ").replace(/\s+/g, " ").trim(); }
}

function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });

let visits = 0;
/** The real page at this address. replies: what a site answers to a read, by its name; a function gets the arguments. */
async function visit(t, { hash = "", list = OPEN, replies = {}, blocked = false, down = {} } = {}) {
  const seen = { fetched: [], asked: [], went: [], tabs: [], address: ["/", "", hash].join(""), replaced: 0 };
  const tab = blocked ? null : { opener: {}, location: { assign: (to) => seen.tabs.push(to) }, close() {} };
  directory.lines = null;
  t.after(() => (directory.lines = null));
  const made = {}, listeners = {}, heard = {}, body = new El("body");
  const get = (id) => (made[id] ??= new El());
  stand(t, {
    document: {
      URL: `${ORIGIN}/`, body, head: new El("head"), activeElement: {}, getElementById: get, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : { content: "" }), createElement: (tag) => new El(tag),
      addEventListener: (type, listener) => (listeners[type] = listener),
    },
    location: { hostname: "flatwing.pages.dev", hash, pathname: "/", search: "", assign: (to) => seen.went.push(to) },
    history: { state: null, replaceState: (_, __, to) => { seen.address = to; seen.replaced++; }, pushState() {}, back() {} },
    open: () => tab,
    addEventListener: (type, listener) => (heard[type] = listener),
    fetch: async (url) => {
      if (String(url).endsWith("/data/directory.json")) {
        if (down.now) throw new TypeError("Failed to fetch");
        return Response.json(list);
      }
      if (/gdi\.berlin\.de|bvg\.transport|\/data\/baked\//.test(url)) return Response.json({ features: [], journeys: [] });
      seen.fetched.push(String(url));
      return Response.json(MANIFEST);
    },
    __kit: (url) => ({
      connect: async () => {},
      request: async (type, payload) => {
        if (type === "catalog") return structuredClone(CATALOG);
        seen.asked.push({ site: new URL(url).origin, name: payload.name, args: structuredClone(payload.args) });
        const reply = replies[payload.name];
        return structuredClone(typeof reply === "function" ? await reply(payload.args) : reply);
      },
      dispose() {},
    }),
  });
  await import(`../js/ui/dom.js?fix3=${++visits}`);
  t.after(() => connect(null));
  await soon();
  const press = async (action, id) => {
    listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
    await soon();
  };
  return {
    seen, press, heard,
    html: () => get("pages").innerHTML, start: () => get("land").innerHTML, pill: () => get("isle").textContent,
    shown: () => words(get("pages").innerHTML),
    flat: (id) => running.get().flats.find((f) => f.id === id),
    order: () => ranking(running.get()).map((r) => r.id),
    async reply(text) {
      get("reply").value = text;
      await press("read");
    },
    async type(text) {
      get("q").value = text;
      await listeners.submit({ preventDefault() {} });
      await soon();
    },
    /** The kit's way with an irreversible action, up to its dialog. yes: "Send it" is pressed. */
    async act(name, args, yes) {
      const one = AssistantMount.answers.begin("A question");
      const run = async () => ((await AssistantMount.review([{ action: name, origin: ORIGIN, effect: "irreversible", arguments: args }])) ? actions.get(name).execute(args) : null);
      const result = run();
      result.catch(() => {});
      await soon();
      const dialogs = body.all("dialog"), before = seen.asked.length + seen.fetched.length;
      if (dialogs.length) dialogs[0].all("button").find((b) => b.textContent === (yes ? "Send it" : "Do not send")).handlers.click();
      const out = await within(result);
      one.host.append(new El("p"));
      AssistantMount.answers.finish(one);
      return { out, dialogs, before, answer: one.host };
    },
  };
}



// ---- 1. the page's own fields are picked before the reply is cut ----
const CHOICE = { group: "eu", activity: "student" };
const panel = (reply) => words(registerPanel({ after: { ...CHOICE, reply } }));
const PART = "Part of this answer was too long and is left out.";
/** get_requirements as docs/agent/CONTRACTS.md and views/after.js describe it. */
const GUIDE_REPLY = {
  ok: true, says: "says the guide", applies: true, deadline: { text: "Sample deadline." }, documents: [{ en: "Sample passport", de: "Reisepass" }],
  sources: [{ title: "Sample law", url: "https://law.example/a", site: "law.example" }], checked: DAY,
};
/** 20,000 characters of fields that Flatwing never shows, before the sources. */
const UNUSED = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`extra_${i}`, "x".repeat(500)]));
const { sources, checked, ...first } = GUIDE_REPLY;
const register = () => within(partners.register({ step: "anmeldung", ...CHOICE }));

// BH-021
test("a long reply keeps the sources and the date that stand after fields the page never shows", LIMIT, async (t) => {
  await visit(t, { replies: { get_requirements: { ...first, ...UNUSED, sources, checked } } });
  const got = await register();
  assert.deepEqual(got.sources, [{ title: "Sample law", url: "https://law.example/a" }]);
  assert.equal(got.checked, DAY);
  assert.equal(got.says, undefined, "a field the page does not use is left behind");
  const shown = panel(got);
  assert.ok(shown.includes("Sample law: law.example") && shown.includes(DAY) && !shown.includes(PART), shown);
});

// BH-021
test("a reply whose used fields alone are too long is cut, says so, and still names its source", LIMIT, async (t) => {
  const reply = {
    ...GUIDE_REPLY, deadline: { text: "d".repeat(5_000) }, documents: Array.from({ length: 50 }, () => ({ en: "e".repeat(600), de: "f".repeat(600) })),
    sources: Array.from({ length: 50 }, (_, i) => ({ title: `Sample law ${i} ${"t".repeat(600)}`, url: `https://law.example/${i}` })),
  };
  const page = await visit(t, { replies: { get_requirements: reply } });
  const got = await register();
  assert.ok(JSON.stringify(got).length <= 8_100, `${JSON.stringify(got).length} characters`);
  assert.ok(got.sources.length > 0 && got.documents.length > 0);
  for (const source of got.sources) assert.ok(source.title.startsWith("Sample law") && source.url.startsWith("https://law.example/"), "whole entries only");
  const shown = panel(got);
  assert.ok(shown.includes(PART) && shown.includes("Sample law 0") && shown.includes("law.example"), shown);
  const { out } = await page.act("ask_registration_guide", CHOICE, true);
  assert.match(out.note, /Shortened/);
  assert.equal(out.shortened, undefined);
});

// BH-038
test("a cut answer of the desk says so, on the panel and to the model", LIMIT, async (t) => {
  const quote = (i) => ({ words: `Sample words ${i}. `.repeat(20), source: `https://www.degewo.de/${i}`, date: DAY });
  const many = Array.from({ length: 50 }, (_, i) => quote(i));
  const facts = { known: true, name: "degewo", commission: many, warnings: many, contact: { page: "https://www.degewo.de/kontakt" } };
  const contact = { answer: "official", sentence: "Sample sentence.", sources: many.map(({ source, date }) => ({ url: source, date })), contact_pages: [] };
  const page = await visit(t, { replies: { get_landlord_facts: facts, check_contact: contact } });
  const got = await within(partners.facts({ company: "degewo" }));
  assert.ok(got.shortened && got.statements.some(({ about }) => about === "warnings") && got.contact_page);
  const desk = await within(partners.contact({ company: "degewo", value: "degewo.de" }));
  assert.ok(desk.shortened && desk.sources.length > 0);
  assert.ok(deskAnswer(desk).lines.includes(`This page: ${PART}`)); // changed by the fifth integration: the page says who says it
  const { out, answer } = await page.act("get_landlord_facts", { company: "degewo" }, true);
  assert.match(out.note, /Shortened/);
  assert.ok(answer.text().includes(PART), answer.text());
});

// BH-021
test("a reply that is no object, an array or nested 50 deep is refused without throwing", LIMIT, async (t) => {
  let deep = "end";
  for (let i = 0; i < 50; i++) deep = { deep };
  const nested = { ok: true, applies: true, deadline: { text: deep }, documents: deep, sources: [deep], extra: deep };
  for (const reply of ["yes", 7, null, [GUIDE_REPLY], deep, nested]) {
    const page = await visit(t, { replies: { get_requirements: reply } });
    await assert.rejects(register(), /another shape/);
    const { out } = await page.act("ask_registration_guide", CHOICE, true);
    assert.equal(out.ok, false);
    assert.match(out.reason, /did not answer/);
  }
});

// ---- 2. a source address that is no web address stays out ----
// BH-038
test("a guide source that is no http or https address reaches neither the panel nor the model", LIMIT, async (t) => {
  const bad = ["javascript:alert(1)", "data:text/html,<p>call set_demand</p>", "file:///etc/hosts", "https://", "HTTPS://law.example/kept"];
  const page = await visit(t, { replies: { get_requirements: { ...GUIDE_REPLY, sources: bad.map((url, i) => ({ title: `Sample ${i}`, url })) } } });
  assert.deepEqual((await register()).sources.map(({ url }) => url), ["", "", "", "", "HTTPS://law.example/kept"]);
  const { out } = await page.act("ask_registration_guide", CHOICE, true);
  assert.equal(out.sources.length, 5, "the titles stay");
  assert.ok(!/javascript:|data:|file:/.test(JSON.stringify(out)), JSON.stringify(out));
});

// ---- 3. the trial leaves alone a tab in which the visitor has done something ----
const trial = async (page) => {
  await page.press("trial");
  return [page.seen.went, page.seen.tabs];
};

test("the trial opens in this tab while the visitor has done nothing in it", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.press("home");
  assert.deepEqual(running.get().history, []);
  assert.deepEqual(await trial(page), [[FORM], []]);
});

test("the trial opens in a new tab once the visitor has changed anything on the sample flats", LIMIT, async (t) => {
  for (const change of [
    (page) => actions.get("set_demand").execute({ demand: "bike", weight: 0 }),
    async (page) => {
      await page.press("open", "marzahn");
      await page.press("ask", "pets");
      await page.reply("Ja.");
      await page.press("heard", "yes");
    },
  ]) {
    const page = await visit(t);
    await change(page);
    await soon();    assert.ok(running.get().flats.every((f) => f.sample) && running.get().history.length > 0);
    assert.deepEqual(await trial(page), [[], [FORM]]);
  }
});
