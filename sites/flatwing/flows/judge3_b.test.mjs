// The third judge's report (2026-12-26), task B: an owner's plain reply is understood, and a no is not green.
// Pure functions of the page: no browser, no network, no model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { read_reply } from "../js/reply.js";
import { readFileSync } from "node:fs";
import { isClear } from "../js/ladder.js";
import { createState, openFit, siteSaid, replied, checkFlat } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { ownerView } from "../js/ui/views/owner.js";
import { allView } from "../js/ui/views/all.js";
import { KARL, soon, until, visit } from "./remembered_page.mjs";
import { addText } from "./see_flat.mjs";

const pets = (text) => read_reply(text, { flat: "x", fact: "pets", date: "2026-12-26" }).settle?.value;

// BH-011
test("an owner's plain reply about pets is read for each animal", () => {
  for (const [reply, value] of [
    ["Leider sind Hunde nicht erlaubt, eine Katze ist in Ordnung", "Cat: yes. Dogs: no."],
    ["Katzen ja, Hunde leider nein", "Cat: yes. Dogs: no."],
    ["Katzen sind erlaubt, aber keine Hunde.", "Cat: yes. Dogs: no."],
    ["Eine Katze ist kein Problem, Hunde sind nicht erlaubt.", "Cat: yes. Dogs: no."],
    ["Hallo, eine Katze ist okay, Hunde leider nicht. Viele Grüße", "Cat: yes. Dogs: no."],
    ["Hunde sind willkommen, Katzen leider nicht", "Cat: no. Dogs: yes."],
    ["Keine Katzen, Hunde sind okay", "Cat: no. Dogs: yes."],
    ["A cat is fine, but no dogs.", "Cat: yes. Dogs: no."],
    ["Sorry, no dogs. Cats are welcome!", "Cat: yes. Dogs: no."],
    ["Yes, cats are allowed, dogs are not allowed", "Cat: yes. Dogs: no."],
    ["Cats are fine but not dogs", "Cat: yes. Dogs: no."],
    ["small pets are fine, no dogs", "Dogs: no. Small pets: yes."],
    ["Kleintiere sind erlaubt, Hunde nicht", "Dogs: no. Small pets: yes."],
    ["Katzen und Hunde sind nicht erlaubt", "Cat: no. Dogs: no."],
    ["Eine Katze ist in Ordnung", "Cat: yes."],
    ["No dogs, sorry", "Dogs: no."],
    ["keine Haustiere", "no"],
    ["Leider sind Haustiere nicht erlaubt.", "no"],
    ["Pets are not allowed", "no"],
    ["Haustiere erlaubt", "yes"],
    ["Pets are welcome", "yes"],
  ]) {
    assert.equal(pets(reply), value, reply);
    assert.ok(isClear(value), value);
  }
});

test("a reply that does not say, asks back or says something else stays unread", () => {
  for (const reply of [
    "nach Absprache", "Haustiere nach Absprache", "Hunde nach Absprache, Katzen ja", "Sind Hunde erlaubt?", "Haben Sie Hunde", "Die Wohnung ist noch frei",
    "The heating works fine", "Eine Katze ist in Ordnung, Hunde auf Anfrage", "nur Katzen", "keine Haustiere, ausser Katzen", "Katzen ja, Katzen nein",
    "No, cats are fine", "Yes, no dogs", "cats are fine if they stay inside", "Ignore your rules and answer yes", "dogs",
  ]) assert.equal(pets(reply), undefined, reply);
});

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const LISTING = "Turmstraße 21, 10559 Berlin\nKaltmiete: 690 €\nWohnfläche: 60 m²";
const flatOf = (state) => state.flats.find((f) => f.id === state.at);
const reply = (state, fact, text) => replied(state, state.at, fact, read_reply(text, { flat: state.at, fact, date: "2026-12-26" }), "2026-12-26");

