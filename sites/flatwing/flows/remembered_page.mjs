// The page of the tests about "Remember and continue": the real js/ui/dom.js on a stand-in document, a stand-in storage and
// recorded answers of the city, as in remember.test.mjs. No browser, no network, no model. And tabs(): several tabs of one
// browser, each with the real js/ui/remember.js, over one storage that sends its events to the others.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { DEVICE, TAB } from "../js/keep.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { createKeeping } from "../js/ui/remember.js";
import { createState } from "../js/ui/store.js";
import { readCase } from "../tests/noise_sun.mjs";
import { DIRECTORY } from "./peer_stand_in.mjs";

export const LIMIT = { timeout: 20_000 };
export const model = { calls: 0 }; // how often the runtime was started; a test that saves a key starts it once
globalThis.__noModel = () => { model.calls++; return { engine: {} }; };
registerHooks({
  resolve: (specifier, context, next) => (/runtime\/(?:index|ui)\.js$/.test(specifier)
    ? { url: "data:text/javascript,export const boot = () => globalThis.__noModel(); export const providerForApiKey = () => ({ router: 'https://router.example/v1', model: 'a-model' });", shortCircuit: true } : next(specifier, context)),
});

const realImmediate = setImmediate;
export const soon = async (times = 40) => { for (let i = 0; i < times; i++) await new Promise((done) => realImmediate(done)); };
/** No wait of a test is for ever: 3 s of the real clock. */
export async function until(condition, what) {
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
export const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
export const today = () => new Date().toISOString().slice(0, 10);
export const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** A browser's storage: what is in it lives in the map, which a reload of the page keeps. */
export const store = (map, { readFails = false, writeFails = false } = {}) => ({
  get length() { return map.size; },
  key: (i) => [...map.keys()][i] ?? null,
  getItem: (k) => { if (readFails) throw new Error("SecurityError"); return map.get(k) ?? null; },
  setItem: (k, v) => { if (writeFails) throw new Error("QuotaExceededError"); map.set(k, String(v)); },
  removeItem: (k) => void map.delete(k),
});
/** The browser's Cache API, as js/world/kept.js uses it. */
export function cacheStore(rooms = new Map()) {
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

export class El {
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

export const KARL = "Karl-Marx-Allee 90", LEIPZIGER = "Leipziger Straße 47";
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

export function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

/** What outlives a reload: the two storages and the kept houses. A new tab has a new "tab". */
export const device = () => ({ tab: new Map(), device: new Map(), caches: cacheStore() });
let visits = 0;
/**
 * Opens the page. on: device(), the same one again is a reload. ask, card: what a company's site and the answers site say.
 * storage: how the two storages fail. more: other globals.
 */
export async function visit(t, on = device(), { ask = async () => [], card = async () => ({ known: false }), storage = {}, city = {}, more = {} } = {}) {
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
  await import("../js/ui/dom.js?remembered=" + ++visits);
  t.after(() => connect(null));
  await soon();
  const fire = async (type, target, more = {}) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {}, ...more });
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

export const LISTING = "Ruhige Wohnung\nAnbieter: Lindenhof Homes, Wohnung WS-201\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme";
export const PRIVATE = "Wohnung im Zentrum\nAnbieter: Frau Weber, privat\nLeipziger Straße 47, 10117 Berlin\nObjekt-ID: AB-7788\nKaltmiete: 700 €\nWohnfläche: 50 m²\nZimmer: 2\nEtage: 5. OG\nFernwärme";
export const ENTRY = (page) => JSON.parse(page.on.device.get(DEVICE) ?? page.on.tab.get(TAB));
/** Changes what an earlier visit kept, as if days had passed or somebody had tampered with it. */
export const rewrite = (on, change) => { const entry = JSON.parse(on.device.get(DEVICE)); on.device.set(DEVICE, JSON.stringify(change(entry) ?? entry)); };
export const outside = (page) => page.seen.fetched.filter((url) => !url.startsWith("file:"));
export const REMEMBER = "Remember my flats on this device?", LOST = "This browser does not let the page keep anything, so your flats are gone when you close or reload it.";

// ---- several tabs of one browser ----
/** One flat of his own, as the page holds it once its address is found. */
export const flatOf = (id, name, more = {}) => ({ id, name, address: { id: "a-" + name, label: name + ", 10117 Berlin", at: [391000, 5819000], lonLat: [13.4, 52.5] }, facts: {}, open: [], city: {}, info: {}, read: today(), ...more });

/**
 * A browser: open() gives a tab. What one tab writes to the device is an event in every other tab, sent by deliver(), as a
 * browser sends it once the script that wrote it has ended.
 */
export function browser(t) {
  const device = new Map(), all = [], events = [];
  stand(t, { document: { hidden: false }, sessionStorage: store(new Map()), localStorage: store(device) });
  function open({ session = new Map(), blocked = false, hidden = false, offline = false } = {}) {
    const heard = new EventTarget(), fails = { readFails: blocked, writeFails: blocked };
    const plain = store(device, fails);
    const tell = (key, newValue) => events.push({ from: tab, key, newValue });
    const local = {
      get length() { return plain.length; }, key: plain.key, getItem: plain.getItem,
      setItem(k, v) { const was = device.get(k); plain.setItem(k, v); if (was !== String(v)) tell(k, String(v)); },
      removeItem(k) { if (device.has(k)) { plain.removeItem(k); tell(k, null); } },
    };
    let round = 0;
    const tab = {
      session, hidden, said: [], wiped: [], updates: 0, heard, state: null,
      enter() { Object.assign(globalThis, { sessionStorage: store(session, fails), localStorage: local }); globalThis.document.hidden = tab.hidden; },
      update(next) { tab.enter(); tab.updates++; tab.state = keeping.save(next); },
      press(action, id) { tab.enter(); return keeping.press(action, id); },
      add(name, more) {
        const { state } = tab, flat = flatOf("added-" + state.next, name, more);
        tab.update({ ...state, flats: [...state.flats, flat], next: state.next + 1, at: flat.id, history: [...state.history, { flats: state.flats, wants: state.wants, added: flat.id }] });
      },
      change(name, more) { tab.update({ ...tab.state, flats: tab.state.flats.map((f) => (f.name === name ? { ...f, ...more } : f)) }); },
      flat: (name) => tab.state.flats.find((f) => f.name === name),
      names: () => tab.state.flats.filter((f) => !f.sample).map((f) => f.name).sort(),
      close() { all.splice(all.indexOf(tab), 1); },
      reload() { tab.close(); return open({ session, blocked, hidden, offline }); },
    };
    const keeping = createKeeping({
      get: () => tab.state, update: tab.update, say: (text) => void tab.said.push(text), offline: () => offline, busy: () => false, round: () => round, houses: async () => true, show() {},
      wipe(notice) { round++; tab.wiped.push(notice); tab.update({ ...createState(), next: tab.state.next, keep: { can: tab.state.keep.can, since: null, later: false }, notice }); },
    });
    heard.addEventListener("storage", (event) => { tab.enter(); keeping.elsewhere(event); });
    tab.enter();
    tab.state = keeping.start(createState());
    all.push(tab);
    return tab;
  }
  return {
    device, open,
    entry: () => JSON.parse(device.get(DEVICE) ?? "null"),
    /** Every event to every other tab, until none is left. Tabs that answer each other for ever fail the test. */
    async deliver() {
      for (let sent = 0; events.length; sent++) {
        assert.ok(sent < 60, "the tabs answer each other for ever");
        const { from, key, newValue } = events.shift();
        for (const tab of [...all]) if (tab !== from) tab.heard.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
        await soon(3);
      }
    },
    /** Somebody deletes the entry in the browser's own settings: every tab hears it, and none did it. */
    removeByHand() { device.delete(DEVICE); events.push({ from: null, key: DEVICE, newValue: null }); },
  };
}
