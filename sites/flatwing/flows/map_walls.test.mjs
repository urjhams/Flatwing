// The flat map and the 3D say of each wall what the night panel says (D-018, D-019): its colour only with a figure of its
// own, pale without one, and the caption under the map with the panel's names. The answers of the city are recorded ones.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers";
import { nightWalls, noiseFor, wallNames } from "../js/ui/noise.js";
import { createState } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";
import { mapOf } from "../js/world/flat_map.js";
import { houseFrom } from "../js/world/houses.js";
import { showOf } from "../js/world/shows.js";
import { colourOf, PALE, SIDE } from "../js/world/sides.js";
import { T, createLayers, hex } from "../js/world/tests/stage.mjs";
import { cardsOf, dotsOf, wrongWalls } from "../scripts/check_night.mjs";
import { cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";

const LIMIT = { timeout: 20_000 };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const MORE = JSON.parse(readFileSync(new URL("../tests/fixtures/noise_sun/check_night.json", import.meta.url), "utf8"));

/** The flat of a recorded case, as the page keeps it. */
async function flatOf(name) {
  const one = MORE[name] ?? readCase(name);
  const noise = await inTime(noiseFor({ at: one.at, label: one.address }, cityOf(one)));
  return { id: "added-1", name: "Sample 1", facts: {}, open: [], address: { id: "a1", label: one.address, at: one.at }, city: { noise, house: registerOf(one).house } };
}
const houseOf = (flat) => houseFrom({ ...flat.city.house.value.ground, id: flat.id });
/** The layer "night" as layers.js draws it on this house. */
function drawn(house, what) {
  const h = { house, g: new T.Group(), layer: null };
  createLayers({ calm: true }).put(h, what);
  return h.layer;
}
/** The value and the colour of each bar. */
function barsOf(house, what) {
  const [bars] = drawn(house, what).g.children;
  return what.noise.map(([, , db], i) => { const c = new T.Color(); bars.getColorAt(i, c); return [db, hex(c)]; });
}
/** The panel, the flat map and the 3D of a flat, side by side. */
function seenOf(flat) {
  const { noise } = flat.city, show = showOf("night", houseOf(flat), { noise: noise.places, walls: noise.value, names: wallNames(flat) });
  return { cards: cardsOf(cityPanel(flat, "night")), sides: (noise.places ?? []).map((place) => place[3]), ...dotsOf(mapOf(flat, { night: true })), bars: show ? barsOf(houseOf(flat), show.what) : [] };
}
const NOISE_2022 = " Berlin noise map 2022, at night, outside the wall. Berlin city register of buildings (ALKIS), read 25 Dec 2026";
const MAPS = {
  weserstrasse_50: ["Pale: the north-east wall and the south-west wall, not calculated. Pale too: the other walls.", { street: PALE, yard: PALE, end: PALE }],
  rathenaustrasse_47: ["Blue: the north-east wall, 57 dB. Pale: the south-west wall, not calculated. Pale too: the other walls.", { street: PALE, yard: SIDE.yard, end: PALE }],
  akeleiweg_2: ["Blue: the west wall, 60 dB. Pale: the east wall, not calculated. Pale too: the other walls.", { street: PALE, yard: SIDE.yard, end: PALE }],
  karl_marx_allee_90: ["Orange: the street wall, 62 dB. Blue: the yard wall, 40 dB. Yellow: the other walls.", SIDE],
  "Privatstraße 7 2": ["Orange: the west wall, 54 dB. Blue: the east wall, 40 dB. Yellow: the other walls.", SIDE],
  roads_not_read: ["Pale: the north wall and the south wall, not checked. Pale too: the other walls.", { street: PALE, yard: PALE, end: PALE }],
  "Wendenweg 4": ["Pale: the west wall, not calculated. Pale too: the other walls. No dots: the east wall, no figure for this wall.", { yard: PALE, end: PALE }],
};

// BH-003, BH-005, D-018, D-019
for (const [name, [caption, colours]] of Object.entries(MAPS)) test(`${name}: the dots, the bars and the caption say of each wall what the night panel says`, LIMIT, async () => {
  const seen = seenOf(await flatOf(name));
  assert.deepEqual(wrongWalls(seen), []);
  assert.equal(seen.caption, caption + NOISE_2022);
  for (const list of [seen.dots, seen.bars.map(([, colour]) => colour)]) assert.deepEqual(Object.fromEntries(seen.sides.map((side, i) => [side, list[i]])), { ...colours });
  seen.bars.forEach(([db, colour]) => assert.equal(db === null, colour === PALE, "a pale bar has no value"));
});

// BH-003, BH-024
test("no points: the panel has no walls, so the map and the 3D mark none and the caption speaks of none", LIMIT, async () => {
  const seen = seenOf(await flatOf("no_points"));
  assert.deepEqual([seen.cards, seen.dots, seen.bars, wrongWalls(seen)], [null, [], [], []]);
  assert.match(seen.caption, /^With the houses around it, north is up\./);
});

// BH-005
test("a sample's map says which colour is which wall, with the figures of its panel", () => {
  for (const flat of createState().flats) {
    const { yard, street } = cardsOf(cityPanel(flat, "night")), { caption } = dotsOf(mapOf(flat, { night: true }));
    assert.ok(caption.includes(`Orange: the street wall, ${street.db} dB. Blue: the yard wall, ${yard.db} dB.`), caption);
    assert.match(caption, /Berlin noise map 2022/);
  }
});

// D-018
test("one function decides for the panel, the map and the 3D what a wall is called and whether it has a figure", () => {
  const names = { street: "East wall", yard: "West wall", compass: true }, side = (db, calculated) => ({ db, calculated });
  const said = (value, sample) => { const { street, yard, end } = nightWalls(value, names, sample); return [street.said, yard.said, end.known]; };
  assert.deepEqual(said({ street: side(62, true), yard: side(40, false) }), ["62 dB", "40 dB", true]);
  assert.deepEqual(said({ street: side(38, false), yard: side(57, true) }), ["not calculated", "57 dB", false]);
  assert.deepEqual(said({ street: side(38, null), yard: side(33, null) }), ["not checked", "not checked", false]);
  assert.deepEqual(said({ street: null, yard: side(41, false) }), ["not calculated", "not calculated", false]);
  assert.deepEqual(said({ quiet: 39, loud: 60 }, true), ["60 dB", "39 dB", true]);
  assert.deepEqual(said(undefined), ["not calculated", "not calculated", false], "not told is not known");
  assert.equal(nightWalls({ street: side(62, true), yard: null }, names).street.name, "East wall");
  assert.deepEqual([colourOf(null, "yard"), colourOf(0, "yard")], [PALE, SIDE.yard]);
});

// BH-005, D-018
test("a wall that is shown in the 3D is lit in its colour only when it has a figure, also a wall between the two and one without a point", LIMIT, async () => {
  const light = (flat, wall, more = {}) => {
    const { noise } = flat.city, layer = drawn(houseOf(flat), showOf("night", houseOf(flat), { noise: noise.places, walls: noise.value, ...more }).what);
    layer.tick(9, wall, false);
    return hex(layer.glow.material.color);
  };
  const [weser, rathenau, karl, wenden] = await Promise.all(["weserstrasse_50", "rathenaustrasse_47", "karl_marx_allee_90", "Wendenweg 4"].map(flatOf));
  assert.deepEqual([light(weser, "street"), light(weser, "yard"), light(weser, "NW")], [PALE, PALE, PALE]);
  assert.deepEqual([light(rathenau, "street"), light(rathenau, "yard")], [PALE, SIDE.yard]);
  assert.deepEqual([light(karl, "street"), light(karl, "yard"), light(karl, "E")], [SIDE.street, SIDE.yard, SIDE.end]);
  assert.equal(light(wenden, "street"), PALE, "no point on the entrance wall");
});

test("the rule of the check sees a wrong colour, a value, a wrong caption and a side's name", LIMIT, async () => {
  const seen = seenOf(await flatOf("rathenaustrasse_47")), at = seen.sides.indexOf("street");
  const wrong = (change) => { const copy = structuredClone(seen); change(copy); return wrongWalls(copy).map(([where]) => where); };
  assert.deepEqual(wrong(() => {}), []);
  assert.deepEqual(wrong((s) => { s.dots[at] = SIDE.yard; }), ["map"]);
  assert.deepEqual(wrong((s) => { s.dots.pop(); }).includes("map"), true);
  assert.deepEqual(wrong((s) => { s.bars[at] = [39, PALE]; }), ["3D"]);
  assert.deepEqual(wrong((s) => { s.bars[at][1] = SIDE.street; }), ["3D"]);
  assert.deepEqual(wrong((s) => { s.caption = s.caption.replace("57 dB", "39 dB"); }), ["map, caption"]);
  assert.ok(wrong((s) => { s.caption = "The dots are the noise points on the walls: orange to the street, blue to the yard."; }).length >= 2);
  assert.deepEqual(wrong((s) => { s.cards = null; }), ["map"]);
  assert.deepEqual(wrong((s) => { s.house = { map: true, world: false }; }), ["3D"], "bars without a house");
  assert.deepEqual(wrong((s) => { s.house = { map: true, world: false }; s.bars = []; }), []);
});
