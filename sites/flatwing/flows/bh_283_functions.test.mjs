// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState, open } from "../js/ui/store.js";
import { pageData } from "../agents/site-actions.js";
import { listView } from "../js/ui/views/list.js";
import { day } from "../js/ui/views/html.js";
import { action, asText, buttons, standInCard, TAG, visit, words } from "./bh_26_page.mjs";
import { owners } from "./bh_26_seams.mjs";

const { flatView } = await import("../js/ui/views/flat.js"); // after the seams

const view = async (name, fn) => (await import(`../js/ui/views/${name}.js`))[fn];
const DAY = "2026-12-31";
const flatOf = (state, id, more) => ({ ...state, at: id, flats: state.flats.map((f) => (f.id === id ? { ...f, ...more } : f)) });

test("BH-283 a flat shows its three offered questions with their why, and none shows no empty place", () => {
  const offered = [
    { question: "Is there a lift?", why: "The listing says: \"Etage: 2. OG\"." },
    { question: "Are dogs allowed?", why: "The listing says nothing about pets." },
    { question: "What does the heating cost?", why: "The listing says: \"Gas-Etagenheizung\"." },
  ];
  const state = open(createState(), "kreuzberg");
  const html = flatView(state, { questions: () => offered });
  const items = html.match(/<li data-offered[\s\S]*?<\/li>/g) ?? [];
  assert.equal(items.length, 3);
  offered.forEach((o, i) => assert.ok(words(items[i]).includes(o.question) && words(items[i]).includes(o.why), o.question));
  assert.doesNotMatch(flatView(state, { questions: () => [] }), /id="offered"|data-offered/);
  const marked = flatView(state, { questions: () => [{ question: TAG, why: TAG }] });
  asText(marked, "the question and its why");
  const three = [offered[0], offered[1], { question: "Really on offer?", why: "A listing cannot show this about itself.", fact: "genuine" }];
  const own = flatView(state, { questions: () => three }).match(/<li data-offered[\s\S]*?<\/li>/g) ?? [];
  assert.equal(own.length, 3);
  own.forEach((item, i) => {
    assert.equal(buttons(item).length, 1, three[i].question);
    assert.equal(action(item, three[i].fact === "genuine" ? "offer" : "ask-offered").length, 1, three[i].question);
  });
  const marzahn = flatView(open(createState(), "marzahn"), { questions: () => three });
  const check = marzahn.match(/<section[^>]*id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "";
  const first = (check.match(/<li[\s>][\s\S]*?<\/li>/g) ?? []).slice(0, 3);
  assert.equal(first.length, 3);
  first.forEach((item, i) => {
    assert.ok(words(item).includes(three[i].question) && words(item).includes(three[i].why), `first in the list: ${three[i].question}`);
    assert.equal(buttons(item).length, three[i].fact === "genuine" ? 1 : 0, three[i].question);
  });
});

const LINDENHOF = { name: "Lindenhof Homes", domain: "lindenhof.example" };
const ANKOMMEN = { name: "Ankommen registration guide", domain: "ankommen-registration.pages.dev" };
const sample = (id) => createState().flats.find((f) => f.id === id);
const OWNER_ANSWER = { ref: "WS-101", known: true, answer: "yes if", condition: "you ask us before you bring it", rule: "Ask us before you bring a dog.", by: "Lindenhof Homes", as_of: DAY };

test("BH-284 the owner gets the visitor's own words after his yes", async () => {
  const { askOwner } = await import("../js/ui/ask_owner.js");
  const question = "I have a dog, do they accept it?";
  const got = [];
  const ask = async (request) => (got.push(request), OWNER_ANSWER);
  const no = standInCard([false]);
  const refused = await askOwner(sample("kreuzberg"), question, { consent: no.consent, ask });
  assert.deepEqual(no.cards, [{ to: LINDENHOF, sends: { domain: "lindenhof.example", ref: "WS-101", question } }]);
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.equal(refused.sent, false);
  assert.match(refused.sentence, /Nothing was sent/);
  const yes = standInCard();
  assert.deepEqual(await askOwner(sample("kreuzberg"), question, { consent: yes.consent, ask }), OWNER_ANSWER);
  assert.deepEqual(got, [yes.cards[0].sends], "what is sent is what the card showed");
});

test("BH-284 an email address and a phone number in the question do not reach the owner", async () => {
  const { askOwner } = await import("../js/ui/ask_owner.js");
  const question = "I have a dog. Write to max@example.org or call 0170 1234567";
  const got = [];
  const ask = async (request) => (got.push(request), OWNER_ANSWER);
  const card = standInCard();
  await askOwner(sample("kreuzberg"), question, { consent: card.consent, ask });
  assert.equal(got.length, 1);
  for (const sent of [card.cards[0].sends.question, JSON.stringify(got)]) assert.doesNotMatch(sent, /max@example\.org|0170 ?1234567/);
  for (const clean of [() => { throw new Error("broken"); }, (text) => text]) {
    const none = standInCard();
    const result = await askOwner(sample("kreuzberg"), question, { consent: none.consent, ask, clean });
    assert.deepEqual([none.cards.length, got.length], [0, 1], "no card and no request");
    assert.ok(result.sentence?.trim(), "the page says why");
  }
});

test("BH-284 a reply to a question back is cleaned and waits for its own yes", async () => {
  const { replyOwner } = await import("../js/ui/ask_owner.js");
  const question = "How big is your dog?";
  const reply = "He is small. Write to max@example.org or call 0170 1234567";
  const got = [];
  const ask = async (request) => (got.push(request), OWNER_ANSWER);
  const no = standInCard([false]);
  const refused = await replyOwner(sample("kreuzberg"), question, reply, { consent: no.consent, ask });
  assert.deepEqual(no.cards, [{ to: LINDENHOF, sends: { domain: "lindenhof.example", ref: "WS-101", question, reply: no.cards[0]?.sends.reply } }]);
  assert.match(no.cards[0].sends.reply, /He is small/);
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.equal(refused.sent, false);
  assert.match(refused.sentence, /Nothing was sent/);
  const yes = standInCard();
  await replyOwner(sample("kreuzberg"), question, reply, { consent: yes.consent, ask });
  assert.deepEqual(got, [yes.cards[0].sends], "what is sent is what the card showed");
  assert.doesNotMatch(JSON.stringify([yes.cards[0].sends, got]), /max@example\.org|0170 ?1234567/);
  for (const clean of [() => { throw new Error("broken"); }, (text) => text]) {
    const none = standInCard();
    const result = await replyOwner(sample("kreuzberg"), question, reply, { consent: none.consent, ask, clean });
    assert.deepEqual([none.cards.length, got.length], [0, 1], "no card and no request");
    assert.ok(result.sentence?.trim(), "the page says why");
  }
});

test("BH-284 the consent card shows who is asked and exactly what is sent", async () => {
  const consentCardView = await view("consent_card", "consentCardView");
  const sends = { domain: "lindenhof.example", ref: "WS-101", question: "Is there a lift?" };
  const html = consentCardView({ to: LINDENHOF, sends });
  for (const part of [LINDENHOF.name, LINDENHOF.domain, ...Object.values(sends)]) assert.ok(words(html).includes(part), part);
  assert.deepEqual([action(html, "consent-yes"), action(html, "consent-no")].map((found) => found.map((b) => b.text)), [["Send it"], ["Do not send"]]);
  asText(consentCardView({ to: LINDENHOF, sends: { ...sends, question: TAG } }), "a value of sends");
});

test("BH-284 each kind of owner's answer shows with its rule, name and day", async () => {
  const ownerAnswerView = await view("owner_answer", "ownerAnswerView");
  const base = { ref: "WS-101", known: true, rule: "Ask us before you bring a dog.", by: "Lindenhof Homes", as_of: DAY };
  const cases = [
    [{ ...base, answer: "yes" }, /\byes\b/i],
    [{ ...base, answer: "yes if", condition: "you ask us first" }, /\byes,? if\b.*you ask us first/i],
    [{ ...base, answer: "no" }, /\bno\b/i],
    [{ ...base, answer: "a person must answer" }, /a person must answer/i],
  ];
  for (const [answer, said] of cases) {
    const text = words(ownerAnswerView(answer));
    assert.match(text, said, answer.answer);
    for (const part of [base.rule, base.by, day(DAY)]) assert.ok(text.includes(part), `${answer.answer}: ${part}`);
  }
  const back = ownerAnswerView({ ...base, answer: "a person must answer", question: "How big is your dog?" });
  assert.ok(words(back).includes("How big is your dog?"));
  assert.match(back, /<(input|textarea)\b[^>]*id="owner-reply"/);
  assert.ok(words(ownerAnswerView({ ref: "WS-102", known: false })).includes("Lindenhof does not know this flat"));
  for (const part of ["rule", "condition", "question", "by"]) asText(ownerAnswerView({ ...base, answer: "yes if", condition: "you ask us first", [part]: TAG }), part);
});

test("BH-285 Clear this up stands only at a claim that differs, and then both statements stand side by side", async () => {
  const { clearUp } = await import("../js/ui/clear_up.js");
  const state = open(createState(), "kreuzberg");
  const claim = { quote: "Gas-Etagenheizung", kind: "heating", place: "building", result: "differs", source: "Berlin city register", date: "2026-12-22" };
  const differs = flatOf(state, "kreuzberg", { claims: [claim] });
  const fits = flatOf(state, "kreuzberg", { claims: [{ ...claim, result: "fits" }] });
  assert.deepEqual(action(flatView(differs), "clear-up").map((b) => b.text), ["Clear this up"]);
  assert.equal(action(flatView(fits), "clear-up").length, 0);
  for (const other of [{ source: "your wish" }, { place: "about you" }]) {
    assert.equal(action(flatView(flatOf(state, "kreuzberg", { claims: [{ ...claim, ...other }] })), "clear-up").length, 0, JSON.stringify(other));
  }
  const rent = { quote: "Kaltmiete: 1.080 €", kind: "rent", place: "flat", result: "differs", source: "Berliner Mietspiegel 2026", date: "2026-12-22" };
  assert.equal(action(flatView(flatOf(state, "kreuzberg", { claims: [rent] })), "clear-up").length, 0, "a rent claim");
  const noAgent = flatOf(open(createState(), "marzahn"), "marzahn", { claims: [claim] });
  assert.equal(action(flatView(noAgent), "clear-up").length, 0, "an owner without an agent");
  const statement = "The house has district heating.";
  const data = "The city's register has district heating for this building.";
  const got = [];
  const deps = {
    ask: async (request) => (got.push(request), { ref: request.ref, known: true, statement, kind: "heating", by: "Lindenhof Homes", as_of: DAY }),
    evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data, source: c.source, date: c.date }),
    whichFits: () => "the owner",
  };
  const no = standInCard([false]);
  const refused = flatView(await clearUp(differs, "kreuzberg", claim.quote, { ...deps, consent: no.consent }));
  const sends = { ref: "WS-101", claim: { quote: claim.quote, kind: claim.kind, data, source: claim.source, date: claim.date } };
  assert.deepEqual(no.cards, [{ to: LINDENHOF, sends }], "the card shows the claim with its evidence");
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.match(words(refused), /Nothing was sent/);
  assert.equal(action(refused, "clear-up").length, 1, "the button stays at the claim");
  const yes = standInCard();
  const done = await clearUp(differs, "kreuzberg", claim.quote, { ...deps, consent: yes.consent });
  assert.deepEqual(got, [yes.cards[0].sends], "the owner gets what the card showed");
  assert.deepEqual(got[0], sends);
  const html = flatView(done).match(/<section[^>]*data-statements[\s\S]*?<\/section>/)?.[0] ?? "";
  for (const part of [claim.quote, claim.source, day(claim.date), statement, "Lindenhof Homes", day(DAY)]) assert.ok(words(html).includes(part), part);
  assert.match(words(html.match(/<p class="fits"[\s\S]*?<\/p>/)?.[0] ?? ""), /\bowner\b/i, "one line says which one the data fits");
  const marked = await clearUp(differs, "kreuzberg", claim.quote, { ...deps, consent: standInCard().consent, ask: async () => ({ ref: "WS-101", known: true, statement: TAG, kind: "heating", by: "Lindenhof Homes", as_of: DAY }) });
  asText(flatView(marked), "the owner's statement");
});

