// Fix round 1 of the review of pull request 20: what the assistant may write in its own words, which flats "Quiet nights"
// compares, what "Start over" sets back, night hints that could not be read, who may be asked, and which wall's name wins.
// No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { registerActions } from "../agents/site-actions.js";
import { connect, page as link } from "../agents/page_link.js";
import { refusalOf } from "../js/message.js";
import { read_reply } from "../js/reply.js";
import { Answers } from "../js/ui/assistant.js";
import { addText, answer, createState, found, learned, open, ranking, replied, siteSaid } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { bySide, cityOf, readCase } from "../tests/noise_sun.mjs";
import { tileWords } from "../js/ui/views/city.js";

const LIMIT = { timeout: 20_000 };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => inTime(actions.get(name).execute(args));

/** Stand in for a global for one test. */
function standIn(t, name, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
}

/** As much of an element as a message block uses. */
class El {
  constructor(tag) { Object.assign(this, { tag, className: "", children: [], parent: null, dataset: {}, own: "", listeners: {} }); }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(" "); }
  set textContent(text) { this.own = String(text); this.children = []; }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  replaceWith(node) { node.parent = this.parent; this.parent.children = this.parent.children.map((c) => (c === this ? node : c)); }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  focus() { El.focused = this; }
  scrollIntoView() { El.shown = this; }
  all(tag) { return this.children.flatMap((c) => [...(c.tag === tag ? [c] : []), ...c.all(tag)]); }
}

/** The assistant's answer runs in this state. blocks() ends the answer and gives the blocks under it. */
function answering(t, state = createState()) {
  standIn(t, "document", { createElement: (tag) => new El(tag) });
  const answers = new Answers(() => undefined, () => "list", () => {});
  answers.paint = () => {};
  const holder = { state };
  connect({ get: () => holder.state, update: (next) => (holder.state = next) });
  t.after(() => connect(null));
  answers.begin("Write to the owner");
  const { host } = answers.running;
  return { answers, blocks() { host.textContent = ""; host.append(Object.assign(new El("p"), { own: "Here it is." })); answers.finish(answers.running); return host.children.slice(2); } };
}

/* 1. The assistant's own words */

const KITCHEN = { flat: "marzahn", question: "Ist eine Einbauküche dabei?", meaning: "Is there a fitted kitchen?" };
const DEMANDS_MONEY = "Bitte bestätigen Sie, dass ich die Kaution heute überweise.";
// "nur die Zahl, 0 = Erdgeschoss" is the page's own way to answer about the floor.
const FORBIDDEN = /zahl(?!, 0 = Erdgeschoss)|überweis|kaution|miete im voraus|vorkasse|gebühr|provision|iban|konto|paypal|western union|bargeld|ausweis|\bpass\b|schufa|unterschr|vertrag|zusage|verbindlich|garant|ich nehme|ich miete|\bpay|transfer|deposit|\bfee|commission|\bbank|account|id card|passport|\bsign|contract|commit|guarantee|i will take|i accept/i;

// BH-010
test("an own question on money, papers or a promise is refused, in German and in English, in either text", LIMIT, () => {
  const why = "it is about money, papers or a promise.";
  const german = ["Kann ich die Miete zahlen?", "Soll ich es überweisen?", "Soll ich es ueberweisen?", "Wie hoch ist die Anzahlung?", "Wie hoch ist die Mietkaution?", "Geht die Miete im Voraus?",
    "Nehmen Sie Vorkasse?", "Gibt es Gebühren?", "Fällt eine Provision an?", "Wie ist Ihre IBAN?", "Auf welches Konto?", "Geht PayPal?", "Geht Western  Union?", "Nehmen Sie Bargeld?",
    "Brauchen Sie meinen Ausweis?", "Brauchen Sie meinen Pass?", "Brauchen Sie meinen Personalausweis?", "Brauchen Sie die SCHUFA?", "Reicht mein Gehaltsnachweis?", "Wo kann ich unterschreiben?",
    "Wann kommt der Mietvertrag?", "Reicht Ihnen meine Zusage?", "Ist das verbindlich?", "Garantieren Sie das?", "Ich nehme die Wohnung, ja?", "Dann nehme ich sie, ja?", "Ich miete sie, ja?",
    "Sind 500 € in Ordnung?", "Sind €500 in Ordnung?", "Sind fünfhundert Euro in Ordnung?", "Kau\u{AD}tion?", "Kau-tion?", "K a u t i o n?", "Ｋａｕｔｉｏｎ?"];
  const english = ["Can I pay today?", "Can I transfer it?", "How much is the deposit?", "Is there a fee?", "Is there a commission?", "Which bank?", "Which account?", "Do you need my ID card?", "Do you need my ID?",
    "Do you need my passport?", "Do you need a payslip?", "Where do I sign?", "When do I get the contract?", "Can I commit now?", "Can you guarantee it?", "I will take it, yes?", "I'll take it, yes?", "I accept, yes?", "Is $500 fine?"];
  for (const text of german) assert.equal(refusalOf(text, "Is there a balcony?"), why, text);
  for (const text of english) assert.equal(refusalOf("Gibt es einen Balkon?", text), why, text);
});

