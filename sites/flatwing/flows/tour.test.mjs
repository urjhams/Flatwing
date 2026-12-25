// "Show me in 30 seconds" (part D2 of the plan of 2026-12-25): the page plays itself with recorded answers. No model, no
// network, nothing kept, and it stops at any time with the visitor's own state back as it was.
//
//   js/ui/tour.js            the player: createTour(page), SCENES
//   js/ui/views/tour.js      its bar
//   data/baked/tour.json     the recorded answers
//   js/ui/dom.js             the real page, which runs here on a stand-in document
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { DEVICE, TAB } from "../js/keep.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { createState } from "../js/ui/store.js";
import { createTour, SCENES, WAIT } from "../js/ui/tour.js";
import { createBar } from "../js/ui/views/tour.js";
import { startView } from "../js/ui/views/start.js";
import { createBridge } from "../js/ui/world_bridge.js";

const LIMIT = { timeout: 20_000 }, EM_DASH = String.fromCodePoint(8212);
const RECORD = JSON.parse(readFileSync(new URL("../data/baked/tour.json", import.meta.url), "utf8"));
const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
let modelCalls = 0;
globalThis.__noModel = () => { modelCalls++; throw new Error("no model may be called here"); };
registerHooks({
  resolve: (specifier, context, next) => (/runtime\/(?:index|ui)\.js$/.test(specifier)
    ? { url: "data:text/javascript,export const boot = () => globalThis.__noModel(); export const providerForApiKey = () => ({});", shortCircuit: true } : next(specifier, context)),
});

const realImmediate = setImmediate;
const soon = async (times = 30) => { for (let i = 0; i < times; i++) await new Promise((done) => realImmediate(done)); };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
/** No wait of a test is for ever: 5 s of the real clock. */
async function within(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = realTimeout(() => reject(new Error("waited too long")), 5000); })]);
  } finally {
    clearTimeout(timer);
  }
}

class El {
  constructor(tag = "div") {
    Object.assign(this, { tag, children: [], dataset: {}, attributes: {}, on: {}, style: { setProperty(name, value) { this[name] = value; } }, innerHTML: "", value: "", hidden: false, text: "", texts: [], classes: new Set() });
    this.classList = { add: (c) => this.classes.add(c), remove: (c) => this.classes.delete(c), toggle() {}, contains: (c) => this.classes.has(c) };
  }
  get textContent() { return this.text; }
  set textContent(value) { this.text = String(value); this.texts.push(this.text); }
  append(...nodes) { this.children.push(...nodes); for (const node of nodes) if (node instanceof El) node.parent = this; }
  prepend(...nodes) { this.children.unshift(...nodes); for (const node of nodes) if (node instanceof El) node.parent = this; }
  replaceChildren(...nodes) { this.children = nodes; }
  appendChild(node) { this.append(node); }
  setAttribute(name, value) { this.attributes[name] = value; }
  contains(node) { for (let at = node; at; at = at.parent) if (at === this) return true; return false; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  addEventListener(type, listener) { (this.on[type] ??= []).push(listener); }
  closest() { return null; }
  scrollIntoView() {}
  focus() { document.activeElement = this; }
  click() { for (const listener of this.on.click ?? []) listener({ type: "click", target: this, preventDefault() {}, stopPropagation() {} }); }
  remove() {}
}

const store = (map) => ({
  get length() { return map.size; },
  key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k),
});

function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

let visits = 0;
/**
 * Opens the real page with the clock in the test's hand. Only the page's own files can be read: any other request is
 * written down and fails. A model, a company, a card or the browser's store of houses fails the test the same way.
 */
