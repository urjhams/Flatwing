// BH-319 to BH-322: a flat whose owner has no agent, a pasted reply, the question itself, and a silent agent.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { day } from "../js/ui/views/html.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, asText, soon, standInCard, TAG, visit, words } from "./bh_26_page.mjs";
import { byId, element, items, NOW, realLanes } from "./owner_page.mjs";

const FIRST = "This owner has no agent yet. Ask these yourself, then paste the reply here.";
const SILENT = "Lindenhof did not answer. Ask these yourself, then paste the reply here.";
const listSites = () => (directory.lines ??= readDirectory(JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"))).lines);
const view = (id, more, options) => {
  const state = open(createState(), id);
  return flatView({ ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, ...more } : f)) }, options);
};
const noAgent = (html) => words(element(html, /<p\b[^>]*class="[^"]*\bno-agent\b/));
const FLOOR = { quote: "Etage: 5. OG", kind: "floor", place: "flat", result: "differs", source: "Berlin city register of buildings (ALKIS, field aog)", date: "2026-12-22" };
const DATA = "The city's register has 20 floors for this building.";

test("BH-319 a flat whose owner has no agent says so once and shows the list, the reply field and the closed fold", async () => {
  listSites();
  const { openQuestions } = await import("../js/ui/views/owner.js");
  const html = view("marzahn");
  const section = byId(html, "owner-knows");
  assert.match(words(element(section, /<h3\b/)), /Only the owner knows/);
  assert.equal(noAgent(section), FIRST);
  assert.equal(words(html).split(FIRST).length, 2, "once in the whole page");
  const order = [/class="no-agent"/, /id="viewing-check"/, /id="reply"/, /id="register-here"/, /class="card-code"/].map((part) => section.search(part));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `in order: ${order}`);
  const list = byId(section, "viewing-check");
  assert.match(words(list), /Check at the viewing/);
  const open_ = openQuestions(createState().flats.find((f) => f.id === "marzahn"));
  assert.equal(items(list).length, open_.filter((q) => q.fact !== "signs").length, "one entry for each open question but step 1, which stands under its own entry");
  assert.ok(!words(list).includes("Wohnungsgeberbestätigung"));
  assert.ok(words(list).includes("Pets allowed?"));
  const fold = element(section, /<details\b[^>]*class="card-code"/);
  assert.doesNotMatch(fold.slice(0, fold.indexOf(">")), /\sopen\b/);
  assert.equal(words(element(fold, /<summary\b/)), "I have a code from the owner");
  assert.match(fold, /<input\b/);
  assert.doesNotMatch(section, /id="ask-owner"|disabled|aria-disabled|data-action="copy"/);
  assert.deepEqual((section.match(/<button\b[^>]*class="[^"]*\bq\b[^"]*"[^>]*>/g) ?? []).filter((b) => !/data-id="genuine"/.test(b)), []);
  assert.equal(words(html).split("Check at the viewing").length, 2, "the title stands once");
  assert.ok(words(html).includes("Is this rent normal?"));
  assert.equal(noAgent(view("kreuzberg")), "");
  assert.ok(!words(view("kreuzberg")).includes(FIRST));

  const two = [{ question: "Is there a lift?", why: "The listing names a high floor." }, { question: "Is there a cellar?", why: "The listing says nothing about it." }];
  const entries = items(byId(view("marzahn", {}, { questions: () => two }), "viewing-check"));
  two.forEach((q, i) => assert.ok(words(entries[i]).includes(q.question) && words(entries[i]).includes(q.why), q.question));
});

