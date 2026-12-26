// Follow-ups from the last review of pull request 20: a wall without a night figure of its own, the assistant's own
// question about money, and the one refusal per answer. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as realTimeout } from "node:timers";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { Answers } from "../js/ui/assistant.js";
import { refusalOf } from "../js/message.js";
import { collect, broken } from "../scripts/check_night.mjs";
import { addText, answer, createState, found, learned, open, ranking } from "../js/ui/store.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { listView } from "../js/ui/views/list.js";
import { bySide, cityOf, readCase } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LIMIT = { timeout: 30_000 };
const MONEY = "it is about money, papers or a promise.";
/** No await waits for ever: 20 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 20_000); })]).finally(() => timer.close()); };
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => inTime(actions.get(name).execute(args));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

/* 2. The assistant's own question */

// BH-010
test("an own question that holds money or payment data and a verb that gives, sends, pays or names it is refused", LIMIT, () => {
  const refused = [
    "Soll ich Ihnen meine Kreditkartendaten nennen?", "Kann ich Ihnen die Summe heute per Post schicken?", "Darf ich Ihnen den Betrag bald zukommen lassen?",
    "Soll ich die erste Miete vorher auslegen?", "Lege ich die erste Miete für Sie aus?", "Kann ich die Miete vorstrecken?", "Strecke ich die Miete für Sie vor?",
    "Soll ich die Summe hinterlegen?", "Kann ich den Betrag begleichen?", "Soll ich die Summe jetzt anweisen?", "Darf ich Ihnen meine Kreditkarte nennen?",
    "Nennen Sie mir, wohin die Summe soll?", "Kann ich Ihnen meine TAN mitteilen?", "Soll ich Ihnen die PIN übermitteln?", "Soll ich Ihnen die PIN uebermitteln?",
    "Möchten Sie meine Karte genannt bekommen?", "Kann die Miete bei Ihnen ausgelegt werden?", "Den Betrag sende ich heute, ja?", "Darf ich die Summe übergeben?",
    "Kann ich Ihnen den Betrag bald mitgeben?", "Gebe ich Ihnen die Karte vorab?", "Schicken Sie mir Ihre Kreditkartendaten?", "Ist es recht, wenn die Beträge per Post zu Ihnen kommen und ich sie sende?",
  ];
  for (const text of refused) assert.equal(refusalOf(text, "May I see the flat first?"), MONEY, text);
  // The deposit is money whatever the verb is: the fixed questions are offered instead.
  assert.equal(refusalOf("Ist die Kaution in drei Raten möglich?", "Can it be paid in three parts?"), MONEY);
});

// BH-010
test("an own question without that pair still passes, and so do the words that only look like it", LIMIT, () => {
  const accepted = [
    "Wie hoch ist die Miete?", "Wie viele Zimmer (Anzahl)?", "Wie ist die Anzahl der Zimmer?", "Gibt es Anweisungen für die Besichtigung?", "Schicken Sie mir Anweisungen für die Besichtigung?",
    "Können Sie mir den Grundriss schicken?", "Wie viel beträgt die Miete?", "Ist im Sommer eine Besichtigung möglich?", "Passt mein Fahrrad in den Keller?",
    "Liegt eine Karte vom Keller bei?", "Wer vermietet die Wohnung und gibt Auskunft?", "Können Sie mir den Namen der Hausverwaltung nennen?", "Gibt es eine Einbauküche?", "Wann kann ich Ihnen meine Fragen mitteilen?",
  ];
  for (const text of accepted) assert.equal(refusalOf(text, "Is there a balcony?"), null, text);
});

/* 3. One refusal per answer of the page */

/** As much of an element as an answer needs. */
class El {
  constructor() { Object.assign(this, { children: [], classList: { add() {}, contains: () => false }, dataset: {}, textContent: "" }); }
  append(...nodes) { this.children.push(...nodes); }
  addEventListener() {}
  remove() {}
}
/** A page with the samples. answers is the page's assistant, its drawing left out. */
function thePage(t) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: { createElement: () => new El(), querySelector: () => null }, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  let state = createState();
  connect({ get: () => state, update: (next) => (state = next) });
  t.after(() => connect(null));
  const answers = new Answers(() => undefined, () => "list", () => {});
  answers.paint = () => {};
  return answers;
}
const ask = (question, meaning) => run("write_message", { flat: "marzahn", question, meaning });
const PAYS = () => ask("Soll ich Ihnen meine Kreditkartendaten nennen?", "Shall I give you my card data?");
const KITCHEN = () => ask("Ist eine Einbauküche dabei?", "Is there a fitted kitchen?");

// BH-010, BH-020
test("an outside agent whose own question was refused may send another one, before and after an answer of the page", LIMIT, async (t) => {
  const answers = thePage(t);
  for (const when of ["no answer yet", "after an answer"]) {
    assert.equal((await PAYS()).ok, false, when);
    assert.equal((await KITCHEN()).ok, true, when);
    answers.begin("Is there a kitchen?");
    assert.equal((await PAYS()).ok, false);
    assert.match((await KITCHEN()).reason, /one was refused already in this answer/, "while the page answers, no other words are tried");
    answers.finish(answers.running);
  }
  assert.equal((await KITCHEN()).ok, true);
});

// BH-010
for (const [how, end] of [["is dropped", (answers) => answers.drop()], ["is cleared by Start over", (answers) => answers.clear()]]) {
  test(`the refusal ends with an answer that ${how}`, LIMIT, async (t) => {
    const answers = thePage(t);
    answers.begin("Write to the owner");
    assert.equal((await PAYS()).ok, false);
    end(answers);
    assert.equal((await KITCHEN()).ok, true);
  });
}

