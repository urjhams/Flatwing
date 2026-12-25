// Review of a typed address, round 1: the borough, a trip with a stop left out, and cases no test held.
// The register and the trips below are stand-ins written by hand: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { commute, findAddress } from "../js/berlin.js";
import { addText, createState, found, open } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };
const house = (str_name, hnr, plz, ort_name, bez_name) => ({ geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: `${str_name} ${hnr} ${plz}`, str_name, hnr, plz, ort_name, bez_name, plr_nr: "02100101" } });
const HOUSES = [
  house("Turmstraße", 21, "10559", "Moabit", "Mitte"),
  house("Karl-Marx-Allee", 90, "10243", "Friedrichshain", "Friedrichshain-Kreuzberg"),
  house("Berliner Straße", 10, "13127", "Französisch Buchholz", "Pankow"),
  house("Berliner Straße", 10, "14169", "Zehlendorf", "Steglitz-Zehlendorf"),
  house("Berliner Straße", 10, "13507", "Tegel", "Reinickendorf"),
  house("Berliner Straße", 10, "13467", "Hermsdorf", "Reinickendorf"),
  house("Berliner Straße", 10, "13187", "Pankow", "Pankow"),
];
const register = async (url) => {
  const filter = new URL(url).searchParams.get("cql_filter");
  const name = /str_name ILIKE '((?:[^']|'')*)'/.exec(filter)[1].replaceAll("''", "'").toLowerCase();
  const hnr = +/hnr=(\d+)/.exec(filter)[1], plz = /plz='(\d+)'/.exec(filter)?.[1];
  return { features: HOUSES.filter(({ properties: p }) => p.str_name.toLowerCase() === name && p.hnr === hnr && (!plz || p.plz === plz)) };
};
const answer = async (state, id = "added-1") => found(state, id, await findAddress(state.flats.find((f) => f.id === id).query, register));
/** Type a line on a new page and let the register answer. */
const typed = (text) => answer(addText(createState(), text));
const added = (state) => state.flats.find((f) => !f.sample);

// BH-003
test("a typed borough opens the house whose locality has another name", LIMIT, async () => {
  for (const text of ["Turmstr. 21, 10559 Berlin-Mitte", "Turmstraße 21, Mitte", "Turmstraße 21, Moabit"]) {
    const state = await typed(text);
    assert.equal(added(state)?.address.label, "Turmstraße 21, 10559 Moabit", text);
    assert.equal(state.at, "added-1", text);
  }
});

// BH-017
test("a district that is neither the locality nor the borough still asks, and a locality wins over its borough", LIMIT, async () => {
  assert.match((await typed("Karl-Marx-Allee 90, Neukölln")).notice, /not in Neukölln/);
  const state = await typed("Berliner Straße 10, Pankow");
  assert.equal(added(state).address.label, "Berliner Straße 10, 13187 Pankow");
  assert.equal(state.choices, null);
});

// BH-017
test("a borough that holds two houses of one street name asks between those two only", LIMIT, async () => {
  const state = await typed("Berliner Straße 10, Reinickendorf");
  assert.deepEqual(state.choices.matches.map((m) => m.district), ["Tegel", "Hermsdorf"]);
});

// A trip with two rides, written by hand. Home is at 52.5 north, 13.4 east.
const DOOR = [13.4, 52.5];
const at = (minute) => `2027-01-12T08:${minute}:00+01:00`;
const stop = (name, latitude, plannedArrival, plannedDeparture) => ({ stop: { name, location: { latitude, longitude: 13.4 } }, plannedArrival, plannedDeparture });
const rides = () => [
  { line: { name: "U8", product: "subway" }, plannedDeparture: at(36), plannedArrival: at(39), stopovers: [stop("First", 52.501, at(34), at(36)), stop("Middle", 52.505, at(37), at(38)), stop("Change", 52.51, at(39), at(40))] },
  { line: { name: "M4", product: "tram" }, plannedDeparture: at(41), plannedArrival: at(45), stopovers: [stop("Change", 52.51, at(40), at(41)), stop("Between", 52.515, at(42), at(43)), stop("Last", 52.52, at(45), at(46))] },
];
const trip = async (legs) => {
  let timer;
  const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error("still waiting after 3 s")), 3000)));
  return Promise.race([commute(DOOR, "900100003", at(30), async () => ({ journeys: [{ legs }] })), late]).finally(() => clearTimeout(timer));
};
const without = { place: (s) => (s.stop = { name: s.stop.name }), time: (s) => (s.plannedArrival = s.plannedDeparture = null) };

// BH-005
test("there is no trip to draw when the first or the last stop of any ride lacks a place or a time", LIMIT, async () => {
  for (const [what, spoil] of Object.entries(without)) {
    for (const [ride, end] of [[0, 0], [0, 2], [1, 0], [1, 2]]) {
      const legs = rides();
      spoil(legs[ride].stopovers[end]);
      const f = await trip(legs);
      assert.ok(f.value, "the minutes stay");
      assert.equal(f.places, undefined, `ride ${ride}, stop ${end}, no ${what}`);
    }
  }
});

// BH-005
test("a stop on the way without a place or a time is left out and the trip stays", LIMIT, async () => {
  for (const spoil of Object.values(without)) {
    const legs = rides();
    spoil(legs[0].stopovers[1]);
    const f = await trip(legs);
    assert.deepEqual(f.places.legs.map(([, , stops]) => stops.map(([name]) => name)), [["First", "Change"], ["Change", "Between", "Last"]]);
    assert.ok(f.places.legs.flatMap(([, , stops]) => stops).every((s) => s.every((v) => v === s[0] || Number.isFinite(v))));
  }
});

// BH-005
test("a ride is timed by when its first stop is left and when every later stop is reached", LIMIT, async () => {
  const f = await trip(rides());
  assert.deepEqual(f.places.legs.map(([, , stops]) => stops.map(([, minute]) => minute)), [[0, 1, 3], [5, 6, 9]]);
});

// BH-017
test("a district in a pasted listing is not held against the register", LIMIT, async () => {
  const state = await typed("Karl-Marx-Allee 90, 10243 Neukölln, Kaltmiete 700 EUR");
  assert.equal(added(state).address?.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
});

// BH-017
test("a listed line that ends in a number over 999 keeps its flat", LIMIT, () => {
  const state = addText(createState(), "Kaltmiete 700 €, Oranienstraße 1995");
  assert.equal(added(state)?.rent, 700);
});

// BH-017
test("with two districts typed neither is compared, and the one house opens", LIMIT, async () => {
  const state = await typed("Karl-Marx-Allee 90, Neukölln, Spandau");
  assert.equal(added(state)?.address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
});

// BH-017
test("what was left out of a typed line is not said on a screen the visitor moved to meanwhile", LIMIT, async () => {
  const asked = addText(createState(), "Karl-Marx-Allee 90 Hinterhaus");
  const away = open(asked, asked.flats.find((f) => f.sample).id);
  const state = await answer(away);
  assert.equal(state.at, away.at);
  assert.equal(state.notice, away.notice);
  assert.match((await answer(asked)).notice, /I left out "Hinterhaus"/, "who stayed is told");
});
