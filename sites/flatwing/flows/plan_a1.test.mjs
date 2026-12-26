// Plan of 2026-12-25, part A1, decision D-017: a flat with a hard sign (a red warning) is never first or praised, and
// what agents get holds plain words, never the internal name of a check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEMANDS, rank } from "../js/decide.js";
import * as words_ from "../js/fit_words.js";
import { addText, cardSaid, checkFlat, confirm, createState, dismiss, hardSign, open, openQuestions, partnerSaid, ranking, setWeight, siteSaid } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { tabs } from "../js/ui/views/flat.js";
import { allView } from "../js/ui/views/all.js";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";

const LIMIT = { timeout: 5_000 };
const DAY = "2026-12-25";
const WISHES = Object.keys(DEMANDS);
const PAY = "Bitte vor der Besichtigung die Kaution überweisen.";
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const only = (state, ...on) => ({ ...state, wants: Object.fromEntries(WISHES.map((k) => [k, on.includes(k) ? 1 : 0])) });
const withText = (state, ids, text) => ({ ...state, flats: state.flats.map((f) => (ids.includes(f.id) ? { ...f, text } : f)) });
const order = (state) => ranking(state).map((r) => r.id);
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
const rows = (state) => Object.fromEntries([...listView(open(state, "list")).matchAll(/<button class="flat[^"]*" data-action="open" data-id="([^"]+)"><span class="no">(.*?)<\/span>.*?<span class="s">(.*?)<\/span>/g)]
  .map(([, id, no, line]) => [id, [no, words(line)]]));
const tabNumbers = (state) => Object.fromEntries([...tabs(open(state, "list")).matchAll(/data-id="([^"]+)" aria-current="[^"]*"><i>(.*?)<\/i>/g)].map(([, id, no]) => [id, no]));
const ALL = ["kreuzberg", "karlshorst", "marzahn"];

// BH-034
test("a hard sign ranks behind every flat without one, for each wish alone and all together", LIMIT, () => {
  const start = createState();
  assert.equal(hardSign(flatOf(start, "karlshorst")), true, "premise: the fake offer carries a red warning");
  assert.equal(hardSign(flatOf(start, "marzahn")), false, "a soft sign is not a hard one");
  for (const on of [...WISHES.map((k) => [k]), WISHES, []]) {
    const state = only(start, ...on);
    assert.equal(order(state).at(-1), "karlshorst", `wishes: ${on}`);
    const others = order(state).slice(0, -1);
    assert.deepEqual(others, rank(state.flats, state.wants).map((r) => r.id).filter((id) => id !== "karlshorst"), `the score still orders the rest: ${on}`);
  }
});

test("a red flat stands above the flat that its company does not know", LIMIT, () => {
  let state = withText(createState(), ["marzahn"], PAY);
  state = siteSaid(state, "kreuzberg", "pets", { company: { name: "Lindenhof Homes", onList: true, knows: false, date: DAY } });
  state = withText(state, ["marzahn"], PAY);
  assert.equal(order(state).at(-1), "kreuzberg");
});

// BH-036
test("a soft sign and an open sign question move nothing", LIMIT, () => {
  for (const text of ["Ich bin derzeit im Ausland.", "Wohnung. Provision: 2 Monatsmieten."]) {
    const state = only(withText(createState(), ["marzahn"], text), "cost");
    const check = checkFlat(flatOf(state, "marzahn"));
    assert.ok(check.signs.length + check.ask.length > 0, `premise: ${text}`);
    assert.equal(hardSign(flatOf(state, "marzahn")), false, text);
    assert.equal(order(state)[0], "marzahn", text);
  }
});

// BH-041
test("dismissing the last hard sign puts the flat back at its score", LIMIT, () => {
  let state = only(createState(), "late");
  assert.equal(order(state).at(-1), "karlshorst", "premise");
  for (const sign of checkFlat(flatOf(state, "karlshorst")).signs.filter((s) => s.kind === "hard")) state = dismiss(state, "karlshorst", sign.id);
  assert.equal(order(state)[0], "karlshorst");
  assert.equal(tabNumbers(state).karlshorst, "1");
});

