import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../scripts/waiting.mjs";

const load = () => import("./register.js");
const BY = "Lindenhof Homes";
const AS_OF = "2026-12-31";
const OWNER = { ref: "WS-101", known: true, answer: "yes", rule: "You get the signed Wohnungsgeberbestätigung on the day you move in.", by: BY, as_of: AS_OF };
const SIGNS = { state: "signs it", by: BY, as_of: AS_OF };
/** An invented answer of the guide's tool. */
const TOOL = {
  ok: true, applies: true, checked: "2026-12-02",
  deadline: { text: "Register within two weeks of moving in. Late or missing registration is an administrative offence with a fine of up to EUR 1,000." },
  documents: [{ en: "Completed and signed registration form", de: "Meldeschein" }, { en: "National passport or passport substitute", de: "Nationalpass" }, { en: "Landlord's move-in confirmation", de: "Wohnungsgeberbestätigung" }],
  sources: [{ title: "Invented page one", url: "https://guide.example/one" }, { title: "Invented page two", url: "https://guide.example/two" }],
};
/** A stand-in for the guide's tool: it keeps what it got. */
const tool = (answer = TOOL) => {
  const ask = async (input) => { ask.calls.push(input); return structuredClone(answer); };
  ask.calls = [];
  return ask;
};

test("BH-227 step 1 says what the owner said about the Wohnungsgeberbestätigung, and asks for no citizenship and no job", async () => {
  const module = await load();
  const { REGISTER_STEP_1, REGISTER_ASKS, OWNER_UNKNOWN, signsState } = module;
  assert.equal(REGISTER_STEP_1, "Will the owner sign the Wohnungsgeberbestätigung? You need it to register.");
  assert.equal(REGISTER_ASKS, "Will the owner sign the Wohnungsgeberbestätigung?");
  for (const sentence of [REGISTER_STEP_1, REGISTER_ASKS]) assert.doesNotMatch(sentence, /citizen|job|non_eu|employee/);
  assert.deepEqual(signsState(OWNER), SIGNS);
  assert.deepEqual(signsState({ ...OWNER, answer: "yes if", condition: "if you ask us" }), { ...SIGNS, condition: "if you ask us" });
  assert.deepEqual(signsState({ ...OWNER, answer: "no" }), { ...SIGNS, state: "does not" });
  const reply = { by: "from the owner's reply", as_of: "2026-12-30" };
  assert.deepEqual(signsState({ reply: "yes", date: "2026-12-30" }), { state: "signs it", ...reply });
  assert.deepEqual(signsState({ reply: "no", date: "2026-12-30" }), { state: "does not", ...reply });
  assert.deepEqual(signsState(null), { state: "not asked yet" });
  assert.deepEqual(signsState(), { state: "not asked yet" });
  assert.deepEqual(signsState({ ref: "WS-102", known: false }), { state: "does not know this flat" });
  assert.equal(OWNER_UNKNOWN, "The owner named in the listing does not know this flat.");
  assert.equal(signsState({ ...OWNER, answer: "a person must answer" }).state, "not known");
  assert.equal(signsState({ silent: true, by: BY }).state, "not known");
  assert.deepEqual(module.signsRequest("WS-101"), { ref: "WS-101", question: REGISTER_ASKS });
  assert.equal(module.canRegister, undefined);
});

test("BH-228 when Ankommen does not answer the result says so, holds no paper, and step 1 stays as it is", async () => {
  const { papersFor } = await load();
  const down = [async () => { throw new Error("down"); }, () => new Promise(() => {}), async () => ({ ok: false })];
  for (const askTool of down) {
    const started = Date.now();
    const result = await papersFor({ group: "non_eu" }, { askTool, signs: SIGNS, waitMs: 20 });
    assert.ok(Date.now() - started < 1000, "no wait without end");
    assert.match(result.said, /Ankommen.*did not answer/);
    assert.deepEqual([result.fromYou, result.deadline, result.sources], [[], null, []]);
    assert.deepEqual(result.fromOwner.signs, SIGNS);
  }
});

