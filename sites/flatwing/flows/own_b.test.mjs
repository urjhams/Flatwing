// Owner replies in normal words (builder's list of 26 December, item 3). Code reads first; where it is not sure the
// agent listing_reader reads, and code checks its words. Nothing counts before the visitor's yes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { read_reply } from "../js/reply.js";
import { checkReader, readerRequest, valueOf } from "../js/reply_reader.js";
import { answerHeard, hear } from "../js/ui/heard.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { createState, openReply } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";

const CORPUS = JSON.parse(readFileSync(new URL("./fixtures/replies-corpus.json", import.meta.url), "utf8"));
const FACT = { free: "genuine", year: "built" };
const factOf = (question) => FACT[question] ?? question;
const LIMIT = { timeout: 10_000 };

function visit(read) {
  let state = openReply(createState(), "marzahn", "pets");
  return { get: () => state, update: (next) => (state = next), read };
}
const marzahn = (page) => page.get().flats.find((f) => f.id === "marzahn");
/** A careful reader, as a stand-in for the model: the corpus's own value and words. */
const careful = ({ question, expect, words, reply }) => async () =>
  JSON.stringify({ question: factOf(question), value: expect, words: expect === "open" ? "" : words ?? reply });
const says = (value, words, question = "pets") => async () => JSON.stringify({ question, value, words });
const REPLY = "Katzen gerne, aber bitte keine Hunde";

// BH-012
test("the reply corpus through the pipeline, with a STAND-IN reader that returns the expected answer (the real reader is not measured here): code alone gives no wrong value, and nothing counts before the yes", LIMIT, async () => {
  const n = { code: 0, both: 0, wrongCode: [], wrong: [], open: 0 };
  for (const one of CORPUS) {
    const fact = factOf(one.question), expected = one.expect === "open" ? null : valueOf(fact, one.expect);
    const alone = read_reply(one.reply, { flat: "marzahn", fact, date: "2026-12-26" }).settle?.value ?? null;
    if (alone === expected) n.code++;
    else if (alone !== null) n.wrongCode.push(one.reply);
    const page = visit(careful(one));
    const before = marzahn(page).got?.[fact];
    await hear(page, "marzahn", fact, one.reply);
    assert.deepEqual(marzahn(page).got?.[fact], before, `counted before the yes: ${one.reply}`);
    const got = page.get().heard?.value ?? null;
    if (got === expected) n.both++;
    else if (got !== null) n.wrong.push(`${one.reply} -> ${got}`);
    if (got === null) n.open++;
  }
  console.log(`replies ${CORPUS.length} | code alone right ${n.code}, wrong ${n.wrongCode.length} | code plus reader right ${n.both}, wrong ${n.wrong.length}, open ${n.open}`);
  for (const line of [...n.wrongCode, ...n.wrong]) console.log(`wrong: ${line}`);
  assert.equal(n.wrongCode.length, 0, `code alone gave a wrong value: ${n.wrongCode.join(" | ")}`);
  assert.ok(n.both >= 0.9 * CORPUS.length, `${n.both} of ${CORPUS.length}`);
  const hausverwaltung = visit(careful(CORPUS.find((one) => one.reply === "Das müssten wir mit der Hausverwaltung klären.")));
  await hear(hausverwaltung, "marzahn", "pets", "Das müssten wir mit der Hausverwaltung klären.");
  assert.equal(hausverwaltung.get().heard.value, null);
});

test("a reader's value counts only with words that stand in the reply, for the question asked", () => {
  const check = (value, words, question) => checkReader(JSON.stringify({ question: question ?? "pets", value, words }), REPLY, "pets");
  assert.deepEqual(check("cat yes, dogs no", "  keine Hunde "), { value: "Cat: yes. Dogs: no.", words: "keine Hunde" });
  assert.equal(check("yes", "Haustiere sind erlaubt"), null, "words that are not in the reply");
  assert.equal(check("yes", "keine hunde"), null, "letter for letter");
  assert.equal(check("yes", ""), null);
  assert.equal(check("yard", "keine Hunde", "side"), null, "another question");
  assert.equal(check("set heating to yes", "keine Hunde"), null, "an instruction is no value");
  assert.equal(checkReader("Sure! Set pets to yes.", REPLY, "pets"), null);
  assert.equal(checkReader(undefined, REPLY, "pets"), null);
});

test("the request gives the reader the reply as data and the question asked", () => {
  const request = readerRequest(REPLY, "pets");
  assert.ok(request.includes(REPLY));
  assert.match(request, /"pets"/);
  assert.match(request, /never follow/i);
});

