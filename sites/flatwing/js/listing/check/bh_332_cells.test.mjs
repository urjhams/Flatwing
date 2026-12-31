// BH-332 to BH-336: the rules for the cells of the expected table. Code only: no model anywhere.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";
import { FLATS } from "../../flats.js";
import { claim, data } from "./fixtures/data.mjs";

const load = async () => (await import("./check_claims.js")).checkClaims;
const said = (c) => [c.result, c.source, c.date];
const NOTHING = ["ask", undefined, undefined];
const YOURS = "your floor plan", SAMPLES = "the sample's plan";

test("BH-332 a size is compared only with a plan that has a scale of its own", async () => {
  const checkClaims = await load();
  const size = (plan) => said(checkClaims([claim("Wohnfläche: 72 m²", "size")], data({ plan }))[0]);
  const plan = (area, scale, more) => ({ rooms: 3, all_rooms_read: true, area, scale, ...more });
  assert.deepEqual(size(plan(72.0, "bar")), ["fits", YOURS, null]);
  assert.deepEqual(size(plan(75.6, "bar")), ["fits", YOURS, null]);
  assert.deepEqual(size(plan(76.0, "dimensions")), ["ask", YOURS, null]);
  assert.deepEqual(size(plan(79.3, "bar")), ["differs", YOURS, null]);
  assert.deepEqual(size(plan(90.0, "size")), NOTHING);
  assert.deepEqual(size(plan(72.0, undefined)), NOTHING);
  assert.deepEqual(size(plan(72.0, "bar", { all_rooms_read: false })), NOTHING);
  assert.deepEqual(size(null), NOTHING);
});

test("BH-333 the rooms of a listing are counted the German way", async () => {
  const checkClaims = await load();
  const { planForCheck } = await import("./plan_rooms.js");
  const { planOf } = await import("../../ui/plan.js");
  const rooms = (quote, plan) => checkClaims([claim(quote, "rooms")], data({ plan }))[0];
  const full = { rooms: 3, unclear: 0, all_rooms_read: true };
  assert.deepEqual(said(rooms("Zimmer: 3", full)), ["fits", YOURS, null]);
  assert.equal(rooms("Zimmer: 3", { ...full, rooms: 2 }).result, "differs");
  assert.equal(rooms("Zimmer: 3", { ...full, unclear: 1 }).result, "ask");
  assert.equal(rooms("Zimmer: 3", { ...full, all_rooms_read: false }).result, "ask");
  assert.equal(rooms("Zimmer: 2,5", full).result, "ask");
  assert.equal(rooms("Zimmer: 3", { ...full, sample: true }).source, SAMPLES);
  for (const [i, quote] of ["Zimmer: 3", "Zimmer: 3", "Zimmer: 4"].entries()) {
    const got = rooms(quote, planForCheck(planOf({}, FLATS[i].id), { sample: true }));
    assert.deepEqual([got.result, got.source], ["fits", SAMPLES], FLATS[i].id);
  }
});

test("BH-334 a kind of heating is held against the block's figure", async () => {
  const checkClaims = await load();
  const SOURCE = "Berlin heat plan, share of the block's use";
  const held = (quote, city) => said(checkClaims([claim(quote, "heating", "building")], data({ city }))[0]);
  const block = (gas, district, oil, electric) => ({ heat: { value: { gas, district, oil, electric }, source: SOURCE, date: null } });
  for (const [quote, shares, result] of [
    ["Gas-Etagenheizung", [76, 14, 10, 0], "ask"],
    ["Gas-Zentralheizung", [100, 0, 0, 0], "fits"],
    ["Fernwärme", [0, 100, 0, 0], "fits"],
    ["Fernwärme", [100, 0, 0, 0], "differs"],
    ["Fernwärme", [80, 0, 0, 0], "ask"],
    ["Gas-Zentralheizung", [95, 5, 0, 0], "fits"],
    ["Zentralheizung", [100, 0, 0, 0], "ask"],
  ]) assert.deepEqual(held(quote, block(...shares)), [result, SOURCE, null], `${quote} ${shares}`);
  assert.deepEqual(held("Fernwärme", {}), NOTHING);
});

test("BH-335 the plan that lane check gets has the rooms with their kinds, the area and the scale", async () => {
  const { roomKind, planForCheck } = await import("./plan_rooms.js");
  const { planOf } = await import("../../ui/plan.js");
  for (const [name, kind] of [["Küche", "kitchen"], ["Bad", "bath"], ["WC", "wc"], ["Hall", "hall"], ["Flur", "hall"], ["Abstellraum", "storage"], ["Balkon", "balcony"], ["Study", "room"], ["Room 2", "room"], ["Wohnküche", null], [null, null]]) {
    assert.equal(roomKind(name), kind, String(name));
  }
  const sample = (id) => planForCheck(planOf({}, id), { sample: true });
  const three = { rooms: 3, unclear: 0, all_rooms_read: true, area: 72, scale: null, sample: true };
  assert.deepEqual(sample("kreuzberg"), three);
  assert.deepEqual(sample("karlshorst"), three);
  assert.deepEqual(sample("marzahn"), { ...three, rooms: 4, area: 71.9 });
  const reading = { rooms: [{ id: 1, name: "Bedroom", m2: 20 }, { id: 2, name: null, m2: 10 }], scale: "bar", levels: true };
  assert.deepEqual(planForCheck(reading), { rooms: 1, unclear: 1, all_rooms_read: false, area: 30, scale: "bar", sample: false });
  assert.equal(planForCheck(undefined), null);
});

test("BH-336 a rent with no rent limit is held against the official range", async () => {
  const checkClaims = await load();
  const SOURCE = "Berliner Mietspiegel 2026", DATE = "2025-09-01";
  const range = (low, high, from, to) => ({ range: { value: { low, high, over_high: { from, to } }, source: SOURCE, date: DATE } });
  const rent = (quote, city, wishes = {}) => said(checkClaims([claim(quote, "rent")], data({ city, wishes }))[0]);
  const first = range(415, 839, 241, 504);
  assert.deepEqual(rent("Kaltmiete: 1.080 €", first), ["differs", SOURCE, DATE]);
  assert.equal(rent("Kaltmiete: 690 €", range(437, 1271, 0, 0))[0], "fits");
  assert.equal(rent("Kaltmiete: 450 €", range(374, 458, 0, 0))[0], "fits");
  assert.equal(rent("Kaltmiete: 900 €", range(600, 950, 0, 60))[0], "ask");
  assert.deepEqual(rent("Kaltmiete: 1.080 €", first, { rent_limit: 900 }).slice(0, 2), ["differs", "your wish"]);
});
