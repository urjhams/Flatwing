// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState, open } from "../js/ui/store.js";
import { pageData } from "../agents/site-actions.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { day } from "../js/ui/views/html.js";
import { action, asText, standInCard, TAG, words } from "./bh_26_page.mjs";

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
      { thing: "id copy", quote: "eine Kopie Ihres Ausweises", answer: "not yet", from: "chosen", file: "invented_table.pdf", page: 3, says: "Not yet. It may be asked at the stage chosen." },
      { thing: "smoking", quote: "Rauchen Sie?", answer: "not covered", from: "not covered", file: "invented_table.pdf", page: 4, says: "This is not covered by the two files." },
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
  for (const part of ["eine Kopie Ihres Ausweises", "Not yet", "chosen", "invented_table.pdf", "3"]) assert.ok(words(lines[0]).includes(part), part);
  for (const part of ["Rauchen Sie?", "not covered", "invented_table.pdf", "4"]) assert.ok(words(lines[1]).includes(part), part);
  assert.doesNotMatch(words(lines[1]), /not allowed/i);
  assert.ok(words(html).includes(note));
  assert.doesNotMatch(words(html.match(/<h2>[\s\S]*?<\/h2>/)?.[0] ?? ""), /\bgood\b|\bgreat\b|go and see/i);
  assert.doesNotMatch(words(listView({ ...state, at: "list" })), /Go and see it/);
  // What goes to the assistant with every question.
  assert.doesNotMatch(pageData(flatOf(only, "kreuzberg", {})), /do not praise/i, "premise: nothing forbids it without F4");
  assert.match(pageData(state), /do not praise/i, "open flat");
  assert.match(pageData({ ...state, at: "list" }), /do not praise/i, "All flats");
});

test("BH-287 can I register here shows the owner's part, then Ankommen's papers or that it did not answer", async () => {
  const registerView = await view("register_here", "registerView");
  const owner = { answer: "yes", rule: "We sign the Wohnungsgeberbestätigung.", by: "Lindenhof Homes", as_of: DAY };
  // The result of canRegister (lane tasks): the owner's answer, then Ankommen's reply or null and what was said.
  const guide = { documents: [{ en: "Passport or ID card", de: "Reisepass oder Ausweis" }], sources: [{ title: "service.berlin.de", url: "https://service.berlin.de/anmeldung" }], checked: "2026-12-30" };
  const full = words(registerView({ owner, guide }));
  const order = [owner.rule, "Passport or ID card", "service.berlin.de"].map((part) => full.indexOf(part));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `owner first: ${full}`);
  assert.ok(full.includes(owner.by) && full.includes(day(DAY)));
  const alone = words(registerView({ owner, guide: null, said: "Ankommen did not answer." }));
  assert.ok(alone.includes(owner.rule));
  assert.match(alone, /Ankommen did not answer/);
  assert.doesNotMatch(alone, /Passport/);
  asText(registerView({ owner: { ...owner, rule: TAG }, guide }), "the rule");
  asText(registerView({ owner, guide: { ...guide, documents: [{ en: TAG, de: TAG }] } }), "a paper");
});

test("BH-287 no site is asked before the visitor's yes", async () => {
  const { askRegister } = await import("../js/ui/ask_register.js");
  const choice = { group: "non_eu", activity: "employee" };
  const run = async (answers) => {
    const log = [], got = {};
    const card = standInCard(answers, log);
    const owner = { answer: "yes", rule: "We sign the Wohnungsgeberbestätigung.", by: "Lindenhof Homes", as_of: DAY };
    const result = await askRegister(sample("kreuzberg"), choice, {
      consent: card.consent,
      askOwner: async (request) => (log.push("owner"), (got.owner = request), owner),
      askGuide: async (request) => (log.push("guide"), (got.guide = request), { documents: [], sources: [] }),
    });
    return { log, got, result, cards: card.cards, owner };
  };

  const both = await run([]);
  assert.deepEqual(both.log, ["card Lindenhof Homes", "owner", "card Ankommen registration guide", "guide"]);
  assert.deepEqual(both.cards.map((c) => c.to), [LINDENHOF, ANKOMMEN]);
  assert.deepEqual(Object.keys(both.got.owner).sort(), ["question", "ref"], "no group and no activity");
  assert.equal(both.got.owner.ref, "WS-101");
  assert.match(both.got.owner.question, /Wohnungsgeberbestätigung/);
  assert.deepEqual(both.got.owner, both.cards[0].sends);
  assert.deepEqual(both.got.guide, choice, "no reference of the flat");
  assert.deepEqual(both.got.guide, both.cards[1].sends);

  const first = await run([false]);
  assert.deepEqual(first.log, ["card Lindenhof Homes"], "nothing is called and there is no second card");
  assert.equal(first.result.sent, false);
  assert.match(first.result.sentence, /Nothing was sent/);

  const second = await run([true, false]);
  assert.deepEqual(second.log, ["card Lindenhof Homes", "owner", "card Ankommen registration guide"]);
  assert.deepEqual([second.result.owner, second.result.guide], [second.owner, null]);
  assert.match(second.result.said, /Ankommen/);
  assert.match(second.result.said, /not asked/);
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
});
