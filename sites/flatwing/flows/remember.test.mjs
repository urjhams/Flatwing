// "Remember and continue" (the plan of 2026-12-25): what a reload keeps, the question whether to keep it on this device, the
// questions that are still open, figures older than 30 days, "Forget everything on this device", and a browser that keeps
// nothing. The real js/ui/dom.js runs on a stand-in document, a stand-in storage and recorded answers of the city: no
// browser, no network and no model. The model's runtime is a stand-in that fails the test when it is loaded.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { connect, page as running } from "../agents/page_link.js";
import { directory, readDirectory } from "../js/directory.js";
import { clear, DEVICE, FORGET, load, noteSpent, read, save, spentDay, TAB, write } from "../js/keep.js";
import { sunOf } from "../js/sun.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { takePlan } from "../js/ui/plan.js";
import { again, cardsFor, checkable, isOld, putTo, restored, stillOpen, unread, wayOf, whatIsNew, whatMoved } from "../js/ui/remember.js";
import { createState, ranking, withQuestions } from "../js/ui/store.js";
import { longDay } from "../js/ui/views/keep.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { readCase } from "../tests/noise_sun.mjs";
import { DIRECTORY } from "./peer_stand_in.mjs";
import { tileWords } from "../js/ui/views/city.js";
import { seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

/** A question put to the owner by message, so that it waits for a reply. Where the copy button is gone (BH-274), the
 *  same entry is made as the button made it. */
async function waits(page) {
  if (page.html().includes('data-action="copy"')) return page.press("copy");
  const state = running.get();
  running.update(putTo(state, [state.at], state.card.fact, { kind: "message" }));
  await soon();
}

const LIMIT = { timeout: 20_000 }, EM_DASH = String.fromCodePoint(8212);
let modelCalls = 0;
globalThis.__noModel = () => { modelCalls++; throw new Error("no model may be called here"); };
registerHooks({
  resolve: (specifier, context, next) => (/runtime\/(?:index|ui)\.js$/.test(specifier)
    ? { url: "data:text/javascript,export const boot = () => globalThis.__noModel(); export const providerForApiKey = () => ({ router: 'https://router.example/v1', model: 'a-model' });", shortCircuit: true } : next(specifier, context)),
});

const realImmediate = setImmediate;
const soon = async (times = 40) => { for (let i = 0; i < times; i++) await new Promise((done) => realImmediate(done)); };
/** No wait of a test is for ever: 3 s of the real clock. */
async function until(condition, what) {
  let late = false;
  const timer = realTimeout(() => { late = true; }, 3000);
  try {
    while (!condition()) {
      assert.ok(!late, "waited too long: " + what);
      await new Promise((done) => realImmediate(done));
    }
  } finally {
    clearTimeout(timer);
  }
}
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** A browser's storage: what is in it lives in the map, which a reload of the page keeps. */
const store = (map, { readFails = false, writeFails = false } = {}) => ({
  get length() { return map.size; },
  key: (i) => [...map.keys()][i] ?? null,
  getItem: (k) => { if (readFails) throw new Error("SecurityError"); return map.get(k) ?? null; },
  setItem: (k, v) => { if (writeFails) throw new Error("QuotaExceededError"); map.set(k, String(v)); },
  removeItem: (k) => void map.delete(k),
});
/** The browser's Cache API, as js/world/kept.js uses it. */
function cacheStore(rooms = new Map()) {
  return {
    rooms,
    has: async (name) => rooms.has(name),
    delete: async (name) => rooms.delete(name),
    open: async (name) => {
      if (!rooms.has(name)) rooms.set(name, new Map());
      const room = rooms.get(name);
      return {
        match: async (key) => room.get(String(key))?.clone(), put: async (key, reply) => void room.set(String(key), reply),
        keys: async () => [...room.keys()], delete: async (key) => room.delete(String(key)),
      };
    },
  };
}

class El {
  constructor(tag = "div") {
    Object.assign(this, { tag, children: [], dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  appendChild(node) { this.children.push(node); }
  setAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  addEventListener() {}
  closest() { return null; }
  scrollIntoView() {}
  focus() {}
  click() {}
  remove() {}
}

const KARL = "Karl-Marx-Allee 90", LEIPZIGER = "Leipziger Straße 47";
const HOUSES = { 90: ["Karl-Marx-Allee", "10243", "Friedrichshain", "karl_marx_allee_90"], 47: ["Leipziger Straße", "10117", "Mitte", "leipziger_strasse_47"] };
const CASES = Object.fromEntries(Object.entries(HOUSES).map(([number, [, , , name]]) => [number, readCase(name)]));
const ownFile = (url) => JSON.parse(readFileSync(new URL(url), "utf8"));
/** The city, the timetable and the page's own files. minutes: the way to Alexanderplatz. down: the hosts that do not answer. */
function answerTo(address, { minutes = 13, down = () => false }) {
  const url = decodeURIComponent(address);
  if (down(url)) throw new Error("down");
  if (url.endsWith("/data/directory.json")) return DIRECTORY;
  if (url.startsWith("file:")) return ownFile(address);
  if (url.includes("/journeys?")) return { journeys: [{ legs: [{ plannedDeparture: "2026-12-29T08:30:00+01:00", plannedArrival: new Date(Date.parse("2026-12-29T08:30:00+01:00") + minutes * 60_000).toISOString(), line: { name: "U5", product: "subway" } }] }] };
  if (url.includes("/locations/nearby")) return [];
  if (url.includes("adressen_berlin")) {
    const number = /hnr=(\d+)/.exec(url)?.[1], house = HOUSES[number];
    if (!house) return { features: [] };
    return { features: [{ properties: { adressid: "a" + number, str_name: house[0], hnr: Number(number), hnr_zusatz: "", plz: house[1], ort_name: house[2], bez_name: "Mitte", plr_nr: "01100101" }, geometry: { coordinates: url.includes("EPSG:4326") ? [13.44, 52.51] : CASES[number].at } }] };
  }
  const [east] = /POINT\((\d+)/.exec(url)?.slice(1).map(Number) ?? [0];
  const one = Object.values(CASES).find(({ at }) => Math.abs(at[0] - east) < 5)?.answers ?? {};
  return { features: one[url.includes("dc_sonstigestr2022") ? "roads" : /typeNames=[^&:]+:([^&]+)/.exec(url)?.[1]] ?? [] };
}

function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

/** What outlives a reload: the two storages and the kept houses. A new tab has a new "tab". */
const device = () => ({ tab: new Map(), device: new Map(), caches: cacheStore() });
let visits = 0;
/**
 * Opens the page. on: device(), the same one again is a reload. ask, card: what a company's site and the answers site say.
 * storage: how the two storages fail. more: other globals.
 */
async function visit(t, on = device(), { ask = async () => [], card = async () => ({ known: false }), storage = {}, city = {}, more = {} } = {}) {
  const seen = { fetched: [], asked: [], cards: [], copied: [], city };
  const made = {}, listeners = {}, heard = {};
  const get = (id) => (made[id] ??= new El());
  directory.lines = null;
  AssistantMount.keyed = false;
  AssistantMount.booting = null;
  stand(t, {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: new El("body"), head: new El("head"), activeElement: null, getElementById: get, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new El()), createElement: (tag) => new El(tag),
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    },
    location: { hostname: "flatwing.example", hash: "", pathname: "/", search: "" },
    history: { state: null, replaceState() {}, pushState() {}, back() {} },
    addEventListener: (type, listener) => (heard[type] ??= []).push(listener),
    navigator: { onLine: true, clipboard: { writeText: async (text) => void seen.copied.push(text), readText: async () => "" } },
    fetch: async (url) => {
      seen.fetched.push(String(url));
      const body = answerTo(String(url), seen.city);
      return { ok: true, status: 200, json: async () => structuredClone(body) };
    },
    sessionStorage: storage.tab === null ? undefined : store(on.tab, storage.tab),
    localStorage: storage.device === null ? undefined : store(on.device, storage.device),
    caches: on.caches,
    ...more,
  });
  const real = { ...partners };
  partners.ask = async (request) => (seen.asked.push(structuredClone(request)), ask(request));
  partners.card = async (request) => (seen.cards.push(structuredClone(request)), card(request));
  t.after(() => Object.assign(partners, real));
  await import("../js/ui/dom.js?remember=" + ++visits);
  t.after(() => connect(null));
  await soon();
  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {} });
    await soon();
  };
  const page = {
    seen, on, get, heard, fire,
    state: () => running.get(),
    own: () => running.get().flats.filter((f) => !f.sample),
    flat: (name) => running.get().flats.find((f) => f.name === name),
    html: () => get("pages").innerHTML, start: () => get("land").innerHTML, pill: () => get("isle").textContent,
    shown: () => words(running.get().at === null ? get("land").innerHTML : get("pages").innerHTML),
    kept: () => [...on.tab.values(), ...on.device.values()].join("\n"),
    async press(action, id) {
      const button = Object.assign(new El("button"), { dataset: { action, id } });
      button.closest = (selector) => (selector === "[data-action]" ? button : null);
      await fire("click", button);
    },
    async type(text) {
      get("q").value = text;
      await seeing(() => fire("submit", get("ask-bar")));
    },
    /** An address, until all its figures are there. */
    async add(address) {
      const before = page.own().length;
      if (running.get().at !== null) await page.press("home");
      await page.type(address);
      await until(() => page.own().length > before && !page.own().at(-1).looking && page.own().at(-1).asking === false, address);
      await soon();
      return page.own().at(-1);
    },
    /** An address, then the listing of its flat. */
    async addListed(address, listing) {
      await page.add(address);
      await page.type(listing);
      assert.equal(page.own().at(-1).text, listing);
    },
    async reload(more) { return visit(t, on, more); },
  };
  return page;
}

