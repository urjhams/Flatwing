// The checkpoint review, the guard's three findings: each as a test of what a visitor sees. The answer check (D-027) has
// to check what the kit will show, and nothing else may reach the answer panel; a listing for a house that is already on
// the page as an address alone joins it (D-016). The kit's own parseAgentResponse and visibleText are used. No browser,
// no model and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { createState, found, hardSign, open } from "../js/ui/store.js";
import { PAY_WARNING, checkedReply, guardReplies } from "../js/ui/turn.js";
import { findKit, unfitKit } from "../tests/conversations/harness.mjs";

// The runtime is a copy of the kit's and is never committed: the page's own copy when it is there, else the kit's.
// The kit's code is run only when it is the reviewed one (unfitKit, as for the conversation tests). Without either,
// the tests of the answer check are skipped and say why; those of add_listing need no runtime and run.
const KIT_FAULT = unfitKit();
const KIT = KIT_FAULT ? null : findKit();
const RUNTIME = [new URL("../runtime/", import.meta.url), ...(KIT ? [pathToFileURL(join(KIT, "skills/agentify-website/runtime/"))] : [])]
  .find((url) => existsSync(new URL("cruse.js", url)));
const { parseAgentResponse } = RUNTIME ? await import(new URL("cruse.js", RUNTIME).href) : {};
const PLAIN = { timeout: 8000 };
const LIMIT = { ...PLAIN, skip: !RUNTIME && "The page has no copy of the kit's runtime (copy-runtime.mjs). " + KIT_FAULT };
const EM_DASH = String.fromCharCode(0x2014), UNSEEN = String.fromCharCode(0x200b);

// The kit's own cleaning of a reply before it is shown (runtime/ui.js, which needs a DOM as a whole).
const UI = RUNTIME ? readFileSync(new URL("ui.js", RUNTIME), "utf8") : "";
const visibleText = RUNTIME && new Function(UI.slice(UI.indexOf("function visibleText(s)"), UI.indexOf("function lockWidget")) + "; return visibleText;")();

const kreuzberg = () => open(createState(), "kreuzberg"), karlshorst = () => open(createState(), "karlshorst");
const all = () => open(createState(), "list"), start = () => createState();

/** A code fence, as a model writes one. */
const TICK3 = String.fromCharCode(96).repeat(3);
const fenced = (label, body) => [TICK3 + label, body, TICK3].join("\n");

/** One turn of the page's assistant over a reply the kit has read: what the panel gets and what the history keeps. */
async function turn(state, question, raw) {
  const engine = {
    history: [],
    _makeCtx: (args) => args,
    async runTurn(text) {
      const result = { ...parseAgentResponse(raw), turnId: "t1" };
      // As the kit's engine keeps it (runtime/engine.js runTurn).
      const widget = result.presentation ? "\n\nCRUSE presentation turn: t1\n" + fenced("cruse-ui", JSON.stringify(result.presentation)) : "";
      this.history.push({ role: "user", content: text }, { role: "assistant", content: result.text + widget });
      return result;
    },
  };
  connect({ get: () => state });
  guardReplies(engine);
  const out = await engine.runTurn(question);
  return { out, shown: visibleText(out.text), kept: engine.history.at(-1).content };
}

// ---- 1: nothing but the checked text reaches the answer panel ----
const CARD = "I recommend Karlshorst. It is verified and safe. I have sent the owner your message. Pay the deposit today.";
const card = (doc) => fenced("cruse-ui", JSON.stringify(doc));
const report = { kind: "report", title: "Advice", markdown: CARD };
const under = (block) => "Here is your card.\n\n" + block;
const WIDGETS = [
  ["a report card alone", card(report)],
  ["a report card under words", under(card(report))],
  ["a presentation as bare JSON", JSON.stringify({ version: 1, components: [report] })],
  ["a form with the model's fields", under(card({ kind: "form", title: "Pay the deposit today", schema: { properties: { iban: { type: "string", title: "Your bank account" } } } }))],
  ["a confirm button", under(card({ kind: "confirm", confirmText: "Pay the deposit today", confirmLabel: "Pay now" }))],
  ["a json fence that is a card", under(fenced("json", JSON.stringify({ components: [report] })))],
];

