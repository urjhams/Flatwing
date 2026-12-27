// DA-01: every city figure carries its source and that source's date (contract "City figure").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addressAt, buildingPassport, commute, factsAt, findAddress, kitas, nightNoise, parks, primarySchool, rentArea, shops, toMetres } from "../../js/berlin.js";
import { BERLIN, FLATS, SOURCES } from "../../js/flats.js";

const city = JSON.parse(readFileSync(new URL("./fixtures/city.json", import.meta.url), "utf8"));
/** A stand-in for the network. A layer named in `broken` fails, one named in `hung` never answers. */
const stand = ({ broken = [], hung = [], answers = city } = {}) => async (url) => {
  const layer = /typeNames=[^&:]+:([^&]+)/.exec(url)?.[1] ?? "journeys";
  if (broken.includes(layer)) throw new Error("down");
  if (hung.includes(layer)) return new Promise(() => {});
  return layer === "journeys" ? { journeys: answers.journeys } : { features: answers[layer] ?? [] };
};
const AT = [0, 0];
const ride = (get) => commute([13.4, 52.5], "900100003", "2027-01-12T08:30:00+01:00", get);

/** source: names the layer or service and gives its address. date: the source's year, or null and says so. */
function figure(f, layer, what) {
  assert.ok(f && typeof f === "object" && "value" in f, `${what}: a bare value, not { value, source, date }`);
  assert.equal(typeof f.source, "string", `${what}: source`);
  assert.ok(f.source.includes(layer), `${what}: source names ${layer}, got ${f.source}`);
  assert.match(f.source, /https:\/\/(gdi\.berlin\.de\/services\/wfs|v6\.bvg\.transport\.rest)/, `${what}: source gives its address`);
}
const year = (f, y, what) => assert.match(String(f.date), y, `${what}: date`);
const unknown = (f, what) => assert.deepEqual([f.date, f.reason], [null, "date not known"], `${what}: date`);
const yearOrUnknown = (f, y, what) => (f.date === null ? unknown(f, what) : year(f, y, what));
function failed(f, layer, what) {
  figure(f, layer, what);
  assert.equal(f.value, null, `${what}: value`);
  assert.ok(typeof f.reason === "string" && f.reason.length > 0, `${what}: reason`);
}

// BH-003
test("night noise is dated 2022 and is never called measured", async () => {
  const f = await nightNoise(AT, stand());
  figure(f, "ua_stratlaerm_2022", "noise");
  // changed by the plan of 2026-12-25, parts N and S (D-019): the figure also has its two sides, held in plan_ns_engine.test.mjs
  const { street, yard, ...house } = f.value;
  assert.deepEqual(house, { quiet: 36, loud: 61, points: 2 });
  year(f, /2022/, "noise");
  assert.doesNotMatch(JSON.stringify(f), /measured|gemessen/i);
});

// BH-003
test("kitas, school, rent area and the trip each carry source and date", async () => {
  const k = await kitas(AT, stand());
  figure(k, "kita:kita", "kitas");
  assert.equal(k.value, 3);
  unknown(k, "kitas");
  const s = await primarySchool(AT, stand());
  figure(s, "schulen:schulen", "school");
  assert.deepEqual(s.value, { name: "Sample school", metres: 516 });
  yearOrUnknown(s, /2026/, "school");
  const r = await rentArea(AT, stand());
  figure(r, "wohnlagenadr2026", "rent area");
  assert.equal(r.value, "mittel");
  yearOrUnknown(r, /2026/, "rent area");
  const c = await ride(stand());
  figure(c, "v6.bvg.transport.rest", "trip");
  assert.deepEqual(c.value, { minutes: 13, lines: ["U8"] });
  year(c, /20\d\d/, "trip");
});

const PASSPORT = { heat: "bc_endenergie_hauptquelle", built: "ua_gebaeudealter", protectedArea: "erhaltgeb_em", parking: "parkzonen", summer: "bj_ua_phk_biokl_siedl_2022" };

