// Fix round 3 on pull request 12, the page: a company's refusal of pets, and two limits of the city's figures. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { nightNoise, parks } from "../js/berlin.js";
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

const box = (x, y, w, h) => ({ type: "Polygon", coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]] });
const house = (x, bezgfk) => ({ properties: { bezgfk }, geometry: box(x, 0, 4, 4) });
const point = (x, ges_n) => ({ properties: { x, y: 2, ges_n } });
const layers = (map) => async (url) => ({ features: map[/typeNames=[^&]*?(?::|%3A)([^&]+)/.exec(url)[1]] ?? [] });
/** The night noise at [0, 2], where the house at the address has no figure of its own. */
// changed by the plan of 2026-12-25, parts N and S (D-019): the figure also has its two sides, held in plan_ns_engine.test.mjs
const noise = async (others, points) => {
  const { value } = await nightNoise([0, 2], layers({ gebaeude: [house(-2, "Fabrik"), ...others], aa_fp_gesamt2022: points }));
  if (!value) return value;
  const { street, yard, ...whole } = value;
  return whole;
};

// BH-003
test("a house next door stands in for the night noise up to 25 m from the address, and not beyond", LIMIT, async () => {
  assert.deepEqual(await noise([house(25, "Wohnhaus")], [point(25, 44.4)]), { quiet: 44, loud: 44, points: 1, next: 25 });
  assert.equal(await noise([house(26, "Wohnhaus")], [point(26, 44.4)]), null);
});

// BH-003
test("only a whole building stands in for the night noise: a nearer part of one with figures is skipped", LIMIT, async () => {
  assert.deepEqual(await noise([house(5, undefined), house(15, "Wohnhaus")], [point(5, 70), point(15, 41)]), { quiet: 41, loud: 41, points: 1, next: 15 });
  assert.equal(await noise([house(5, undefined)], [point(5, 70)]), null);
});

// BH-003
test("two green spaces with one name give one row, the nearer of them", LIMIT, async () => {
  const green = (x, namenr) => ({ properties: { namenr, katasterfl: 5000 }, geometry: box(x, 0, 10, 10) });
  const get = layers({ gruenanlagen: [green(400, "Volkspark, Grünanl."), green(100, "Volkspark"), green(200, "Stadtpark")] });
  assert.deepEqual((await parks([0, 0], get)).value, [{ name: "Volkspark", metres: 100 }, { name: "Stadtpark", metres: 200 }]);
});