const LISTING = "Ruhige Wohnung\nAnbieter: Lindenhof Homes, Wohnung WS-201\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme";
const PRIVATE = "Wohnung im Zentrum\nAnbieter: Frau Weber, privat\nLeipziger Straße 47, 10117 Berlin\nObjekt-ID: AB-7788\nKaltmiete: 700 €\nWohnfläche: 50 m²\nZimmer: 2\nEtage: 5. OG\nFernwärme";
const ENTRY = (page) => JSON.parse(page.on.device.get(DEVICE) ?? page.on.tab.get(TAB));
/** Changes what an earlier visit kept, as if days had passed or somebody had tampered with it. */
const rewrite = (on, change) => { const entry = JSON.parse(on.device.get(DEVICE)); on.device.set(DEVICE, JSON.stringify(change(entry) ?? entry)); };
const outside = (page) => page.seen.fetched.filter((url) => !url.startsWith("file:"));
const REMEMBER = "Remember my flats on this device?", LOST = "This browser does not let the page keep anything, so your flats are gone when you close or reload it.";

/** Two flats of his own, remembered: one of a listed company, asked about pets, and one of a private person with a card and a message. */
async function twoFlats(t, answers) {
  const page = await visit(t, device(), { ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true, as_of: today() })), card: async ({ ref }) => ({ ref, known: false }), ...answers });
  await page.addListed(KARL, LISTING);
  await page.press("keep-yes");
  await page.press("ask", "pets");
  await page.press("send");
  assert.match(page.shown(), /Lindenhof Homes has no answer to this\. Nothing changed\./);
  await page.addListed(LEIPZIGER, PRIVATE);
  return page;
}

