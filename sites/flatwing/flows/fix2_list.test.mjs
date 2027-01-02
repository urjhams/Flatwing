// All flats and the question ladder, second review round: why a row stands where it does, one amber action at
// a time, and the example of the box for all flats.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addText, createState, listingNumber, open, openAsk, partnerSaid, replied, setWeight } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { listView } from "../js/ui/views/list.js";
import { allView } from "../js/ui/views/all.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";
import { flatView } from "../js/ui/views/flat.js";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const subline = (state, id) => words(new RegExp(`<button class="flat[^"]*" data-action="open" data-id="${id}">.*?<span class="s">(.*?)</span>`, "s").exec(listView(state))[1]);
const list = (state = createState()) => open(state, "list");

// BH-025
test("BH-025: each row says in one line why the flat stands there, from the demands and the figures there are", () => {
  const state = list();
  assert.equal(subline(state, "kreuzberg"), "72 m², Short commute, high monthly cost");
  assert.equal(subline(state, "marzahn"), "72 m², Lowest monthly cost");
  // changed by the plan of 2026-12-25, part A (D-017): a red flat gets no praise, only its warning
  assert.equal(subline(state, "karlshorst"), "72 m², Don't pay yet");
});

test("BH-025: the line follows the demands the visitor chose", () => {
  const bikes = list(setWeight(setWeight(setWeight(createState(), "commute", 0), "cost", 0), "bike", 1));
  assert.equal(subline(bikes, "marzahn"), "72 m², Few bike thefts");
  assert.equal(subline(bikes, "kreuzberg"), "72 m², Many bike thefts");
  const none = list(setWeight(setWeight(createState(), "commute", 0), "cost", 0));
  assert.equal(subline(none, "marzahn"), "72 m², Bedroom side unknown");
});

test("BH-042: a flat its company does not know says so in its row", () => {
  const state = list(partnerSaid(createState(), "genuine", [], [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-22" }]));
  assert.match(subline(state, "karlshorst"), /Lindenhof Homes says: not ours/);
});

test("BH-004: an added flat without any figure makes no claim about its place", () => {
  const state = list(addText(createState(), "Turmstraße 21, 10559 Berlin"));
  assert.equal(subline(state, "added-1"), "");
});

const OWNER = { name: "Lindenhof Homes", source: "demo company", date: "2026-12-22" };
const asked = (card = {}, state = createState(), id = "kreuzberg") => {
  const at = openAsk(open(state, id), { fact: "pets", ...card });
  return ladderView(at, at.flats.find((f) => f.id === id));
};
const amber = (html) => [...html.matchAll(/<button class="big a"[^>]*>(.*?)<\/button>/g)].map((m) => words(m[1]));
const open_ = (html) => html.replace(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>.*?<\/summary>.*?<\/details>/gs, "");

// BH-009
waiting("BH-009: with a site to ask, Send it is the one amber action, the other ways are folded and no message stands there (BH-274)", () => {
  const html = asked({ consent: { sentence: "Flat WS-101: Are pets allowed?" }, owner: OWNER });
  assert.deepEqual(amber(html), ["Send it"]);
  assert.ok(!html.includes('data-action="code"'), "no code field where there is a site to ask");
  assert.ok(html.includes('data-action="read"'), "the reply is still on the page");
  assert.ok(!open_(html).includes('data-action="read"'), "the reply is folded");
  const summaries = [...html.matchAll(/<summary[^>]*>(.*?)<\/summary>/g)].map((m) => words(m[1]));
  assert.deepEqual(summaries, ["Paste the reply here"]);
  noMessage(html);
});

// BH-010
waiting("BH-010: with no site there is no copy action, the question stands to check at the viewing and the place for the reply stands open", () => {
  for (const card of [{}, { consent: { sentence: "x" }, owner: OWNER, declined: true }]) {
    const html = asked(card);
    noMessage(html);
    assert.match(open_(html), /<textarea\b[^>]*id="reply"/, "the place for the reply stands open");
    const at = openAsk(open(createState(), "kreuzberg"), { fact: "pets", ...card });
    atViewing(flatView(at), /pets|cat|dog/i);
  }
});

// BH-029
test("BH-029: a typed code shows its consent open, with its Send it as the one amber action", () => {
  const html = asked({ code: "FW-7K2M", consent: { sentence: "x" }, owner: OWNER });
  assert.deepEqual(amber(html), ["Send it"]);
  assert.ok(open_(html).includes('data-action="card-send"'));
  assert.ok(!open_(html).includes('data-action="copy"'));
});

test("BH-029: what the page says about a code, or a listing number just typed, opens the code's fold", () => {
  assert.ok(open_(asked({ said: "A code looks like FW-7K2M. Nothing was sent." })).includes('data-action="code"'));
  const added = addText(createState(), "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €\n50 m²");
  assert.ok(!open_(asked({}, added, "added-1")).includes('data-action="adno"'), "folded at first");
  assert.ok(open_(asked({}, listingNumber(added, "added-1", "12345678"), "added-1")).includes('data-action="code"'));
});

// BH-012
test("BH-012: once a reply was read for the question, the place for the reply stays open", () => {
  const state = replied(createState(), "kreuzberg", "pets", { settle: null, signs: [], ask: [{}], quote: "Rufen Sie mich an" }, "2026-12-23");
  assert.ok(open_(asked({}, state)).includes('data-action="read"'));
});

test("BH-026: the one box on All flats reads as an invitation, not as a typed question", () => {
  const placeholder = /state\.at === "list" \? "([^"]+)"/.exec(readFileSync(new URL("../js/ui/dom.js", import.meta.url), "utf8"))[1];
  assert.equal(placeholder, "Ask about all flats");
});
