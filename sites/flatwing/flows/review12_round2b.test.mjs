// Fix round 2 on pull request 12, the screens: what the review of the list, the tiles and the tabs found.
import test from "node:test";
import assert from "node:assert/strict";
import { createState, open, siteSaid } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { readFileSync } from "node:fs";
import { flatView } from "../js/ui/views/flat.js";

const before = (html) => html.slice(0, html.indexOf('class="flats"'));

// BH-025
// BH-314: registering belongs to one flat, so All flats has no registration form, also after a real answer.
test("sample data is no answer: the fresh list has no registration form before the ranking, and a real answer brings none (BH-314)", () => {
  const fresh = createState();
  assert.ok(fresh.flats.every((f) => f.got?.side), "premise: the samples carry a side as sample data");
  assert.doesNotMatch(before(listView(fresh)), /id="group"|data-action="register"|Moving in\?/);
  for (const source of ["site", "message"]) {
    const answered = siteSaid(createState(), "kreuzberg", "pets", { answer: { value: "yes", source, by: "Sample owner", date: "2026-12-24" } });
    assert.doesNotMatch(before(listView(answered)), /id="group"|data-action="register"|Moving in\?/, source);
  }
});

// BH-035
test("the tile the demo presses on Karlshorst keeps its question, and says as its state that the flat does not fit", () => {
  const html = flatView(open(createState(), "karlshorst"));
  const [, look, inside] = /<button class="([^"]*)" data-action="offer"[^>]*>([\s\S]*?)<\/button>/.exec(html);
  assert.match(look, /\bbad\b/);
  assert.equal(/<b>(.*?)<\/b>/.exec(inside)[1], "Really on offer?");
  assert.equal(/<em>(.*?)<\/em>/.exec(inside)[1].replace("&#39;", "'"), "Doesn't fit. 3 odd things");
});

const reasons = (state) => Object.fromEntries([...listView(state).matchAll(/data-id="([^"]+)"><span class="no">.*?<span class="s">(.*?)<\/span>/g)]
  .map(([, id, line]) => [id, line.replace(/^72 m², (Don't pay yet, )?/, "")]));

// BH-025
test("the three sample rows give three different reasons, each on what sets that flat apart", () => {
  // Kreuzberg: 13 minutes against 23 and 28, and 1318 euros against 928 and 700. Marzahn: 700 against 928.
  // changed by the plan of 2026-12-25, part A (D-017): a red flat's line is only its warning
  assert.deepEqual(reasons(createState()), { kreuzberg: "Short commute, high monthly cost", karlshorst: "Don't pay yet", marzahn: "Lowest monthly cost" });
});

// BH-025
test("flats that do not differ keep the reason they share", () => {
  const state = createState();
  const twin = state.flats.find((f) => f.id === "marzahn");
  const same = { ...state, flats: [twin, { ...twin, id: "twin", name: "Twin" }] };
  assert.deepEqual(reasons(same), { marzahn: "Quiet nights, little sun", twin: "Quiet nights, little sun" });
});

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");

// No behavior in BEHAVIORS.md fits: it is a look ("nothing overlaps or cuts off").
// D-031: the flats scroll between All and the plus and fade out at the edge (switcher_cases_test.mjs). No tab is hidden.
test("All paints no cover over the sheet's glass, and no tab is hidden for its sake", () => {
  const all = [...css.matchAll(/\.tabs \.all\{([^}]*)\}/g)].map(([, body]) => body).join(";");
  assert.doesNotMatch(all, /background|box-shadow/);
  assert.doesNotMatch(css, /\.tabs \.all::before/);
  assert.doesNotMatch(css, /\.tabs[^{}]*\{[^}]*visibility:hidden/);
});