// ---- 1. what a reload loses, and what is kept ----
// Before this was built a reload lost all of it but the houses around a looked-up address (js/world/kept.js, 30 days).
test("a reload keeps the flats, the wishes, the answers, the floor, the wall and the open questions, without a request", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("wall", "yard");
  await page.press("want", "bike");
  await page.type(LISTING);
  assert.equal(page.own().length, 1, page.shown());
  await page.press("floor", "4");
  await page.press("ask", "pets");
  await waits(page);
  const [flat] = page.own(), before = page.state();
  assert.deepEqual([flat.fix.floor, flat.got.side?.value, before.wants.bike, flat.text], [4, "yard", 1, LISTING], "all of it was there");
  const back = await page.reload(), [again] = back.own();
  assert.equal(back.state().at, flat.id, "the flat that was open");
  assert.deepEqual(back.state().wants, before.wants);
  assert.deepEqual(back.state().put, [{ flat: flat.id, fact: "pets", to: { kind: "message" }, date: today() }]);
  for (const key of ["name", "text", "rent", "size", "ref", "address", "fix", "facts", "got", "open", "closed", "city", "read"]) assert.deepEqual(again[key], flat[key], key);
  assert.deepEqual(sunOf(again, 4), sunOf(flat, 4), "the sun is worked out from the same houses");
  assert.deepEqual(back.seen.fetched, [], "nothing is asked, not even of this page's own server");
  await back.press("list");
  assert.deepEqual(ranking(back.state()).map((r) => r.id), [flat.id], "the samples stay aside");
});

test("without a yes it is kept for the tab only: a new tab starts empty", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  assert.deepEqual([[...page.on.tab.keys()], [...page.on.device.keys()]], [[TAB], []]);
  const other = await visit(t, { ...page.on, tab: new Map() });
  assert.deepEqual([other.own().length, other.state().at], [0, null]);
  assert.equal(other.kept(), "");
});

test("a first visit writes nothing, a wish alone is kept for the tab, and nothing is written twice", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  assert.equal(page.on.tab.size, 0);
  await page.press("list");
  await page.press("want", "bike");
  const back = await page.reload();
  assert.deepEqual([back.state().wants.bike, back.state().at], [1, null]);
  await back.press("want", "bike");
  assert.equal(back.state().wants.bike, 0);
  assert.equal(back.on.tab.size, 0, "as on a first visit, so nothing is kept");
});

// BH-061
test("Remember keeps the flats beyond the tab, with the day of the yes, and a floor plan's rooms as numbers", LIMIT, async (t) => {
  const page = await visit(t);
  const { id } = await page.add(KARL);
  await page.press("keep-yes");
  assert.deepEqual([[...page.on.tab.keys()], [...page.on.device.keys()]], [[], [DEVICE]]);
  const { things, street, ...plan } = KREUZBERG_FLAT;
  running.update(takePlan(page.state(), id, { ...plan, picture: "data:image/png;base64,PHOTO", photo: { bytes: "PHOTO" } }));
  await page.press("street", "bottom");
  const entry = ENTRY(page);
  assert.deepEqual([entry.v, entry.written, entry.remember], [1, today(), today()]);
  const back = await visit(t, { ...page.on, tab: new Map() });
  assert.deepEqual([back.own().length, back.state().at], [1, id]);
  assert.deepEqual(back.state().plans[id].rooms, plan.rooms);
  assert.equal(back.state().plans[id].street, "bottom");
  assert.deepEqual(back.own()[0].got, page.own()[0].got);
  assert.ok(!page.kept().includes("PHOTO"));
  await back.press("list");
  assert.match(back.shown(), new RegExp("Your flats are remembered on this device since \\d+ \\w+ \\d{4}\\."));
});

// BH-060
test("the page never keeps a key, a picture, a conversation, a sample or what a consent card showed", LIMIT, async (t) => {
  const page = await twoFlats(t);
  assert.equal(modelCalls, 0);
  running.update({ ...page.state(), notice: "A NOTICE" });
  page.get("ai-key").value = "otk-SECRET";
  await page.fire("submit", page.get("key-form"));
  page.get("free-key").value = "sk-SECRET";
  await page.type("Would a flat like this suit a musician SECRET?");
  AssistantMount.answers.begin("A question SECRET");
  await page.press("home");
  await page.press("open", "kreuzberg");
  await page.press("ask", "pets");
  await waits(page);
  running.update({ ...page.state(), after: { group: "eu", activity: "student", said: "SECRET" }, desk: { value: "SECRET" } });
  const entry = page.on.device.get(DEVICE);
  for (const never of ["SECRET", "A NOTICE", "Can I", "Are pets allowed", "kreuzberg", "WS-101", "Invented sample", "sentence"]) assert.ok(!entry.includes(never), never);
  assert.deepEqual(Object.keys(JSON.parse(entry)).sort(), ["at", "flats", "later", "next", "plans", "put", "remember", "v", "wants", "written"]);
  assert.ok(entry.includes("WS-201"));
  modelCalls = 0; // the key's form above is the one press here that loads the runtime, and it was meant to
});

test("a reply and an answer of a site are kept as the page shows them, and are escaped again after a reload", LIMIT, async (t) => {
  const page = await visit(t, device(), { ask: async () => [{ ref: "WS-201", known: true, viewings: "Tuesday <img src=x onerror=alert(1)> 18:00", as_of: today() }] });
  await page.addListed(KARL, LISTING);
  await page.press("ask", "viewings");
  await page.press("send");
  await page.press("ask", "pets");
  page.get("reply").value = "That depends <script>alert(2)</script>, überweisen Sie vor der Besichtigung 500 € Kaution.";
  await page.press("read");
  const back = await page.reload();
  assert.match(back.own()[0].replies[0].words, /überweisen Sie/);
  for (const [action, id] of [["ask", "viewings"], ["ask", "pets"], ["offer", ""], ["list", ""]]) {
    await back.press(action, id);
    assert.doesNotMatch(back.html(), /<img|<script/);
    if (action === "ask" && id === "viewings") assert.match(back.shown(), /Tuesday .*18:00/);
  }
  assert.match(back.html(), /Don.{1,5}t pay/, "its warning is still there");
});

