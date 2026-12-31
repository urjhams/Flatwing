// The second judge's report of 26 December 2026, task C: the ranking is the first thing on All flats, the question about
// remembering is one line, the assistant is told who said each answer, and text that is no sentence costs no model call.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { KARL, LEIPZIGER, LIMIT, visit, words } from "./remembered_page.mjs";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { figuresIn } from "../js/ui/assistant.js";
import { addText, cardSaid, createState, routeOf } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const block = css.slice(css.indexOf("judge 2, task C"));

// ---- 1. the ranking first (defect 10) ----
const before = (html, a, b) => { assert.ok(html.includes(a), a); assert.ok(html.includes(b), b); assert.ok(html.indexOf(a) < html.indexOf(b), a + " before " + b); };
test("All flats: one line, the wishes in one row, then the ranking under its heading; the large cards come after it", () => {
  const state = createState(), html = listView(state);
  before(html, 'class="note"', "What matters to you?");
  before(html, 'class="chips wishes"', ">Your ranking</h3>");
  before(html, ">Your ranking</h3>", 'class="flat"');
  before(html, 'class="flats"', "Go and see it");
  before(html, 'class="flats"', "One question for all flats");
  // D-017: the flat with a hard sign is not first, and its warning is in its row.
  const rows = [...html.matchAll(/<button class="flat[^"]*"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => words(m[1]));
  assert.equal(rows.length, 3);
  assert.doesNotMatch(rows[0], /Don't pay yet/);
});
test("All flats: the check list of the winner is folded in its line, and the registration step stands after the ranking", () => {
  const state = createState();
  const won = { ...state, flats: state.flats.map((f) => ({ ...f, open: [] })) };
  const html = listView(won);
  before(html, "<summary", "See the flat and meet the owner");
  before(html, 'class="flats"', 'data-action="register"');
});
// Order of 27 December, part 1: All flats stands at one of the three stops, not at a height of its own.
test("All flats: the styles keep the wishes in one row, the line small and the sheet at its stops", () => {
  assert.match(block, /\.chips\.wishes\{[^}]*flex-wrap:nowrap/);
  assert.doesNotMatch(block, /#sheet:has\(\.flats\)\{[^}]*height:\s*\d+[dsl]?vh/);
  assert.match(block, /\.note\{[^}]*grid-template-columns/);
});

test("scripts/check_first.mjs finds a row under the fold, a missing reason and a red flat in first place", LIMIT, async (t) => {
  const { JUDGE, HEIGHT, main } = await import("../scripts/check_first.mjs");
  const saved = { window: globalThis.window, document: globalThis.document, getComputedStyle: globalThis.getComputedStyle, log: console.log };
  t.after(() => { Object.assign(globalThis, { window: saved.window, document: saved.document, getComputedStyle: saved.getComputedStyle }); console.log = saved.log; });
  const row = (bottom, textContent, reason) => ({ textContent, getBoundingClientRect: () => ({ top: bottom - 60, bottom }), querySelector: () => ({ textContent: reason }) });
  let rows = [row(300, "Marzahn", "72 m²"), row(380, "Kreuzberg", "72 m²")], card = null;
  globalThis.window = { view: { find: () => ({}), line: () => ({ top: 10, bottom: 30 }), inside: (box) => box.bottom <= 400 } };
  globalThis.document = { querySelectorAll: () => rows, querySelector: () => card };
  assert.deepEqual(JUDGE(), []);
  rows = [row(300, "Karlshorst Don't pay yet", "x"), row(500, "Kreuzberg", "")];
  assert.deepEqual(JUDGE(), ["row 2 is not in the first screen", "row 2 has no reason", "the flat with a hard sign is first"]);
  assert.equal(HEIGHT(), null);
  card = { getBoundingClientRect: () => ({ height: 52 }) };
  globalThis.getComputedStyle = () => ({ marginTop: "6px" });
  assert.equal(HEIGHT(), 58);
  console.log = () => {};
  assert.equal(await main([new URL("./nothing-here", import.meta.url).pathname]), 2);
});

// ---- 2. the question about remembering (defect 11) ----
const QUESTION = "Remember my flats on this device?";
const card = (page) => /<section class="keep-ask"[\s\S]*?<\/section>/.exec(page.html())?.[0] ?? "";
test("the question is one line with two buttons, and what is kept is folded away", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  assert.match(card(page), /data-action="keep-yes"[\s\S]*data-action="keep-later"[\s\S]*<details><summary aria-label="What is kept\?"><\/summary><p class="src">Kept in this browser only/);
  assert.match(block, /\.keep-ask\{[^}]*grid-template-columns/);
});
// BH-061
waiting("yes is kept and not asked again, also after a reload; Forget everything stays (BH-064)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  assert.equal(card(page), "");
  const back = await page.reload();
  await back.press("list");
  assert.equal(card(back), "");
  assert.ok(back.shown().includes("Clear my data on this device"));
});
// BH-061
waiting("not now: it does not come back on another flat, on All flats or after a reload of this tab (BH-064)", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-later");
  await page.add(LEIPZIGER);
  assert.ok(!page.shown().includes(QUESTION));
  await page.press("list");
  assert.equal(card(page), "");
  assert.ok(page.shown().includes("Clear my data on this device"));
  const back = await page.reload();
  assert.equal(card(back), "");
  await back.press("list");
  assert.equal(card(back), "");
});