// BH-025
test("no row, tab or Go and see it calls a red flat first or best", LIMIT, () => {
  for (const on of [...WISHES.map((k) => [k]), WISHES]) {
    const state = only(createState(), ...on);
    assert.deepEqual(rows(state).karlshorst, ["-", "72 m², Don't pay yet"], `${on}: only the warning`);
    assert.equal(tabNumbers(state).karlshorst, "-", String(on));
    assert.deepEqual(Object.values(tabNumbers(state)), ["1", "2", "-"], "the others keep their places");
    assert.doesNotMatch(words(listView(open(state, "list"))), /Go and see it: Karlshorst/, String(on));
  }
});

test("when only red flats are left the page says so in one sentence and sends nobody to see one", LIMIT, () => {
  for (const ids of [ALL, ["karlshorst"]]) {
    let state = withText(createState(), ids, PAY);
    state = { ...state, flats: state.flats.filter((f) => ids.includes(f.id)) };
    const html = listView(open(state, "list"));
    const note = words(/<div class="note">(.*?)<\/div>/s.exec(html)[1]);
    // changed by review 17, round 1: the warning is the note's bold headline
    assert.equal(note, "Don't pay and don't send your ID Every flat left here has a red warning, so none of them is first.");
    assert.doesNotMatch(words(html), /Go and see it|first flat|No flat is left/);
    assert.ok(Object.values(rows(state)).every(([no]) => no === "-"), JSON.stringify(rows(state)));
  }
});

// BH-025
test("no question names a red flat as the one that would come first", LIMIT, () => {
  for (const on of [...WISHES.map((k) => [k]), WISHES]) {
    const asked = openQuestions(only(createState(), ...on));
    assert.ok(asked.every((q) => q.flat !== "karlshorst" && q.changes.every((c) => c.first !== "karlshorst")), `${on}: ${JSON.stringify(asked)}`);
  }
});

