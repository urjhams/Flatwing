// Round 1 of the review of the desk: a shared host that a company names with a path.
import test from "node:test";
import assert from "node:assert/strict";
import { checkContact } from "../desk.js";

const ONLY_HOST = "Only the host was compared, not the path. Other customers of that provider use the same host.";

// BH-045
test("a third party's host named with a path says that only the host was compared", () => {
  for (const value of ["portal6s.easysquare.com", "https://portal6s.easysquare.com/sul-kunden/", "https://portal6s.easysquare.com/someone-else/"]) {
    const answer = checkContact({ company: "stadt-und-land", value });
    assert.equal(answer.answer, "named_by_company", value);
    assert.ok(answer.sentence.endsWith(ONLY_HOST), answer.sentence);
  }
  assert.ok(!checkContact({ company: "gesobau", value: "tenant.immomio.com" }).sentence.includes("Only the host"));
});
