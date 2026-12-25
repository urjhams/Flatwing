// The street matcher (js/streets.js): a street name from imperfect typing, against the baked list of the register.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalise, readList, split, suggest } from "../js/streets.js";

const LIST = readList(JSON.parse(readFileSync(new URL("../data/baked/streets.json", import.meta.url), "utf8")));
const first = (text) => suggest(text, LIST, 6)[0]?.name;
const small = (...names) => readList({ districts: ["Mitte"], streets: names.map((name, i) => [name, String(i), [0], [10115]]) });
const names = (text, list) => suggest(text, list, 6).map((s) => s.name);

test("the two ways of writing a street fold to the same letters", () => {
  for (const text of ["Schloßstr.", "Schloss Str", "schlossstrasse", "Schloß-Straße"]) assert.equal(normalise(text), "schlossstrasse", text);
  assert.equal(normalise("Köpenicker Str."), "koepenickerstrasse");
  assert.equal(normalise("Straße des 17. Juni"), "strassedes17juni");
});

test("a typed text is read as street, house number, letter and what follows", () => {
  assert.deepEqual(split("Karl-Marx-Allee 90"), { street: "Karl-Marx-Allee", number: 90, suffix: "", rest: "" });
  assert.deepEqual(split("Oranienstraße 12 a, 10999 Berlin"), { street: "Oranienstraße", number: 12, suffix: "A", rest: "10999 Berlin" });
  assert.deepEqual(split("Karl-Marx-Allee90"), { street: "Karl-Marx-Allee", number: 90, suffix: "", rest: "" });
  assert.deepEqual(split("Oranienstraße Nr. 12-14 10999"), { street: "Oranienstraße", number: 12, suffix: "", rest: "10999" });
  assert.deepEqual(split("Straße des 17. Juni"), { street: "Straße des 17. Juni", number: null, suffix: "", rest: "" });
});

for (const [typed, meant] of [
  ["Karl-Marks-Allee", "Karl-Marx-Allee"],
  ["Karl-Marx-Alle", "Karl-Marx-Allee"],
  ["Oranienstrase", "Oranienstraße"],
  ["Koepenicker Str.", "Köpenicker Straße"],
  ["Kopenicker Straße", "Köpenicker Straße"],
  ["oranienstr", "Oranienstraße"],
  ["Oranienstarße 25", "Oranienstraße"],
]) test(`"${typed}" offers ${meant} first`, () => assert.equal(first(typed), meant));

test("streets that share a name are all offered, told apart by their districts", () => {
  const found = suggest("Schloßstr.", LIST, 6).filter((s) => s.name === "Schloßstraße");
  assert.equal(found.length, LIST.filter((s) => s.name === "Schloßstraße").length);
  assert.ok(found.length > 2);
  assert.equal(new Set(found.map((s) => s.districts.join())).size, found.length);
  assert.ok(found.every((s) => s.how === "exact" && s.id && s.postcodes.length));
});

test("a typed district or postcode puts its street first", () => {
  assert.deepEqual(suggest("Schloßstr. 7, Charlottenburg", LIST, 6)[0].districts, ["Charlottenburg"]);
  assert.ok(suggest("Schloßstr. 7, 13467", LIST, 6)[0].postcodes.includes("13467"));
  assert.equal(suggest("Schloßstr. 7, 13467", LIST, 6)[0].fits, true);
});

test("a street that does not exist gets no suggestion", () => {
  assert.deepEqual(suggest("Xylophonquatschweg 3", LIST, 6), []);
  assert.deepEqual(suggest("", LIST, 6), []);
  assert.deepEqual(suggest("K", LIST, 6), []);
});

test("a correct name is always first, whatever starts like it or is one letter away", () => {
  const list = small("Albestraße", "Abbestraße", "Dessauer Straße", "Dessauerstraße", "Allee", "Alleestraße");
  for (const name of ["Albestraße", "Abbestraße", "Dessauer Straße", "Dessauerstraße", "Allee", "Alleestraße"]) assert.equal(names(name, list)[0], name);
  for (let i = 0; i < LIST.length; i += 211) assert.equal(first(LIST[i].name), LIST[i].name);
});

test("a start comes before a later word, and a later word before a near spelling", () => {
  const list = small("Marxburgweg", "Karl-Marx-Allee", "Narzstraße", "Marz");
  assert.deepEqual(suggest("Marx", list, 6).map((s) => [s.name, s.how]), [["Marxburgweg", "start"], ["Karl-Marx-Allee", "word"], ["Marz", "near"]]);
  assert.equal(suggest("Marx", list, 1).length, 1);
});

test("a swap of two letters counts once, and three slips are too many", () => {
  const list = small("Lindenweg");
  assert.equal(suggest("Lidnenweg", list, 6)[0].distance, 1);
  assert.equal(suggest("Lindemwge", list, 6)[0].distance, 2);
  assert.deepEqual(suggest("Limdemwge", list, 6), []);
});

test("a slip in a name that is still being typed is found", () => {
  assert.equal(first("Leipzger Stra"), "Leipziger Straße");
});

test("a number that is part of the street's name is not read as a house number", () => {
  const list = small("Straße 160", "Straße 16");
  assert.deepEqual([suggest("Straße 160", list, 6)[0].name, suggest("Straße 160", list, 6)[0].house], ["Straße 160", null]);
  assert.deepEqual(suggest("Straße 160 4", list, 6)[0].house, { number: 4, suffix: "" });
});