test("BH-285 nothing is sent for a claim without evidence, and a phone number in a quote is not sent", async () => {
  const { clearUp } = await import("../js/ui/clear_up.js");
  const claim = { quote: "Gas-Etagenheizung, Tel. 0170 1234567", kind: "heating", place: "building", result: "differs", source: "Berlin city register", date: "2026-12-22" };
  const state = flatOf(createState(), "kreuzberg", { claims: [claim] });
  const got = [];
  const ask = async (request) => (got.push(request), { ref: "WS-101", known: false });
  const none = standInCard();
  await clearUp(state, "kreuzberg", claim.quote, { consent: none.consent, ask, evidenceFor: () => null, whichFits: () => "not known" });
  assert.deepEqual([none.cards, got], [[], []]);
  const card = standInCard();
  await clearUp(state, "kreuzberg", claim.quote, { consent: card.consent, ask, evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data: "The city's register has district heating.", source: c.source, date: c.date }), whichFits: () => "not known" });
  assert.match(card.cards[0].sends.claim.quote, /Gas-Etagenheizung/);
  assert.doesNotMatch(JSON.stringify([card.cards[0].sends, got]), /0170 ?1234567/);
  assert.deepEqual(got, [card.cards[0].sends]);
});

test("BH-285 for WS-102 the result is that Lindenhof does not know this flat, with no contradiction", async () => {
  const { clearUp } = await import("../js/ui/clear_up.js");
  const claim = { quote: "Etage: 5. OG", kind: "floor", place: "flat", result: "differs", source: "Berlin city register", date: "2026-12-22" };
  const state = flatOf(createState(), "karlshorst", { claims: [claim] });
  const done = await clearUp(state, "karlshorst", claim.quote, {
    consent: standInCard().consent,
    ask: async () => ({ ref: "WS-102", known: false }),
    evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data: "The city's register has 3 floors for this building.", source: c.source, date: c.date }),
    whichFits: () => assert.fail("nothing is compared"),
  });
  const html = flatView(done);
  assert.ok(words(html).includes("Lindenhof does not know this flat"));
  assert.doesNotMatch(html, /data-statements|class="fits"/);
});

