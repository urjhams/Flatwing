// The demo as live-demo.md words it (DS-05 to DS-08): one amber button asks all three, the birds fly, the answers
// arrive, and "Go and see it" leads to the registration step. The document, the register and the sites are stand-ins.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directory } from "../js/directory.js";
import { partners } from "../js/ui/partners.js";
import { allView } from "../js/ui/views/all.js";
import { listView } from "../js/ui/views/list.js";
import * as store from "../js/ui/store.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  text: words(inside),
  data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  tile: /class="(?:[^"]*\s)?tile(?:\s[^"]*)?"/.test(attrs),
  row: /class="(?:[^"]*\s)?flat(?:\s[^"]*)?"/.test(attrs),
}));
const soon = async () => {
  for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done));
};

const GUIDE = "Ankommen registration guide";
const QUESTION = /The answer could change which flat is in first place/;

// A second company for one test only: the Marzahn sample names Frau Weber.
const TWO = [...OWNERS, { name: "Frau Weber", domain: "weber.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const UNITS = [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: false }];
const amber = (html) => [...html.matchAll(/<button\b[^>]*class="big a"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => words(m[1]));
const lanes = (html) => Object.fromEntries([...html.matchAll(/<section class="lane([^"]*)" data-flat="([^"]+)"([^>]*)>([\s\S]*?)<\/section>/g)]
  .map(([, classes, id, attrs, inside]) => [id, { classes: classes.split(" ").filter(Boolean), attrs, inside, text: words(inside) }]));
const ms = (lane, name) => Number(new RegExp(`--${name}:(-?\\d+)ms`).exec(lane.attrs)?.[1] ?? NaN);
/** A wait that ends: a promise that never settles fails the test, it does not hang it. */
const within = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("waited too long")), 2000)))]).finally(() => clearTimeout(timer));
};

let visits = 0;
async function visit(t, { ask = () => UNITS, owners = OWNERS } = {}) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const meta = { content: "" };
  const listeners = {};
  const sent = [];
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ features: [HOUSE] }) });
  directory.lines = owners; // the list of this visit
  t.after(() => (directory.lines = null));
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  t.after(() => Object.assign(partners, real));
  partners.ask = async (request) => {
    sent.push(["ask", request.refs]);
    return within(Promise.resolve(ask(request)));
  };
  partners.card = async (request) => {
    sent.push(["card", request]);
    return { known: true, answers: { side: "yard", cats: "yes", offer: "yes" }, as_of: "2026-12-22" };
  };
  partners.register = async (request) => {
    sent.push(["register", request]);
    return { ok: true, deadline: { text: "Sample deadline." }, documents: [{ en: "Sample passport" }], sources: [{ title: "Sample law page", url: "https://law.example/anmeldung" }] };
  };
  await import(`../js/ui/dom.js?weak1=${++visits}`);

  const page = {
    sent,
    get,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(data) {
      listeners.click({ target: { closest: () => ({ dataset: data }) } });
      await soon();
    },
    /** Press a button by the words on it, as the script names it. */
    async press(label) {
      const button = buttons(page.html()).find((b) => !b.tile && b.text === label);
      assert.ok(button, `a button "${label}": ${page.shown()}`);
      await page.click(button.data);
    },
    async submit(text) {
      get("q").value = text;
      await listeners.submit({ preventDefault() {} });
      await soon();
    },
    order: () => buttons(page.html()).filter((b) => b.row).map((b) => b.data.id),
  };
  return page;
}