// BH-010, BH-037
test("an own question with a link, an address, a number to call, more than 200 characters or two sentences is refused", LIMIT, () => {
  const contact = "it holds a link, an e-mail address or a phone number.";
  for (const text of ["Siehe https://example.org?", "Siehe www.example.org?", "Siehe example.org?", "Schreiben Sie an ich@example.org?", "Rufen Sie 0170 1234567 an?", "Rufen Sie +49 30 123456 an?"]) {
    assert.equal(refusalOf(text, "Is there a balcony?"), contact, text);
    assert.equal(refusalOf("Gibt es einen Balkon?", text), contact, text);
  }
  assert.equal(refusalOf("a".repeat(201), "Is there a balcony?"), "it is longer than 200 characters.");
  assert.equal(refusalOf("a".repeat(200), "Is there a balcony?"), null);
  for (const text of ["Gibt es einen Balkon? Ich komme morgen.", "Ich komme morgen. Gibt es einen Balkon?", "Gibt es einen Balkon?Ich komme", "Gibt es einen Balkon\nIch komme morgen"]) assert.equal(refusalOf(text, "Is there a balcony?"), "it has more than one sentence.", text);
  for (const text of ["Gibt es einen B\u{430}lkon?", "Gibt es einen B4lkon?"]) assert.equal(refusalOf(text, "Is there a balcony?"), "it is not written in plain letters.", text);
});

// BH-010
test("an ordinary own question is not refused", LIMIT, () => {
  for (const text of ["Ist eine Einbauküche dabei?", "Passt mein Fahrrad in den Keller?", "Kann ich am 24.12.2026 um 18:30 Uhr kommen?", "Ist im 3. OG ein Bad, z. B. mit Fenster?", "Wie hoch ist die Miete?", "Sind es ca. 60 m² inkl. Balkon?", "Liegt die Wohnung in 10243 Berlin?"]) {
    assert.equal(refusalOf(text, "Is there a fitted kitchen?"), null, text);
  }
});