test("BH-286 too early to ask shows each thing with its stage, file and page, and the flat is not praised", () => {
  const note = "This is guidance by the data protection authorities, not legal advice.";
  // The result of tooEarly (lane tasks).
  const early = {
    noPraise: true, note,
    lines: [
      { thing: "id_copy", quote: "eine Kopie Ihres Ausweises", answer: "not at viewing", file: "invented_table.pdf", page: 3, says: "Not allowed at a viewing. The guidance names no later stage for it." },
      { thing: "smoking", quote: "Rauchen Sie?", answer: "not covered", from: "not covered", file: "invented_table.pdf", page: 4, says: "This is not covered by the guidance." },
    ],
  };
  const start = createState();
  const only = { ...start, at: "list", flats: [{ ...start.flats.find((f) => f.id === "kreuzberg"), open: [] }] };
  assert.match(words(listView(only)), /Go and see it/, "premise: without F4 the flat wins");
  const state = flatOf(only, "kreuzberg", { early });
  const html = flatView(state);
  assert.match(words(html), /Too early to ask/);
  const lines = html.match(/<li data-early[\s\S]*?<\/li>/g) ?? [];
  assert.equal(lines.length, 2);
  for (const part of ["eine Kopie Ihres Ausweises", early.lines[0].says, "invented_table.pdf", "3"]) assert.ok(words(lines[0]).includes(part), part);
  for (const part of ["Rauchen Sie?", early.lines[1].says, "invented_table.pdf", "4"]) assert.ok(words(lines[1]).includes(part), part);
  assert.doesNotMatch(words(html), /Not yet|no stage/);
  assert.doesNotMatch(words(lines[1]), /not allowed/i);
  asText(flatView(flatOf(only, "kreuzberg", { early: { ...early, lines: [{ ...early.lines[0], quote: TAG }] } })), "the listing's words");
  assert.ok(words(html).includes(note));
  assert.doesNotMatch(words(html.match(/<h2>[\s\S]*?<\/h2>/)?.[0] ?? ""), /\bgood\b|\bgreat\b|go and see/i);
  assert.doesNotMatch(words(listView({ ...state, at: "list" })), /Go and see it/);
  // What goes to the assistant with every question.
  assert.doesNotMatch(pageData(flatOf(only, "kreuzberg", {})), /do not praise/i, "premise: nothing forbids it without F4");
  assert.match(pageData(state), /do not praise/i, "open flat");
  assert.match(pageData({ ...state, at: "list" }), /do not praise/i, "All flats");
});