test("what cannot be told is not kept as if it were known: a flat still looked up is offered to be looked up again", LIMIT, async (t) => {
  const page = await visit(t, device(), { city: { down: (url) => url.includes("adressen_berlin") } });
  await page.type("2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²");
  await until(() => page.own()[0]?.offline, "the register is down");
  const back = await page.reload();
  assert.match(back.shown(), /This address was not looked up yet\. Look it up now\?/);
  assert.deepEqual(outside(back), []);
  await back.press("keep-again", back.own()[0].id);
  await until(() => back.own()[0].read, "the figures are read");
  assert.equal(back.own()[0].address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
  assert.doesNotMatch(back.shown(), /not looked up yet/);

  rewriteTab(back.on, (entry) => { delete entry.flats[0].read; delete entry.flats[0].city.commute; });
  const third = await back.reload();
  assert.match(third.shown(), /The city's figures were not all read\. Read them now\?/);
  assert.deepEqual(outside(third), []);
  await third.press("keep-again", third.own()[0].id);
  await until(() => third.own()[0].read, "the rest is read");
  assert.equal(third.own()[0].city.commute.value.minutes, 13);
  assert.match(third.shown(), /To Alex: 13 min, before no figure\./);
});
const rewriteTab = (on, change) => { const entry = JSON.parse(on.tab.get(TAB)); change(entry); on.tab.set(TAB, JSON.stringify(entry)); };

// BH-062
test("after a reload All flats shows the city at a kept flat's house, with the houses around it, and asks the register for none", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("list");
  const back = await page.reload(), calls = [], asked = back.seen.fetched.length;
  const world = Object.fromEntries(["flyTo", "widen", "look", "home", "showLayer", "setSheet", "setFlat", "setFloorSign"].map((name) => [name, (...args) => (calls.push([name, ...args]), Promise.resolve(true))]));
  const bridge = createBridge({ canvas: {}, meta: {}, load: async () => ({ mountWorld: (_, { onReady }) => (setImmediate(onReady), world) }) });
  const far = back.own()[0].city.house.value.around.slice(0, 1); // the recorded answers hold no house further out
  await bridge.start({ ...back.state(), flats: back.state().flats.map((f) => (f.sample ? f : { ...f, city: { ...f.city, ring: { ...f.city.ring, value: far } } })) });
  await until(() => calls.some(([name]) => name === "look"), "the city");
  await soon();
  const [flat] = back.own();
  assert.deepEqual(calls.filter(([name]) => name === "flyTo").map(([, to]) => to.id), [flat.id]);
  assert.deepEqual(calls.find(([name]) => name === "look"), ["look", "city"]);
  assert.deepEqual(calls.filter(([name]) => name === "widen"), [["widen", flat.id, far]]);
  assert.equal(back.seen.fetched.length, asked);
});

// ---- 2. the question ----
// BH-061
waiting("the question comes once, with the first flat of his own, in the sheet and with what it means (BH-061)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  assert.ok(!page.shown().includes(REMEMBER), "a sample is not his");
  await page.add(KARL);
  assert.ok(page.shown().includes(REMEMBER + " Remember Not now Kept in this browser only: your flats with their listing text, your wishes and the answers. No account, nothing on a server. You can forget everything at any time."), page.shown());
  assert.ok(!page.html().includes(EM_DASH));
  await page.press("panel", "work");
  assert.ok(!page.shown().includes(REMEMBER), "it gives way to a panel");
  await page.press("shut");
  await page.press("keep-later");
  assert.ok(!page.shown().includes(REMEMBER));
  assert.equal(page.pill(), "Kept until you close this tab");
  await page.add(LEIPZIGER);
  assert.ok(!page.shown().includes(REMEMBER), "not again for the second flat");
  const back = await page.reload();
  assert.equal(back.own().length, 2);
  assert.ok(!back.shown().includes(REMEMBER), "nor after a reload of this tab");
  await back.press("list");
  assert.match(back.shown(), /Your flats are kept until you close this tab\. Remember my flats on this device Clear my data on this device/);
  await back.press("keep-yes");
  assert.equal(back.pill(), "Your flats are remembered on this device");
  assert.deepEqual([...back.on.device.keys()], [DEVICE]);
  assert.match(back.shown(), /Your flats are remembered on this device since/);
});

// ---- 3. coming back ----
// BH-062
test("coming back: one line, no request before the press, one consent card for each site, and what is new", LIMIT, async (t) => {
  const page = await twoFlats(t);
  await page.press("ask", "heating");
  page.get("code").value = "FW-7K2M";
  await page.press("code");
  await page.press("card-send");
  assert.equal(page.seen.cards.length, 1);
  await page.press("ask", "side");
  await waits(page);
  const back = await visit(t, { ...page.on, tab: new Map() }, {
    ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true, pets: "no", as_of: today() })),
    card: async ({ ref }) => ({ ref, known: true, answers: { heat: "no" }, as_of: today(), by: "card" }),
  });
  assert.equal(back.shown().match(/3 questions are still open\. Check now\?/g)?.length, 1, back.shown());
  await back.press("list");
  assert.match(back.shown(), /3 questions are still open\. Check now\?/);
  assert.deepEqual([back.seen.fetched, back.seen.asked, back.seen.cards], [[], [], []], "nothing before the press");

  await back.press("keep-check");
  assert.deepEqual([outside(back), back.seen.asked, back.seen.cards], [[], [], []], "the press only shows the cards");
  const said = back.shown();
  assert.match(said, /Your open questions Ask Lindenhof Homes\? Flat WS-201: Are pets allowed\? Demo company, not a real landlord\. Site: lindenhof\.example/);
  assert.match(said, /Only the flat number WS-201 is sent\. Nothing is sent before you agree\. Send it Do not send/);
  assert.match(said, /Open the answer card\? FW-7K2M, listing AB-7788 Site: answers-8o0\.pages\.dev/);
  assert.match(said, /Leipziger Straße 47, Bedroom side Asked on .* Waiting for the owner's message: paste the reply when it comes\. Paste the reply/);
  assert.equal(back.html().match(/data-action="keep-send"/g).length, 2);
  assert.doesNotMatch(said, /still open\. Check now/);

  const first = ranking(back.state())[0].id;
  await back.press("keep-send", "lindenhof.example");
  assert.deepEqual([back.seen.asked, back.seen.cards], [[{ domain: "lindenhof.example", refs: ["WS-201"], sentence: "Flat WS-201: Are pets allowed?" }], []]);
  assert.match(back.shown(), /Karl-Marx-Allee 90: Pets: no\. Another site: from the company's own site, Lindenhof Homes \(demo company\), \d+ [A-Z][a-z]{2,3} \d{4}\./); // today's date: the answer is new ("Sept" has four letters)
  assert.match(back.html(), /data-action="keep-send" data-id="card"/, "the other card still waits");
  await back.press("keep-send", "card");
  assert.deepEqual(back.seen.cards, [{ code: "FW-7K2M", ref: "AB-7788" }]);
  assert.match(back.shown(), /Leipziger Straße 47: Heating: no\. An owner: by message, not checked, answer card, /);
  const now = ranking(back.state());
  assert.equal(now.at(-1).id, back.flat(LEIPZIGER).id);
  assert.ok(now.at(-1).out, "the ranking ran again");
  if (first !== now[0].id) assert.match(back.shown(), /Leipziger Straße 47: It is now last\./);
  await back.press("undo");
  assert.equal(back.flat(LEIPZIGER).got?.heating, undefined, "Undo takes the answers of one press back");
  await back.press("keep-shut");
  assert.doesNotMatch(back.shown(), /Your open questions/);
});

