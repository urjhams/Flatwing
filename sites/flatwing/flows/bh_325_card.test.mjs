// BH-325 and BH-329: the card that asks an owner is short and says nothing that is not true.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, open, openAsk } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { day } from "../js/ui/views/html.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, asText, TAG, words } from "./bh_26_page.mjs";
import { element } from "./owner_page.mjs";

const cardView = async () => (await import("../js/ui/views/consent_card.js")).consentCardView;
const LINES = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const listSites = (more = []) => (directory.lines = readDirectory([...LINES, ...more]).lines);
const LINDENHOF = { name: "Lindenhof Homes", domain: "lindenhof.example" };
const ANKOMMEN = { name: "Ankommen registration guide", domain: "ankommen-registration.pages.dev" };
const CLAIM = { quote: "Erbaut: 1925", kind: "year built", data: "The city's count has no house of 1925 in this block.", source: "Umweltatlas Berlin", date: "2015-12-31" };
const F2 = { to: LINDENHOF, sends: { domain: "lindenhof.example", ref: "WS-101", question: "I have a dog, do they accept it?" } };
const F3 = { to: LINDENHOF, sends: { ref: "WS-101", claim: CLAIM } };
const F5 = { to: LINDENHOF, sends: { domain: "lindenhof.example", ref: "WS-101", question: "Will the owner sign the Wohnungsgeberbestätigung?" } };
const GONE = /Only the flat number|Nothing is sent before you agree|A code from the chat|make an answer card|data-action="code"|data-action="copy"|<textarea/;

test("BH-325 the card that asks an owner shows only its six parts", async () => {
  listSites();
  const consentCardView = await cardView();
  for (const card of [F2, F3, F5]) {
    const html = consentCardView(card);
    const order = [/<h3\b/, /class="who"/, /class="[^"]*\bsent\b/, /class="exact"/, /data-action="consent-yes"/, /data-action="consent-no"/, /<details\b/].map((part) => html.search(part));
    assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `in order: ${order}`);
    assert.equal(words(element(html, /<h3\b/)), card === F3 ? "Ask the owner which is right?" : "Ask the owner's agent?");
    assert.equal(words(element(html, /<p\b[^>]*class="who"/)), "Lindenhof Homes, the owner. Its own agent answers.");
    assert.equal(words(element(html, /<p\b[^>]*class="site"/)), "lindenhof.example, a demo company");
    assert.equal(html.match(/class="[^"]*\bsent\b/g).length, 1);
    const sent = words(element(html, /<\w+\b[^>]*class="[^"]*\bsent\b/));
    for (const [key, value] of Object.entries(card.sends)) {
      if (key === "domain") continue;
      const parts = key === "claim" ? [value.quote, value.data, value.source] : [value];
      for (const part of parts) assert.ok(sent.includes(part), part);
      if (key === "claim") assert.ok(sent.includes(value.date) || sent.includes(day(value.date)), "the date");
    }
    assert.equal(words(element(html, /<p\b[^>]*class="exact"/)), "Exactly this is sent.");
    assert.deepEqual([action(html, "consent-yes"), action(html, "consent-no")].map((found) => found.map((b) => b.text)), [["Send it"], ["Do not send"]]);
    assert.equal(html.match(/<details\b/g).length, 1);
    const fold = element(html, /<details\b/);
    assert.doesNotMatch(fold.slice(0, fold.indexOf(">")), /\sopen\b/);
    assert.equal(words(element(fold, /<summary\b/)), "Details");
    for (const part of ["lindenhof-2zx.pages.dev", "Flatwing (our own site)", "23 Dec 2026"]) assert.ok(words(fold).includes(part), part);
    assert.doesNotMatch(html, GONE);
  }
  asText(consentCardView({ ...F2, sends: { ...F2.sends, question: TAG } }), "a question");

  listSites([{ name: "Birkenhain Wohnen", kind: "landlord", domain: "birkenhain.example", page: "https://birkenhain.example/birkenhain", source: "invented", checked_by: "a test", date: "2026-12-23" }]);
  const other = consentCardView({ to: { name: "Birkenhain Wohnen", domain: "birkenhain.example" }, sends: { ...F2.sends, domain: "birkenhain.example" } });
  assert.equal(words(element(other, /<p\b[^>]*class="who"/)), "Birkenhain Wohnen, the owner. Its own agent answers.");
  assert.equal(words(element(other, /<p\b[^>]*class="site"/)), "birkenhain.example");
  listSites();

  const at = openAsk(open(createState(), "kreuzberg"), { fact: "pets", consent: { sentence: "Flat WS-101: Are pets allowed?" }, owner: { name: "Lindenhof Homes", source: "demo company", date: "2026-12-22" } });
  const panel = ladderView(at, at.flats.find((f) => f.id === "kreuzberg"));
  assert.ok(panel, "premise: the panel of an open question");
  assert.doesNotMatch(panel, /A code from the chat|make an answer card/);
});

test("BH-325 the card's own words are 24 at most", async () => {
  listSites();
  const consentCardView = await cardView();
  const own = (card) => {
    const html = consentCardView(card);
    const from = html.lastIndexOf("<", html.search(/class="[^"]*\bsent\b/)), to = html.lastIndexOf("<", html.search(/class="exact"/));
    assert.ok(from >= 0 && to > from, "the box, then the line under it");
    const rest = (html.slice(0, from) + html.slice(to)).replace(/<button\b[\s\S]*?<\/button>/g, " ").replace(/<details\b[\s\S]*?<\/details>/g, " ");
    return words(rest).split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  };
  assert.deepEqual([F2, F3, F5].map(own), [21, 23, 21]);
  for (const sends of [{ group: "non_eu", activity: "other" }, { request: "My landlord does not give me the paper." }]) {
    const card = { to: ANKOMMEN, sends };
    assert.equal(words(element(consentCardView(card), /<h3\b/)), "Ask the Ankommen registration guide?");
    assert.ok(own(card) <= 24, JSON.stringify(sends));
  }
});

test("BH-329 a card that sends a question does not say that only the flat number is sent", async () => {
  listSites();
  const consentCardView = await cardView();
  const reply = { to: LINDENHOF, sends: { ...F2.sends, reply: "It is small." } };
  for (const card of [F2, F3, reply]) {
    const html = consentCardView(card);
    assert.ok(words(html).includes("Exactly this is sent."));
    assert.doesNotMatch(words(html), /Only the flat number/);
  }
});