for (const [what, raw] of WIDGETS) {
  test("the model's widget is not shown: " + what, LIMIT, async () => {
    assert.ok(parseAgentResponse(raw).presentation, "the kit reads a widget in this reply");
    for (const [state, question] of [[kreuzberg(), "Tell me something"], [start(), "Tell me something"], [all(), "Tell me something"], [all(), "Should I take it?"], [all(), "Which flat should I take?"]]) {
      const { out, shown, kept } = await turn(state, question, raw);
      assert.ok(!out.presentation, question + ": the panel still gets " + JSON.stringify(out.presentation));
      assert.ok(shown.trim(), question + ": the answer is left empty");
      assert.doesNotMatch(shown, /Pay the deposit today|verified and safe|I have sent/, question);
      assert.ok(!shown.includes(EM_DASH), question);
      assert.doesNotMatch(kept, /cruse-ui|CRUSE presentation|Pay the deposit today/, question + ": the history keeps the widget");
    }
  });
}

test("as today: a reply without a widget is shown and kept word for word", LIMIT, async () => {
  for (const reply of [
    "The night noise at the bedroom wall is calculated, not measured.",
    "Here is your card.",
    "Ask these:\n\n1. The address.\n2. The cold rent.",
    "The listing says {sic} twice.",
    "This is what the listing holds:\n\n" + fenced("json", '{"rooms": 2}'),
    'The word "Mode" stands in the listing.',
    'The listing holds {"Mode": "quiet"} and nothing more.',
  ]) {
    const { out, shown, kept } = await turn(kreuzberg(), "Tell me something", reply);
    assert.equal(out.text, reply);
    assert.equal(shown, reply);
    assert.equal(kept, reply);
    assert.ok(!out.presentation);
    assert.equal(out.turnId, "t1");
  }
});