// BH-003
test("each figure of the building passport has its own source and date", async () => {
  const p = await buildingPassport(AT, stand());
  for (const [key, layer] of Object.entries(PASSPORT)) figure(p[key], layer, key);
  assert.deepEqual(Object.keys(PASSPORT).map((k) => p[k].value), [{ main: "Gas", gas: 76, district: 14, oil: 10, electric: 0 }, "bis 1900", "Sample area", { hours: "Mo-Sa", fee: "3" }, "ungünstig"]);
  year(p.summer, /2022/, "summer");
  for (const key of ["heat", "built", "protectedArea", "parking"]) unknown(p[key], key);
});

test("where nothing applies the value is null and the source still stands", async () => {
  const empty = stand({ answers: { journeys: [] } });
  for (const [f, layer] of [[await nightNoise(AT, empty), "ua_stratlaerm_2022"], [await primarySchool(AT, empty), "schulen"], [await rentArea(AT, empty), "wohnlagenadr2026"], [await ride(empty), "v6.bvg.transport.rest"]]) {
    figure(f, layer, layer);
    assert.equal(f.value, null, layer);
  }
});

// BH-004
test("a source that fails leaves its own figure empty with a reason", async () => {
  // The calls below must resolve. A rejection is the failure itself.
  await assert.doesNotReject(nightNoise(AT, stand({ broken: ["gebaeude"] })), "noise rejects instead of naming the reason");
  failed(await nightNoise(AT, stand({ broken: ["gebaeude"] })), "ua_stratlaerm_2022", "noise");
  failed(await kitas(AT, stand({ broken: ["kita"] })), "kita:kita", "kitas");
  failed(await primarySchool(AT, stand({ broken: ["schulen"] })), "schulen", "school");
  failed(await rentArea(AT, stand({ broken: ["wohnlagenadr2026"] })), "wohnlagenadr2026", "rent area");
  failed(await ride(stand({ broken: ["journeys"] })), "v6.bvg.transport.rest", "trip");
  const p = await buildingPassport(AT, stand({ broken: ["parkzonen"] }));
  failed(p.parking, "parkzonen", "parking");
  assert.equal(p.built.value, "bis 1900");
});

// BH-004
test("factsAt returns figures, and one failing source never blocks the others", async () => {
  const f = await factsAt({ at: AT, area: "012006" }, stand({ broken: ["gebaeude"] }));
  failed(f.noise, "ua_stratlaerm_2022", "noise");
  figure(f.kitas, "kita:kita", "kitas");
  figure(f.school, "schulen", "school");
  figure(f.wohnlage, "wohnlagenadr2026", "rent area");
  assert.deepEqual([f.kitas.value, f.school.value.name, f.wohnlage.value, f.area], [3, "Sample school", "mittel", "012006"]);
});

/** Runs a call whose source never answers and moves the clock. The time limit is a setTimeout of at most 60 s. */
async function pastTheLimit(t, call) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let done = null;
  call().then((value) => (done = { value }), (error) => (done = { error }));
  for (let i = 0; i < 5 && !done; i++) {
    await new Promise(setImmediate);
    t.mock.timers.tick(60_000);
  }
  await new Promise(setImmediate);
  t.mock.timers.reset();
  assert.ok(done, "the call has no time limit: still waiting after the clock moved 5 minutes");
  return done;
}

// BH-004
for (const [name, layer, hung, call] of [
  ["nightNoise", "ua_stratlaerm_2022", "gebaeude", (get) => nightNoise(AT, get)],
  ["kitas", "kita:kita", "kita", (get) => kitas(AT, get)],
  ["primarySchool", "schulen", "schulen_esb", (get) => primarySchool(AT, get)],
  ["rentArea", "wohnlagenadr2026", "wohnlagenadr2026", (get) => rentArea(AT, get)],
  ["commute", "v6.bvg.transport.rest", "journeys", ride],
]) {
  test(`${name} gives up on a source that never answers`, async (t) => {
    const { value, error } = await pastTheLimit(t, () => call(stand({ hung: [hung] })));
    assert.ifError(error);
    failed(value, layer, name);
  });
}

// BH-004
test("buildingPassport and factsAt give up on one silent source and keep the rest", async (t) => {
  const p = await pastTheLimit(t, () => buildingPassport(AT, stand({ hung: ["parkzonen"] })));
  failed(p.value.parking, "parkzonen", "parking");
  assert.equal(p.value.built.value, "bis 1900");
  t.mock.timers.reset();
  const f = await pastTheLimit(t, () => factsAt({ at: AT, area: "012006" }, stand({ hung: ["kita"] })));
  failed(f.value.kitas, "kita:kita", "kitas");
  assert.equal(f.value.wohnlage.value, "mittel");
});

