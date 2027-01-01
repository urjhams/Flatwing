// Findings of the review of the page lane, one test for each. The running page is js/ui/dom.js on stand-ins:
// no browser and no network. Every city figure in these stand-ins is a sample made up for the test.
import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../js/ui/store.js";
import { page as link } from "../agents/page_link.js";
import { tileWords } from "../js/ui/views/city.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { addText, seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, " ").trim();
const soon = () => new Promise((done) => setImmediate(done));
const HARD = "Don't pay and don't send your ID";
const PAY = "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.";
const LISTING = "Schöne Wohnung\nTurmstraße 21\n10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 72 m²\nFernwärme";

const house = (n = 21, plz = "10559") => ({ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a" + n + plz, str_name: "Turmstraße", hnr: n, plz, ort_name: "Moabit", plr_nr: "01100101" } });
const WALL = { geometry: { type: "Polygon", coordinates: [[[389000, 5820000], [389010, 5820000], [389010, 5820010], [389000, 5820010], [389000, 5820000]]] }, properties: { bezgfk: "Wohnhaus" } };
/** What each source of the city answers. */
function reply(url, houses) {
  if (url.includes("bvg")) return { journeys: [{ legs: [{ plannedDeparture: "2027-01-12T08:30:00+01:00", plannedArrival: "2027-01-12T08:47:00+01:00", line: { name: "U9" } }] }] };
  const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
  if (layer.startsWith("adressen")) return { features: houses };
  if (layer.startsWith("alkis")) return { features: [WALL] };
  // changed by the plan of 2026-12-25, parts N and S (D-018, D-019): the points lie on the two sides, and roads run in front
  if (url.includes("dc_sonstigestr2022")) return { features: [[[388900, 5819985], [389100, 5819985]], [[388985, 5819900], [388985, 5820100]]].map((line) => ({ properties: { kfz: 900 }, geometry: { type: "LineString", coordinates: line } })) };
  if (layer.startsWith("ua_stratlaerm")) return { features: [[41, 5, 10], [41, 10, 5], [57, 5, 0], [57, 0, 5]].map(([ges_n, x, y]) => ({ properties: { x: 389000 + x, y: 5820000 + y, ges_n } })) };
  if (layer === "kita:kita") return { features: [{}, {}, {}, {}, {}, {}, {}] };
  if (layer === "schulen:schulen_esb") return { features: [{ properties: { esb: "0101" } }] };
  if (layer === "schulen:schulen") return { features: [{ properties: { schulname: "Sample School" }, geometry: { coordinates: [389433, 5820000] } }] };
  return { features: [] };
}

let visits = 0;
async function visit(t, { houses = [house()], status = 200, hold = false } = {}) {
  const lit = new Set();
  const element = (name) => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add: (c) => lit.add(name + "." + c), remove: (c) => lit.delete(name + "." + c) }, focus() {}, querySelector: () => null });
  const elements = {};
  const byId = (id) => (elements[id] ||= element(id));
  let start = "";
  Object.defineProperty(byId("land"), "innerHTML", { get: () => start, set: (html) => { start = html; byId("q").value = ""; byId("go").textContent = "Paste"; } });
  const listeners = {};
  const document = { body: { className: "night land" }, getElementById: byId, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const asked = [];
  const options = [];
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url, init) => {
    asked.push(String(url));
    options.push(init);
    if (hold) await held;
    return { ok: status === 200, status, json: async () => reply(String(url), houses) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?review=" + ++visits);

  const html = () => byId("land").innerHTML + byId("pages").innerHTML;
  const page = {
    asked,
    options,
    lit,
    html,
    box: byId("q"),
    isle: byId("isle"),
    shown: () => words(html()),
    sheet: () => words(byId("pages").innerHTML), // the start screen stays in the page, hidden
    release: async () => { release(); await soon(); await soon(); },
    async add(text) {
      byId("q").value = text;
      await seeing(async () => { await listeners.submit({ preventDefault() {} }); await soon(); });
    },
    type(text) {
      byId("q").value = text;
    },
    paste(text) {
      listeners.paste({ preventDefault() {}, target: Object.assign(byId("q"), { id: "q", value: "" }), clipboardData: { getData: () => text } });
    },
    async press(match) {
      const all = [...(html() + '<button data-action="home" aria-label="Start screen"></button>'
        // the samples' own buttons stand last, for when the start page has no tiles
        + '<button data-action="open" data-id="kreuzberg"></button><button data-action="open" data-id="karlshorst"></button><button data-action="open" data-id="marzahn"></button>').matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      const hit = all.find(([, attrs, inside]) => match.test(attrs + " " + words(inside)));
      assert.ok(hit, "a button " + match + " is on the page");
      const dataset = Object.fromEntries([...hit[1].matchAll(/data-(action|id)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
      listeners.click({ target: { closest: () => ({ dataset }) } });
      await soon();
    },
    document,
    elements,
    async change(field, value) {
      listeners.change({ target: { value, dataset: { field } } });
      await soon();
    },
  };
  return page;
}
// D-040: the tiles go. The figure of a question of the open flat, as the page says it.
const figureOf = (id) => { const state = link.get(), said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`; };
const flatOf = (state) => state.flats.at(-1);
const added = (text) => addText(store.createState(), text);

// Finding: a visitor could never have two flats of their own.
waiting("going to the start screen keeps the flats, a second one joins the first, and the start offers to continue with both (BH-263)", async (t) => {
  const page = await visit(t);
  await page.add("Turmstr. 21, 10559 Berlin");
  await page.press(/data-action="home"/);
  assert.equal(page.box.value, "", "the box is empty for the next flat");
  await page.add("Bachweg 9, 12099 Berlin");
  await page.press(/data-action="list"/);
  assert.match(page.shown(), /Turmstr\. 21/);
  assert.match(page.shown(), /Bachweg 9/);
  await page.press(/Add a flat/);
  await page.press(/data-action="list"/);
  assert.match(page.shown(), /Turmstr\. 21/);
  await page.press(/data-action="home"/);
  assert.match(page.shown(), /Continue with your 2 flats/);
  assert.doesNotMatch(page.shown(), /Start over/, "Start over is not on the start page");
});

// Findings: the tiles were dead buttons, and their figures had no source and no date. BH-005, BH-003
test("every tile opens its panel, and every figure stands with its source and date", async (t) => {
  const page = await visit(t);
  await page.press(/data-id="kreuzberg"/);
  // PG-19: the safety tile shows the rate against Berlin (464 against 74), as flat.test.mjs allows already.
  for (const [id, figure, date] of [["night", /39 or 60 dB/, /2022/], ["sun", /6\.8 h/, /2026-12-22|22 Dec 2026/], ["work", /13 min/, /2026-12-22|22 Dec 2026/], ["food", /151 m/, /2026-12-22|22 Dec 2026/], ["kids", /19/, /2026-12-22|22 Dec 2026/], ["safety", /464|6\.3/, /2025/]]) {
    assert.match(figureOf(id), figure, id);
    await page.press(new RegExp('data-id="' + id + '"'));
    const panel = words(page.html().slice(page.html().indexOf('class="pan"')));
    assert.match(page.html(), /class="pan"/, "a panel opens for " + id);
    assert.match(panel, date, "the panel of " + id + " has the date");
    assert.doesNotMatch(panel, /undefined|NaN|measured|dangerous/);
    await page.press(/aria-label="Close"/);
    assert.doesNotMatch(page.html(), /class="pan"/);
  }
});

test("safety stands beside Berlin's figure, for a police area", () => {
  const text = words(flatView({ ...store.open(store.createState(), "kreuzberg"), panel: "safety" }));
  assert.match(text, /On the street[^.]*464[^.]*Berlin 74/);
  assert.match(text, /At home[^.]*237[^.]*Berlin 272/);
  assert.match(text, /Your things[^.]*1,149[^.]*Berlin 580/);
  assert.match(text, /police area/);
  assert.match(text, /many visitors look worse/);
});

// Finding: nothing asked the city about an added address. BH-003, BH-004
test("an added address is told what the city knows, with source and date", async (t) => {
  const page = await visit(t);
  await page.add("Turmstr. 21, 10559 Berlin");
  assert.doesNotMatch(page.shown(), /looking it up/);
  assert.match(figureOf("night"), /41 or 57 dB at night/);
  await page.press(/data-id="night"/);
  assert.match(page.shown(), /41 dB.*2022/);
  await page.press(/aria-label="Close"/);
  assert.match(figureOf("work"), /17 min/);
  assert.match(figureOf("kids"), /7 Kitas/);
  await page.press(/data-id="kids"/);
  assert.match(page.shown(), /7 Kitas within 500 m.*date not known/);
  assert.match(page.shown(), /Sample School, 433 m.*2026\/27/);
});

test("Undo keeps what the city said after the step", () => {
  const found = store.found(added("Turmstr. 21, 10559 Berlin"), "added-1", [{ id: "a", label: "Turmstraße 21, 10559 Moabit" }]);
  const weighted = store.setWeight(found, "bike", 2);
  const told = store.learned(weighted, "added-1", { commute: { value: { minutes: 17 }, source: "s", date: "d" } }, false);
  const back = store.undo(told);
  assert.equal(flatOf(back).facts.commute_min.value, 17);
});

// Finding: "Really on offer?" was empty for all three samples. BH-034, BH-042
test("the samples have their invented listings, and Karlshorst does not fit", async (t) => {
  const page = await visit(t);
  await page.press(/data-id="karlshorst"/);
  await page.press(/data-action="offer"/);
  assert.ok(page.shown().includes(HARD), page.shown());
  assert.match(page.shown(), /floor 5, the city counts 3 floors/);
  assert.match(page.shown(), /Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €/);
  assert.doesNotMatch(page.shown(), /you pasted/);
  for (const id of ["kreuzberg", "marzahn"]) {
    const text = words(fitView({ ...store.open(store.createState(), id), panel: "offer" }));
    assert.doesNotMatch(text, /no listing text/, id);
    assert.ok(!text.includes(HARD), id);
  }
});

test("a corrected rent on the sample with central heating keeps its monthly cost", () => {
  const start = store.createState();
  const before = start.flats.find((f) => f.id === "karlshorst").facts.monthly_eur.value;
  const after = store.correct(start, "karlshorst", "rent", "700");
  assert.equal(after.flats.find((f) => f.id === "karlshorst").facts.monthly_eur.value, before + 10);
});

// Finding: Undo and removing a flat had no button. BH-018
test("a flat can be removed and Undo brings it back", async (t) => {
  const page = await visit(t);
  await page.press(/data-id="karlshorst"/);
  await page.press(/Remove this flat/);
  assert.doesNotMatch(page.sheet(), /Karlshorst/);
  await page.press(/data-action="undo"/);
  assert.match(page.sheet(), /Karlshorst/);
});

test("a sign that was rejected by mistake comes back with Undo, on the page", async (t) => {
  const page = await visit(t);
  await page.add(LISTING + "\n" + PAY);
  await page.press(/data-action="offer"/);
  await page.press(/That is not what it says/);
  assert.ok(!page.shown().includes(HARD));
  await page.press(/data-action="undo"/);
  assert.ok(page.shown().includes(HARD));
});

// Finding: a thousands comma was read as a decimal comma.
test("a rent is read the way the page and people write it", () => {
  const state = added(LISTING);
  for (const typed of ["1,150", "1.150", "1,150.00", "1.150,00", "1150 €", "1 150", "€1,150"]) {
    assert.equal(flatOf(store.correct(state, "added-1", "rent", typed)).rent, 1150, typed);
  }
  assert.equal(flatOf(store.correct(state, "added-1", "size", "78,5")).size, 78.5);
  assert.equal(store.correct(state, "added-1", "rent", "a lot"), state);
});

test("a field that is not a number gets a sentence", async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  await page.press(/data-action="offer"/);
  await page.change("rent", "a lot");
  assert.match(page.isle.textContent, /not a number/);
});

// Findings: a link that only shows an area was taken for an address, and a pin stayed "Pasted listing".
test("a map link is named by the house found, and an area is called a guess", async (t) => {
  const page = await visit(t);
  await page.add("https://www.google.com/maps/@52.5262,13.3425,17z");
  assert.match(page.html(), /aria-current="true"><i>[^<]*<\/i><span>Turmstraße 21<\/span><\/button>/);
  assert.match(page.shown(), /Turmstraße 21, 10559 Moabit/);
  assert.match(page.shown(), /area, not a pin.*Check that it is yours/);
});

// Finding: a price without cold or warm was not shown. BH-040
test("a price that says neither cold nor warm is shown and asked about", async (t) => {
  const page = await visit(t);
  await page.add("3 Zimmer in Karlshorst\n690 €\n10318 Berlin\n72 m²\nFernwärme");
  await page.press(/data-action="offer"/);
  assert.match(page.shown(), /690 €.*does not say if this is cold or warm/);
  await page.press(/It is the cold rent/);
  assert.match(page.html(), /data-field="rent" value="690"/);
  assert.doesNotMatch(page.shown(), /cold or warm/);
});

// Finding: the cut could take the "nicht" off a warning.
test("a very long text is cut after a whole sentence", () => {
  const warning = "Bitte zahlen Sie die Kaution vor der Besichtigung nicht.";
  const filler = "Schöne Wohnung mit Balkon. ".repeat(200);
  const head = (LISTING + "\n" + filler).slice(0, 4999 - warning.length + 6);
  const state = added(head.slice(0, head.lastIndexOf(".") + 1).padEnd(5000 - warning.length + 6, " ") + warning);
  assert.ok(!flatOf(state).text.includes("Kaution"), flatOf(state).text.slice(-80));
  assert.ok(!words(fitView({ ...state, panel: "offer" })).includes(HARD));
  const lines = added(LISTING + "\n" + "Balkon\n".repeat(800));
  assert.match(flatOf(lines).text, /Balkon$/, "without full stops it is cut after a whole line");
});

// Finding: a hard sign showed only inside the panel.
test("a hard sign is said on the flat and in the list, also next to Go and see it", () => {
  let state = added(LISTING + "\n" + PAY);
  // The warning is said by the red "Really on offer?" tile.
  assert.match(flatView(state).replace(/&#39;/g, "'"), /class="tile q bad"[^>]*aria-label="[^"]*Don't pay and don't send your ID/);
  assert.match(words(listView(store.open(state, "list"))), /don't pay/i);
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) state = store.removeFlat(state, id);
  state = store.answer(state, "added-1", { genuine: "yes" }, "test");
  const list = words(listView(store.open(state, "list")));
  // changed by the plan of 2026-12-25, part A (D-017): only a red flat is left, so nobody is sent to see it.
  assert.doesNotMatch(list, /Go and see it/);
  assert.ok(list.includes(HARD), list);
});

// Finding: a failed lookup of a flat that is gone still redrew the page.
test("a lookup that fails for a removed flat changes nothing", () => {
  const state = store.removeFlat(added("Turmstr. 21, 10559 Berlin"), "added-1");
  assert.equal(store.failed(state, "added-1"), state);
});

test("a flat that Undo brings back while it was looking is looked up again", async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("Turmstr. 21, 10559 Berlin");
  await page.press(/data-id="kreuzberg"/); // the flat is opened from its tab while it is looked up
  await page.press(/data-id="added-1"/);
  await page.press(/Remove this flat/);
  await page.release();
  await page.press(/data-action="undo"/);
  await soon();
  await page.press(/data-id="added-1"/);
  assert.doesNotMatch(page.shown(), /looking it up/);
});

test("a city that fails while the visitor types keeps the text", async (t) => {
  const page = await visit(t, { hold: true, status: 503 });
  await page.add("Turmstr. 21, 10559 Berlin");
  await page.press(/data-action="home"/);
  page.type("Sonnenallee 1");
  await page.release();
  assert.equal(page.box.value, "Sonnenallee 1");
});

// Finding: the panel did not show "Which one do you mean?" or the reason.
test("the open panel shows the choice and the reason", () => {
  const state = store.openFit(added(LISTING));
  const twice = store.found(state, "added-1", [{ id: "a", label: "Turmstraße 21, 10559 Moabit" }, { id: "b", label: "Turmstraße 21, 12623 Mahlsdorf" }]);
  assert.match(words(fitView(twice)), /Which one do you mean\?.*Mahlsdorf/);
  assert.match(words(fitView(store.found(state, "added-1", []))), /register does not know this address/);
});

// Finding: a long run of spaces froze the tab.
test("a paste with a very long run of spaces does not freeze the page", async (t) => {
  const page = await visit(t);
  const began = Date.now();
  page.paste("Kaltmiete 500 €" + String.fromCharCode(160).repeat(60_000) + "x");
  await page.add(page.box.value);
  assert.ok(Date.now() - began < 2000, "took " + (Date.now() - began) + " ms");
});

// Finding: a name, a phone number or a budget was sent to the city's server as an address.
test("only what reads like a street goes to the city's register", async (t) => {
  const page = await visit(t);
  await page.add("Kaltmiete: 500 €\n50 m²\nAnsprechpartner: Herr Meier 030 123 456");
  await page.add("My name is Anna Schmidt, my budget is 900");
  await page.add("Kaltmiete: 500 €\n50 m²\nHerr Meier 12");
  // The listing's text goes to the model (BH-264): its two addresses are not the city's register.
  assert.deepEqual(page.asked.filter((url) => !/\/sites\/flatwing\/agent-manifest\.json$|\/chat\/completions$/.test(url)), []);
  assert.match(page.shown(), /Pasted listing/);
  for (const address of ["Turmstr. 21", "turmstr 21", "Unter den Linden 5", "Straße des 17. Juni 135", "Wilhelmsaue 12"]) {
    assert.ok(flatOf(added(address)).looking, address);
  }
});

// Finding: a call to the city had no time limit.
test("every call to the city has a time limit", async (t) => {
  const limits = [];
  t.mock.method(AbortSignal, "timeout", (ms) => { limits.push(ms); return new AbortController().signal; });
  const page = await visit(t);
  await page.add("Turmstr. 21, 10559 Berlin");
  assert.ok(page.options.every((o) => o?.signal), "each request can be given up");
  assert.ok(limits.length && limits.every((ms) => ms <= 15_000));
});

// A figure of the city redraws the sheet. That must not take back what is being typed.
test("a figure that arrives while a field is being typed into leaves the typing", async (t) => {
  const page = await visit(t, { hold: true });
  await page.add(LISTING);
  await page.press(/data-action="offer"/);
  const successor = { value: "700", focus() {} };
  page.elements.pages.querySelector = () => successor;
  page.document.activeElement = { dataset: { field: "rent" }, value: "82" };
  await page.release();
  assert.equal(successor.value, "82");
});