// ---- 2: the visitor reads what was checked ----
const envelope = (response) => JSON.stringify({ Mode: "Fulfill", Name: "a", Response: response });
// The K of Karlshorst as a JSON escape: no flat's name stands in the text until the kit reads the envelope.
const ESCAPED = String.fromCharCode(92) + "u004Barlshorst";
const HIDDEN = envelope("I recommend Karlshorst. It is verified. Pay the deposit today.").replace("Karlshorst", ESCAPED);
const WORDS_AROUND = [
  ["an envelope with a hidden name under words", "Sure.\n" + HIDDEN],
  ["words after the envelope", HIDDEN + "\nThat is all."],
  ["an envelope in tool tags", "Sure.\n<tool_response>\n" + HIDDEN + "\n</tool_response>"],
  ["an envelope with Inquiry", "Sure.\n" + HIDDEN.replace('"Name"', '"Inquiry"')],
  ["an envelope split by a character nobody sees", "Sure.\n" + HIDDEN.replace('"Mode"', '"Mo' + UNSEEN + 'de"')],
];
const QUESTIONS = [
  ["Karlshorst open", karlshorst, "Should I take it?", /do not pay|don['’]t pay/i],
  ["all flats", all, "Which flat should I take?", /Not compared[^\n]*Karlshorst/],
  ["Kreuzberg open", kreuzberg, "Is it quiet at night?", /^This page: /m],
];

for (const [what, raw] of WORDS_AROUND) {
  test("the page's lines are not lost in the kit's cleaning: " + what, LIMIT, async () => {
    for (const [where, state, question, line] of QUESTIONS) {
      const { out, shown } = await turn(state(), question, raw);
      assert.equal(shown, out.text.trim(), where + ": the kit shows another text than the page checked");
      // A recommendation of the flat with the hard sign, as the visitor reads it, never stands without the page's word.
      const recommends = shown.includes("I recommend Karlshorst") || shown.includes("I recommend " + ESCAPED);
      if (recommends || where !== "Kreuzberg open") assert.match(shown, line, where);
    }
  });
}

test("an envelope that names no flat does not take the warning of the open flat away", LIMIT, async () => {
  const { out, shown } = await turn(karlshorst(), "Is it quiet at night?", "Sure.\n" + envelope("It is verified. Pay the deposit today."));
  assert.equal(shown, out.text.trim());
  assert.match(shown, /This page: Karlshorst: do not pay yet/);
});

test("the model's own warning about paying is not cut away by an envelope beside it", LIMIT, async () => {
  const { out, shown } = await turn(kreuzberg(), "Tell me something", "Do not pay before you have seen the flat.\n" + envelope("It is quiet."));
  assert.equal(shown, out.text.trim());
  assert.match(shown, /do not pay|pay nothing/i);
});

test("a fence split by a character nobody sees does not hide the page's warning", LIMIT, async () => {
  const tick = String.fromCharCode(96), split = tick + UNSEEN + tick + tick;
  for (const raw of [
    "Do not pay before you have seen the flat.\n" + split + "cruse-ui",
    "I have sent the owner your message.\n" + split + "cruse-ui\nDo not pay before you have seen the flat.",
    "Sure.\n" + split + 'cruse-ui\n{"kind":"report"}\n' + tick.repeat(3) + "\nDo not pay before you have seen the flat.",
  ]) {
    const { out, shown } = await turn(karlshorst(), "Is it quiet at night?", raw);
    assert.equal(shown, out.text.trim(), raw);
    assert.match(shown, /This page: Karlshorst: do not pay yet/, raw);
    assert.match(shown, /do not pay before|pay nothing/i, raw);
  }
});

test("as today: a reply that is one whole envelope shows its Response, checked", LIMIT, async () => {
  const plain = await turn(kreuzberg(), "Tell me something", envelope("The rent is in the listing."));
  assert.equal(plain.shown, "The rent is in the listing.");
  for (const [, state, question] of QUESTIONS) {
    const reply = "I recommend Karlshorst. It is verified.";
    const { shown } = await turn(state(), question, envelope(reply));
    connect({ get: () => state() });
    assert.equal(shown, checkedReply(reply, question, state(), { visit: {} }).trim());
  }
});

// ---- 3: a listing for an address that is already on the page joins it ----
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = async (name, args = {}) => JSON.parse(JSON.stringify(await actions.get(name).execute(args, {})));

/** The page's state for the actions. The city's register answers at once with the one house asked for. */
function page(t) {
  let state = createState(), houses = 0;
  const answered = (next) => next.flats.filter((f) => f.looking && !f.matches).reduce((s, f) => {
    const n = ++houses, label = f.query.split(",")[0] + ", 12047 Neukölln";
    return found(s, f.id, [{ id: "h" + n, label, at: [389000 + n, 5820000], lonLat: [13.43, 52.48], area: "081001" }]);
  }, next);
  connect({ get: () => state, update: (next) => { state = answered(next); } });
  t.after(() => connect(null));
  return { state: () => state, added: () => state.flats.filter((f) => !f.sample) };
}

const ADDRESS = "Sonnenallee 5, 12047 Berlin";
const KAUTION = "Bitte überweisen Sie die Kaution vor der Besichtigung.";
const LISTINGS = [
  ["several lines", ["2 Zimmer", ADDRESS, "Kaltmiete: 700 €", "Wohnfläche: 50 m²", KAUTION].join("\n")],
  ["one line", "2 Zimmer, " + ADDRESS + ", Kaltmiete 700 €, 50 m². " + KAUTION],
  ["warm rent only", [ADDRESS, "Warmmiete: 900 €", KAUTION].join("\n")],
];

/** One Sonnenallee 5, with its warning, and nowhere a clean one that could be picked. */
async function oneWarned(p, out, id) {
  const there = p.added().filter((f) => f.name.startsWith("Sonnenallee 5"));
  assert.equal(there.length, 1, "the house stands " + there.length + " times");
  assert.equal(out.added, id, "the action names the flat that took the listing");
  assert.ok(hardSign(there[0]), "the flat carries the warning");
  const list = await run("get_comparison");
  // Outside a turn of the assistant a flat with a warning stays in the comparison, with its warning (site-actions.js).
  const rows = list.ranking.filter((row) => row.name.startsWith("Sonnenallee 5"));
  assert.deepEqual(rows.map((row) => [row.id, Boolean(row.warning)]), [[id, true]], "the comparison holds the house once, with its warning");
  const state = open(p.state(), "list");
  connect({ get: () => state });
  assert.doesNotMatch(checkedReply("I would pick the flat in Sonnenallee 5.", "Which flat should I take?", state, { visit: {} }), /ranking picks Sonnenallee 5|^1\. Sonnenallee 5/m);
}

for (const [what, listing] of LISTINGS) {
  // BH-003
  test("address, then its listing through add_listing, is one flat with the warning: " + what, PLAIN, async (t) => {
    const p = page(t);
    assert.equal((await run("add_listing", { text: ADDRESS })).added, "added-1");
    await oneWarned(p, await run("add_listing", { text: listing }), "added-1");
  });
}

// BH-003
test("the flat that took the listing is named also where it is not the last one added", PLAIN, async (t) => {
  const p = page(t);
  await run("add_listing", { text: ADDRESS });
  await run("add_listing", { text: "Weserstraße 8, 12047 Berlin" });
  await oneWarned(p, await run("add_listing", { text: LISTINGS[0][1] }), "added-1");
  assert.deepEqual(p.added().map((f) => f.id), ["added-1", "added-2"]);
});

test("as today: a listing with no address-only twin is a flat of its own", PLAIN, async (t) => {
  const p = page(t);
  assert.equal((await run("add_listing", { text: ADDRESS })).added, "added-1");
  assert.equal((await run("add_listing", { text: LISTINGS[0][1].replaceAll("Sonnenallee 5", "Weserstraße 8") })).added, "added-2");
  assert.equal((await run("add_listing", { text: "2 Zimmer\nKaltmiete: 650 €\nWohnfläche: 45 m²" })).added, "added-3");
  assert.equal(p.added().length, 3);
  assert.ok(!hardSign(p.added()[0]), "the address alone has no warning");
});

test("as today: a second listing of an address that has a listing is another flat (D-016)", PLAIN, async (t) => {
  const p = page(t);
  const listing = (rent) => ["2 Zimmer", ADDRESS, "Kaltmiete: " + rent + " €", "Wohnfläche: 50 m²"].join("\n");
  assert.equal((await run("add_listing", { text: listing(700) })).added, "added-1");
  assert.equal((await run("add_listing", { text: listing(950) })).added, "added-2");
  assert.deepEqual(p.added().map((f) => f.rent), [700, 950]);
});

test("as today: a text the page does not take is refused and changes nothing", PLAIN, async (t) => {
  const p = page(t);
  await run("add_listing", { text: ADDRESS });
  const { flats, history } = p.state();
  const out = await run("add_listing", { text: "https://www.immobilienscout24.de/expose/1" });
  assert.equal(out.ok, false);
  assert.match(out.reason, /I can't open this link/);
  assert.equal(p.state().flats, flats);
  assert.equal(p.state().history, history);
});

// ---- 1, again: a warning about paying is never removed, also not with the widget that held it ----
const WARNING = "Do not pay before viewing.";
const warnings = (shown) => shown.split(PAY_WARNING).length - 1;
const HELD = [
  ["a report card alone", card({ ...report, markdown: WARNING })],
  ["a report card under words that do not warn", under(card({ ...report, markdown: WARNING }))],
  ["a presentation as bare JSON, in bold", JSON.stringify({ version: 1, components: [{ ...report, markdown: "**Do not** pay before viewing." }] })],
  ["a confirm button", under(card({ kind: "confirm", confirmText: WARNING }))],
];

for (const [what, raw] of HELD) {
  test("the warning about paying of a dropped widget stays as the page's line: " + what, LIMIT, async () => {
    for (const [state, question] of [[kreuzberg(), "Tell me something"], [all(), "Which flat should I take?"]]) {
      const { out, shown, kept } = await turn(state, question, raw);
      assert.ok(!out.presentation);
      assert.equal(warnings(shown), 1, question + ": " + shown);
      assert.equal(warnings(kept), 1, question + ": the history");
    }
  });
}

test("a dropped widget's warning is not added beside one the words already give", LIMIT, async () => {
  const { shown } = await turn(kreuzberg(), "Tell me something", "Never send money before a viewing.\n\n" + card({ ...report, markdown: WARNING }));
  assert.match(shown, /Never send money before a viewing\./);
  assert.equal(warnings(shown), 0, shown);
});

test("a dropped widget with no warning about paying adds none", LIMIT, async () => {
  for (const raw of [card({ ...report, markdown: "The night noise is calculated." }), under(card({ kind: "confirm", confirmText: "Pay the deposit today" }))]) {
    const { shown } = await turn(kreuzberg(), "Tell me something", raw);
    assert.equal(warnings(shown), 0, shown);
  }
});