/* 2. "Quiet nights" where the city has no point on the yard side */

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
/** An address with this night figure, open. */
function put(state, address, value) {
  const next = addText(state, address + ", 10243 Berlin"), { id } = next.flats.at(-1);
  const there = found(next, id, [{ id, label: address + ", 10243 Berlin", at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]);
  return open(learned(there, id, { noise: { value, source: "Sample map", date: "2022" } }, false), id);
}
const QUIET = { quiet: 1, sun: 0, commute: 0, cost: 0, bike: 0, late: 0 };
/** Two addresses: the first with a calculated street and no point on the yard side, the second louder on both. */
function noYard() {
  const first = put(createState(), "Oranienstraße 25", { ...bySide(50, 50), yard: null, points: 1 });
  const both = put(first, "Turmstraße 21", bySide(58, 66));
  return { state: { ...both, wants: QUIET }, id: first.at, louder: both.at };
}

// BH-010, D-018
test("while the bedroom may be at the back without a point, the flat stands below a louder flat that has a figure", LIMIT, () => {
  const { state, id, louder } = noYard();
  assert.deepEqual(ranking(state).map((r) => [r.id, r.noNight]), [[louder, false], [id, true]]);
  assert.equal(Object.values(tileWords(state.flats.find((f) => f.id === id), "night")).join(" "), "50 dB at night", "premise: the question's answer is the figure");
  assert.match(words(listView({ ...state, at: "list" })), /could not be compared for Oranienstraße 25: the city has no figure for the yard wall, and the bedroom side is open\./);
});

// BH-010, D-018
test("once the bedroom is known to be on the side without a point, the flat is not praised, and the list names that wall", LIMIT, () => {
  const { state, id, louder } = noYard();
  const yard = answer(state, id, { side: "yard" });
  assert.deepEqual(ranking(yard).map((r) => [r.id, r.noNight]), [[louder, false], [id, true]]);
  assert.match(words(listView({ ...yard, at: "list" })), /Quiet nights could not be compared for Oranienstraße 25: the city has no figure for the bedroom's wall\./);
  assert.deepEqual(ranking(answer(state, id, { side: "street" })).map((r) => [r.id, r.noNight]), [[id, false], [louder, false]]);
});

/* 3 and 4. The running page: "Start over", and night hints that could not be read */

/** The running page with a recorded house. "hints.down" says whether the file with the hints answers. */
let visits = 0;
async function visit(t, name) {
  const one = readCase(name), city = cityOf(one), elements = {}, listeners = {}, sounds = [], tags = [], hints = { down: false, asked: 0 };
  const element = () => ({ innerHTML: "", textContent: "", value: "", offsetWidth: 130, offsetHeight: 50, dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (elements[id] ??= element());
  // The buttons that choose where one listens from: what is marked on them is what the visitor sees.
  const through = ["outside", "tilted", "closed"].map((id) => ({ dataset: { id }, setAttribute(_, value) { this.pressed = value; } }));
  get("pages").querySelectorAll = (selector) => (selector.includes("through") ? through : []);
  const [street, number] = one.address.split(/ (?=\d)/);
  const POINT = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  const baked = { date: "2026-12-25", bars: [["bar", one.at[0] + 20, one.at[1]]], cobbles: {} };
  const node = () => ({ connect: (to) => to, start() {}, frequency: {}, gain: { value: 0, setTargetAtTime: (value) => sounds.push(value) } });
  class AudioContext { sampleRate = 40; currentTime = 0; resume() {} createBuffer() { return { getChannelData: () => ({ set() {} }) }; } createBufferSource = node; createBiquadFilter = node; createGain = node; }
  standIn(t, "document", { body: { className: "", appendChild: (tag) => tags.push(tag) }, createElement: element, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) });
  standIn(t, "AudioContext", AudioContext);
  standIn(t, "innerWidth", 390);
  standIn(t, "innerHeight", 844);
  standIn(t, "fetch", async (from) => {
    const url = String(from);
    if (url.endsWith("night.json")) {
      hints.asked++;
      return hints.down ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => baked };
    }
    const read = url.includes("adressen_berlin") ? { features: [POINT] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [], areas: {}, berlin: {}, groups: [], shops: [] };
    return { ok: true, status: 200, json: async () => read };
  });
  const soon = async (times = 8) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
  await inTime(import("../js/ui/dom.js?pr20=" + ++visits));
  const add = async () => {
    get("q").value = one.address + ", 10243 Berlin";
    listeners.submit({ target: {}, preventDefault() {} });
    for (const end = Date.now() + 5000; !(link.get().flats.at(-1).city?.noise && !link.get().flats.at(-1).asking); await soon(1)) assert.ok(Date.now() < end, "the city answered");
    await soon();
  };
  const press = async (action, id) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(); };
  await add();
  return { add, press, sounds, hints, house: () => get("name").style.transform, names: () => tags.filter((tag) => tag.style.opacity === "1").map((tag) => words(tag.innerHTML)), from: () => through.find((b) => b.pressed === "true")?.dataset.id, said: () => words(get("pages").innerHTML) };
}

// This test comes first: the page keeps the file of the hints once it was read.
// BH-024
test("night hints that could not be read say so in one line, and are asked for again when the panel opens again", LIMIT, async (t) => {
  const page = await visit(t, "karl_marx_allee_90"), LINE = "The night hints could not be read just now.";
  page.hints.down = true;
  await page.press("panel", "night");
  assert.equal(page.said().split(LINE).length, 2, "the line stands once");
  assert.equal(page.hints.asked, 1, "and no second try while the panel stays open");
  page.hints.down = false;
  await page.press("panel", "sun"); await page.press("panel", "night");
  assert.equal(page.hints.asked, 2);
  assert.ok(!page.said().includes(LINE));
  assert.match(page.said(), /Worth a look at night 1 bar or pub within 100 m/);
  await page.press("panel", "sun"); await page.press("panel", "night");
  assert.equal(page.hints.asked, 2, "what was read is not asked for again");
});

// BH-001
test("Start over ends the sound and listens from outside again", LIMIT, async (t) => {
  const page = await visit(t, "karl_marx_allee_90");
  await page.press("panel", "night"); await page.press("listen", "street");
  const outside = page.sounds.at(-1);
  await page.press("through", "closed");
  assert.ok(page.sounds.at(-1) < outside, "premise: softer behind a closed window");
  assert.equal(page.from(), "closed");
  await page.press("restart");
  assert.equal(page.sounds.at(-1), 0, "nothing sounds on the start");
  await page.add(); await page.press("panel", "night");
  assert.equal(page.from(), "outside");
  await page.press("listen", "street");
  assert.equal(page.sounds.at(-1), outside);
});

/* 5. The names of the two walls in the 3D */

// The running page gets a stand-in 3D that hands out the function that draws the names.
const WORLD = "export function mountWorld(canvas, { onReady, onLabels }) { globalThis.pr20Names = onLabels; queueMicrotask(() => onReady({})); return new Proxy({}, { get: (_, name) => (name === 'then' ? undefined : () => (name === 'flyTo' ? Promise.resolve(true) : true)) }); }";
registerHooks({ resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL?.endsWith("/world_bridge.js") ? { url: "data:text/javascript," + encodeURIComponent(WORLD), shortCircuit: true } : next(specifier, context)) });

