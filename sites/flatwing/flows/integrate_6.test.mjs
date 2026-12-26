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

test("an answer by message says once that it came by message, also in the row of a ruled-out flat", LIMIT, () => {
  const message = { source: "message", label: "by message, not checked", by: "the owner, by message", date: "2026-12-25" };
  assert.equal(saidLine(message), "An owner: by message, not checked, 25 Dec 2026");
  assert.equal(saidLine({ ...message, by: "Ms Weber" }), "An owner: by message, not checked, Ms Weber, 25 Dec 2026", "a name is no repetition");
  const state = createState(), flat = state.flats.find((f) => f.id === "marzahn");
  const read = read_reply("Die Heizung läuft nicht.", { flat: "marzahn", fact: "heating", date: "2026-12-25", company: flat.company });
  const row = words(listView(replied(state, "marzahn", "heating", read, "2026-12-25")));
  assert.match(row, /Ruled out\. Heating: no\. An owner: by message, not checked, 25 Dec 2026/);
});

test("a month without a figure names every way to one, also the listing's own service charges and heating", LIMIT, () => {
  const flat = { id: "added-1", name: "An address", open: [], facts: {}, city: {}, got: {} };
  assert.match(words(cityPanel(flat, "money")), /No figure: it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing\./);
});

test("the hours of sun stay on one line, their unit with them", LIMIT, () => {
  assert.match(readFileSync(new URL("../styles/page.css", import.meta.url), "utf8"), /\.hours tbody td\{white-space:nowrap\}\.hours td small\{white-space:normal\}/);
});
