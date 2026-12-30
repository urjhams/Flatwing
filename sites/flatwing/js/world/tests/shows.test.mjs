import test from "node:test";
import assert from "node:assert/strict";
import { HOMES, houseFrom, sampleNoise } from "../houses.js";
import { showOf, solar } from "../shows.js";
import { labelsOf, ordinal } from "../labels.js";
import { PLACES } from "../../../../../prototype/places.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };
import { CITY, near } from "./helpers.mjs";

const COLOURS = ["#34405c", "#ffb52e", "#ee7a3a"], SIDE = { lt: "left", rt: "right" };
const places = (id) => {
  const { stack } = CITY.layers[id].money.what, marks = CITY.layers[id].money.marks;
  return { ...PLACES[id], cost: stack.map(([share], i) => ({ share, colour: COLOURS[i], title: marks[i].html.split("<")[0], value: Number(marks[i].html.replace(/\D/g, "")) })) };
};
const asHtml = ({ title, small, side, first, edge, ...at }) => ({ ...at, html: title + (small ? `<small>${small}</small>` : ""), ...(side && { side }), first: !!first, edge: !!edge });

// BH-005
for (const id in HOMES) {
  test(`every button shows on the map what it shows in the prototype: ${id}`, () => {
    for (const [name, want] of Object.entries(CITY.layers[id])) {
      const got = showOf(name, HOMES[id], places(id));
      assert.deepEqual(got.what, want.what, name);
      assert.deepEqual(got.marks.map(asHtml), want.marks.map((m) => ({ ...m, ...(m.side && { side: SIDE[m.side] }), first: !!m.first, edge: !!m.edge })), `${name}: names`);
      if (want.reach) assert.equal(got.more.reach, want.reach, `${name}: reach`);
      if (want.sunAt) assert.deepEqual(solar(12), want.sunAt);
    }
    assert.deepEqual(showOf("night", HOMES[id]).what.noise, sampleNoise(HOMES[id].hm));
  });
}

test("without data a button shows nothing and makes nothing up", () => {
  const house = houseFrom({ id: "any", centre: [0, 0], outline: [[0, 0], [9, 0], [9, 9]], floors: 3 });
  for (const name of ["night", "food", "kids", "green", "work", "safety", "money", "rooms", "anything"]) for (const given of [undefined, null, {}, { shops: [], parks: [], kitas: [], area: [], cost: [], noise: [], trip: { legs: [] } }]) assert.equal(showOf(name, house, given), null, name);
  assert.equal(showOf("sun", house).what.sun.length, 25);
  assert.equal(showOf("kids", house, { school: ["School", 100, 0] }).what.pins.length, 1);
  assert.equal(showOf("kids", house, { kitas: [["Kita", 100, 0, 30]] }).what.paths, undefined);
  assert.deepEqual(showOf("night", house, { noise: [[1, 2, 50]] }).what, { noise: [[1, 2, 50]] });
});

const house = { flat: 0, lift: 1 }, inside = { flat: 1, lift: 1 }, base = { state: house, view: "house", house: HOMES.karlshorst, name: "Karlshorst" };
test("the house has its name, and the start page has none", () => {
  assert.deepEqual(labelsOf(base).map((l) => [l.title, l.kind, l.at.z, l.first]), [["Karlshorst", "house", 23, true]]);
  assert.deepEqual(labelsOf({ ...base, view: "land" }), []);
  assert.deepEqual(labelsOf({ ...base, state: { flat: 0.5, lift: 1 } }), [], "on the way into the flat");
  assert.deepEqual(labelsOf({ ...base, view: "area", marks: showOf("safety", HOMES.karlshorst, PLACES.karlshorst).marks }).map((l) => l.title), ["The flat"]);
});

// BH-094
test("after a flight from another building its name is there whatever the question, and stands for the flat's own name", () => {
  const places = { ...PLACES.karlshorst, cost: [{ title: "Rent", value: 450, share: 0.7 }, { title: "Heating", value: 111, share: 0.3 }] }, show = (name) => showOf(name, HOMES.karlshorst, places).marks, titles = (view, marks, arrived) => labelsOf({ ...base, view, marks, arrived }).map((l) => l.title);
  assert.deepEqual(titles("stack", show("money"), true), [...show("money").map((m) => m.title), "Karlshorst"]);
  assert.deepEqual(titles("area", show("safety"), true), ["Karlshorst"]);
  assert.ok(!titles("stack", show("money"), false).includes("Karlshorst"), "as today without a flight");
});

// BH-034
// changed by the order of 27 December 2026, F3: two short labels in place of "5th floor?" and "The house ends below"
// h.sign: { listed, register, low, top }, low: where the first missing floor begins, top: where the listed one ends
test("the floors that are not there are named: the city's number and the listing's floor", () => {
  const all = labelsOf({ ...base, sign: { listed: 5, register: 3, low: 17.6, top: 26 } });
  assert.deepEqual(all.map((l) => l.title).sort(), ["City: 3 floors", "Karlshorst", "Listing: 5th floor"]);
  for (const l of all.filter((one) => one.title.includes(":"))) assert.deepEqual([l.small, l.first], ["", true], l.title);
  assert.equal(all.find((l) => l.title === "Karlshorst").first, false);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "111th"]);
});

// BH-006
test("inside the flat: rooms with their size, street and yard, and how large it is", () => {
  const all = labelsOf({ ...base, state: inside, view: "flat", plan: plans.kreuz, side: "bottom" }), by = (kind) => all.filter((l) => l.kind === kind);
  assert.deepEqual(by("size").map((l) => l.title), ["7.2 m", "12.2 m"]);
  near(by("street")[0].at.flat[2], plans.kreuz.d / 2 + 1.3, "street"); near(by("yard")[0].at.flat[2], -plans.kreuz.d / 2 - 1.3, "yard");
  assert.deepEqual(by("room").map((l) => `${l.title} ${l.small}`), [...plans.kreuz.rooms].sort((a, b) => b.m2 - a.m2).filter((r) => r.m2 >= 4).map((r) => `${r.name} ${r.m2.toFixed(1)} m²`));
  assert.deepEqual(labelsOf({ ...base, state: { flat: 1, lift: 0.5 }, view: "flat", plan: plans.kreuz, side: "left" }), [], "the walls still rise");
});