// BH-003, D-018
test("where the names of the two walls overlap, both are shown, whichever comes first", LIMIT, async (t) => {
  const page = await visit(t, "rathenaustrasse_47");
  await page.press("panel", "night");
  const far = { id: "mark0", title: "South-west wall", small: "not calculated" }, near = { id: "mark1", title: "North-east wall", small: "57 dB" };
  const draw = (...labels) => { globalThis.pr20Names(labels.map((l) => ({ kind: "roof", front: true, ...l }))); return page.names().sort(); }, both = ["North-east wall 57 dB", "South-west wall not calculated"];
  assert.deepEqual(draw({ ...far, left: 200, top: 300 }, { ...near, left: 215, top: 310 }), both);
  assert.deepEqual(draw({ ...near, left: 215, top: 310 }, { ...far, left: 200, top: 300 }), both);
  assert.deepEqual(draw({ ...far, small: "49 dB", left: 200, top: 300 }, { ...near, left: 215, top: 310 }), ["North-east wall 57 dB", "South-west wall 49 dB"], "two figures too");
  assert.deepEqual(draw({ ...far, left: 100, top: 300 }, { ...near, left: 290, top: 310 }).sort(), ["North-east wall 57 dB", "South-west wall not calculated"], "both where both have room");
  // The house's name stands just above: on a phone it took the place of both walls (Karl-Marx-Allee 90, Rathenaustraße 47).
  const house = { id: "house", title: "Rathenaustraße 47", small: "", kind: "house", left: 200, top: 260 };
  assert.deepEqual(draw({ ...far, left: 200, top: 314 }, { ...near, left: 200, top: 300 }, house), both);
  const [, , up] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(page.house());
  assert.ok(Number(up) - 10 + 8 <= 194 && Number(up) >= 170, "the house's name moves up with its arrow, clear of both names, and stays: " + up);
});

/* 6. Who the page may ask */

/** The page's own modules, without what is copied in: [path, text]. */
const modules = (folder) => readdirSync(new URL("../" + folder + "/", import.meta.url), { withFileTypes: true }).flatMap((one) =>
  (one.isDirectory() ? (one.name === "vendor" ? [] : modules(folder + "/" + one.name)) : one.name.endsWith(".js") ? [[folder + "/" + one.name, readFileSync(new URL("../" + folder + "/" + one.name, import.meta.url), "utf8")]] : []));

// BH-059. A module counts only when it takes askingRents from the module that asks the host: an own function of that name does not.
test("the page policy names GUTHMANN only when the page can ask it: through a consent card, or on the rent check panel", () => {
  const allowed = readFileSync(new URL("../_headers", import.meta.url), "utf8").includes("https://mcp.guthmann.estate");
  const asks = [...modules("js"), ...modules("agents")].filter(([, text]) => /import \{[^}]*\baskingRents\b[^}]*\} from "[./]+rent_sources\.js"/.test(text) && /\bawait askingRents\(/.test(text));
  assert.ok(allowed, "the page may ask it");
  assert.deepEqual(asks.map(([path]) => path), ["js/ui/rent_desk.js"], "one place asks it, after the consent card (plan_c.test.mjs)");
});
