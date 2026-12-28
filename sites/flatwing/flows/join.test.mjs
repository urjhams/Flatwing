import { answerHeard } from "../js/ui/heard.js";
// Where the two halves of the page meet: the flow (store, ladder, answers) and the 3D, the floor plan and the
// actions for agents. An added flat can have a flat number of its own. Only the three samples have a 3D house.
import test from "node:test";
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { planView, sleepIn, takePlan, turnPlan, withPlan } from "../js/ui/plan.js";
import * as store from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { climb } from "../js/ladder.js";
import { askAll } from "../js/ask_all.js";
import { readPlan } from "./plan_fixtures.mjs";
import { capsuleView } from "../js/ui/views/capsule.js";

const DAY = "2026-12-23";
const ID = "added-1";
const HOUSE = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: [389000, 5820000], lonLat: [13.34, 52.52], area: "011001" };
const NOISE = { value: bySide(40, 62), source: "Berlin noise map 2022, calculated for each wall", date: "2022" };
const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const LISTING = "Schöne Wohnung\nAnbieter: Lindenhof Homes, Wohnung WS-107\nTurmstraße 21\n10559 Berlin\nKaltmiete: 800 €\nZimmer: 2";
const flatOf = (state, id = ID) => state.flats.find((f) => f.id === id);
const soon = () => new Promise((done) => setImmediate(done));
const added = (text = LISTING) => store.found(store.addText(store.createState(), text), ID, [HOUSE]);

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
/** The page's actions on a state, without a document. */
function page(t, state) {
  t.after(() => connect(null));
  connect({ get: () => state, update: (next) => (state = next) });
  return { state: () => state, run: (name, args) => actions.get(name).execute(args) };
}

// BH-024
test("an added flat with a flat number has no 3D house: the flat picture stays and the world is not asked about it", async () => {
  const calls = [];
  let options;
  const world = new Proxy({}, { get: (_, name) => (...args) => void calls.push([name, ...args]) });
  const canvas = { hidden: true };
  const bridge = createBridge({ canvas, meta: { content: "" }, load: async () => ({ mountWorld: (_, given) => { options = given; queueMicrotask(() => given.onReady({})); return world; } }) });
  const state = added();
  assert.equal(flatOf(state).ref, "WS-107");
  await bridge.start(state);
  await soon();
  bridge.update(takePlan(state, ID, readPlan("2-studio")));
  assert.deepEqual(options.flats.map((f) => f.id), ["kreuzberg", "karlshorst", "marzahn"]);
  assert.equal(canvas.hidden, true, "no canvas over the flat picture");
  assert.deepEqual(calls.filter(([name]) => name === "flyTo" || name === "setFlat"), []);
});

// BH-006
test("an added flat with a flat number and no size has the field for its size under the plan", () => {
  assert.match(planView(added(), ID), /data-field="size"/);
  assert.doesNotMatch(planView(store.createState(), "kreuzberg"), /data-field="size"/);
});

// BH-006
test("Add plan stands once on a flat's page, before what only the owner knows", () => {
  const two = store.addText(added(), LISTING); // every sample comes with its rooms, so both are added flats
  for (const id of [ID, "added-2"]) {
    const state = store.open(two, id);
    const html = withPlan(flatView(state), state);
    // Since the order of 27 December 2026 (D-040) the invitation is the Rooms question; the capsule says "Add plan".
    const rooms = 'data-action="panel" data-id="rooms"';
    assert.equal(html.split(rooms).length, 2, id);
    assert.ok(html.indexOf(rooms) < html.indexOf("What the city knows") && html.indexOf("What the city knows") < html.indexOf("What only the owner knows"), id);
    assert.equal(capsuleView(state.flats.find((f) => f.id === id), "rooms").split("Add plan").length, 2, id);
    const opened = store.openPanel(state, "rooms");
    assert.equal(withPlan(flatView(opened), opened).split(">Floor plan<").length, 2, `${id}: its panel, once`);
  }
});

// BH-003, BH-008
test("the night figure that a plan picks on an added flat keeps the city's source and date", () => {
  const state = store.learned(added(), ID, { noise: NOISE }, false);
  const plan = turnPlan(sleepIn(takePlan(state, ID, readPlan("2-studio")), ID, 2), ID, "top");
  assert.deepEqual(flatOf(plan).facts.night_db, { value: 62, source: NOISE.source, date: NOISE.date, by: "your floor plan" });
  const gone = takePlan(plan, ID, null);
  assert.equal(flatOf(gone).facts.night_db, undefined);
  assert.equal(flatOf(gone).open.filter((q) => q.id === "side").length, 1, "the owner can still be asked");
});