/** The page with just enough of a document: the wishes are pressed and every text of the pill is kept. */
async function visit(t) {
  const said = [];
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => {
    if (!elements[id]) {
      elements[id] = element();
      let text = "";
      Object.defineProperty(elements[id], "textContent", { get: () => text, set: (v) => said.push((text = v)) });
    }
    return elements[id];
  };
  const listeners = {};
  const document = { body: { className: "" }, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) });
  for (const [name, value] of Object.entries({ document, navigator: {}, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?visit=plan-a1`);
  const press = async (action, id) => {
    listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
    await new Promise((done) => setTimeout(done, 10));
  };
  return { said, press };
}

// BH-022
test("the notice of a new first place never names a red flat", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("list");
  // Only the commute puts Kreuzberg first. Then only "late at night", where Karlshorst has the best figure.
  for (const id of ["cost", "sun", "quiet", "late", "commute"]) await page.press("want", id);
  const said = page.said.join(" | ");
  assert.match(said, /is now your first choice/, "premise: the first place moved");
  assert.doesNotMatch(said, /Karlshorst/);
});

async function actions(t, state) {
  const found = new Map();
  registerActions({ register: (a) => found.set(a.name, a) });
  const holder = { state };
  connect({ get: () => holder.state, update: (next) => (holder.state = next) });
  t.after(() => connect(null));
  return (name, args = {}) => found.get(name).execute(args);
}
const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
function ownersOnline(t) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).endsWith("data/directory.json") ? { ok: true, json: async () => OWNERS } : { ok: false, json: async () => ({}) });
  t.after(() => (globalThis.fetch = before));
}

test("get_comparison names the warning of a red flat first and gives it nothing it meets", LIMIT, async (t) => {
  ownersOnline(t);
  const run = await actions(t, only(createState(), ...WISHES));
  const out = await run("get_comparison");
  const red = out.ranking.at(-1);
  assert.equal(red.id, "karlshorst");
  assert.equal(Object.keys(red)[0], "warning");
  assert.equal(red.warning, "Don't pay and don't send your ID");
  assert.equal(red.meets, undefined);
  assert.ok(out.ranking.slice(0, -1).every((r) => r.warning === undefined && Array.isArray(r.meets)));
  assert.match(out.order, /warning/);
});

test("get_comparison names the company that can be asked about a flat, and none where there is none", LIMIT, async (t) => {
  ownersOnline(t);
  const run = await actions(t, addText(createState(), "Turmstraße 21, 10559 Berlin"));
  const out = await run("get_comparison");
  const company = Object.fromEntries(out.ranking.map((r) => [r.id, r.company]));
  assert.deepEqual(company, { kreuzberg: "Lindenhof Homes", karlshorst: "Lindenhof Homes", marzahn: undefined, "added-1": undefined }); // Marzahn's listing is private
});

// Every sign and question a text can raise, and the two that come from answers.
const EVERY_SIGN = ["Wohnung im 9. OG, Gas-Etagenheizung.", "Kaltmiete: 200 €", PAY, "Die Besichtigung kostet 50 €.", "Den Schlüssel schicken wir per Post.",
  "Bitte überweisen Sie die Kaution über Western Union.", "Bitte senden Sie eine Kopie Ihres Ausweises vor der Besichtigung.", "Provision an Lindenhof Homes: 2 Monatsmieten.",
  "Provision: 2 Monatsmieten.", "Ich bin derzeit im Ausland.", "Bitte schreiben Sie nur per WhatsApp, nicht über das Portal.", "Entscheiden Sie sich heute, sonst ist die Wohnung weg."].join("\n");
const CODES = [...Object.keys(words_.SAYS), "rent_low", "company_unknown", "other_listing", "genuine", "viewings"];

// Review 17: also who can answer a question, the ids of the wishes and the names the store keeps its facts under.
const OWNER_KINDS = ["manager", "supplier", "owner", "you", "company", "private"];
const FACT_KEYS = [...new Set([...Object.values(DEMANDS).flatMap((d) => d.parts.map((p) => p.fact)), ...createState().flats.flatMap((f) => Object.keys(f.facts))])];
const FIGURES = ["sun", "commute"]; // two wishes have the plain name of their figure

/** Codes with an underscore may stand nowhere; a one-word code is also an English word, so never as a whole value. */
function internalNames(out) {
  const json = JSON.stringify(out);
  const values = [], keys = [];
  JSON.parse(json, (key, value) => (keys.push(key), typeof value === "string" && values.push(value), value));
  return [
    ...[...CODES, ...FACT_KEYS.filter((key) => key.includes("_"))].filter((code) => (code.includes("_") || code === "genuine" ? json.includes(code) : values.includes(code))),
    ...OWNER_KINDS.filter((kind) => values.includes(kind) || (kind === "manager" && /\bmanager\b/.test(json))),
    ...WISHES.filter((id) => values.includes(id) || (keys.includes(id) && !FIGURES.includes(id))),
  ];
}

test("no agent result holds an internal name", LIMIT, async (t) => {
  ownersOnline(t);
  let state = createState();
  state = withText(state, ["kreuzberg"], EVERY_SIGN);
  state = { ...state, flats: state.flats.map((f) => (f.id !== "kreuzberg" ? f : { ...f, fix: { floor: 9, rent: 200 }, city: { house: { value: { floors: 3 }, date: DAY } } })) };
  state = cardSaid(state, "marzahn", { ref: "WS-103", other_listing: true }, DAY).state;
  state = partnerSaid(state, "pets", [], [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: DAY }]);
  state = only(state, ...WISHES);
  assert.ok(FACT_KEYS.includes("monthly_eur") && FACT_KEYS.includes("commute_min"), "premise: the store's names");
  const kinds = new Set(createState().flats.flatMap((f) => f.open.map((q) => q.owner)));
  assert.ok([...kinds].every((kind) => OWNER_KINDS.includes(kind)), `premise: every kind is searched for: ${[...kinds]}`);
  const found = ["kreuzberg", "karlshorst", "marzahn"].flatMap((id) => checkFlat(flatOf(state, id)).signs.map((s) => s.check));
  assert.ok(new Set(found).size >= 8 && found.includes("company_unknown") && found.includes("other_listing"), `premise: ${found}`);
  assert.ok(checkFlat(flatOf(state, "kreuzberg")).ask.length > 0, "premise: a question");
  const run = await actions(t, state);
  const calls = [
    ["get_comparison"],
    ...["kreuzberg", "karlshorst", "marzahn", "nothing"].map((flat) => ["check_listing", { flat }]),
    ["show_on_map", { flat: "kreuzberg", property: "night" }], ["show_on_map", { flat: "kreuzberg", property: "nothing" }],
    ["set_demand", { demand: "quiet", weight: 1 }], ["set_demand", { demand: "nothing", weight: 1 }],
    ["add_listing", { text: "Schöne Wohnung. Kaltmiete 900 €, 2 Zimmer." }], ["add_listing", { text: "" }],
    ...["genuine", "side", "pets", "heating", "floor", "viewings", "nothing"].flatMap((fact) => [["ask_owner", { flat: "marzahn", fact }], ["ask_all", { fact }]]),
    ["write_message", { flat: "marzahn", question: "genuine" }],
    ["note_reply", { flat: "marzahn", fact: "genuine", reply: "Ja, die Wohnung ist frei." }],
    ["note_reply", { flat: "marzahn", fact: "side", reply: PAY }],
    ["note_reply", { flat: "marzahn", fact: "side", reply: "Hof" }],
  ];
  for (const [name, args] of calls) {
    const out = await run(name, args);
    // Review 17 round 3: a refusal gives the value an action accepts beside its label, and one value is "genuine".
    const read = out.ok ? out : { ...out, reason: out.reason?.replace("really on offer (genuine)", "really on offer") };
    assert.deepEqual(internalNames(read), [], `${name} ${JSON.stringify(args)}: ${JSON.stringify(out)}`);
  }
});

test("a refusal lists what the page can do in plain words", LIMIT, async (t) => {
  const run = await actions(t, createState());
  assert.equal((await run("ask_all", { fact: "nothing" })).reason, "This page can ask about: really on offer (genuine), bedroom side (side), pets (pets), heating (heating), floor (floor), viewing times (viewings).");
  const { reason } = await run("set_demand", { demand: "nothing", weight: 1 });
  assert.equal(reason, `This page can weigh: ${Object.entries(DEMANDS).map(([key, d]) => `${d.label} (${key})`).join(", ")}.`);
});

test("the Technical details of the dialog give what is asked in plain words", LIMIT, async () => {
  const { AssistantMount } = await import("../js/ui/assistant.js");
  const { exact, named } = AssistantMount.dialogContent({ action: "ask_all", origin: "flatwing.example", effect: "irreversible", arguments: { fact: "genuine" } });
  // changed by the judge's report of 2026-12-25: the request stood twice. Now once, as sent, with its short name explained
  assert.match(named, /your question: really on offer\?/);
  assert.doesNotMatch(exact, /genuine/);
});

test("the panel of a question without a button is titled in plain words, and typed words stay as typed", () => {
  const title = (fact) => words(/<header>(.*?)<\/header>/s.exec(allView({ flats: [], all: { fact, fixed: true, cards: [], notes: [], sending: null } }))[1]);
  assert.equal(title("heating"), "About the heating");
  assert.equal(title("Is there a lift?"), "Is there a lift?");
  assert.equal(title("constructor"), "constructor");
});
