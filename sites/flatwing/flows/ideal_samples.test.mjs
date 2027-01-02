// The three samples are ideal cases: they open with their rooms and the side their rooms face, as sample data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planOf, planView, takePlan, turnPlan } from "../js/ui/plan.js";
import { createState, open, openPanel, openQuestions, ranking, startOver } from "../js/ui/store.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { startView } from "../js/ui/views/start.js";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";

const SAMPLES = ["kreuzberg", "karlshorst", "marzahn"];
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const figure = (state, id) => { const said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`.replace(/&#39;|&amp;#39;/g, "'"); };
// the owner's tiles are still tiles
const tile = (html, id) => words(html.match(new RegExp(`<button class="tile[^"]*"[^>]*data-id="${id}"[^>]*>([\\s\\S]*?)</button>`))[1]);
const page = (state, id) => flatView(open(state, id));
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
const asks = (state, id) => flatOf(state, id).open.some((q) => q.id === "side");

// BH-006
test("each sample opens with its rooms, its bedroom's noise figure and the side of its bedroom as sample data", () => {
  const state = createState();
  for (const id of SAMPLES) {
    const html = page(state, id);
    const flat = flatOf(state, id);
    assert.match(figure(open(state, id), "night"), new RegExp(`^${flat.info.night[0]} dB bedroom`), id);
    // BH-326: only what an owner said is a line of the section. The sample's side is sample data: no line, and not asked.
    assert.doesNotMatch(html, /data-(id|fact)="side"/, id);
    assert.equal(asks(state, id), false, id);
    assert.doesNotMatch(words(html), /Add plan|where is the bedroom| or \d+ dB/, id);
    assert.match(words(flatView(openPanel(open(state, id), "night"))), /Berlin noise map 2022, calculated for each wall, night, 2022/, `${id}: the opened panel gives the figure's source and date`);
  }
  assert.equal(state.history.length, 0, "it is not something the visitor did");
  assert.equal(state.plans, undefined);
});

// BH-006
test("the side given with a sample is the side its plan gives: the street of each plan is set", () => {
  const state = createState();
  for (const [id, street, other] of [["kreuzberg", "bottom", "top"], ["karlshorst", "bottom", "top"], ["marzahn", "left", "right"]]) {
    assert.equal(planOf(state, id).street, street, id);
    const sides = (name) => planOf(state, id).rooms.find((r) => r.name === name).sides;
    assert.ok(sides("Living room").includes(street), `${id}: the living room is on the street`);
    assert.ok(!sides("Bedroom").includes(street), `${id}: the bedroom is not`);
    const same = flatOf(turnPlan(state, id, street), id);
    for (const fact of ["night_db", "sun_h"]) assert.equal(same.facts[fact].value, flatOf(state, id).facts[fact].value, id);
    const turned = turnPlan(state, id, other);
    assert.equal(flatOf(turned, id).facts.night_db.value, flatOf(state, id).info.night[1], `${id}: pressing another side still answers`);
    assert.equal(flatOf(turned, id).got.side.value, "street", id);
  }
});

test("an agent reads the samples in this state within its size limits, with no internal fact name", { timeout: 5_000 }, async (t) => {
  const actions = new Map();
  registerActions({ register: (action) => actions.set(action.name, action) });
  t.after(() => connect(null));
  const read = async (state) => {
    connect({ get: () => state, update: () => {} });
    return actions.get("get_comparison").execute({});
  };
  const state = createState();
  const out = await read(state);
  assert.equal(out.ranking[0].figures.night_noise, "37 to 58 dB, bedroom 37 dB");
  assert.doesNotMatch(JSON.stringify(out), /genuine|night_db/i);
  // changed by the plan of 2026-12-25, parts N and S (D-020): the answer says what the night figure is and gives an estimate for each known bedroom. It was 2200 and 3200.
  assert.ok(JSON.stringify(out).length <= 2700);
  const wants = Object.fromEntries(["quiet", "sun", "commute", "cost", "late", "breakins", "bike", "child", "groceries"].map((k) => [k, 1]));
  assert.ok(JSON.stringify(await read({ ...state, wants })).length <= 3700);
});

// BH-006
test("the headline and the ranking are what the page's rules give for the sample state", () => {
  const state = createState();
  assert.match(words(page(state, "kreuzberg")), /Sleep in the quiet\. The sun is on the street side\./);
  assert.match(words(page(state, "karlshorst")), /The listing names a floor that isn.*t there\./);
  assert.match(words(page(state, "marzahn")), /Sleep in the quiet\. The sun is on the street side\./);
  // changed by the plan of 2026-12-25, part A (D-017): the red flat stands last
  assert.deepEqual(ranking(state).map((r) => r.id), ["marzahn", "kreuzberg", "karlshorst"]);
  assert.ok(openQuestions(state).every((q) => q.id !== "side"));
});

// BH-008
test("a sample's plan can be taken away or replaced by an own picture, and Start over brings the sample back", () => {
  const state = createState();
  for (const id of SAMPLES) {
    const gone = takePlan(state, id, null);
    assert.ok(asks(gone, id), id);
    assert.equal(flatOf(gone, id).facts.night_db, undefined, id);
    const { street, things, ...reading } = structuredClone(planOf(state, id));
    const own = takePlan(gone, id, reading);
    assert.equal(own.plans[id].street, undefined, id);
    assert.ok(asks(own, id), id);
    const again = startOver(own);
    assert.equal(asks(again, id), false, id);
    assert.equal(planOf(again, id), planOf(state, id), id);
  }
});

test("Marzahn's sample rooms are the prototype's reading of its plan, and the picture's author is credited", () => {
  const state = createState();
  const plan = planOf(state, "marzahn");
  const { p2 } = JSON.parse(readFileSync(new URL("../../../prototype/plans.json", import.meta.url), "utf8"));
  assert.deepEqual(plan.walls, p2.walls);
  assert.deepEqual(plan.open, p2.open);
  assert.deepEqual(plan.rooms.map((r) => [r.id, r.m2, r.sides]), p2.rooms.map((r) => [r.id, r.m2, r.sides]));
  assert.ok(plan.things.length > 0 && plan.things.every(([, x, y]) => Math.abs(x) < plan.w / 2 && Math.abs(y) < plan.d / 2), "its furniture stands inside it");

  const credit = /Plattenbau P2.*Martin Püschel, Wikimedia Commons.*CC BY-SA 3\.0/;
  const panel = (s, id) => words(planView(openPanel(open(s, id), "rooms"), id));
  assert.match(panel(state, "marzahn"), credit);
  assert.match(panel(turnPlan(state, "marzahn", "right"), "marzahn"), credit, "the rooms are still from that picture");
  assert.doesNotMatch(panel(state, "kreuzberg"), credit);
  const { street, things, ...reading } = structuredClone(plan);
  reading.rooms = reading.rooms.slice(0, 3);
  assert.doesNotMatch(panel(takePlan(state, "marzahn", reading), "marzahn"), credit, "the visitor's own picture");
});

test("where the page says the samples are invented, it says that their rooms and the side of their rooms are sample data", () => {
  const note = /their rents, their sizes and their rooms are invented, and so is the side each room faces: all of it is sample data\./;
  const state = createState();
  assert.match(page(state, "kreuzberg"), note);
  assert.match(listView(open(state, "list")), note);
});