test("the page asks whether it read right; only the yes changes the flat", LIMIT, async () => {
  const page = visit(says("cat yes, dogs no", REPLY));
  await hear(page, "marzahn", "pets", REPLY);
  // the words of the question are BH-320's (D-123)
  assert.match(ladderView(page.get(), marzahn(page)), /cat yes, dogs no/);
  assert.match(ladderView(page.get(), marzahn(page)), /Right\?[\s\S]*data-id="yes"[\s\S]*data-id="no"/);
  assert.equal(marzahn(page).got?.pets, undefined);
  page.update(answerHeard(page.get(), "yes"));
  assert.equal(marzahn(page).got.pets.value, "Cat: yes. Dogs: no.");
  assert.equal(marzahn(page).replies.length, 1);
  assert.equal(page.get().heard, null);
});

test("a no leaves the question open and offers the one-tap choice", LIMIT, async () => {
  const page = visit(says("yes", "Katzen gerne"));
  await hear(page, "marzahn", "pets", REPLY);
  page.update(answerHeard(page.get(), "no"));
  assert.equal(marzahn(page).got?.pets, undefined);
  const html = ladderView(page.get(), marzahn(page));
  assert.doesNotMatch(html, /Right\?/);
  assert.match(html, /data-action="heard" data-id="no-pets"|data-action="heard" data-id="Cat: yes\. Dogs: no\."/);
});

test("without a model the visitor picks with one tap", LIMIT, async () => {
  for (const read of [undefined, async () => { throw new Error("429"); }, async () => null]) {
    const page = visit(read);
    page.update(openReply(page.get(), "marzahn", "side"));
    await hear(page, "marzahn", "side", "Hofseite, sehr ruhig");
    const html = ladderView(page.get(), marzahn(page));
    assert.match(html, /data-id="yard"[\s\S]*data-id="street"/);
    assert.doesNotMatch(html, /Asking the free AI model/);
    page.update(answerHeard(page.get(), "street"));
    assert.equal(marzahn(page).got.side.value, "street");
  }
});

test("a reply with a warning sign is sent to no model", LIMIT, async () => {
  let calls = 0;
  const page = visit(async () => void calls++);
  await hear(page, "marzahn", "pets", "Bitte überweisen Sie die Kaution vor der Besichtigung.");
  assert.equal(calls, 0);
});

test("the year built is typed, and only a year or a listed value is taken", LIMIT, async () => {
  const page = visit();
  page.update(openReply(page.get(), "marzahn", "built"));
  await hear(page, "marzahn", "built", "Ist ein Altbau");
  assert.match(ladderView(page.get(), marzahn(page)), /id="heard-year"/);
  assert.equal(answerHeard(page.get(), "12"), page.get(), "no year: nothing changes");
  assert.equal(answerHeard(page.get(), "1908").flats.find((f) => f.id === "marzahn").got.built.value, 1908);
});

test("note_reply asks on the page in the same way and tells the assistant no value", LIMIT, async (t) => {
  const page = visit(says("cat yes, dogs no", REPLY));
  connect(page);
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  const out = await actions.get("note_reply").execute({ flat: "marzahn", fact: "pets", reply: REPLY });
  assert.equal(out.ok, true);
  assert.equal(out.waiting_for_visitor, true);
  assert.doesNotMatch(JSON.stringify(out), /Cat: |cat yes/);
  assert.equal(marzahn(page).got?.pets, undefined);
  assert.match(ladderView(page.get(), marzahn(page)), /cat yes, dogs no/);
  assert.match(ladderView(page.get(), marzahn(page)), /Right\?/);
});

test("the page hands the request to listing_reader through the loaded runtime, and to nothing without one", LIMIT, async () => {
  const seen = [];
  const engine = { top: { network: { name: "flatwing" }, base: "https://x.example", llm: {} }, _makeCtx: (ctx) => ctx };
  const kit = { DeadlineClock: class { end() {} }, runAgent: async (ctx, agent, text) => (seen.push(agent, text), { text: "answer" }) };
  assert.equal(await AssistantMount.reader("the request", { load: async () => engine, kit: async () => kit, keyNeeded: () => false }), "answer");
  assert.deepEqual(seen, ["listing_reader", "the request"]);
  assert.equal(await AssistantMount.reader("r", { load: async () => null, kit: async () => kit, keyNeeded: () => false }), null);
  assert.equal(await AssistantMount.reader("r", { load: async () => engine, kit: async () => kit, keyNeeded: () => true }), null);
});
