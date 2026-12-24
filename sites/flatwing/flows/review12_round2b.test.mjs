// Fix round 2 on pull request 12, the screens: what the review of the list, the tiles and the tabs found.
import test from "node:test";
import assert from "node:assert/strict";
import { createState, open, siteSaid } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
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
