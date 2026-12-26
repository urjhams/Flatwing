// The buildings around any address (../near.js), from three answers of the city's register that were saved on
// 24 December 2026 (fixtures/near/, only the fields geom, aog and bezgfk). No network.
import test from "node:test";
import assert from "node:assert/strict";
import { PATIENCE, RADIUS, SOURCE, buildingsAt, requestFor, sift, streetOf } from "../near.js";
import { HOMES, extentOf, houseFrom, middle, neighbours, onFloor } from "../houses.js";
import { eyeOf, screenOf, shot } from "../camera.js";
import { near, sameNumbers } from "./helpers.mjs";
import { ANSWERS, within } from "./answers.mjs";

const LIMIT = { timeout: 20_000 };
const AT = [392000, 5820000];
const box = (x, y, w, d) => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2], [x - w / 2, y - d / 2]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const building = (ring, aog, bezgfk = "Wohnhaus", ...holes) => ({ type: "Feature", geometry: { type: "MultiPolygon", coordinates: [[ring, ...holes]] }, properties: { bezgfk, aog } });
const ask = (features, more) => within(buildingsAt(AT, async () => ({ features }), more));
const street = (outline, at, others) => streetOf(outline.map(([e, n]) => [e - AT[0], n - AT[1]]), at, others?.map((ring) => ring.map(([e, n]) => [e - AT[0], n - AT[1]]))).map((v) => Math.round(v * 1000) / 1000 + 0);

test("one request: 300 m around the address, and only the three fields that are read", () => {
  const url = new URL(requestFor([392799.583, 5817935.409])), get = (key) => url.searchParams.get(key);
  assert.equal(url.host, "gdi.berlin.de");
  assert.deepEqual([get("typeNames"), get("propertyName"), get("cql_filter")], ["alkis_gebaeude:gebaeude", "geom,aog,bezgfk", "DWITHIN(geom,POINT(392799.583 5817935.409),300,meters)"]);
  assert.equal(RADIUS, 300);
  assert.match(new URL(requestFor(AT, 150)).searchParams.get("cql_filter"), /,150,meters/);
});

// BH-003
test("three real answers become a house with its street and its neighbours", LIMIT, async () => {
  const want = { kreuzberg: [5, 385, [-0.429, -0.903]], mitte: [25, 111, [-0.996, -0.086]], spandau: [1, 342, [-0.547, -0.837]] };
  for (const [name, [floors, around, to]] of Object.entries(want)) {
    const answer = ANSWERS[name], asked = [];
    const { value, source, date } = await within(buildingsAt(answer.at, async (url) => { asked.push(url); return answer; }));
    assert.equal(asked.length, 1, "one request serves the floors, the map and the 3D");
    assert.equal(source, SOURCE);
    assert.match(date, /^20\d\d-\d\d-\d\d$/);
    const { ground } = value;
    assert.deepEqual([value.floors, ground.floors, ground.around.length, value.around.length], [floors, floors, around, around], name);
    sameNumbers(ground.street, to, name, 1e-3);
    assert.ok(ground.around.every((b) => b.floors > 0 && b.outline.length >= 4));
    assert.ok(!ground.around.some((b) => b.outline === ground.outline), "the house is not its own neighbour");
    assert.ok(neighbours(houseFrom({ ...ground, id: name })).length > 100, name);
  }
});

// BH-008
test("the camera of the Kreuzberg address looks from the street where the approved sample has it", LIMIT, async () => {
  const { value } = await within(buildingsAt(ANSWERS.kreuzberg.at, async () => ANSWERS.kreuzberg));
  sameNumbers(value.ground.street, [-0.4158, -0.9095], "the sample next door", 0.02);
});

// BH-008
test("the street is at the wall where the address stands", () => {
  const long = box(0, 0, 60, 12);
  assert.deepEqual(street(long, [0, -5]), [0, -1], "at the middle of the south wall");
  assert.deepEqual(street(long, [24, -5]), [0, -1], "far along the same wall: not the short end");
  assert.deepEqual(street(long, [-3, 5]), [0, 1]);
  assert.deepEqual(street(long, [29, 0]), [1, 0], "at the short end");
  assert.deepEqual(street([...long].reverse(), [0, -5]), [0, -1], "whichever way round the outline is drawn");
  assert.deepEqual(street(long, [0, -9]), [0, -1], "also when the address is in front of the house");
  const notch = [[-10, -6], [-1, -6], [-1, -5], [1, -5], [1, -6], [10, -6], [10, 6], [-10, 6]].map(([x, y]) => [AT[0] + x, AT[1] + y]);
  assert.deepEqual(street(notch, [-0.8, -5.2]), [0, -1], "the side of a door is no street side");
});

