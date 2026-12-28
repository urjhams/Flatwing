// Where the flat is in its house: order of 28 December 2026, part 2 (D-048), and "Printed facts and the visitor's own words".
//
// The interface these tests hold js/place.js to:
//   placeOf({ house, noise, floor, size, map, north, set }) gives
//     { level: "a" | "b" | "c", why, from: "sheet" | "visitor" | null, places: [{ at, faces }], estimate, compass, sun, night }
//   house   the register's ground, as sunHours() takes it: { centre, outline, holes?, floors, street, around }
//   noise   the night figure's places, [east, north, dB, side] in metres from house.centre, or absent
//   floor   { value, sure } or null; 0 is the ground floor
//   size    m2 or null
//   map, north  as packages/plan-reader/sheet/shapes.js gives them, or null
//   set     what the visitor set: { at: [east, north] } in metres from house.centre, or null. A spot that names no side (midway
//           between two) is level b. A spot outside the house is not used: all is as without it, and why says so
//   at      the middle of the flat, inside the house, [east, north] in metres from house.centre; faces: the compass words (walls.js) of the outside walls the place has
//   estimate  on level b the one place the page marks "Estimate" (one of places); else null
//   compass   "fits" or "misread" for a compass read beside a small map; else null
//   sun, night  { low, high, lowAt, highAt, figures }; lowAt and highAt are places; figures is null except on level c, where it
//             holds one figure for each outside wall of the place: sun [{ faces, hours }] (21 March), night [{ faces, db }].
//             night is null without noise places. night.partial: a possible wall has no city figure, so low and high do not
//             hold every place and are never one figure.
//   rangeOver(candidates, figureOf) gives { low, high, lowAt, highAt } or null
//   disagree(fact, printed, typed) gives null or { ask: "once", printed, typed }
// place.js is loaded inside each test, so that the "as today" tests stand on their own.
import test from "node:test";
import assert from "node:assert/strict";
import { inRing, sunHours } from "../js/sun.js";
import { houseFrom, onFloor } from "../js/world/houses.js";
import { readCase, registerOf } from "./noise_sun.mjs";

