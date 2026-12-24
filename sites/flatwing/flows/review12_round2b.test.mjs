// Fix round 2 on pull request 12, the screens: what the review of the list, the tiles and the tabs found.
import test from "node:test";
import assert from "node:assert/strict";
import { createState, open, siteSaid } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";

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
