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
import { addText, createState, onDesk, openFit } from "../js/ui/store.js";
import { directory } from "../js/directory.js";
import { fitView } from "../js/ui/views/fit.js";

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

// ---- 2. one message on one card ----
const OFFER = "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nAnbieter: degewo\nKontakt: vermietung@degewo-berlin.net";
const ADDRESS = "vermietung@degewo-berlin.net";
const answerOf = (answer) => ({ answer, sentence: "A sentence of the desk.", sources: [], contact_pages: [] });
const asked = (answer) => {
  const state = openFit(addText(createState(), OFFER), "added-1");
  return onDesk(state, { flat: "added-1", company: "degewo", value: ADDRESS, reply: answerOf(answer) });
};
const headline = (state) => /<\/header>\s*<p class="(?:say|stop)"><b>(.*?)<\/b>/s.exec(fitView(state))[1].replace("&#39;", "'");

test("where the desk gives a reason to ask, the headline says it and no good sign stands beside it", LIMIT, () => {
  const card = fitView(asked("not_listed"));
  assert.equal(headline(asked("not_listed")), "One thing to ask about: the contact address is not on the company's pages that the desk read.");
  assert.doesNotMatch(card, /good sign|fake|fraud/i);
  assert.equal(headline(asked("another_company")), "One thing to ask about: the desk says the contact address belongs to another company.");
  assert.doesNotMatch(fitView(asked("official")), /One thing to ask about/);
});

test("the desk's answer stays a reason to ask: it is no sign, turns nothing red, and check_listing says the same words", LIMIT, async (t) => {
  const state = asked("not_listed");
  const out = await act(t, "check_listing", { flat: "added-1" }, state);
  assert.match(out.headline, /^One thing to ask about: /);
  assert.equal(out.level, "none");
  assert.deepEqual(out.signs, []);
});

test("a hard sign keeps its red headline whatever the desk says", LIMIT, () => {
  const state = openFit(addText(createState(), `${OFFER}\nBitte überweisen Sie die Kaution vor der Besichtigung.`), "added-1");
  assert.match(fitView(onDesk(state, { flat: "added-1", company: "degewo", value: ADDRESS, reply: answerOf("not_listed") })), /class="stop"><b>Don&#39;t pay|class="stop"><b>Don't pay/);
});

test("the answer the assistant got from the desk changes the headline of that flat too", LIMIT, async (t) => {
  const { approve } = await import("../agents/page_link.js");
  directory.lines = [{ kind: "desk", name: "Flatwing landlords desk", domain: "landlords-desk.pages.dev", agent: true }];
  t.after(() => (directory.lines = null));
  let state = openFit(addText(createState(), OFFER), "added-1");
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: (next) => (state = next), desk: async () => ({ reply: answerOf("not_listed") }) });
  t.after(() => connect(null));
  approve("check_landlord_contact", { company: "degewo", value: ADDRESS }, [{}]);
  await actions.get("check_landlord_contact").execute({ company: "degewo", value: ADDRESS });
  assert.match(fitView(state), /One thing to ask about/);
});
