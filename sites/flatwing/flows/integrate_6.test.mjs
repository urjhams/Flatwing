// Where the four fixes for the judge's report of 2026-12-25 met on one page: words that one of them made untrue or that stood
// there twice. The same screens in Chrome: scripts/check_view.mjs, check_words.mjs, check_scene.mjs and check_two_way.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { saidLine } from "../js/who_said.js";
import { read_reply } from "../js/reply.js";
import { createState, open, replied } from "../js/ui/store.js";
import { withGuide } from "../js/ui/views/after.js";
import { cityPanel } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";

const LIMIT = { timeout: 5_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

// BH-025
test("All flats has no one address, so its row to the registration guide names none", LIMIT, () => {
  const list = open(createState(), "list"), flat = open(createState(), "kreuzberg");
  assert.match(words(withGuide(listView(list), list)), /After you have chosen a flat: what you need to register there\. Asks the Ankommen registration guide, a site by another team\./);
  assert.match(words(withGuide(flatView(flat), flat)), /After you have chosen: what you need to register at this address\./);
});
