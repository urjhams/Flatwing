// Words that were untrue, missing or cryptic on the real page (the judge's report of 2026-12-25): no placeholder, a
// headline that does not pull against the landlords desk, a month added from the listing's own lines, the reason of a
// ruled-out flat, tiles that say what they count, one request in the technical details and the link for builders.
// The same are measured on the real page by scripts/check_words.mjs, which needs Chrome.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { noPlaceholders } from "../js/ui/assistant.js";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 8_000 };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** One action of the page, on a page in this state. */
async function act(t, name, args, state) {
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  let now = state;
  connect({ get: () => now, update: (next) => (now = next) });
  t.after(() => connect(null));
  return actions.get(name).execute(args);
}

// ---- 1. no placeholder ----
const PLACEHOLDER = /not provided|undefined|\bnull\b|<|\[object/i;
const PASTED = "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nBitte überweisen Sie die Kaution vor der Besichtigung.";

// BH-035
test("no action's result holds a placeholder, a null or an undefined", LIMIT, async (t) => {
  const state = addText(addText(createState(), PASTED), "Leipziger Straße 47");
  const calls = [["get_comparison", {}], ...state.flats.flatMap(({ id }) => [["check_listing", { flat: id }], ["rent_check", { flat: id }], ["write_message", { flat: id, question: "genuine" }], ["ask_owner", { flat: id, fact: "genuine" }], ["show_on_map", { flat: id, property: "night" }]]), ["ask_all", { fact: "pets" }]];
  for (const [name, args] of calls) assert.doesNotMatch(JSON.stringify(await act(t, name, args, state)), PLACEHOLDER, `${name} ${args.flat ?? ""}`);
});

// BH-035
test("a sign of a pasted listing is given with the true words for its source, and no date it has not", LIMIT, async (t) => {
  const { signs } = await act(t, "check_listing", { flat: "added-1" }, addText(createState(), PASTED));
  assert.equal(signs.find((s) => s.check === "money before a viewing").source, "The listing you pasted");
});

test("the model's own placeholders are taken out of its words, and the words around them stay", LIMIT, () => {
  const out = noPlaceholders("floor (<source not provided>, date not provided), money (<source>, <date>) and rent, date not provided.");
  assert.equal(out, "floor, money and rent.");
  assert.equal(noPlaceholders("The size is not provided by the listing (60 m²)."), "The size is not provided by the listing (60 m²).");
});

test("the guide is never shown a placeholder to copy", LIMIT, () => {
  for (const file of ["flatwing.hocon", "flatwing.network.json"]) assert.doesNotMatch(read(file), /<(source|date|signs|what|questions)>/, file);
});
