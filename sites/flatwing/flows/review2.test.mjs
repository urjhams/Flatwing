// Findings of the second review of the page lane, one test or more for each. Stand-ins only: no browser and no
// network. Every city figure here is a sample made up for the test.
import test from "node:test";
import assert from "node:assert/strict";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { bySide } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as store from "../js/ui/store.js";
import { read_reply } from "../js/reply.js";
import { partners } from "../js/ui/partners.js";
import { flatView } from "../js/ui/views/flat.js";
import { fitView } from "../js/ui/views/fit.js";
import { listView } from "../js/ui/views/list.js";
import { startView } from "../js/ui/views/start.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { addText, seeing } from "./see_flat.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

// The kit's runtime is copied in before serving: a stand-in takes its place.
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js")
    ? { url: "data:text/javascript,export const sameOriginAsset = () => ''; export class ActionBridgeClient {}", shortCircuit: true } : next(specifier, context)),
});
const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const soon = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
const PAY = "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.";
const HARD = "Don't pay and don't send your ID";
const DAY = "2026-12-23";

const flatOf = (state, id) => state.flats.find((f) => f.id === id) ?? assert.fail(`no flat ${id}`);
const reply = (state, id, fact, text) => store.replied(state, id, fact, read_reply(text, { flat: id, fact, date: DAY }), DAY);
const site = (state, id, fact, value) => store.siteSaid(state, id, fact, { answer: { value, source: "site", by: "Lindenhof Homes", date: DAY } });
const unknown = (state, id, fact) => store.siteSaid(state, id, fact, { company: { name: "Lindenhof Homes", onList: true, knows: false, date: DAY } });
const house = (label) => ({ id: label, label, at: [389000, 5820000], lonLat: [13.34, 52.52], area: "011001" });
const NOISE = (quiet = 40, loud = 65) => ({ noise: { value: bySide(quiet, loud), source: "Sample noise map", date: "2022" } });
/** A pasted listing whose address the register knows. */
function add(state, text) {
  const next = addText(state, text);
  const flat = next.flats.at(-1);
  return flat.looking ? store.found(next, flat.id, [house(flat.query)]) : next;
}
const listing = (street, rent = 700, more = "") => `Schöne Wohnung\n${street}\n10559 Berlin\nKaltmiete: ${rent} €\nWohnfläche: 50 m²\nFernwärme${more}`;
const only = (state, ...ids) => state.flats.filter((f) => !ids.includes(f.id)).reduce((s, f) => store.removeFlat(s, f.id), state);
const list = (state) => words(listView(store.open(state, "list")));
const view = (state, id) => words(flatView(store.open(state, id)));
const headline = (state, id) => words(flatView(store.open(state, id)).match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)[1]);
const ladder = (state, id, fact, more = {}) => {
  const card = { fact, consent: null, unchecked: null, ...more };
  const html = flatView(store.openAsk(store.open(state, id), card));
  return html.slice(html.indexOf('class="pan"'));
};

// BH-025
test("a yes by message to Really on offer? does not block Go and see it: it is checked there", () => {
  let state = store.createState();
  state = site(state, "kreuzberg", "genuine", "yes");
  state = site(state, "kreuzberg", "side", "yard");
  state = reply(state, "kreuzberg", "heating", "1");
  state = unknown(state, "karlshorst", "genuine");
  state = reply(state, "marzahn", "genuine", "1");
  state = reply(state, "marzahn", "side", "1");
  state = reply(state, "marzahn", "heating", "1");
  assert.match(list(state), /Go and see it: Marzahn/);
  assert.match(list(state), /Whether this flat is really on offer\./);
  assert.doesNotMatch(list(state), /Is Marzahn really on offer\?/);
});

// BH-025
test("two flats of the visitor's own reach Go and see it by replies of 1", () => {
  let state = only(store.createState());
  state = add(state, listing("Turmstraße 21"));
  state = add(state, listing("Sonnenallee 100", 800));
  for (const id of ["added-1", "added-2"]) {
    state = store.learned(state, id, NOISE(), false);
    for (const fact of ["genuine", "side", "heating"]) state = reply(state, id, fact, "1");
  }
  assert.match(list(state), /Go and see it: /);
});