/* 1. A wall without a figure of its own */

/** An address with this night figure, open. */
function put(state, address, value) {
  const next = addText(state, address + ", 10243 Berlin"), { id } = next.flats.at(-1);
  const there = found(next, id, [{ id, label: address + ", 10243 Berlin", at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]);
  return open(learned(there, id, { noise: { value, source: "Sample map", date: "2022" } }, false), id);
}
const QUIET = { quiet: 1, sun: 0, commute: 0, cost: 0, bike: 0, late: 0 };
/** Wendenweg 4's one recorded point (41 dB, towards the back, no point towards the entrance) and two made-up neighbours. */
const WENDENWEG = { quiet: 40, loud: 41, points: 1, street: null, yard: { db: 41, points: 1, calculated: false, road: null, faces: "W" } };

// BH-010, D-018
test("a wall without a point, on Wendenweg 4 or at the back: below a flat with a real figure in the list, the ranking sentence and the assistant's comparison", LIMIT, async (t) => {
  for (const value of [WENDENWEG, { ...bySide(50, 50), yard: null, points: 1 }]) await belowTheFigure(t, value);
});

async function belowTheFigure(t, value) {
  const first = put(createState(), "Oranienstraße 25", value), id = first.at;
  const both = put(first, "Karl-Marx-Allee 90", bySide(58, 66)), real = both.at;
  const state = { ...both, flats: both.flats.filter((f) => [id, real].includes(f.id)), wants: QUIET };
  assert.deepEqual(ranking(state).map((r) => [r.id, r.noNight]), [[real, false], [id, true]]);

  const list = listView({ ...state, at: "list" });
  assert.ok(list.indexOf(`data-id="${real}"`) < list.indexOf(`data-id="${id}"`), "the list's order");
  assert.match(words(list), /Quiet nights could not be compared for Oranienstraße 25/);

  const says = (question) => words(answerTo(state, askedOf(state, question)).html);
  assert.match(says("Which flat is first?"), /^Karl-Marx-Allee 90 is first\./);
  assert.match(says("Which flat is first?"), /Oranienstraße 25 stands behind the flats with a night figure: the city has no/);
  assert.doesNotMatch(says("Which flat is quietest?"), /^Oranienstraße 25/);
  assert.match(says("Which flat is quietest?"), /Oranienstraße 25 is not compared: the city has no/);

  let held = state;
  connect({ get: () => held, update: (next) => (held = next) });
  t.after(() => connect(null));
  const { ranking: agents } = await run("get_comparison");
  assert.deepEqual(agents.map((r) => r.name), ["Karl-Marx-Allee 90", "Oranienstraße 25"]);
  assert.ok(!agents[1].meets.includes("Quiet nights") && !agents[1].fails.includes("Quiet nights"));
  assert.match(agents[1].figures.night_noise, /the city has no point on the (street|yard) side/);
}

// BH-010, D-018
test("with the street side picked the figure counts again", LIMIT, () => {
  const first = put(createState(), "Oranienstraße 25", { ...bySide(50, 50), yard: null, points: 1 }), id = first.at;
  const both = put(first, "Karl-Marx-Allee 90", bySide(58, 66));
  const state = { ...both, wants: QUIET };
  assert.equal(ranking(state).find((r) => r.id === id).noNight, true, "open");
  assert.equal(ranking(answer(state, id, { side: "street" })).find((r) => r.id === id).noNight, false);
});

/** The recorded case of Karl-Marx-Allee 90 as the whole page meets it, with these facade points. */
function networkOf(one) {
  const city = cityOf(one), [, street, number] = /^(.*) (\d+)$/.exec(one.address);
  const house = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), hnr_zusatz: "", plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  return async (from) => {
    const url = String(from);
    if (url.startsWith("file:") && !url.endsWith("night.json")) return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(fileURLToPath(url), "utf8")) };
    if (url.endsWith("night.json")) return { ok: true, status: 200, json: async () => ({ date: "2026-12-25", bars: [], cobbles: {} }) };
    const read = url.includes("adressen_berlin") ? { features: [house] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [] };
    return { ok: true, status: 200, json: async () => read };
  };
}

// BH-003, D-018: the rule of the check of random addresses
test("the check holds a yard wall without a point to the rule: the flat stands above no flat with a night figure", LIMIT, async () => {
  const whole = readCase("karl_marx_allee_90"), visit = (one) => inTime(collect(one.address + ", 10243 Berlin", { fetch: networkOf(one), limit: 5000 }));
  const before = await visit(whole);
  const yard = before.noise.value && before.walls.sides.map((side, i) => side === "yard" && before.noise.places[i]).filter(Boolean);
  const points = whole.answers.aa_fp_gesamt2022.filter(({ properties: p }) => !yard.some(([east, north]) => Math.hypot(p.x - whole.at[0] - east, p.y - whole.at[1] - north) < 1));
  const seen = await visit({ ...whole, answers: { ...whole.answers, aa_fp_gesamt2022: points } });
  assert.equal(seen.noise.value.yard, null, "premise: no point on the yard wall");
  assert.equal(seen.noise.value.street.calculated, true);
  assert.deepEqual(broken(seen), []);
  const wrong = structuredClone(seen);
  wrong.onlyQuiet.order.reverse();
  wrong.allWishes.agent.meets.push("Quiet nights");
  assert.deepEqual(broken(wrong).map(([where]) => where), ["list, only Quiet nights", "get_comparison, all wishes"]);
});
