// Plan parts D3 and D4 of 2026-12-25. An answer starts at its first line, every answer and every figure names who said it in
// one vocabulary, and one line says whom the page asks and why while it works.
//   js/who_said.js         the vocabulary and the one function that decides it from the data's own source field
//   js/ui/asking.js        "Asking <whom> <why>", for the assistant's actions and the page's own buttons
//   js/ui/views/who.js     the source line as HTML; js/ui/assistant.js has it as nodes
//   js/ui/assistant.js     where an answer rests, the visitor's own scrolling, the card of the figures an answer repeats
// The page is the real one. The document (with a small layout: lines of 23 px, one scrolling page), the kit's runtime, the
// city and the companies are stand-ins: no browser, no network, no model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { registerActions } from "../agents/site-actions.js";
import * as berlin from "../js/berlin.js";
import { directory } from "../js/directory.js";
import { SOURCES } from "../js/flats.js";
import { LABELS } from "../js/ladder.js";
import { hintsNear } from "../js/night_hints.js";
import { AGES_SOURCE, blockAges, builtOf, PLACES_SOURCE, wohnlageOf } from "../js/rent_sources.js";
import { sunOf } from "../js/sun.js";
import { WINDOW_SOURCE } from "../js/walls.js";
import { demoOf, isNamed, kindOf, saidLine, WHO, whoSaid } from "../js/who_said.js";
import { aboutRefs, ASKING_CARD, ASKING_DESK, ASKING_GUIDE, askingAfter, askingFigure, askingLine, askingNear, askingSites, FIRST, isDown, LOOKING_UP, modelOf, noModel, notAnswered, READING_AGAIN, siteName, sourceOfPanel, statusLine, waiting } from "../js/ui/asking.js";
import { figuresIn } from "../js/ui/assistant.js";
import { putTo, whatIsNew } from "../js/ui/remember.js";
import { addText, cardSaid, createState, found, learned, onAfter, onAll, onCard, onDesk, onRents, open, openAsk, openPanel, replied, siteSaid } from "../js/ui/store.js";
import { read_reply } from "../js/reply.js";
import { registerPanel } from "../js/ui/views/after.js";
import { allView } from "../js/ui/views/all.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { addView } from "../js/ui/views/add.js";
import { cityPanel } from "../js/ui/views/city.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { keepView } from "../js/ui/views/keep.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";
import { startView } from "../js/ui/views/start.js";
import { whoLine, whoSmall, whoTag, whoWords } from "../js/ui/views/who.js";
import { DIRECTORY } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 8_000 }, DAY = "2026-12-25", EM_DASH = String.fromCharCode(8212);
const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
const LINES = DIRECTORY.map((line) => ({ ...line, agent: true }));
/** The directory as the page has it once it was read. */
function listed(t) {
  directory.lines = LINES;
  t.after(() => (directory.lines = null));
}
const flatOf = (state, id = state.at) => state.flats.find((f) => f.id === id);
/** The source lines in a piece of the page: [kind, the words after it]. Each kind is one of the vocabulary, with its own words. */
function whoIn(html) {
  return [...html.matchAll(/<span class="who" data-who="([^"]*)">([^<]*)<\/span>([^<]*)/g)].map(([, kind, name, says]) => {
    assert.ok(Object.hasOwn(WHO, kind), "outside the vocabulary: " + kind);
    assert.equal(name, WHO[kind] + ":", kind);
    return [kind, words(says)];
  });
}
const kindsIn = (html) => [...new Set(whoIn(html).map(([kind]) => kind))].sort();

// ---- 1. the vocabulary ----
test("the vocabulary is fixed: ten names, each with a mark of its own beside the words", LIMIT, () => {
  assert.deepEqual(Object.values(WHO), ["The city of Berlin", "Official table", "A public source", "Another site", "An owner", "You", "A demo", "The free AI model", "Your AI model", "This page"]);
  for (const kind of Object.keys(WHO)) assert.match(CSS, new RegExp(kind === "free" || kind === "own" ? "\\.who:is\\([^)]*data-who=" + kind : "\\.who\\[data-who=" + kind + "\\]\\{--mark:url"), kind);
  assert.doesNotMatch(Object.values(WHO).join(" "), /partner/i);
});

test("every source the page carries is known by name, and the city's own data is never called anything else", LIMIT, async () => {
  const down = async () => { throw new Error("down"); }, at = [394150, 5819680];
  const city = await Promise.all([berlin.nightNoise(at, down), berlin.kitas(at, down), berlin.primarySchool(at, down), berlin.parks(at, down), berlin.buildingPassport(at, down).then((p) => p.heat),
    wohnlageOf({ label: "Karl-Marx-Allee 90, 10243 Friedrichshain" }, { get: down }), builtOf({ at }, { get: down })]);
  const police = await berlin.crime("02400624", down);
  for (const figure of [...city, police.area, { source: PLACES_SOURCE }, { source: AGES_SOURCE }, { source: "Berlin city register of buildings (ALKIS, field aog)" }]) assert.equal(kindOf(figure), "city", figure.source);
  assert.equal(kindOf(sunOf({ city: { house: { value: null, date: DAY, reason: "x" } } })), "page");
  for (const key of ["night", "street_robbery", "heat", "age", "protect", "parking", "summer"]) assert.equal(kindOf(SOURCES[key]), "city", key);
  for (const key of ["sun", "kitas_500m", "school_m"]) assert.equal(kindOf(SOURCES[key]), "page", key);
  const free = [await berlin.commute([13.4, 52.5], "900100003", DAY, down), await berlin.shops(at, down), SOURCES.commute_min, SOURCES.asking, WINDOW_SOURCE, { source: "GUTHMANN®" }];
  for (const figure of free) assert.equal(kindOf(figure), "public", figure.source);
  const measured = [SOURCES.supermarket_m, hintsNear({ at: [0, 0], street: "x" }, { bars: [["bar", 0, 0]], cobbles: {}, date: DAY })[0]];
  for (const figure of measured) assert.equal(kindOf(figure), "page", figure.source);
  assert.deepEqual([kindOf(SOURCES.index), kindOf({ source: "Berliner Mietspiegel 2026" })], ["table", "table"]);
  assert.deepEqual([kindOf(SOURCES.rent), kindOf(SOURCES.monthly_eur)], ["demo", "demo"], "invented rents of the samples");
  for (const figure of [...city, ...free, ...measured, ...Object.values(SOURCES)]) assert.ok(isNamed(figure), "a source without a name in js/who_said.js: " + figure.source);
  assert.equal(isNamed({ source: "Some new data" }), false);
  assert.equal(kindOf({ source: "Some new data" }), "public", "what nobody knows is never the city's");
});

