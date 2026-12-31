// Fix round 1 on the weak points: what the five lenses found on pull request 8. The document, the list of owners,
// the register and the partners are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directory } from "../js/directory.js";
import { partners } from "../js/ui/partners.js";
import { allView } from "../js/ui/views/all.js";
import { cityPanel } from "../js/ui/views/city.js";
import { signRow } from "../js/ui/views/signs.js";
import * as store from "../js/ui/store.js";
import { HOMES, neighbours } from "../js/world/houses.js";
import { takeAllPlans } from "./plans_taken.mjs";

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

// A second company for the test only: the Marzahn sample names Frau Weber.
const TWO = [...OWNERS, { name: "Frau Weber", domain: "weber.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const UNITS = { "lindenhof.example": [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: true, pets: "yes", as_of: "2026-12-22" }], "weber.example": [{ ref: "WS-103", known: true, pets: "no", as_of: "2026-12-22" }] };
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
async function visit(t, { ask = ({ domain }) => UNITS[domain], owners = OWNERS } = {}) {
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
  await import(`../js/ui/dom.js?weak4=${++visits}`);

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

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const CARD = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "Flat WS-101: Are pets allowed?" };
const SITE = /from the company's own site/;
const held = () => {
  let release;
  const reply = new Promise((done) => (release = done));
  return { ask: ({ domain }) => reply.then(() => UNITS[domain]), release: () => release() };
};
const press = (page, data) => page.click(data);
const onList = async (t, more) => {
  const page = await visit(t, more);
  await press(page, { action: "list" });
  await press(page, { action: "all", id: "pets" });
  return page;
};

// BH-026, BH-009
test("a flat answered before the press keeps its plain row: no way, no door and no bird above its answer", () => {
  const got = { pets: { value: "yes", label: "from the company's own site", by: "Lindenhof Homes", date: "2026-12-22" } };
  const flats = [{ id: "a", name: "A", ref: "WS-101" }, { id: "b", name: "B", ref: "WS-102", got }];
  const rows = lanes(allView({ flats, all: { fact: "pets", fixed: true, cards: [], notes: [], sending: ["lindenhof.example"], flight: { at: Date.now(), to: { a: CARD }, back: {} } } }));
  assert.ok(rows.a.classes.includes("flies"), "premise: the asked flat's bird flies");
  assert.deepEqual(rows.b.classes, [], "no flight classes");
  assert.doesNotMatch(rows.b.inside, /class="way"|<em>/);
  assert.doesNotMatch(rows.b.text, /By message|you send it/);
  assert.match(rows.b.text, /^B: .*from the company's own site, Lindenhof Homes/);
});

// BH-015
test("only the second card changed after it was shown: nothing goes to either company, and the page says so", async (t) => {
  const page = await onList(t, { owners: TWO });
  await press(page, { action: "remove", id: "marzahn" }); // the flat on the second card
  await press(page, { action: "list" });
  await page.press("Ask all two");
  assert.deepEqual(page.sent, []);
  assert.match(page.shown(), /Something changed since you read the card\. Nothing was sent\./);
});

// BH-018
test("one press is one step: one Undo takes back the answers of both companies", async (t) => {
  const page = await onList(t, { owners: TWO });
  await page.press("Ask all three");
  assert.equal(page.sent.length, 2, "premise: two companies");
  await press(page, { action: "list" });
  assert.equal(page.shown().match(new RegExp(SITE, "g")).length, 3, "premise: all three answered");
  await press(page, { action: "undo" });
  assert.doesNotMatch(page.shown(), SITE);
});

// BH-026, BH-014
test("after Do not send the button counts only the flats the press still deals with", async (t) => {
  const page = await onList(t, { owners: TWO });
  assert.deepEqual(amber(page.html()), ["Ask all three"]);
  await press(page, { action: "all-decline", id: "lindenhof.example" });
  assert.deepEqual(amber(page.html()), ["Ask one flat"]);
  await press(page, { action: "all", id: "side" });
  assert.deepEqual(amber(page.html()), ["Ask all three"], "a new question starts again");
  await press(page, { action: "all-decline", id: "lindenhof.example" });
  await press(page, { action: "all-decline", id: "weber.example" });
  assert.deepEqual(amber(page.html()), [], "nothing left to ask at a site, so no button");
});

// BH-012
test("a card that agrees with the company's site adds no sentence, one that differs says the site stands", () => {
  const answer = { value: "yard", source: "site", by: "Lindenhof Homes", date: "2026-12-22" };
  const site = store.siteSaid(store.createState(), "kreuzberg", "side", { answer });
  const card = (side) => store.cardSaid(site, "kreuzberg", { known: true, answers: { side }, as_of: "2026-12-22" }, "2026-12-24").said;
  assert.equal(card("yard"), null);
  assert.match(card("street"), /^The card says: street side\. Lindenhof Homes's site said yard side .* and that stands\.$/);
});

// BH-026
test("a new question asked while one is on its way keeps its own cards when the old reply comes", async (t) => {
  const { ask, release } = held();
  const page = await onList(t, { ask });
  await page.press("Ask all three");
  await press(page, { action: "all", id: "side" });
  const before = page.html();
  assert.match(words(before), /Flats WS-101, WS-102: Does the bedroom face/, "premise: the new card");
  release();
  await soon();
  assert.match(page.shown(), /Flats WS-101, WS-102: Does the bedroom face/);
  assert.deepEqual(amber(page.html()), ["Ask all three"]);
});

// BH-026, BH-015
test("a new question typed right after the press: the old press sends nothing and draws no flight", async (t) => {
  const page = await onList(t);
  page.get("all").value = "Is there a lift?";
  const first = press(page, { action: "all-send" });
  await Promise.all([first, press(page, { action: "all" })]);
  assert.deepEqual(page.sent, []);
  assert.doesNotMatch(page.html(), /class="lane[^"]*flies/);
});

// BH-034, BH-036
test("the headline of the unknown-company sign keeps a company's name with a full stop whole", () => {
  const says = "St. Georg Wohnen does not know this flat.";
  const html = signRow({ sample: false })({ id: "x", check: "company_unknown", kind: "hard", says, source: "St. Georg Wohnen", date: "2026-12-22" });
  assert.ok(html.includes(`<b>${says}</b>`), html);
});

/* The look */
const px = (rule) => +new RegExp(`(?:^|\\})${rule.replace(".", "\\.")}\\{[^}]*?font-size:([\\d.]+)px`, "m").exec(css)[1];

// No behavior in BEHAVIORS.md fits: the sizes are a look of the taste board, what a person reads to decide is at least 17 px.
test("the quoted line of the listing is at least 17 px, the explaining rest at least 14 px", () => {
  assert.ok(px(".fit q") >= 17);
  assert.ok(px(".fit small") >= 14);
});

// BH-024
// Order of 27 December, part 7: "wider than high" is what puts the map beside the panel, not 860 px of width. Where it
// stands then, at every size, is measured in sheet_stops_cases_test.mjs.
test("the flat map stands beside the panel by the shape of the screen, not by 860 px of width", () => {
  assert.match(css, /#sky svg\{display:block;width:100%;height:46dvh;padding-top:64px\}/, "on a phone the map stands under the top bar, not behind it");
  assert.match(css, /#sky svg\{[^}]*position:absolute/, "beside the panel it has its own place");
  assert.doesNotMatch(css, /@media\(min-width:860px\)\{#sky svg\{/);
  assert.doesNotMatch(css, /#sky text/, "the captions are page text under the map, so they do not grow with it");
});

// BH-024
test("the flat map of a sample holds every house it draws, so none is cut", async (t) => {
  const page = await visit(t);
  for (const [id, home] of Object.entries(HOMES)) {
    await press(page, { action: "open", id });
    for (let i = 0; i < 200 && !page.get("sky").innerHTML.includes('class="near"'); i++) await soon();
    const svg = page.get("sky").innerHTML;
    const reach = -Number(/viewBox="(-[\d.]+) /.exec(svg)?.[1]);
    const houses = [...svg.matchAll(/<rect class="near"[^>]*x="([^"]+)" y="([^"]+)"[^>]*translate\(([^ ]+) ([^)]+)\) rotate\(([^)]+)\)/g)];
    assert.equal(houses.length, neighbours(home).filter((b) => b.dist < 90).length, "premise: every house is read");
    for (const [, x, y, cx, cy, turn] of houses) {
      const cos = Math.cos((turn * Math.PI) / 180), sin = Math.sin((turn * Math.PI) / 180);
      for (const [dx, dy] of [[x, y], [-x, y], [x, -y], [-x, -y]]) {
        const far = Math.max(Math.abs(+cx + dx * cos - dy * sin), Math.abs(+cy + dx * sin + dy * cos));
        assert.ok(far <= reach, `${id}: a house at ${far.toFixed(1)} m, the map reaches ${reach} m`);
      }
    }
  }
});

// BH-005
test("the panel is Kitas and school: the school first, then the Kitas nearest first", () => {
  const state = store.openPanel(store.open(store.createState(), "kreuzberg"), "kids");
  const html = cityPanel(state.flats.find((f) => f.id === "kreuzberg"), "kids");
  assert.match(html, /<b>Kitas and school<\/b>/);
  assert.deepEqual([...html.matchAll(/<div><i class="no"[^>]*>\d<\/i><span>([^<]*)<small>/g)].map((m) => m[1]), ["Hunsrück-Grundschule", "Schokokids", "AWO Wassertropfen", "KOTTI e.V."]);
  assert.match(html, /Primary school of this address\. <span class="who" data-who="page">This page:<\/span> computed from Berlin school catchment 2026\/27<\/small><\/span><b>516 m/, "the school's source stands next to its distance");
});

// No behavior in BEHAVIORS.md fits: the room under a button and the ground of the tabs are a look of references 09_ask and 12_ask_all.
// Changed by the order of 28 December: the 12 px between the blocks of a panel come from the panel (plan_panel_fix_cases_test.mjs
// measures them), so "Do not send" has no margin of its own, which would double them.
test("Do not send stands clear by the panel's one gap, and nothing shows through the flat tabs", () => {
  assert.doesNotMatch(css, /\.pan \.sent\+\.pill\{[^}]*margin/);
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /<div id="strip"><\/div><div id="pages">/, "nothing scrolls under the tabs");
  assert.doesNotMatch(css, /\.page>\.tabs/);
});
