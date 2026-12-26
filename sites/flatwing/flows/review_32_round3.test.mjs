// Pull request 32, review round 3: the findings, each as a failing test first. No browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { noteSent, wentOut } from "../js/went_out.js";
import { flatLines, overruled } from "../js/ui/answer_first.js";
import * as answerFirst from "../js/ui/answer_first.js";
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
const NONE = "This page: no question was sent to an owner, a company or another site in this visit. A message shown here is for you to copy and send.";
const sentLine = (who) => `This page: sent in this visit: ${who}. Anything else shown as a message is for you to copy and send.`;
const lineOf = (text) => text.split("\n").filter((l) => /sent (?:to [^.\n]*)?in this visit/.test(l));

/**
 * The sites behind the page's own calls: its directory is read. A site that is reached takes the question and then gives no
 * answer; one that is down fails at its manifest, before anything about a flat has left.
 */
function silent(t, { down = false } = {}) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => ownFile(url) ?? Response.json(MANIFEST, { status: down ? 500 : 200 });
  const request = async (what) => { if (what === "catalog") return CATALOG; throw new Error("no answer"); };
  globalThis.__kit = { open: () => ({ connect: async () => {}, dispose: () => {}, request }) };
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
    assert.doesNotMatch(text, /[Nn]othing was sent|[Nn]o question was sent|I have sent/);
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
test("each question that leaves the page is recorded with its name, kind and flat, also when no answer comes", LIMIT, async (t) => {
  wentOut.length = 0;
  silent(t);
  await partners.ask({ domain: "lindenhof.example", refs: ["WS-101"], sentence: "Cats?" }).catch(() => {});
  await partners.card({ code: "FW-7K2M", ref: "WS-103" }).catch(() => {});
  assert.deepEqual(wentOut.map(({ kind, flat }) => [kind, flat]), [["a company's site", "WS-101"], ["an answer card", "WS-103"]]);
  assert.ok(wentOut.every(({ name }) => typeof name === "string" && name), JSON.stringify(wentOut));
});
// Review round 3 of this pull request: the record was written before the site was even reached.
test("a site that does not share the read got nothing, so nothing is recorded", LIMIT, async (t) => {
  wentOut.length = 0;
  silent(t); // this stand-in shares check_unit and get_requirements, not the desk's check_contact
  await assert.rejects(partners.contact({ company: "A", value: "a.example" }));
  assert.deepEqual(wentOut, []);
});
test("a site that is down got nothing: the page's line says that nothing was sent", LIMIT, async (t) => {
  wentOut.length = 0;
  silent(t, { down: true });
  await assert.rejects(partners.ask({ domain: "lindenhof.example", refs: ["WS-101"], sentence: "Cats?" }));
  await assert.rejects(partners.register({ step: "anmeldung", group: "eu", activity: "student" }));
  assert.deepEqual(wentOut, []);
  assert.ok(said(all(), "Ask about the cat.", "I have asked the company.").includes(NONE));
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
  // The model's own client, under the guard: each call that goes to the server counts, the list of districts too (security
  // review of 3a6aa44: a request went out, so the page must not say that nothing was sent); a refused call does not.
  const engine = { resolveMcp: async (url) => ({ url, callTool: async (name) => (name === "berlin_districts" ? JSON.stringify({ success: true, data: [{ ortsteil_id: "0202", ortsteil_name: "Kreuzberg" }] }) : "") }) };
  guardMcp(engine, { districts: () => ["Kreuzberg"] });
  const client = await engine.resolveMcp("https://mcp.guthmann.estate/mcp");
  wentOut.length = 0;
  await client.callTool("market_berlin_apartments", marketArgs("9999")); // not a district of the visitor's flats: refused
  assert.deepEqual(wentOut, []);
  await client.callTool("berlin_districts", {});
  assert.deepEqual(wentOut.map(({ name, flat }) => [name, flat]), [["GUTHMANN", null]]);
  await client.callTool("market_berlin_apartments", marketArgs("0202"));
  assert.deepEqual(wentOut.map(({ name, flat }) => [name, flat]), [["GUTHMANN", null], ["GUTHMANN", null]]);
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

// ---- review round 3 ----
test("a choice by cost keeps the model's sentence about the official range", LIMIT, () => {
  const text = said(all(), "Which flat is overpriced?", "Kreuzberg is up to 264 € a month above the official range. Marzahn is inside it.");
  assert.match(text, /above the official range/);
});
test("a list item whose sentence goes takes its number with it", LIMIT, () => {
  const { without } = answerFirst;
  assert.equal(without("1. The rent is 900 €.\n2. Are cats allowed?\n3. Ask for a viewing.", (s) => /cats/.test(s)), "1. The rent is 900 €.\n3. Ask for a viewing.");
  assert.equal(without("- Are cats allowed?\n- Ask for a viewing.\n- Good luck.", (s) => /cats/.test(s)), "- Ask for a viewing.\n- Good luck.");
});

// ---- review round 4 ----
test("on a flat with a hard sign the model's words stand on what the page does not answer", LIMIT, () => {
  const reply = "Cats are by arrangement. The commute takes 25 minutes. The rent is up to 120 € a month above the official range.";
  const text = said(open(createState(), "karlshorst"), "Are cats allowed, how long is the commute, and is the rent fair?", reply);
  assert.match(text, /^This page: Karlshorst: do not pay yet: /);
  assert.match(text, /The commute takes 25 minutes\./);
  assert.match(text, /above the official range\./);
  assert.deepEqual(answerFirst.answeredBy(open(createState(), "karlshorst").flats.find((f) => f.id === "karlshorst"), "How long is the commute, and is the rent fair?"), []);
});
test("a list arranged by the model and a message it has written for the visitor claim no action", LIMIT, () => {
  for (const sentence of ["We arranged the flats by night noise:", "I have written a short message you can copy.", "I wrote the questions down for you."]) assert.equal(answerFirst.claimsAction(sentence), false, sentence);
  for (const sentence of ["I have written to the owner.", "I wrote to the landlord yesterday.", "I arranged a viewing for Friday.", "I have sent it."]) assert.equal(answerFirst.claimsAction(sentence), true, sentence);
});

// ---- review round 5 ----
test("to rent a flat is no question about the rent, and two wishes are no single wish", LIMIT, () => {
  const { topicsOf, wishIn } = answerFirst;
  for (const question of ["Which of my flats should I rent?", "Would you rent it?", "I want to rent one of these. Which?", "Can I rent this with a cat?"]) assert.equal(topicsOf(question).includes("rent"), false, question);
  for (const question of ["Is the rent fair?", "How high is the rent?", "Is this rent okay?", "Ist die Miete zu teuer?"]) assert.ok(topicsOf(question).includes("rent"), question);
  assert.equal(wishIn("Which of my flats should I rent?"), undefined);
  assert.equal(wishIn("Which is quiet and has a short commute?"), undefined);
  assert.equal(wishIn("Which flat is the quietest?"), "quiet");
  const text = said(all(), "Which of my flats should I rent?", "It depends on what matters to you.");
  assert.doesNotMatch(text, /low monthly cost|can pick no flat/);
});
test("the model's sentences on what the page does not answer stay", LIMIT, () => {
  for (const sentence of ["Ask the owner to send you the exact address.", "The owner should give you the address of the house before a viewing."]) assert.equal(overruled(sentence, "What is still open?", ["open"]), false, sentence);
  for (const sentence of ["Please provide the address or the text of the listing.", "Could you share the listing?", "Provide the address of the flat."]) assert.equal(overruled(sentence, "Is it quiet?", ["night"]), true, sentence);
  assert.equal(overruled("I do not know the night noise or whether heating is included.", "Is it quiet?", ["night"]), false);
  assert.equal(overruled("I do not know the night noise.", "Is it quiet?", ["night"]), true);
});

// ---- review round 7 ----
test("only a heading goes with its lines: a line with content that is left alone stays", LIMIT, () => {
  const { without } = answerFirst;
  const noise = (s) => /noise/.test(s);
  assert.equal(without("Deposit: 3 months of rent\nThe noise level is not known.", noise), "Deposit: 3 months of rent");
  assert.equal(without("The noise level is not known.\nThe rent is 890 € cold", noise), "The rent is 890 € cold");
  assert.equal(without("- The noise level is not known.\n- Balcony to the yard", noise), "- Balcony to the yard");
  assert.equal(without("About the noise:\nThe noise level is not known.", noise), "", "the heading 'About the noise:' also names the noise");
  assert.equal(without("What I found:\nThe noise level is not known.", noise), "");
  assert.equal(without("**Summary**\nThe noise level is not known.\n\nThe rent is fair.", noise), "The rent is fair.");
});

// ---- review round 8 ----
test("a viewing on Sunday is no question about the sun", LIMIT, () => {
  const { topicsOf } = answerFirst;
  for (const question of ["Can I view it on Sunday?", "Is there a viewing on Sundays?", "Geht die Besichtigung am Sonntag?", "Am Sonnabend?"]) assert.equal(topicsOf(question).includes("sun"), false, question);
  for (const question of ["How is the sun in winter?", "Is it sunny?", "Wie ist die Sonne im Zimmer?", "Ist es sonnig?", "Does it get sunlight?"]) assert.ok(topicsOf(question).includes("sun"), question);
});

// ---- taste review of 9125cfb ----
test("for quiet nights a flat with the city's night figures but no bedroom side is told with what is known and what is missing", LIMIT, () => {
  const { wishLine } = answerFirst;
  const noise = { value: { quiet: 40, loud: 62, street: { db: 62, faces: "N", calculated: true }, yard: { db: 40, faces: "S", calculated: true } }, source: "City of Berlin, noise map", date: "2022" };
  const base = addText(createState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €");
  const mine = base.flats.find((f) => !f.sample);
  const placed = { ...mine, looking: false, address: { label: "Karl-Marx-Allee 90, 10243 Friedrichshain", at: [13.43, 52.52] }, city: { ...mine.city, noise } };
  // alone: no pick, but not "no figure"
  const alone = wishLine({ ...base, flats: [placed] }, "quiet");
  assert.match(alone, /^For quiet nights this page can pick no flat yet\. Not compared: /);
  assert.match(alone, /40/);
  assert.match(alone, /62/);
  assert.match(alone, /Which side the bedroom is on: not known/);
  assert.doesNotMatch(alone, /has a figure for it|No figure to compare/);
  // beside flats that have a figure: they are compared, this one is named with what it lacks
  const beside = wishLine({ ...base, flats: base.flats.map((f) => (f === mine ? placed : f)) }, "quiet");
  if (/by this page's figures/.test(beside)) assert.match(beside, /Not compared: [^\n]*Which side the bedroom is on: not known/);
  // a flat with no night figure at all keeps the plain sentence
  const none = wishLine({ ...base, flats: [{ ...mine, looking: false }] }, "quiet");
  assert.match(none, /no flat without a warning has a figure for it|No figure to compare|can pick no flat/);
  assert.doesNotMatch(none, /Not compared: /);
});

// ---- correctness review of 3042900 ----
test("after a verdict or worry question the model's word on the rent stays where the page has no rent line", LIMIT, () => {
  const { answeredBy } = answerFirst;
  const state = addText(createState(), "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €");
  const flat = state.flats.find((f) => !f.sample); // no rent check has run for it
  for (const question of ["Would you take this flat?", "What should I worry about with this flat?"]) {
    assert.equal(answeredBy(flat, question).includes("rent"), false, question);
    assert.equal(overruled("I cannot tell whether the rent is fair.", question, answeredBy(flat, question)), false, question);
  }
});