test("an answer's own source field decides who said it, and the line says how far it is trusted, who and when", LIMIT, (t) => {
  listed(t);
  const lines = {
    site: ["Another site: from the company's own site, Lindenhof Homes (demo company), 25 Dec 2026", { by: "Lindenhof Homes", label: LABELS.site }],
    message: ["An owner: by message, not checked, answer card, 25 Dec 2026", { by: "answer card", label: LABELS.message }],
    trial: ["An owner: trial card, not a real owner, 25 Dec 2026", { by: LABELS.trial, label: LABELS.trial }],
    visitor: ["You: you said so, 25 Dec 2026", { by: "you" }], plan: ["You: your floor plan, 25 Dec 2026", { by: "your floor plan" }],
  };
  for (const [source, [line, more]] of Object.entries(lines)) assert.equal(saidLine({ value: "yes", source, date: DAY, ...more }), line);
  assert.equal(saidLine({ source: "plan", by: "sample data", date: DAY }), "A demo: sample data, invented");
  assert.equal(kindOf({ source: "site", label: "demo company, recorded", by: "Lindenhof Homes" }), "demo", "an answer of the recorded tour");
  assert.equal(kindOf({ label: LABELS.site }), "site", "an answer that kept only its label");
  assert.equal(saidLine({ source: "message", label: LABELS.message }), "An owner: by message, not checked, date not known");
  assert.deepEqual(whoSaid({ source: "free" }, "words."), { kind: "free", who: "The free AI model", says: "words." });
  assert.equal(saidLine({ source: "City of Berlin, x", date: "2022" }), "The city of Berlin: x, 2022");
  assert.deepEqual([demoOf("Lindenhof Homes"), demoOf("Ankommen registration guide"), demoOf("nobody")], ["demo company", "", ""]);
});

test("the source line is text: what a source is called cannot write into the page", LIMIT, () => {
  const evil = { source: "<img src=x>", date: "<b>" };
  for (const html of [whoLine(evil), whoSmall(evil), whoWords(evil)]) assert.doesNotMatch(html, /<img|<b>/);
  assert.equal(whoTag("city"), '<span class="who" data-who="city">The city of Berlin:</span>');
  assert.match(whoLine({ source: "guide" }, "it", "<a>x</a>"), /^<p class="src"><span class="who" data-who="site">Another site:<\/span> it<a>x<\/a><\/p>$/);
});

// ---- 2. every kind of answer ----
const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const RENTS = { existing: { eur_m2: 11, offers: 7 }, new_building: null, year: 2026, year_complete: true, data_as_of: DAY, link: "https://guthmann.estate/" };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: PLACES_SOURCE, date: "2026" }, AGES = { value: blockAges([{ from: 1951, to: 1960, houses: 4 }]), source: AGES_SOURCE, date: "2015-12-31" };
/** An added flat, with what the city said. */
function added(city = { place: PLACE, ages: AGES }, asking = false) {
  const state = addText(createState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nHaustiere nach Absprache");
  return open(learned(found(state, "added-1", [HOUSE]), "added-1", city, asking), "added-1");
}
const answered = (state, id, fact, answer) => siteSaid(state, id, fact, { answer: { date: DAY, ...answer } });
const LINDENHOF = { value: "yes", source: "site", by: "Lindenhof Homes" };
/** The added flat with a listing that names a city-owned company, so that the landlords desk can be asked. */
const withDesk = (state) => ({ ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, text: "Anbieter: degewo\n" + f.text + "\nKontakt: https://x.example/kontakt" } : f)) });
const DESK_ASKED = { flat: "added-1", company: "degewo", value: "https://x.example/kontakt" };

