import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";

// The rows of the table are written from the two files of D-069. Here only what the behaviour itself says.
test("BH-220 the table answers for every stage and every thing, with the file and page of its row", async () => {
  const { STAGES, THINGS, mayAsk } = await import("./stages.js");
  assert.deepEqual([...STAGES], ["viewing", "wants the flat", "chosen"]);
  for (const thing of ["name", "contact", "id copy", "proof of income", "smoking"]) assert.ok(THINGS.includes(thing), thing);
  for (const thing of THINGS) {
    for (const stage of STAGES) {
      const { answer, from, file, page } = mayAsk(stage, thing);
      assert.ok(["allowed", "not yet", "never", "not covered"].includes(answer), `${stage}, ${thing}: ${answer}`);
      if (answer === "not yet") assert.ok(STAGES.indexOf(from) > STAGES.indexOf(stage), `${stage}, ${thing}: ${from}`);
      if (answer !== "not covered") assert.ok(file && page, `${thing}: no file or page`);
    }
  }
  assert.equal(mayAsk("viewing", "name").answer, "allowed");
  assert.equal(mayAsk("viewing", "contact").answer, "allowed");
  assert.notEqual(mayAsk("viewing", "id copy").answer, "allowed");
  assert.equal(mayAsk("viewing", "a thing that no file speaks of").answer, "not covered");
});
