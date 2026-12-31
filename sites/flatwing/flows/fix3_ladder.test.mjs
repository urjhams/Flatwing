// Fix round 3 of the product page: a card code on a listing without a number, one row per flat for the question
// to all flats, and the order of the reason line in the ranking.
import test from "node:test";
import assert from "node:assert/strict";
import { addText, createState, listingNumber, onAll, open, openAsk, partnerSaid } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { listView } from "../js/ui/views/list.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
const NEEDED = "The number of the listing is needed for the card FW-7K2M.";
const bare = () => addText(createState(), "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €\n50 m²\nCode: FW-7K2M");
const ladder = (state) => {
  const at = openAsk(open(state, "added-1"), { fact: "side", code: "FW-7K2M" });
  return ladderView(at, at.flats.find((f) => f.id === "added-1"));
};

// BH-029, BH-032
test("BH-029: a code on a listing without a number asks for the number first and offers nothing to send", () => {
  const html = ladder(bare());
  assert.doesNotMatch(html, /card-send/);
  assert.doesNotMatch(words(html), /undefined|Open the answer card/);
  assert.match(html, /<details open>[\s\S]*<input id="adno"/);
  assert.ok(words(html).includes(NEEDED), words(html));
});

// BH-029
test("BH-029: once the number is given, the consent for the kept code appears", () => {
  const given = listingNumber(openAsk(open(bare(), "added-1"), { fact: "side", code: "FW-7K2M" }), "added-1", "160384221");
  const html = ladderView(given, given.flats.find((f) => f.id === "added-1"));
  assert.match(words(html), /FW-7K2M, listing 160384221/);
  assert.match(html, /data-action="card-send"/);
  assert.ok(!words(html).includes(NEEDED));
});

const CARD = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101", "WS-102"], sentence: "Flats WS-101, WS-102: Are pets allowed?" };
const all = (more, state = createState()) => allView(onAll(open(state, "list"), { fact: "pets", fixed: true, cards: [CARD], notes: [], ...more }));
const rows = (html) => Object.fromEntries([...html.matchAll(/<section class="lane[^"]*" data-flat="([^"]+)">([\s\S]*?)<\/section>/g)].map((m) => [m[1], words(m[2])]));

// BH-026, BH-031
waiting("BH-026: the question to all flats shows one row per flat with its name and what happens to it", () => {
  const got = rows(all({}));
  assert.deepEqual(Object.keys(got), ["kreuzberg", "karlshorst", "marzahn"]);
  assert.match(got.kreuzberg, /Kreuzberg.*Lindenhof Homes has an agent$/);
  assert.match(got.karlshorst, /Karlshorst.*Lindenhof Homes has an agent$/);
  assert.match(got.marzahn, /Marzahn/);
  assert.doesNotMatch(got.marzahn, /By message|message to copy|gets a message/i);
});

waiting("BH-026: above the consent cards one line says how many flats are asked where", () => {
  const html = all({});
  const line = "If you agree, 2 flats are asked at Lindenhof Homes.";
  assert.ok(words(html).includes(line), words(html));
  assert.doesNotMatch(words(html), /message to copy/i);
  assert.ok(html.indexOf("If you agree") < html.indexOf('data-action="all-send"'));
  assert.ok(!words(all({ cards: [] })).includes("If you agree"), "no card, no line");
});

test("BH-026: a row says it is being asked, and why a flat cannot be asked", () => {
  assert.match(rows(all({ sending: CARD.domain })).kreuzberg, /Being asked with flat number WS-101/);
  assert.match(rows(all({ fact: "Is there a lift?", fixed: false, cards: [] })).kreuzberg, /Sites answer only the offered questions/);
  const added = addText(createState(), "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €\n50 m²");
  assert.match(rows(all({}, added))["added-1"], /no flat number/);
});

// BH-026, BH-042
test("BH-026: an answer and an unknown flat are shown in that flat's row", () => {
  const state = partnerSaid(createState(), "pets",
    [{ flat: "kreuzberg", value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-20" }],
    [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-20" }]);
  const got = rows(all({ cards: [] }, state));
  assert.match(got.kreuzberg, /yes|allowed/i);
  assert.match(got.kreuzberg, /20 Dec 2026/);
  assert.match(got.karlshorst, /Lindenhof Homes does not know this flat/);
});

// BH-025
test("BH-025: a ranking row gives the size first and the most important reason second", () => {
  const state = open(createState(), "list");
  const line = words(/data-id="karlshorst">.*?<span class="s">(.*?)<\/span>/s.exec(listView(state))[1]);
  // changed by the plan of 2026-12-25, part A (D-017): a red flat gets no praise, only its warning
  assert.equal(line, "72 m², Don't pay yet");
});
