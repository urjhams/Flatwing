// The low notes of the last reviews of pull requests 21 and 22. The engine, the server, the model, the document and every
// figure of GUTHMANN here are stand-ins: no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { approve, connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { directory } from "../js/directory.js";
import { Answers, AssistantMount } from "../js/ui/assistant.js";
import { read_reply } from "../js/reply.js";
import { addText, checkFlat, createState, dismiss, open, replied } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { nearSays, rentWords } from "../js/rent_agent.js";
import { marketArgs } from "../js/rent_sources.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";
import { createRentDesk } from "../js/ui/rent_desk.js";
import { siteSaid } from "../js/ui/store.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";
import { DIRECTORY } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 8000 };
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
/** Put globals in place for one test. */
function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js")
    ? { url: "data:text/javascript,export const boot = (...args) => globalThis.__bootLows(...args);", shortCircuit: true } : next(specifier, context)),
});

// ---- the engine of a kit that the page starts ----
const URL_ = "https://mcp.guthmann.estate/mcp";
const invented = json("../tests/fixtures/rent/asking_rents_invented.json");
const answerOf = (name) => JSON.stringify(name === "berlin_districts" ? { success: true, data: invented.districts } : invented.market);
const CLOSED = "The assistant cannot ask GUTHMANN here, so asking rents are only asked by the page's own button in the rent check.";
const client = async (url) => ({ url, listTools: async () => [], callTool: async (name) => answerOf(name) });
const runTurn = async () => ({ text: "" });

/** Start the page's assistant on this stand-in engine, for a visitor with a key. `pill` is the page's status line. */
async function started(t, engine) {
  const pill = { textContent: "", classList: { add() {} } }, element = () => ({ innerHTML: "", textContent: "", focus() {} }), shown = [];
  Object.assign(engine, { mockLLM: false, publisherFundedLLM: true, onConsent: async (info) => (shown.push(info), "allow") });
  stand(t, { document: { activeElement: null, body: null, querySelector: (s) => (s === "#isle" ? pill : element()), querySelectorAll: () => [] }, __bootLows: async () => ({ engine }) });
  const before = [AssistantMount.keyed, AssistantMount.defaultConsent, AssistantMount.defaultReview];
  t.after(() => ([AssistantMount.keyed, AssistantMount.defaultConsent, AssistantMount.defaultReview] = before));
  AssistantMount.keyed = true;
  assert.equal(await AssistantMount.start(), engine);
  const consent = () => engine.onConsent({ kind: "mcp", phase: "call", peerOrigin: "mcp.guthmann.estate" });
  return { pill, shown, consent };
}

// BH-014, BH-059
test("a kit without resolveMcp: every MCP consent is declined with no card, and the page says who asks for rents then", LIMIT, async (t) => {
  const page = await started(t, { runTurn });
  assert.equal(await page.consent(), "decline");
  assert.deepEqual(page.shown, []);
  assert.equal(page.pill.textContent, CLOSED);
});

// BH-057, BH-059
test("a kit without runTurn: MCP consent is declined and no client of GUTHMANN is handed out", LIMIT, async (t) => {
  const engine = { resolveMcp: client };
  const page = await started(t, engine);
  assert.equal(await page.consent(), "decline");
  assert.deepEqual(page.shown, []);
  assert.equal(page.pill.textContent, CLOSED);
  await assert.rejects(engine.resolveMcp(URL_), { message: CLOSED });
  assert.equal((await engine.resolveMcp("https://tools.example/mcp")).url, "https://tools.example/mcp");
});

// BH-014, BH-059
test("a kit with both functions: the card for GUTHMANN is shown, also after a kit that lacked one", LIMIT, async (t) => {
  await started(t, {});
  const page = await started(t, { resolveMcp: client, runTurn });
  assert.equal(await page.consent(), "allow");
  assert.equal(page.shown.length, 1);
  assert.equal(page.pill.textContent, "");
});