// BH-011
test("on a flat the visitor added, the answer about the bedroom moves the ranking and the headline", () => {
  let state = store.learned(add(store.createState(), listing("Turmstraße 21")), "added-1", NOISE(), false);
  const score = (s) => store.ranking(s).find((r) => r.id === "added-1").mid;
  const yard = reply(state, "added-1", "side", "1");
  const street = reply(state, "added-1", "side", "2");
  assert.ok(score(yard) > score(state) && score(state) > score(street), `${score(yard)} > ${score(state)} > ${score(street)}`);
  assert.equal(flatOf(yard, "added-1").facts.night_db.value, 40);
  assert.equal(flatOf(street, "added-1").facts.night_db.value, 65);
  assert.match(headline(yard, "added-1"), /Sleep in the quiet/);
  assert.match(headline(street, "added-1"), /bedroom gets the street/);
});

// BH-011
test("on a flat the visitor added, heating that does not run rules it out", () => {
  const state = reply(add(store.createState(), listing("Turmstraße 21")), "added-1", "heating", "2");
  assert.equal(store.ranking(state).find((r) => r.id === "added-1").out, true);
});

// BH-011
test("an answer about the bedroom that comes before the noise map counts once the map answers, also after Undo", () => {
  let state = reply(add(store.createState(), listing("Turmstraße 21")), "added-1", "side", "2");
  assert.match(headline(state, "added-1"), /bedroom is on the street side/);
  state = store.learned(state, "added-1", NOISE(), false);
  assert.equal(flatOf(state, "added-1").facts.night_db?.value, 65);
  assert.ok(!flatOf(state, "added-1").open.some((q) => q.id === "side"));
  const back = store.undo(state);
  assert.equal(flatOf(back, "added-1").facts.night_db, undefined);
  assert.ok(flatOf(back, "added-1").open.some((q) => q.id === "side"), "the question is open again");
});

test("a yard bedroom behind a loud wall is not called the street, and not called quiet", () => {
  let state = store.learned(add(store.createState(), listing("Turmstraße 21")), "added-1", NOISE(55, 68), false);
  state = reply(state, "added-1", "side", "1");
  assert.doesNotMatch(headline(state, "added-1"), /gets the street|Sleep in the quiet/);
  assert.match(headline(state, "added-1"), /yard/);
});

// BH-042
test("a flat its company does not know goes last, whatever was asked", () => {
  let state = store.createState();
  state = { ...state, wants: { quiet: 0, sun: 0, commute: 0, cost: 0, bike: 0, late: 1 } };
  // changed by the plan of 2026-12-25, part A (D-017): a red flat is never first, so its listing's signs are dismissed first.
  for (const sign of store.checkFlat(flatOf(state, "karlshorst")).signs.filter((s) => s.kind === "hard")) state = store.dismiss(state, "karlshorst", sign.id);
  assert.equal(store.ranking(state)[0].id, "karlshorst", "premise");
  const after = store.partnerSaid(state, "pets", [], [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: DAY }]);
  assert.equal(store.ranking(after).at(-1).id, "karlshorst");
  assert.doesNotMatch(list(after), /(Is|in) Karlshorst[^.]*\?|Go and see it: Karlshorst/);
  const dismissed = store.dismiss(after, "karlshorst", "company_unknown");
  assert.equal(store.ranking(dismissed)[0].id, "karlshorst", "That is not what it says takes it back");
});

// BH-032
test("the right code takes the sign of another listing away, with and without answers", () => {
  for (const answers of [{ side: "yard" }, {}]) {
    let state = store.cardSaid(store.createState(), "marzahn", { ref: "WS-103", other_listing: true }, DAY).state;
    assert.equal(store.checkFlat(flatOf(state, "marzahn")).level, "hard", "premise");
    state = store.cardSaid(state, "marzahn", { ref: "WS-103", known: true, answers, as_of: DAY, by: "card" }, DAY).state;
    assert.notEqual(store.checkFlat(flatOf(state, "marzahn")).level, "hard");
    assert.doesNotMatch(view(state, "marzahn"), new RegExp(HARD));
    assert.doesNotMatch(flatView(store.open(state, "marzahn")), /class="tile [qa] bad"/, "the red tile, which says the warning, is gone too");
    assert.equal(store.checkFlat(flatOf(store.undo(state), "marzahn")).level, "hard", "Undo");
  }
});

