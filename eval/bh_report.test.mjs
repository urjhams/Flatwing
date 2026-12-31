import assert from "node:assert/strict";
import { test } from "../scripts/waiting.mjs";

const one = (fn, input, expected) => ({ function: fn, input, expected, source: "BH-290" });

test("BH-293 a run says per function how many cases were met, and for F1 the time and the quotes that are not verbatim", async () => {
  const { report } = await import("./report.mjs");
  const claims = (quote) => ({ claims: [{ quote, kind: "size", place: "flat" }] });
  const cases = [
    one("F1", { text: "Wohnfläche: 72 m²" }, claims("Wohnfläche: 72 m²")),
    one("F1", { text: "Wohnfläche: 60 m²" }, claims("Wohnfläche: 60 m²")),
    ...["F2", "F3", "F4", "F5", "F6"].map((fn) => one(fn, { ref: "WS-102" }, { known: false })),
  ];
  let time = 0;
  const functions = Object.fromEntries(["F2", "F3", "F4", "F5", "F6"].map((fn) => [fn, async () => ({ known: fn !== "F6" ? false : true })]));
  // The first F1 case gives its first claim after 500 ms. The second after 2500 ms, with a quote that is not in its text.
  functions.F1 = async ({ text }, onClaim) => {
    const good = text.includes("72");
    time += good ? 500 : 2500;
    const answer = claims(good ? text : "Wohnfläche: 61 m²");
    onClaim(answer.claims[0]);
    return answer;
  };
  const result = await report(cases, functions, { now: () => time });
  assert.deepEqual(
    Object.fromEntries(Object.entries(result.by).map(([fn, { cases: all, met }]) => [fn, [met, all]])),
    { F1: [1, 2], F2: [1, 1], F3: [1, 1], F4: [1, 1], F5: [1, 1], F6: [0, 1] },
  );
  assert.deepEqual([result.firstClaimMs, result.goalMs, result.withinGoal, result.notVerbatim], [2500, 2000, false, 1]);
});
