// Review of a typed address, round 1: the borough, a trip with a stop left out, and cases no test held.
// The register and the trips below are stand-ins written by hand: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { findAddress } from "../js/berlin.js";
import { addText, createState, found } from "../js/ui/store.js";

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