// BH-035
test("money asked in a reply is kept for a flat that was added by its address only", () => {
  let state = add(store.createState(), "Warschauer Straße 30");
  state = reply(state, "added-1", "genuine", PAY + " Dann ist der Termin für Sie reserviert.");
  assert.equal(store.checkFlat(flatOf(state, "added-1"))?.level, "hard");
  assert.match(list(state), /Don't pay yet/);
  // The warning is said by the red "Really on offer?" tile.
  const red = /class="tile q bad"[^>]*aria-label="[^"]*"/.exec(flatView(store.open(state, "added-1")))?.[0] ?? "";
  assert.ok(red.replace(/&#39;/g, "'").includes(HARD), red);
  const fit = words(fitView(store.openFit(store.open(state, "added-1"))));
  assert.ok(fit.includes(HARD) && fit.includes(PAY), fit);
  assert.match(fit, /There is no listing text/);
  assert.ok(words(ladder(state, "added-1", "genuine")).includes(PAY), "the sentence is quoted in the ladder");
});

// BH-032
test("the sign of another listing also shows on a flat added by address, once it has a listing number", () => {
  let state = store.listingNumber(add(store.createState(), "Warschauer Straße 30"), "added-1", "160384221");
  state = store.cardSaid(state, "added-1", { ref: "160384221", other_listing: true }, DAY).state;
  assert.equal(store.checkFlat(flatOf(state, "added-1"))?.level, "hard");
  assert.match(list(state), /Don't pay yet/);
});

// BH-041
test("a question about a reply is asked in the ladder with the line, Yes and No, and is no red stop", () => {
  const LINE = "Bitte bringen Sie die Kaution zur Besichtigung mit.";
  const state = reply(store.createState(), "marzahn", "viewings", LINE);
  const html = ladder(state, "marzahn", "viewings");
  assert.ok(words(html).includes(LINE), words(html));
  assert.match(html, /data-action="confirm"/);
  assert.match(html, /data-action="dismiss"/);
  assert.doesNotMatch(html, /class="stop"/);
  const id = html.match(/data-action="dismiss" data-id="([^"]+)"/)[1];
  assert.doesNotMatch(words(ladder(store.dismiss(state, "marzahn", id), "marzahn", "viewings")), /Does this line ask/);
});

// BH-041
test("a sign that was dismissed is gone from the ladder too", () => {
  const state = reply(store.createState(), "marzahn", "viewings", PAY);
  const html = ladder(state, "marzahn", "viewings");
  assert.ok(words(html).includes(PAY) && /Pay nothing/.test(words(html)), words(html));
  const id = html.match(/data-action="dismiss" data-id="([^"]+)"/)[1];
  assert.doesNotMatch(words(ladder(store.dismiss(state, "marzahn", id), "marzahn", "viewings")), /Pay nothing/);
});

test("a flat that is already let is called taken, one the company does not know is called not theirs", () => {
  const taken = reply(store.createState(), "marzahn", "genuine", "2");
  assert.match(headline(taken, "marzahn"), /taken/i);
  assert.doesNotMatch(headline(taken, "marzahn"), /Not theirs/);
  const card = store.cardSaid(store.createState(), "marzahn", { known: true, answers: { offer: "no" }, as_of: DAY }, DAY).state;
  assert.doesNotMatch(headline(card, "marzahn"), /Not theirs/);
  const theirs = site(unknown(store.createState(), "karlshorst", "genuine"), "karlshorst", "genuine", "no");
  assert.match(headline(theirs, "karlshorst"), /Not theirs/);
});

const NUMBERED = listing("Turmstraße 21", 700, "\nAnbieter: Lindenhof Homes, Wohnung WS-101\nAnzeigennummer: 160384221");

// BH-009, BH-029
test("a pasted listing keeps its numbers: the company is asked by its flat number, the card by the listing number", async () => {
  const state = add(store.createState(), NUMBERED);
  const flat = flatOf(state, "added-1");
  assert.equal(flat.ref, "WS-101");
  assert.equal(flat.adNumber, "160384221");
  const html = ladder(state, "added-1", "side", { code: "FW-7K2M" });
  assert.match(words(html), /FW-7K2M, listing 160384221/);
  assert.doesNotMatch(startView(state), /data-id="added-1"/, "it is not a sample");
});

waiting("BH-325 the panel of a flat whose owner has an agent holds no code field", () => {
  const state = add(store.createState(), NUMBERED);
  assert.doesNotMatch(words(ladder(state, "added-1", "side")), /A code from the chat/);
});

// BH-029
test("the listing number of a portal link counts, and the company is never asked with a portal's number", () => {
  const linked = add(store.createState(), "https://www.immobilienscout24.de/expose/160384221\n" + listing("Turmstraße 21", 700, "\nAnbieter: Lindenhof Homes"));
  assert.equal(flatOf(linked, "added-1").adNumber, "160384221");
  assert.equal(flatOf(linked, "added-1").ref, undefined);
  const other = add(store.createState(), listing("Turmstraße 21", 700, "\nÄhnliche Anzeigen:\nAnzeigen-ID: 999999999"));
  assert.equal(flatOf(other, "added-1").adNumber, undefined, "a number under other offers is not this flat's");
});

const CITY_HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Moabit", plr_nr: "01100101" } };

let visits = 0;
/** The running page on a stand-in document. `heat` is what the city's heat plan says about the block. */
async function visit(t, { heat } = {}) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const listeners = {};
  const document = { body: { className: "" }, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
    const features = layer.startsWith("adressen") ? [CITY_HOUSE] : layer.startsWith("waermeplanung") && heat ? [{ properties: { hauptenergiequell: heat } }] : [];
    return { ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features, journeys: [] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  t.after(() => Object.assign(partners, real));
  await import(`../js/ui/dom.js?second=${++visits}`);
  const page = {
    get,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
      await soon();
    },
    async paste(text) {
      get("q").value = "";
      await seeing(async () => {
        listeners.paste({ preventDefault() {}, target: Object.assign(get("q"), { id: "q" }), clipboardData: { getData: () => text } });
        await listeners.submit({ preventDefault() {} });
        await soon();
      });
    },
  };
  return page;
}

// BH-029
test("a listing without a number has a field for it, and the code box follows", async (t) => {
  const page = await visit(t);
  await page.paste(listing("Turmstraße 21"));
  await page.click("ask", "side");
  assert.match(page.html(), /<input id="adno"/);
  page.get("adno").value = "160384221";
  await page.click("adno");
  assert.match(page.html(), /<input id="code"/);
  page.get("code").value = "FW-7K2M";
  await page.click("code");
  assert.match(page.shown(), /FW-7K2M, listing 160384221/);
});

test("the ladder shows what the listing says, and never says it does not", () => {
  const state = add(store.createState(), listing("Turmstraße 21", 700, "\nHaustiere sind erlaubt.\nDas Schlafzimmer liegt zum Hof."));
  for (const [fact, line] of [["pets", "Haustiere sind erlaubt."], ["side", "Das Schlafzimmer liegt zum Hof."]]) {
    const text = words(ladder(state, "added-1", fact));
    assert.ok(text.includes(line), text);
    assert.doesNotMatch(text, /Neither answers/);
  }
  assert.match(words(ladder(state, "added-1", "viewings")), /found no line about this in the listing/i);
});

// PG-07 (a)
test("an added address gets the heating of its block, so another kind of heating is asked about", async (t) => {
  const page = await visit(t, { heat: "Gas" });
  await page.paste(listing("Turmstraße 21"));
  await page.click("offer");
  assert.match(page.shown(), /The listing names district heating, the city has gas for the block/);
  assert.match(page.shown(), /waermeplanung\), a figure for the block, date not known/);
});

