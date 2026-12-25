// The design branch with everything merged (2026-12-25): what the tour, "who said it", the line that says whom the page asks, the
// ladder, the open questions and the assistant say about one and the same answer. Each test holds a place where two of them met
// and said different things, or the same thing twice.
//   js/ui/dom.js           an answer that a press asked for stands at its first line
//   js/who_said.js         a source line names a source once
//   js/ui/views/answers.js every city figure of the page's own answers has its source, also one that is not compared
//   js/ui/views/all.js, js/ui/views/keep.js   after the yes nothing speaks as before it
//   agents/site-actions.js, js/ui/assistant.js   what a company answered stands with its own source under the model's words
// The real js/ui/dom.js runs where the page is needed. Document, city and companies are stand-ins: no browser, no network, no model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as realTimeout } from "node:timers";
import { registerActions } from "../agents/site-actions.js";
import { approve, connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { LABELS } from "../js/ladder.js";
import { Answers } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { putTo } from "../js/ui/remember.js";
import { createState, onAll, open, openPanel } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { cityPanel } from "../js/ui/views/city.js";
import { keepView } from "../js/ui/views/keep.js";
import { saidLine } from "../js/who_said.js";
import { DIRECTORY } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 8_000 }, DAY = "2026-12-25";
const LINES = DIRECTORY.map((line) => ({ ...line, agent: true }));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
/** No wait is for ever: 3 s of the real clock. */
async function until(condition, what) {
  let late = false;
  const timer = realTimeout(() => { late = true; }, 3_000);
  try {
    while (!condition()) {
      assert.ok(!late, "waited too long: " + what);
      await new Promise((done) => setImmediate(done));
    }
  } finally {
    clearTimeout(timer);
  }
}
function listed(t) {
  directory.lines = LINES;
  t.after(() => (directory.lines = null));
}
function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

// ---- a source line names its source once ----
test("the city's own layers are not called the city twice in one line", LIMIT, () => {
  const layer = "City of Berlin, layer kita:kita, https://gdi.berlin.de/services/wfs";
  assert.equal(saidLine({ source: layer, date: "2026" }), "This page: computed from City of Berlin, layer kita:kita, https://gdi.berlin.de/services/wfs, 2026");
  assert.equal(saidLine({ source: "Berlin noise map 2022", date: "2022" }), "The city of Berlin: Berlin noise map 2022, 2022", "another name stays whole");
  const flat = { ...createState().flats[0], sample: false, city: {}, facts: { kitas_500m: { value: 4, source: layer, date: null } } };
  assert.doesNotMatch(words(cityPanel(flat, "kids")), /The city of Berlin: City of Berlin/);
});

test("the recorded answer of the tour says once that the company is a demo", LIMIT, (t) => {
  listed(t);
  const answer = { source: "site", by: "Lindenhof Homes", date: DAY };
  assert.equal(saidLine({ ...answer, label: "demo company, recorded" }), "A demo: demo company, recorded, Lindenhof Homes, 25 Dec 2026");
  assert.equal(saidLine({ ...answer, label: LABELS.site }), "Another site: from the company's own site, Lindenhof Homes (demo company), 25 Dec 2026", "without it the name says so");
});

