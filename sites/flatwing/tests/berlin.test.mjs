import test from "node:test";
import assert from "node:assert/strict";
import { commute, factsAt, findAddress, nightNoise, parseAddress, primarySchool } from "../js/berlin.js";

const box = (x, y, w, h) => ({ type: "Polygon", coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]] });
const point = (x, y, ges_n) => ({ properties: { x, y, ges_n } });
const layers = (map) => async (url) => {
  const name = /typeNames=([^&]+)/.exec(url)[1].split(":")[1];
  if (map[name] instanceof Error) throw map[name];
  return { features: map[name] || [] };
};

test("reads the ways people write an address", () => {
  assert.deepEqual(parseAddress("Turmstr. 21, 10559 Berlin"), { street: "Turmstraße", number: 21, suffix: null, plz: "10559" });
  assert.deepEqual(parseAddress("Karl-Marx-Strasse 12a, 12043"), { street: "Karl-Marx-Straße", number: 12, suffix: "A", plz: "12043" });
  assert.equal(parseAddress("Straße des 17. Juni 135").number, 135);
  assert.equal(parseAddress("Nice flat near the park"), null);
});

test("noise uses only this building's walls and skips garages", async () => {
  const get = layers({
    gebaeude: [{ properties: { bezgfk: "Tiefgarage" }, geometry: box(-2, -2, 4, 4) }, { properties: { bezgfk: "Wohnhaus" }, geometry: box(5, 0, 10, 10) }],
    aa_fp_gesamt2022: [point(4, 5, 61.2), point(16, 5, 36.4), point(30, 5, 75), point(4, 6, null)],
  });
  // changed by the plan of 2026-12-25, parts N and S (D-019): the figure also has its two sides, held in plan_ns_engine.test.mjs
  const { street, yard, ...house } = (await nightNoise([0, 0], get)).value;
  assert.deepEqual(house, { quiet: 36, loud: 61, points: 2 });
});

test("no building or no figures gives null, not a guess", async () => {
  assert.equal((await nightNoise([0, 0], layers({})))?.value, null);
  assert.equal((await nightNoise([0, 0], layers({ gebaeude: [{ properties: {}, geometry: box(0, 0, 5, 5) }] })))?.value, null);
});

test("a school across town is not named", async () => {
  const get = (x) => layers({ schulen_esb: [{ properties: { esb: "0109" } }], schulen: [{ properties: { schulname: "A" }, geometry: { coordinates: [x, 0] } }] });
  assert.deepEqual((await primarySchool([0, 0], get(516))).value, { name: "A", metres: 516 });
  assert.equal((await primarySchool([0, 0], get(3399))).value, null);
});

test("one failing source does not stop the others", async () => {
  const f = await factsAt({ at: [0, 0], area: "012006" }, layers({ kita: [1, 2, 3], gebaeude: new Error("down"), wohnlagenadr2026: [{ properties: { wol: "mittel" } }] }));
  assert.deepEqual([f.noise?.value, f.kitas?.value, f.school?.value, f.wohnlage?.value, f.area], [null, 3, null, "mittel", "012006"]);
});

test("text with a quote cannot break out of the query", async () => {
  let asked = "";
  await findAddress("O'x' OR 1=1 Straße 5", async (u) => { asked = decodeURIComponent(u); return { features: [] }; });
  assert.ok(asked.includes("ILIKE 'O''x'' OR 1=1 Straße'"));
});

test("the fastest of the journeys is used", async () => {
  const leg = (a, b, name) => ({ plannedDeparture: a, plannedArrival: b, line: name && { name } });
  const get = async () => ({ journeys: [{ legs: [leg("2027-01-12T08:30:00+01:00", "2027-01-12T09:10:00+01:00", "M8")] }, { legs: [leg("2027-01-12T08:31:00+01:00", "2027-01-12T08:33:00+01:00"), leg("2027-01-12T08:35:00+01:00", "2027-01-12T08:44:00+01:00", "U8")] }] });
  assert.deepEqual((await commute([13.4, 52.5], "900100003", "x", get)).value, { minutes: 13, lines: ["U8"] });
});
