// Parts N and S of the plan of 2026-12-25, data and engine (D-018 to D-021): which wall is the street, whether the city
// calculated the road in front of it, the figure in the room, and the sun of the flat's own floor. The city's answers are
// recorded (tests/noise_sun.mjs); nothing here asks the live service.
import test from "node:test";
import assert from "node:assert/strict";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { nightNoise } from "../js/berlin.js";
import { rank, questions, rate, settle, verdict } from "../js/decide.js";
import { sunHours, sunOf } from "../js/sun.js";
import { compass, edges, heights, inRoom, median, nightOf, noiseSides, sideOf, wallsOf, WINDOW, WINDOW_SOURCE } from "../js/walls.js";
import { boxOf, houseFrom } from "../js/world/houses.js";
import { cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";

const LIMIT = { timeout: 10_000 };
const noiseOf = async (name, asked) => { const one = readCase(name); return nightNoise(one.at, cityOf(one, asked)); };
const groundOf = (name) => registerOf(readCase(name)).house.value.ground;

/* N1: is the road in front calculated? */

// BH-003
test("each recorded house gives the figure that stands in its fixture", LIMIT, async () => {
  for (const name of ["karl_marx_allee_90", "weserstrasse_50", "leipziger_strasse_47", "rathenaustrasse_47", "akeleiweg_2", "gersdorfstrasse_85", "roads_not_read", "no_points_next_door", "no_points"]) {
    assert.deepEqual(await noiseOf(name), readCase(name).expected.noise, name);
  }
});

// BH-003
test("a street is calculated only when a road with traffic runs in front of the house", LIMIT, async () => {
  const street = async (name) => { const { calculated, road } = (await noiseOf(name)).value.street; return [calculated, road]; };
  assert.deepEqual(await street("karl_marx_allee_90"), [true, { name: "Karl-Marx-Allee", metres: 25 }]);
  assert.deepEqual(await street("no_points_next_door"), [true, { name: "Oranienstr.", metres: 9 }]);
  for (const name of ["weserstrasse_50", "leipziger_strasse_47", "rathenaustrasse_47", "akeleiweg_2", "gersdorfstrasse_85"]) assert.deepEqual(await street(name), [false, null], name);
});

// BH-003
test("a road behind the house belongs to the yard side, never to the street side", LIMIT, async () => {
  assert.deepEqual((await noiseOf("rathenaustrasse_47")).value.yard.road, { name: "An der Wuhlheide", metres: 37 });
  assert.deepEqual((await noiseOf("akeleiweg_2")).value.yard.road, { name: "Stubenrauchstr.", metres: 27 });
});

// BH-004
test("when the roads cannot be read the figures stay, and calculated is null, not false and not true", LIMIT, async () => {
  const { value } = await noiseOf("roads_not_read"), read = (await noiseOf("karl_marx_allee_90")).value;
  for (const side of ["street", "yard"]) assert.deepEqual(value[side], { ...read[side], calculated: null, road: null }, side);
  const one = readCase("karl_marx_allee_90"), odd = async (url) => (url.includes("dc_sonstigestr2022") ? { error: "busy" } : cityOf(one)(url));
  assert.equal((await nightNoise(one.at, odd)).value.street.calculated, null, "an answer that is no list of roads");
});

// BH-003
test("the four road layers are asked with one request, beside the two of the house", LIMIT, async () => {
  const asked = [];
  await noiseOf("karl_marx_allee_90", asked);
  assert.equal(asked.length, 3);
  const [road] = asked.filter((url) => url.includes("dc_sonstigestr2022")), get = (name) => new URL(road.replaceAll(" ", "+")).searchParams.get(name);
  assert.equal(get("typeNames"), ["da_autobahn2022", "db_bundesstrasse2022", "dc_sonstigestr2022", "de_strassen_oberirdischeubahn2022"].map((name) => `(ua_stratlaerm_2022:${name})`).join(""));
  assert.deepEqual(get("cql_filter").split(";"), Array(4).fill("DWITHIN(geom,POINT(394151.329 5819680.814),120,meters)"));
});

// An invented house, 20 m wide and 10 m deep, with its street to the south.
const box = (west, south, east, north) => [[west, south], [east, south], [east, north], [west, north], [west, south]];
const HOUSE = box(-10, 0, 10, 10), SOUTH = [0, -1];
const road = (line, more) => ({ properties: { str_name: "Sample road", kfz: 9000, ...more }, geometry: { type: "MultiLineString", coordinates: [line] } });
const POINTS = [[-5, -1, 60], [5, -1, 62], [-5, 11, 40], [5, 11, 42], [11, 5, 55]].map(([x, y, ges_n]) => ({ x, y, ges_n }));
const sides = (roads, { houses = [HOUSE], ...more } = {}) => noiseSides({ points: POINTS, outlines: [HOUSE], street: SOUTH, roads, houses, ...more });
const before = (roads, more) => sides(roads, more).street.calculated;

// BH-003
test("what is no calculated road in front: rails, no traffic, beside, behind, too far, towards the house, behind another house", () => {
  const front = [[-60, -15], [60, -15]];
  assert.equal(before([road(front)]), true);
  assert.equal(before([]), false);
  assert.equal(before([road(front, { kfz: undefined, str_name: undefined, gruppe_txt: "Tram" })]), false, "a tram track alone");
  assert.equal(before([road(front, { kfz: 0 })]), false, "a line without traffic");
  assert.equal(before([road([[-60, 25], [60, 25]])]), false, "behind the house");
  assert.equal(before([road([[20, -60], [20, 60]])]), false, "a corner house with only the side street in the map");
  assert.equal(before([road([[18, -15], [80, -15]])]), false, "the calculated part begins at the crossing beside the house");
  assert.equal(before([road([[-60, -46], [60, -46]])]), false, "46 m away");
  assert.equal(before([road([[-60, -44], [60, -44]])]), true, "44 m away");
  assert.equal(before([road([[1, -5], [-1, -60]])]), false, "a road that ends at the house");
  assert.equal(before([road(front)], { houses: [HOUSE, box(-30, -10, 30, -5)] }), false, "a house stands between");
});

// BH-003
test("the cut corner of a corner house sees the side street, and that does not make its own street calculated", () => {
  // The south-east corner is cut: 6 m of wall that look to the south-east, 14 m that look to the south.
  const cut = [[-10, 0], [6, 0], [10.2, 4.2], [10.2, 14], [-10, 14], [-10, 0]], street = [Math.sin(0.3), -Math.cos(0.3)];
  const calculated = (roads) => noiseSides({ points: POINTS.slice(0, 2), outlines: [cut], street, roads, houses: [cut] }).street.calculated;
  assert.equal(sideOf(wallsOf(cut)[1], street), "street");
  assert.equal(calculated([road([[20, -60], [20, 60]])]), false, "only the side street");
  assert.equal(calculated([road([[-60, -15], [60, -15]])]), true, "its own street");
});

// BH-003
test("a house whose floors the register does not know has its two sides too", LIMIT, async () => {
  const bare = { at: [0, 1], answers: { gebaeude: [{ properties: { bezgfk: "Wohnhaus" }, geometry: { type: "Polygon", coordinates: [HOUSE] } }], aa_fp_gesamt2022: POINTS.map((properties) => ({ properties })), roads: [road([[-60, -15], [60, -15]])] } };
  const { street, yard } = (await nightNoise(bare.at, cityOf(bare))).value;
  assert.deepEqual([street, yard], [{ db: 61, points: 2, calculated: true, road: { name: "Sample road", metres: 15 }, faces: "S" }, { db: 41, points: 2, calculated: false, road: null, faces: "N" }]);
});

// BH-003
test("the house next door stands in only with a road in front of both houses", () => {
  const next = box(40, 0, 60, 10), both = road([[-60, -15], [90, -15]]), one = road([[30, -15], [90, -15]]);
  const points = [{ x: 50, y: -1, ges_n: 61 }];
  const calculated = (roads) => noiseSides({ points, outlines: [next], own: [HOUSE], street: SOUTH, roads, houses: [HOUSE, next] }).street.calculated;
  assert.equal(calculated([both]), true);
  assert.equal(calculated([one]), false, "the road runs in front of the other house only");
  assert.equal(calculated([road([[-60, -15], [30, -15]])]), false, "the road runs in front of this house only");
});

/* N2: the same two sides for noise and sun */

// BH-003
test("street is the entrance side, also where the back is louder, with the middle value of its points", LIMIT, async () => {
  for (const [name, street, yard] of [["rathenaustrasse_47", 39, 57], ["akeleiweg_2", 48, 60], ["gersdorfstrasse_85", 36, 44], ["karl_marx_allee_90", 62, 40], ["weserstrasse_50", 38, 33], ["leipziger_strasse_47", 41, 53]]) {
    const { value } = await noiseOf(name);
    assert.deepEqual([value.street.db, value.yard.db], [street, yard], name);
  }
});

test("a side takes the middle of its own points, the end walls belong to neither, a side without points is null", () => {
  const { street, yard, sides: list } = sides([]);
  assert.deepEqual([street.db, street.points, yard.db, yard.points], [61, 2, 41, 2]);
  assert.deepEqual(list, ["street", "street", "yard", "yard", "end"]);
  assert.equal(noiseSides({ points: POINTS.slice(0, 2), outlines: [HOUSE], street: SOUTH, roads: [], houses: [] }).yard, null);
  assert.deepEqual([median([3, 1, 2]), median([4, 1, 2, 3])], [2, 2.5]);
});

// BH-003
test("the noise and the sun mean the same wall: one direction, from the entrance", LIMIT, async () => {
  for (const name of ["karl_marx_allee_90", "weserstrasse_50", "rathenaustrasse_47", "akeleiweg_2", "gersdorfstrasse_85"]) {
    const { street, yard } = (await noiseOf(name)).value, to = groundOf(name).street;
    assert.deepEqual([street.faces, yard.faces], [compass(to), compass(to.map((v) => -v))], name);
  }
});

test("the walls look away from the house whichever way its outline runs, and a direction has a compass word", () => {
  for (const ring of [HOUSE, [...HOUSE].reverse()]) {
    const south = wallsOf(ring).find((w) => w.mid[1] === 0);
    assert.deepEqual([south.long, south.out.map((v) => v + 0), sideOf(south, SOUTH), sideOf(south, [0, 1]), sideOf(south, [1, 0])], [20, [0, -1], "street", "yard", "end"]);
  }
  assert.equal(edges(HOUSE).length, 4, "the closing corner is no wall");
  assert.deepEqual([[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]].map(compass), ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);
});

// BH-005
test("each noise point says its side, for the picture", LIMIT, async () => {
  const { places, value } = await noiseOf("karl_marx_allee_90");
  assert.equal(places.length, value.points);
  const of = (side) => places.filter((p) => p[3] === side).length;
  assert.deepEqual([of("street"), of("yard")], [value.street.points, value.yard.points]);
  assert.ok(of("end") > 0);
});

/* N3: in the room */

test("the figure in the room is an estimate for three windows, and below 25 dB it is not a number", () => {
  assert.deepEqual(inRoom(57), { closed: "29 dB", tilted: "41 dB", open: "47 dB" });
  assert.deepEqual(inRoom(40), { closed: "under 25 dB", tilted: "under 25 dB", open: "30 dB" });
  assert.equal(inRoom(53).closed, "25 dB");
  assert.deepEqual(WINDOW, { closed: 28, tilted: 16, open: 10 });
  assert.match(WINDOW_SOURCE.source, /Locher et al\. 2018.*PMC5800248/);
});

/* D-018: the score */

const fact = (value) => ({ value, source: "Sample", date: "2022" });
const flat = (id, facts, open = []) => ({ id, facts: Object.fromEntries(Object.entries(facts).filter(([, v]) => v != null).map(([k, v]) => [k, fact(v)])), open });
const order = (flats, wants) => rank(flats, wants).map((r) => r.id);

// D-018
test("only a calculated street lets a night figure count", LIMIT, async () => {
  const night = async (name, side) => nightOf((await noiseOf(name)).value, side);
  assert.deepEqual([await night("karl_marx_allee_90", "street"), await night("karl_marx_allee_90", "yard")], [62, 40]);
  for (const name of ["weserstrasse_50", "gersdorfstrasse_85", "roads_not_read"]) for (const side of ["street", "yard"]) assert.equal(await night(name, side), null, `${name}, ${side}`);
  for (const none of [undefined, null, { quiet: 30, loud: 40 }, { street: null, yard: { db: 30 } }]) assert.equal(nightOf(none, "yard"), null);
});

// D-018
test("with only Quiet nights on, an unknown flat is not above a flat with 60 dB", LIMIT, async () => {
  const unknown = flat("unknown", { night_db: nightOf((await noiseOf("weserstrasse_50")).value, "yard"), commute_min: 10 }), loud = flat("loud", { night_db: 60, commute_min: 45 });
  assert.deepEqual(order([unknown, loud], { quiet: 2 }), ["loud", "unknown"]);
  assert.deepEqual(order([unknown, loud], { quiet: 1, commute: 5 }), ["loud", "unknown"], "also when it wins every other wish");
  assert.deepEqual(order([unknown, loud], { commute: 1 }), ["unknown", "loud"], "without the wish nothing changes");
  assert.deepEqual(rate(unknown, { quiet: 2 }).missing, ["night_db"]);
});

// D-018
test("a flat that is ruled out stays below an unknown one, and unknown flats keep their score among themselves", () => {
  const out = { ...flat("out", { night_db: 40 }), facts: { night_db: fact(40), genuine: fact(false) } };
  assert.deepEqual(order([out, flat("far", { commute_min: 40 }), flat("near", { commute_min: 12 })], { quiet: 1, commute: 1 }), ["near", "far", "out"]);
});

const side = (yard, street) => ({ id: "side", owner: "owner", options: [{ id: "yard", says: "yard", sets: yard }, { id: "street", says: "street", sets: street }] });
// D-018
// Changed by the review of pull request 20: one side with a figure is enough. A street that is calculated always sets one, and
// the yard may have no point of the city.
test("a bedroom question counts as a night figure when the street gives one", () => {
  const loud = flat("loud", { night_db: 60 });
  assert.deepEqual(order([flat("sun", {}, [side({ sun_h: 1 }, { sun_h: 7 })]), loud], { quiet: 1 }), ["loud", "sun"]);
  assert.deepEqual(order([flat("half", {}, [side({}, { night_db: 50 })]), loud], { quiet: 1 }), ["half", "loud"]);
  assert.deepEqual(order([flat("both", {}, [side({ night_db: 40 }, { night_db: 58 })]), loud], { quiet: 1 }), ["both", "loud"]);
});

// D-018
test("no question is asked about an unknown flat that no answer can lift, and one whose place an answer can change is asked", () => {
  const loud = flat("loud", { night_db: 60, commute_min: 40 }), wants = { quiet: 1, commute: 3, sun: 1 };
  const never = flat("never", { commute_min: 10 }, [side({ sun_h: 1 }, { sun_h: 7 })]);
  assert.deepEqual(questions([loud, never], wants), []);
  assert.equal(verdict([loud, never], wants).flat, "loud");
  const may = flat("may", { commute_min: 10 }, [side({}, { night_db: 50 })]);
  const [asked] = questions([loud, may], wants);
  // Changed by the review of pull request 20: with a calculated street it is compared, and the yard's missing figure takes it back
  assert.deepEqual([asked.flat, asked.changes.map((c) => c.first)], ["may", ["loud"]]);
  assert.equal(order(settle([loud, may], "may", { side: "street" }), wants)[0], "may");
});

// D-018
test("answers about two flats together never lift an unknown flat over one with a figure", () => {
  const two = (id, yard, street) => flat(id, {}, [side({ night_db: yard }, { night_db: street })]);
  const wants = { quiet: 1 }, flats = [two("a", 38, 54), two("b", 44, 50)], unknown = flat("unknown", {}, [side({ sun_h: 1 }, { sun_h: 7 })]);
  const asked = (list) => questions(list, wants).map((q) => q.flat);
  assert.deepEqual(asked([...flats, unknown]), asked(flats));
});

// BH-020, D-018
test("other sites get no quiet figure for a street the city did not calculate, and never the places", LIMIT, async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const ask = async (name) => {
    const one = readCase(name), house = { properties: { adressid: "a", str_name: "Sample", hnr: 1, plz: "10115", ort_name: "Mitte", plr_nr: "01100101" }, geometry: { type: "Point", coordinates: one.at } };
    globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).includes("adressen_berlin") ? { features: [house] } : String(url).includes("gdi.berlin.de") ? cityOf(one)(String(url)) : {}) });
    return (await ADDRESS_FACTS.execute({ address: "Sample 1, 10115" })).noise;
  };
  for (const name of ["weserstrasse_50", "gersdorfstrasse_85", "roads_not_read"]) {
    const noise = await ask(name), { quiet, ...value } = readCase(name).expected.noise.value;
    assert.deepEqual(noise.value, value, name);
    assert.ok(!("quiet" in noise.value) && !("places" in noise), name);
  }
  const { places, ...whole } = readCase("karl_marx_allee_90").expected.noise;
  const { means, ...figure } = await ask("karl_marx_allee_90"); // D-020: what the figure is stands beside it (plan_ns_world.test.mjs)
  assert.deepEqual(figure, whole);
  assert.equal((await ask("no_points")).value, null, "no figure stays no figure, with its reason");
});

