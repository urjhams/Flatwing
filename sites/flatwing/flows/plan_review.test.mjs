// Review findings on the floor plan step: what the plan may change, how its rooms are numbered, what a tapped-away
// room keeps, a flat added by address. The readings here come from the real reader on the package's own drawings.
import test from "node:test";
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import * as plans from "../js/ui/plan.js";
import { addText, createState, fieldsOf, found, learned, open, openPanel, ranking, undo } from "../js/ui/store.js";
import { settle } from "../js/settle.js";
import { readPlan } from "./plan_fixtures.mjs";
import { without } from "../../../packages/plan-reader/ui/plan_math.js";

const { createStep, planView, sleepIn, takePlan, turnPlan } = plans;
const ID = "kreuzberg";
const flatOf = (state, id = ID) => state.flats.find((f) => f.id === id);
const sideOpen = (state, id = ID) => flatOf(state, id).open.some((q) => q.id === "side");
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
/** data-id to the words of each "Where do you sleep?" button. */
const roomButtons = (html) => Object.fromEntries([...html.matchAll(/data-action="sleep" data-id="(\d+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]));
const soon = () => new Promise((done) => setImmediate(done));

/** A settled answer from somebody, as ladder.js and reply.js hand it to settle(). */
const told = (state, source, value, id = ID) => ({ ...state, flats: settle(state, { flat: id, fact: "side", value, source, by: "the owner", date: "2026-12-23" }).flats });

// BH-012
test("a plan never overrides an answer about the bedroom side, and turning or removing it keeps that answer", () => {
  for (const source of ["site", "card", "message"]) {
    const before = told(open(createState(), ID), source, "street");
    const answer = flatOf(before).got.side;
    const read = takePlan(before, ID, readPlan("2-studio"));
    for (const state of [turnPlan(sleepIn(read, ID, 2), ID, "bottom"), turnPlan(sleepIn(read, ID, 2), ID, "left")]) {
      assert.deepEqual(flatOf(state).got.side, answer, source);
      assert.equal(flatOf(state).facts.night_db.value, 60, source);
      assert.match(words(planView(state, ID)), /already have an answer about the bedroom side/i, source);
      const gone = takePlan(state, ID, null);
      assert.deepEqual(flatOf(gone).got.side, answer, source);
      assert.equal(flatOf(gone).facts.night_db.value, 60, source);
      assert.equal(sideOpen(gone), false, source);
    }
  }
});

// BH-012
test("an answer that comes after the plan replaces it and stays when the plan goes", () => {
  const read = turnPlan(sleepIn(takePlan(open(createState(), ID), ID, readPlan("2-studio")), ID, 2), ID, "top");
  assert.equal(flatOf(read).got.side.source, "plan");
  const replied = told(read, "message", "yard");
  const gone = takePlan(turnPlan(replied, ID, "bottom"), ID, null);
  assert.equal(flatOf(gone).got.side.source, "message");
  assert.equal(flatOf(gone).facts.night_db.value, 39);
});

// BH-006
test("the rooms under the plan have the numbers of the drawing: the largest is 1", () => {
  const flat = readPlan("3-balcony"); // 25.5, 10.1, 9.7 and 15.3 m² under the ids 2 to 5
  const html = planView(takePlan(open(createState(), ID), ID, flat), ID);
  assert.deepEqual(roomButtons(html), { 2: "Room 1", 5: "Room 2", 3: "Room 3", 4: "Room 4" });
  assert.match(words(html), /Room 1: 25\.5 m² Room 2: 15\.3 m² Room 3: 10\.1 m² Room 4: 9\.7 m²/);
});

/** What the page gets from the plan step after rooms were tapped away, through createStep. */
async function tapped(flat, ids) {
  let onFlat, got;
  const step = createStep({ load: async () => ({ mountPlanStep: (_, options) => { onFlat = options.onFlat; return { setSize() {} }; } }), box: () => ({}), onFlat: (_, reading) => (got = reading) });
  await step.show({ replaceChildren() {} }, { id: ID, size: 72 });
  await soon();
  const gone = new Set(ids);
  onFlat(without(flat, gone), { gone: flat.rooms.filter((r) => gone.has(r.id)) });
  return got;
}

// BH-006
test("tapping a room away does not give the other rooms new numbers, as the drawing keeps them", async () => {
  const state = takePlan(open(createState(), ID), ID, readPlan("3-balcony"));
  const after = takePlan(state, ID, await tapped(readPlan("3-balcony"), [3]));
  assert.deepEqual(roomButtons(planView(after, ID)), { 2: "Room 1", 5: "Room 2", 4: "Room 4" });

  // Without a scale bar the rooms that stay grow. The order is still the one of the drawing.
  const room = (id, m2) => ({ id, m2, name: null, at: [id, 0], floor: [], sides: [] });
  const flat = { size: 68, scale: "size", w: 10, d: 10, px: { ppm: 50, cx: 0, cy: 0 }, walls: [], open: [], rooms: [room(1, 30), room(2, 20), room(3, 18)] };
  const grown = takePlan(open(createState(), ID), ID, await tapped(flat, [2]));
  assert.ok(grown.plans[ID].rooms[1].m2 > 20, "room 3 is now drawn larger than the room that was left out");
  assert.deepEqual(roomButtons(planView(grown, ID)), { 1: "Room 1", 3: "Room 3" });
});

// BH-008
test("on a plan without a scale bar a tapped-away room keeps the street side and the bedroom", () => {
  for (const [name, bedroom, other] of [["2-studio", 2, 4], ["5-no-bar", 2, 4]]) {
    const flat = readPlan(name);
    assert.equal(flat.scale, "size", name);
    const said = turnPlan(sleepIn(takePlan(open(createState(), ID), ID, flat), ID, bedroom), ID, "top");
    const fewer = without(flat, new Set([other]));
    assert.notEqual(fewer.walls, flat.walls, "the flat is drawn again at another scale");
    for (const reading of [fewer, flat]) { // left out, then brought back
      const state = takePlan(said, ID, reading);
      assert.equal(state.plans[ID].street, "top", name);
      assert.equal(state.plans[ID].sleep, bedroom, name);
      assert.equal(flatOf(state).facts.night_db.value, 60, name);
      assert.deepEqual(ranking(state), ranking(said), name);
    }
  }
});

// BH-008
test("a bedroom that is tapped away, or whose number now means another room, is not kept", () => {
  const flat = readPlan("2-studio");
  const said = turnPlan(sleepIn(takePlan(open(createState(), ID), ID, flat), ID, 2), ID, "top");
  const without2 = takePlan(said, ID, without(flat, new Set([2])));
  assert.equal(without2.plans[ID].sleep, undefined);
  assert.equal(without2.plans[ID].street, "top");
  // The same picture read again with another size can number the rooms anew.
  const renumbered = { ...flat, rooms: flat.rooms.map((r) => ({ ...r, id: r.id === 2 ? 3 : r.id === 3 ? 2 : r.id })) };
  assert.equal(takePlan(said, ID, renumbered).plans[ID].sleep, undefined);
});

const HOUSE = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: [389000, 5820000], lonLat: [13.34, 52.52], area: "011001" };
const NOISE = { value: bySide(40, 62), source: "Berlin noise map 2022, calculated for each wall", date: "2022" };
/** A flat added by address, with or without the city's noise figure. */
function added(noise = NOISE, text = "Turmstraße 21, 10559 Berlin") {
  const state = found(addText(createState(), text), "added-1", [HOUSE]);
  return noise ? learned(state, "added-1", { noise }, false) : state;
}
const missing = (state) => ranking(state).find((r) => r.id === "added-1").missing;
const inPlan = (state, street) => turnPlan(sleepIn(takePlan(state, "added-1", readPlan("2-studio")), "added-1", 2), "added-1", street);

// BH-008
test("on a flat added by address the street side switch puts the city's night figure into the ranking", () => {
  const start = added();
  // lead's ruling, 23 December: the noise map has asked about the bedroom already and nobody has answered (D-005).
  assert.ok(sideOpen(start, "added-1"));
  assert.equal(flatOf(start, "added-1").facts.night_db, undefined);
  const loud = inPlan(start, "top");
  assert.deepEqual(flatOf(loud, "added-1").facts.night_db, { value: 62, source: NOISE.source, date: NOISE.date, by: "your floor plan" });
  assert.ok(!missing(loud).includes("night_db"));
  const quiet = turnPlan(loud, "added-1", "bottom");
  assert.equal(flatOf(quiet, "added-1").facts.night_db.value, 40);
  const mid = (s) => ranking(s).find((r) => r.id === "added-1").mid;
  assert.ok(mid(quiet) > mid(loud), "a quiet bedroom ranks higher");

  for (const gone of [turnPlan(quiet, "added-1", "left"), takePlan(quiet, "added-1", null)]) {
    assert.equal(flatOf(gone, "added-1").facts.night_db, undefined);
    assert.equal(flatOf(gone, "added-1").got?.side, undefined);
    // lead's ruling, 23 December: the plan answered a question that was open, so taking the plan back opens it again.
    assert.equal(sideOpen(gone, "added-1"), true, "the question was open before the plan");
  }
});

// BH-012
test("on an added flat too the owner's answer wins over the plan", () => {
  const replied = told(inPlan(added(), "top"), "message", "yard", "added-1");
  const gone = takePlan(replied, "added-1", null);
  assert.equal(flatOf(gone, "added-1").facts.night_db.value, 40);
  assert.equal(flatOf(gone, "added-1").got.side.source, "message");
});

// BH-008
test("a city figure that arrives after the plan was read still reaches the ranking", () => {
  const early = inPlan(added(null), "top");
  assert.equal(flatOf(early, "added-1").facts.night_db, undefined);
  assert.match(words(planView(early, "added-1")), /noise figure for this house is not there/i);
  assert.equal(plans.catchUp(early), early, "nothing to do yet");
  const late = plans.catchUp(learned(early, "added-1", { noise: NOISE }, false));
  assert.equal(flatOf(late, "added-1").facts.night_db.value, 62);
  assert.doesNotMatch(words(planView(late, "added-1")), /noise figure for this house is not there/i);
  assert.equal(plans.catchUp(late), late);
});

// BH-006
test("a flat added by address has a field for its listed size, so that a plan without a scale bar can be read", () => {
  const state = openPanel(open(added(), "added-1"), "rooms");
  const field = /<input[^>]*data-field="size"[^>]*>/;
  assert.match(planView(state, "added-1"), field);
  assert.match(words(planView(state, "added-1")), /size/i);
  assert.doesNotMatch(planView(createState(), ID), field, "a sample has its size");

  const sized = plans.listedSize(state, "added-1", " 65,5 m² ");
  assert.equal(flatOf(sized, "added-1").size, 65.5);
  assert.match(planView(sized, "added-1"), /<input[^>]*value="65\.5"/);
  assert.equal(flatOf(undo(sized), "added-1").size, undefined);
  for (const bad of ["big", "0", "-3"]) assert.equal(plans.listedSize(state, "added-1", bad), state, bad);
});

// BH-006
test("a pasted listing without a size gets the field too, and the figure counts as a correction of the listing", () => {
  const state = added(NOISE, "Turmstraße 21, 10559 Berlin. Kaltmiete 800 €. 2 Zimmer.");
  assert.equal(flatOf(state, "added-1").size, undefined);
  assert.match(planView(state, "added-1"), /data-field="size"/);
  const sized = plans.listedSize(state, "added-1", "58");
  assert.equal(flatOf(sized, "added-1").size, 58);
  assert.equal(fieldsOf(flatOf(sized, "added-1")).size, 58);
});
