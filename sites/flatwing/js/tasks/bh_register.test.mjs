import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";

const FLAT = { ref: "WS-101", group: "non_eu", activity: "student" };
const OWNER = { ref: "WS-101", known: true, answer: "yes", rule: "We sign the Wohnungsgeberbestätigung for every tenant.", by: "Lindenhof Homes", as_of: "2026-12-31" };
const GUIDE = {
  ok: true, applies: true, deadline: { text: "Within 14 days." }, documents: [{ en: "Passport", de: "Reisepass" }],
  sources: [{ title: "Invented page", url: "https://guide.example/anmeldung" }], checked: "2026-12-30",
};

test("BH-227 can I register here asks the owner first and then Ankommen, and shows both parts", async () => {
  const { canRegister } = await import("./register.js");
  const calls = [];
  const result = await canRegister(FLAT, {
    askOwner: async ({ ref, question }) => { calls.push(`owner ${ref} ${/Wohnungsgeberbestätigung/.test(question)}`); return OWNER; },
    askGuide: async ({ group, activity }) => { calls.push(`guide ${group} ${activity}`); return GUIDE; },
  });
  assert.deepEqual(calls, ["owner WS-101 true", "guide non_eu student"]);
  const { answer, rule, by, as_of } = result.owner;
  assert.deepEqual([answer, rule, by, as_of], [OWNER.answer, OWNER.rule, OWNER.by, OWNER.as_of]);
  assert.deepEqual([result.guide.documents, result.guide.sources], [GUIDE.documents, GUIDE.sources]);
});

test("BH-228 when Ankommen does not answer the result says so and holds the owner's part alone", async () => {
  const { canRegister } = await import("./register.js");
  const down = [async () => { throw new Error("down"); }, () => new Promise(() => {})];
  for (const askGuide of down) {
    const result = await canRegister(FLAT, { askOwner: async () => OWNER, askGuide, waitMs: 20 });
    assert.equal(result.owner.rule, OWNER.rule);
    assert.equal(result.guide, null);
    assert.match(result.said, /Ankommen.*did not answer/);
  }
});