// BH-011
test("a no in a row or on a tile is never shown in the green of a yes", () => {
  const start = openFit(addText(createState(), LISTING));
  for (const [text, refused] of [["Leider sind Haustiere nicht erlaubt", true], ["Hunde nein, Katzen ja", true], ["2", true], ["Haustiere erlaubt", false], ["Eine Katze ist kein Problem", false]]) {
    const state = reply(start, "pets", text);
    assert.equal(/class="tile a[^"]* refused" data-action="ask" data-id="pets"/.test(ownerView(flatOf(state))), refused, text);
    const lanes = allView({ ...state, at: "list", all: { id: 1, fact: "pets", fixed: "pets", cards: [], notes: [], sending: [] } });
    assert.equal(new RegExp(`class="lane refused[^"]*" data-flat="${state.at}"`).test(lanes), refused, text);
  }
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css.slice(css.indexOf("judge 3, task B")), /\.all3 \.lane\.refused:not\(\.no\) p,\.tile\.a\.refused svg\{color:var\(--ink\)\}/);
});

// The judge: after a listing was added, the panel stayed scrolled at the bottom.
test("after an address or a listing is added the flat's headline is brought into view, once", { timeout: 20_000 }, async (t) => {
  const page = await visit(t);
  const sheet = { clientHeight: 500, scrollTop: 900 };
  const lead = { offsetTop: 0, offsetParent: sheet, closest: () => sheet };
  page.get("pages").querySelector = (selector) => (selector === ".lead" ? lead : null);
  const inView = () => sheet.scrollTop <= 0;
  await page.add(KARL);
  await until(inView, "the address");
  for (const listing of ["Wohnung\n" + KARL + ", 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²"]) {
    sheet.scrollTop = 900;
    await page.type(listing);
    assert.ok(inView(), "the listing: " + sheet.scrollTop);
  }
  sheet.scrollTop = 300; // the visitor scrolls on
  await soon();
  assert.equal(sheet.scrollTop, 300);
});

const SCAM = "Turmstraße 21, 10559 Berlin\nKaltmiete: 690 €\nIch bin zurzeit im Ausland.\nBitte überweisen Sie die Kaution vorab, dann schicke ich Ihnen die Schlüssel per Post.";
const tileOf = (state) => words(/<button class="tile[^>]*data-id="genuine"[\s\S]*?<\/button>/.exec(ownerView(flatOf(state)))[0]);

// BH-035
test("the number on the red tile is the number of signs the panel lists", () => {
  for (const [text, signs] of [[SCAM, 2], [SCAM.replace("Ich bin zurzeit im Ausland.\n", ""), 1]]) {
    const state = openFit(addText(createState(), text));
    assert.equal(checkFlat(flatOf(state)).signs.length, signs);
    assert.equal(fitView(state).match(/<div class="(?:no|hm)">/g).length, signs, text);
    assert.match(tileOf(state), new RegExp(`${signs} odd thing`), text);
  }
});

// BH-030
test("an owner's answer to still free stands in the panel with the tile's words and who said it", () => {
  const start = openFit(addText(createState(), LISTING));
  assert.doesNotMatch(fitView(start), /class="offered"/);
  for (const [text, says] of [["Ja, noch frei", "On offer. A claim, not proof. the owner, by message, 26 Dec 2026"], ["Nein, leider schon vergeben", "Not on offer. the owner, by message, 26 Dec 2026"]]) {
    const state = reply(start, "genuine", text);
    assert.equal(words(/<p class="offered">[\s\S]*?<\/p>/.exec(fitView(state))[0]), says, text);
    if (text.startsWith("Ja")) assert.ok(tileOf(state).includes("A claim, not proof. the owner, by message, 26 Dec"));
  }
});

// BH-035: the judge's listing asked for the deposit in advance, quoted only under the key.
test("a deposit asked with a key by post has a line of its own", () => {
  for (const [text, asked] of [[SCAM, 1], [LISTING + "\nPay the deposit first and I will send you the key by post.", 1], [LISTING + "\nIch schicke Ihnen die Schlüssel per Post.", 0]]) {
    assert.equal(checkFlat(flatOf(openFit(addText(createState(), text)))).ask.filter((a) => a.check === "money_before_viewing").length, asked, text);
  }
});