test("a night figure that is not compared stands beside the city's name too, not only under the page's own", LIMIT, () => {
  const state = createState(), noise = { value: { quiet: 40, loud: 62, street: { db: 62, calculated: true }, yard: { db: 40, calculated: false } }, source: "City of Berlin, layer noise", date: "2022" };
  const side = { id: "side", options: [{ sets: { night_db: 40 } }, { sets: { night_db: 62 } }] };
  const flats = state.flats.slice(0, 1).map((f) => ({ ...f, sample: false, info: {}, facts: {}, got: {}, open: [side], city: { noise } }));
  const asked = { ...state, flats }, { html } = answerTo(asked, askedOf(asked, "Which flat is quietest?"));
  assert.match(words(html), /is not compared: 40 or 62 dB at night, outside the bedroom's wall, the bedroom side is open\. The city of Berlin: layer noise, 2022/);
});

// ---- after the yes ----
test("the question for all flats says what happens if he agrees only until he has agreed", LIMIT, (t) => {
  listed(t);
  const card = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101", "WS-102"], sentence: "Flats WS-101, WS-102: Are pets allowed?" };
  const shown = (sending) => words(allView(onAll(open(createState(), "list"), { fact: "pets", fixed: true, cards: [card], notes: [], sending })));
  assert.match(shown(null), /If you agree, 2 flats are asked at Lindenhof Homes\. 1 flat gets a message to copy\./);
  const after = shown([card.domain]);
  assert.match(after, /Asking Lindenhof Homes \(demo company\) about WS-101 and WS-102, after your yes/);
  assert.doesNotMatch(after, /If you agree/);
});

test("a card of the open questions no longer says that nothing is sent once it is sent", LIMIT, (t) => {
  listed(t);
  const own = { ...createState(), flats: createState().flats.map((f) => (f.id === "marzahn" ? { ...f, sample: false } : f)) };
  const state = putTo(own, ["marzahn"], "pets", { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" }, DAY);
  const cards = [{ id: "a", kind: "site", name: "Lindenhof Homes", sentences: ["x"], refs: ["WS-201"] }, { id: "b", kind: "card", name: "Flatwing answer cards", sentences: ["y"], refs: ["AB-1"] }];
  const shown = (sending) => keepView({ ...state, at: "list", panel: null, keep: { can: true, later: true }, check: { cards, notes: [], sending } }).split('<section class="check">').slice(1).map(words);
  for (const card of shown(null)) assert.match(card, /Nothing is sent before you agree\. Send it/);
  for (const [i, sending] of ["a", "b"].entries()) {
    const now = shown(sending);
    assert.match(now[i], /Asking .*, after your yes/);
    assert.match(now[i], /Only the .* sent/, "what is sent still stands there");
    assert.doesNotMatch(now[i], /before you agree/);
    assert.match(now[1 - i], /Nothing is sent before you agree/, "the other card still waits");
  }
});

// ---- what a company answered to the assistant ----
const actions = new Map();
registerActions({ register: (action) => actions.set(action.name, action) });
const CARDS = [{ domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101", "WS-102"], sentence: "x" }];
/** What ask_owner hands to the answer panel when the company said this. */
async function heardFrom(t, fact, said, id = "kreuzberg") {
  const heard = [];
  t.after(() => connect(null));
  connect({ get: createState, update() {}, wrote() {}, heard: (one) => heard.push(one), send: async () => ({ answers: [], messages: [], companies: [], notes: [], reached: [{ ...CARDS[0] }], ...said }) });
  approve("ask_owner", { flat: id, fact }, CARDS);
  assert.equal((await actions.get("ask_owner").execute({ flat: id, fact })).ok, true);
  return heard;
}

// BH-020
test("a company's answer to the assistant stands under the model's words with the company's own source", LIMIT, async (t) => {
  listed(t);
  const answer = { flat: "kreuzberg", value: "yes", source: "site", label: LABELS.site, by: "Lindenhof Homes", date: DAY };
  const heard = await heardFrom(t, "pets", { answers: [answer] });
  assert.deepEqual(heard.map(({ title, lines }) => [title, lines]), [["Kreuzberg: Pets: yes", []]]);
  assert.equal(saidLine(heard[0].from), "Another site: from the company's own site, Lindenhof Homes (demo company), 25 Dec 2026", "as in the panel of the button");
  const [none, ...more] = await heardFrom(t, "genuine", { companies: [{ flat: "karlshorst", name: "Lindenhof Homes", knows: false, date: DAY }] }, "karlshorst");
  assert.deepEqual([none.title, none.lines, more], ["Karlshorst: Not ours", ["Lindenhof Homes does not know this flat."], []]);
  assert.match(saidLine(none.from), /^Another site: .*Lindenhof Homes \(demo company\), 25 Dec 2026$/);
  assert.deepEqual(await heardFrom(t, "pets", {}), [], "no answer, no card");
});

class El {
  constructor(more = {}) {
    Object.assign(this, { children: [], dataset: {}, style: { setProperty() {} }, className: "", own: "", innerHTML: "", value: "", hidden: false, open: false }, more);
    this.classList = { add() {}, remove() {}, toggle() {}, contains: (name) => this.className.split(" ").includes(name) };
  }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(""); }
  set textContent(text) { this.children = []; this.own = String(text); }
  get firstElementChild() { return this.children[0] ?? null; }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  appendChild(node) { this.append(node); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.own = ""; this.append(...nodes); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  addEventListener() {}
  setAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  contains(node) { return node === this; }
  scrollIntoView() {}
  focus() {}
  click() {}
}

test("the answer panel writes that source, and keeps a site's own words for the guide and the desk", LIMIT, (t) => {
  listed(t);
  stand(t, { document: { createElement: () => new El(), querySelector: () => null } });
  t.after(() => connect(null));
  connect({ get: createState });
  const made = {}, answers = new Answers((id) => (made[id] ??= new El()), () => "kreuzberg", () => {});
  const one = answers.begin("May I keep a parrot?");
  running.heard({ title: "Kreuzberg: Pets: yes", lines: [], from: { source: "site", label: LABELS.site, by: "Lindenhof Homes", date: DAY }, sources: [] });
  running.heard({ title: "From the guide", lines: ["x"], says: "says the Ankommen registration guide", sources: [] });
  answers.unwait(one);
  one.host.append(new El({ own: "Pets are allowed.", className: "ns-msg bot" }));
  answers.finish(one);
  assert.deepEqual(one.host.children.map((c) => c.textContent), ["Pets are allowed.", "The free AI model: it wrote these words. It can be wrong.",
    "Kreuzberg: Pets: yesAnother site: from the company's own site, Lindenhof Homes (demo company), 25 Dec 2026", "From the guidexAnother site: the Ankommen registration guide."]);
});

// ---- the first line of an answer that a press asked for ----
const EDGE = 100, GAP = 12; // where the scrolling page starts, and how far its first panel stands below that
let visits = 0;
/** The real page with one scrolling page and its open panel. ask, card: what the company's site and the answers site say. */
async function visit(t, { ask, card }) {
  const made = {}, listeners = {}, get = (id) => (made[id] ??= new El({ id }));
  const page = new El({ className: "page", scrollTop: 0, getBoundingClientRect: () => ({ top: EDGE, bottom: EDGE + 300 }) });
  const looked = [], panel = (name) => new El({
    getBoundingClientRect: () => ({ top: EDGE + GAP - page.scrollTop, bottom: EDGE + 900 }),
    scrollIntoView: ({ block }) => { looked.push([name, block]); if (block === "start") page.scrollTop = GAP; },
  });
  const parts = { ".page": page, ".pan:not(#assistant)": panel("panel"), "#check": panel("check") };
  get("pages").querySelector = (selector) => (get("pages").innerHTML ? parts[selector] ?? null : null);
  const kept = new Map(), store = { get length() { return kept.size; }, key: (i) => [...kept.keys()][i] ?? null, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
  directory.lines = null;
  t.after(() => (directory.lines = null));
  stand(t, {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: new El(), head: new El(), activeElement: null, getElementById: get, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new El()), createElement: () => new El(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    },
    addEventListener() {}, sessionStorage: store, localStorage: { ...store, getItem: () => null, setItem() {} },
    fetch: async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? structuredClone(DIRECTORY) : { features: [] }) }),
  });
  const real = { ...partners };
  Object.assign(partners, { ask, card });
  t.after(() => Object.assign(partners, real));
  await import("../js/ui/dom.js?integrate4=" + ++visits);
  t.after(() => connect(null));
  const fire = (type, event = {}) => { for (const listener of listeners[type] ?? []) listener({ type, preventDefault() {}, target: new El(), ...event }); };
  return {
    page, looked, fire, get, shown: () => words(get("pages").innerHTML), html: () => get("pages").innerHTML,
    press(action, id) { const button = new El({ dataset: { action, id } }); button.closest = (selector) => (selector === "[data-action]" ? button : null); fire("click", { target: button }); },
  };
}
/** A site whose answer comes when the test says so. */
function slowly(reply) {
  let give;
  const come = new Promise((done) => { give = done; });
  return { ask: async (request) => (await come, reply(request)), give: () => give() };
}

const PETS = (request) => request.refs.map((ref) => ({ ref, known: true, pets: "yes", as_of: DAY }));
// BH-020
test("the answer to a pressed question stands at its first line, also when he scrolled down to Send it", LIMIT, async (t) => {
  const site = slowly(PETS), page = await visit(t, { ask: site.ask });
  page.press("open", "kreuzberg");
  page.press("ask", "pets");
  await until(() => page.html().includes('data-action="send"'), "the consent card");
  page.fire("wheel");
  page.page.scrollTop = 79; // down to "Send it", as on a phone
  page.press("send");
  await until(() => page.html().includes('class="asking"'), "the line while it asks");
  assert.equal(page.page.scrollTop, 79, "it stays where he pressed while the page asks");
  site.give();
  await until(() => page.shown().includes("Pets: yes"), "the answer");
  await until(() => page.page.scrollTop === GAP, "the first line");
  assert.deepEqual(page.looked.at(-1), ["panel", "start"]);
});

test("who scrolls while the page asks keeps his place, and an answer that is seen from its top does not move", LIMIT, async (t) => {
  for (const [at, hand] of [[140, true], [0, false]]) {
    const site = slowly(PETS), page = await visit(t, { ask: site.ask });
    page.press("open", "kreuzberg");
    page.press("ask", "pets");
    await until(() => page.html().includes('data-action="send"'), "the consent card");
    page.press("send");
    await until(() => page.html().includes('class="asking"'), "the line while it asks");
    if (hand) page.fire("wheel");
    page.page.scrollTop = at;
    site.give();
    await until(() => page.shown().includes("Pets: yes"), "the answer");
    for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
    assert.equal(page.page.scrollTop, at);
  }
});

test("the answer card's answer stands at its first line too", LIMIT, async (t) => {
  const site = slowly(({ ref }) => ({ ref, known: true, by: "card", as_of: DAY, answers: { cats: "yes" } })), page = await visit(t, { card: site.ask });
  page.press("open", "marzahn");
  page.press("ask", "pets");
  await until(() => page.html().includes('id="code"'), "the field for the code");
  page.get("code").value = "FW-7K2M";
  page.press("code");
  await until(() => page.html().includes('data-action="card-send"'), "the consent card");
  page.press("card-send");
  page.page.scrollTop = 200;
  site.give();
  await until(() => page.shown().includes("Pets: yes"), "the answer");
  await until(() => page.page.scrollTop === GAP, "the first line");
});

test("what is new about the open questions stands at its first line after each Send it", LIMIT, async (t) => {
  const site = slowly(PETS), page = await visit(t, { ask: site.ask });
  const flat = { ...running.get().flats.find((f) => f.id === "kreuzberg"), sample: false };
  const state = putTo({ ...running.get(), flats: [flat], at: "list", back: true }, ["kreuzberg"], "pets", { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" }, DAY);
  running.update(openPanel(state, null));
  page.press("keep-check");
  await until(() => page.html().includes('data-action="keep-send"'), "the consent card");
  page.page.scrollTop = 110;
  page.press("keep-send", /data-action="keep-send" data-id="([^"]+)"/.exec(page.html())[1]);
  await until(() => page.html().includes('class="asking"'), "the line while it asks");
  site.give();
  await until(() => page.shown().includes("Kreuzberg: Pets: yes."), "what is new");
  await until(() => page.page.scrollTop === GAP, "the first line");
  assert.deepEqual(page.looked.at(-1), ["check", "start"]);
});