test("one question is said in the singular, and with none there is no line", LIMIT, async (t) => {
  const page = await visit(t);
  await page.addListed(KARL, LISTING);
  assert.doesNotMatch((await page.reload()).shown(), /still open/);
  const again = await page.reload();
  await again.press("ask", "pets");
  await waits(again);
  const back = await again.reload();
  assert.match(back.shown(), /1 question is still open\. Check now\?/);
  await back.press("keep-check");
  assert.match(back.shown(), /Karl-Marx-Allee 90, Pets allowed\? Asked on/);
  await back.press("keep-reply", "0");
  assert.match(back.html(), /<textarea id="reply"/);
  back.get("reply").value = "Ja";
  await back.press("read");
  await back.press("heard", "yes");
  assert.equal(back.own()[0].got.pets.value, "yes");
  await back.press("list");
  assert.doesNotMatch((await back.reload()).shown(), /still open/, "the reply answered it");
});

// BH-013, BH-014, BH-015, BH-016
test("a no, a silent site, a changed card and no network: nothing changes, and the page says so", LIMIT, async (t) => {
  const page = await twoFlats(t);
  const fails = async () => { throw new Error("down"); };
  const no = await visit(t, page.on, {});
  await no.press("keep-check");
  await no.press("keep-decline", "lindenhof.example");
  assert.match(no.shown(), /Nothing was sent\./);
  assert.deepEqual(no.seen.asked, []);

  const silent = await visit(t, page.on, { ask: fails });
  await silent.press("keep-check");
  const had = silent.own().map((f) => f.got);
  await silent.press("keep-send", "lindenhof.example");
  assert.match(silent.shown(), /Lindenhof Homes did not answer\. Nothing changed\./);
  assert.deepEqual(silent.own().map((f) => f.got), had);
  await silent.press("keep-shut");

  const other = await visit(t, page.on, {});
  await other.press("keep-check");
  running.update({ ...other.state(), flats: other.state().flats.map((f) => (f.ref === "WS-201" ? { ...f, ref: "WS-999" } : f)) });
  await other.press("keep-send", "lindenhof.example");
  assert.match(other.shown(), /Something changed since you read the card\. Nothing was sent\./);
  assert.match(other.shown(), /Flat WS-999: Are pets allowed\?/);
  assert.deepEqual(other.seen.asked, []);

  const off = await visit(t, page.on, { more: { navigator: { onLine: false } } });
  await off.press("keep-check");
  assert.match(off.shown(), /Asking needs a connection\. Nothing was sent\./);
  await off.press("keep-send", "lindenhof.example");
  assert.deepEqual(off.seen.asked, []);

  const none = await visit(t, page.on, { ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true })) });
  await none.press("keep-check");
  await none.press("keep-send", "lindenhof.example");
  assert.match(none.shown(), /Karl-Marx-Allee 90, Pets allowed\? Lindenhof Homes has no answer to this yet\./);
  const gone = await visit(t, page.on, { ask: async ({ refs }) => refs.map((ref) => ({ ref, known: false })) });
  await gone.press("keep-check");
  await gone.press("keep-send", "lindenhof.example");
  assert.match(gone.shown(), /Karl-Marx-Allee 90: Not ours\. Lindenhof Homes does not know this flat\./);
  assert.equal(ranking(gone.state()).at(-1).id, gone.flat(KARL).id);
});

