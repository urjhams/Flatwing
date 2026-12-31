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
  const private_ = { rent_limit: 987, phone: "0170 1234567", email: "max@example.org" };
  const calls = [];
  const sent = {};
  const result = await canRegister({ ...FLAT, ...private_ }, {
    askOwner: async (input) => { calls.push("owner"); sent.owner = input; return OWNER; },
    askGuide: async (input) => { calls.push("guide"); sent.guide = input; return GUIDE; },
  });
  assert.deepEqual(calls, ["owner", "guide"]);
  // The whole of what each site gets: the owner never the visitor, Ankommen never the flat.
  assert.deepEqual(Object.keys(sent.owner).sort(), ["question", "ref"]);
  assert.equal(sent.owner.ref, "WS-101");
  assert.match(sent.owner.question, /Wohnungsgeberbestätigung/);
  for (const word of ["non_eu", "student", ...Object.values(private_).map(String)]) assert.ok(!sent.owner.question.includes(word), `sent to the owner: ${word}`);
  assert.deepEqual(sent.guide, { group: "non_eu", activity: "student" });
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