// ---- the landlords desk: nothing that cannot be seen leaves ----
const PLAIN_REASON = "The company name or the address holds invisible characters, so nothing was sent. Type it again without them.";
const char = String.fromCodePoint;
/** A soft hyphen, a zero width space, a right-to-left override, an isolate, a byte order mark, a tab, a line break and a delete. */
const UNSEEN = [0xad, 0x200b, 0x202e, 0x2066, 0xfeff, 0x09, 0x0a, 0x7f].map((code) => char(code));
/** The directory with the desk public, read by the page. */
async function openDesk(t) {
  directory.lines = null;
  t.after(() => (directory.lines = null));
  stand(t, { fetch: async () => Response.json(DIRECTORY.map(({ public: _, ...line }) => line)) });
  await directory.list();
}
const actions = new Map();
registerActions({ register: (action) => actions.set(action.name, action) });

// BH-038
test("the desk's consent card is not built for a company or a value that holds an invisible character", LIMIT, async (t) => {
  await openDesk(t);
  for (const mark of UNSEEN) {
    const code = mark.codePointAt(0).toString(16);
    for (const args of [{ company: "degewo", value: `dege${mark}wo.de` }, { company: `dege${mark}wo`, value: "degewo.de" }]) {
      assert.deepEqual(AssistantMount.siteCard("check_landlord_contact", args), { refusal: PLAIN_REASON }, code);
    }
    assert.deepEqual(AssistantMount.siteCard("get_landlord_facts", { company: `dege${mark}wo` }), { refusal: PLAIN_REASON }, code);
  }
});

// BH-038
test("the desk's actions send nothing for a value with an invisible character, even after a yes", LIMIT, async (t) => {
  const asked = [];
  connect({ get: () => ({ flats: [] }), desk: async (...args) => (asked.push(args), { said: "asked" }) });
  t.after(() => connect(null));
  for (const [name, args] of [["check_landlord_contact", { company: "degewo", value: `degewo.de${char(0x200b)}/x` }], ["check_landlord_contact", { company: `${char(0x202e)}degewo`, value: "degewo.de" }], ["get_landlord_facts", { company: `degewo${char(0x2066)}` }]]) {
    approve(name, args, [{ name: "desk" }]);
    assert.deepEqual(await actions.get(name).execute(args), { ok: false, reason: PLAIN_REASON }, name);
  }
  assert.deepEqual(asked, []);
});

// BH-038
test("German words with umlauts and ß stand on the card as they are", LIMIT, async (t) => {
  await openDesk(t);
  const args = { company: "Wohnungsbaugesellschaft Müller & Söhne, Straße Ärger Öl Über", value: "https://wohnungsbörse.example/straße?für=große" };
  const card = AssistantMount.siteCard("check_landlord_contact", args);
  assert.equal(card.refusal, undefined);
  assert.equal(card.leaves[0].sentence, `${args.company}: ${args.value}`);
  // An umlaut written as two marks: the second one is no invisible format character.
  assert.equal(AssistantMount.siteCard("get_landlord_facts", { company: `Mu${char(0x308)}ller` }).refusal, undefined);
});

// BH-038: CONTRACTS, the desk is offered for an address in a listing or a reply that names a city-owned company.
test("a flat known by its address only, whose pasted reply names a city-owned company and a link, offers the desk", LIMIT, async (t) => {
  await openDesk(t);
  // A reply with a link is never a clear answer, so it is kept only for a sign or a question in it, which the visitor
  // then takes away: the sheet has nothing left to say, and the reply's address is still there to be checked.
  const words = "Überweisen Sie die Kaution vor der Besichtigung per Western Union. Ihre degewo, https://degewo-mieten.example/kontakt";
  let state = addText(createState(), "Karl-Marx-Allee 90, 10243 Berlin");
  state = replied(state, "added-1", "pets", read_reply(words, { flat: "added-1", fact: "pets", date: "2026-12-25" }), "2026-12-25");
  const found = checkFlat(state.flats.find((f) => f.id === "added-1"));
  for (const one of [...found.signs, ...found.ask]) state = dismiss(state, "added-1", one.id ?? one.check);
  const flat = state.flats.find((f) => f.id === "added-1"), left = checkFlat(flat);
  assert.deepEqual([flat.replies.length, left.signs, left.ask], [1, [], []]);
  const html = fitView(open(state, "added-1"));
  assert.match(html, /Only the owner can confirm it/);
  assert.match(html, /Whose address is this\?/);
  assert.ok(html.includes('data-action="desk" data-id="0"') && html.includes("https://degewo-mieten.example/kontakt"), html);
});