test("BH-320 a pasted reply fills in what it answers, with from the owner's reply and the day", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const TODAY = day("2026-12-31");
  const calls = [];
  const lanes = await realLanes(calls);
  const page = await visit(t, { lanes });
  await page.press("open", "marzahn");
  const shown = () => page.byId("pages").innerHTML;
  const list = () => words(byId(shown(), "viewing-check"));
  const paste = async (text) => {
    page.byId("reply").value = text;
    await page.press("read");
    assert.ok(words(shown()).includes("I read this. Right?"), text);
    assert.doesNotMatch(words(shown()), /I read:/);
    assert.deepEqual(action(shown(), "heard").map((b) => [/data-id="([^"]*)"/.exec(b.attrs)?.[1], b.text]), [["yes", "Yes, tick it off"], ["no", "No"]]);
    await page.press("heard", "yes");
  };
  const fetched = page.fetched.length;

  const field = shown().search(/id="reply"/);
  for (const line of ["Got a reply?", "Paste it, and I tick off what it answers."]) assert.ok(words(shown().slice(0, shown().lastIndexOf("<", field))).includes(line), line);
  assert.ok(list().includes("Pets allowed?"));
  await paste("Haustiere sind erlaubt.");
  const answered = words(byId(shown(), "owner-said"));
  for (const part of ["Pets", "from the owner's reply", TODAY]) assert.ok(answered.includes(part), part);
  assert.ok(!list().includes("Pets allowed?"));

  assert.ok(words(byId(shown(), "register-here")).includes("not asked yet"), "premise: step 1 is open");
  assert.ok(!list().includes("Wohnungsgeberbestätigung"));
  await paste("Ja, die Wohnungsgeberbestätigung unterschreibe ich.");
  const step = words(byId(shown(), "register-here"));
  for (const part of ["signs it", "from the owner's reply", TODAY]) assert.ok(step.includes(part), part);
  assert.ok(!list().includes("Wohnungsgeberbestätigung"));

  const early = "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises.";
  await paste(early);
  assert.ok(words(shown()).includes("Too early to ask") && words(shown()).includes(early));

  const parts = () => ["owner-said", "viewing-check", "register-here"].map((id) => byId(shown(), id));
  const before = parts();
  page.byId("reply").value = "Rufen Sie mich an.";
  await page.press("read");
  assert.deepEqual(parts(), before, "nothing changes");
  assert.match(shown(), /role="status"[^>]*data-reply|data-reply[^>]*role="status"/, "one sentence says why");
  assert.equal(page.fetched.length, fetched, "no request was written down");
  assert.deepEqual(calls, []);
});

test("BH-321 without an agent the question itself stands in place of Clear this up", async () => {
  listSites();
  const { clearUpQuestion } = await import("../js/ui/clear_up.js");
  const evidence = { quote: FLOOR.quote, kind: "floor", data: DATA, source: FLOOR.source, date: FLOOR.date };
  const question = `The listing says "Etage: 5. OG". ${DATA} Which is right?`;
  assert.equal(clearUpQuestion(evidence), question);
  const html = view("marzahn", { claims: [FLOOR] });
  const at = items(html).find((li) => /data-result=/.test(li) && words(li).includes(FLOOR.quote)) ?? "";
  const ask = words(element(at, /<p\b[^>]*class="[^"]*\bask-this\b/));
  assert.equal(ask, question);
  for (const part of [FLOOR.quote, "20 floors", FLOOR.source, day(FLOOR.date)]) assert.ok(words(at).includes(part), part);
  assert.doesNotMatch(html, /data-action="clear-up"/);
  assert.equal(words(byId(html, "viewing-check")).split(question).length, 2, "once");
  const rent = { quote: "Kaltmiete: 450 €", kind: "rent", place: "flat", result: "differs", source: "Berliner Mietspiegel 2026", date: "2025-09-01" };
  assert.doesNotMatch(view("marzahn", { claims: [rent] }), /ask-this/);
  asText(element(view("marzahn", { claims: [{ ...FLOOR, quote: TAG }] }), /<p\b[^>]*class="[^"]*\bask-this\b/), "a quote");
});