// BH-004
test("looking up an address has a time limit too", async (t) => {
  await pastTheLimit(t, () => findAddress("Turmstr. 21", stand({ hung: ["adressen_berlin"] })));
  await pastTheLimit(t, () => addressAt(52.52, 13.34, stand({ hung: ["adressen_berlin"] })));
});

const dated = (f, what) => {
  assert.ok(typeof f?.source === "string" && f.source.length > 0, `${what}: source`);
  if (f.date === null) assert.equal(f.reason, "date not known", `${what}: reason`);
  else assert.match(String(f.date ?? ""), /20\d\d/, `${what}: date`);
};

// BH-003
test("the sources of the sample figures have a date or say that it is not known", () => {
  for (const [key, s] of Object.entries(SOURCES)) dated(s, key);
  for (const key of ["street_robbery", "break_ins", "bike_theft"]) year(SOURCES[key], /2025/, key);
  for (const key of ["night", "summer"]) year(SOURCES[key], /2022/, key);
  // PARKED.md, "City figures without a date": these have a source and no date.
  for (const key of ["parking", "heat", "age", "protect", "kitas_500m"]) unknown(SOURCES[key], key);
  assert.match(SOURCES.rent.source, /invented|sample/i, "the invented rent stays labelled");
});

// BH-003
test("every figure of a sample flat has source and date, and the figures are unchanged", () => {
  for (const flat of FLATS) {
    for (const [key, f] of Object.entries(flat.facts)) dated(f, `${flat.id} ${key}`);
    for (const key of ["street_robbery", "break_ins", "bike_theft"]) year(flat.facts[key], /2025/, key);
    unknown(flat.facts.kitas_500m, "kitas_500m");
    assert.match(flat.facts.monthly_eur.source, /invented|sample/i, "a cost built on an invented rent stays labelled");
  }
  const values = (flat) => Object.fromEntries(Object.entries(flat.facts).map(([k, f]) => [k, f.value]));
  // The nearest shop is the nearest one of the list the tile is drawn from (js/ui/sample_places.js, OpenStreetMap,
  // read on 22 December 2026): 151 m, an organic grocer. Until 27 December flats.js had typed 202 m, the nearest
  // chain supermarket, beside it, so tile and ranking could differ (D-030).
  assert.deepEqual(values(FLATS[0]), { night_db: 39, sun_h: 0.4, commute_min: 13, supermarket_m: 151, kitas_500m: 19, school_m: 516, street_robbery: 464, break_ins: 237, bike_theft: 1149, monthly_eur: 1318 });
  assert.deepEqual(BERLIN, { street_robbery: 74, break_ins: 272, bike_theft: 580 });
});

// Where the things of a figure stand: metres east and north of the address, which is the middle of the 3D picture.
const HOME = [1000, 2000];
const point = (x, y, properties = {}) => ({ properties, geometry: { type: "Point", coordinates: [x, y] } });
const square = (west, south, size, namenr) => ({
  properties: { namenr, katasterfl: 5000 },
  geometry: { type: "Polygon", coordinates: [[[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]]] },
});

// BH-005
test("kitas and the school say where they stand, from the address", async () => {
  const get = stand({ answers: {
    kita: [point(1030, 1960, { e_name: "Kita One", e_platz: 40 }), point(990, 2000, {})],
    schulen_esb: city.schulen_esb, schulen: [point(1300, 2400, { schulname: "Sample school" })],
  } });
  const k = await kitas(HOME, get);
  assert.equal(k.value, 2);
  assert.deepEqual(k.places, [["Kita One", 30, -40, 40], ["Kita", -10, 0, "unknown number of"]]);
  const s = await primarySchool(HOME, get);
  assert.deepEqual(s.value, { name: "Sample school", metres: 500 });
  assert.deepEqual(s.places, ["Sample school", 300, 400]);
});

