// The lows left open by the review rounds of pull request 32: what a question is about, and what the page says to it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { betweenLines, claimsAction, topicsOf, wishIn, wishLines, without } from "../js/ui/answer_first.js";
import { checkedReply } from "../js/ui/turn.js";
import { addText, createState, open } from "../js/ui/store.js";

const LIMIT = { timeout: 10000 };
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;

const samples = () => open(createState(), "list");

test("only a way to work or to the centre is about the commute", LIMIT, () => {
  for (const question of ["How do I get to the viewing?", "What is the way to the bedroom?"]) assert.deepEqual(topicsOf(question), [], question);
  for (const question of ["How do I get to the office?", "How do I get to work?", "Is the way to the centre long?", "How long is the way to town?"]) assert.deepEqual(topicsOf(question), ["commute"], question);
});
test("a street's name is no question about the sun", LIMIT, () => {
  for (const question of ["Is Sonnenallee 100 a good flat?", "Tell me about Sonnenburger Straße 5", "Is Sonnenstraße 3 near a park?"]) assert.ok(!topicsOf(question).includes("sun"), question);
  for (const question of ["Hat die Wohnung Sonne?", "Ist sie sonnig?", "Wie viele Sonnenstunden?", "Kommen Sonnenstrahlen ins Zimmer?", "Is it on Sonnenallee and sunny?"]) assert.ok(topicsOf(question).includes("sun"), question);
});
test("for the fairest rent the page gives each flat's rent check, not the lowest cost", LIMIT, () => {
  const question = "Which flat has the fairest rent?", state = samples();
  assert.equal(wishIn(question), undefined);
  for (const cost of ["Which flat has the lowest rent?", "Which flat has a fairly low rent?"]) assert.equal(wishIn(cost), "cost", cost);
  for (const same of ["Which rent is overpriced?", "For which flat am I overpaying rent?", "Which rent is best by the Mietspiegel?", "Which flat is best by the Mietspiegel?", "Welche Wohnung hat eine Miete zu fairem Preis?"]) {
    assert.equal(wishIn(same), undefined, same);
    assert.deepEqual(betweenLines(state, same), betweenLines(state, question), same);
  }
  const lines = betweenLines(state, question);
  assert.deepEqual(lines, [
    "Kreuzberg: The asked rent is 241 to 504 € a month above the top of the official range.",
    "Marzahn: The asked rent is inside the official range.",
    "Source: our calculation from Berliner Mietspiegel 2026, data of 1 September 2025. A reason to ask, never a verdict.",
  ]);
  const text = checkedReply("Marzahn has the fairest rent.", question, state);
  assert.match(text, /This page: Marzahn: The asked rent is inside the official range\./);
  assert.doesNotMatch(text, /low monthly cost/);
  // Where the model puts a flat with a hard sign forward, the page's ranking has the rent checks too.
  const replaced = checkedReply("I would pick Karlshorst, its rent is the fairest.", question, state);
  assert.match(replaced, REPLACED);
  assert.match(replaced, /Marzahn: The asked rent is inside the official range\./);
});
test("a flat whose rent is not checked yet says so, and names no source", LIMIT, () => {
  const state = open(addText(createState(), "2 Zimmer\nTorstraße 5, 10119 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²"), "list");
  assert.deepEqual(betweenLines(state, "Which rent is fair?"), [`${state.flats.find((f) => !f.sample).name}: rent check: looking it up.`]);
});
test("a claim goes with the name behind Mr. or Frau Dr.", LIMIT, () => {
  assert.equal(without("I have sent a message to Mr. Schmidt. It is quiet.", claimsAction), "It is quiet.");
  assert.equal(without("I have asked Dr. Weber. It is quiet.", claimsAction), "It is quiet.");
  assert.equal(without("Die Miete ist 900 € ungefähr. Ich habe eine Nachricht geschickt.", claimsAction), "Die Miete ist 900 € ungefähr.");
  assert.equal(without("No. I have asked them. It is quiet.", claimsAction), "No. It is quiet.");
});
test("a listing that refuses pets and leaves small ones open is not called open", LIMIT, () => {
  const lines = (pets) => wishLines(open(addText(createState(), `2 Zimmer\nTorstraße 5, 10119 Berlin\nKaltmiete: 900 €\n${pets}`), "list"), "pets")[1];
  assert.match(lines("Keine Haustiere.\nKleintiere nach Absprache."), /does not say clearly/);
  assert.match(lines("Haustiere nach Absprache."), /leaves pets open: by arrangement/);
});
test("a long repetitive question is read at once", LIMIT, () => {
  for (const words of ["soll ich ", "when can "]) {
    const start = performance.now();
    topicsOf(words.repeat(20000));
    assert.ok(performance.now() - start < 500, words);
  }
});