// BH-009
test("one card and one call for all questions of a site, at most eight flat numbers in each", LIMIT, async () => {
  const { lines } = readDirectory(DIRECTORY);
  const flats = Array.from({ length: 9 }, (_, i) => ({ id: "added-" + (i + 1), name: "Flat " + (i + 1), text: "Anbieter: Lindenhof Homes, Wohnung WS-30" + i, ref: "WS-30" + i, facts: {}, open: [] }));
  let state = { ...createState(), flats };
  state = putTo(state, flats.map((f) => f.id), "pets", { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" });
  state = putTo(state, ["added-1"], "viewings", { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" });
  const cards = await cardsFor(state, lines);
  assert.deepEqual(cards.map((c) => [c.id, c.refs.length]), [["lindenhof.example", 8], ["lindenhof.example 1", 1]]);
  assert.equal(cards[0].sentences[0], "Flat WS-300: Are pets allowed? When can it be viewed?");
  assert.deepEqual(await cardsFor(state, []), [], "a site that is no longer listed is not asked");
});

test("whom a question was put to is noted for his own flats and for the page's own questions, once each", () => {
  const state = { ...createState(), flats: [...createState().flats, { id: "added-1", name: "A", facts: {}, open: [] }] };
  assert.equal(putTo(state, ["kreuzberg"], "pets", { kind: "message" }), state);
  assert.equal(putTo(state, ["added-1"], "is there a lift?", { kind: "message" }), state);
  const one = putTo(state, ["added-1"], "pets", { kind: "message" }, "2026-12-01"), two = putTo(one, ["added-1"], "pets", { kind: "message" }, "2026-12-02");
  assert.deepEqual(two.put, [{ flat: "added-1", fact: "pets", to: { kind: "message" }, date: "2026-12-02" }]);
  assert.equal(checkable(two.put[0]), false);
  assert.equal(stillOpen(two).length, 1);
  const got = (pets) => ({ ...two, flats: two.flats.map((f) => (f.id === "added-1" ? { ...f, got: { pets } } : f)) });
  assert.equal(stillOpen(got({ value: "it depends", quote: "it depends", source: "message" })).length, 1, "an unclear reply is no answer");
  assert.equal(stillOpen(got({ value: "yes", quote: "yes", source: "message" })).length, 0);
  assert.deepEqual([wayOf("pets"), wayOf("floor"), wayOf("year_built")], ["Pets allowed?", "Which floor?", "year built"]);
});

test("where the rent check is built it runs again with a new answer, and its lines stand with the others", (t) => {
  t.after(() => (again.rentCheck = null));
  const flat = { id: "added-1", name: "A", facts: {}, open: [] }, before = { ...createState(), flats: [flat] };
  const after = { ...before, flats: [{ ...flat, got: { pets: { value: "yes", source: "site", by: "B Homes", label: "from the company's own site", date: "2026-12-25" } } }] };
  const line = "A: Pets: yes. Another site: from the company's own site, B Homes, 25 Dec 2026.";
  assert.deepEqual(whatIsNew(before, after, "added-1"), [line]);
  again.rentCheck = (was, now, id) => (assert.deepEqual([was, now, id], [before, after, "added-1"]), ["The range is narrower."]);
  assert.deepEqual(whatIsNew(before, after, "added-1"), [line, "The range is narrower."]);
  assert.deepEqual(whatIsNew(after, after, "added-1"), []);
});

// ---- 4. old figures ----
// BH-063
test("figures older than 30 days say so, stay until the press, and the press says what changed", LIMIT, async (t) => {
  const page = await visit(t);
  const { id } = await page.add(KARL);
  await page.press("keep-yes");
  rewrite(page.on, (entry) => void (entry.flats[0].read = daysAgo(30)));
  assert.doesNotMatch((await page.reload()).shown(), /These figures are from/, "30 days are not more than 30");
  const old = daysAgo(34);
  rewrite(page.on, (entry) => void (entry.flats[0].read = old));
  const back = await page.reload({ city: { minutes: 15 } });
  assert.ok(back.shown().includes("These figures are from " + longDay(old) + ". Read them again?"), back.shown());
  assert.equal(tileWords(back.own()[0], "work").value, "13 min");
  assert.deepEqual(back.seen.fetched, []);
  await back.press("keep-again", id);
  await until(() => back.own()[0].read === today(), "the figures are read again");
  await soon();
  assert.ok(outside(back).length > 0);
  assert.match(back.shown(), /To Alex: 15 min, before 13 min\./);
  assert.doesNotMatch(back.shown(), /These figures are from/);
  assert.equal(Object.values(tileWords(back.own()[0], "work")).join(" "), "15 min U5 to Alex");

  rewrite(back.on, (entry) => void (entry.flats[0].read = old));
  const down = await back.reload({ city: { minutes: 15, down: (url) => url.includes("bvg.transport") } });
  await down.press("keep-again", id);
  await until(() => down.state().reread?.lines, "the rest is read");
  assert.match(down.shown(), /Could not be read again: To Alex\. The old figures stay\. Read again today\. Nothing changed\./);
  assert.deepEqual([down.own()[0].city.commute.value.minutes, down.own()[0].read], [15, old]);
});

test("the day is said in words, with its year when that is another one, and a new reading is compared figure by figure", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  assert.deepEqual([longDay("2026-11-21", now), longDay("2025-11-21", now)], ["21 November", "21 November 2025"]);
  const flat = { address: {}, read: "2026-11-21", facts: {}, city: {} };
  assert.deepEqual([isOld(flat, +now), isOld({ ...flat, read: "2026-12-01" }, +now), isOld({ ...flat, asking: true }, +now), isOld({ ...flat, read: undefined }, +now)], [true, false, false, false]);
  assert.deepEqual([unread({ back: true, query: "x" }), unread({ query: "x" }), unread({ back: true, address: {}, read: "2026-11-21" })], [true, false, false]);
  assert.deepEqual(whatMoved(flat, { ...flat, city: { kitas: { value: 4 } } }), ["Kitas within 500 m: 4, before no figure."]);
  assert.deepEqual(whatMoved(flat, flat), ["Read again today. Nothing changed."]);
});

// ---- 5. forgetting ----
// BH-064
waiting("Clear my data on this device is there from the start, asks once, and takes the flats, the consent, the key and the kept houses away, with no Undo (BH-064)", LIMIT, async (t) => {
  const page = await visit(t);
  assert.match(page.start(), /data-action="keep-forget">Clear my data on this device</, "on a first visit too");
  await page.add(KARL);
  await page.press("keep-yes");
  page.on.tab.set("nsweb-byok-tab-key", "otk-SECRET").set("flatwing-free-used-up", today()).set("another-site", "stays");
  page.on.device.set("another-key", "stays");
  assert.ok(page.on.caches.rooms.get("flatwing-buildings-1")?.size > 0);
  const back = await page.reload();
  await back.press("home");
  assert.match(back.start(), /Your flats are remembered on this device since .*Clear my data on this device/s);
  await back.press("keep-forget");
  assert.match(back.shown(), /Forget everything\? Your flats, wishes, answers and open questions go, the houses looked up here, and an AI key saved in this tab\. Forget everything Keep/);
  await back.press("keep-forget-no");
  assert.equal(back.own().length, 1);
  assert.doesNotMatch(back.shown(), /Forget everything\?/);
  await back.press("list");
  await back.press("keep-forget");
  assert.match(back.html(), /data-action="keep-forget-yes"/);
  await back.press("keep-forget-yes");
  await until(() => back.state().at === null, "the start screen");
  assert.ok(back.shown().includes("Everything this page kept on this device is gone."), back.shown());
  assert.deepEqual([[...back.on.tab].map(([k]) => k), [...back.on.device].map(([k]) => k)], [["another-site", "flatwing-forget-seen"], ["another-key", FORGET]], "of this site only the time of the forgetting stays");
  assert.equal(back.on.caches.rooms.size, 0);
  assert.doesNotMatch(back.shown(), /\bUndo\b/);
  assert.deepEqual([back.own().length, back.state().keep.since], [0, null]);
  const third = await back.reload();
  assert.deepEqual([third.own().length, third.state().at], [0, null]);
  await third.add(KARL);
  assert.ok(third.shown().includes(REMEMBER), "it is a first visit again");
});

test("an answer on its way when everything is forgotten is dropped, and the houses are not written back", LIMIT, async (t) => {
  const page = await twoFlats(t);
  let release;
  const back = await page.reload({ ask: () => new Promise((done) => (release = done)) });
  await back.press("keep-check");
  await back.press("keep-send", "lindenhof.example");
  await until(() => release, "the site is asked");
  await back.press("keep-forget");
  await back.press("keep-forget-yes");
  await until(() => back.state().at === null, "the start screen");
  release([{ ref: "WS-201", known: true, pets: "yes" }]);
  await soon();
  assert.deepEqual([back.own().length, back.state().check, back.on.caches.rooms.size], [0, undefined, 0]);
  assert.match(back.kept(), /^(\d{13}(\n\d{13})*)?$/, "only the time of the forgetting");
});

test("a browser that does not let the houses go is not said to have forgotten them", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  page.on.caches.delete = async () => { throw new Error("no"); };
  await page.press("home");
  await page.press("keep-forget");
  await page.press("keep-forget-yes");
  await until(() => page.own().length === 0, "the flats are gone");
  assert.match(page.shown(), /Your flats are gone, but this browser did not let the page remove the houses it kept\. Clear this site's data in the browser's settings\./);
});

test("Start over keeps its meaning: the samples as they were, and the yes to remembering stands", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  await page.press("home");
  await page.press("restart");
  assert.deepEqual([page.own().length, page.state().keep.since, ENTRY(page).flats], [0, today(), []]);
  await page.add(KARL);
  assert.ok(!page.shown().includes(REMEMBER));
});

test("another tab: what it forgot is not written again, and a tab nobody looks at follows what the other one keeps", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  const entry = ENTRY(page), tell = (event) => { for (const listener of page.heard.storage) listener(event); };
  tell({ key: "another-key", newValue: null });
  const more = JSON.stringify({ ...entry, wants: { ...entry.wants, bike: 1 } });
  page.on.device.set(DEVICE, more);
  tell({ key: DEVICE, newValue: more });
  assert.equal(page.state().wants.bike, 0, "the visitor is looking at this one");
  document.hidden = true;
  tell({ key: DEVICE, newValue: more });
  assert.equal(page.state().wants.bike, 1);
  page.on.device.clear();
  tell({ key: FORGET, newValue: "1" });
  tell({ key: DEVICE, newValue: null });
  await soon();
  assert.deepEqual([page.own().length, page.state().at, page.on.device.size], [0, null, 0]);
});

