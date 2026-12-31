import assert from "node:assert/strict";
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
});