test("parks and costs of an added flat with a flat number are refused, not claimed to be shown", async (t) => {
  const { run, state } = page(t, added());
  const before = state();
  for (const property of ["parks", "cost"]) assert.equal((await run("show_on_map", { flat: ID, property })).ok, false, property);
  assert.equal(state(), before);
});

test("check_listing calls only a sample's listing invented", async (t) => {
  const { run } = page(t, added(LISTING + "\nBitte überweisen Sie vor der Besichtigung eine Kaution von 500 €."));
  const sources = async (flat) => (await run("check_listing", { flat })).signs.map((s) => s.source).join("; ");
  assert.match(await sources(ID), /The listing you pasted/);
  assert.doesNotMatch(await sources(ID), /invented/);
  assert.match(await sources("karlshorst"), /The sample listing, invented/);
});

// BH-012
test("a company's own answer about a flat number is not replaced by a later message, for one flat and for all", async () => {
  const unit = { ref: "WS-101", known: true, viewings: "after six, ring twice", as_of: DAY };
  const ask = async () => [unit];
  const start = store.createState();
  const flat = flatOf(start, "kreuzberg");
  const one = await climb(flat, "viewings", { owners: OWNERS, listing: flat.text, consent: true, ask });
  const context = { owners: OWNERS, listings: { kreuzberg: flat.text } };
  const { cards } = await askAll([flat], "viewings", context);
  const all = await askAll([flat], "viewings", { ...context, consent: cards, ask });
  const states = { one: store.siteSaid(start, "kreuzberg", "viewings", one), all: store.partnerSaid(start, "viewings", all.answers, all.companies) };
  for (const [name, state] of Object.entries(states)) {
    const read = { settle: { flat: "kreuzberg", fact: "viewings", value: "2027-01-04", source: "message", by: "the owner, by message", date: DAY }, quote: "4.1.", signs: [], ask: [] };
    const later = store.replied(state, "kreuzberg", "viewings", read, DAY);
    assert.equal(flatOf(later, "kreuzberg").got.viewings.value, unit.viewings, name);
    assert.equal(flatOf(later, "kreuzberg").apart.length, 1, `${name}: the message is kept beside it`);
  }
});

// BH-011
test("note_reply does what the button does: heating on an added flat counts, and the words are kept", async (t) => {
  const { run, state } = page(t, added());
  const asked = await run("note_reply", { flat: ID, fact: "heating", reply: "2" });
  assert.equal(asked.ok, true, asked.reason);
  connect(null);
  const yes = page(t, answerHeard(state(), "yes"));
  const out = await yes.run("get_comparison");
  assert.equal(out.ranking.find((r) => r.id === ID).out, true);
  assert.equal(flatOf(yes.state()).replies[0].words, "2");
  assert.equal(yes.state().history.length, 2, "one step, so Undo takes it back");
});

// BH-012
test("note_reply does not claim that a message replaced the company's own answer", async (t) => {
  const answer = { value: "yard", source: "site", by: "Lindenhof Homes", date: DAY, unit: true };
  const { run, state } = page(t, store.siteSaid(store.createState(), "kreuzberg", "side", { answer }));
  const out = await run("note_reply", { flat: "kreuzberg", fact: "side", reply: "zur Straße" });
  assert.equal(out.ok, false);
  assert.match(out.reason, /already has an answer/);
  assert.equal(flatOf(state(), "kreuzberg").got.side.value, "yard");
  assert.equal(flatOf(state(), "kreuzberg").apart.length, 1, "the page shows it beside the answer");
});

test("the messages of the actions name a flat by the number of its ad, as the page does", async (t) => {
  const { run } = page(t, store.listingNumber(added("Schöne Wohnung\nTurmstraße 21\n10559 Berlin\nKaltmiete: 800 €"), ID, "123456789"));
  assert.match((await run("write_message", { flat: ID, question: "side" })).german, /123456789/);
  assert.match((await run("ask_owner", { flat: ID, fact: "side" })).messages[0].german, /123456789/);
});

// BH-025
test("get_comparison lists the questions the page still asks: none about a flat its company does not know", async (t) => {
  const state = store.siteSaid(store.createState(), "karlshorst", "side", { company: { name: "Lindenhof Homes", onList: true, knows: false, date: DAY } });
  const { questions } = await page(t, state).run("get_comparison");
  const plain = { genuine: "really on offer?", side: "bedroom side" };
  // changed by review 17, round 1: agents get no internal name for who can answer
  assert.deepEqual(questions.map(({ flat, asks }) => ({ flat, asks })), store.openQuestions(state).map(({ flat, asks }) => ({ flat, asks: asks.map((id) => plain[id] ?? id) })));
  assert.ok(questions.every((q) => q.flat !== "karlshorst"));
});
