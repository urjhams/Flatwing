// Fix round 3 of the product page, the views: where the question panel opens, the order of "Really on offer?",
// the way to the note about the samples, and one list of shops for the tile, the panel and the map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createState, open, openAsk, openFit, openPanel } from "../js/ui/store.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { startView } from "../js/ui/views/start.js";
import { PLACES } from "../js/ui/sample_places.js";
import { showOf } from "../js/world/shows.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const at = (id) => open(createState(), id);
const flatOf = (state) => state.flats.find((f) => f.id === state.at);
const amber = (html) => [...html.matchAll(/<button class="big a"[^>]*>(.*?)<\/button>/g)];

// BH-009
test("the question panel opens under the tabs, in the headline's place, above both grids", () => {
  const html = flatView(openAsk(at("kreuzberg"), { fact: "pets" }));
  const panel = html.indexOf('class="pan"');
  assert.ok(panel > html.indexOf("</nav>") && panel < html.indexOf("What the city knows"), "above the city's tiles");
  assert.ok(panel < html.indexOf("What only the owner knows"), "above the owner's tiles");
  assert.doesNotMatch(html, /class="lead"/, "the panel stands in the headline's place");
  assert.match(flatView(at("kreuzberg")), /class="lead"/, "with no question open the headline is there");
});

// BH-034
test("Really on offer: the warning first, then the signs with the floor first, then one amber button to ask the owner", () => {
  const html = fitView(openFit(at("karlshorst")));
  const rows = html.slice(html.indexOf('class="fit"'));
  assert.match(words(rows.slice(0, rows.indexOf("</div>"))), /floors/, "the first row is the floor");
  assert.ok(html.indexOf('class="stop"') < html.indexOf('class="fit"'), "the warning stands over the signs");
  assert.match(html, /<div class="fit">(?:<div class="(?:no|hm)">(?:(?!<\/div>).)*<\/div>)+<\/div>\s*<button class="big a" data-action="ask" data-id="genuine">Ask the owner<\/button>/s);
  assert.equal(amber(html).length, 1);
});

test("the note that the samples are invented is at the end of a flat and of Really on offer", () => {
  const about = words(/<div id="samples-tip" role="tooltip"[^>]*>(.*?)<\/div>/s.exec(startView(createState()))[1]);
  for (const html of [flatView(at("kreuzberg")), flatView(openPanel(at("kreuzberg"), "food")), fitView(openFit(at("karlshorst")))]) {
    const note = /<details class="samples"><summary class="lnk">Samples<\/summary>(.*?)<\/details>/s.exec(html);
    assert.ok(note, "a Samples link");
    assert.equal(words(note[1]), about, "the same note as on the start screen");
  }
});

// BH-005
test("the groceries tile, its panel and the map name the same nearest shop with the same metres", () => {
  for (const id of Object.keys(PLACES)) {
    const flat = flatOf(at(id));
    const tile = /data-id="food"[\s\S]*?<b[^>]*>(\d+) m<\/b><em>(.*?)<\/em>/.exec(cityView(flat));
    const first = /<div><i class="no"[^>]*>\d<\/i><span>(.*?)<\/span><b>(\d+) m<\/b>/.exec(cityPanel(flat, "food"));
    assert.deepEqual([tile[2], tile[1]], [first[1], first[2]], id);
    const marks = showOf("food", {}, PLACES[id]).marks;
    assert.equal(marks[0].small, `${tile[1]} m`, `${id}: the map`);
  }
});

// BH-022
test("a ranking reason wraps instead of being cut, and the map labels are at least 14 px", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const rules = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");
  assert.doesNotMatch(rules(".flat span.s"), /nowrap|ellipsis/);
  for (const selector of [".tag", ".tag small", ".tag.dim"]) for (const [, px] of rules(selector).matchAll(/font-size:([\d.]+)px/g)) assert.ok(+px >= 14, selector);
});
