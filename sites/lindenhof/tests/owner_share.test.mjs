// The live way of F2, F3 and step 1 of F5: what Lindenhof's bridge shares beside check_unit (owner-share.js).
// The relay and Spree Heat's bridge are stand-ins: nothing is sent.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { registerActions } from "../bridge/bridge-actions.js";
import { HOUSE_RULES } from "../house-rules.js";
import { HEAT_MS, MODEL_MS, ownerReads, RELAY, SPREE_HEAT } from "../owner-share.js";
import { buildingStatus } from "../../spree-heat/heat-data.js";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const { cases } = JSON.parse(readFileSync(new URL("./fixtures/owner_answer.json", import.meta.url), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const numberOf = (found) => HOUSE_RULES.findIndex(found) + 1;

/** The relay as it answers: a stream of chunks, here the model's words in two pieces. Each call is written down. */
function relay(words, status = 200) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const text = typeof words === "function" ? words() : words;
    const chunk = (content) => `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`;
    return new Response(chunk(text.slice(0, 9)) + chunk(text.slice(9)) + "data: [DONE]\n\n", { status });
  };
  return Object.assign(fetch, { calls });
}
/** Spree Heat's bridge with its real data behind it. */
function heatBridge(answer = buildingStatus) {
  const seen = [];
  const connect = async () => ({ connect: async () => {}, dispose: () => seen.push("closed"), request: async (type, payload) => (seen.push({ type, ...payload }), answer(payload.args)) });
  return Object.assign(connect, { seen });
}
const reads = (deps) => Object.fromEntries(ownerReads(deps).map((read) => [read.name, read]));

// BH-311
test("a dog question goes to the free model with the numbered rules and comes back with the rule letter for letter", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const fetch = relay(`Here: {"rule": ${numberOf((rule) => /dog/.test(rule.text))}, "question": ""}`), connect = heatBridge();
  const given = await reads({ fetch, connect }).answer_question.execute({ domain: "lindenhof.example", ref: "WS-101", question: "I have a dog, do they accept it?" });
  assert.deepEqual(given, cases.yes_if);
  const [{ url, options, body }] = fetch.calls;
  assert.equal(fetch.calls.length, 1);
  assert.equal(url, `${manifest.llm_router.base_url}/chat/completions`);
  assert.equal(RELAY, manifest.llm_router.base_url);
  assert.deepEqual(Object.keys(options.headers), ["Content-Type"], "no key goes along");
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual([body.model, body.stream, body.messages.map((m) => m.role)], ["@cf/google/gemma-4-26b-a4b-it", true, ["system", "user"]]);
  assert.deepEqual(JSON.parse(body.messages[1].content), { question: "I have a dog, do they accept it?", rules: HOUSE_RULES.map((rule, i) => `${i + 1}. ${rule.text}`) }, "the model gets the question and the rules: no flat, no domain");
  assert.deepEqual(connect.seen, [], "Spree Heat is not asked");
});

// BH-212
test("a heating question goes onward to Spree Heat with the building code alone", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-30T12:00:00Z") });
  const fetch = relay(`{"rule": ${numberOf((rule) => rule.onward)}}`), connect = heatBridge();
  const given = await reads({ fetch, connect }).answer_question.execute({ ref: "WS-101", question: "Does the heating work?" });
  assert.deepEqual(given, { ...cases.heating_question, as_of: "2026-12-30" });
  const [asked, closed] = connect.seen;
  assert.deepEqual([asked.type, asked.name, asked.args, asked.slyData, closed], ["execute", "building_status", { building: "LH-1" }, {}, "closed"]);
  assert.match(SPREE_HEAT, /^https:\/\/spree-heat\.pages\.dev\/bridge\//);
});

// BH-285
test("a claim that differs gets one statement of the model, and a heating claim asks Spree Heat and no model", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-30T12:00:00Z") });
  const fetch = relay('{"statement": "The house was built in 1895."}'), connect = heatBridge();
  const { answer_claim } = reads({ fetch, connect });
  const year = { quote: "Erbaut: 1925", kind: "year built", data: "The city's map says before 1900.", source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
  assert.deepEqual(await answer_claim.execute({ ref: "WS-101", claim: year }), { ref: "WS-101", known: true, kind: "year built", statement: "The house was built in 1895.", by: "Lindenhof Homes", as_of: "2026-12-30" });
  const sent = JSON.parse(fetch.calls[0].body.messages[1].content);
  assert.deepEqual([sent.claim, sent.flat.built], [year, 1895]);
  assert.deepEqual(await answer_claim.execute({ ref: "WS-101", claim: { quote: "Fernwärme", kind: "heating" } }), { ...cases.statement, as_of: "2026-12-30" });
  assert.equal(fetch.calls.length, 1);
  assert.deepEqual(connect.seen[0].args, { building: "LH-1" });
});

