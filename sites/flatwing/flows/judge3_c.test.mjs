// Judge round 3, task C: no sample that does not work, and plain words on the noise tile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { cityOf, readCase } from "../tests/noise_sun.mjs";
import * as berlin from "../js/berlin.js";
import { addText, createState, found, learned, openPanel } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";

const ROOT = new URL("../../../", import.meta.url);
// The two addresses that the tests and the baked data show with a house and its figures.
const SHOWN = ["Karl-Marx-Allee 90", "Oranienstraße 25"];
const ADDRESS = /[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.-]*(?:[ -]?(?:[Ss]traße|[Ss]trasse|[Ss]tr\.|[Aa]llee|[Pp]latz|[Dd]amm|[Ww]eg|[Uu]fer|[Cc]haussee))\s*\d+/g;

/** Where a site names a sample to a visitor or to another site's agent. */
function named() {
  const files = ["README.md", "docs/TOOLS.md", "sites/flatwing/js/ui/views/start.js"];
  for (const site of readdirSync(new URL("sites/", ROOT))) {
    for (const dir of [`sites/${site}/`, `sites/${site}/public/`]) {
      if (!existsSync(new URL(dir, ROOT))) continue;
      for (const f of readdirSync(new URL(dir, ROOT))) if (/(^agent-(manifest|mcp)\.json|\.network\.json|\.hocon|\.html|^links\.json)$/.test(f)) files.push(dir + f);
    }
  }
  return files;
}

test("every sample address named for visitors or other agents is one that works", () => {
  let seen = 0;
  for (const file of named()) {
    for (const [address] of readFileSync(new URL(file, ROOT), "utf8").matchAll(ADDRESS)) {
      seen++;
      assert.ok(SHOWN.includes(address), `${file} names ${address}`);
    }
  }
  assert.ok(seen >= 8, "the search finds the samples that are there: " + seen);
});

const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", at: [392799.583, 5817935.409], lonLat: [13.42, 52.5], area: "023003" };
const flatWith = (city) => learned(found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]), "added-1", city, false);
const words = (html) => html.replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const button = (state) => /<button class="tile[^"]*" data-action="panel" data-id="night"[^>]*>[\s\S]*?<\/button>/.exec(flatView(state))[0];
const panel = (state) => {
  const html = flatView(openPanel(state, "night"));
  return words(html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows")));
};
const nextDoor = async () => (await berlin.nightNoise(MATCH.at, cityOf(readCase("no_points_next_door"))));

test("a tile with the figures of the house next door says so in plain words, with both sides", { timeout: 20000 }, async () => {
  const noise = await nextDoor(), html = button(flatWith({ noise }));
  assert.equal(words(html), "No figure for this house. Next door: 39 dB at the back, 59 dB at the street");
  assert.match(html, /class="tile door"/);
  assert.match(html, /aria-label="Night noise: No figure for this house\. Next door: 39 dB at the back, 59 dB at the street"/);
  const street = { ...noise, value: { ...noise.value, yard: null } };
  assert.equal(words(button(flatWith({ noise: street }))), "No figure for this house. Next door: 59 dB at the street");
});

test("the noise panel names the city's data in plain words, with its date", { timeout: 20000 }, async () => {
  const noise = await nextDoor();
  const hints = [{ text: "tram tracks in front", why: "a reason to ask", source: "City of Berlin, layer ua_stratlaerm_2022:de_strassen_oberirdischeubahn2022, https://gdi.berlin.de/services/wfs/ua_stratlaerm_2022", date: "2022" }];
  const said = panel(flatWith({ noise, hints }));
  assert.match(said, /The city of Berlin: the city's noise map 2022, traffic, 2022/);
  assert.match(said, /The city of Berlin: the city's noise map 2022, tram tracks, 2022/);
  assert.doesNotMatch(said, /ua_stratlaerm|alkis|layer |https:\/\/gdi/);
  const none = panel(flatWith({ noise: { ...noise, value: null, reason: "no figure here" } }));
  assert.match(none, /No figure: no figure here\. The city of Berlin: the city's noise map 2022, traffic, 2022/);
  assert.doesNotMatch(none, /ua_stratlaerm|alkis/);
});
