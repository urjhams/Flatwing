// The first fix round of pull request 21 (the directory of sites that may be asked). The real js/ui/dom.js runs on a
// stand-in document, as in plan_b_wave2.test.mjs: no browser, no network and no model.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect, page as running } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { directory, faultOf, readDirectory } from "../js/directory.js";
import { climb, NEEDS_CONNECTION, NOT_LISTED } from "../js/ladder.js";
import { settle } from "../js/settle.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { registerPanel } from "../js/ui/views/after.js";
import { ranking } from "../js/ui/store.js";
import { DIRECTORY } from "./peer_stand_in.mjs";
import { takeAllPlans } from "./plans_taken.mjs";
import { seeing } from "./see_flat.mjs";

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
const TRIAL = "trial card, not a real owner", CODE = "FW-7K2M", DAY = "2026-12-25";
const FORM = "https://answers-8o0.pages.dev/#trial=WS-103";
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
async function visit(t, { hash = "", list = OPEN, replies = {}, blocked = false } = {}) {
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
      if (String(url).endsWith("/data/directory.json")) return Response.json(list);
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
  await import(`../js/ui/dom.js?pr21=${++visits}`);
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
      await seeing(async () => { await listeners.submit({ preventDefault() {} }); await soon(); });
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


// ---- 1. "not on our checked list" is said only of a company that no listed owner matches ----
const PORTAL = "https://www.portal.example/expose/1";
const listing = (company, more) => [`Anbieter: ${company}`, more, "Karl-Marx-Allee 90, 10243 Berlin", "Kaltmiete: 700 €", "60 m²", PORTAL].join("\n");

async function asked(t, text, fact) {
  const page = await visit(t);
  await page.type(text);
  await page.press("open", "added-1");
  await page.press("ask", fact);
  assert.ok(page.shown().includes("portal.example: address from the listing, not checked. Flatwing does not ask it or open it."), page.shown());
  return page;
}

// BH-010
test("a listed company with a known answer is not called unlisted", LIMIT, async (t) => {
  const page = await asked(t, listing("Lindenhof Homes", "Wohnung WS-101"), "pets");
  await page.reply("Ja");
  await page.press("heard", "yes");
  await page.press("shut");
  await page.press("ask", "pets");
  assert.ok(page.flat("added-1").got.pets, "the answer is known");
  assert.equal(running.get().card.consent, null, "nothing is left to ask");
  assert.ok(!page.shown().includes(NOT_LISTED), page.shown());
});

// BH-010
test("a listed company with a flat that has no number is not called unlisted", LIMIT, async (t) => {
  const page = await asked(t, listing("Lindenhof Homes", "Schöne Wohnung"), "side");
  assert.equal(page.flat("added-1").ref, undefined);
  assert.equal(running.get().card.consent, null);
  assert.ok(!page.shown().includes(NOT_LISTED), page.shown());
});

// BH-010
test("a company that no listed owner matches is still called unlisted beside its link", LIMIT, async (t) => {
  const page = await asked(t, listing("Ahornhof Immobilien GmbH", "Wohnung AH-301"), "side");
  assert.ok(page.shown().includes(NOT_LISTED), page.shown());
});

// BH-010
test("a listed company beside a foreign link is asked, and the link alone is called not checked", LIMIT, async (t) => {
  const page = await asked(t, listing("Lindenhof Homes", "Wohnung WS-101"), "side");
  assert.ok(page.html().includes('data-action="send"'), page.shown());
  assert.ok(!page.shown().includes(NOT_LISTED), page.shown());
});

// BH-010
test("climb() says unlisted only when no listed owner matches", async () => {
  const owners = DIRECTORY, look = (text, flat = {}) => climb({ id: "x", ...flat }, "pets", { listing: text, owners });
  assert.equal((await look(`Anbieter: Lindenhof Homes\n${PORTAL}`)).unlisted, undefined);
  assert.equal((await look(`Anbieter: Ahornhof GmbH`)).unlisted, true);
  assert.equal((await look(PORTAL)).unlisted, undefined);
  assert.equal((await look("Schöne Wohnung")).unlisted, undefined);
});

// ---- 2. a source shows where it leads, and a card says only what is true ----
// BH-021
test("the guide panel shows the host beside each source's title, whatever title that site chose", () => {
  const sources = [{ title: "Federal law (official)", url: "https://elsewhere.example/anmeldung" }, { title: "Broken", url: "https://" }, { title: "No link", url: "javascript:alert(1)" }];
  const html = registerPanel({ after: { group: "eu", activity: "student", reply: { applies: false, why_not: "Sample reason.", sources } } });
  assert.ok(html.includes('<a href="https://elsewhere.example/anmeldung" target="_blank" rel="noopener noreferrer">Federal law (official): elsewhere.example</a>'), html);
  assert.ok(html.includes("<li>Broken</li>") && html.includes("<li>No link</li>"), html);
});

// BH-038: the model can take the address from a listing or a reply, so the card does not say who typed it.
test("the desk's consent card says that the address shown above is sent", LIMIT, async (t) => {
  const page = await visit(t);
  const { dialogs } = await page.act("check_landlord_contact", { company: "degewo", value: "degewo.de" }, false);
  const card = dialogs[0].text();
  assert.match(card, /degewo: degewo\.de.*Sent: the company name and the address shown above\. Not your flats\. Nobody opens the address\./);
});

// ---- 3. offline, the trust of a trial card and the limits of the directory ----
// BH-016
test("offline, the desk's button and the assistant's actions say that asking needs a connection, and nothing goes out", LIMIT, async (t) => {
  const page = await visit(t);
  await page.type("degewo, Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\n60 m²\nKontakt: https://degewo-mieten.example/kontakt");
  await page.press("offer", "genuine");
  await page.press("desk", "0");
  stand(t, { navigator: { onLine: false } });
  const before = page.seen.fetched.length;
  await page.press("desk-send");
  assert.ok(page.shown().includes(NEEDS_CONNECTION), page.shown());
  for (const [name, args] of [["check_landlord_contact", { company: "degewo", value: "degewo.de" }], ["get_landlord_facts", { company: "degewo" }]]) {
    const { out } = await page.act(name, args, true);
    assert.deepEqual(out, { ok: false, reason: NEEDS_CONNECTION }, name);
  }
  assert.deepEqual([page.seen.fetched.length, page.seen.asked], [before, []]);
});

const heard = (source, value) => ({ flat: "k", fact: "pets", value, source, by: source, date: DAY });
const held = (...answers) => answers.reduce((state, answer) => settle(state, answer), { flats: [{ id: "k", open: [], facts: {} }] }).flats[0];

// BH-012: CONTRACTS, a trial card ranks below every real answer and above the words of a listing.
test("a trial card takes the place of a listing's words, and a listing's words never take its place", () => {
  const after = held(heard("listing", "yes"), heard("trial", "no"));
  assert.deepEqual([after.got.pets.source, after.got.pets.value, after.apart], ["trial", "no", undefined]);
  const back = held(heard("trial", "no"), heard("listing", "yes"));
  assert.deepEqual([back.got.pets.source, back.got.pets.value, back.apart.map((a) => a.source)], ["trial", "no", ["listing"]]);
});

const LINE = DIRECTORY[0];

// BH-038
test("a text of the directory has at most 120 characters: a line with 121 is refused", () => {
  for (const key of ["name", "source", "checked_by"]) {
    assert.equal(faultOf({ ...LINE, [key]: "x".repeat(120) }), null, key);
    assert.match(faultOf({ ...LINE, [key]: "x".repeat(121) }) ?? "", new RegExp(`"${key}" must be a text of at most 120 characters`), key);
  }
  assert.deepEqual(readDirectory([{ ...LINE, source: "x".repeat(121) }]).lines, []);
});

// BH-013, BH-038
test("the read of the directory is given up after 10 seconds", LIMIT, async (t) => {
  directory.lines = null;
  t.after(() => (directory.lines = null));
  const limit = t.mock.method(AbortSignal, "timeout", () => new AbortController().signal);
  let signal;
  stand(t, { fetch: async (_, options) => ((signal = options?.signal), Response.json([LINE])) });
  assert.equal((await within(directory.list())).length, 1);
  assert.deepEqual(limit.mock.calls.map((call) => call.arguments), [[10_000]]);
  assert.equal(signal, limit.mock.calls[0].result);
});