test("every kind of answer the page can give has its source line, from the vocabulary", LIMIT, (t) => {
  listed(t);
  const sample = open(createState(), "kreuzberg"), marzahn = open(createState(), "marzahn"), house = added();
  const ladder = (state, fact) => { const next = openAsk(state, { fact }); return ladderView(next, flatOf(next)); };
  const all = (state) => allView(onAll(open(state, "list"), { fact: "pets", fixed: true, cards: [], notes: [] }));
  const card = (reply) => cardSaid(marzahn, "marzahn", { known: true, as_of: DAY, ...reply }, DAY).state;
  const reply = replied(house, "added-1", "pets", read_reply("Ja, Haustiere sind erlaubt.", { flat: "added-1", fact: "pets", date: DAY }), DAY);
  const desk = { ...DESK_ASKED, reply: { answer: "not_listed", sentence: "S.", sources: [], contact_pages: [] } };
  const guide = onAfter(sample, { group: "eu", activity: "student", reply: { applies: false, why_not: "No.", sources: [{ title: "Law", url: "https://law.example" }] } });
  const rents = (state) => rentPanel({ ...onRents(state, "added-1", { rents: RENTS }), panel: "rent" }, flatOf(state));
  const own = (state, line) => answerTo(state, askedOf(state, line)).html;
  const kinds = {
    "a city figure on a tile's panel": [cityPanel(flatOf(sample), "night"), ["city", "page", "public"]],
    "the trip and the stops": [cityPanel(flatOf(sample), "work"), ["page", "public"]],
    "the monthly cost of a sample": [cityPanel(flatOf(sample), "money"), ["demo"]],
    "the monthly cost of an added flat": [cityPanel({ ...flatOf(house), facts: { monthly_eur: { value: 900 } } }, "money"), ["page"]],
    "the page's own answer by code": [own(createState(), "Which flat is first?"), ["city", "demo", "page", "public"]],
    "the rent check with the official table": [rentPanel({ ...house, panel: "rent" }, flatOf(house)), ["city", "owner", "page"]],
    "asking rents from GUTHMANN": [rents(house), ["city", "owner", "page", "public"]],
    "the rent check's card under an answer": [rentCard(flatOf(answered(house, "added-1", "built", { ...LINDENHOF, value: 1955 })), { rents: RENTS }), ["page", "public", "site"]],
    "a rent card without a result": [rentCard({ ...flatOf(house), size: undefined }), ["page"]],
    "a company's site through the directory": [ladder(answered(sample, "kreuzberg", "pets", LINDENHOF), "pets"), ["site"]],
    "the same in the answers to a question for all flats": [all(answered(sample, "kreuzberg", "pets", LINDENHOF)), ["site"]],
    "the registration guide": [registerPanel(guide), ["site"]],
    "the landlords desk": [fitView(openPanel(onDesk(withDesk(house), desk), "offer")).split('class="desk"')[1].split("<h3>Read from")[0], ["site"]],
    "an answer card": [ladder(card({ answers: { cats: "yes" } }), "pets"), ["owner"]],
    "a trial card": [ladder(card({ trial: true, answers: { cats: "yes" } }), "pets"), ["owner"]],
    "a pasted reply": [ladder(reply, "pets"), ["owner"]],
    "the visitor's own word": [ladder(answered(house, "added-1", "built", { value: 1955, source: "visitor", by: "you" }), "built"), ["you"]],
    "a sample's invented data": [ladder(sample, "side"), ["demo"]],
    "the lines of a listing": [ladder(house, "pets"), ["owner"]],
    "a sign of the listing check": [fitView(openPanel(open(createState(), "karlshorst"), "offer")), ["city", "demo", "public", "table"]],
  };
  for (const [name, [html, wanted]] of Object.entries(kinds)) {
    const got = kindsIn(html);
    assert.ok(got.length, name + " has no source line");
    assert.deepEqual(got, wanted, name + ": " + words(html).slice(0, 400));
    assert.doesNotMatch(words(html), /undefined|\bnull\b/, name);
    assert.ok(!html.includes(EM_DASH), name);
  }
  assert.match(words(kinds["a company's site through the directory"][0]), /Another site: from the company's own site, Lindenhof Homes \(demo company\), 25 Dec 2026/);
  assert.match(words(kinds["the landlords desk"][0]), /Another site: the Berlin landlords desk \(unofficial\)/);
  assert.match(words(kinds["a trial card"][0]), /An owner: trial card, not a real owner/);
  assert.match(words(kinds["asking rents from GUTHMANN"][0]), /A public source: GUTHMANN®, data of 25 December 2026\./);
  const news = whatIsNew(sample, answered(sample, "kreuzberg", "pets", LINDENHOF), "kreuzberg");
  assert.match(news[0], /^Kreuzberg: Pets: yes\. Another site: from the company's own site, Lindenhof Homes \(demo company\), 25 Dec 2026\.$/);
});

test("every figure of the page's own answers and of every city panel stands beside its source", LIMIT, () => {
  const state = createState();
  for (const line of ["Which flat is first?", "Which flat is cheapest?", "Which flat is quietest?", "Which flat is sunniest?"]) {
    const { html } = answerTo(state, askedOf(state, line));
    for (const row of html.split("</p>").filter((part) => /<b>[^<]*:<\/b>[^<]*\d/.test(part))) assert.ok(whoIn(row).length, line + ": " + words(row));
  }
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) for (const panel of ["night", "sun", "work", "food", "kids", "safety", "green", "money"]) assert.ok(whoIn(cityPanel(flatOf(open(state, id)), panel)).length, id + " " + panel);
});

test("the whole flat screen with every panel open holds no source line outside the vocabulary", LIMIT, () => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) for (const panel of [null, "night", "sun", "work", "food", "kids", "safety", "green", "money", "rent"]) whoIn(flatView(openPanel(open(createState(), id), panel)));
});

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
/** A page for the actions of agents, which notes the figures it gave. */
async function given(t) {
  const { connect } = await import("../agents/page_link.js"), gave = [];
  t.after(() => connect(null));
  connect({ get: createState, update() {}, figures: (rows) => gave.push(...rows) });
  return gave;
}
test("get_comparison names the same sources as the page's panels", LIMIT, async (t) => {
  listed(t);
  const gave = await given(t);
  const { sources } = await actions.get("get_comparison").execute({});
  const kinds = Object.fromEntries(Object.entries(sources).flatMap(([names, source]) => names.split(", ").map((name) => [name, kindOf({ source })])));
  assert.deepEqual([kinds.night_noise, kinds.sun, kinds.commute, kinds["monthly cost"], kinds.room_estimate], ["city", "page", "public", "demo", "page"]);
  const panel = whoIn(cityPanel(flatOf(open(createState(), "marzahn")), "night"))[0];
  assert.deepEqual([panel[0], panel[1]], [kinds.night_noise, sources.night_noise], "word for word");
  for (const { flat, name, value, from } of gave) assert.ok(flat && name && String(value) && isNamed(from), name);
  assert.ok(gave.some((one) => one.flat === "Marzahn" && one.name === "night_noise"));
  gave.length = 0;
  await actions.get("check_listing").execute({ flat: "karlshorst" });
  assert.ok(gave.some((one) => one.name === "floor" && kindOf(one.from) === "city"), JSON.stringify(gave));
});