// ---- 6. a browser that keeps nothing ----
// BH-065
for (const [name, storage] of Object.entries({
  "throws on read": { tab: { readFails: true }, device: { readFails: true } }, "throws on write": { tab: { writeFails: true }, device: { writeFails: true } },
  "throws on both": { tab: { readFails: true, writeFails: true }, device: { readFails: true, writeFails: true } }, "has none": { tab: null, device: null },
  "blocks only the one for the device": { device: { readFails: true } },
})) {
  test("a storage that " + name + ": the page works, says once that it keeps nothing, and shows no error", LIMIT, async (t) => {
    const page = await visit(t, device(), { storage });
    await page.add(KARL);
    assert.ok(page.shown().includes(LOST), page.shown());
    assert.ok(!page.shown().includes(REMEMBER));
    assert.equal(tileWords(page.own()[0], "work").value, "13 min");
    await page.press("list");
    assert.ok(!page.shown().includes(LOST), "once");
    assert.match(page.html(), /data-action="keep-forget"/);
    await page.add(LEIPZIGER);
    assert.ok(!page.shown().includes(LOST));
    assert.equal(page.own().length, 2);
    await page.press("home");
    await page.press("keep-forget");
    await page.press("keep-forget-yes");
    await until(() => page.own().length === 0, "forgotten");
    assert.match(page.kept(), /^(\d{13}(\n\d{13})*)?$/, "only the time of the forgetting");
    assert.equal((await visit(t, page.on, { storage })).own().length, 0);
  });
}

test("a storage that is full when he says Remember: nothing is left in either, and the page says so", LIMIT, async (t) => {
  const page = await visit(t, device(), { storage: { device: { writeFails: true } } });
  await page.add(KARL);
  assert.ok(page.shown().includes(REMEMBER));
  await page.press("keep-yes");
  assert.ok(page.shown().includes(LOST), page.shown());
  assert.notEqual(page.pill(), "Your flats are remembered on this device");
  assert.equal(page.kept(), "");
});

test("what cannot be written down takes nothing from the page: it goes on, and says that it keeps nothing", LIMIT, async (t) => {
  t.mock.method(console, "error", () => {});
  const page = await visit(t);
  await page.add(KARL);
  running.update({ ...page.state(), next: { toJSON() { throw new Error("no"); } } });
  assert.deepEqual([page.state().keep.can, page.kept(), page.own().length], [false, "", 1]);
});