// BH-204
test("a flat Lindenhof does not know asks no model and no Spree Heat", async () => {
  const fetch = relay("{}"), connect = heatBridge();
  const { answer_question, answer_claim } = reads({ fetch, connect });
  assert.deepEqual(await answer_question.execute({ ref: "WS-102", question: "Does the heating work?" }), cases.unknown);
  assert.deepEqual(await answer_claim.execute({ ref: "WS-102", claim: { quote: "Etage: 5. OG", kind: "floor" } }), cases.unknown);
  assert.deepEqual([fetch.calls.length, connect.seen.length], [0, 0]);
});

// BH-201
test("a relay that refuses, words that are no JSON and a rule number that is none: a person must answer, nothing is made up", async () => {
  const fallback = HOUSE_RULES.find((rule) => rule.fallback).text;
  for (const fetch of [relay("The limit for today is used up.", 429), relay("I think the dog is fine."), relay('{"rule": 99}'), relay('{"rule": "constructor"}'), async () => { throw new Error("offline"); }]) {
    const given = await reads({ fetch, connect: heatBridge() }).answer_question.execute({ ref: "WS-101", question: "May I keep bees?" });
    assert.deepEqual([given.answer, given.rule, given.question], ["a person must answer", fallback, undefined]);
  }
  const claim = await reads({ fetch: relay("no"), connect: heatBridge() }).answer_claim.execute({ ref: "WS-101", claim: { quote: "4. OG", kind: "floor" } });
  assert.equal(claim.statement, "A person of our team must answer this.");
});

// BH-013
// BH-322
test("the model and Spree Heat have their own time limits, which fit into the 10 seconds Flatwing waits", async (t) => {
  assert.ok(MODEL_MS + HEAT_MS <= 8_000, "2 seconds are left for the way");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const connect = async () => ({ connect: () => new Promise(() => {}), dispose() {}, request: async () => ({}) });
  const fetch = relay(`{"rule": ${numberOf((rule) => rule.onward)}}`);
  const answer = reads({ fetch, connect }).answer_question.execute({ ref: "WS-101", question: "Does the heating work?" });
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
  t.mock.timers.tick(HEAT_MS);
  const given = await answer;
  assert.deepEqual([given.answer, given.statement, given.onward], ["a person must answer", "Spree Heat did not answer.", undefined]);
});

// BH-009
test("the two reads pass the kit's own registry, take what Flatwing sends and are shared with Flatwing's pages only", async () => {
  const { ActionRegistry, validateData } = await import("../../flatwing/runtime/actions.js").catch(() => ({}));
  if (!ActionRegistry) return; // the kit's runtime is copied in before serving and never committed
  const registry = new ActionRegistry();
  registerActions({ register: (definition) => registry.register({ base: "https://lindenhof-2zx.pages.dev/bridge", network: "lindenhof_homes" }, definition) });
  const entries = Object.fromEntries([...registry.entries.values()].map((entry) => [entry.name, entry]));
  for (const name of ["answer_question", "answer_claim"]) {
    assert.ok(manifest.actions.agentTools.includes(name), name);
    assert.deepEqual([entries[name].effect, entries[name].availability, entries[name].callerOrigins], ["read", "bridge", ["https://flatwing.pages.dev", "https://flatwing-spike.pages.dev", "http://localhost:8080"]]);
  }
  validateData(entries.answer_question.inputSchema, { domain: "lindenhof.example", ref: "WS-101", question: "Does the heating work?" });
  validateData(entries.answer_question.inputSchema, { domain: "lindenhof.example", ref: "WS-101", question: "How big is your dog?", reply: "It is small." });
  validateData(entries.answer_claim.inputSchema, { ref: "WS-101", claim: { quote: "Erbaut: 1925", kind: "year built", data: "x", source: "y", date: "2015-12-31" } });
  assert.throws(() => validateData(entries.answer_question.inputSchema, { ref: "WS-101", question: "x", name: "Karl" }), /Unexpected/);
});