test("BH-238 step 2 asks the citizenship group with three buttons, and no model reads anything", async () => {
  const module = await load();
  assert.deepEqual([...module.GROUPS], [{ value: "eu", label: "EU citizen" }, { value: "ch", label: "Swiss citizen" }, { value: "non_eu", label: "Not an EU citizen" }]);
  assert.equal(module.ACTIVITY_SENT, "other");
  for (const gone of ["readAboutYou", "nextAsk", "guideRequest", "GUIDE_QUESTION"]) assert.equal(module[gone], undefined, gone);
  assert.ok((await module.papersFor({ group: "eu" }, { askTool: tool() })).fromYou.length > 0);
  assert.ok(module.toolRequest("eu"));
  assert.ok(module.guideAsk("Which form?").request);
  assert.ok(module.guideAnswer("Text.").words);
});

test("BH-239 the country never leaves in a request to Ankommen", async () => {
  const { toolRequest, papersFor } = await load();
  const askTool = tool();
  const requests = [];
  for (const group of ["eu", "ch", "non_eu"]) {
    requests.push(toolRequest(group));
    assert.deepEqual(requests.at(-1), { group, activity: "other" });
  }
  for (const group of ["vn", "", undefined]) assert.throws(() => toolRequest(group), `${group}`);
  await papersFor({ group: "non_eu" }, { askTool, moveIn: "2027-02-01" });
  assert.deepEqual(askTool.calls, [{ group: "non_eu", activity: "other" }]);
  requests.push(...askTool.calls);
  await assert.rejects(async () => papersFor({ group: "vn" }, { askTool }));
  assert.equal(askTool.calls.length, 1);
  for (const request of requests) assert.deepEqual(Object.keys(request).sort(), ["activity", "group"]);
  assert.doesNotMatch(JSON.stringify(requests), /2027|WS-|Vietnam/);
});

test("BH-240 every paper on the list stands in the tool's answer", async () => {
  const { papersFor } = await load();
  const askTool = tool();
  const result = await papersFor({ group: "non_eu" }, { askTool });
  assert.deepEqual(askTool.calls, [{ group: "non_eu", activity: "other" }]);
  assert.deepEqual(result.fromOwner.paper, TOOL.documents[2]);
  assert.deepEqual(result.fromYou, TOOL.documents.slice(0, 2));
  assert.deepEqual(result.fromOwner.signs, { state: "not asked yet" });
  assert.deepEqual([result.sources, result.checked], [TOOL.sources, TOOL.checked]);
  for (const signs of [SIGNS, { state: "does not know this flat" }]) assert.deepEqual((await papersFor({ group: "eu" }, { askTool: tool(), signs })).fromOwner.signs, signs);

  const five = [...TOOL.documents, { en: "Marriage certificate" }, { en: "Birth certificate" }];
  const none = [TOOL.documents[0], TOOL.documents[1], { en: "Birth certificate" }];
  for (const documents of [five, none]) {
    const { fromOwner, fromYou } = await papersFor({ group: "eu" }, { askTool: tool({ ...TOOL, documents }) });
    const papers = [...(fromOwner.paper ? [fromOwner.paper] : []), ...fromYou];
    assert.equal(papers.length, documents.length);
    assert.equal(new Set(papers.map((paper) => paper.en)).size, papers.length, "none twice");
    for (const paper of papers) assert.deepEqual(paper, documents.find((one) => one.en === paper.en));
    if (documents === none) assert.equal(fromOwner.paper, null);
  }

  const no = await papersFor({ group: "eu" }, { askTool: tool({ ok: true, applies: false, why_not: "Sample reason.", sources: TOOL.sources }) });
  assert.deepEqual([no.applies, no.why_not, no.sources, no.fromYou], [false, "Sample reason.", TOOL.sources, []]);
});