const SENTENCE = "Will the owner sign the Wohnungsgeberbestätigung? You need it to register.";
const SIGNED = { ref: "WS-101", known: true, answer: "yes", rule: "We sign the Wohnungsgeberbestätigung.", by: "Lindenhof Homes", as_of: DAY };
const headline = (html) => words(html.match(/<h2>[\s\S]*?<\/h2>/)?.[0] ?? "");
/** The entry on the running page, up to what follows it. */
const entryOf = (html) => {
  const from = html.indexOf('id="register-here"'), to = html.indexOf('id="viewing-check"', from);
  return from < 0 ? "" : html.slice(html.lastIndexOf("<", from), to < 0 ? html.length : html.lastIndexOf("<", to));
};

test("BH-287 step 1 shows its sentence and what the owner said, and a no stands in the headline", async (t) => {
  const registerEntryView = await view("register_here", "registerEntryView");
  const state = open(createState(), "kreuzberg");
  const fresh = registerEntryView(state.flats.find((f) => f.id === "kreuzberg"), state);
  assert.ok(words(fresh).includes(SENTENCE));
  assert.match(words(fresh), /not asked yet/);
  assert.equal(action(fresh, "register-owner").length, 1);
  assert.equal(action(fresh, "register-group").length, 0);
  const marzahn = open(createState(), "marzahn");
  const hers = registerEntryView(marzahn.flats.find((f) => f.id === "marzahn"), marzahn);
  assert.ok(words(hers).includes(SENTENCE));
  assert.match(words(hers), /not asked yet/);
  assert.equal(action(hers, "register-owner").length, 0);
  assert.ok(!words(flatView(marzahn).match(/<section[^>]*id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "").includes(SENTENCE)); // once, under the entry (lead ruling of 2 January)

  const kept = state.flats.find((f) => f.id === "kreuzberg");
  const signed = words(registerEntryView({ ...kept, signs: SIGNED }, state));
  for (const part of ["signs it", SIGNED.rule, "Lindenhof", day(DAY)]) assert.ok(signed.includes(part), part);

  // What the owner said, on the running page: the flat keeps it in flat.signs (contract "Can I register here?").
  const asked = async (answer) => {
    const page = await visit(t, { lanes: { askPeer: async () => answer } });
    await page.press("open", "kreuzberg");
    await page.click("register-owner");
    await page.click("consent-yes");
    const html = page.byId("pages").innerHTML;
    return { html, entry: entryOf(html) };
  };
  const yes = await asked(SIGNED);
  for (const part of ["signs it", SIGNED.rule, "Lindenhof", day(DAY)]) assert.ok(words(yes.entry).includes(part), part);
  const no = await asked({ ...SIGNED, answer: "no", rule: "We do not sign it." });
  assert.match(words(no.entry), /does not/);
  for (const part of ["will not sign the Wohnungsgeberbestätigung", "Lindenhof", day(DAY)]) assert.ok(headline(no.html).includes(part), part);
  const unknown = await asked({ ref: "WS-101", known: false });
  assert.ok(words(unknown.entry).includes("The owner named in the listing does not know this flat."));
  assert.doesNotMatch(words(unknown.entry), /not known/i);
  const marked = await asked({ ...SIGNED, rule: TAG });
  asText(marked.entry, "the rule");

  const page = await visit(t, { lanes: {} });
  await page.press("open", "kreuzberg");
  page.byId("reply").value = "Nein, die Wohnungsgeberbestätigung unterschreibe ich nicht.";
  await page.press("read");
  await page.press("heard", "yes");
  for (const part of ["will not sign the Wohnungsgeberbestätigung", "from the owner's reply", day(new Date().toISOString().slice(0, 10))]) {
    assert.ok(headline(page.byId("pages").innerHTML).includes(part), part);
  }
});

test("BH-287 no site is asked before the visitor's yes", async () => {
  const { askSigns } = await import("../js/ui/ask_register.js");
  const got = [];
  const ask = async (request) => (got.push(request), SIGNED);
  const no = standInCard([false]);
  const refused = await askSigns(sample("kreuzberg"), { consent: no.consent, ask });
  const sends = { domain: "lindenhof.example", ref: "WS-101", question: "Will the owner sign the Wohnungsgeberbestätigung?" };
  assert.deepEqual(no.cards, [{ to: LINDENHOF, sends }]);
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.equal(refused.sent, false);
  assert.match(refused.sentence, /Nothing was sent/);
  const yes = standInCard();
  await askSigns(sample("kreuzberg"), { consent: yes.consent, ask });
  assert.deepEqual(got, [yes.cards[0].sends]);
  assert.deepEqual(got[0], sends);
});

const PAPERS = [{ en: "Passport or ID card", de: "Reisepass oder Ausweis" }, { en: "Registration form", de: "Anmeldeformular" }];
const TOOL = { ok: true, applies: true, checked: "2026-12-30", deadline: { text: "Register within two weeks of moving in." }, documents: PAPERS, sources: [{ title: "service.berlin.de", url: "https://service.berlin.de/anmeldung" }] };

test("BH-324 Ankommen's time limit starts at the yes on its card", async () => {
  const { askPapers } = await import("../js/ui/ask_register.js");
  const consent = () => new Promise((done) => setTimeout(() => done(true), 60));
  const result = await askPapers({ group: "non_eu" }, { consent, askTool: async () => TOOL, waitMs: 20 });
  assert.deepEqual(result.fromYou.map((p) => p.en).filter((en) => PAPERS.some((p) => p.en === en)).length > 0, true, "the papers are there");
  assert.equal(result.said, undefined);
});

test("BH-324 the card shows exactly the group and Job: other, and the checklist takes its papers from the tool", async () => {
  const { askPapers } = await import("../js/ui/ask_register.js");
  const consentCardView = await view("consent_card", "consentCardView");
  const checklistView = await view("register_here", "checklistView");
  const about = { group: "non_eu", moveIn: "2027-02-01" };
  const got = [];
  const askTool = async (request) => (got.push(request), TOOL);
  const no = standInCard([false]);
  const refused = await askPapers(about, { consent: no.consent, askTool });
  assert.equal(no.cards[0].to.name, "Ankommen registration guide");
  assert.deepEqual(no.cards[0].sends, { group: "non_eu", activity: "other" });
  assert.deepEqual(got, [], "nothing is called");
  assert.equal(refused.sent, false);
  assert.match(refused.sentence, /Nothing was sent/);
  const bare = standInCard([false]);
  await askPapers({ group: "non_eu" }, { consent: bare.consent, askTool });
  assert.deepEqual(bare.cards[0].sends, { group: "non_eu", activity: "other" }, "without a move-in date");

  let calls = -1;
  const yes = standInCard();
  const result = await askPapers(about, { consent: async (card) => ((calls = got.length), yes.consent(card)), askTool });
  assert.equal(calls, 0, "not before the yes");
  assert.deepEqual(got, [{ step: "anmeldung", group: "non_eu", activity: "other" }]);
  const box = words(consentCardView(yes.cards[0]).match(/class="[^"]*\bsent\b[\s\S]*?(?=<button|<details|$)/)?.[0] ?? "");
  for (const part of ["Not an EU citizen", "Job: other (not asked)"]) assert.ok(box.includes(part), part);

  const html = checklistView(result);
  const text = words(html);
  const order = ["From the owner", "From you", ...result.fromYou.map((p) => p.en), TOOL.deadline.text, "Last day to register: 15 Feb 2027", "service.berlin.de", day(TOOL.checked)].map((part) => text.indexOf(part));
  assert.ok(result.fromYou.length, "papers");
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `in this order: ${text}`);
  assert.doesNotMatch(words(checklistView({ ...result, deadline: { ...result.deadline, last_day: null } })), /Last day/);
  const unknown = checklistView({ ...result, fromOwner: { ...result.fromOwner, signs: { state: "does not know this flat" } } });
  assert.ok(words(unknown).includes("The owner named in the listing does not know this flat."));
  const failed = await askPapers(about, { consent: standInCard().consent, askTool: async () => { throw new Error("down"); } });
  const silent = words(checklistView(failed));
  assert.match(silent, /Ankommen did not answer/);
  for (const paper of PAPERS) assert.ok(!silent.includes(paper.en), paper.en);
  asText(checklistView({ ...result, fromYou: [{ en: TAG, de: TAG }] }), "a paper");
  asText(checklistView({ ...result, sources: [{ title: TAG, url: "https://service.berlin.de" }] }), "a source's title");
  const script = checklistView({ ...result, sources: [{ title: "Invented", url: "javascript:alert(1)" }] });
  assert.doesNotMatch(script, /<a\b[^>]*javascript:/i);
  assert.ok(words(script).includes("javascript:alert(1)"), "shown as text");
});