test("the figures of an address that the model asked for reach the card with their sources", LIMIT, async (t) => {
  const before = globalThis.fetch, gave = await given(t);
  t.after(() => (globalThis.fetch = before));
  const feature = { geometry: { type: "Point", coordinates: [394150, 5819680] }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02400624" } };
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => { const u = decodeURIComponent(String(url)); return { journeys: [], features: u.includes("adressen_berlin") ? [feature] : u.includes("kita") ? [feature, feature] : [] }; } });
  const out = await actions.get("address_facts").execute({ address: "Karl-Marx-Allee 90" });
  assert.equal(out.ok, true, JSON.stringify(out));
  const kitas = gave.find((one) => one.name === "Kitas in 500 m");
  assert.deepEqual([kitas.flat, kitas.value, kindOf(kitas.from)], ["Karl-Marx-Allee 90", String(out.kitas.value), "page"]);
  assert.ok(gave.every((one) => one.value && !/undefined|null|object/.test(one.value)), JSON.stringify(gave));
});

test("only figures the page gave in this turn come into the card, chosen by what the answer speaks about", LIMIT, () => {
  const from = { source: "Berlin noise map 2022", date: "2022" };
  const rows = [["Marzahn", "night_noise", "37 dB"], ["Kreuzberg", "night_noise", "39 dB"], ["Marzahn", "sun", "1.3 h"], ["Marzahn", "night_noise", "38 dB"]].map(([flat, name, value]) => ({ flat, name, value, from }));
  assert.deepEqual(figuresIn("Marzahn has 12 dB at night.", rows).map((one) => one.value), ["38 dB"], "the page's last figure, not the model's");
  assert.equal(figuresIn("It is 37 dB at night.", rows).length, 2, "no flat named: each of them");
  assert.deepEqual(figuresIn("Marzahn is quiet.", rows), [], "no figure, no card");
  assert.deepEqual(figuresIn("Point 1. Marzahn is quiet.\n2. It has sun.", rows), [], "the number of a point is no figure");
  assert.deepEqual(figuresIn("Marzahn gets 9 hours of sun.", rows).map((one) => one.name), ["sun"]);
  assert.deepEqual(figuresIn("Marzahn costs 700 €.", rows), []);
});

// ---- 3. while it works ----
const WHOM = /the city of Berlin|(?:the free|your) AI model|this page|a public source|another site|the landlords desk|the Ankommen registration guide|the answers site|Lindenhof Homes/i;
const WHY = /\b(?:to|for|about|what|which|whose|so you can|by what|against|working out)\b/i;
const kitName = (tool) => tool.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

test("for every action the line names whom and why, in the page's words", LIMIT, () => {
  const lines = [...actions.keys()].map((name) => [name, statusLine("Running " + kitName("website_" + name) + "…", "tool.started", true)]);
  lines.push(...["check_unit", "book_viewing"].map((name) => [name, statusLine("Running " + kitName(name) + "…", "tool.started", true)]));
  for (const [name, line] of lines) {
    assert.match(line, WHOM, name);
    assert.match(line, WHY, name);
    assert.doesNotMatch(line, /_|website|…|\.\.\.|what to do next/i, name);
    assert.ok(line.length <= 80, name + " fits on two lines of a phone: " + line);
  }
  const agents = { rent_checker: "Asking the free AI model to check the rent", listing_reader: "Asking the free AI model to read the text", other_sites: "Asking the free AI model which site can answer", market_rents: "Asking the free AI model for market figures of the district" };
  for (const [name, line] of Object.entries(agents)) assert.equal(statusLine("Asking " + kitName(name) + "…", "tool.started", true), line);
  assert.equal(statusLine("Rent Checker is working…", "agent.started", false), "Asking your AI model to check the rent");
  assert.equal(statusLine("Planning your request…", "turn.started", true), FIRST(true));
  assert.equal(statusLine("Website Rent Check finished; reviewing the result…", "tool.completed", true), "Asking the free AI model to write the answer");
  assert.deepEqual([modelOf(true), modelOf(false), FIRST(false)], ["the free AI model", "your AI model", "Asking your AI model what you mean"]);
});

test("before the yes the line says for whom it waits, after it whom is asked and about what", LIMIT, (t) => {
  listed(t);
  assert.equal(waiting(["Lindenhof Homes"]), "Waiting for your yes to ask Lindenhof Homes (demo company)");
  assert.equal(waiting(["Flatwing landlords desk"], "check_landlord_contact"), "Waiting for your yes to ask the landlords desk (unofficial)");
  assert.equal(waiting(["GUTHMANN"]), "Waiting for your yes to ask GUTHMANN, a public source");
  for (const action of ["ask_owner", "ask_all", "rent_ask", "note_reply", "rent_note"]) assert.match(waiting([], action), /^Waiting for your yes to .+ on this page$/, action);
  assert.match(waiting([], "book"), /^Waiting for your yes to go on with this on another site$/);
  assert.equal(askingAfter("ask_owner", [{ name: "Lindenhof Homes", refs: ["WS-101"] }]), "Asking Lindenhof Homes (demo company) about WS-101, after your yes");
  assert.equal(askingAfter("ask_registration_guide", []), ASKING_GUIDE);
  assert.equal(askingAfter("check_landlord_contact", []), ASKING_DESK);
  assert.match(askingAfter("get_landlord_facts", []), /^Asking the landlords desk \(unofficial\) what the company says/);
  assert.equal(askingAfter("rent_asking_rents", [], createState().flats[0]), "Asking GUTHMANN, a public source, for asking rents in Kreuzberg, after your yes");
  assert.equal(askingAfter("rent_asking_rents", []), "Asking GUTHMANN, a public source, for asking rents, after your yes");
  assert.equal(askingSites([{ name: "A", refs: ["1"] }, { name: "B", refs: ["2"] }]), "Asking A and B about 1 and 2, after your yes");
  assert.deepEqual([aboutRefs(["1", "2", "3"]), aboutRefs()], [" about 3 flats", ""]);
  assert.deepEqual(["Ankommen registration guide", "Flatwing answer cards", "Frau Weber"].map(siteName), ["the Ankommen registration guide", "the answers site", "Frau Weber"]);
});