test("BH-240 the last day is worked out only when a move-in date is known and the deadline can be read safely", async () => {
  const { papersFor } = await load();
  const deadline = async (text, moveIn) => (await papersFor({ group: "eu" }, { askTool: tool({ ...TOOL, deadline: { text } }), moveIn })).deadline;
  const moveIn = "2027-02-01";
  assert.deepEqual(await deadline(TOOL.deadline.text, moveIn), { text: TOOL.deadline.text, move_in: moveIn, last_day: "2027-02-15" });
  for (const text of ["Register within 14 days of moving in.", "Melden Sie sich innerhalb von zwei Wochen an."]) assert.equal((await deadline(text, moveIn)).last_day, "2027-02-15", text);
  const unsafe = [
    [TOOL.deadline.text],
    ["Register within 1 week.", moveIn],
    ["Register soon after moving in.", moveIn],
    ["Register within two weeks, at the latest within 3 months.", moveIn],
    ["Register within 1 month.", moveIn],
  ];
  for (const [text, day] of unsafe) {
    const given = await deadline(text, day);
    assert.deepEqual([given.last_day, given.text], [null, text], text);
  }
});

test("BH-241 the question to the guide is the visitor's own words, cleaned, and nothing else", async () => {
  const { guideAsk } = await load();
  const asked = "My landlord does not give me the paper";
  assert.deepEqual(guideAsk(asked), { request: asked });
  const contact = guideAsk(`${asked}. Write to max@example.org or call 0170 1234567.`);
  assert.doesNotMatch(contact.request, /max@example\.org|0170 1234567/);
  const held = [
    [asked, { clean: () => { throw new Error("broken"); } }],
    [`${asked} max@example.org`, { clean: (text) => text }],
    [""],
    ["a".repeat(301)],
  ];
  for (const [text, options] of held) {
    const given = guideAsk(text, options);
    assert.ok(given.sentence, `a sentence says why: ${text.slice(0, 40)}`);
    assert.ok(!("request" in given), "nothing to send");
  }
});

test("BH-241 the guide's answer is shown whole up to 1,500 characters, with its sources", async () => {
  const { guideAnswer } = await load();
  const answers = JSON.parse(readFileSync(new URL("./fixtures/guide_answers.json", import.meta.url), "utf8"));
  for (const call of ["call_1", "call_2", "call_3"]) {
    const text = answers[call];
    const { words, sources, more } = guideAnswer(text);
    assert.equal(more, false, call);
    assert.ok(!words.includes("*") && !words.includes("]("), "plain text");
    assert.ok(words.length > 600, "not cut at 600");
    const lastTitle = [...text.matchAll(/\[([^\]]+)\]\(https:[^)]+\)/g)].at(-1)[1];
    assert.ok(words.includes(lastTitle), lastTitle);
    const addresses = [...new Set(text.match(/https:\/\/[^\s)\]]+/g))].sort();
    assert.deepEqual(sources.map((source) => source.url).sort(), addresses);
    for (const { title } of sources) assert.ok(title, "a title");
    if (call === "call_1") {
      assert.equal(sources.length, 4);
      assert.ok(addresses.includes("https://www.gesetze-im-internet.de/bmg/__54.html"));
    }
  }
  const links = ["https://guide.example/first", "https://guide.example/second"];
  const long = [
    ...Array.from({ length: 40 }, (_, i) => `This is the invented sentence number ${i + 1} here. `),
    ...links.map((url, i) => `\n* [Invented source ${i + 1}](${url})`),
  ].join("");
  assert.ok(long.length > 1900, `${long.length}`);
  const given = guideAnswer(long);
  assert.ok(given.words.length <= 1500, `${given.words.length}`);
  assert.ok(given.words.endsWith("."), given.words.slice(-40));
  assert.equal(given.more, true);
  assert.deepEqual(given.sources.map((source) => source.url), links);
  assert.ok(guideAnswer("See [x](javascript:alert(1)).").sources.every((source) => !source.url.startsWith("javascript:")));
  const linked = guideAnswer("See the [Official form](https://evil.example).");
  assert.equal(linked.words, "See the Official form.");
  assert.ok(!linked.words.includes("](") && !linked.words.includes("https://evil.example"), linked.words);
  assert.deepEqual(linked.sources, [{ title: "Official form", url: "https://evil.example" }]);
});
