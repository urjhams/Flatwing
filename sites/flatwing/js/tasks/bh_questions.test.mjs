import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../scripts/waiting.mjs";

const claim = (quote, kind, result) => ({ quote, kind, place: "flat", result });
const CLAIMS = [
  claim("Wohnfläche: 80 m²", "size", "differs"),
  claim("Haustiere auf Anfrage", "pets", "ask"),
  claim("sehr ruhig", "quiet", "differs"),
  claim("mit Balkon", "balcony", "ask"),
  claim("Fernwärme", "heating", "ask"),
];
// Held against what the visitor wishes: no question may come from it. First, so that a list cut at three meets it.
const WISH = { ...claim("Kaltmiete: 1.080 €", "rent", "differs"), source: "your wish" };
const ALL = [WISH, ...CLAIMS];
/** WS-101 as the expected table holds it: its listing, its six checked claims and the heating question. */
const sample101 = async () => {
  const table = JSON.parse(readFileSync(new URL("../../flows/fixtures/expected_table.json", import.meta.url), "utf8"));
  const { F1, F2 } = table.samples["WS-101"];
  const { withListing } = await import("../ui/samples.js");
  const { FLATS } = await import("../flats.js");
  return {
    TEXTS_101: withListing(FLATS.find((flat) => flat.ref === "WS-101")).text,
    claims: F1.map(({ expect: { quote, kind, place, result, source, date } }) => ({ quote, kind, place, result, source, date })),
    heating: F2.find((line) => line.id === "WS-101.F2.heating").expect.offered,
  };
};
const VISITOR = { rent_limit: 987, group: "non_eu", activity: "student", phone: "0170 1234567", email: "max@example.org" };
const TEXT = `Invented listing. ${ALL.map((c) => c.quote).join(". ")}. Telefon: ${VISITOR.phone}, E-Mail: ${VISITOR.email}.`;

test("BH-233 at most three questions, each with one line why, and none that the listing already answers", async () => {
  const { offeredQuestions } = await import("./questions.js");
  const offered = offeredQuestions({ ref: "WS-101", text: TEXT, claims: ALL, ...VISITOR });
  assert.ok(Array.isArray(offered), "an array, not a promise");
  assert.ok(offered.length >= 1 && offered.length <= 3, `${offered.length} questions`);
  for (const { question, why } of offered) {
    assert.ok(question.trim() && why.trim(), "a question and its why");
    assert.doesNotMatch(why, /\n/);
  }
  assert.ok(offered.some(({ why }) => CLAIMS.some((c) => why.includes(c.quote))), "a why holds a claim's exact words");

  for (const word of [WISH.quote, ...Object.values(VISITOR).map(String)]) {
    for (const { question, why } of offered) assert.ok(!`${question} ${why}`.includes(word), `offered: ${word}`);
  }

  const timed = offeredQuestions({ ref: "WS-101", text: `${TEXT} Besichtigung: Donnerstag, 7. Januar, 17:30 Uhr.`, claims: ALL });
  assert.ok(Array.isArray(timed), "an array, not a promise");
  for (const { question } of timed) assert.doesNotMatch(question, /view|besichtig/i);

  // Two differ and three ask: the two that differ in the listing's order, then the first to ask. No heating claim here (BH-345).
  const five = [...CLAIMS.slice(0, 4), claim("mit Aufzug", "lift", "ask")];
  const three = offeredQuestions({ ref: "WS-101", text: TEXT, claims: five });
  assert.equal(three.length, 3);
  for (const [at, quote] of [CLAIMS[0].quote, CLAIMS[2].quote, CLAIMS[1].quote].entries()) assert.ok(three[at].why.includes(quote), `${at}: ${three[at].why}`);
});

const GENUINE = "Really on offer?";

test("BH-243 Really on offer? is offered while it is open, and first on a flat with a hard warning sign", async () => {
  const { offeredQuestions } = await import("./questions.js");
  const ask = (claims, offer) => offeredQuestions({ ref: "WS-101", text: TEXT, claims, offer });
  const plain = offeredQuestions({ ref: "WS-101", text: TEXT, claims: CLAIMS });
  const two = plain.slice(0, 2);
  const unshown = { question: GENUINE, why: "A listing cannot show this about itself.", fact: "genuine" };

  assert.deepEqual(ask(CLAIMS, { open: true, signs: 3 }), [{ question: GENUINE, why: "Doesn't fit. 3 odd things", fact: "genuine" }, ...two]);
  assert.equal(ask(CLAIMS, { open: true, signs: 1 })[0].why, "Doesn't fit. 1 odd thing");
  assert.deepEqual(ask(CLAIMS, { open: true, signs: 0 }), [...two, unshown]);
  assert.deepEqual(ask([], { open: true, signs: 0 }), [unshown]);
  for (const offer of [{ open: false, signs: 3 }, undefined]) {
    const given = ask(CLAIMS, offer);
    assert.ok(given.every(({ fact }) => fact !== "genuine"));
    assert.deepEqual(given, plain);
  }
});

test("BH-345 a heating claim to ask is one of the offered questions", async () => {
  const { offeredQuestions } = await import("./questions.js");
  const { TEXTS_101, claims, heating } = await sample101();
  const offered = (list) => offeredQuestions({ ref: "WS-101", text: TEXTS_101, claims: list });
  const isHeating = ({ question }) => question === heating.question;

  const first = offered(claims);
  assert.ok(first.length <= 3, `${first.length} questions`);
  const found = first.find(isHeating);
  assert.ok(found, "the heating question is offered");
  for (const word of heating.why_holds) assert.ok(found.why.includes(word), word);

  const at = claims.findIndex((c) => c.kind === "heating");
  const more = [...claims.slice(0, at), claim("mit Aufzug", "lift", "ask"), ...claims.slice(at)];
  assert.equal(offered(more).findIndex(isHeating), 2);

  const fits = claims.map((c) => (c.kind === "heating" ? { ...c, result: "fits" } : c));
  assert.ok(!offered(fits).some(isHeating));
});

test("BH-233 Really on offer? and the heating question both keep a place on WS-101", async () => {
  const { offeredQuestions } = await import("./questions.js");
  const { TEXTS_101, claims, heating } = await sample101();
  const offered = (offer) => offeredQuestions({ ref: "WS-101", text: TEXTS_101, claims, offer });
  const isHeating = (entry) => {
    assert.equal(entry.question, heating.question);
    assert.equal(entry.question, "Does the heating work?");
    assert.ok(entry.why.includes("Gas-Etagenheizung"), entry.why);
  };

  const none = offered({ open: true, signs: 0 });
  assert.equal(none.length, 3);
  assert.ok(none[0].why.includes("Kaltmiete: 1.080 €"), none[0].why);
  isHeating(none[1]);
  assert.deepEqual(none[2], { question: GENUINE, why: "A listing cannot show this about itself.", fact: "genuine" });

  const signed = offered({ open: true, signs: 3 });
  assert.equal(signed.length, 3);
  assert.deepEqual(signed[0], { question: GENUINE, why: "Doesn't fit. 3 odd things", fact: "genuine" });
  assert.ok(signed[1].why.includes("Kaltmiete: 1.080 €"), signed[1].why);
  isHeating(signed[2]);

  for (const { why } of [...none, ...signed]) assert.ok(!why.includes("Erbaut: 1925"), why);
});