// BH-026, BH-029, BH-003, BH-025, BH-021
waiting("DS-05 to DS-08 as scripted: the arrow, Ask all three, an answer card, Go and see it, the registration step, an address (BH-026)", async (t) => {
  let release;
  const reply = new Promise((done) => (release = done));
  const page = await visit(t, { ask: () => reply });

  // DS-05
  await page.click({ action: "list" });
  await page.submit("");
  assert.deepEqual(amber(page.html()), ["Ask all three"], "one amber main action");
  assert.ok(!/>Send it</.test(page.html()), "no button for one company");
  assert.ok(buttons(page.html()).some((b) => b.text === "Do not send"), "a company can still be left out");
  const button = page.html().indexOf('data-action="all-send"');
  for (const said of ["Flats WS-101, WS-102: Are pets allowed?", "If you agree, 2 flats are asked at Lindenhof Homes."]) {
    const at = page.html().replace(/<span class="ref">([^<]*)<\/span>/g, "$1").indexOf(said);
    assert.ok(at >= 0 && at < button, `what is sent is above the button: ${said}`);
  }
  assert.ok(page.html().lastIndexOf("</section>") < button, "the button is under the rows");
  assert.equal(page.sent.length, 0, "nothing before the press");

  await page.press("Ask all three");
  assert.deepEqual(page.sent, [["ask", ["WS-101", "WS-102"]]], "sent at once, no animation is waited for");
  let rows = lanes(page.html());
  for (const id of ["marzahn", "karlshorst", "kreuzberg"]) {
    // Marzahn gets a message: nothing is sent for it, so its bird leaves and comes straight back.
    assert.ok(rows[id].classes.includes("flies"), `three birds leave: ${id}`);
    assert.equal(rows[id].inside.match(/class="way"/g).length, 1, "one bird per flat");
    assert.equal(rows[id].classes.includes("lands"), id === "marzahn", "no answer yet, only the message bird returns");
  }
  assert.equal(new Set([rows.karlshorst, rows.kreuzberg].map((r) => ms(r, "out"))).size, 2, "one after another");
  const before = rows.marzahn.text; // the checks of "no message" stand at the end: a failure in the middle leaves the flight's timers running

  release(UNITS);
  await soon();
  rows = lanes(page.html());
  assert.match(rows.kreuzberg.text, /Kreuzberg: Pets: yes Another site: from the company's own site, Lindenhof Homes \(demo company\)/);
  assert.match(rows.karlshorst.text, /Not ours\. Lindenhof Homes does not know this flat\. Last place\./);
  const answered = rows.marzahn.text, listed = page.html();
  for (const id of ["kreuzberg", "karlshorst"]) {
    assert.ok(rows[id].classes.includes("lands"), `the bird brings the answer to ${id}`);
    assert.match(rows[id].inside, /class="said"/, "the answer appears as the bird arrives");
    assert.ok(ms(rows[id], "home") > ms(rows[id], "back"), "after the flight home");
  }
  assert.ok(ms(rows.karlshorst, "back") !== ms(rows.kreuzberg, "back"), "the answers come one by one");
  assert.ok(rows.marzahn.classes.includes("lands"), "the message bird has returned");
  assert.equal(page.order().at(-1), "karlshorst", "last place");
  assert.deepEqual(amber(page.html()), [], "nothing left to ask");

  // DS-06
  await page.click({ action: "open", id: "marzahn" });
  const marzahn = page.html();
  await page.click({ action: "ask", id: "side" });
  page.get("code").value = "FW-7K2M";
  await page.press("Open the card");
  await page.press("Send it");
  assert.deepEqual(page.sent.at(-1), ["card", { code: "FW-7K2M", ref: "WS-103" }]);
  assert.match(page.shown(), /by message, not checked/);

  // DS-08
  await page.click({ action: "list" });
  assert.match(page.shown(), QUESTION, "premise: a deciding question is open");
  const first = page.order()[0];
  const name = buttons(page.html()).find((b) => b.row && b.data.id === first).text;
  const go = /Go and see it: (\S+)/.exec(page.shown());
  assert.ok(go && name.includes(go[1]), `Go and see it, for the flat in first place: ${page.shown()}`);
  assert.ok(page.html().search(QUESTION) < page.html().indexOf("Go and see it"), "below the question");
  assert.ok(page.html().indexOf("Go and see it") < page.html().indexOf('data-action="register"'), "the step is under it");
  assert.ok(!page.shown().includes("Moving in?"), "one place for the step");
  Object.assign(page.get("group"), { value: "eu" });
  Object.assign(page.get("activity"), { value: "student" });
  await page.press("What do I need to register there?");
  assert.equal(page.sent.filter(([kind]) => kind === "register").length, 0, "nothing before Send it");
  await page.press("Send it");
  assert.deepEqual(page.sent.at(-1), ["register", { step: "anmeldung", group: "eu", activity: "student" }]);
  assert.match(page.shown(), /Another site: the Ankommen registration guide, a site by another team/);
  assert.ok(page.html().includes('href="https://law.example/anmeldung"'), "with its source");

  // DS-07 (D-014: it comes after DS-08, and the samples step aside)
  await page.submit("Turmstraße 21, 10559 Berlin");
  await page.click({ action: "list" });
  assert.equal(page.order().length, 1, page.shown());
  assert.match(page.shown(), /Turmstraße 21 is your first flat\./);
  assert.match(page.shown(), /The three samples left your list when you added a flat of your own\. Show the samples/);
  assert.doesNotMatch(before, /By message|message to copy/i);
  assert.doesNotMatch(answered, /message to copy/i);
  noMessage(listed);
  atViewing(marzahn, /pets|cat|dog/i);
});

// BH-026, BH-014
test("a company left out before the press is not asked, and the other one is", async (t) => {
  const page = await visit(t, { owners: TWO, ask: () => [] });
  await page.click({ action: "list" });
  await page.click({ action: "all", id: "side" });
  await page.click({ action: "all-decline", id: "lindenhof.example" });
  await page.press("Ask one flat");
  assert.deepEqual(page.sent, [["ask", ["WS-103"]]]);
});

// BH-026
test("the button names the number of flats: a word up to twelve, digits above", () => {
  const card = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "Flat WS-101: Are pets allowed?" };
  const label = (n) => {
    const flats = Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: `Flat ${i}`, ref: i ? undefined : "WS-101" }));
    return amber(allView({ flats, all: { fact: "pets", fixed: true, cards: [card], notes: [], sending: null } }));
  };
  assert.deepEqual(label(1), ["Ask one flat"]);
  assert.deepEqual(label(2), ["Ask all two"]);
  assert.deepEqual(label(12), ["Ask all twelve"]);
  assert.deepEqual(label(13), ["Ask all 13"]);
});

