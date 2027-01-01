// BH-366 and BH-367: a panel is short, with one number, one picture and one sentence (D-126, D-042).
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, open, openPanel } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";
import { rentPanel } from "../js/ui/views/rent.js";
import { action, words } from "./bh_26_page.mjs";
import { countWords } from "./words.mjs";

const before = JSON.parse(readFileSync(new URL("./fixtures/panels_before.json", import.meta.url), "utf8"));
const IDS = ["money", "rent", "night", "sun", "work", "safety", "food", "kids", "green"];
const SAMPLES = ["kreuzberg", "karlshorst", "marzahn"];
const panelOf = (state, id, panel) => {
  const flat = state.flats.find((f) => f.id === id);
  return panel === "rent" ? rentPanel(openPanel(open(state, id), "rent"), flat) : cityPanel(flat, panel);
};
const panel = (id, which) => panelOf(createState(), id, which);
/** What stands outside every fold. */
const outside = (html) => {
  let left = html;
  for (let last; last !== left; ) (last = left), (left = left.replace(/<details\b(?:(?!<details\b)[\s\S])*?<\/details>/g, " "));
  return left;
};
const heading = (html) => words(/<(header|h2|h3)\b[\s\S]*?<\/\1>/.exec(html)?.[0] ?? "");

test("BH-366 every panel has 50 words at most outside its folds, and loses nothing", () => {
  for (const id of SAMPLES) {
    for (const which of IDS) {
      const html = panel(id, which), name = `${id} ${which}`;
      assert.ok(countWords(html) <= 50, `${name}: ${countWords(html)} words`);
      assert.match(html, /^\s*<div class="pan[^>]*>\s*<(header|h2|h3)\b/, `${name}: starts with its heading`);
      assert.doesNotMatch(html, /<details\b[^>]*\sopen\b/, name);
      const text = words(html);
      for (const line of before[id]?.panels[which] ?? []) {
        if (line.startsWith("<")) continue;
        for (const n of words(line).match(/\d+(?:[.,]\d+)*/g) ?? []) assert.ok(text.includes(n), `${name}: ${n} of "${line}"`);
      }
    }
  }
});

test("BH-367 the panels of rent, night noise, cost, safety and way show what D-042 says", () => {
  // rent: one bar, and the year is asked only where it is missing
  for (const id of SAMPLES) assert.equal(outside(panel(id, "rent")).match(/class="rentbar"/g)?.length, 1, id);
  assert.match(words(outside(panel("karlshorst", "rent"))), /I know the year/);
  assert.doesNotMatch(words(outside(panel("kreuzberg", "rent"))), /I know the year/, "the listing names the year");
  // night: the figure outside, a window control, one Listen button
  const night = outside(panel("kreuzberg", "night"));
  assert.deepEqual([...heading(night).matchAll(/\d+/g)].map(String), ["39", "60"], "both figures while the side is not known");
  assert.deepEqual([...night.matchAll(/data-action="through" data-id="([^"]*)"/g)].map((m) => m[1]).length, 3);
  assert.equal(action(night, "listen").length, 1);
  assert.match(words(night), /traffic only/i);
  // cost: a donut of three amounts, each with where it is from
  const money = words(outside(panel("kreuzberg", "money")));
  assert.match(heading(panel("kreuzberg", "money")), /About 1,318 €/);
  assert.equal(money.match(/from the listing|average/g)?.length, 3, money);
  assert.match(money, /official range|rent check/i, "the rent check is one row below");
  assert.match(outside(panel("kreuzberg", "money")), /donut/);
  const bare = createState();
  const noRent = { ...bare, flats: bare.flats.map((f) => (f.id === "marzahn" ? { ...f, rent: undefined, facts: { ...f.facts, monthly_eur: undefined } } : f)) };
  assert.doesNotMatch(panelOf(noRent, "marzahn", "money"), /donut/);
  // safety: one sentence, three bars, the figure of D-038
  const safety = { kreuzberg: ["More reported crime than average", "2.4×"], karlshorst: ["Less reported crime than average", "0.5×"], marzahn: ["Reported crime is about average", "1.05×"] };
  for (const [id, [says, times]] of Object.entries(safety)) {
    const html = outside(panel(id, "safety")), text = words(html);
    assert.ok(text.includes(says) && text.includes(times) && !/More crime/.test(text), `${id}: ${text}`);
    for (const bar of ["All, close to home", "Break-ins", "Bike theft"]) assert.ok(text.includes(bar), `${id}: ${bar}`);
  }
  // way: total and changes on top, the stations between in a fold
  const way = panel("kreuzberg", "work");
  assert.match(heading(way), /13 min/);
  assert.match(heading(way), /change|direct/i);
  assert.match(words(way), /Moritzplatz/);
  assert.doesNotMatch(words(outside(way)), /Moritzplatz/, "a station between is folded");
});
