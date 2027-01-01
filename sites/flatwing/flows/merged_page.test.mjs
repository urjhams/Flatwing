// What holds where the live 3D, the start screen, the panel and the ideal samples meet on one page.
import test from "node:test";
import { test as waiting } from "../../../scripts/waiting.mjs";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { addText, createState, found, learned, open, openPanel } from "../js/ui/store.js";
import { planOf } from "../js/ui/plan.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { taken } from "./plans_taken.mjs";
import { element } from "./owner_page.mjs";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const figure = (state, id) => { const said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`.replace(/&#39;|&amp;#39;/g, "'"); };

// BH-006
test("the samples with their plans taken away ask for the bedroom, and nothing else about them is changed", () => {
  const without = taken(FLATS);
  for (const [i, flat] of without.entries()) {
    assert.deepEqual(flat.open.map((q) => q.id), ["genuine", "side", "heating"], flat.id);
    assert.deepEqual([flat.got.side, flat.facts.night_db, flat.facts.sun_h], [undefined, undefined, undefined], flat.id);
    assert.deepEqual([flat.rent, flat.size, flat.ref, flat.info], [FLATS[i].rent, FLATS[i].size, FLATS[i].ref, FLATS[i].info], flat.id);
    const state = open({ ...createState(), flats: createState().flats.map((f) => ({ ...f, ...without.find((w) => w.id === f.id) })) }, flat.id);
    assert.match(figure(state, "night"), /^\d+ or \d+ dB at night$/, flat.id);
  }
});

test("BH-326 the samples with their plans taken away ask for the bedroom, and nothing else about them is changed", () => {
  for (const flat of taken(FLATS)) {
    const state = open({ ...createState(), flats: createState().flats.map((f) => (f.id === flat.id ? { ...f, ...flat } : f)) }, flat.id);
    const listed = flatView(state).match(/<section id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.match(listed, /Bedroom side/, flat.id);
    assert.doesNotMatch(listed, /sample data/, flat.id);
  }
});

// changed by the order of 27 December 2026, D-040: the rooms tile goes. The count of rooms stands in the capsule
// (capsule_cases_test.mjs, "Rooms: a storage room is not counted").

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
    const panel = element(html, /<div class="pan"/); // it stands among the tiles (BH-084)
    assert.equal(words(panel.slice(panel.indexOf("</header>"))), sentence, id);
    assert.match(figure(openPanel(state, id), id), /^no figure /, id);
  }
});
