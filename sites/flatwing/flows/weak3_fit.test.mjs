// "Really on offer?" read at a glance, and four places where the page said too little or too much: a card answer that
// lost, a question that was shortened, an address that is still to be chosen, and the picture without the 3D.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as store from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { addText, seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 5000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const fit = (id) => fitView(store.openFit(store.open(store.createState(), id)));
const rows = (html) => [...html.matchAll(/<div class="(?:no|hm)">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
const headline = (row) => words(/<b>([\s\S]*?)<\/b>/.exec(row)[1]);

// BH-034
test("the verdict stands directly under the title, before the signs", LIMIT, () => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    assert.match(fit(id), /<\/header>\s*<p class="(?:stop|say)"><b>[^<]+<\/b><\/p>\s*<div class="fit">/, id);
  }
  assert.match(words(/<p class="stop">([\s\S]*?)<\/p>/.exec(fit("karlshorst"))[1]), /^Don't pay and don't send your ID/);
});

// BH-034, BH-036
test("a sign's headline is its first sentence, and the rest stands below it", LIMIT, () => {
  const all = rows(fit("karlshorst"));
  assert.ok(all.length >= 3);
  for (const row of all) {
    assert.doesNotMatch(headline(row), /[.!?]\s+\p{Lu}/u, "one sentence: " + headline(row));
  }
  assert.equal(headline(all[0]), "The listing says floor 5, the city counts 3 floors for the house.");
  assert.match(all[0], /<\/b><small>Floors are sometimes added\. Ask when\.<\/small><q>Etage: 5\. OG<\/q>/);
});

// No behavior in BEHAVIORS.md fits: the order of the type sizes is a look of reference 17_does_it_fit.
test("the headline is larger than the quoted line and the rest", LIMIT, () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const size = (selector) => +new RegExp("(?:^|\\})" + selector.replace(".", "\\.") + "\\{[^}]*?font-size:([\\d.]+)px", "m").exec(css)[1];
  assert.ok(size(".fit q") < size(".fit b"));
  assert.ok(size(".fit small") < size(".fit b"));
});

// BH-036
test("the rent sign shows the figures it compares, each with its source and date", LIMIT, () => {
  const rent = words(rows(fit("karlshorst")).find((r) => /per m²/.test(r)));
  assert.match(rent, /This flat: 9\.58 € per m² \(690 € cold, 72 m²\)\. A demo: The sample listing, invented, date not known\./);
  assert.match(rent, /Others nearby ask: 16\.39 € per m²\. A public source: miet-check\.de, average for the postcode, 22 Dec 2026\./);
  assert.match(rent, /Rent index range: 6\.37 to 11\.93 € per m²\. Official table: Berlin rent index, 22 Dec 2026\./);
});

// BH-036
test("a figure the data does not hold is left out, and a corrected one says so", LIMIT, () => {
  let state = addText(store.createState(), "3 Zimmer\n10318 Berlin\nKaltmiete: 500 €\nWohnfläche: 72 m²");
  const city = { rent: { value: { nearby: 16 }, source: "Sample rents nearby", date: null } };
  state = { ...state, flats: state.flats.map((f) => (f.id === state.at ? { ...f, city } : f)) };
  const shown = () => words(rows(fitView(store.openFit(state))).join(" "));
  assert.match(shown(), /This flat: 6\.94 € per m² \(500 € cold, 72 m²\)\. An owner: The listing you pasted, date not known\./);
  assert.match(shown(), /Others nearby ask: 16\.00 € per m²\. A demo: Sample rents nearby, date not known\./);
  assert.doesNotMatch(shown(), /Rent index range/);
  state = store.correct(state, state.at, "size", "80");
  assert.match(shown(), /This flat: 6\.25 € per m² \(500 € cold, 80 m²\)\. You: Your correction, date not known\./);
});

const site = (value, fact) => store.siteSaid(store.createState(), "kreuzberg", fact, { answer: { value, source: "site", by: "Lindenhof Homes", date: "2026-12-24" } });
const card = (state, answers) => store.cardSaid(state, "kreuzberg", { known: true, answers, as_of: "2026-12-24" }, "2026-12-24");

// BH-029, BH-012
test("a card answer that loses to the company's site is said beside the answer that stands", LIMIT, () => {
  const { state, said } = card(site("street", "side"), { side: "yard" });
  assert.equal(said, "The card says: yard side. Lindenhof Homes's site said street side on 24 Dec 2026, and that stands.");
  assert.equal(state.flats.find((f) => f.id === "kreuzberg").got.side.value, "street");
  assert.equal(card(state, { side: "yard" }).said, said, "and said again when the card is sent again");
  assert.equal(card(site("only one cat", "pets"), { cats: "no" }).said,
    "The card says: no cats. Lindenhof Homes's site said “only one cat” on 24 Dec 2026, and that stands.");
  assert.equal(card(store.createState(), { side: "yard" }).said, null, "a card answer that is taken needs no sentence");
});

