// BH-331: F3 on the three samples against the expected table. Lindenhof's and Spree Heat's code is their own.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../../scripts/waiting.mjs";
import { buildingStatus } from "../../../../spree-heat/heat-data.js";
import { dataOf, sampleOf } from "./fixtures/sample_data.mjs";

const { samples } = JSON.parse(readFileSync(new URL("../../../flows/fixtures/expected_table.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-31T12:00:00Z");
const TODAY = "2026-12-31";

test("BH-331 on the three samples Clear this up gives exactly the results of the expected table", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { checkClaims } = await import("./check_claims.js");
  const { evidence, whichFits } = await import("./which_fits.js");
  const { answerClaim } = await import("../../../../lindenhof/owner-answer.js");
  for (const [ref, sample] of Object.entries(samples)) {
    const lines = sample.F1.filter((line) => line.status !== "open");
    const things = Object.fromEntries(lines.filter((l) => l.expect.thing).map((l) => [l.expect.quote, l.expect.thing]));
    const data = await dataOf(sampleOf(ref), { things });
    const checked = checkClaims(lines.map(({ expect: { quote, kind, place } }) => ({ quote, kind, place })), data);
    let asked = 0; // requests to an owner: one for each claim with evidence

    for (const { id, expect, status } of sample.F3) {
      if (status === "open") continue;
      if ("buttons" in expect) {
        const found = checked.filter((c) => evidence(c, data) !== null).length;
        const want = { buttons: found, claims_that_differ: checked.filter((c) => c.result === "differs" && c.kind !== "rent").length, requests_to_an_owner: asked };
        assert.deepEqual(want, expect, id);
        continue;
      }
      // the F1 line of the same name gives the claim
      const { quote } = lines.find((l) => l.id === id.replace(".F3.", ".F1.")).expect;
      const claim = checked.find((c) => c.quote === quote);
      const got = evidence(claim, data);
      if (!expect.button) {
        assert.equal(got, null, id);
        assert.equal(expect.evidence, null, id);
        continue;
      }
      assert.notEqual(got, null, id);
      asked++;
      for (const [key, want] of Object.entries(expect.evidence)) assert.equal(got[key], want, `${id} evidence.${key}`);
      for (const word of expect.evidence_data_holds ?? []) assert.ok(got.data.includes(word), `${id}: ${got.data} lacks ${word}`);

      const inputs = [], heat = [];
      const model = async (input) => {
        inputs.push(JSON.stringify(input));
        return { statement: `The house was built in ${/\b1895\b/.test(inputs.at(-1)) ? 1895 : "an unknown year"}.` };
      };
      const askSpreeHeat = async (request) => { heat.push(request); return buildingStatus(request); };
      const owner = await answerClaim({ ref, claim: got }, { model, askSpreeHeat });
      for (const [key, want] of Object.entries(expect.owner)) assert.equal(owner[key], want === "TODAY" ? TODAY : want, `${id} owner.${key}`);
      for (const word of expect.owner_statement_holds ?? []) assert.ok(owner.statement.includes(word), `${id}: ${owner.statement} lacks ${word}`);
      if (ref === "WS-101") assert.ok(inputs.some((s) => s.includes("1895")), "the year comes from Lindenhof's data");
      if ("model_calls" in expect) assert.equal(inputs.length, expect.model_calls, id);
      assert.equal(whichFits(claim, owner, data), expect.which_fits, id);
      assert.deepEqual(heat, expect.spree_heat_got, id);
      for (const key of Object.keys(expect)) assert.ok(key.startsWith("page_") || ["button", "evidence", "evidence_data_holds", "owner", "owner_statement_holds", "which_fits", "spree_heat_got", "model_calls"].includes(key), `${id}: the test does not hold ${key}`);
    }
  }
});