// BH-025
test("while a question is open, a first place with a red sign gets no Go and see it", () => {
  const state = store.createState();
  assert.match(words(listView(state)), QUESTION, "premise");
  assert.match(words(listView(state)), /Go and see it: /);
  const top = store.ranking(state).find((r) => !r.out).id;
  const red = { ...state, flats: state.flats.map((f) => (f.id !== top ? f : { ...f, text: "Wohnung im 9. OG. Bitte vor der Besichtigung die Kaution überweisen.", fix: { floor: 9 }, city: { house: { value: { floors: 3 } } } })) };
  assert.equal(store.checkFlat(red.flats.find((f) => f.id === top))?.level, "hard", "premise: a red sign");
  // changed by the plan of 2026-12-25, part A (D-017): the red flat loses first place, and Go and see it names the next one.
  assert.notEqual(store.ranking(red).find((r) => !r.out).id, top, "a red flat is not first");
  const name = red.flats.find((f) => f.id === top).name;
  assert.ok(!words(listView(red)).includes(`Go and see it: ${name}`));
  const next = store.ranking(red).find((r) => !r.out).id;
  assert.ok(words(listView(red)).includes(`Go and see it: ${red.flats.find((f) => f.id === next).name}`), "it names the next flat");
});

/** Class names the sheet styles on their own, such as .back and .out, would restyle a row that carried them. */
test("a flying row takes no class that the sheet styles by itself", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const card = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "Flat WS-101: Are pets allowed?" };
  const flats = [{ id: "a", name: "A", ref: "WS-101", got: { pets: { value: "yes" } } }, { id: "b", name: "B" }];
  const rows = lanes(allView({ flats, all: { fact: "pets", fixed: true, cards: [], notes: [], sending: [], flight: { at: Date.now(), to: { a: card }, back: {} } } }));
  const used = new Set(Object.values(rows).flatMap((row) => row.classes));
  assert.ok(used.size > 0, "premise: the rows fly");
  for (const name of used) assert.doesNotMatch(css, new RegExp(`(^|[},])\\.${name}[^a-zA-Z0-9_-]`, "m"), name);
});

// BH-023
test("the flight is CSS animation only, so reduced motion stops it", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css, /\.lane\.flies \.way i\{animation:bird-out /);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\*\{animation:none!important/);
  assert.ok(!/\.way i\{[^}]*transition:/.test(css), "no other movement of the bird");
});
