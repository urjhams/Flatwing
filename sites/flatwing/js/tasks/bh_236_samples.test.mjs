import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../scripts/waiting.mjs";

const table = JSON.parse(readFileSync(new URL("../../flows/fixtures/expected_table.json", import.meta.url), "utf8"));
const REFS = ["WS-101", "WS-102", "WS-103"];
const NOW = Date.parse("2026-12-31T12:00:00Z");
const TODAY = "2026-12-31";
const today = (value) => JSON.parse(JSON.stringify(value), (_, v) => (v === "TODAY" ? TODAY : v));
const RECORDED = table.ankommen_tool_recorded.answer;

test("BH-236 on the three samples Can I register here gives exactly the results of the expected table", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { REGISTER_STEP_1, REGISTER_ASKS, OWNER_UNKNOWN, GROUPS, signsState, signsRequest, papersFor } = await import("./register.js");
  const { answerQuestion } = await import("../../../lindenhof/owner-answer.js");
  const { HOUSE_RULES } = await import("../../../lindenhof/house-rules.js");
  const rule = HOUSE_RULES.find((one) => one.text.includes("Wohnungsgeberbestätigung"));

  for (const ref of REFS) {
    const lines = table.samples[ref].F5.filter((line) => line.status !== "open");
    const step = (end) => lines.find((line) => line.id.endsWith(end));
    let signs;

    const one = step(".step1");
    if (one?.expect.sent_to_owner_keys) {
      const { expect, id } = one;
      // The request of step 1 is the flat's reference and the lane's fixed question.
      const request = signsRequest(ref);
      assert.deepEqual(Object.keys(request).sort(), expect.sent_to_owner_keys, id);
      assert.deepEqual(request, { ref, question: REGISTER_ASKS }, id);
      for (const word of expect.question_holds) assert.ok(request.question.includes(word), `${id}: ${word}`);
      const answer = await answerQuestion(request, { model: async () => ({ rule: rule.text }) });
      assert.deepEqual(answer, today(expect.owner), id);
      signs = signsState(answer);
    } else if (one) {
      // No owner to ask: the question is one for the list "Check at the viewing".
      assert.equal(one.expect.requests_to_an_owner, 0, one.id);
      for (const word of one.expect.list_holds) assert.ok(REGISTER_STEP_1.includes(word), `${one.id}: ${word}`);
    }

    const two = step(".step2");
    if (!two) continue;
    const { expect, id } = two;
    const { value: group } = GROUPS.find((g) => g.label.toLowerCase() === expect.button_pressed.toLowerCase());
    const got = [];
    const askTool = async (input) => { got.push(input); return structuredClone(RECORDED); };
    const result = await papersFor({ group }, { askTool, signs });
    assert.deepEqual(got, [expect.sent_to_ankommen], id);
    assert.deepEqual(result.fromYou.map((paper) => paper.en), expect.from_you, id);
    assert.deepEqual([result.fromOwner.paper.en], expect.from_the_owner, id);
    for (const paper of [...result.fromYou, result.fromOwner.paper]) assert.ok(RECORDED.documents.some((d) => d.en === paper.en), `${id}: ${paper.en}`);
    assert.equal(result.deadline.text, expect.deadline_text, id);
    assert.equal(result.deadline.last_day, expect.last_day, id);
    assert.equal(result.checked, expect.checked, id);
    for (const url of expect.sources_hold) assert.ok(result.sources.some((source) => source.url === url), `${id}: ${url}`);
    const state = result.fromOwner.signs.state;
    assert.equal(state === "does not know this flat" ? OWNER_UNKNOWN : state, expect.owner_state, id);
    for (const word of today(expect.owner_state_holds ?? [])) assert.ok(JSON.stringify(result.fromOwner).includes(word), `${id}: ${word}`);
    const alone = await papersFor({ group }, { askTool });
    assert.equal(alone.fromOwner.signs.state, "not asked yet", id);
  }
});
