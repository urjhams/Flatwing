// What holds where the live 3D, the start screen, the panel and the ideal samples meet on one page.
import test from "node:test";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { createState, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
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