// BH-036: no source gives the rents nearby yet, so the page says that the rent is not compared.
test("on an added address the page says that the rent is not compared", async (t) => {
  const page = await visit(t);
  await page.paste(listing("Turmstraße 21", 300));
  await page.click("offer");
  assert.match(page.shown(), /rent is not compared/i);
  await page.click("open", "marzahn");
  await page.click("offer");
  assert.doesNotMatch(page.shown(), /rent is not compared/i);
});

const ask = async (page, typed) => {
  await page.click("list");
  page.get("all").value = typed;
  await page.click("all");
  return page.shown();
};

// BH-026
test("a question that only holds a word of a fixed one stays the visitor's own", async (t) => {
  for (const typed of ["Do I have to pay a viewing fee?", "Is the flat still free of mould?", "Is there a pet deposit?", "Do the neighbours have dogs that bark?",
    "Are dogs forbidden?", "Can I see the river from the balcony?", "Is there a dog park nearby?", "Is it still available in March for two people?", "Are pets allowed? Is there a lift?"]) {
    const page = await visit(t);
    const shown = await ask(page, typed);
    assert.doesNotMatch(page.html(), /data-action="all-send"/, typed);
    assert.ok(shown.includes(typed), `${typed}: ${shown}`);
  }
});

// BH-026
test("a whole question that means an offered one asks that one, and says so", async (t) => {
  for (const [typed, asked] of [["Can I bring my cat?", "Are pets allowed?"], ["Are cats allowed?", "Are pets allowed?"], ["Is it still available?", "Is it really on offer?"],
    ["Is the bedroom on the yard?", "Does the bedroom face the street or the yard?"], ["When can I see the flat?", "When can it be viewed?"], ["Which floor is it on?", "Which floor is it on?"]]) {
    const page = await visit(t);
    const shown = await ask(page, typed);
    assert.match(page.html(), /data-action="all-send"/, typed);
    assert.ok(shown.includes(asked), `${typed}: ${shown}`);
    if (typed !== asked) assert.ok(shown.includes(`You typed "${typed}"`), `${typed}: ${shown}`);
  }
});

