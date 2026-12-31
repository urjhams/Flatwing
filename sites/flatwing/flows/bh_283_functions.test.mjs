// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState, open } from "../js/ui/store.js";
import { pageData } from "../agents/site-actions.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { day } from "../js/ui/views/html.js";
import { action, words } from "./bh_26_page.mjs";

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

test("BH-284 the owner gets the visitor's own words after his yes", async () => {
  const { askOwner } = await import("../js/ui/ask_owner.js");
  const flat = createState().flats.find((f) => f.id === "kreuzberg");
  const question = "I have a dog, do they accept it?";
  const got = [];
  const answer = { ref: "WS-101", known: true, answer: "yes if", condition: "you ask us before you bring it", rule: "Ask us before you bring a dog.", by: "Lindenhof Homes", as_of: DAY };
  const ask = async (request) => (got.push(request), answer);
  const card = await askOwner(flat, question, { consent: false, ask });
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.ok(card.sentence.includes(question));
  assert.deepEqual(await askOwner(flat, question, { consent: true, ask }), answer);
  assert.deepEqual(got, [{ domain: "lindenhof.example", ref: "WS-101", question }]);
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
});

test("BH-285 Clear this up stands only at a claim that differs, and then both statements stand side by side", async () => {
  const { clearUp } = await import("../js/ui/clear_up.js");
  const state = open(createState(), "kreuzberg");
  const claim = { quote: "Gas-Etagenheizung", kind: "heating", place: "building", result: "differs", source: "Berlin city register", date: "2026-12-22" };
  const differs = flatOf(state, "kreuzberg", { claims: [claim] });
  const fits = flatOf(state, "kreuzberg", { claims: [{ ...claim, result: "fits" }] });
  assert.deepEqual(action(flatView(differs), "clear-up").map((b) => b.text), ["Clear this up"]);
  assert.equal(action(flatView(fits), "clear-up").length, 0);
  const statement = "The house has district heating.";
  const data = "The city's register has district heating for this building.";
  const got = [];
  const deps = {
    ask: async (request) => (got.push(request), { ref: request.ref, known: true, statement, kind: "heating", by: "Lindenhof Homes", as_of: DAY }),
    evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data, source: c.source, date: c.date }),
    whichFits: () => "the owner",
  };
  const done = await clearUp(differs, "kreuzberg", claim.quote, deps);
  assert.equal(got[0].ref, "WS-101");
  assert.deepEqual(got[0].claim, { quote: claim.quote, kind: claim.kind, data, source: claim.source, date: claim.date }, "the owner gets the claim with its evidence");
  const html = flatView(done).match(/<section[^>]*data-statements[\s\S]*?<\/section>/)?.[0] ?? "";
  for (const part of [claim.quote, claim.source, day(claim.date), statement, "Lindenhof Homes", day(DAY)]) assert.ok(words(html).includes(part), part);
  assert.match(words(html.match(/<p class="fits"[\s\S]*?<\/p>/)?.[0] ?? ""), /\bowner\b/i, "one line says which one the data fits");
});

test("BH-285 for WS-102 the result is that Lindenhof does not know this flat, with no contradiction", async () => {
  const { clearUp } = await import("../js/ui/clear_up.js");
  const claim = { quote: "Etage: 5. OG", kind: "floor", place: "flat", result: "differs", source: "Berlin city register", date: "2026-12-22" };
  const state = flatOf(createState(), "karlshorst", { claims: [claim] });
  const done = await clearUp(state, "karlshorst", claim.quote, {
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
});

test("BH-287 no site is asked before the visitor's yes", async () => {
  const { askRegister } = await import("../js/ui/ask_register.js");
  const flat = createState().flats.find((f) => f.id === "kreuzberg");
  const asked = [];
  const sites = {
    askOwner: async ({ ref }) => (asked.push(`owner ${ref}`), { answer: "yes", rule: "We sign the Wohnungsgeberbestätigung.", by: "Lindenhof Homes", as_of: DAY }),
    askGuide: async () => (asked.push("guide"), { documents: [], sources: [] }),
  };
  const choice = { group: "non_eu", activity: "employee" };
  const card = await askRegister(flat, { ...choice, consent: false }, sites);
  assert.deepEqual(asked, [], "nothing is sent before the yes");
  assert.ok(card.sentence, "the card says what will be asked");
  await askRegister(flat, { ...choice, consent: true }, sites);
  assert.deepEqual(asked, ["owner WS-101", "guide"]);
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