async function visit(t, { broken = false } = {}) {
  const seen = { outside: [], asked: [], kept: [] }, made = {}, listeners = {}, tab = new Map(), device = new Map();
  const get = (id) => (made[id] ??= Object.assign(new El(), { id }));
  directory.lines = null;
  AssistantMount.keyed = false;
  AssistantMount.booting = null;
  modelCalls = 0;
  stand(t, {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: new El("body"), head: new El("head"), activeElement: null, getElementById: get, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new El()), createElement: (tag) => new El(tag),
      addEventListener: (type, listener, capture) => (listeners[type] ??= []).push({ listener, capture: capture === true }),
    },
    location: { hostname: "flatwing.example", hash: "", pathname: "/", search: "" },
    history: { state: null, replaceState() {}, pushState() {}, back() {} },
    addEventListener() {},
    navigator: { onLine: true, clipboard: { writeText: async () => {}, readText: async () => "" } },
    fetch: async (url) => {
      if (!String(url).startsWith("file:")) { seen.outside.push(String(url)); throw new Error("no network in this test"); }
      if (broken && String(url).endsWith("tour.json")) throw new Error("down");
      const body = JSON.parse(readFileSync(new URL(url), "utf8"));
      return { ok: true, status: 200, json: async () => body };
    },
    sessionStorage: store(tab), localStorage: store(device),
    caches: { has: async () => false, delete: async () => false, open: async (name) => { seen.kept.push(name); throw new Error("nothing is kept"); } },
  });
  const real = { ...partners };
  for (const name of Object.keys(partners)) partners[name] = async (request) => { seen.asked.push([name, request]); throw new Error("nobody is asked"); };
  t.after(() => Object.assign(partners, real));
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  await import("../js/ui/dom.js?tour=" + ++visits);
  t.after(() => connect(null));
  await soon();
  /** As a browser does it: first the listeners that catch an event on its way down, and stopPropagation() ends it. */
  const fire = async (type, target, more = {}) => {
    let stopped = false, prevented = false;
    const event = { type, target, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; }, ...more };
    for (const capture of [true, false]) {
      for (const one of listeners[type] ?? []) if (one.capture === capture) one.listener(event);
      if (stopped) break;
    }
    await soon();
    return { stopped, prevented };
  };
  const bar = () => document.body.children.find((node) => node.id === "tour");
  const part = (id) => bar()?.children.flatMap((node) => [node, ...node.children]).find((node) => node.id === id);
  const page = {
    seen, tab, device, get, fire, bar, part,
    state: () => running.get(),
    shown: () => words(get("pages").innerHTML), start: () => words(get("land").innerHTML), pill: () => get("isle").textContent,
    says: () => part("tour-says").textContent,
    playing: () => Boolean(bar()) && !bar().hidden,
    async press(action, id) {
      const button = Object.assign(new El("button"), { dataset: { action, id } });
      button.closest = (selector) => (selector === "[data-action]" ? button : null);
      return fire("click", button);
    },
    async type(text) {
      get("q").value = text;
      await fire("submit", get("ask-bar"));
    },
    /** The clock goes on, in steps small enough for each wait of the page. */
    async pass(ms) {
      for (let gone = 0; gone < ms; gone += 250) {
        t.mock.timers.tick(250);
        await soon(12);
      }
    },
    /** Runs the clock until this holds: the ms it took. */
    async until(condition, what, most = 60_000) {
      for (let gone = 0; gone <= most; gone += 250) {
        if (condition()) return gone;
        await page.pass(250);
      }
      assert.fail("never came: " + what + "\nThe bar says: " + page.says?.() + "\nThe pill says: " + page.pill());
    },
    /** Plays up to a scene, by its key. */
    async upTo(key) {
      await page.press("tour");
      const says = SCENES.find((one) => one.key === key).says(RECORD);
      return page.until(() => page.playing() && page.says() === says, key);
    },
  };
  return page;
}
const calm = (page) => assert.deepEqual([page.seen.outside, page.seen.asked, page.seen.kept, modelCalls], [[], [], [], 0], "no network, no company, nothing kept, no model");
const STOPPED = "Stopped. Your flats are as you left them.", END = "That was the product. Type your own address.";