/* S: the sun of the flat's own floor */

const DATES = ["march", "june", "december"];

// BH-003
test("each recorded house gives the hours that stand in its fixture, for each floor and without one", () => {
  for (const name of ["karl_marx_allee_90", "weserstrasse_50", "leipziger_strasse_47", "rathenaustrasse_47", "akeleiweg_2", "gersdorfstrasse_85", "nuernberger_strasse_38", "bornholmer_strasse_80", "sonnenallee_100", "rathausstrasse_30a"]) {
    const { sun } = readCase(name).expected;
    assert.ok(Object.keys(sun).length >= 2, name);
    for (const [floor, want] of Object.entries(sun)) assert.deepEqual(sunHours(groundOf(name), floor === "unknown" ? null : +floor), want, `${name}, floor ${floor}`);
  }
});

// D-021. The hours the scout worked out with code of his own for the wall nearest the address, with the height rule of S4.
test("in a tall house the floor changes the hours on 21 March", () => {
  for (const [name, side, floor, hours] of [["nuernberger_strasse_38", "yard", 1, 2.3], ["nuernberger_strasse_38", "yard", 6, 5.8], ["gersdorfstrasse_85", "yard", 1, 7], ["gersdorfstrasse_85", "yard", 6, 11.2],
    ["bornholmer_strasse_80", "yard", 2, 0], ["bornholmer_strasse_80", "yard", 4, 4.8], ["sonnenallee_100", "yard", 3, 2.8], ["sonnenallee_100", "yard", 5, 7.8]]) {
    const { low, high } = sunHours(groundOf(name), floor).dates.march[side];
    assert.ok(low <= hours && hours <= high, `${name}, ${side}, floor ${floor}: ${low} to ${high}, not ${hours}`);
  }
});

