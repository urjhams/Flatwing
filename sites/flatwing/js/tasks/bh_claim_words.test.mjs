import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";

const rent = (result, source) => ({ kind: "rent", result, ...(source && { source }) });
const OFFICIAL = "Berliner Mietspiegel 2026";

test("BH-242 a rent claim never reads differs: above, inside or depends on the year built", async () => {
  const { resultWords } = await import("./claim_words.js");
  assert.equal(resultWords.length, 1);
  const rents = [
    [rent("differs", OFFICIAL), "above the official range"],
    [rent("fits", OFFICIAL), "inside the official range"],
    [rent("ask", OFFICIAL), "depends on the year built"],
    [rent("differs", "your wish"), "above your rent limit"],
    [rent("fits", "your wish"), "within your rent limit"],
    [rent("ask"), "ask"],
  ];
  for (const [claim, words] of rents) {
    assert.equal(resultWords(claim), words);
    assert.doesNotMatch(resultWords(claim), /differs|fits|good|fair|cheap/);
  }
  assert.equal(resultWords({ kind: "floor", result: "differs" }), "differs");
  assert.equal(resultWords({ kind: "asks for", result: "not allowed" }), "not allowed");
  assert.equal(resultWords({ kind: "floor" }), "");
});
