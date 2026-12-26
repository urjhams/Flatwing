// What holds where the live 3D, the start screen, the panel and the ideal samples meet on one page.
import test from "node:test";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { addText, createState, found, learned, open, openPanel } from "../js/ui/store.js";
import { planOf } from "../js/ui/plan.js";
import { flatView, NO_3D } from "../js/ui/views/flat.js";
import { taken } from "./plans_taken.mjs";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const tile = (html, id) => words(new RegExp(`<button class="tile[^"]*"[^>]*data-id="${id}"[^>]*>([\\s\\S]*?)</button>`).exec(html)[1]);

// BH-006
test("the samples with their plans taken away ask for the bedroom, and nothing else about them is changed", () => {
  const without = taken(FLATS);
  for (const [i, flat] of without.entries()) {
    assert.deepEqual(flat.open.map((q) => q.id), ["genuine", "side", "heating"], flat.id);
    assert.deepEqual([flat.got.side, flat.facts.night_db, flat.facts.sun_h], [undefined, undefined, undefined], flat.id);
    assert.deepEqual([flat.rent, flat.size, flat.ref, flat.info], [FLATS[i].rent, FLATS[i].size, FLATS[i].ref, FLATS[i].info], flat.id);
    const html = flatView(open({ ...createState(), flats: createState().flats.map((f) => ({ ...f, ...without.find((w) => w.id === f.id) })) }, flat.id));
    assert.match(tile(html, "night"), /^\d+ or \d+ dB at night$/, flat.id);
    assert.equal(tile(html, "side").includes("sample data"), false, flat.id);
  }
});

// BH-006
test("a storage room is not counted as a room on the tile", () => {
  assert.equal(tile(flatView(open(createState(), "marzahn")), "rooms"), "4 rooms walk in");
  const names = (...all) => ({ ...open(createState(), "marzahn"), plans: { marzahn: { rooms: all.map((name, id) => ({ id, name })) } } });
  assert.equal(tile(flatView(names("Wohnzimmer", "Küche", "Abstellraum", "Abstellkammer", "Storage room")), "rooms"), "2 rooms walk in");
});

// BH-006
test("each sample's invented listing gives the size and the number of rooms its plan shows", () => {
  const state = createState();
  for (const flat of state.flats) {
    const plan = planOf(state, flat.id);
    // German listings count the living room and the bedrooms as Zimmer, not the kitchen, the bath, a hall or a storage room.
    const zimmer = plan.rooms.filter((r) => !/kitchen|bath|hall|storage/i.test(r.name)).length;
    assert.equal(Number(/^Zimmer: (\d+)$/m.exec(flat.text)[1]), zimmer, flat.id);
    assert.equal(Number(/(\d+) Zimmer/.exec(flat.text.split("\n")[0])[1]), zimmer, `${flat.id}: the title`);
    assert.equal(Number(/^Wohnfläche: (\d+) m²$/m.exec(flat.text)[1]), plan.size, flat.id);
    assert.equal(flat.size, plan.size, flat.id);
  }
});

// BH-006, BH-024
test("Add plan promises 3D for an added flat that stands in 3D, and only then", () => {
  const added = addText(createState(), "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €");
  const label = (no3d) => tile(flatView({ ...added, no3d }), "rooms");
  const house = { value: { floors: 4 }, source: "Sample register", date: "2026-12-24" };
  added.flats = added.flats.map((f) => (f.id === added.at ? { ...f, looking: false, city: { house } } : f));
  assert.equal(label(null), "Add plan see it in 3D");
  for (const why of Object.keys(NO_3D)) assert.equal(label(why), "Add plan see the rooms", why);
});

// BH-003
test("each empty tile of an added address gives one clear reason in its panel, once", () => {
  const match = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: [389000, 5820000] };
  const state = learned(found(addText(createState(), "Turmstraße 21, 10559 Berlin"), "added-1", [match]), "added-1", {}, false);
  for (const [id, sentence] of Object.entries({
    sun: "No figure yet. Nothing here is guessed.",
    food: "No figure yet. Nothing here is guessed.",
    green: "No figure yet. Nothing here is guessed.",
    money: "No figure: it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing. Add the listing text",
  })) {
    const html = flatView(openPanel(state, id));
    const panel = html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows"));
    assert.equal(words(panel.slice(panel.indexOf("</header>"))), sentence, id);
    assert.match(tile(html, id), /^no figure /, id);
  }
});