test("BH-288 the rent bar stands between two marks with source and date, and a missing mark is not known", async () => {
  const rentMarksView = await view("rent_marks", "rentMarksView");
  // The result of rentMarks (lane tasks). The view turns each mark's position into the words beside it.
  const official = { name: "official range", known: true, from: 468, to: 684, source: "invented official table", date: "2026-05-01", position: "above" };
  const asking = { name: "GUTHMANN asking rents", known: true, from: 1008, to: 1008, source: "invented GUTHMANN page", date: "2026-11-01", position: "below" };
  const bar = { eur_month: 842 };
  const both = rentMarksView({ bar, marks: [official, asking] });
  assert.equal(both.match(/data-mark=/g)?.length, 2);
  assert.match(both, /data-bar/);
  for (const part of [official.source, day(official.date), asking.source, day(asking.date)]) assert.ok(words(both).includes(part), part);
  assert.match(words(both), /\babove\b/i, "where the bar stands against the official range");
  assert.match(words(both), /\bbelow\b/i, "where the bar stands against the asking rents");
  const why = "GUTHMANN did not answer.";
  const one = rentMarksView({ bar, marks: [official, { name: "GUTHMANN asking rents", known: false, why }] });
  assert.equal(one.match(/data-mark=/g)?.length, 1);
  assert.match(words(one), /not known/i);
  assert.ok(words(one).includes(why));
  asText(rentMarksView({ bar, marks: [{ ...official, source: TAG }] }), "a mark's source");
  asText(rentMarksView({ bar, marks: [{ name: "GUTHMANN asking rents", known: false, why: TAG }] }), "why a mark is not known");
  for (const position of ["above", "inside", "below"]) {
    const html = rentMarksView({ bar, marks: [{ ...official, position }] });
    assert.ok(words(html).includes(`${position} the official range`), position);
    assert.doesNotMatch(words(html), /\b(differs|fits)\b/i, position);
  }
  const inside = { bar, marks: [{ ...official, position: "inside" }] };
  const year = words(rentMarksView(inside, { words: "depends on the year built" }));
  assert.ok(year.includes("depends on the year built"));
  assert.ok(!year.includes("inside the official range"));
  const plain = rentMarksView(inside, { plain: true });
  assert.doesNotMatch(plain, /data-tone="good"/);
  assert.doesNotMatch(words(plain), /\b(good|fair|cheap|great)\b/i);
});
