// Pins for two things the other tests do not see: a map pin read as an address, and a silent source.
import test from "node:test";
import assert from "node:assert/strict";
import { addressAt, kitas, toMetres } from "../../js/berlin.js";

// The real timers, taken before a test replaces setTimeout. Without a time limit in the code the silent call
// below never settles: the guard ends the wait with a failure instead of letting the whole run hang.
const realTimeout = setTimeout, realClear = clearTimeout;

// Latitude and longitude to EPSG:25833. The reference values come from the Krueger series, another
// method than the one in berlin.js. The first two are also the usual UTM check values.
const METRES = [
  [0, 18, 833978.56, 0],
  [45, 15, 500000, 4982950.4],
  [52.5163, 13.3777, 389917.83, 5819701.92],
  [52.45, 13.6, 404858.35, 5812012.05],
];

test("latitude and longitude become the city's metres", () => {
  for (const [lat, lon, east, north] of METRES) {
    const [x, y] = toMetres(lat, lon);
    assert.ok(Math.abs(x - east) < 0.05 && Math.abs(y - north) < 0.05, `${lat}, ${lon} gave ${x}, ${y}`);
  }
});

const PIN = [52.5163, 13.3777];
const AT_PIN = [389917.83, 5819701.92];
const house = (id, hnr, east) => ({
  properties: { adressid: id, str_name: "Sample Straße", hnr, hnr_zusatz: null, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300321" },
  geometry: { coordinates: [AT_PIN[0] + east, AT_PIN[1]] },
});

// BH-003
test("a pin gives the closest register address within 60 m", async () => {
  const asked = [];
  const get = async (url) => (asked.push(decodeURIComponent(url)), { features: [house("far", 1, 40), house("close", 2, -5), house("middle", 3, 20)] });
  const found = await addressAt(...PIN, get);
  assert.deepEqual(found, {
    id: "close", label: "Sample Straße 2, 10999 Kreuzberg", district: "Kreuzberg", area: "023003",
    at: [AT_PIN[0] - 5, AT_PIN[1]], lonLat: [13.3777, 52.5163],
  });
  assert.equal(asked.length, 1);
  const [, east, north, metres] = /DWITHIN\(geom,POINT\(([\d.]+) ([\d.]+)\),(\d+),meters\)/.exec(asked[0]);
  assert.ok(Math.abs(east - AT_PIN[0]) < 0.05 && Math.abs(north - AT_PIN[1]) < 0.05, asked[0]);
  assert.equal(metres, "60");
});

test("a pin with no address nearby gives null", async () => {
  assert.equal(await addressAt(...PIN, async () => ({ features: [] })), null);
});

// BH-004
test("a source that never answers is told apart from one that is down", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const silent = kitas([0, 0], () => new Promise(() => {}));
  await new Promise(setImmediate);
  t.mock.timers.tick(60_000);
  let guard;
  const answer = await Promise.race([silent, new Promise((_, reject) => { guard = realTimeout(() => reject(new Error("the call never settled: there is no time limit")), 3000); })]).finally(() => realClear(guard));
  assert.equal(answer.reason, "the source did not answer in time");
  const down = await kitas([0, 0], async () => { throw new Error("down"); });
  assert.equal(down.reason, "the source could not be read");
});