test("every button that asks somebody shows one such line where its answer will stand, and it is a polite status", LIMIT, (t) => {
  listed(t);
  const sample = open(createState(), "kreuzberg"), waits = added({}, true), house = added();
  const asked = openAsk(sample, { fact: "pets", consent: { sentence: "x" }, owner: LINES[0] }), card = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101", "WS-102"], sentence: "x" };
  const ladder = (more) => { const next = onCard(asked, more); return ladderView(next, flatOf(next)); };
  const put = putTo(house, ["added-1"], "pets", { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" }, DAY);
  const check = (kind, name) => keepView({ ...put, at: "list", panel: null, keep: { can: true, later: true }, check: { cards: [{ id: "x", kind, name, sentences: ["x"], refs: ["AB-1"] }], notes: [], sending: "x" } });
  const lines = [
    ["Asking Lindenhof Homes (demo company) about WS-101, after your yes", ladder({ sending: true })],
    [ASKING_CARD, ladder({ sending: "card" })],
    ["Asking Lindenhof Homes (demo company) about WS-101 and WS-102, after your yes", allView(onAll(open(sample, "list"), { fact: "pets", fixed: true, cards: [card], notes: [], sending: [card.domain] }))],
    [ASKING_GUIDE, registerPanel(onAfter(sample, { group: "eu", activity: "student", sending: true }))],
    [ASKING_DESK, fitView(openPanel(onDesk(withDesk(house), { ...DESK_ASKED, sending: true }), "offer"))],
    [askingNear(flatOf(house)), rentPanel({ ...onRents(house, "added-1", { sending: true }), panel: "rent" }, flatOf(house))],
    [askingFigure("rent"), rentPanel({ ...waits, panel: "rent" }, flatOf(waits))],
    [LOOKING_UP, startView({ ...createState(), waiting: "added-1" })], [LOOKING_UP, addView({ ...createState(), adding: "street", waiting: "added-1" })],
    [READING_AGAIN, keepView({ ...house, keep: { can: true, later: true }, reread: { flat: "added-1", busy: true } })],
    ["Asking Lindenhof Homes (demo company) about AB-1, after your yes", check("site", "Lindenhof Homes")], [ASKING_CARD, check("card", "Flatwing answer cards")],
    ...["night", "sun", "work", "food", "kids", "safety", "green"].map((panel) => [askingFigure(panel), cityPanel(flatOf(waits), panel)]),
  ];
  for (const [line, html] of lines) {
    const got = [...html.matchAll(/<p class="asking" role="status">([^<]*)<\/p>/g)].map((m) => words(m[1]));
    assert.deepEqual(got, [line], "one line, not two");
    assert.match(line, WHOM);
    assert.match(line, /^Asking .+ (?:for|about|what|whose) /);
    assert.doesNotMatch(html, /Asking [^<]*\.\.\./, "no second line in the old words");
  }
  assert.equal(askingLine("<b>"), '<p class="asking" role="status">&#60;b&#62;</p>');
  assert.equal(askingFigure("night"), "Asking the city of Berlin for the night noise");
});

test("with less motion nothing moves, and the line that waits for a yes is seen beside the kit's card", LIMIT, () => {
  assert.match(CSS, /@media\(prefers-reduced-motion:reduce\)\{\*\{animation:none!important/);
  assert.match(CSS, /@media\(prefers-reduced-motion:reduce\)\{\.asking::before,[^{]*\{[^}]*border:0/, "the ring becomes a still dot");
  assert.doesNotMatch(CSS, /ns-consent-actions\)>\.ns-turn-status\{display:none/);
});

test("a source that is silent is named, and the rest is only called complete where it is", LIMIT, () => {
  const down = { value: null, source: "City of Berlin, layer kita", reason: "the source could not be read" }, there = { value: 3, source: "x", date: DAY };
  assert.deepEqual([isDown(down), isDown(there), isDown(undefined), isDown({ value: null, reason: "the source has no figure for this place" })], [true, false, false, false]);
  assert.equal(notAnswered("the city of Berlin", [there, undefined]), "The city of Berlin did not answer. The other figures are complete.");
  assert.equal(notAnswered("the city of Berlin", [there, down]), "The city of Berlin did not answer. Other figures are missing too.");
  const panel = (name, city) => words(cityPanel(flatOf(added(city)), name));
  assert.match(panel("kids", { kitas: down, ring: there }), /The city of Berlin did not answer\. The other figures are complete\./);
  assert.match(panel("work", { commute: { value: null, source: "VBB timetable", reason: "the source did not answer in time" } }), /The VBB timetable, a public source, did not answer\./);
  assert.equal(sourceOfPanel("night"), "the city of Berlin");
  assert.deepEqual([noModel(true), noModel(false)].map((line) => line.split(".")[0]), ["The free AI model did not answer", "Your AI model did not answer"]);
});

// ---- 4. the running page, with a layout ----
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") && context.parentURL?.includes("?whosaid") ? { ...found, url: found.url + "?whosaid=" + visits } : found;
  },
});
const soon = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error("too late")), 5_000); })]).finally(() => clearTimeout(timer)); };