test("the close button of the ladder has a cross", () => {
  const html = ladder(store.createState(), "marzahn", "side");
  assert.doesNotMatch(html, /undefined/);
  assert.match(html, /aria-label="Close"><svg[^>]*><path d="M/);
});

// BH-013
test("a public page never asks an address on the visitor's own machine", async (t) => {
  const asked = [];
  for (const [name, value] of Object.entries({ location: { hostname: "flatwing.pages.dev" }, fetch: async (url) => (asked.push(String(url)), { ok: false, status: 404 }) })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await assert.rejects(partners.ask({ domain: "lindenhof.example", refs: ["WS-101"] }));
  await assert.rejects(partners.card({ code: "FW-7K2M", ref: "WS-103" }));
  assert.deepEqual(asked.filter((url) => /localhost|127\.0\.0\.1/.test(url)), []);
});

// DS-00, BH-013
test("an answer that comes after Start over changes nothing and throws nothing", async (t) => {
  const thrown = [];
  const note = (error) => thrown.push(error);
  process.on("unhandledRejection", note);
  t.after(() => process.off("unhandledRejection", note));

  const ways = {
    "a site": async (page) => { await page.click("ask", "side"); await page.click("send"); },
    "a card": async (page) => { await page.click("ask", "side"); page.get("code").value = "FW-7K2M"; await page.click("code"); await page.click("card-send"); },
    "all flats": async (page) => { await page.click("list"); await page.click("all", "side"); await page.click("all-send", "lindenhof.example"); },
  };
  for (const [way, press] of Object.entries(ways)) {
    for (const fails of [false, true]) {
      const page = await visit(t);
      let done;
      const held = new Promise((resolve, reject) => (done = () => (fails ? reject(new Error("down")) : resolve())));
      partners.ask = () => held.then(() => [{ ref: "WS-101", known: true, bedroom: "yard", as_of: DAY }]);
      partners.card = () => held.then(() => ({ ref: "WS-101", known: true, answers: { side: "yard" }, as_of: DAY, by: "card" }));
      await page.click("open", "kreuzberg");
      await press(page);
      await page.click("home");
      await page.click("restart");
      done();
      await soon();
      await page.click("open", "kreuzberg");
      assert.doesNotMatch(page.shown(), /Yard side|did not answer/, way);
      assert.doesNotMatch(page.html(), /data-action="undo"/, way);
    }
  }
  assert.deepEqual(thrown.map(String), []);
});
