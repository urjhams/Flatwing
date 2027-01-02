// The live way to an owner's agent: js/peer.js asks Lindenhof's two reads as its manifest and bridge really offer them.
// Only the kit's bridge client, the network and the model are stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { askPeer } from "../js/peer.js";
import { ownerReads } from "../../lindenhof/owner-share.js";
import { buildingStatus } from "../../spree-heat/heat-data.js";
import { DIRECTORY } from "./peer_stand_in.mjs";
import { HOUSE_RULES } from "../../lindenhof/house-rules.js";

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js")
    ? { url: "data:text/javascript,export const sameOriginAsset = (base, path) => new URL(path, base + '/').href; export class ActionBridgeClient { constructor() { return globalThis.__bridge; } }", shortCircuit: true } : next(specifier, context)),
});

const LINE = { ...DIRECTORY.find((line) => line.kind === "landlord"), agent: true };
const MANIFEST = readFileSync(new URL("../../lindenhof/agent-manifest.json", import.meta.url), "utf8");
const chunk = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

/** Lindenhof's bridge with its real reads behind it; the model picks the rule with this number. */
function lindenhof(t, rule) {
  const got = [];
  const reads = ownerReads({
    fetch: async () => new Response(chunk(`{"rule": ${rule}}`)),
    connect: async () => ({ connect: async () => {}, dispose() {}, request: async (type, { args }) => buildingStatus(args) }),
  });
  const before = { fetch: globalThis.fetch, bridge: globalThis.__bridge };
  t.after(() => Object.assign(globalThis, { fetch: before.fetch, __bridge: before.bridge }));
  globalThis.fetch = async () => new Response(MANIFEST);
  globalThis.__bridge = {
    connect: async () => {}, dispose() {},
    request: async (type, payload) => {
      if (type === "catalog") return structuredClone(reads.map(({ execute, ...offer }) => offer));
      got.push(payload.args);
      return { ...(await reads.find((read) => read.name === payload.name).execute(payload.args)), internal: "never shown" };
    },
  };
  return got;
}

// BH-311
// BH-212
test("Ask the owner reaches Lindenhof's answer_question with the card's request, and the answer comes back whole", async (t) => {
  const got = lindenhof(t, HOUSE_RULES.findIndex((rule) => rule.onward) + 1); // the model picks the heating rule
  const sends = { domain: LINE.domain, ref: "WS-101", question: "Does the heating work?" };
  const answer = await askPeer(LINE, "answer_question", sends);
  assert.deepEqual(got, [sends], "what is sent is the card's request, letter for letter");
  assert.deepEqual(Object.keys(answer).sort(), ["answer", "as_of", "by", "known", "onward", "ref", "rule", "statement"]);
  assert.deepEqual([answer.answer, answer.rule, answer.onward.by, answer.by], ["yes", "Spree Heat answers every question about the heating.", "Spree Heat", "Lindenhof Homes"]);
  const dog = await askPeer(LINE, "answer_question", { ...sends, question: "I have a dog, do they accept it?", reply: "It is small." });
  assert.equal(dog.known, true);
});

// BH-285
test("Clear this up reaches Lindenhof's answer_claim with the evidence, and a read it does not share is refused", async (t) => {
  const got = lindenhof(t, 1);
  const sends = { ref: "WS-101", claim: { quote: "Fernwärme", kind: "heating", data: "The block has gas heating.", source: "the city's data", date: "2022-05-15" } };
  const answer = await askPeer(LINE, "answer_claim", sends);
  assert.deepEqual(got, [sends]);
  assert.deepEqual([answer.kind, answer.onward.by, /gas heating/.test(answer.statement), answer.internal], ["heating", "Spree Heat", true, undefined]);
  await assert.rejects(askPeer(LINE, "answer_all", sends), /does not share this read/);
  await assert.rejects(askPeer(LINE, "answer_question", { ref: "WS-101", question: "x", name: "Karl" }), /does not share this read/, "a field the owner does not take is not sent");
});