// ---- the rent check: what did not change leaves no trace ----
/** The desk of the rent check on the samples, with this answer about the sample flat Kreuzberg already held. */
function rentDesk(source, value) {
  const by = { site: "Lindenhof Homes", card: "an answer card" }[source];
  let state = { ...createState(), at: "kreuzberg" };
  state = siteSaid(state, "kreuzberg", "built", { answer: { value, source, by, date: "2026-12-25" } });
  const page = { get: () => state, update: (next) => void (state = next), say() {} };
  return { desk: createRentDesk(page), state: () => state };
}

// BH-012
test("an answer that loses to a more trusted one changes nothing: no reply, no step for Undo", LIMIT, () => {
  for (const [source, who] of [["site", "owner"], ["card", "owner"], ["site", "visitor"]]) {
    const run = rentDesk(source, 1895), before = run.state();
    assert.equal(before.flats.find((f) => f.id === "kreuzberg").got.built.value, 1895, source);
    assert.deepEqual(run.desk.note("kreuzberg", "built", "1960", who), { ok: false, reason: "The owner has answered this already, so that answer stays." }, `${source} ${who}`);
    assert.equal(run.state(), before, `${source} ${who}`);
  }
});

// BH-059
test("rows that are neither for existing nor for new buildings give the one sentence that there are no asking rents", LIMIT, () => {
  const rents = { existing: null, new_building: null, year: 2025, year_complete: true, data_as_of: "2026-11-11", source: "GUTHMANN®", link: "https://guthmann.estate/" };
  const NONE = "GUTHMANN has no asking rents for this district. The check above does not need it.";
  assert.deepEqual(nearSays(rents, "Kreuzberg", 60), [NONE]);
  const state = { ...createState(), at: "kreuzberg", panel: "rent", rents: { kreuzberg: { rents } } };
  const flat = state.flats.find((f) => f.id === "kreuzberg");
  for (const html of [rentPanel(state, flat), rentCard(flat, { rents })]) {
    assert.ok(html.includes(NONE), html);
    assert.ok(!html.includes("about ."), html);
  }
});

// ---- two things that no test held ----
// BH-057, BH-059
test("on a runtime the page started, a figure that GUTHMANN gave to the model stays in an answer that used the rent check", LIMIT, async (t) => {
  const before = AssistantMount.answers, answers = Object.assign(Object.create(Answers.prototype), { running: {}, watch() {} });
  t.after(() => (AssistantMount.answers = before));
  AssistantMount.answers = answers;
  connect({ get: () => createState() }); // the samples: one of them stands in Kreuzberg
  t.after(() => connect(null));
  const engine = { resolveMcp: client, history: [], runTurn: async () => ({ text: "There are 701 offers. It should be 651 €." }) };
  await started(t, engine);
  const held = await engine.resolveMcp(URL_);
  await held.callTool("berlin_districts", {});
  const id = invented.districts.find((row) => row.ortsteil_name === "Kreuzberg").ortsteil_id;
  assert.match(await held.callTool("market_berlin_apartments", marketArgs(id)), /701/);
  answers.told("kreuzberg", ["The top is 839 €."]);
  assert.equal((await engine.runTurn("x")).text, "There are 701 offers. The top is 839 €.");
});

// BH-057
test("the note about the former east stands for a flat there from 1973 to 1990, and not for one in the west", LIMIT, () => {
  const [east] = MIETSPIEGEL.footnotes.filter((note) => note.part === "Ost");
  const notesOf = (part) => rentWords({ rent: 700, size: 60, got: { built: { value: 1980 } }, city: { place: { value: { wohnlage: "mittel", part } } } }).notes;
  assert.ok(notesOf("Ost").includes(east.says));
  assert.ok(!notesOf("West").includes(east.says));
  // The only other note of a part: there is none, so the east's flat has nothing of the west to lack.
  assert.deepEqual(MIETSPIEGEL.footnotes.filter((note) => note.part === "West"), []);
});