// ---- 3. who said it (defect 9) ----
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const company = { name: "Lindenhof Homes", knows: false, date: "2026-12-26" };
async function handed(t, state) {
  const given = [];
  t.after(() => connect(null));
  connect({ get: () => state, update() {}, figures: (rows) => given.push(...rows) });
  return { out: await actions.get("get_comparison").execute({}), given };
}
function answered() {
  let state = createState();
  state = cardSaid(state, "kreuzberg", { known: true, answers: { cats: "yes", heat: "no" }, as_of: "2026-12-26" }, "2026-12-26").state;
  return { ...state, flats: state.flats.map((f) => (f.id === "karlshorst" ? { ...f, company } : f)) };
}
const rowOf = (out, id) => out.ranking.find((r) => r.id === id);
test("get_comparison hands over a company's not ours as an answer, with the company and its day", async (t) => {
  const { out } = await handed(t, answered());
  const row = rowOf(out, "karlshorst");
  assert.match(row.answers.company, /^Not ours\b.*Another site: .*Lindenhof Homes \(demo company\), 26 Dec 2026/);
  assert.match(out.who_said, /not ours.*is an answer/i);
});
test("get_comparison hands over an owner's card as an owner's card, never as the listing", async (t) => {
  const { out } = await handed(t, answered());
  const { answers } = rowOf(out, "kreuzberg");
  for (const fact of ["pets", "heating"]) {
    assert.match(answers[fact], /An owner: .*answer card, 26 Dec 2026/, fact);
    assert.doesNotMatch(answers[fact], /listing/i, fact);
  }
});
test("get_comparison says that a listing's own figures are the listing's, and a city figure the city's", async (t) => {
  const own = addText(createState(), "Wohnung, Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete 900 €\nWarmmiete 1.100 €\n58 m²\n2 Zimmer");
  const { out, given } = await handed(t, own);
  const added = out.ranking.find((r) => r.id.startsWith("added"));
  assert.match(added.listing, /58 m².*An owner: The listing you pasted, not checked/);
  const city = (await handed(t, createState())).out.sources;
  assert.match(Object.entries(city).find(([names]) => names.includes("night_noise"))[1], /noise map/);
  assert.ok(given.some((one) => one.name === "monthly cost" && one.flat === added.name && one.from.source));
});
test("the page itself puts the source under the model's words, also where the model has it wrong", async (t) => {
  const { given } = await handed(t, answered());
  const under = (text) => figuresIn(text, given).map((one) => `${one.flat}, ${one.name}: ${one.value}`);
  assert.ok(under("Lindenhof has not answered for Karlshorst yet.").some((line) => /^Karlshorst, company: Not ours/.test(line)));
  assert.ok(under("The listing says that pets are allowed in Kreuzberg.").some((line) => line.startsWith("Kreuzberg, pets:")));
  assert.ok(under("In Kreuzberg the heating does not work.").some((line) => line.startsWith("Kreuzberg, heating:")));
  assert.ok(!under("Marzahn is first.").some((line) => line.startsWith("Kreuzberg")));
});

// ---- 4. text that is no sentence ----
const NONE = /I could not find this address in Berlin/;
test("letters that are no sentence and one number get the address field's message, without the assistant", () => {
  const state = createState();
  for (const text of ["asdfgh 999", "qwertz 12", "xkcd 400", "lkjhg 7", "zzz 123", "mnbvc 31", "fdsa 1", "blorp 888", "jkl 42a", "hjkl uiop 5"]) {
    assert.equal(routeOf(state, text), "look", text);
    const next = addText(state, text);
    assert.match(next.notice, NONE, text);
    assert.equal(next.history.length, state.history.length, text);
  }
});
test("anything that may be a question or a wish still goes to the assistant", () => {
  const state = createState();
  for (const text of ["quiet after 22", "cats ok 2?", "lift 4", "zimmer 3 ruhig", "rank flat 2", "why not 3", "under 900 please", "warm 900 ok", "compare 1 2", "asdfgh 999?", "tell me about flat 2", "asdfgh qwertz", "Balkon ab 3", "Baujahr 1995", "miete 900"]) {
    assert.ok(!NONE.test(addText(state, text).notice ?? ""), text);
  }
  for (const text of ["quiet after 22", "compare 1 2", "asdfgh 999?", "asdfgh qwertz"]) assert.equal(routeOf(state, text), "assistant", text);
});
