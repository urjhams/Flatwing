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
const TEXT = `Invented listing. ${CLAIMS.map((c) => c.quote).join(". ")}.`;

test("BH-233 at most three questions, each with one line why, and none that the listing already answers", async () => {
  const { offeredQuestions } = await import("./questions.js");
  const offered = await offeredQuestions({ ref: "WS-101", text: TEXT, claims: CLAIMS });
  assert.ok(offered.length >= 1 && offered.length <= 3, `${offered.length} questions`);
  for (const { question, why } of offered) {
    assert.ok(question.trim() && why.trim(), "a question and its why");
    assert.doesNotMatch(why, /\n/);
  }
  assert.ok(offered.some(({ why }) => CLAIMS.some((c) => why.includes(c.quote))), "a why holds a claim's exact words");

  const timed = await offeredQuestions({ ref: "WS-101", text: `${TEXT} Besichtigung: Donnerstag, 7. Januar, 17:30 Uhr.`, claims: CLAIMS });
  for (const { question } of timed) assert.doesNotMatch(question, /view|besichtig/i);
});
