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
import { directory } from "../js/directory.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { ranking } from "../js/ui/store.js";
import { readCase } from "../tests/noise_sun.mjs";
import { DIRECTORY } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 20_000 }, EM_DASH = String.fromCodePoint(8212);
let modelCalls = 0;
globalThis.__noModel = () => { modelCalls++; throw new Error("no model may be called here"); };
registerHooks({
  resolve: (specifier, context, next) => (/runtime\/(?:index|ui)\.js$/.test(specifier)
    ? { url: "data:text/javascript,export const boot = () => globalThis.__noModel(); export const providerForApiKey = () => ({ router: 'https://router.example/v1', model: 'a-model' });", shortCircuit: true } : next(specifier, context)),
});

const realImmediate = setImmediate;
const soon = async (times = 40) => { for (let i = 0; i < times; i++) await new Promise((done) => realImmediate(done)); };
/** No wait of a test is for ever: 6 s of the real clock. */
async function until(condition, what) {
  let late = false;
  const timer = realTimeout(() => { late = true; }, 6000);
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
      await fire("submit", get("ask-bar"));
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
    async reload(more) { return visit(t, on, more); },
  };
  return page;
}

const LISTING = "Ruhige Wohnung\nAnbieter: Lindenhof Homes, Wohnung WS-201\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme";

// ---- what a reload loses ----
test("today a reload loses the flats, the wishes, the answers, the floor, the wall and the open questions", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("wall", "yard");
  await page.press("want", "bike");
  await page.type(LISTING);
  assert.equal(page.own().length, 1, page.shown());
  await page.press("floor", "4");
  await page.press("ask", "pets");
  await page.press("copy");
  assert.equal(page.seen.copied.length, 1);
  const [flat] = page.own();
  assert.deepEqual([flat.fix.floor, flat.got.side?.value, page.state().wants.bike, flat.text], [4, "yard", 1, LISTING], "all of it was there");
  const back = await page.reload();
  assert.deepEqual([back.own().length, back.state().at, back.state().wants.bike], [0, null, 0]);
  assert.ok(back.on.caches.rooms.get("flatwing-buildings-1")?.size > 0, "only the houses around the address are kept, for 30 days");
  assert.equal(back.kept(), "");
});
