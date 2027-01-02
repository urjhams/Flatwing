// An added address gets the same pins, names and paths as a sample: the places of its figures reach the 3D and the
// panels, and stay out of what other sites are told. BH-005, BH-020.
import test from "node:test";
import assert from "node:assert/strict";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { addText, createState, open } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";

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
  assert.equal(answer.noise.value.points, 1);
  assert.equal(answer.kitas.value, 1);
  assert.equal(answer.school.value.name, "Sample school");
  assert.equal(answer.transport.value.minutes, 11);
  assert.doesNotMatch(JSON.stringify(answer), /places":|legs|Kita One|Home stop/);
  // changed by the plan of 2026-12-25, parts N and S (D-018, D-020): the noise says what it means, and the next step for a street that is not calculated
  for (const key of ["noise", "kitas", "school", "transport"]) assert.deepEqual(Object.keys(answer[key]).filter((k) => !["to", "value", "source", "date", "reason", ...(key === "noise" ? ["means", "next_step"] : [])].includes(k)), [], key);
});

const WFS = "City of Berlin, layer kita:kita, https://gdi.berlin.de/services/wfs/kita";
const kitas = (places) => ({ value: places.length, source: WFS, date: null, reason: "date not known", places });
const NAMES = [["Far", 0, 400, 20], ["Near <one>", 30, 40, 40], ["Middle", 0, -120, "unknown number of"], ["Next", 0, 200, 12]];
const school = { value: { name: "Sample school", metres: 500 }, source: "City of Berlin, school year 2026/27", date: "2026/27" };
const panelFor = (city) => {
  const state = open(addText(createState(), "Karl-Marx-Allee 90"), "added-1");
  return cityPanel({ ...state.flats.find((f) => f.id === "added-1"), address: "Karl-Marx-Allee 90", looking: false, city }, "kids");
};
const rows = (html) => [...html.matchAll(/<span>(.*?)<small>(.*?)<\/small><\/span><b>(\d+) m<\/b>/g)].map((m) => m.slice(1));

// BH-005
test("the Kitas panel of an added address names the school and the three nearest Kitas, as a sample's does", () => {
  const html = panelFor({ kitas: kitas(NAMES), school });
  assert.deepEqual(rows(html).map(([name, , metres]) => [name, metres]), [["Sample school", "500"], ["Near &#60;one&#62;", "50"], ["Middle", "120"], ["Next", "200"]]);
  assert.equal(rows(html)[1][1], "Kita, 40 places");
  assert.equal(rows(html)[2][1], "Kita, unknown number of places");
  assert.match(html, /<small class="src">4 Kitas within 500 m\. Places are all places, not free ones\. <span class="who" data-who="page">This page:<\/span> <a href="https:[^"]+" target="_blank" rel="noopener noreferrer">computed from City of Berlin, layer kita:kita<\/a>, date not known\.<\/small>/);
});

// BH-005
test("without a school for the address the Kitas are still listed, and the school says why it is missing", () => {
  const html = panelFor({ kitas: kitas(NAMES), school: { value: null, source: school.source, date: "2026/27", reason: "the source has no figure for this place" } });
  assert.deepEqual(rows(html).map(([name]) => name), ["Near &#60;one&#62;", "Middle", "Next"]);
  assert.match(html, /No figure: the source has no figure for this place/);
  assert.doesNotMatch(html, /Primary school of this address/);
});
