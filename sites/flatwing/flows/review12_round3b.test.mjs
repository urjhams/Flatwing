// Fix round 3 on pull request 12, the page: a company's refusal of pets, and two limits of the city's figures. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { cardSaid, createState, siteSaid } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };

/** What the visitor reads where a company's words on pets stand and a card then says `cats`. */
const said = (words, cats) => {
  const site = siteSaid(createState(), "kreuzberg", "pets", { answer: { fact: "pets", value: words, source: "site", by: "Sample company", date: "2026-12-20" } });
  assert.equal(site.flats[0].got?.pets?.value, words, "the site's words stand");
  return cardSaid(site, "kreuzberg", { known: true, answers: { cats }, as_of: "2026-12-23" }, "2026-12-24").said;
};

// BH-012
test("a company's refusal of pets, in German or English, never agrees with a card's cats allowed", LIMIT, () => {
  for (const words of ["Haustiere sind verboten", "pets forbidden", "Pets are prohibited.", "Animals are banned", "Tierhaltung ist untersagt", "Katzen sind nicht gestattet", "Cats aren't allowed", "Cats are unwelcome", "Haustiere unerwünscht", "Ask us about your cat", "Dogs are welcome"])
    assert.match(said(words, "yes") ?? "", /The card says: cats allowed\./, words);
});

// BH-012
test("a company's words that allow cats agree with a card's cats allowed", LIMIT, () => {
  for (const words of ["Yes", "Ja.", "One cat is fine.", "Cats are welcome", "Pets allowed", "Haustiere sind erlaubt", "Eine Katze ist willkommen", "Tierhaltung ist gestattet", "You may keep a cat"])
    assert.equal(said(words, "yes"), null, words);
});

// BH-012
test("a company's refusal in the words forbidden or verboten agrees with a card's no cats", LIMIT, () => {
  for (const words of ["Haustiere sind verboten", "Pets forbidden.", "Pets are prohibited", "Animals are banned", "Tierhaltung ist untersagt", "Katzen sind nicht erlaubt", "Nein, Haustiere sind verboten."])
    assert.equal(said(words, "no"), null, words);
  for (const words of ["Dogs are forbidden", "Smoking is forbidden", "Haustiere sind nicht verboten"])
    assert.match(said(words, "no") ?? "", /The card says: no cats\./, words);
});
