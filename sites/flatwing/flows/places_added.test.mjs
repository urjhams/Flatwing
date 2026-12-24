// An added address gets the same pins, names and paths as a sample: the places of its figures reach the 3D and the
// panels, and stay out of what other sites are told. BH-005, BH-020.
import test from "node:test";
import assert from "node:assert/strict";
import { ADDRESS_FACTS } from "../agents/address_facts.js";

/** Fails instead of waiting for ever. */
const inTime = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => (timer = setTimeout(() => no(new Error("still waiting after 3 s")), 3000)))]).finally(() => clearTimeout(timer));
};

const at = (x, y) => ({ type: "Point", coordinates: [x, y] });
const HOUSE = { adressid: "1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" };
const ANSWERS = {
  adressen_berlin: [{ properties: HOUSE, geometry: at(0, 0) }],
  gebaeude: [{ properties: { bezgfk: "Wohnhaus" }, geometry: { type: "Polygon", coordinates: [[[5, 0], [15, 0], [15, 10], [5, 10], [5, 0]]] } }],
  aa_fp_gesamt2022: [{ properties: { x: 4, y: 5, ges_n: 60 } }],
  kita: [{ properties: { e_name: "Kita One", e_platz: 40 }, geometry: at(30, 40) }],
  schulen_esb: [{ properties: { esb: "0201" } }],
  schulen: [{ properties: { schulname: "Sample school" }, geometry: at(300, 400) }],
};
const stopAt = (name, latitude, plannedArrival, plannedDeparture) => ({ stop: { name, location: { latitude, longitude: 13.43 } }, plannedArrival, plannedDeparture });
const START = "2027-01-12T08:30:00+01:00", END = "2027-01-12T08:41:00+01:00";
const JOURNEYS = [{ legs: [{ line: { name: "U5", product: "subway" }, plannedDeparture: START, plannedArrival: END, stopovers: [stopAt("Home stop", 52.517, null, START), stopAt("Alexanderplatz", 52.521, END, null)] }] }];

// BH-020
test("another site gets the figures of an address without the places on the map", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const layer = /typeNames=[^&:]+:([^&]+)/.exec(String(url))?.[1];
    const body = String(url).includes("/journeys?") ? { journeys: JOURNEYS } : { features: ANSWERS[layer] ?? [] };
    return { ok: true, json: async () => body };
  });
  const answer = await inTime(ADDRESS_FACTS.execute({ address: "Karl-Marx-Allee 90" }));
  assert.equal(answer.ok, true);
  assert.equal(answer.kitas.value, 1);
  assert.equal(answer.school.value.name, "Sample school");
  assert.equal(answer.transport.value.minutes, 11);
  assert.doesNotMatch(JSON.stringify(answer), /places":|legs|Kita One|Home stop/);
  for (const key of ["noise", "kitas", "school", "transport"]) assert.deepEqual(Object.keys(answer[key]).filter((k) => !["to", "value", "source", "date", "reason"].includes(k)), [], key);
});