// D-021
test("the ground floor is a floor; no floor, and one the house does not have, give the range from the lowest to the highest", () => {
  const ground = groundOf("rathausstrasse_30a"), at = (floor) => sunHours(ground, floor), march = ({ dates }) => dates.march.street;
  assert.equal(at(0).floor, 0);
  assert.deepEqual([march(at(null)).low, march(at(null)).high], [march(at(0)).low, march(at(ground.floors - 1)).high]);
  assert.ok(march(at(null)).high > march(at(0)).high);
  for (const none of [undefined, ground.floors, -1, 1.5, "2"]) assert.deepEqual(at(none), at(null), String(none));
  assert.equal(at(null).floor, null);
});

const plain = (street, around = []) => ({ centre: [0, street[1] * 4], outline: box(-5, -5, 5, 5), floors: 5, street, around });
// D-021
test("a free south wall has sun on all three dates, a north wall none in December", () => {
  const { dates } = sunHours(plain(SOUTH), 2), hours = (side) => DATES.map((date) => dates[date][side].low);
  const [march, june, december] = hours("street");
  assert.ok(march > 11.5 && june > 6 && december > 7 && december < 8, hours("street").join(", "));
  assert.equal(hours("yard")[2], 0);
  assert.ok(hours("yard")[1] > 6, "in June the sun rises and sets north of the house");
});

