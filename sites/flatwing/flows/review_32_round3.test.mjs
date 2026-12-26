// Pull request 32, review round 3: the findings, each as a failing test first. No browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { noteSent, wentOut } from "../js/went_out.js";
import { flatLines, overruled } from "../js/ui/answer_first.js";
import { partners } from "../js/ui/partners.js";
import { createRentDesk } from "../js/ui/rent_desk.js";
import { addText, createState, open } from "../js/ui/store.js";
import { checkedReply, guardReplies } from "../js/ui/turn.js";
import { guardMcp } from "../js/mcp_guard.js";
import { marketArgs } from "../js/rent_sources.js";
import { CATALOG, MANIFEST, ownFile } from "./peer_stand_in.mjs";

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, domain) { return globalThis.__kit.open(url, domain); }
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

const LIMIT = { timeout: 5000 };
const all = () => open(createState(), "list");
const said = (state, question, reply) => (connect({ get: () => state }), checkedReply(reply, question, state, {}));
const NONE = "This page: nothing was sent to anybody in this visit. A message shown here is for you to copy and send.";
const sentLine = (who) => `This page: sent in this visit: ${who}. Anything else shown as a message is for you to copy and send.`;
const lineOf = (text) => text.split("\n").filter((l) => /sent (?:to anybody )?in this visit/.test(l));

/** The sites behind the page's own calls: its directory is read, every other site fails. The question has left by then. */
function silent(t) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => ownFile(url) ?? Response.json(MANIFEST, { status: 500 });
  globalThis.__kit = { open: () => ({ connect: async () => { throw new Error("down"); }, dispose: () => {}, catalog: CATALOG }) };
  t.after(() => ((globalThis.fetch = before), delete globalThis.__kit));
}

