// Order of 2 January 2027, part A: the owner's answers stay and the counts go down; GUTHMANN can be asked where it was not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { claimHeard, toAsk } from "../js/ui/views/claims.js";
import { clearUp } from "../js/ui/clear_up.js";
import { flatView } from "../js/ui/views/flat.js";
import { rentMarksView } from "../js/ui/views/rent_marks.js";
import { nearAsk } from "../js/ui/views/rent.js";
import { ownerAnswerView } from "../js/ui/views/owner_answer.js";
import { signsWords } from "../js/ui/views/register_here.js";
import { directory, readDirectory } from "../js/directory.js";
import { visit, words } from "./bh_26_page.mjs";

const listSites = () => (directory.lines ??= readDirectory(JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"))).lines);
const answer = (more) => ({ ref: "WS-101", known: true, by: "Lindenhof Homes", as_of: "2027-01-02", ...more });

test("every answer stays readable with its question, and a new one takes no older one's place", async (t) => {
  listSites();
  const said = [answer({ answer: "yes", rule: "There is a lift." }), answer({ answer: "a person must answer" })];
  const page = await visit(t, { lanes: { askPeer: async () => said.shift() } });
  await page.press("open", "kreuzberg");
  for (const question of ["Is there a lift?", "How is the cold rent worked out?"]) {
    page.byId("owner-question").value = question;
    await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
    await page.click("consent-yes");
  }
  const shown = words(page.byId("pages").innerHTML);
  for (const part of ["Is there a lift?", "There is a lift.", "How is the cold rent worked out?", "A person must answer."]) assert.ok(shown.includes(part), part);
  assert.ok(shown.indexOf("How is the cold rent") < shown.indexOf("Is there a lift?"), "newest first");
  assert.match(shown, /1 answered/, "the person who must answer closes nothing");
});

test("an answered question and claim are counted no more; a person who must answer closes nothing", () => {
  listSites();
  const claim = (quote, kind) => ({ quote, kind, place: "flat", result: "differs", source: "Berlin", date: "2026-01-01" });
  const claims = [claim("Balkon", "balcony"), claim("ruhig", "quiet"), claim("Erbaut: 1925", "year built")];
  const view = (more) => {
    const state = open(createState(), "kreuzberg");
    const flats = state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, claims, ...more } : f));
    return { flat: flats.find((f) => f.id === "kreuzberg"), html: flatView({ ...state, flats }) };
  };
  const count = (html) => Number(/(\d+) open/.exec(words(html))?.[1]);
  const before = view({});
  const question = /data-action="ask-offered" data-id="([^"]+)"/.exec(before.html)[1];
  assert.equal(toAsk(before.flat), "3 things to ask about.");
  const closed = view({ answers: [{ question, answer: answer({ answer: "no", rule: "A rule." }) }], cleared: { ruhig: { statement: "The bedroom is on the yard.", by: "Lindenhof Homes" } } });
  assert.equal(toAsk(closed.flat), "One thing to ask about.");
  assert.ok(count(closed.html) < count(before.html), `${count(closed.html)} open after ${count(before.html)}`);
  assert.ok(!closed.html.includes(`data-action="ask-offered" data-id="${question}"`));
  const nothing = view({ answers: [{ question, answer: answer({ answer: "a person must answer" }) }, { question, sentence: "Lindenhof did not answer.", date: "2027-01-02" }], cleared: { ruhig: { statement: "A person of our team must answer this." }, Balkon: { sentence: "Lindenhof did not answer." } } });
  assert.equal(toAsk(nothing.flat), "3 things to ask about.");
  assert.equal(count(nothing.html), count(before.html));
});

const claim = (quote, kind, more) => ({ quote, kind, place: "flat", result: "differs", source: "Berlin", date: "2026-01-01", ...more });
const kreuzberg = (claims, more) => {
  const state = open(createState(), "kreuzberg");
  const flats = state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, claims, ...more } : f));
  return { state: { ...state, flats }, flat: flats.find((f) => f.id === "kreuzberg"), html: () => flatView({ ...state, flats }) };
};
const yes = answer({ answer: "yes", rule: "A rule." });
const said = (statement, fits = "not known") => ({ statement, by: "Lindenhof Homes", fits });