// BH-008
test("an address in the middle of the house says nothing: the longest wall that is free", () => {
  const wide = box(0, 0, 20, 12);
  assert.deepEqual(street(wide, [0.2, 0.1]), [0, -1], "the first of the two longest");
  assert.deepEqual(street(wide, [0.2, 0.1], [box(0, -12, 20, 12)]), [0, 1], "a wall against another house faces no street");
  assert.deepEqual(street(box(0, 0, 10, 14), [0, 0], [box(10, 0, 10, 14), box(-10, 0, 10, 14)]), [0, -1], "between two houses in a row");
  const all = [box(20, 0, 20, 12), box(-20, 0, 20, 12), box(0, 12, 20, 12), box(0, -12, 20, 12)];
  assert.deepEqual(street(wide, [0, 0], all), [0, -1], "closed in on all sides it still looks somewhere");
});

test("parts of buildings, garages, sheds and buildings without floors are left out of the neighbours", LIMIT, async () => {
  const { value } = await ask([
    building(box(0, 0, 20, 12), 4), building(box(40, 0, 10, 10), 3), building(box(60, 0, 10, 10), 3, "Bürogebäude"),
    building(box(40, 0, 5, 5), 6, null), building(box(80, 0, 5, 5), 1, "Garage"), building(box(90, 0, 5, 5), 1, "Schuppen"), building(box(100, 0, 5, 5), null),
    { type: "Feature", geometry: null, properties: { bezgfk: "Wohnhaus", aog: 2 } },
    { ...building([], 2), geometry: { type: "Polygon", coordinates: [box(0, 50, 10, 10)] } },
  ]);
  assert.deepEqual(value.around.map((b) => b.floors), [3, 3, 2]);
  assert.equal(value.ground.around, value.around);
});

// BH-034
test("the floors are those of a building that holds the address, never of the one next door", LIMIT, async () => {
  assert.equal((await ask([building(box(0, 0, 20, 12), 2), building(box(0, 1, 8, 8), 8)])).value.floors, 8, "the taller of two");
  const beside = await ask([building(box(30, 0, 20, 12), 7)]);
  assert.deepEqual([beside.value, beside.why], [null, "none"]);
  const yard = await ask([building(box(0, 0, 60, 60), 7, "Wohnhaus", box(0, 0, 20, 20))]);
  assert.equal(yard.why, "none", "an address in the yard of a block is not in the block");
  assert.equal((await ask([building(box(0, 0, 20, 12), 1, "Tiefgarage")])).why, "none", "nor in the garage under it");
});

// BH-003
test("a tower on a low block stands as the tower, a staircase does not stand for its house", LIMIT, async () => {
  const block = building(box(20, 0, 80, 40), 2), tower = building(box(0, 0, 14, 14), 12, null), stairs = building(box(0, 0, 4, 4), 6, null);
  const high = (await ask([block, tower])).value;
  assert.deepEqual([high.floors, high.ground.floors, high.ground.outline.length], [12, 12, 5]);
  near(high.ground.outline[1][0] - high.ground.outline[0][0], 14, "the outline of the tower");
  assert.deepEqual(high.ground.around.map((b) => b.floors), [2], "on its block");
  const low = (await ask([block, stairs])).value;
  assert.deepEqual([low.floors, low.ground.floors], [6, 2], "the figure of the page is still the highest");
});

// BH-024
test("a house without a number of floors has its outline and its neighbours for the map, and no ground for the 3D", LIMIT, async () => {
  const { value, date } = await ask([building(box(0, 0, 20, 12), null), building(box(40, 0, 10, 10), 3)]);
  assert.equal(value.ground, null);
  assert.equal("floors" in value, false, "no number is made up");
  assert.deepEqual([value.outline.length, value.around.length], [1, 1]);
  assert.ok(date);
});

// BH-024
test("a register that fails, or is silent, gives a reason and never rejects", LIMIT, async () => {
  const down = await within(buildingsAt(AT, async () => { throw new Error("the city answered 503"); }));
  assert.deepEqual([down.value, down.why, down.reason], [null, "failed", "the source could not be read"]);
  assert.equal((await within(buildingsAt(AT, async () => ({ no: "features" })))).why, "failed", "an answer that is none");
  const silent = await within(buildingsAt(AT, () => new Promise(() => {}), { patience: 20 }));
  assert.deepEqual([silent.value, silent.why, silent.reason], [null, "late", "the source did not answer in time"]);
  const aborted = await within(buildingsAt(AT, async () => { throw Object.assign(new Error("signal timed out"), { name: "TimeoutError" }); }));
  assert.equal(aborted.why, "late", "the page's own limit of the request says the same");
  assert.equal(PATIENCE, 10_000);
});

