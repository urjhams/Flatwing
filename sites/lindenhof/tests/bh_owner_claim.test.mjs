// BH-205 to BH-207: Lindenhof is asked again with the evidence. The model and Spree Heat are stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";

const { cases } = JSON.parse(readFileSync(new URL("./fixtures/owner_answer.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-31T12:00:00Z");
const owner = () => import("../owner-answer.js");

const floor = { quote: "4. OG", kind: "floor", data: "The city's register has 3 floors for this building.", source: "the city's register", date: "2026-12-01" };
const heating = { quote: "Fernwärme", kind: "heating", data: "The city's data says gas for this building.", source: "the city's data", date: null };
const HEAT = { building: "LH-1", known: true, kind: "gas", heating: "running", since: null, by: "Spree Heat", as_of: "2026-12-30" };

const standIn = (answer) => {
  const stand = async (input) => { stand.calls.push(input); return answer(); };
  stand.calls = [];
  return stand;
};
const model = () => standIn(() => ({ statement: "The flat is on floor 2. WS-103 is on floor 5." }));
const heat = (answer = () => structuredClone(HEAT)) => standIn(answer);
const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/).filter(Boolean);

test("BH-205 Lindenhof answers the evidence with one statement about that claim", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { answerClaim } = await owner();
  const given = await answerClaim({ ref: "WS-101", claim: floor }, { model: model(), askSpreeHeat: heat() });
  assert.equal(given.ref, "WS-101");
  assert.equal(given.known, true);
  assert.equal(given.kind, "floor");
  assert.equal(sentences(given.statement).length, 1, given.statement);
  assert.ok(!given.statement.includes("WS-103"), "nothing about another flat");
  assert.equal(given.by, "Lindenhof Homes");
  assert.equal(given.as_of, "2026-12-31");
});

test("BH-206 for heating, Lindenhof asks Spree Heat with the building code alone", async () => {
  const { answerClaim } = await owner();
  const spree = heat();
  const given = await answerClaim({ ref: "WS-101", claim: heating }, { model: model(), askSpreeHeat: spree });
  assert.deepEqual(spree.calls, [{ building: "LH-1" }]);
  assert.deepEqual(given.onward, { by: "Spree Heat", as_of: "2026-12-30" });
  assert.match(given.statement, /Spree Heat/);
  assert.match(given.statement, /2026-12-30|30 December 2026/);
});

test("BH-206 when Spree Heat does not know or does not answer, no kind of heating is named", async () => {
  const { answerClaim } = await owner();
  for (const answer of [() => ({ building: "LH-1", known: false }), () => { throw new Error("no answer"); }]) {
    const given = await answerClaim({ ref: "WS-101", claim: heating }, { model: model(), askSpreeHeat: heat(answer) });
    assert.match(given.statement, /Spree Heat/);
    assert.match(given.statement, /does not know|did not answer/i);
    assert.doesNotMatch(given.statement, /\bgas\b|district heating|Fernwärme/i);
  }
});

test("BH-207 about WS-102 there is no statement, and nobody is asked", async () => {
  const { answerClaim } = await owner();
  const words = model(), spree = heat();
  assert.deepEqual(await answerClaim({ ref: "WS-102", claim: heating }, { model: words, askSpreeHeat: spree }), cases.unknown);
  assert.equal(words.calls.length + spree.calls.length, 0);
});
