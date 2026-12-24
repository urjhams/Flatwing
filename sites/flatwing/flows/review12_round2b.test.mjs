// Fix round 2 on pull request 12, the screens: what the review of the list, the tiles and the tabs found.
import test from "node:test";
import assert from "node:assert/strict";
import { createState, open, siteSaid } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { readFileSync } from "node:fs";
import { flatView } from "../js/ui/views/flat.js";

const before = (html) => html.slice(0, html.indexOf('class="flats"'));

// BH-025
test("sample data is no answer: the fresh list has no registration form before the ranking, a real answer brings it", () => {
  const fresh = createState();
  assert.ok(fresh.flats.every((f) => f.got?.side), "premise: the samples carry a side as sample data");
  assert.doesNotMatch(before(listView(fresh)), /id="group"|data-action="register"|Moving in\?/);
  for (const source of ["site", "message"]) {
    const answered = siteSaid(createState(), "kreuzberg", "pets", { answer: { value: "yes", source, by: "Sample owner", date: "2026-12-24" } });
    assert.match(before(listView(answered)), /id="group"/, source);
  }
});

// BH-035
test("the tile the demo presses on Karlshorst keeps its question, and says as its state that the flat does not fit", () => {
  const html = flatView(open(createState(), "karlshorst"));
  const [, look, inside] = /<button class="([^"]*)" data-action="offer"[^>]*>([\s\S]*?)<\/button>/.exec(html);
  assert.match(look, /\bbad\b/);
  assert.equal(/<b>(.*?)<\/b>/.exec(inside)[1], "Really on offer?");
  assert.equal(/<em>(.*?)<\/em>/.exec(inside)[1].replace("&#39;", "'"), "Doesn't fit. 2 odd things");
});

const reasons = (state) => Object.fromEntries([...listView(state).matchAll(/data-id="([^"]+)"><span class="no">.*?<span class="s">(.*?)<\/span>/g)]
  .map(([, id, line]) => [id, line.replace(/^72 m², (Don't pay yet, )?/, "")]));

// BH-025
test("the three sample rows give three different reasons, each on what sets that flat apart", () => {
  // Kreuzberg: 13 minutes against 23 and 28, and 1318 euros against 928 and 700. Marzahn: 700 against 928.
  assert.deepEqual(reasons(createState()), { kreuzberg: "Short commute, high monthly cost", karlshorst: "Low monthly cost", marzahn: "Lowest monthly cost" });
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
test("a tab that scrolls under All fades out before it, and at rest the fade touches no tab", () => {
  const all = /\.tabs \.all\{(position:sticky;[^}]*)\}/.exec(css)[1];
  const edge = /\.tabs \.all::before\{([^}]*)\}/.exec(css)[1];
  const fade = Number(/right:-(\d+)px/.exec(edge)[1]);
  assert.ok(fade >= 24, "wide enough to fade a letter or a number");
  assert.match(edge, new RegExp(`linear-gradient\\(90deg,var\\(--sheet\\)[^)]*,transparent\\) right/${fade}px 100% no-repeat`));
  assert.match(edge, /pointer-events:none/, "a tap on the fade goes to the tab, not to All");
  const gap = Number(/\.tabs\{[^}]*gap:(\d+)px/.exec(css)[1]);
  assert.ok(Number(/margin-right:(\d+)px/.exec(all)[1]) + gap >= fade, "the first tab starts after the fade");
});