// D-021
test("several walls on one side give a range, a side without a free wall gives none", () => {
  const { low, high } = sunHours(groundOf("karl_marx_allee_90"), 3).dates.march.yard;
  assert.ok(high - low >= 1, `${low} to ${high}`);
  const built = sunHours(plain(SOUTH, [{ outline: box(-5, 5, 5, 15), floors: 5 }]), 1);
  for (const date of DATES) assert.equal(built.dates[date].yard, null);
  assert.equal(built.yard, null);
});

// D-021
test("the sun of an added flat is worked out once for each floor", () => {
  const city = registerOf(readCase("gersdorfstrasse_85")), of = (floor) => sunOf({ city }, floor);
  assert.equal(of(1).value.floor, 1);
  assert.equal(of(6).value.floor, 6);
  assert.equal(of().value.floor, null);
  assert.equal(of(1), of(1));
  assert.ok(of(6).value.yard > of(1).value.yard);
});

// D-021
test("one height rule for the sun and the 3D: 3.2 m and 2.8 m for each floor", () => {
  const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got}, not ${want}`);
  near(heights(5).roof, 17.2); near(heights(20).roof, 59.2); near(heights(0).floor, 0); near(heights(3).floor, 8.4);
  const house = houseFrom({ id: "x", centre: [0, 0], outline: HOUSE, floors: 5, floor: 3 });
  near(house.top, 17.2); near(house.z, 8.4); near(boxOf(HOUSE, 5).h, 17.2);
  // A long row 20 m before the window of floor 3 (1.5 m above the floor: 9.9 m). On 21 March the sun passes over a roof of up
  // to 9.9 + 20 x 0.77 = 25.3 m there, a little more just after sunrise: a row of 7 floors (22.8 m) leaves it, one of 8 (25.6 m) takes most of it.
  const hours = (floors) => sunHours(plain(SOUTH, [{ outline: box(-4000, -45.5, 4000, -25.5), floors }]), 3).dates.march.street.low;
  assert.ok(hours(7) > 11, `7 floors: ${hours(7)}`);
  assert.ok(hours(8) < 3, `8 floors: ${hours(8)}`);
});