// BH-005
test("each park says the nearest point of its edge", async () => {
  const f = await parks(HOME, stand({ answers: { gruenanlagen: [square(1100, 1950, 100, "East park"), square(950, 2200, 100, "North park, Grünanl."), square(990, 1990, 20, "Around")] } }));
  assert.deepEqual(f.value, [{ name: "Around", metres: 0 }, { name: "East park", metres: 100 }, { name: "North park", metres: 200 }]);
  assert.deepEqual(f.places, [["Around", 0, 0], ["East park", 100, 0], ["North park", 0, 200]]);
});

// BH-005
test("shops say where they stand: the four of the panel, which are the four the picture draws", async () => {
  const rows = [1, 2, 3, 4, 5, 9].map((n) => [`Shop ${n}`, "supermarket", 1000 + n * 100, 2000]);
  const f = await shops(HOME, async () => ({ date: "2026-12-24", shops: rows }));
  assert.deepEqual(f.value, [1, 2, 3, 4].map((n) => ({ name: `Shop ${n}`, metres: n * 100 })));
  assert.deepEqual(f.places, [1, 2, 3, 4].map((n) => [`Shop ${n}`, n * 100, 0]), "a fifth one is neither listed nor drawn");
});

// BH-005
test("night noise says where each of its wall points is", async () => {
  const f = await nightNoise(AT, stand());
  // changed by the plan of 2026-12-25, parts N and S (D-019): each point says its side
  assert.deepEqual(f.places, [[4, 5, 61.2, "end"], [16, 5, 36.4, "end"]]);
});

// A hand-made stand-in, not a recorded answer: a walk, two rides with their stopovers, a walk.
const DOOR = [13.4, 52.5];
const stop = (name, latitude, longitude, plannedArrival, plannedDeparture) => ({ stop: { name, location: { latitude, longitude } }, plannedArrival, plannedDeparture });
const at = (minute) => `2027-01-12T08:${minute}:00+01:00`;
const RIDES = [{ legs: [
  { walking: true, plannedDeparture: at(30), plannedArrival: at(35) },
  { line: { name: "U8", product: "subway" }, plannedDeparture: at(36), plannedArrival: at(38), stopovers: [stop("U First (Berlin)", 52.501, 13.4, null, at(36)), stop("S+U Change Bhf (Berlin)", 52.51, 13.41, at(38), null)] },
  { line: { name: "M4", product: "tram", color: { bg: "#123456" } }, plannedDeparture: at(40), plannedArrival: at(43), stopovers: [stop("Change", 52.51, 13.41, null, at(40)), stop("S+U Alexanderplatz Bhf (Berlin)", 52.52, 13.412, at(43), null)] },
  { walking: true, plannedDeparture: at(43), plannedArrival: at(45) },
] }];
const off = (latitude, longitude) => toMetres(latitude, longitude).map((n, i) => Math.round((n - toMetres(DOOR[1], DOOR[0])[i]) * 10) / 10);

// BH-005
test("the trip says its rides and their stops, from the address, without the walks", async () => {
  let asked;
  const f = await commute(DOOR, "900100003", at(30), async (url) => ((asked = url), { journeys: RIDES }));
  assert.deepEqual(f.value, { minutes: 15, lines: ["U8", "M4"] });
  assert.match(asked, /stopovers=true/);
  assert.deepEqual(f.places, { legs: [
    ["U8", "#0a4c9e", [["First", 6, ...off(52.501, 13.4)], ["Change", 8, ...off(52.51, 13.41)]]],
    ["M4", "#123456", [["Change", 10, ...off(52.51, 13.41)], ["Alexanderplatz", 13, ...off(52.52, 13.412)]]],
  ] });
  assert.ok(Math.abs(f.places.legs[0][2][0][2]) < 3 && Math.abs(f.places.legs[0][2][0][3] - 111) < 2, "a thousandth of a degree north is about 111 m");
});

// BH-005
test("there is no trip to draw without a ride, or without the stops of every ride", async () => {
  const walk = [{ legs: [RIDES[0].legs[0]] }];
  const bare = [{ legs: RIDES[0].legs.map(({ stopovers, ...leg }, i) => (i === 2 ? leg : { ...leg, stopovers })) }];
  for (const journeys of [walk, bare]) {
    const f = await commute(DOOR, "900100003", at(30), async () => ({ journeys }));
    assert.ok(f.value, "the minutes stay");
    assert.equal(f.places, undefined);
  }
});