// ---- 1: the page's line about what was sent comes from the record of the visit ----
test("a claim in a visit with nothing sent is replaced by the page's line, which says so", LIMIT, () => {
  wentOut.length = 0;
  const text = said(all(), "Ask about the cat.", "I have contacted the owner.");
  assert.ok(text.includes(NONE), text);
  assert.doesNotMatch(text, /I have contacted/);
});
test("a follow-up after a sent card never says that nothing was sent", { timeout: 8000 }, async () => {
  wentOut.length = 0;
  connect({ get: all });
  let turns = 0;
  const engine = { _makeCtx: (args) => args, runTurn: async () => (turns++ || noteSent("Lindenhof Homes", "a company's site", "WS-101"), { text: "I have sent your question." }) };
  guardReplies(engine);
  for (const question of ["Ask about the cat.", "Did you send it?"]) {
    const { text } = await engine.runTurn(question);
    assert.ok(text.includes(sentLine("a question to Lindenhof Homes (a company's site)")), text);
    assert.doesNotMatch(text, /[Nn]othing was sent|I have sent/);
  }
});
test("a call to the registration guide or the landlords desk makes no claim about an owner stand", LIMIT, async (t) => {
  wentOut.length = 0;
  silent(t);
  await partners.register({ step: "anmeldung", group: "eu", activity: "student" }).catch(() => {});
  const text = said(all(), "Ask the owner.", "I have contacted the owner.");
  assert.doesNotMatch(text, /I have contacted/);
  assert.equal(lineOf(text).length, 1);
  assert.match(text, /This page: sent in this visit: a question to [^\n]+ \(the registration guide\)\. Anything else/);
  assert.doesNotMatch(text, /owner \(|company's site/);
});
test("each call that leaves the page is recorded with its name, kind and flat", LIMIT, async (t) => {
  wentOut.length = 0;
  silent(t);
  await partners.ask({ domain: "lindenhof.example", refs: ["WS-101"], sentence: "Cats?" }).catch(() => {});
  await partners.card({ code: "FW-7K2M", ref: "WS-103" }).catch(() => {});
  await partners.contact({ company: "A", value: "a.example" }).catch(() => {});
  assert.deepEqual(wentOut.map(({ kind, flat }) => [kind, flat]), [["a company's site", "WS-101"], ["an answer card", "WS-103"], ["the landlords desk", null]]);
  assert.ok(wentOut.every(({ name }) => typeof name === "string" && name), JSON.stringify(wentOut));
});
test("a visit with two sent cards lists both, each once", LIMIT, () => {
  wentOut.length = 0;
  noteSent("Lindenhof Homes", "a company's site", "WS-101");
  noteSent("Flatwing's answers site", "an answer card", "WS-103");
  noteSent("Lindenhof Homes", "a company's site", "WS-102");
  const text = said(all(), "Ask about the cat.", "I have asked them.");
  assert.ok(text.includes(sentLine("a question to Lindenhof Homes (a company's site), a question to Flatwing's answers site (an answer card)")), text);
});
test("a reply without a claim gets no line about what was sent", LIMIT, () => {
  wentOut.length = 0;
  noteSent("Lindenhof Homes", "a company's site");
  for (const state of [all(), open(createState(), "kreuzberg")]) {
    assert.deepEqual(lineOf(said(state, "Is there a lift?", "There is a lift.")), []);
  }
});
test("the question to GUTHMANN, from the panel or the model's tool, is recorded as a public source", { timeout: 8000 }, async () => {
  wentOut.length = 0;
  const state = addText(createState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €");
  const flat = state.flats.find((f) => !f.sample);
  const placed = { ...state, flats: state.flats.map((f) => (f === flat ? { ...f, address: { label: "Karl-Marx-Allee 90, 10243 Friedrichshain", at: [13.43, 52.52] } } : f)) };
  let now = placed;
  const before = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("down"); };
  try {
    await createRentDesk({ get: () => now, update: (next) => (now = next), say: () => {} }).near(flat.id);
  } finally {
    globalThis.fetch = before;
  }
  assert.deepEqual(wentOut, [{ name: "GUTHMANN", kind: "a public source", flat: flat.id }]);
  // The model's own client, under the guard: only the call that carries the flat's district counts.
  const engine = { resolveMcp: async (url) => ({ url, callTool: async (name) => (name === "berlin_districts" ? JSON.stringify({ success: true, data: [{ ortsteil_id: "0202", ortsteil_name: "Kreuzberg" }] }) : "") }) };
  guardMcp(engine, { districts: () => ["Kreuzberg"] });
  const client = await engine.resolveMcp("https://mcp.guthmann.estate/mcp");
  wentOut.length = 0;
  await client.callTool("berlin_districts", {});
  assert.deepEqual(wentOut, []);
  await client.callTool("market_berlin_apartments", marketArgs("0202"));
  assert.deepEqual(wentOut.map(({ name, flat }) => [name, flat]), [["GUTHMANN", null]]);
});

// ---- 2: every day of the sun that the question names ----
const LISTING = "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €\n3. OG";
const HOUSE = { value: { floors: 5, ground: { centre: [6, 6], outline: [[0, 0], [12, 0], [12, 12], [0, 12]], floors: 5, street: [0, 1], around: [] } }, source: "ALKIS", date: "2026-12-26" };
const added = addText(createState(), LISTING).flats.find((f) => !f.sample);
const SUNNY = { ...added, looking: false, address: { label: "Karl-Marx-Allee 90, 10243 Friedrichshain", at: [13.43, 52.52] }, city: { house: HOUSE } };
test("a question about winter and summer sun gets both days, and only an unasked day's sentence goes", LIMIT, () => {
  const question = "How is the sun in winter and in summer?";
  const lines = flatLines(SUNNY, question).join("\n");
  assert.match(lines, /Sun on 21 December/);
  assert.match(lines, /Sun on 21 June/);
  assert.doesNotMatch(lines, /Sun on 21 March/);
  assert.equal(overruled("In summer it is bright.", question, ["sun"]), false);
  assert.equal(overruled("In winter it is dark.", question, ["sun"]), false);
  assert.equal(overruled("In March it is bright.", question, ["sun"]), true);
  assert.match(flatLines(SUNNY, "Sun in December, June and March?").join("\n"), /21 December[\s\S]*21 June[\s\S]*21 March/);
  assert.match(flatLines(SUNNY, "Is it sunny?").join("\n"), /^Sun on 21 March/);
});

// ---- 3: on All flats an answer is never left empty ----
test("on All flats a reply that is only the paragraph already shown stands as the model wrote it", LIMIT, () => {
  const state = all(), visit = { boiler: true }, reply = "No sign was found. That proves nothing.";
  connect({ get: () => state });
  assert.equal(checkedReply(reply, "Is there a lift?", state, { visit }), reply);
});