// BH-017
test("several matches: nothing says it is being looked up while the choice is open", LIMIT, () => {
  const state = addText(store.createState(), "Turmstr. 21");
  const match = (id, plz) => ({ id, label: "Turmstraße 21, " + plz + " Berlin", at: [0, 0] });
  const open = store.found(state, "added-1", [match("a", "10559"), match("b", "12623")]);
  const html = words(flatView(open));
  assert.match(html, /Which one do you mean\?/);
  assert.doesNotMatch(html, /looking it up|no figure/);
  assert.match(html, /The city's figures are read once you say which house\./);
  assert.match(words(flatView(store.choose(open, "a"))), /What the city knows/);
});

/* The running page */
const soon = () => new Promise((done) => setImmediate(done));
const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const ring = (e, n) => [[e - 8, n - 5], [e + 8, n - 5], [e + 8, n + 5], [e - 8, n + 5], [e - 8, n - 5]];
const BUILDING = { geometry: { type: "MultiPolygon", coordinates: [[ring(389000, 5820000)]] }, properties: { aog: 5 } };

let visits = 0;
async function visit(t, buildings = [BUILDING]) {
  const made = {};
  const listeners = {};
  const document = {
    body: { className: "night land" },
    getElementById: (id) => (made[id] ||= element()),
    querySelector: () => ({ content: "" }),
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ features: /gebaeude/.test(url) ? buildings : /adressen/.test(url) ? [HOUSE] : [] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?weak3=" + ++visits);
  const settle = async () => {
    for (let i = 0; i < 20; i++) await soon();
  };
  return {
    made,
    async add(text) {
      document.getElementById("q").value = text;
      await seeing(async () => { listeners.submit({ preventDefault() {} }); await settle(); });
    },
    async press(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
      await settle();
    },
  };
}

// BH-026
test("a question longer than 200 characters is shortened, and the page says so and shows what is asked", LIMIT, async (t) => {
  const page = await visit(t);
  // One offered question, so it stays in code; any other long question goes to the free assistant.
  const long = "Can I bring my cat? " + "It is old and very calm. ".repeat(10);
  await page.add(long);
  const shown = words(page.made.pages.innerHTML);
  assert.ok(shown.includes("Your question was longer than 200 characters, so it was shortened to: “" + long.slice(0, 200).trim() + "”"), shown);
  await page.add("Can I keep my cat?");
  assert.doesNotMatch(words(page.made.pages.innerHTML), /shortened/);
});

// BH-024
test("without the 3D a sample has a flat map of its house and the houses around it", LIMIT, async (t) => {
  const page = await visit(t);
  const map = async (id) => {
    await page.press("open", id);
    return page.made.sky.innerHTML;
  };
  const kreuzberg = await map("kreuzberg");
  assert.match(kreuzberg, /role="img" aria-label="Map of Kreuzberg, north is up/);
  assert.ok(kreuzberg.match(/class="near"/g).length > 10, "the houses around");
  assert.ok(kreuzberg.match(/class="own"/g).length >= 1, "the house itself is marked");
  assert.match(words(kreuzberg), /Berlin 3D building model \(LoD2\), read 22 Dec 2026/);
  assert.notEqual(await map("marzahn"), kreuzberg);
});

// BH-024
test("without the 3D an added address has a map of its own outline, and says what it has not", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add("Turmstr. 21, 10559 Berlin");
  const map = page.made.sky.innerHTML;
  assert.match(map, /aria-label="Map of Turmstr\. 21, north is up/);
  assert.match(map, /<polygon class="own"[^>]* points="-8,5 8,5 8,-5 -8,-5/);
  assert.match(words(map), /Turmstraße 21 Only this house is in the data: no neighbours, no streets\. Berlin city register of buildings \(ALKIS\)/);
});

// BH-024
test("with no outline for the house the map keeps the address point", LIMIT, async (t) => {
  const page = await visit(t, []);
  await page.add("Turmstr. 21, 10559 Berlin");
  // changed by plan part D1: the map with the address point stands where the drawing of any house stood
  assert.match(page.made.sky.innerHTML, /aria-label="Map of Turmstr\. 21, north is up, the address is marked"[^]*class="point"/);
  assert.doesNotMatch(page.made.sky.innerHTML, /class="own"/);
});