test("BH-322 an owner's agent that does not answer falls back to the view of a flat without an agent", async () => {
  listSites();
  const { askOwner, replyOwner, OWNER_WAIT_MS } = await import("../js/ui/ask_owner.js");
  const { clearUp } = await import("../js/ui/clear_up.js");
  const { askSigns } = await import("../js/ui/ask_register.js");
  assert.equal(OWNER_WAIT_MS, 10000);
  const flat = createState().flats.find((f) => f.id === "kreuzberg");
  const state = open(createState(), "kreuzberg");
  const differs = { ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, claims: [FLOOR] } : f)) };
  const deps = { evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data: DATA, source: c.source, date: c.date }), whichFits: () => "not known" };
  const SILENCE = { silent: true, by: "Lindenhof", sentence: "Lindenhof did not answer." };
  let sent;
  for (const fail of [() => new Promise(() => {}), async () => { throw new Error("down"); }]) {
    const calls = {
      askOwner: (more) => askOwner(flat, "Is there a lift?", more),
      replyOwner: (more) => replyOwner(flat, "I have a dog.", "It is small.", more),
      clearUp: (more) => clearUp(differs, "kreuzberg", FLOOR.quote, { ...deps, ...more }),
      askSigns: (more) => askSigns(flat, more),
    };
    for (const [name, call] of Object.entries(calls)) {
      let count = 0;
      const start = Date.now();
      const result = await call({ consent: standInCard().consent, ask: () => (count++, fail()), waitMs: 20 });
      assert.ok(Date.now() - start < 1000, name);
      // clearUp gives the page's state (BH-285): the silence stands on its flat.
      if (name === "clearUp") {
        assert.deepEqual(result.flats.find((f) => f.id === "kreuzberg").silent, { by: "Lindenhof", sentence: "Lindenhof did not answer." }, name);
        sent = result;
      } else assert.deepEqual({ silent: result.silent, by: result.by, sentence: result.sentence }, SILENCE, name);
      assert.equal(count, 1, name);
    }
  }
  const answer = { ref: "WS-101", known: true, answer: "yes", rule: "A rule.", by: "Lindenhof Homes", as_of: "2026-12-31" };
  const slow = async () => new Promise((done) => setTimeout(() => done(true), 60));
  assert.deepEqual(await askOwner(flat, "Is there a lift?", { consent: slow, ask: async () => answer, waitMs: 20 }), answer, "the time to read the card is not counted");

  const html = flatView(sent);
  assert.equal(noAgent(html), SILENT);
  assert.doesNotMatch(html, /id="ask-owner"|data-action="(register-owner|clear-up)"/);
  assert.ok(words(byId(html, "viewing-check")).includes("Which is right?"), "the question that was sent");
  assert.match(html, /id="reply"/);
  assert.match(html, /class="card-code"/);
  const unknown = await clearUp({ ...differs, at: "karlshorst", flats: differs.flats.map((f) => (f.id === "karlshorst" ? { ...f, claims: [FLOOR] } : f)) }, "karlshorst", FLOOR.quote, { ...deps, consent: standInCard().consent, ask: async () => ({ ref: "WS-102", known: false }) });
  assert.ok(words(flatView(unknown)).includes("does not know this flat"));
  assert.equal(noAgent(flatView(unknown)), "");
});

test("BH-322 on the running page a silent owner's agent brings the view of a flat without an agent, for a typed question and for step 1", async (t) => {
  listSites();
  const silent = async () => {
    const page = await visit(t, { lanes: { askPeer: async () => { throw new Error("down"); } } });
    await page.press("open", "kreuzberg");
    return page;
  };
  const check = (page, sent) => {
    const html = page.byId("pages").innerHTML;
    assert.equal(noAgent(html), SILENT);
    assert.doesNotMatch(html, /id="ask-owner"|data-action="register-owner"/);
    assert.match(html, /id="reply"/);
    assert.match(html, /class="card-code"/);
    // Step 1 stands under its own entry alone (lead ruling of 2 January); every other question is in the list.
    const step1 = sent.includes("Wohnungsgeberbestätigung");
    assert.ok(words(byId(html, step1 ? "register-here" : "viewing-check")).includes(sent), sent);
    if (step1) assert.ok(!words(byId(html, "viewing-check")).includes(sent), sent);
  };

  const typed = await silent();
  typed.byId("owner-question").value = "Is there a lift?";
  await typed.fire("submit", { target: typed.byId("ask-owner"), preventDefault() {} });
  await typed.click("consent-yes");
  await soon();
  check(typed, "Is there a lift?");

  const step = await silent();
  await step.click("register-owner");
  await step.click("consent-yes");
  await soon();
  check(step, "Will the owner sign the Wohnungsgeberbestätigung?");
});