const load = () => import("../js/place.js");
const C = [390000, 5815000];
const abs = (points) => points.map(([e, n]) => [C[0] + e, C[1] + n]);
const box = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const dir = (deg) => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
/** An outline given with x to the east and y to the north, turned so that its x runs towards the azimuth `to`. */
const turned = (points, to) => points.map(([x, y]) => { const u = dir(to), v = dir(to - 90); return [x * u[0] + y * v[0], x * u[1] + y * v[1]]; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

// A house 60 m from west to east and 12 m deep, its street to the south, alone: on 21 March the south wall has about
// 12 hours of sun and the north wall none.
const groundOf = (outline, more = {}) => ({ centre: C, outline: abs(outline), floors: 6, street: [0, -1], around: [], ...more });
const LONG = groundOf(box(-30, -6, 30, 6));
// The same house with a long block 16 m across the street: the lower floors lose most of the sun, the upper ones none.
const LOW = groundOf(box(-30, -6, 30, 6), { around: [{ outline: abs(box(-200, -28, 200, -22)), floors: 6 }] });
// A house from south to north, a tall block close to its east side: the east wall has no sun, the west wall 6 hours.
const TWO_SIDED = groundOf(box(-6, -30, 6, 30), { street: [-1, 0], around: [{ outline: abs(box(8, -200, 14, 200)), floors: 20 }] });
/** Night noise every 2 m along the walls: the yard wall 40 dB, the end walls 50, the street wall 60, or what `south` says. */
const noiseOf = (south = () => 60) => [
  ...Array.from({ length: 30 }, (_, i) => -29 + 2 * i).flatMap((e) => [[e, 6, 40, "yard"], [e, -6, south(e), "street"]]),
  ...[-4, -2, 0, 2, 4].flatMap((n) => [[-30, n, 50, "end"], [30, n, 50, "end"]]),
];
const NOISE = noiseOf();

const floorIs = (value, sure = true) => (value === null ? null : { value, sure });
const mapOf = (along, side, houseAxis = 90) => ({ along, side, houseAxis });
const northIs = (deg, sure = true) => ({ deg, sure });
const ask = async (more) => (await load()).placeOf({ house: LONG, noise: NOISE, floor: floorIs(2), size: 57.8, map: null, north: null, set: null, ...more });

const inside = (place, house) => {
  const at = [house.centre[0] + place.at[0], house.centre[1] + place.at[1]];
  return inRing(at, house.outline) && !(house.holes ?? []).some((hole) => inRing(at, hole));
};
const facesOf = (places) => new Set(places.flatMap((p) => p.faces));
const easts = (places) => places.map((p) => p.at[0]);
const spread = (places) => Math.max(...easts(places)) - Math.min(...easts(places));
const words = (why) => { assert.ok(typeof why === "string" && why.length > 10, `words for the page: ${why}`); assert.doesNotMatch(why, /\p{Pd}{2}|[\u{2013}\u{2014}]/u); };
const noSingle = (got) => { assert.equal(got.sun.figures, null, "no single sun figure"); if (got.night) assert.equal(got.night.figures, null, "no single night figure"); };

// ---- a), b), c) ------------------------------------------------------------------------------------------------------

// BH-003
test("a) floor unknown: level a, no single figure, and the ranges hold every floor", async () => {
  const on = (floor) => ask({ house: LOW, floor });
  const none = await on(null), ground = await on(floorIs(0)), top = await on(floorIs(5));
  assert.ok(sunHours(LOW, 0).street < sunHours(LOW, 5).street - 5, "the floors of this house differ");
  assert.equal(none.level, "a");
  words(none.why);
  assert.match(none.why, /floor/i);
  assert.equal(none.estimate, null);
  noSingle(none);
  assert.ok(none.sun.low <= ground.sun.low && none.sun.high >= top.sun.high, JSON.stringify([none.sun.low, none.sun.high, ground.sun.low, top.sun.high]));
  assert.deepEqual([none.night.low, none.night.high], [40, 60]);
});

// BH-034
test("a) a floor read but not sure, and a floor the house does not have, are an unknown floor", async () => {
  for (const floor of [floorIs(4, false), floorIs(6), floorIs(9)]) {
    const got = await ask({ floor, map: mapOf(0.25, "left"), north: northIs(0) });
    assert.equal(got.level, "a", JSON.stringify(floor));
    noSingle(got);
  }
});

// BH-003
test("b) floor known, no small map: level b with every place on the floor, one of them the estimate", async () => {
  const got = await ask({});
  assert.equal(got.level, "b");
  assert.equal(got.from, null);
  words(got.why);
  assert.ok(got.places.every((p) => inside(p, LONG)), "every place is in the house");
  assert.ok(Math.min(...easts(got.places)) <= -20 && Math.max(...easts(got.places)) >= 20, `from end to end: ${easts(got.places)}`);
  for (const face of ["N", "S", "E", "W"]) assert.ok(facesOf(got.places).has(face), `a place with a wall to the ${face}`);
  assert.ok(got.places.includes(got.estimate), "the estimate is one of the places");
  noSingle(got);
});

// BH-003
test("b) the ground floor is a floor: 0 is level b, not unknown", async () => {
  assert.equal((await ask({ floor: floorIs(0) })).level, "b");
});

// BH-003
test("b) the places fit the flat's size and the house's outline", async () => {
  const small = await ask({ size: 40 }), large = await ask({ size: 400 }), unknown = await ask({ size: null });
  assert.ok(spread(large.places) < spread(small.places) - 5, `a large flat has less room to move: ${spread(large.places)} against ${spread(small.places)}`);
  assert.ok(unknown.places.length >= 2 && unknown.level === "b", "without a size there are places too");
  const court = groundOf(box(-20, -20, 20, 20), { holes: [abs(box(-8, -8, 8, 8))] });
  const ell = groundOf([[-20, -20], [20, -20], [20, -8], [-8, -8], [-8, 20], [-20, 20], [-20, -20]]);
  for (const house of [court, ell]) {
    const got = await ask({ house, noise: undefined, size: 60 });
    assert.ok(got.places.length >= 4 && got.places.every((p) => inside(p, house)), "no place in the courtyard or outside the L");
    if (house === ell) assert.ok(got.places.some((p) => p.at[0] > 5 && p.at[1] < -8) && got.places.some((p) => p.at[1] > 5 && p.at[0] < -8), "both wings");
  }
});

// BH-003
test("b) a wrong side really changes the sun: the range shows both, with the place of each, and no single figure", async () => {
  const hours = sunHours(TWO_SIDED, 2);
  assert.ok(hours.yard === 0 && hours.street >= 5, `the house of this test: ${hours.yard} and ${hours.street}`);
  const got = await ask({ house: TWO_SIDED, noise: undefined });
  assert.equal(got.level, "b");
  assert.equal(got.sun.low, 0);
  assert.ok(got.sun.high >= hours.street - 0.5, `${got.sun.high} against ${hours.street}`);
  assert.ok(got.places.includes(got.sun.lowAt) && got.places.includes(got.sun.highAt), "which place gives each");
  assert.ok(got.sun.lowAt.faces.some((f) => f === "E" || f === "N"), String(got.sun.lowAt.faces));
  assert.ok(got.sun.highAt.faces.some((f) => f === "W" || f === "S"), String(got.sun.highAt.faces));
  noSingle(got);
});

// BH-003
test("b) the end walls are in the range too", async () => {
  // A house whose long walls look east and west: only an end wall looks south and has more sun than they do.
  const house = groundOf(box(-6, -30, 6, 30), { street: [1, 0] });
  const got = await ask({ house, noise: undefined });
  assert.ok(got.sun.high > sunHours(house, 2).street + 2, `${got.sun.high} against ${sunHours(house, 2).street}`);
  assert.ok(got.sun.highAt.faces.includes("S"), String(got.sun.highAt.faces));
});

// BH-003
test("b) the night noise is a range with the place of each, and without the city's points there is none", async () => {
  const got = await ask({});
  assert.deepEqual([got.night.low, got.night.high], [40, 60]);
  assert.ok(got.night.lowAt.faces.includes("N") && got.night.highAt.faces.includes("S"), "the quiet place is at the yard, the loud one at the street");
  noSingle(got);
  for (const noise of [undefined, []]) assert.equal((await ask({ noise })).night, null);
});

// BH-003
test("c) place read from the sheet for sure: level c with single figures for its walls", async () => {
  const south = await ask({ map: mapOf(0.5, "right"), north: northIs(0) });
  assert.equal(south.level, "c");
  assert.equal(south.from, "sheet");
  assert.equal(south.estimate, null);
  words(south.why);
  assert.match(south.why, /sheet|plan/i);
  assert.deepEqual(south.night.figures, [{ faces: "S", db: 60 }]);
  assert.equal(south.sun.figures.length, 1);
  assert.equal(south.sun.figures[0].faces, "S");
  assert.ok(Math.abs(south.sun.figures[0].hours - sunHours(LONG, 2).street) <= 0.5, String(south.sun.figures[0].hours));
  const north = await ask({ map: mapOf(0.5, "left"), north: northIs(0) });
  assert.deepEqual(north.sun.figures, [{ faces: "N", hours: 0 }]);
  assert.deepEqual(north.night.figures, [{ faces: "N", db: 40 }]);
  // the same sheet drawn the other way round: the compass turns the flat to the other side
  const turnedRound = await ask({ map: mapOf(0.5, "left"), north: northIs(180) });
  assert.deepEqual(turnedRound.night.figures, [{ faces: "S", db: 60 }]);
});

// BH-003
test("c) the place along the house counts from the end the compass says", async () => {
  const noise = noiseOf((e) => (e < 0 ? 70 : 55));
  const west = await ask({ noise, map: mapOf(0.2, "right"), north: northIs(0) });
  const east = await ask({ noise, map: mapOf(0.2, "right"), north: northIs(180) });
  const eastToo = await ask({ noise, map: mapOf(0.8, "left"), north: northIs(0) });
  assert.ok(west.places.every((p) => p.at[0] < -8), String(easts(west.places)));
  for (const got of [east, eastToo]) assert.ok(got.places.every((p) => p.at[0] > 8), String(easts(got.places)));
  assert.deepEqual(west.night.figures, [{ faces: "S", db: 70 }]);
  assert.deepEqual(east.night.figures, [{ faces: "N", db: 40 }]); // heading west, "right" is the north wall
});

// ---- when north is not sure --------------------------------------------------------------------------------------

// BH-003
test("north not sure (the head or the N not read): level b with both ends and both sides, never a single figure", async () => {
  const every = await ask({});
  for (const north of [northIs(0, false), northIs(180, false), null]) {
    const got = await ask({ map: mapOf(0.25, "left"), north });
    const say = JSON.stringify(north);
    assert.equal(got.level, "b", say);
    assert.ok(got.places.every((p) => Math.abs(Math.abs(p.at[0]) - 15) <= 8), `only where the map marks it, from either end: ${easts(got.places)}`);
    assert.ok(got.places.some((p) => p.at[0] < 0) && got.places.some((p) => p.at[0] > 0), `both ends ${say}`);
    assert.ok(facesOf(got.places).has("N") && facesOf(got.places).has("S"), `both sides ${say}`);
    assert.ok(got.places.length < every.places.length, "the map still narrows the places");
    assert.equal(got.sun.low, 0, say);
    assert.ok(got.sun.high >= 11.5, `${say}: ${got.sun.high}`);
    assert.deepEqual([got.night.low, got.night.high], [40, 60]);
    assert.ok(got.places.includes(got.estimate));
    noSingle(got);
  }
});

// ---- the compass -----------------------------------------------------------------------------------------------------

// BH-003
test("compass: a reading that agrees with the outline fits, also a few degrees off", async () => {
  for (const deg of [0, 8, 352, 180, 186]) {
    const got = await ask({ map: mapOf(0.25, "left"), north: northIs(deg) });
    assert.deepEqual([got.compass, got.level], ["fits", "c"], `${deg} degrees`);
  }
});

// BH-003
test("compass: off by a half turn it still fits the axis, so only a clearly read head or N decides", async () => {
  for (const deg of [0, 180]) {
    const got = await ask({ map: mapOf(0.25, "left"), north: northIs(deg, false) });
    assert.deepEqual([got.compass, got.level], ["fits", "b"], `${deg} degrees`);
  }
});

// BH-003
test("compass: a reading that fits no end or side was misread and counts as not read", async () => {
  const unread = await ask({ map: mapOf(0.25, "left"), north: null });
  assert.equal(unread.compass, null);
  for (const north of [northIs(90), northIs(270), northIs(45), northIs(135), northIs(90, false)]) {
    const got = await ask({ map: mapOf(0.25, "left"), north });
    assert.deepEqual([got.compass, got.level], ["misread", "b"], JSON.stringify(north));
    assert.deepEqual(got.places, unread.places);
    noSingle(got);
  }
});

// BH-003
test("compass: it is turned with the sheet, so a house drawn from bottom to top needs another north", async () => {
  // Drawn upright (houseAxis 0) the drawn house runs up the sheet. With north to the left of the sheet (270) it runs east.
  const got = await ask({ map: mapOf(0.25, "left", 0), north: northIs(270) });
  assert.deepEqual([got.compass, got.level], ["fits", "c"]);
  assert.ok(got.places.every((p) => p.at[0] < -8 && p.faces.includes("N") && !p.faces.includes("S")), JSON.stringify(got.places));
  assert.equal((await ask({ map: mapOf(0.25, "left", 0), north: northIs(0) })).compass, "misread");
});

// ---- the visitor's place ---------------------------------------------------------------------------------------------

// BH-003
test("c) a place the visitor set: level c, You placed it here, single figures", async () => {
  const open = await ask({});
  for (const face of ["N", "S"]) {
    const spot = open.places.find((p) => p.faces.length === 1 && p.faces[0] === face) ?? open.places.find((p) => p.faces.includes(face));
    const got = await ask({ set: { at: spot.at } });
    assert.deepEqual([got.level, got.from, got.places.length, got.estimate], ["c", "visitor", 1, null], face);
    assert.match(got.why, /You placed it here/);
    assert.deepEqual(got.places[0].at, spot.at);
    assert.ok(got.sun.figures.some((f) => f.faces === face) && got.night.figures.some((f) => f.faces === face), JSON.stringify(got.sun.figures));
  }
});

// BH-012
test("the visitor's place stands apart from the sheet's and goes before it; neither is changed", async () => {
  const given = { map: mapOf(0.2, "right"), north: northIs(0) }, before = JSON.stringify(given);
  const sheet = await ask(given), open = await ask({});
  const spot = open.places.reduce((a, b) => (b.at[0] > a.at[0] ? b : a));
  const set = { at: [...spot.at] };
  const mine = await ask({ ...given, set });
  assert.deepEqual([sheet.from, mine.from], ["sheet", "visitor"]);
  assert.ok(mine.places[0].at[0] > 8 && sheet.places[0].at[0] < -8);
  assert.doesNotMatch(sheet.why, /You placed/);
  assert.equal(JSON.stringify(given), before);
  assert.deepEqual(set.at, spot.at);
});

// BH-003
test("a place set on an unknown floor does not make the floor known", async () => {
  const got = await ask({ floor: null, set: { at: [0, -3] } });
  assert.equal(got.level, "a");
  noSingle(got);
});

// ---- the range for any set of candidates -----------------------------------------------------------------------------

test("the range takes any set of places or rooms, and says which gives each end", async () => {
  const { rangeOver } = await load();
  const rooms = [{ id: 1, h: 2 }, { id: 2, h: null }, { id: 3, h: 7 }, { id: 4, h: 0 }];
  assert.deepEqual(rangeOver(rooms, (r) => r.h), { low: 0, high: 7, lowAt: rooms[3], highAt: rooms[2] });
  assert.deepEqual(rangeOver([rooms[0]], (r) => r.h), { low: 2, high: 2, lowAt: rooms[0], highAt: rooms[0] });
  assert.equal(rangeOver([rooms[1]], (r) => r.h), null);
  assert.equal(rangeOver([], (r) => r.h), null);
});

// ---- the ten drawn sheets --------------------------------------------------------------------------------------------

// From packages/plan-reader/tests/sheets/list.mjs, copied as plain data (the site's tests do not import the packages):
// id, expected level, floor, size, and the small map and compass in the shape of sheet/shapes.js.
// house: the outline the city would give for it. where: the way from the middle of the house to the marked flat (level c).
const RECT = [[-25, -9], [25, -9], [25, 9], [-25, 9]];
const ELL = [[-20, -15], [2, -15], [2, 1.5], [20, 1.5], [20, 15], [-20, 15]];
const SHEETS = [
  { id: "s1-everything", level: "c", floor: 4, size: 55, map: mapOf(0.215, "both"), north: northIs(0), house: RECT, where: dir(270) },
  { id: "s2-two-languages", level: "b", floor: 2, size: 55, map: null, north: null, house: RECT },
  { id: "s3-no-floor", level: "a", floor: null, size: 35, map: null, north: null, house: RECT },
  // north at 135 degrees: the house drawn from left to right runs to the azimuth 90 - 135
  { id: "s4-turned-north", level: "c", floor: 1, size: 70, map: mapOf(0.75, "left"), north: northIs(135), house: turned(ELL, 90 - 135), where: dir(90 - 135) },
  { id: "s5-thin-walls", level: "b", floor: 3, size: 50, map: mapOf(0.25, "left"), north: null, house: ELL },
  { id: "s6-big-table", level: "b", floor: 5, size: 21, map: mapOf(0.25, "left"), north: null, house: ELL },
  { id: "s7-balcony-counted", level: "b", floor: 0, size: 52, map: null, north: null, house: RECT },
  { id: "s8-photo", level: "c", floor: 4, size: 55, map: mapOf(0.215, "both"), north: northIs(0), house: RECT, where: dir(270) },
  { id: "s9-coloured", level: "b", floor: 2, size: 59, map: null, north: null, house: RECT },
  { id: "s10-coloured-bare", level: "a", floor: null, size: null, map: null, north: null, house: RECT },
];

// BH-003
for (const s of SHEETS) { // each sheet at its level
  test(`sheet ${s.id}: level ${s.level}`, async () => {
    const house = groundOf(s.house);
    const got = await ask({ house, noise: undefined, floor: floorIs(s.floor), size: s.size, map: s.map, north: s.north });
    assert.equal(got.level, s.level);
    words(got.why);
    if (s.level !== "c") return noSingle(got);
    assert.equal(got.compass, "fits");
    assert.ok(got.sun.figures.length >= 1);
    assert.ok(got.places.every((p) => inside(p, house) && dot(p.at, s.where) > 4), `towards the marked end: ${JSON.stringify(got.places)}`);
  });
}

// ---- printed facts and the visitor's own words -----------------------------------------------------------------------

// BH-012
test("printed and typed differ by more than rounding: ask once, with both values", async () => {
  const { disagree } = await load();
  for (const [fact, printed, typed] of [["size", 57.81, 51], ["size", 57.81, 57], ["size", 57.81, 57.5], ["size", 57, 75], ["floor", 4, 3], ["floor", 0, 1], ["rooms", 2, 3], ["rooms", 1.5, 2], ["address", "Papierweg 8, 10999 Berlin", "Papierweg 18, 10999 Berlin"]])
    assert.deepEqual(disagree(fact, printed, typed), { ask: "once", printed, typed }, `${fact} ${printed} against ${typed}`);
});

// BH-012
test("the same figure, rounded or written alike, asks nothing, and so does a missing side", async () => {
  const { disagree } = await load();
  for (const [fact, printed, typed] of [["size", 57.81, 57.81], ["size", 57.81, 57.8], ["size", 57.81, 58], ["size", 64.5, 64.5], ["floor", 4, 4], ["floor", 0, 0], ["rooms", 1.5, 1.5],
    ["address", "Papierweg 8, 10999 Berlin", "papierweg 8,  10999 Berlin "], ["size", 57.81, null], ["size", undefined, 51], ["floor", null, 0], ["floor", 0, undefined]])
    assert.equal(disagree(fact, printed, typed), null, `${fact} ${printed} against ${typed}`);
});

// ---- as today ----------------------------------------------------------------------------------------------------------

// BH-003
test("as today: the sun of a side is what it was", () => {
  const got = sunHours(LONG, 2);
  assert.deepEqual([got.street, got.yard, got.floor], [12, 0, 2]);
});

// BH-003
test("as today: the 3D still stands the flat in the middle of the house and lights the floor it is told", () => {
  const house = houseFrom({ id: "x", centre: C, outline: abs(box(-30, -6, 30, 6)), floors: 6, floor: 2 });
  assert.deepEqual([house.at.map(Math.round), house.z, house.any], [[0, 0], 5.6, undefined]);
  assert.equal(onFloor(house, null).any, 20);
});

// ---- repair round 1: what the small map cannot settle ------------------------------------------------------------------

// BH-003
test("courtyard block: a courtyard wall of the opposite wing is not on the marked side", async () => {
  const house = groundOf(box(-30, -25, 30, 25), { holes: [abs(box(-18, -13, 18, 13))] });
  for (const along of [0.3, 0.5, 0.7]) {
    const got = await ask({ house, noise: undefined, size: 60, map: mapOf(along, "right"), north: northIs(0) });
    assert.ok(got.places.every((p) => p.at[1] < -13), `south wing at ${along}: ${JSON.stringify(got.places)}`);
    assert.ok(got.sun.low >= 11.5, `at ${along}: ${got.sun.low}`);
  }
});

// BH-003
test("a side that does not narrow to one answer stays on level b with the range", async () => {
  const house = groundOf(box(-25, -12, 25, 12));
  for (const along of [0.45, 0.5, 0.55]) {
    const got = await ask({ house, noise: undefined, map: mapOf(along, "both"), north: northIs(0) });
    assert.equal(got.level, "b", `at ${along}`);
    assert.equal(got.from, null);
    words(got.why);
    assert.doesNotMatch(got.why, /north was not read/);
    assert.deepEqual([got.sun.low === 0, got.sun.high >= 11.5], [true, true], JSON.stringify([got.sun.low, got.sun.high]));
    noSingle(got);
  }
});

// BH-003
test("the marked side is built against another house: the other side is never given as read from the sheet", async () => {
  const house = groundOf(box(-25, -6, 25, 6), { around: [{ outline: abs(box(-25, -20, 25, -6)), floors: 6 }] });
  const got = await ask({ house, noise: undefined, map: mapOf(0.5, "right"), north: northIs(0) });
  assert.equal(got.level, "b");
  assert.equal(got.from, null);
  noSingle(got);
});

// BH-003
test("a front of short pieces with small jogs counts as one front", async () => {
  const front = Array.from({ length: 12 }, (_, i) => [[-30 + 5 * i, i % 2 ? -7.5 : -6], [-25 + 5 * i, i % 2 ? -7.5 : -6]]).flat();
  const house = groundOf([...front, [30, 6], [-30, 6], front[0]]);
  const open = await ask({ house, noise: undefined, size: 72 });
  assert.ok(open.places.some((p) => p.faces.includes("S") && Math.abs(p.at[0]) < 15), JSON.stringify(open.places));
  assert.ok(open.sun.high >= 11.5, String(open.sun.high));
  const south = await ask({ house, noise: undefined, size: 72, map: mapOf(0.5, "right"), north: northIs(0) });
  assert.ok(south.places.every((p) => p.faces.join() === "S"), JSON.stringify(south.places));
  assert.ok(south.sun.low >= 8 && south.sun.high >= 8, JSON.stringify([south.sun.low, south.sun.high]));
});

// ---- repair round 2: a mark far from every place, and slanted ends ----------------------------------------------------

/** A mark that no place near it shows on the marked side is not read: level b, or a flat really at the mark. */
const atTheMark = (got, x, say) => {
  if (got.level !== "c") return noSingle(got);
  assert.ok(got.places.every((p) => Math.abs(p.at[0] - x) <= 8), `${say}: read from the sheet, but far from the mark at ${x}: ${easts(got.places)}`);
};

// BH-003
test("an L-shaped house: the mark on the bar's south wall is never read as the end of the other wing", async () => {
  const house = groundOf([[-30, -20], [-18, -20], [-18, 8], [30, 8], [30, 20], [-30, 20], [-30, -20]]);
  for (const along of [0.5, 0.8]) {
    const got = await ask({ house, noise: undefined, map: mapOf(along, "right"), north: northIs(0) });
    atTheMark(got, -30 + 60 * along, `along ${along}`);
    assert.ok(got.places.every((p) => Math.abs(p.at[0] - (-30 + 60 * along)) <= 8), `along ${along}: ${easts(got.places)}`);
  }
});

// BH-003
test("a mark on a front built against a neighbour is not moved along the house to the open half", async () => {
  const house = groundOf(box(-30, -6, 30, 6), { around: [{ outline: abs(box(-30, -20, 0, -6)), floors: 6 }] });
  for (const along of [0.1, 0.2, 0.3]) {
    const got = await ask({ house, noise: undefined, map: mapOf(along, "right"), north: northIs(0) });
    assert.equal(got.level, "b", `along ${along}: ${easts(got.places)}`);
    noSingle(got);
  }
});

// BH-003
test("b) a front that ends at a slant still has places: the sunniest wall of Sonnenallee 100 is in the range", async () => {
  const house = registerOf(readCase("sonnenallee_100")).house.value.ground;
  for (const size of [57.8, 72, 100]) {
    const got = await ask({ house, noise: undefined, floor: floorIs(3), size });
    assert.ok(got.sun.high >= 5, `${size} m2: ${got.sun.low} to ${got.sun.high}`);
    assert.ok(got.places.every((p) => inside(p, house)));
  }
});

// ---- review of pull request 54 -----------------------------------------------------------------------------------------

// BH-003
test("sun: the house's own courtyard walls shade like any wall", async () => {
  const house = groundOf(box(-20, -20, 20, 20), { holes: [abs(box(-8, -8, 8, 8))] });
  const got = await ask({ house, noise: undefined, floor: floorIs(0), set: { at: [0, 11] } });
  assert.deepEqual(got.sun.figures, [{ faces: "S", hours: 0 }]);
});

// BH-003
test("b) night: a possible wall without a city figure marks the range as incomplete", async () => {
  const street = await ask({ noise: NOISE.filter((p) => p[3] === "street") });
  assert.deepEqual([street.level, street.night.low, street.night.high, street.night.partial], ["b", 60, 60, true]);
  assert.equal((await ask({})).night.partial, false);
  assert.equal((await ask({ floor: null, noise: NOISE.filter((p) => p[3] === "street") })).night.partial, true);
});

// A house 20 m deep: a flat there is on one side.
const DEEP = groundOf(box(-30, -10, 30, 10));

// BH-003
test("a place set midway between two sides names none: level b with both, and why", async () => {
  for (const set of [{ at: [0, 0] }, { at: [0, 0.01] }, { at: [0, -0.3] }]) {
    const got = await ask({ house: DEEP, noise: undefined, set });
    const say = JSON.stringify(set);
    assert.deepEqual([got.level, got.from], ["b", null], say);
    assert.match(got.why, /halfway|two sides/i);
    words(got.why);
    assert.ok(facesOf(got.places).has("N") && facesOf(got.places).has("S"), say);
    assert.ok(got.places.every((p) => Math.abs(p.at[0]) <= 4), `only near the spot: ${easts(got.places)}`);
    assert.deepEqual([got.sun.low, got.sun.high >= 11.5], [0, true], say);
    assert.ok(got.places.includes(got.estimate));
    noSingle(got);
  }
  const named = await ask({ house: DEEP, noise: undefined, set: { at: [0, -4] } });
  assert.deepEqual([named.level, named.from, named.sun.figures.map((f) => f.faces)], ["c", "visitor", ["S"]]);
});

// BH-003
test("a place set outside the house is not level c: every place stays, and why", async () => {
  const every = await ask({ house: DEEP, noise: undefined });
  const court = groundOf(box(-20, -20, 20, 20), { holes: [abs(box(-8, -8, 8, 8))] });
  for (const [house, at] of [[DEEP, [0, 200]], [DEEP, [0, -14]], [court, [0, 0]]]) {
    const got = await ask({ house, noise: undefined, set: { at } });
    assert.deepEqual([got.level, got.from], ["b", null], String(at));
    assert.match(got.why, /not inside the house/);
    words(got.why);
    noSingle(got);
    if (house === DEEP) assert.deepEqual(got.places, every.places);
  }
});

// BH-003
test("a place set between two places that look different ways is not level c", async () => {
  const open = await ask({ noise: undefined, size: 40 });
  // the last place that looks one way only and the corner place beside it: the spot halfway between them
  const corner = open.places.find((p) => p.faces.length === 2 && p.faces.includes("S") && p.faces.includes("E"));
  const beside = open.places.filter((p) => p.faces.join() === "S" && Math.abs(p.at[1] - corner.at[1]) < 0.1).reduce((a, b) => (b.at[0] > a.at[0] ? b : a));
  const got = await ask({ noise: undefined, size: 40, set: { at: [(corner.at[0] + beside.at[0]) / 2, corner.at[1]] } });
  assert.deepEqual([got.level, got.from], ["b", null]);
  assert.ok(facesOf(got.places).has("E") && got.places.length >= 2, JSON.stringify(got.places));
  noSingle(got);
});

// BH-003
test("c) places near the mark that differ by more than 1 h of sun or 2 dB are not one answer", async () => {
  const shaded = groundOf(box(-30, -6, 30, 6), { around: [{ outline: abs(box(-30, -20, 0, -12)), floors: 6 }] });
  const loud = noiseOf((e) => (e < 4 ? 55 : 60));
  for (const [say, more] of [["sun", { house: shaded, noise: undefined, floor: floorIs(1) }], ["night", { noise: loud }]]) {
    const got = await ask({ ...more, map: mapOf(0.5, "right"), north: northIs(0) });
    assert.deepEqual([got.level, got.from], ["b", null], say);
    noSingle(got);
    if (say === "sun") assert.ok(got.sun.high - got.sun.low > 1, JSON.stringify([got.sun.low, got.sun.high]));
    else assert.deepEqual([got.night.low, got.night.high], [55, 60]);
  }
});

// BH-003
test("c) the sun figure is that of the known floor, not of another", async () => {
  const hours = [];
  for (const floor of [0, 5]) hours.push((await ask({ house: LOW, floor: floorIs(floor), map: mapOf(0.5, "right"), north: northIs(0) })).sun.figures[0].hours);
  assert.ok(Math.abs(hours[0] - 0.7) <= 0.5 && Math.abs(hours[1] - 12) <= 0.5, JSON.stringify(hours));
});

// BH-003
test("a) an unknown floor: the range reaches from the lowest floor to the highest", async () => {
  const got = await ask({ house: LOW, floor: null, set: { at: [0, -3] } });
  assert.ok(got.sun.low < 1 && got.sun.high >= 11.5, JSON.stringify([got.sun.low, got.sun.high]));
});

// BH-012
test("a size typed with a German decimal comma is the same number", async () => {
  const { disagree } = await load();
  for (const [fact, printed, typed] of [["size", 57.81, "57,81"], ["size", 57.81, "57,8"], ["size", "57,81", 57.81], ["rooms", 1.5, "1,5"]])
    assert.equal(disagree(fact, printed, typed), null, `${fact} ${printed} against ${typed}`);
  assert.deepEqual(disagree("size", 57.81, "51,5"), { ask: "once", printed: 57.81, typed: "51,5" });
});

// BH-003
test("b) a mark on a side with no open wall says so, not that several places fit", async () => {
  const house = groundOf(box(-25, -6, 25, 6), { around: [{ outline: abs(box(-25, -20, 25, -6)), floors: 6 }] });
  const got = await ask({ house, noise: undefined, map: mapOf(0.5, "right"), north: northIs(0) });
  assert.match(got.why, /no open wall/);
  words(got.why);
});

// BH-003
test("b) a place trimmed at a slanted end takes its sun from the real wall", async () => {
  const house = groundOf([[-20, -6], [20, -6], [16, 6], [-20, 6], [-20, -6]], { around: [{ outline: abs(box(24, -14, 30, -6)), floors: 6 }] });
  const got = await ask({ house, noise: undefined, size: 72, map: mapOf(0.9, "right"), north: northIs(0) });
  // from 0.4 m inside the house the neighbour takes another 0.3 h
  assert.deepEqual([got.level, got.sun.low, got.sun.high], ["b", 2, 9.3]);
});

// BH-003
test("boundaries: a square house, the compass tolerance, floors that do not exist, and the estimate beside a map", async () => {
  const square = groundOf(box(-10, -10, 10, 10));
  for (const deg of [0, 90, 180, 270]) assert.equal((await ask({ house: square, noise: undefined, map: mapOf(0.5, "right"), north: northIs(deg) })).compass, "fits", `square ${deg}`);
  for (const [deg, compass] of [[15, "fits"], [25, "misread"]]) assert.equal((await ask({ map: mapOf(0.25, "left"), north: northIs(deg) })).compass, compass, `${deg} degrees`);
  for (const floor of [-1, 2.5]) assert.equal((await ask({ floor: floorIs(floor) })).level, "a", `floor ${floor}`);
  const got = await ask({ map: mapOf(0.25, "left"), north: null });
  const off = (p) => Math.abs(Math.abs(p.at[0]) - 15);
  assert.equal(off(got.estimate), Math.min(...got.places.map(off)), "the estimate is nearest to the mark");
});

// BH-003
test("a spot midway between two sides of an L house names none, though the places nearby look one way", async () => {
  const house = groundOf([[-20, -20], [20, -20], [20, -8], [-8, -8], [-8, 20], [-20, 20], [-20, -20]]);
  const got = await ask({ house, noise: undefined, size: 25, set: { at: [-14, -11] } });
  assert.deepEqual([got.level, got.from], ["b", null]);
  assert.match(got.why, /halfway/);
  assert.ok(got.sun.low < 1 && got.sun.high >= 5.5, JSON.stringify([got.sun.low, got.sun.high]));
  noSingle(got);
});

// BH-003
test("c) night: a wall of the placed flat without a city figure marks the figures as incomplete", async () => {
  const noise = NOISE.filter((p) => p[3] !== "end");
  const corner = (await ask({ noise })).places.find((p) => p.faces.includes("S") && p.faces.includes("E"));
  const got = await ask({ noise, set: { at: corner.at } });
  assert.deepEqual([got.level, [...facesOf(got.places)].sort()], ["c", ["E", "S"]]);
  assert.deepEqual(got.night.figures, [{ faces: "S", db: 60 }]);
  assert.equal(got.night.partial, true);
});

// BH-003
test("b) between two sides with no map, the estimate is the place nearest the spot", async () => {
  const at = [19, 0.3];
  const got = await ask({ house: DEEP, noise: undefined, set: { at } });
  const far = (p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1]);
  assert.equal(got.level, "b");
  assert.equal(far(got.estimate), Math.min(...got.places.map(far)), JSON.stringify([got.estimate, got.places]));
});

// BH-003
test("a place set outside the house is not used: the sheet's reading stands, and why says so", async () => {
  const sheet = { house: DEEP, noise: undefined, map: mapOf(0.5, "right"), north: northIs(0) };
  for (const more of [sheet, { ...sheet, north: northIs(0, false) }, { ...sheet, floor: null }]) {
    const { why: without, ...expected } = await ask(more);
    const { why, ...got } = await ask({ ...more, set: { at: [0, 200] } });
    assert.deepEqual(got, expected);
    assert.match(why, /not inside the house.*not used/);
    assert.ok(why.endsWith(without), why);
    words(why);
  }
});

// BH-003
test("a through flat placed near the middle line is level c: it reaches both walls", async () => {
  for (const y of [0, 0.3, -0.3]) {
    const got = await ask({ noise: undefined, set: { at: [0, y] } });
    assert.deepEqual([got.level, got.from, got.sun.figures?.map((f) => f.faces).sort()], ["c", "visitor", ["N", "S"]], `at ${y}`);
  }
});