test("an answered offered question takes its claim out of the headline, a rent claim too", () => {
  listSites();
  const claims = [claim("Baujahr 1925", "year built"), claim("3. OG", "floor"), claim("Kaltmiete 900 €", "rent")];
  const answers = ["When was the building built?", "Which floor is the flat on?"].map((question) => ({ question, answer: yes }));
  assert.equal(toAsk(kreuzberg(claims, { answers }).flat), "One thing to ask about.");
  assert.equal(toAsk(kreuzberg(claims, { answers: [...answers, { question: "How is the cold rent worked out?", answer: yes }] }).flat), null);
});

test("two claims with one quote: clearing up one leaves the other to ask about", async () => {
  listSites();
  const quote = "Wohnung im 9. OG, Gasheizung";
  const claims = [claim(quote, "floor"), claim(quote, "heating")];
  const { state } = kreuzberg(claims);
  let sent;
  const done = await clearUp(state, "kreuzberg", quote, { kind: "heating", consent: async () => true, ask: async (sends) => { sent = sends.claim.kind; return { statement: "District heating.", as_of: "2027-01-02" }; }, evidenceFor: (c) => ({ quote: c.quote, kind: c.kind }), whichFits: () => "not known" });
  assert.equal(sent, "heating");
  const flat = done.flats.find((f) => f.id === "kreuzberg");
  assert.equal(toAsk(flat), "One thing to ask about.");
  assert.equal(claimHeard(flat, claims[0]), false);
  assert.match(flatView(done), /data-quote="[^"]*" data-kind="floor"/);
});

test("with more than three questions, 'open' counts them all and goes down", () => {
  listSites();
  const claims = ["year built", "floor", "rooms", "size", "balcony"].map((kind) => claim(kind, kind));
  const count = (more) => Number(/(\d+) open/.exec(words(kreuzberg(claims, more).html()))?.[1]);
  const before = count({});
  assert.ok(before >= 5, String(before));
  assert.equal(count({ cleared: { floor: said("The flat is on the third floor.") } }), before - 1);
});

test("a statement that says nobody knows closes nothing; one the data could be held against does", () => {
  const c = claim("ruhig", "quiet");
  const heard = (done) => claimHeard({ claims: [c], cleared: { ruhig: done } }, c);
  for (const words of ["I cannot say.", "We have no information about this.", "Lindenhof could not answer.", "A person of our team has to answer this.", "Someone from our team will answer this.", "Das wissen wir nicht.", "Das muss ein Mitarbeiter beantworten."]) assert.equal(heard(said(words)), false, words);
  assert.equal(heard(said("The flat has no balcony.")), true);
  assert.equal(heard(said("The owner does not know of any damage; the house was built in 1925.", "the owner")), true);
});

test("a condition that begins with 'if' says it once", () => {
  assert.doesNotMatch(ownerAnswerView(answer({ answer: "yes if", condition: "if it is small", rule: "R." })) + signsWords({ state: "yes", condition: "if it is small" }), /if\s+if/i);
});

test("the final answer after a question back is kept under the visitor's question", async (t) => {
  listSites();
  const replies = [answer({ answer: "a person must answer", question: "What kind of pet do you have?" }), answer({ answer: "yes", rule: "Cats are allowed." })];
  const page = await visit(t, { lanes: { askPeer: async () => replies.shift() } });
  await page.press("open", "kreuzberg");
  page.byId("owner-question").value = "Are pets allowed?";
  await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
  await page.click("consent-yes");
  page.byId("owner-reply").value = "A cat";
  await page.press("owner-reply");
  await page.click("consent-yes");
  const shown = words(page.byId("pages").innerHTML);
  assert.match(shown, /Are pets allowed\?\s*Yes\./);
  assert.doesNotMatch(shown, /What kind of pet do you have\?\s*Yes\./);
});

test("where GUTHMANN was not asked, the button to ask it stands beside the sentence, and the answer takes their place", () => {
  const flat = open(createState(), "kreuzberg").flats.find((f) => f.id === "kreuzberg");
  const marks = { bar: { eur_month: 900 }, marks: [{ name: "GUTHMANN asking rents", known: false, why: "GUTHMANN was not asked: you have not said yes to asking it." }] };
  const row = (now) => /<li>.*<\/li>/s.exec(rentMarksView(marks, { near: nearAsk(flat, now) }))[0];
  assert.match(row(undefined), /was not asked[\s\S]*data-action="rent-near"/);
  assert.match(row({ card: true }), /data-action="rent-near-send"[\s\S]*data-action="rent-near-decline"/);
  assert.doesNotMatch(row({ sending: true }), /was not asked/);
  assert.doesNotMatch(row({ rents: { existing: {} } }), /data-action/);
});
