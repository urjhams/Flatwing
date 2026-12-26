// The fifth review of pull request 32: tests only, for paths of the reply check and the page's lines that no test held.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { flatLines } from "../js/ui/answer_first.js";
import { addText, createState, open, openReply } from "../js/ui/store.js";
import { checkedReply } from "../js/ui/turn.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { visit } from "./remembered_page.mjs";

const LIMIT = { timeout: 8_000 };
const LISTING = "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €\nHaustiere nach Absprache";

/** An added flat with a listing and these city figures. */
function added(city, more = {}) {
  const flat = addText(createState(), LISTING).flats.find((f) => !f.sample);
  return { ...flat, looking: false, asking: false, city, ...more };
}

test("in a choice between flats a wrong sentence of the model stays under the page's line, as an unrelated one does (D-027)", LIMIT, () => {
  const state = open(createState(), "list");
  connect({ get: () => state });
  const text = checkedReply("I do not know how noisy the flats are. Ask for a viewing before you decide.", "Which flat is the quietest?", state);
  assert.match(text, /^This page: /);
  assert.match(text, /I do not know how noisy the flats are\./);
  assert.match(text, /Ask for a viewing before you decide\./);
});

test("night noise without a figure is said to have none, with the city's reason", () => {
  const flat = added({ noise: { value: null, reason: "the address is outside the map" } });
  assert.deepEqual(flatLines(flat, "Is it quiet?"), ["Night noise: no figure. Reason: the address is outside the map."]);
});

test("the sun without a figure is said to have none, with its reason", () => {
  const lines = flatLines(added({}), "Does it get sun?");
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.match(lines[0], /^Sun: no figure\. Reason: .+\.$/);
});

test("a month the listing leaves open is said to have no figure", () => {
  const flat = { ...added({}), text: "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin", rent: undefined, size: undefined, fix: undefined };
  assert.deepEqual(flatLines(flat, "What does it cost a month?"), ["Monthly cost: no figure. The listing leaves it open."]);
});

test("a pets answer the listing gave is told as the listing's words, not as somebody's answer", () => {
  const flat = added({}, { got: { pets: { value: "yes", source: "listing", date: "2026-12-26" } } });
  const [first] = flatLines(flat, "Can I bring my cat?");
  assert.equal(first, "The listing leaves pets open: by arrangement. That is a question to ask, not a yes.");
});

test("the sun of a ground floor flat is said to be for the ground floor", () => {
  const state = addText(createState(), LISTING.replace("Haustiere", "Erdgeschoss\nHaustiere"));
  const flat = state.flats.find((f) => !f.sample);
  const HOUSE = { value: { floors: 5, ground: { centre: [6, 6], outline: [[0, 0], [12, 0], [12, 12], [0, 12]], floors: 5, street: [0, 1], around: [] } }, source: "ALKIS", date: "2026-12-26" };
  const lines = flatLines({ ...flat, looking: false, asking: false, address: { label: "Karl-Marx-Allee 90", at: [13.43, 52.52] }, city: { house: HOUSE, ring: { value: [] } } }, "Does it get sun?");
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.match(lines[0], /^Sun on 21 March: .*, for the ground floor\b/);
});

test("a flat that is only an address gets no lines of the page under a question from the box", { timeout: 20_000 }, async (t) => {
  const page = await visit(t);
  await page.add("Karl-Marx-Allee 90");
  await page.type("Can I bring my cat?");
  assert.notEqual(page.state().at, "list");
  assert.doesNotMatch(page.get("ai-answer").children.map((one) => one.innerHTML).join(""), /This page:/);
});

test("a long reply that Flatwing could not read says that its box scrolls", () => {
  const reply = "Viele Grüße aus dem Haus. ".repeat(15);
  const state = { ...openReply(createState(), "marzahn", "pets"), heard: { flat: "marzahn", fact: "pets", reply, value: null, words: reply, date: "2026-12-26", offer: true } };
  const html = ladderView(state, state.flats.find((f) => f.id === "marzahn"));
  assert.match(html, /could not read this reply itself\.<\/p><p>The reply is long\. Scroll inside the box to read all of it\.<\/p><p class="src whole"/);
});