const SIZES = { "390 by 844": { width: 358, top: 359, tall: 413 }, "1280 by 820": { width: 378, top: 86, tall: 642 } }; // the scrolling page, as measured in Chrome
const LINE = 23, REST = 900; // the height of a line, and of what stands under the answers
let observers = [];
const changed = (node) => { for (const one of observers) if (one.targets.has(node)) queueMicrotask(() => one.seen([])); };
class Observer {
  targets = new Set();
  constructor(seen) { this.seen = seen; observers.push(this); }
  observe(node) { this.targets.add(node); }
  disconnect() { this.targets.clear(); }
}
class El {
  static size = SIZES["390 by 844"];
  #at = 0;
  constructor(more = {}) {
    Object.assign(this, { children: [], parent: null, dataset: {}, style: { setProperty() {} }, handlers: {}, innerHTML: "", value: "", own: "", className: "", hidden: false, open: false, fixed: 0 }, more);
    const names = () => this.className.split(" ").filter(Boolean);
    this.classList = {
      contains: (name) => names().includes(name), add: (name) => void (names().includes(name) || (this.className = [...names(), name].join(" "))), remove: (name) => void (this.className = names().filter((n) => n !== name).join(" ")),
      toggle: (name, on) => (on ? this.classList.add(name) : this.classList.remove(name)),
    };
  }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(""); }
  set textContent(text) { this.replaceChildren(); this.own = String(text); changed(this); }
  get firstElementChild() { return this.children[0] ?? null; }
  append(...nodes) { for (const node of nodes) { node.remove(); node.parent = this; this.children.push(node); } changed(this); }
  appendChild(node) { this.append(node); }
  replaceChildren(...nodes) { this.own = ""; for (const child of [...this.children]) child.remove(); this.append(...nodes); }
  remove() { if (!this.parent) return; const from = this.parent; this.parent = null; from.children = from.children.filter((c) => c !== this); changed(from); }
  addEventListener(name, handler) { (this.handlers[name] ??= []).push(handler); }
  click() { for (const handler of this.handlers.click ?? []) handler(); }
  contains(node) { return node === this || Boolean(node?.parent && this.contains(node.parent)); }
  closest(selector) { return selector === "#" + this.id || (selector[0] === "." && this.classList.contains(selector.slice(1))) ? this : this.parent?.closest(selector) ?? null; }
  all(name) { return this.children.flatMap((c) => [...(c.classList.contains(name) ? [c] : []), ...c.all(name)]); }
  querySelector(selector) {
    if (selector.startsWith("#assistant:not")) return [this.find("assistant"), ...this.all("rent")].find((one) => one && !one.hidden) ?? null; // what dom.js moreBelow() looks for
    return selector[0] === "." && !/[ ,:]/.test(selector) ? this.all(selector.slice(1))[0] ?? null : null;
  }
  find(id) { return this.id === id ? this : this.children.reduce((found, c) => found ?? c.find(id), null); }
  querySelectorAll() { return []; }
  setAttribute() {}
  focus() {}
  // the layout: one block under the other, text in lines of the panel's width
  get height() {
    if (this.hidden) return 0;
    const text = this.own + this.innerHTML.replace(/<[^>]*>/g, "");
    return this.fixed + Math.ceil((text.length * 8) / El.size.width) * LINE + this.children.reduce((sum, c) => sum + c.height, 0);
  }
  /** Where it starts in the scrolling page. */
  get start() { return !this.parent || this.classList.contains("page") ? 0 : this.parent.start + this.parent.children.slice(0, this.parent.children.indexOf(this)).reduce((sum, c) => sum + c.height, 0); }
  getBoundingClientRect() {
    const page = this.closest(".page");
    if (this === page) return { top: El.size.top, bottom: El.size.top + El.size.tall };
    const top = El.size.top + this.start - (page?.scrollTop ?? 0);
    return { top, bottom: top + this.height };
  }
  scrollIntoView(options) { const page = this.closest(".page"); if (page && options?.block === "start") page.scrollTop = this.start; }
  get scrollTop() { return this.#at; }
  set scrollTop(value) { this.#at = Math.max(0, Math.min(value, this.height - El.size.tall)); }
}

/** Open the real page on Marzahn with a kit whose turns the test drives. */
async function visit(t, size = "390 by 844", { keyed = false } = {}) {
  visits++;
  observers = [];
  El.size = SIZES[size];
  const made = {}, listeners = {}, get = (id) => (made[id] ??= new El({ id }));
  for (const [inside, outside] of [["ai-question", "assistant"], ["ai-said", "assistant"], ["ai-answer", "ai-said"], ["ai-source", "ai-said"], ["ai-old", "ai-said"], ["ai-old-title", "ai-old"], ["ai-old-list", "ai-old"]]) get(outside).append(get(inside));
  get("assistant").hidden = true;
  let sheet = "", page_ = null, slot = null;
  Object.defineProperty(get("pages"), "innerHTML", { get: () => sheet, set: (html) => {
    sheet = html;
    slot?.replaceChildren();
    page_?.remove();
    page_ = slot = null;
    if (!html) return;
    page_ = new El({ className: "page" });
    slot = new El({ className: "answers" });
    const panel = /class="(pan(?: rent)?)"/.exec(html)?.[1];
    page_.append(slot, ...(panel ? [new El({ className: panel, fixed: 1500 })] : []), new El({ fixed: REST }));
    get("pages").append(page_);
  } });
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body: new El(), head: new El(), activeElement: null, getElementById: get,
    querySelector: (selector) => (selector === "#pages .answers" ? slot : selector === "#agent-app .ns-inputbar" ? get("bar") : /^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new El()),
    querySelectorAll: () => [], createElement: () => new El(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const say = (className, text) => { const node = new El({ className }); node.own = text; get("ns-msgs").append(node); return node; };
  const turn = (active) => { get("bar").dataset.turnActive = String(active); changed(get("bar")); };
  const engine = { byokKey: keyed ? "k" : "", publisherFundedLLM: !keyed, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: () => new Promise(() => say("ns-msg bot ns-consent", "Contact Lindenhof Homes on your behalf? ".repeat(6))) };
  get("ns-send").addEventListener("click", () => { say("ns-msg user", get("ns-input").value); turn(true); });
  const kept = (map) => ({ getItem: (k) => map[k] ?? null, setItem: (k, v) => (map[k] = v), removeItem: (k) => delete map[k] });
  const globals = {
    document, __boot: async () => ({ engine }), MutationObserver: Observer, sessionStorage: kept(keyed ? { "nsweb-byok-tab-key": "k", "nsweb-byok-router": "" } : {}), localStorage: kept({}),
    fetch: async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? DIRECTORY : { features: [] }) }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  directory.lines = null;
  t.after(() => (directory.lines = null));
  await inTime(import("../js/ui/dom.js?whosaid=" + visits));
  const { page: running } = await import("../agents/page_link.js");
  await soon();
  const fire = async (type, event) => { for (const listener of listeners[type] ?? []) listener({ preventDefault() {}, ...event, type }); await soon(); };
  const submit = async (text) => { get("q").value = text; await fire("submit", { target: get("ask-bar") }); };
  const page = {
    get, say, engine, running, fire, submit,
    page: () => page_, host: () => get("ai-answer").children[0], said: () => get("ai-answer").textContent,
    /** How far the top of a node stands below the top of what is visible. */
    from: (node) => node.getBoundingClientRect().top - El.size.top,
    async ask(text) { await submit(text); if (!keyed) await submit(text); },
    async press(action, id) { await fire("click", { target: { closest: () => new El({ dataset: { action, id } }) } }); },
    /** The visitor's hand, a wheel if not said, and the scroll that follows it. */
    async scrollTo(top, by = { type: "wheel", target: get("assistant") }) { await fire(by.type, by); page_.scrollTop = top; await fire("scroll", { target: page_ }); },
    async end() { turn(false); await soon(); },
  };
  await page.press("open", "marzahn");
  return page;
}
const QUESTION = "Would a musician like this flat?", LONG = "Marzahn meets quiet nights and low cost, and the bedroom faces the yard. ";

for (const [size, { tall }] of Object.entries(SIZES)) {
  test("a long answer rests at its first line after the first chunk, after the last one and after a card is added, at " + size, LIMIT, async (t) => {
    const page = await visit(t, size);
    page.page().scrollTop = 300; // he asks from further down
    await page.ask(QUESTION);
    assert.equal(page.from(page.get("assistant")), 0, "the question at the top");
    const title = page.get("ai-question").height, bubble = page.say("ns-msg bot", LONG);
    await soon();
    assert.equal(page.from(bubble), title, "after the first chunk: right under the question");
    for (let i = 0; i < 40; i++) { bubble.textContent = LONG.repeat(i + 2); await new Promise((done) => setImmediate(done)); }
    await soon();
    assert.ok(bubble.height > 2 * tall, "premise: it is much longer than the panel");
    assert.equal(page.from(bubble), title, "after the last chunk");
    page.running.told("marzahn", ["The rent."]);
    page.say("ns-presentation", "A table");
    await page.end();
    assert.ok(page.host().all("ai-rent").length, "premise: the rent check's card stands under it");
    assert.equal(page.from(bubble), title, "after the cards");
    assert.equal(page.page().scrollTop, 0);
    assert.ok(page.page().classList.contains("more"), "the panel's edge shows that it goes on");
    page.running.update({ ...page.running.get() }); // a figure of the city arrives
    await soon();
    assert.equal(page.from(bubble), title, "after a redraw");
  });

  test("the visitor's own scrolling is not fought until the next answer, at " + size, LIMIT, async (t) => {
    const page = await visit(t, size);
    await page.ask(QUESTION);
    const bubble = page.say("ns-msg bot", LONG.repeat(20));
    await soon();
    await page.scrollTo(250);
    bubble.textContent = LONG.repeat(40);
    page.running.told("marzahn", ["The rent."]);
    page.running.update({ ...page.running.get() });
    await soon();
    assert.equal(page.page().scrollTop, 250, "a chunk and a redraw leave him where he is");
    await page.end();
    assert.equal(page.page().scrollTop, 250, "so do the end of the answer and its card");
    await page.ask("And a painter?");
    assert.equal(page.page().scrollTop, 0, "the next question starts at its top again");
    page.say("ns-msg bot", LONG.repeat(30));
    await page.end();
    assert.equal(page.page().scrollTop, 0);
  });
}

test("a short answer shows no edge, and one that is scrolled to its end neither", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  page.say("ns-msg bot", "Yes.");
  await page.end();
  assert.ok(!page.page().classList.contains("more"));
  await page.ask("And a painter?");
  page.say("ns-msg bot", LONG.repeat(20));
  await page.end();
  assert.ok(page.page().classList.contains("more"));
  await page.scrollTo(page.get("assistant").height - 300);
  assert.ok(!page.page().classList.contains("more"));
  assert.match(CSS, /\.page\.more\{[^}]*mask-image:linear-gradient/);
});

