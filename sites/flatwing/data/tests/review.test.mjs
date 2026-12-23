// Review of DA-01 to DA-03: what the first tests could not see.
import test from "node:test";
import assert from "node:assert/strict";
import { buildingPassport, commute, findAddress, lookupAddress } from "../../js/berlin.js";

const house = (id, hnr, suffix = null, district = "Kreuzberg", plz = "10999") => ({
  properties: { adressid: id, str_name: "Sample Straße", hnr, hnr_zusatz: suffix, plz, ort_name: district, plr_nr: "02300321" },
  geometry: { coordinates: [392000, 5818000] },
});
/** A stand-in for the address register that, like the real one, returns no more rows than `count` asks for. */
const register = (features) => {
  const get = async (url) => {
    get.asked.push(decodeURIComponent(url));
    return { features: features.slice(0, +new URL(url).searchParams.get("count")) };
  };
  get.asked = [];
  return get;
};

// BH-017
test("every house with the plain number is offered, also behind many lettered ones", async () => {
  // As "Hauptstr. 5" in the live register: 30 rows, 6 of them the plain number.
  const lettered = Array.from({ length: 24 }, (_, i) => house(`l${i}`, 5, "ABCDEFGH"[i % 8], `District ${i % 3}`));
  const plain = Array.from({ length: 6 }, (_, i) => house(`p${i}`, 5, null, `Plain ${i}`));
  const found = await findAddress("Sample Straße 5", register([...lettered, ...plain]));
  assert.deepEqual(found.map((m) => m.district).sort(), plain.map((f) => f.properties.ort_name));
});

// BH-017
test("a postcode written as listings write it gives the district, not 'not an address'", async () => {
  for (const text of [
    "10999 Berlin-Kreuzberg", "10999 Berlin Kreuzberg", "10999 Berlin - Kreuzberg", "10999 Kreuzberg", "Kreuzberg, 10999 Berlin",
    "D-10999 Berlin", "10999 Berlin, Germany", "Sample Straße, 10999 Berlin", "10999 Berlin, Kreuzberg", "12043 Neukölln, Berlin",
  ]) {
    const out = await lookupAddress(text, register([house("a", 1)]));
    assert.deepEqual([out.plz, out.district?.value, out.matches], [text.match(/1\d{4}/)[0], ["Kreuzberg"], []], text);
  }
});

test("a sum of money or a long pasted text is not taken for a postcode", async () => {
  for (const text of ["Deposit 10500 €", "Kaution € 10500", "Our office: 10999 Berlin. " + "Bright flat with a balcony. ".repeat(10)]) {
    const get = register([house("a", 1)]);
    const out = await lookupAddress(text, get);
    assert.equal(get.asked.length, 0, text);
    assert.ok(out.reason, text);
  }
});

// BH-003
test("the common ways to write an address with a house number are read", async () => {
  for (const [text, plz] of [
    ["Sample Str. 12-14, 10999 Berlin", "10999"], ["Sample Str. 12 - 14", null], ["Sample Str. 12/13", null], ["Sample Str. 12, Berlin-Kreuzberg", null],
    ["Sample Str. 12 Kreuzberg", null], ["Sample Str.12, 10999 Berlin", "10999"], ["Sample Straße 12, 3. OG, 10999 Berlin", "10999"],
    ["Sample Straße 12, Berlin, Germany", null], ["10999 Berlin, Sample Str. 12", "10999"],
  ]) {
    const get = register([house("a", 12)]);
    const out = await lookupAddress(text, get);
    assert.deepEqual(out.matches.map((m) => m.id), ["a"], text);
    assert.ok(get.asked[0].includes("str_name ILIKE 'Sample Straße' AND hnr=12" + (plz ? ` AND plz='${plz}'` : "")), `${text}: ${get.asked[0]}`);
    assert.doesNotMatch(get.asked[0], /hnr_zusatz/, text);
  }
});

const broken = () => { throw new Error("SecurityError"); };

// BH-004
test("a cache that throws or holds broken text does not lose the address", async () => {
  for (const [what, cache] of [
    ["full", { get: () => undefined, set: broken }],
    ["blocked", { get: broken, set: broken }],
    ["not JSON", new Map([[`address:${JSON.stringify({ street: "Sample Straße", number: 7, suffix: null, plz: null }).toLowerCase()}`, "{oops"]])],
    ["other JSON", { get: () => "null", set: () => {} }],
  ]) {
    const out = await lookupAddress("Sample Straße 7", register([house("a", 7)]), cache);
    assert.deepEqual(out.matches.map((m) => m.id), ["a"], what);
    if (cache instanceof Map) assert.doesNotThrow(() => JSON.parse([...cache.values()][0]), "the broken entry is replaced");
  }
});

// BH-003
test("a trip is dated with the day it was read, not the day of the trip", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-26T23:30:00Z") });
  const leg = { plannedDeparture: "2027-01-12T08:30:00+01:00", plannedArrival: "2027-01-12T08:40:00+01:00" };
  const trip = await commute([13.4, 52.5], "900100003", leg.plannedDeparture, async () => ({ journeys: [{ legs: [leg] }] }));
  assert.equal(trip.date, "2026-12-27", "the day in Berlin");
  assert.match(trip.source, /date it was read/);
});

// BH-003
test("where nothing applies the reason says so, not that the date is unknown", async () => {
  const p = await buildingPassport([0, 0], async () => ({ features: [] }));
  for (const [key, figure] of Object.entries(p)) {
    assert.equal(figure.value, null, key);
    assert.ok(figure.reason && figure.reason !== "date not known", `${key}: ${figure.reason}`);
    assert.ok("date" in figure, key);
  }
});
