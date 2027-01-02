// Lane "L-folds", part "folds": views/city.js is split into views/panels/{night,way,safety,money,sun,near}.js "with NO
// change of behaviour". fixtures/panels_before.json holds what a visitor reads in every panel and figure of the three
// samples and of added flats, recorded from the code before the split (RECORD_PANELS=1 node --test <this file>).
// Compared: words, buttons and links with their actions and names, in order. Not class or style: part "parts" changes those.
// A later lane that changes a panel's words on purpose takes that panel out of this test.
// The first test is green before and after. The last two are RED until the panel files and their style sheets exist.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addText, createState, found, learned, setFloor } from "../js/ui/store.js";
import { cityPanel, costParts, tileWords } from "../js/ui/views/city.js";

const at = (path) => new URL(path, import.meta.url);
const IDS = ["night", "sun", "work", "safety", "food", "kids", "green", "money"];
const record = JSON.parse(readFileSync(at("./fixtures/recorded_address.json"), "utf8"));
const DAY = "2026-12-22";
// invented listing
const LISTING = "Anbieter: degewo\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme";

/** Every flat the panels are read for, by a name. */
function flats() {
  const of = (state, id) => state.flats.find((f) => f.id === id);
  const start = createState();
  const all = Object.fromEntries(["kreuzberg", "karlshorst", "marzahn"].map((id) => [id, of(start, id)]));
  let state = addText(start, record.address.label.split(",")[0]);
  const id = state.waiting;
  state = found(state, id, [record.address]);
  all.looking = of(state, id);
  state = learned(state, id, record.facts, false, DAY);
  all.address = of(state, id);
  all.nothing = of(learned(state, id, {}, false, DAY), id);
  state = addText(state, LISTING, { attach: id });
  all.listing = of(state, id);
  all.floor = of(setFloor(state, id, 1), id);
  const bare = addText(start, "Kaltmiete: 300 €\nWohnfläche: 60 m²");
  all.bare = bare.flats.at(-1);
  return all;
}

/** What a visitor reads and can press, one entry for each word run or control, in the order of the page. */
const reading = (html) => String(html).replace(/<svg\b[\s\S]*?<\/svg>/g, "")
  .replace(/<(\/?)([a-z0-9]+)\b([^>]*)>/gi, (_, end, tag, attrs) => {
    const kept = end ? [] : [...attrs.matchAll(/\s((?:data-[a-z]+|aria-[a-z]+|href|role|id|value|placeholder|inputmode))="([^"]*)"/g)].map(([, name, value]) => name + "=" + value);
    return /^(button|a|input|select|textarea|summary|details|h4|th|td)$/i.test(tag) || kept.length ? "\n<" + end + tag + (kept.length ? " " + kept.join(" ") : "") + ">\n" : "\n";
  })
  .split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);

function readAll() {
  return Object.fromEntries(Object.entries(flats()).map(([name, flat]) => [name, {
    panels: Object.fromEntries(IDS.map((id) => [id, reading(cityPanel(flat, id))])),
    figures: Object.fromEntries(IDS.map((id) => [id, tileWords(flat, id)])),
    cost: flat.facts.monthly_eur ? costParts(flat) : null,
  }]));
}

// The panels became short on purpose (BH-366): their record is the one of the short panels. bh_366 keeps the older one.
const BEFORE = at("./fixtures/panels_short.json");
if (process.env.RECORD_PANELS) writeFileSync(BEFORE, JSON.stringify(readAll(), null, 1) + "\n");

test("every panel and figure of the samples and of added flats reads as before the split", () => {
  const before = JSON.parse(readFileSync(BEFORE, "utf8")), now = JSON.parse(JSON.stringify(readAll()));
  assert.deepEqual(Object.keys(now), Object.keys(before));
  for (const [name, flat] of Object.entries(before)) {
    for (const id of IDS) {
      assert.deepEqual(now[name].panels[id], flat.panels[id], name + ", panel " + id);
      assert.deepEqual(now[name].figures[id], flat.figures[id], name + ", figure " + id);
    }
    assert.deepEqual(now[name].cost, flat.cost, name + ", cost parts");
  }
});

test("the panels stand in files of their own", () => {
  for (const name of ["night", "way", "safety", "money", "sun", "near"]) assert.ok(existsSync(at("../js/ui/views/panels/" + name + ".js")), "views/panels/" + name + ".js");
});

test("the panels' style rules stand in files of their own, linked after page.css", () => {
  const index = readFileSync(at("../index.html"), "utf8"), page = readFileSync(at("../styles/page.css"), "utf8");
  const sheets = ["rent", "night", "safety", "money", "way", "near", "scam"].map((name) => {
    const path = "styles/" + name + ".css";
    assert.ok(existsSync(at("../" + path)), path);
    assert.ok(index.indexOf('href="' + path + '"') > index.indexOf('href="styles/page.css"'), path + " is linked after page.css");
    return readFileSync(at("../" + path), "utf8");
  }).join("\n");
  for (const rule of [".rentbar", ".saf ", ".trip ", ".side .wall"]) {
    assert.ok(!page.includes(rule), rule + " left page.css");
    assert.ok(sheets.includes(rule), rule + " stands in a panel's sheet");
  }
});