test("only the visitor's hand counts as his scrolling: a finger, a key that scrolls and the scroll bar, not a move of the page", LIMIT, async (t) => {
  for (const [by, stays] of [[{ type: "touchmove" }, 200], [{ type: "keydown", key: "PageDown" }, 200], [{ type: "pointerdown", bar: true }, 200], [{ type: "none" }, 0], [{ type: "keydown", key: "a" }, 0], [{ type: "pointerdown" }, 0]]) {
    const page = await visit(t);
    await page.ask(QUESTION);
    page.say("ns-msg bot", LONG.repeat(20));
    await soon();
    await page.scrollTo(200, { ...by, target: by.bar ? page.page() : page.get("assistant") });
    await page.end();
    assert.equal(page.page().scrollTop, stays, JSON.stringify(by));
  }
});

test("an answer under a consent card that was answered goes to the top itself", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  page.engine.onConsent({ peerLabel: "Lindenhof Homes" });
  await soon();
  const bubble = page.say("ns-msg bot", LONG.repeat(20));
  await page.end();
  assert.ok(page.host().children.indexOf(bubble) > 0, "premise: the card stands above it");
  assert.equal(page.from(bubble), 0);
});

test("the page's own answer and the rent panel of a question start at their first line, and a press inside keeps its place", LIMIT, async (t) => {
  const page = await visit(t);
  page.page().scrollTop = 300;
  await page.submit("Which flat is first?");
  assert.equal(page.from(page.get("assistant")), 0);
  assert.equal(page.get("ai-source").textContent, "This page: answered by its own code, without AI.");
  page.page().scrollTop = 300;
  await page.submit("Is the rent of Kreuzberg fair?");
  assert.equal(page.from(page.page().all("rent")[0]), 0);
  await page.scrollTo(700);
  await page.press("rent-near");
  assert.match(page.get("pages").innerHTML, /Ask GUTHMANN, a public source\?/);
  assert.equal(page.page().scrollTop, 700, "the card opens where he pressed");
  const looked = [], strip = page.get("pages"), find = strip.querySelector.bind(strip);
  strip.querySelector = (selector) => (selector === ".asking" ? { scrollIntoView: (options) => looked.push(options) } : find(selector));
  await page.press("rent-near-send");
  assert.deepEqual(looked, [{ block: "nearest" }], "whom the page asks is brought into view, once");
});