// ---- the button ----
test("the start screen offers the tour under the address field, which stays first", () => {
  const html = startView(createState()), button = html.indexOf('data-action="tour"');
  assert.ok(button > 0, "the button is there");
  assert.match(html.slice(button), /^data-action="tour"[^]*?Show me in 30 seconds<\/button>/);
  assert.ok(html.indexOf('id="q"') < button, "after the address field");
  assert.ok(button < html.indexOf('id="tries"'), "before the samples");
  assert.equal(html.split('data-action="tour"').length, 2, "once");
  assert.match(CSS, /\.show\{[^}]*min-height:44px/, "a finger finds it");
});

// ---- the whole tour ----
test("the tour plays the real page from the address to the ranking, without a model, a network or a storage", LIMIT, async (t) => {
  const page = await visit(t), captions = [], took = [];
  const before = page.state();
  await page.press("tour");
  assert.ok(page.playing(), "the bar stands");
  const see = {
    address: () => {
      assert.match(page.shown(), /Karl-Marx-Allee 90, 10243 Friedrichshain/);
      assert.match(page.get("sky").innerHTML, /Map of Karl-Marx-Allee 90/, "without the 3D the flat map of the house stands there");
    },
    night: () => assert.match(page.shown(), /Night noise.*62 dB.*40 dB|Night noise.*40 dB.*62 dB/),
    rent: () => {
      assert.match(page.shown(), /Is the rent in the official range\?/);
      assert.match(page.shown(), /318 €.*755 €/);
      assert.match(page.shown(), /The year built is not known/, "why it is a range");
      assert.match(page.shown(), /A reason to ask, never legal advice or a verdict\./);
    },
    offer: () => {
      const pan = page.shown().slice(page.shown().indexOf("Really on offer?"));
      assert.match(pan, /^Really on offer\? Don't pay and don't send your ID/, "the warning stands first");
      assert.match(pan, /says floor 5, the city counts 3 floors/);
    },
    ask: () => {
      assert.match(page.shown(), /Ask Lindenhof Homes\?/);
      assert.match(page.shown(), /Demo company, not a real landlord\./);
      assert.match(page.shown(), /Send it Do not send/);
    },
    ranking: () => {
      const rows = [...page.get("pages").innerHTML.matchAll(/<button class="flat[^>]*data-id="([^"]+)"[^>]*>([^]*?)<\/button>/g)].map(([, id, html]) => [id, words(html)]);
      assert.equal(rows.length, 4);
      assert.equal(rows.at(-1)[0], "karlshorst", "the last place");
      assert.match(rows.at(-1)[1], /Lindenhof Homes says: not ours/, "and why");
    },
  };
  assert.deepEqual(SCENES.map((one) => one.key), Object.keys(see), "the order of the scenes");
  let from = 0;
  for (const scene of SCENES) {
    const says = scene.says(RECORD);
    from += await page.until(() => page.says() === says, scene.key);
    took.push(from);
    captions.push(says);
    await page.pass(500);
    from += 500;
    see[scene.key]();
    if (scene.key === "ask") {
      from += await page.until(() => /does not know flat WS-102/.test(page.shown()), "the recorded answer");
      assert.match(page.shown(), /demo company, recorded/, "it is labelled");
      assert.doesNotMatch(page.shown(), /from the company's own site/);
    }
  }
  from += await page.until(() => page.says() === END, "the end");
  assert.ok(from >= 24_000 && from <= 36_000, "about 30 seconds, without the flights: " + from);
  took.push(from);
  for (const [i, at] of took.slice(1).entries()) assert.ok(at - took[i] >= 4000, SCENES[i].key + " holds long enough to read: " + (at - took[i]));
  assert.deepEqual([page.part("tour-stop").hidden, page.part("tour-start").hidden], [true, false], "at the end the one button is the way to his own address");
  assert.equal(page.part("tour-start").textContent, "Start with my address");
  await page.pass(60_000);
  assert.equal(page.says(), END, "it waits there");
  assert.deepEqual(page.part("tour-says").texts, [...captions, END], "each caption is said once");
  calm(page);
  assert.deepEqual([page.tab.size, page.device.size], [0, 0], "nothing is written to the device");
  page.part("tour-start").click();
  await soon();
  assert.equal(page.playing(), false);
  assert.equal(page.state(), before, "the visitor's own state, the same one");
  assert.match(page.start(), /One of these windows is yours\./);
  assert.equal(document.activeElement, page.get("q"), "ready to type");
  assert.equal(page.get("q").value, "");
  assert.doesNotMatch(page.pill(), /Stopped/);
  calm(page);
});

test("the captions are plain, honest and short", () => {
  const all = SCENES.map((one) => [one.key, one.says(RECORD)]), said = Object.fromEntries(all);
  assert.equal(all.filter(([, says]) => says.includes("Recorded city data of 25 December 2026")).length, 1, "said once");
  assert.match(said.address, /^Karl-Marx-Allee 90/);
  assert.match(said.night, /62 dB/);
  assert.match(said.night, /40 dB/);
  assert.match(said.rent, /example/i);
  assert.match(said.rent, /60 m² for 600 €/);
  assert.match(said.rent, /A reason to ask, never legal advice or a verdict\.$/);
  assert.match(said.offer, /floor 5.*3 floors/);
  assert.match(said.offer, /invented/i);
  assert.equal(said.ask, 'The tour presses "Send it" for you. Nothing leaves this device: the demo company\'s answer is recorded.');
  for (const [key, says] of all) {
    assert.ok(!says.includes(EM_DASH), key);
    assert.ok(says.length <= 125, key + " is " + says.length);
    assert.doesNotMatch(says, /3D|undefined|null|NaN/, "nothing that is false on the flat map");
  }
});

test("what is recorded carries its sources, its dates and the licence", () => {
  assert.equal(RECORD.recorded, "2026-12-25");
  assert.match(RECORD.licence, /Datenlizenz Deutschland Zero 2\.0/);
  assert.equal(RECORD.address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
  for (const [key, figure] of Object.entries(RECORD.facts)) {
    if (["hints", "hintsUnread"].includes(key)) continue;
    for (const one of key === "crime" ? Object.values(figure) : [figure]) {
      assert.ok(one.source, key + " has a source");
      assert.ok(one.value !== null, key + " has a value");
      assert.ok(one.date || one.reason === "date not known", key + " has a date or says that it has none");
    }
  }
  assert.deepEqual(RECORD.demo.units, [{ ref: "WS-102", known: false, as_of: "2026-12-25" }]);
});

// ---- stopping ----
/** A visitor with two flats of his own, changed wishes and a question that waits for a reply. */
async function withFlats(t) {
  const page = await visit(t);
  const listing = (n, rent) => "Wohnung " + n + "\nAnbieter: Frau Weber, privat\nObjekt-ID: AB-778" + n + "\nBerlin, Mitte\nKaltmiete: " + rent + " €\nWohnfläche: 50 m²\nZimmer: 2";
  await page.type(listing(1, 700));
  await page.press("ask", "pets");
  await page.press("copy");
  await page.press("home");
  await page.type(listing(2, 900));
  await page.press("list");
  await page.press("want", "bike");
  await page.press("home");
  const state = page.state();
  assert.deepEqual([state.flats.filter((f) => !f.sample).length, state.wants.bike, state.put?.length, state.at], [2, 1, 1, null], "premise");
  return page;
}
const inside = (page, id) => page.part(id);

for (const [name, stop] of Object.entries({
  "the button": async (page) => { page.part("tour-stop").click(); await soon(); },
  Escape: (page) => page.fire("keydown", page.part("tour-stop"), { key: "Escape" }),
  "any key": (page) => page.fire("keydown", new El(), { key: "a" }),
  "a tap": (page) => page.press("remove", "karlshorst"),
  "a finger": (page) => page.fire("pointerup", new El()),
})) {
  test("stopped by " + name + ", the visitor has his two flats, his wishes and his open question exactly as before", LIMIT, async (t) => {
    const page = await withFlats(t), before = page.state(), copy = structuredClone(before), kept = [...page.tab.entries()];
    assert.ok(kept.length, "premise: his flats are kept for the tab");
    for (const key of ["address", "offer", "ranking"]) {
      await page.upTo(key);
      assert.equal(page.state(), before, "agents still read the visitor's own flats while it plays");
      await stop(page);
      assert.equal(page.playing(), false, key);
      assert.equal(page.state(), before);
      assert.deepEqual(page.state(), copy, "and nothing in it was changed");
      assert.match(page.start(), /One of these windows is yours\..*Your flats/);
      assert.equal(page.pill(), STOPPED);
      assert.ok(page.get("isle").classes.has("on"), "the pill is shown");
      assert.equal(page.get("pages").innerHTML, "", "nothing of the tour stands there");
      assert.deepEqual([[...page.tab.entries()], page.device.size], [kept, 0], "the storage is as it was");
      const said = page.part("tour-says").texts.length;
      await page.pass(40_000);
      assert.deepEqual([page.part("tour-says").texts.length, page.state() === before], [said, true], "nothing of it goes on");
      calm(page);
    }
    await page.press("list");
    assert.match(page.shown(), /Go and see it|Is .* really on offer/, "the page is usable");
    assert.doesNotMatch(page.shown(), /Karl-Marx-Allee/);
  });
}

test("the tap that stops the tour does nothing else, and the one after it counts", LIMIT, async (t) => {
  const page = await visit(t);
  await page.upTo("night");
  await page.fire("pointerup", new El());
  const click = await page.press("open", "marzahn");
  assert.ok(click.stopped && click.prevented, "the click of the same tap is taken");
  assert.equal(page.state().at, null);
  await page.press("open", "marzahn");
  assert.equal(page.state().at, "marzahn");
  await page.press("home");
  await page.upTo("night");
  await page.fire("pointerup", new El());
  await page.pass(1000);
  await page.press("open", "marzahn");
  assert.equal(page.state().at, "marzahn", "a finger that makes no click takes none later");
});

test("keys that move or help a reader do not stop it, and what is pressed in the bar is the bar's", LIMIT, async (t) => {
  const page = await visit(t);
  await page.upTo("address");
  assert.equal(document.activeElement, page.part("tour-stop"), "the keyboard is on Stop first");
  assert.equal(document.body.children[0], page.bar(), "and Stop is the first thing Tab reaches");
  for (const more of [{ key: "Tab" }, { key: "Shift" }, { key: "Control" }, { key: "c", ctrlKey: true }, { key: "r", metaKey: true }, { key: "ArrowRight", altKey: true }]) await page.fire("keydown", new El(), more);
  await page.fire("keydown", page.part("tour-stop"), { key: "Enter" });
  await page.fire("pointerup", page.part("tour-says"));
  await page.fire("click", page.part("tour-says"));
  assert.ok(page.playing());
});

test("a second press while it plays, or while it loads, does nothing", LIMIT, async (t) => {
  const page = await visit(t), press = () => { const b = Object.assign(new El(), { dataset: { action: "tour" } }); b.closest = () => b; return page.fire("click", b); };
  await Promise.all([press(), press()]);
  await page.pass(1000);
  assert.equal(document.body.children.filter((node) => node.id === "tour").length, 1);
  assert.deepEqual(page.part("tour-says").texts, [SCENES[0].says(RECORD)]);
});

test("what the visitor had typed comes back into the box", LIMIT, async (t) => {
  const page = await visit(t);
  page.get("q").value = "Leipziger Straße 47";
  await page.upTo("night");
  assert.equal(page.get("q").value, "");
  page.part("tour-stop").click();
  assert.equal(page.get("q").value, "Leipziger Straße 47");
  assert.equal(page.state().flats.length, 3);
});

test("it does not start while something is on its way, and says so", LIMIT, async (t) => {
  const page = await visit(t);
  let answer;
  globalThis.fetch = () => new Promise((_, reject) => { answer = reject; });
  await page.type("Leipziger Straße 47, 10117");
  assert.ok(page.state().waiting, "premise");
  await page.press("tour");
  assert.equal(page.playing(), false);
  assert.equal(page.pill(), "Something is still being looked up. Press again in a moment.");
  answer(new Error("down"));
  await soon();
});

test("without its recorded answers it does not start, says so, and can be pressed again", LIMIT, async (t) => {
  const page = await visit(t, { broken: true }), before = page.state();
  for (const _ of [1, 2]) {
    await page.press("tour");
    assert.equal(page.playing(), false);
    assert.equal(page.state(), before);
    assert.match(page.pill(), /^The tour could not be loaded\. Try again\.$/);
    page.get("isle").textContent = "";
  }
});

test("another agent reads the visitor's flats, and what it does ends the tour first", LIMIT, async (t) => {
  const page = await withFlats(t), before = page.state();
  await page.upTo("rent");
  assert.equal(running.get(), before);
  running.update({ ...running.get(), wants: { ...before.wants, late: 1 } });
  assert.equal(page.playing(), false);
  assert.equal(page.state().wants.late, 1);
  assert.deepEqual(page.state().flats, before.flats);
  await page.press("home");
  await page.upTo("night");
  await within(running.askOne("karlshorst", "pets"));
  assert.equal(page.playing(), false);
  await page.press("home");
  await page.upTo("night");
  assert.equal(typeof running.rent.note, "function");
  assert.equal(page.playing(), false, "also through the rent check");
});

// ---- the player by itself: what the stand-in page above cannot show ----
/** A page of plain functions. arriving: whether the picture is on its way. */
function plain(t, { arriving = () => false, tap = () => {} } = {}) {
  const listeners = {}, said = [], outside = { ask: () => "real" };
  const get = () => state;
  let state = { ...createState(), at: null };
  stand(t, { document: null });
  const doc = { body: new El(), activeElement: null, createElement: (tag) => new El(tag), addEventListener: (type, f) => (listeners[type] = f), querySelector: () => null };
  stand(t, { document: doc });
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  const tour = createTour({
    doc, get, outside: { partners: outside }, busy: () => false, say: (text) => said.push(text), reveal() {}, box: () => new El(),
    load: async () => [structuredClone(RECORD), []], arriving, tap, type() { state = { ...state, flats: [...state.flats, { id: "added-900000", address: {}, asking: false }], at: "added-900000" }; },
    swap: (next) => { const was = { state }; state = next.state; return was; },
  });
  return { tour, said, doc, outside, get, pass: async (ms) => { for (let i = 0; i < ms; i += 250) { t.mock.timers.tick(250); await soon(4); } } };
}

test("a scene waits until the picture has arrived, and not for ever", LIMIT, async (t) => {
  let away = true;
  const { tour, doc, pass } = plain(t, { arriving: () => away });
  await tour.play();
  const says = () => doc.body.children[0].children.flatMap((n) => [n, ...n.children]).find((n) => n.id === "tour-says").textContent;
  await pass(WAIT - 1000);
  assert.equal(says(), SCENES[0].says(RECORD), "still on its way");
  away = false;
  await pass(1000);
  assert.equal(says(), SCENES[0].says(RECORD), "there is time to look at it");
  await pass(3000);
  assert.equal(says(), SCENES[1].says(RECORD));
  tour.stop();
  away = true;
  await tour.play();
  await pass(WAIT + 4000);
  assert.equal(says(), SCENES[1].says(RECORD), "a picture that never comes does not hold it for ever");
  tour.stop();
});

test("when the page does not do what a scene needs, the tour ends, gives everything back and says so", LIMIT, async (t) => {
  const { tour, said, outside, get, pass } = plain(t), before = get();
  await tour.play();
  assert.equal(tour.playing, true);
  assert.notEqual(outside.ask({ domain: "other.example", refs: [] }), "real", "nobody outside can be asked");
  await pass(WAIT * 2 + 12_000);
  assert.equal(tour.playing, false);
  assert.equal(get(), before);
  assert.equal(outside.ask(), "real", "the real calls are back");
  assert.deepEqual(said, ["The tour could not go on. Your flats are as you left them."]);
});

test("the bar: a status that is read once, Stop before the words, and a thin line that says nothing", (t) => {
  stand(t, { document: { activeElement: null } });
  const pressed = [], bar = createBar({ body: new El(), createElement: (tag) => new El(tag) }, { stop: () => pressed.push("stop"), start: () => pressed.push("start") });
  const parts = Object.fromEntries(bar.element.children.map((node) => [node.id, node]));
  assert.deepEqual(bar.element.children.map((node) => node.id), ["tour-stop", "tour-says", "tour-start", "tour-line"]);
  assert.deepEqual([parts["tour-says"].attributes.role, parts["tour-line"].attributes["aria-hidden"]], ["status", "true"]);
  bar.show();
  assert.deepEqual([bar.element.hidden, parts["tour-start"].hidden, parts["tour-stop"].hidden], [false, true, false]);
  bar.say("One", 0.5, 4000);
  bar.say("One", 0.7, 1000);
  assert.deepEqual(parts["tour-says"].texts.filter(Boolean), ["One"]);
  assert.deepEqual([parts["tour-line"].style["--done"], parts["tour-line"].style["--takes"]], ["0.7", "1000ms"]);
  parts["tour-stop"].click();
  bar.end("Over");
  assert.deepEqual([parts["tour-says"].textContent, parts["tour-start"].hidden, parts["tour-stop"].hidden], ["Over", false, true]);
  parts["tour-start"].click();
  assert.deepEqual(pressed, ["stop", "start"]);
  assert.ok(bar.holds(parts["tour-stop"]) && !bar.holds(new El()));
  bar.hide();
  assert.equal(bar.element.hidden, true);
});

test("the world says whether the picture of a flat is still on its way", LIMIT, async () => {
  let ready, busy = false, seen = false;
  const world = { setSheet() {}, home() {}, showLayer() {}, look() {}, setFlat() {}, setFloorSign() {}, flyTo: () => new Promise(() => {}), shows: () => seen, get busy() { return busy; } };
  const make = (load) => createBridge({ canvas: { hidden: true, style: {} }, meta: {}, load });
  const bridge = make(async () => ({ mountWorld: (_, { onReady }) => { ready = onReady; return world; } })), state = createState(), flat = state.flats[1];
  assert.equal(bridge.arriving(flat), true, "it loads");
  await within(bridge.start(state));
  bridge.update({ ...state, at: flat.id });
  assert.equal(bridge.arriving(flat), true, "no first picture yet");
  ready();
  assert.equal(bridge.arriving(flat), true, "in the haze");
  seen = busy = true;
  assert.equal(bridge.arriving(flat), true, "it still moves");
  busy = false;
  assert.equal(bridge.arriving(flat), false, "there");
  assert.equal(bridge.arriving({ id: "x", address: {}, city: { house: { value: null, why: "none" } } }), false, "it has no picture in 3D");
  assert.equal(bridge.arriving(undefined), false);
  const none = make(async () => { throw new Error("no WebGL"); });
  await within(none.start(state));
  assert.equal(none.arriving(flat), false, "no 3D in this browser");
});

test("with less motion the line jumps, and the question box makes room for the bar", () => {
  assert.match(CSS, /@media\(prefers-reduced-motion:reduce\)\{\*\{animation:none!important;transition-duration:\.01s!important\}\}/);
  assert.match(CSS, /#tour:not\(\[hidden\]\)~#sheet #dock\{visibility:hidden\}/);
});