// ---- 7. what comes out of the storage is not trusted ----
// BH-017
test("a tampered entry: the page starts clean, says nothing, and no markup reaches it", LIMIT, async (t) => {
  const page = await twoFlats(t);
  await page.press("ask", "side");
  await waits(page);
  const good = page.on.device.get(DEVICE), EVIL = '<img src=x onerror="alert(1)">';
  const open = async (entry) => {
    const back = await visit(t, { ...device(), device: new Map([[DEVICE, entry]]) });
    for (const flat of back.own()) {
      await back.press("open", flat.id);
      for (const panel of ["night", "sun", "work", "food", "kids", "safety", "green", "money", "offer"]) {
        await back.press("panel", panel);
        assert.doesNotMatch(back.html(), /<img|onerror="/, panel);
      }
      await back.press("ask", "pets");
      assert.doesNotMatch(back.html(), /<img/);
    }
    await back.press("list");
    if (back.state().put?.length) await back.press("keep-check");
    assert.doesNotMatch(back.html() + back.start(), /<img|onerror="/);
    assert.doesNotMatch(back.pill() + (back.state().notice ?? ""), /./, "nothing alarming");
    return back;
  };
  const each = (v, change, key) => (Array.isArray(v) ? v.map((one) => each(one, change, key)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, one]) => [k, each(one, change, k)])) : change(v, key));
  const ids = ["id", "at", "flat", "written", "remember", "fact", "kind", "source", "code", "domain", "ref", "adNumber", "read", "date", "open", "closed"];
  const marked = await open(JSON.stringify(each(JSON.parse(good), (v, key) => (typeof v === "string" && !ids.includes(key) ? EVIL + v : v))));
  assert.ok(marked.own().length > 0, "with markup in its texts the flat still comes back");
  assert.equal((await open(JSON.stringify(each(JSON.parse(good), (v) => (typeof v === "string" ? EVIL : v))))).own().length, 0);
  for (const wrong of ["", "{", "null", "[]", "7", '"text"', JSON.stringify({ ...JSON.parse(good), v: 2 }), JSON.stringify({ ...JSON.parse(good), v: "1" }), JSON.stringify({ ...JSON.parse(good), written: "soon" }), good.slice(0, -40), "x".repeat(5_000_000)]) {
    const back = await visit(t, { ...device(), device: new Map([[DEVICE, wrong]]) });
    assert.deepEqual([back.own().length, back.state().at, back.pill()], [0, null, ""], wrong.slice(0, 30));
  }
  // Every field in turn holds a wrong type.
  const entry = JSON.parse(good);
  for (const key of Object.keys(entry.flats[0])) for (const bad of [null, 7, "x", {}, [[]], { value: {} }]) {
    const flats = [{ ...entry.flats[0], [key]: bad }], got = read(JSON.stringify({ ...entry, flats }));
    const state = restored(createState(), got);
    assert.ok(state.flats.length >= 3, key);
  }
  for (const key of ["flats", "wants", "plans", "put", "at", "next", "remember"]) for (const bad of [null, 7, "x", {}, [[]], [null]]) assert.ok(restored(createState(), read(JSON.stringify({ ...entry, [key]: bad }))), key);
  for (const key of Object.keys(entry.flats[0].city)) for (const bad of [null, 7, { value: "x", source: "y" }, { value: {}, source: "y" }, { value: [{}], source: "y" }, { value: { centre: [1, 2], outline: [[0, 0, 0, 0, 0, 0]], around: [] }, source: "y" }]) {
    const flats = [{ ...entry.flats[0], city: { ...entry.flats[0].city, [key]: bad } }];
    assert.ok(restored(createState(), read(JSON.stringify({ ...entry, flats }))).flats.length >= 3, key);
  }
  const wild = read(JSON.stringify({ ...entry, wants: { quiet: 1, __proto__: 1, constructor: 1, bike: 99 }, flats: [entry.flats[0], entry.flats[0], { ...entry.flats[0], id: "kreuzberg" }] }));
  assert.deepEqual([wild.wants, wild.flats.length], [{ quiet: 1 }, 1]);
  assert.equal(read(JSON.stringify({ ...entry, flats: [{ ...entry.flats[0], name: "n".repeat(100_000) }] })).flats.length, 0, "a huge name");
});

test("the questions of a flat are made by the page: the storage holds their names only", () => {
  const flat = { id: "added-1", name: "A", facts: {}, open: ["genuine", "side", "made_up"], closed: ["heating"] };
  const { open, closed } = withQuestions(flat);
  assert.deepEqual([open.map((q) => q.id), Object.keys(closed)], [["genuine"], ["heating"]], "no side without the walls");
  assert.deepEqual(open[0].options.map((o) => o.sets), [{ genuine: true }, { genuine: false }]);
  assert.equal(withQuestions({ ...flat, closed: undefined }).closed, undefined);
  assert.deepEqual(read(write({ ...createState(), flats: [], at: null }, { today: "2026-12-25" })).flats, []);
});

test("the storage helpers: forgetting takes only this site's names, and the used-up day is kept for the tab", (t) => {
  const tab = new Map([["flatwing-x", "1"], ["nsweb-y", "2"], ["z", "3"]]), own = new Map();
  stand(t, { sessionStorage: store(tab), localStorage: store(own) });
  noteSpent("2026-12-25");
  assert.equal(spentDay(), "2026-12-25");
  clear();
  assert.deepEqual([[...tab.keys()], spentDay()], [["z"], null]);
  assert.deepEqual([save("{}", true), own.get(DEVICE), load()], [true, "{}", { can: true, entry: null }]);
  assert.deepEqual([save(null, false), own.size], [true, 1]);
  stand(t, { sessionStorage: store(tab, { readFails: true, writeFails: true }) });
  noteSpent("2026-12-25");
  assert.deepEqual([spentDay(), save("{}", false), load()], [null, false, { can: false, entry: null }]);
});

test("forgetting the key takes the runtime with it: the next question starts one without a key", (t) => {
  const app = new El();
  stand(t, { document: { querySelector: () => app } });
  Object.assign(app, { innerHTML: "the runtime" });
  AssistantMount.keyed = false;
  AssistantMount.forgetKey();
  assert.equal(app.innerHTML, "the runtime");
  Object.assign(AssistantMount, { keyed: true, booting: Promise.resolve({}) });
  AssistantMount.forgetKey();
  assert.deepEqual([AssistantMount.keyed, AssistantMount.booting, app.innerHTML], [false, null, ""]);
});

// ---- 8. no model ----
test("none of this called a model", () => assert.equal(modelCalls, 0));

// ---- 9. the documents ----
test("the README says plainly that nothing moves between devices", () => {
  const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
  assert.match(readme, /## What it does not do yet\n\nYour flats stay on this device\. Moving them from phone to computer is the next step\.\n/);
});