test("one line at a time stands where the answer will, and none is left when it is there", LIMIT, async (t) => {
  for (const keyed of [false, true]) {
    const page = await visit(t, "390 by 844", { keyed });
    await page.ask(QUESTION);
    assert.equal(page.said(), FIRST(!keyed));
    assert.equal(page.host().children.length, 1);
    page.say("ns-msg bot ns-turn-status", "Asking the city of Berlin for this address");
    await soon();
    assert.equal(page.said(), "Asking the city of Berlin for this address", "the page's first line is gone");
    page.say("ns-msg bot", "Yes.");
    await page.end();
    assert.equal(page.said(), "Yes.", "also where the kit left its line behind");
    assert.equal(page.get("ai-source").textContent, (keyed ? "Your AI model" : "The free AI model") + ": it wrote these words. It can be wrong.");
    assert.deepEqual(page.get("ai-source").children[0].dataset, { who: keyed ? "own" : "free" });
  }
});

test("a model that fails is named, its line goes, and nothing is called an answer", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  await page.end();
  // D-037, BH-080: the page's own answer stands above, under the page's name, then that the model gave none.
  const none = (text) => {
    assert.match(text, /^This page: (?:[^]*This page: )?The AI model gave no answer of its own/);
    assert.ok(text.endsWith(noModel(true) + "Try again"), text);
    assert.equal(text.split(noModel(true)).length, 2, text);
  };
  none(page.said()); // changed by judge 3, task A: a failed turn offers the press
  await page.ask("And a painter?");
  page.say("ns-msg bot ns-turn-status", "x");
  page.say("ns-msg bot", "⚠️ The router said no.");
  await page.end();
  none(page.said()); // changed by judge 3, task A: the free model's warning bubble goes
  assert.doesNotMatch(page.said(), /The router said no/);
  assert.equal(page.get("ai-source").hidden, true);
});

test("a city figure in the model's sentence brings the page's own figure with its source, under the model's name", LIMIT, async (t) => {
  const page = await visit(t);
  await page.ask(QUESTION);
  await inTime(actions.get("get_comparison").execute({}));
  page.running.heard({ title: "From the guide", lines: ["x"], says: "says the Ankommen registration guide, a site by another team", sources: [] });
  page.running.wrote([{ name: "Marzahn", german: "Guten Tag", meaning: "Hello" }]);
  page.say("ns-msg bot", "Marzahn has 12 dB at night.");
  await page.end();
  const [answer, whose, figures, heard, message] = page.host().children;
  assert.equal(answer.textContent, "Marzahn has 12 dB at night.");
  assert.equal(whose.textContent, "The free AI model: it wrote these words. It can be wrong.");
  assert.equal(page.get("ai-source").hidden, true, "said once, right under the words");
  assert.match(figures.textContent, /^The figures, from where they comeMarzahn\. Night noise, outside: 37 to 58 dB, bedroom 37 dBThe city of Berlin: Berlin noise map 2022/);
  assert.doesNotMatch(figures.textContent, /Kreuzberg|12 dB/);
  for (const [block, kind] of [[figures, "city"], [heard, "site"], [message, "page"]]) assert.ok(block.all("who").some((who) => who.dataset.who === kind), kind);
  for (const [question, said] of [["And a painter?", "Yes."], ["And a cook?", "No."]]) {
    await page.ask(question);
    page.say("ns-msg bot", said);
    await page.end();
  }
  for (const older of page.get("ai-old-list").children) assert.equal(older.all("who").filter((who) => who.dataset.who === "free").length, 1, "an earlier answer keeps its line: " + older.textContent);
});

test("a demo company is called one after a reload too: the directory is read for a kept answer, and only then", LIMIT, async (t) => {
  const page = await visit(t);
  assert.equal(directory.lines, null, "opening a sample asks nobody");
  page.running.update(openAsk(answered(page.running.get(), "marzahn", "pets", LINDENHOF), { fact: "pets" }));
  await soon();
  assert.match(words(page.get("pages").innerHTML), /Lindenhof Homes \(demo company\)/);
});
