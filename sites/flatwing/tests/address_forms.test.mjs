// The ways visitors write an address: the register is asked in its own spelling, and a refusal says what was read.
import test from "node:test";
import assert from "node:assert/strict";
import { findAddress, parseAddress } from "../js/berlin.js";

const house = (str_name, hnr, plz) => ({ properties: { adressid: str_name + hnr, str_name, hnr, plz, ort_name: "Sample district", plr_nr: "01200625" }, geometry: { coordinates: [1, 2] } });
const HOUSES = [house("Karl-Marx-Straße", 90, "12043"), house("Karl-Marx-Allee", 90, "10243"), house("Frankfurter Allee", 5, "10247"), house("Turmstraße", 21, "10559"), house("Schloßstraße", 7, "12163"), house("Berliner Straße", 3, "13189"), house("Berliner Neue Straße", 3, "13189"), house("Marienplatz", 1, "12207")];

/** A register that answers as the city's does: ILIKE with % and _, terms joined by OR, then the number and the postcode. */
function register() {
  const asked = [];
  const get = async (address) => {
    const filter = new URL(address).searchParams.get("cql_filter");
    asked.push(filter);
    const names = [...filter.matchAll(/str_name ILIKE '((?:[^']|'')*)'/g)].map(([, p]) => new RegExp("^" + p.replaceAll("''", "'").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", ".*").replaceAll("_", ".") + "$", "iu"));
    const hnr = +/hnr=(\d+)/.exec(filter)[1], plz = /plz='(\d+)'/.exec(filter)?.[1];
    return { features: HOUSES.filter(({ properties: p }) => names.some((n) => n.test(p.str_name)) && p.hnr === hnr && (!plz || p.plz === plz)) };
  };
  return Object.assign(get, { asked });
}
const labels = async (text) => (await findAddress(text, register())).map((m) => m.label.split(",")[0]);

// BH-003
test("common ways of writing a street find the house in the register", async () => {
  const cases = {
    "Karl-Marx-Str. 90, 12043 Berlin": "Karl-Marx-Straße 90", "Karl-Marx-Str.90, 12043 Berlin": "Karl-Marx-Straße 90",
    "karl marx str 90": "Karl-Marx-Straße 90", "KARL-MARX-STRASSE 90": "Karl-Marx-Straße 90",
    "Karl Marx Allee 90, Berlin": "Karl-Marx-Allee 90", "karl-marx allee 90": "Karl-Marx-Allee 90",
    "Frankfurterallee 5": "Frankfurter Allee 5", "Turm Straße 21": "Turmstraße 21", "Turm-Str. 21": "Turmstraße 21",
    "Schlossstr. 7": "Schloßstraße 7", "Schloss Strasse 7": "Schloßstraße 7",
  };
  for (const [typed, found] of Object.entries(cases)) assert.deepEqual(await labels(typed), [found], typed);
});

test("asking loosely never takes another street", async () => {
  // Asked loosely, "Berliner%stra%e" also matches "Berliner Neue Straße".
  assert.deepEqual(await labels("Berlinerstraße 3"), ["Berliner Straße 3"]);
});

test("a house number stuck to Str. is read", () => {
  assert.deepEqual(parseAddress("Turmstr.21, 10559 Berlin"), { street: "Turmstraße", number: 21, suffix: null, plz: "10559" });
});
