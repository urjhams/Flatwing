// The expected table of the three samples, F2 (Ask the owner). Lindenhof's and Spree Heat's own code; only the model is a stand-in.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { buildingStatus } from "../../spree-heat/heat-data.js";

const { samples } = JSON.parse(readFileSync(new URL("../../flatwing/flows/fixtures/expected_table.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-31T12:00:00Z");
const TODAY = "2026-12-31";
const today = (value) => JSON.parse(JSON.stringify(value), (_, v) => (v === "TODAY" ? TODAY : v));

test("BH-213 on the three samples Ask the owner gives exactly the results of the expected table", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { answerQuestion } = await import("../owner-answer.js");
  const { HOUSE_RULES } = await import("../house-rules.js");
  const ask = async (input) => {
    const sent = [];
    let modelCalls = 0;
    const rule = HOUSE_RULES.find((one) => (/heating/i.test(input.question) ? one.onward === true : /\bdog\b/i.test(one.text)));
    const result = await answerQuestion(input, {
      model: async () => { modelCalls += 1; return { rule: rule?.text }; },
      askSpreeHeat: async (request) => { sent.push(request); return buildingStatus(request); },
    });
    return { result, sent, modelCalls };
  };
  for (const ref of ["WS-101", "WS-102"]) {
    for (const { id, status, expect } of samples[ref].F2) {
      if (status === "open") continue;
      const { result, sent, modelCalls } = await ask(expect.asked_with);
      for (const [key, value] of Object.entries(today(expect.answer))) assert.deepEqual(result[key], value, `${id}: ${key}`);
      if (expect.onward === null) assert.ok(!("onward" in result), `${id}: no onward`);
      if (expect.spree_heat_got) assert.deepEqual(sent, expect.spree_heat_got, id);
      if (expect.model_calls !== undefined) assert.equal(modelCalls, expect.model_calls, id);
      for (const word of expect.statement_holds ?? []) assert.ok(result.statement.includes(word), `${id}: ${word}`);
      if (expect.statement_holds) assert.ok(result.statement.includes(TODAY) || result.statement.includes("31 December 2026"), `${id}: the day`);
      if (ref === "WS-102") {
        assert.deepEqual(result, today(expect.answer), id);
        const heating = await ask({ ref, question: "Does the heating work?" });
        assert.deepEqual([heating.result, heating.sent, heating.modelCalls], [today(expect.answer), [], 0], id);
      }
    }
  }
  // WS-103 has no agent: the table names nothing to ask an owner.
  for (const line of samples["WS-103"].F2) assert.equal(line.expect.asked_with, undefined, line.id);
});