test("an answer is sorted in small steps: no step holds more than 40 buildings", () => {
  const { features, at } = ANSWERS.kreuzberg, found = {};
  let steps = 0, most = 0, seen = 0;
  const watched = features.map((f) => ({ get geometry() { seen++; return f.geometry; }, properties: f.properties }));
  for (const step of sift(watched, at, found)) { seen = 0; step(); most = Math.max(most, seen); steps++; }
  assert.equal(most, 40);
  assert.equal(steps, Math.ceil(features.length / 40) + 2);
  assert.equal(found.ground.around.length, 385);
});

test("a long answer gives the browser its turn in between", LIMIT, async (t) => {
  const turns = t.mock.method(globalThis, "setTimeout"), clock = t.mock.method(performance, "now", (() => { let now = 0; return () => (now += 3); })());
  const got = await within(buildingsAt(ANSWERS.spandau.at, async () => ANSWERS.spandau));
  assert.equal(got.value.ground.around.length, 342);
  assert.ok(clock.mock.callCount() > 10);
  assert.ok(turns.mock.calls.filter((c) => c.arguments[1] === undefined).length >= 5, "it waited for a turn after every 4 ms");
});

test("the middle of an outline is exact in the city's large numbers", () => {
  sameNumbers(middle(box(7, -3, 20, 12)), [AT[0] + 7, AT[1] - 3], "middle", 1e-6);
});

test("the boxes of the neighbours can wait for the steps that build the city, and are the same then", () => {
  const given = { id: "x", centre: AT, outline: box(0, 0, 20, 12), floors: 4, around: [{ outline: box(40, 0, 10, 8), floors: 3 }, { outline: box(0, 40, 6, 9), floors: 2 }, { outline: box(9, 9, 1, 1), floors: 0 }] };
  const now = houseFrom(given), later = houseFrom({ ...given, later: true });
  assert.deepEqual([later.around.length, later.rest.length, now.rest], [0, 2, undefined]);
  assert.deepEqual(later.rest.map((make) => make()), now.around);
});

test("another floor for the same house: the storey moves, and an impossible one lets the whole house glow", () => {
  const house = houseFrom({ id: "x", centre: AT, outline: box(0, 0, 20, 12), floors: 4, floor: 2 });
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([house.z, house.any], [5.6, undefined]);
  assert.deepEqual([onFloor(house, 0).z, onFloor(house, 0).any], [0, undefined]);
  for (const floor of [4, null]) assert.deepEqual([onFloor(house, floor).z, onFloor(house, floor).any], [7.2, 14.4]);
  assert.equal("any" in onFloor(onFloor(house, 9), 1), false);
  assert.equal(onFloor(house, 1).around, house.around, "it is the same neighbourhood");
});

test("a neighbour whose box would swallow the house is left out, a low one under it and a narrow one beside it stay", () => {
  const house = (around) => neighbours(houseFrom({ id: "x", centre: AT, outline: box(0, 0, 10, 10), floors: 6, around }));
  assert.equal(house([{ outline: box(5, 0, 60, 60), floors: 6 }]).length, 0);
  assert.equal(house([{ outline: box(5, 0, 60, 60), floors: 1 }]).length, 1);
  assert.equal(house([{ outline: box(8, 0, 6, 10), floors: 6 }]).length, 1, "a row house 8 m away");
});

test("a long house is seen from further away so that all of it is in the picture, a small one like a sample", () => {
  const house = (w, d) => houseFrom({ id: "x", centre: AT, outline: box(0, 0, w, d), floors: 5 }), from = (h) => shot("house", h, screenOf({ width: 1180, height: 820 })).dist;
  near(extentOf(house(60, 80)), 50, "from the middle to a corner", 1e-6);
  assert.equal(extentOf(HOMES.kreuzberg), 0, "the samples keep the view that was approved");
  assert.equal(from(house(20, 12)), from(HOMES.kreuzberg));
  assert.ok(from(house(60, 80)) > 1.9 * from(house(20, 12)));
});

test("in front of an added house only the houses sink that hide its lower half from the camera", () => {
  const seen = (floors, high) => {
    const house = houseFrom({ id: "x", centre: AT, outline: box(0, 0, 20, 20), floors, around: [50, 115, 200].map((far) => ({ outline: box(0, -far, 20, 20), floors: high })) });
    return neighbours(house, null, 0, eyeOf({ lx: 0, lz: 0, ...shot("house", house, screenOf({ width: 1180, height: 820 })) }, house).position).map((b) => b.clear);
  };
  assert.deepEqual(seen(5, 20), [true, false, false]);
  assert.deepEqual(seen(25, 30), [true, true, false], "a tower is looked at from lower down, so a high house 115 m away hides it too");
  assert.deepEqual(seen(25, 8), [false, false, false], "near, but nothing is hidden");
});
