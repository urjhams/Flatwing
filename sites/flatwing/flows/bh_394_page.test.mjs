// A sales sheet on the flat page (BH-394): the room names, whether each room agrees with its printed area, and the floor
// from the sheet where the listing has none. The reading is invented, as the plan step hands it on.
import assert from "node:assert/strict";
import { test } from "node:test";
import { planView, takePlan } from "../js/ui/plan.js";
import { addText, createState, floorOf, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";

const words = (html) => html.replace(/<\/b>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const reading = () => {
  const { street, things, ...flat } = structuredClone(KREUZBERG_FLAT);
  const [a, b, ...rest] = flat.rooms;
  return { ...flat, source: "sheet", sheetFloor: 3, rooms: [{ ...a, name: "Wohnen", sure: true, printed: 21.62 }, { ...b, name: "Bad", sure: false, printed: 4.68 }, ...rest.map((r) => ({ ...r, sure: false }))] };
};
const flat = (more = "") => open(addText(createState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 52,62 m²\n" + more), "added-1");
const of = (state) => state.flats.find((f) => f.id === "added-1");

test("BH-394 the rooms carry the sheet's names, and a room agrees with its printed area or is not sure", () => {
  const said = words(planView(takePlan(flat(), "added-1", reading()), "added-1"));
  assert.match(said, /Wohnen: [\d.]+ m², agrees with the sheet/);
  assert.match(said, /Bad: [\d.]+ m², not sure: the sheet prints 4\.68 m²/);
});

test("BH-394 the floor comes from the sheet when the listing has none, and says so", () => {
  const state = takePlan(flat(), "added-1", reading());
  assert.equal(floorOf(of(state)), 3);
  assert.match(words(flatView(state)), /3rd floor, from the floor plan sheet/);
  const listed = takePlan(flat("Etage: 1\n"), "added-1", reading());
  assert.equal(floorOf(of(listed)), 1, "the listing's floor stays");
  assert.doesNotMatch(words(flatView(listed)), /from the floor plan sheet/);
});
