// Words that were untrue, missing or cryptic on the real page (the judge's report of 2026-12-25): no placeholder, a
// headline that does not pull against the landlords desk, a month added from the listing's own lines, the reason of a
// ruled-out flat, tiles that say what they count, one request in the technical details and the link for builders.
// The same are measured on the real page by scripts/check_words.mjs, which needs Chrome.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { noPlaceholders } from "../js/ui/assistant.js";
import { createState, onDesk, openFit, open } from "../js/ui/store.js";
import { directory } from "../js/directory.js";
import { fitView } from "../js/ui/views/fit.js";
import { cityPanel } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { readInput } from "../js/read_input.js";
import { read_reply } from "../js/reply.js";
import { replied } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { startView } from "../js/ui/views/start.js";
import { addText } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

const LIMIT = { timeout: 8_000 };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** One action of the page, on a page in this state. */
async function act(t, name, args, state) {
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  let now = state;
  connect({ get: () => now, update: (next) => (now = next) });
  t.after(() => connect(null));
  return actions.get(name).execute(args);
}

// ---- 1. no placeholder ----
const PLACEHOLDER = /not provided|undefined|\bnull\b|<|\[object/i;
const PASTED = "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nBitte überweisen Sie die Kaution vor der Besichtigung.";

test("no action's result holds a placeholder, a null or an undefined", LIMIT, async (t) => {
  const state = addText(addText(createState(), PASTED), "Leipziger Straße 47");
  const calls = [["get_comparison", {}], ...state.flats.flatMap(({ id }) => [["check_listing", { flat: id }], ["rent_check", { flat: id }], ["write_message", { flat: id, question: "genuine" }], ["ask_owner", { flat: id, fact: "genuine" }], ["show_on_map", { flat: id, property: "night" }]]), ["ask_all", { fact: "pets" }]];
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  for (const [name, args] of calls.filter(([name]) => actions.has(name))) assert.doesNotMatch(JSON.stringify(await act(t, name, args, state)), PLACEHOLDER, `${name} ${args.flat ?? ""}`);
});

// BH-035
test("a sign of a pasted listing is given with the true words for its source, and no date it has not", LIMIT, async (t) => {
  const { signs } = await act(t, "check_listing", { flat: "added-1" }, addText(createState(), PASTED));
  assert.equal(signs.find((s) => s.check === "money before a viewing").source, "The listing you pasted");
});

test("the model's own placeholders are taken out of its words, and the words around them stay", LIMIT, () => {
  const out = noPlaceholders("floor (<source not provided>, date not provided), money (<source>, <date>) and rent, date not provided.");
  assert.equal(out, "floor, money and rent.");
  assert.equal(noPlaceholders("The size is not provided by the listing (60 m²)."), "The size is not provided by the listing (60 m²).");
});

test("the guide is never shown a placeholder to copy", LIMIT, () => {
  for (const file of ["flatwing.hocon", "flatwing.network.json"]) assert.doesNotMatch(read(file), /<(source|date|signs|what|questions)>/, file);
});

// ---- 2. one message on one card ----
const OFFER = "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nAnbieter: degewo\nKontakt: vermietung@degewo-berlin.net";
const ADDRESS = "vermietung@degewo-berlin.net";
const answerOf = (answer) => ({ answer, sentence: "A sentence of the desk.", sources: [], contact_pages: [] });
const asked = (answer) => {
  const state = openFit(addText(createState(), OFFER), "added-1");
  return onDesk(state, { flat: "added-1", company: "degewo", value: ADDRESS, reply: answerOf(answer) });
};
const headline = (state) => /<\/header>\s*<p class="(?:say|stop)"><b>(.*?)<\/b>/s.exec(fitView(state))[1].replace("&#39;", "'");

test("where the desk gives a reason to ask, the headline says it and no good sign stands beside it", LIMIT, () => {
  const card = fitView(asked("not_listed"));
  assert.equal(headline(asked("not_listed")), "One thing to ask about: the contact address is not on the company's pages that the desk read.");
  assert.doesNotMatch(card, /good sign|fake|fraud/i);
  assert.equal(headline(asked("another_company")), "One thing to ask about: the desk says the contact address belongs to another company.");
  assert.doesNotMatch(fitView(asked("official")), /One thing to ask about/);
});

test("the desk's answer stays a reason to ask: it is no sign, turns nothing red, and check_listing says the same words", LIMIT, async (t) => {
  const state = asked("not_listed");
  const out = await act(t, "check_listing", { flat: "added-1" }, state);
  assert.match(out.headline, /^One thing to ask about: /);
  assert.equal(out.level, "none");
  assert.deepEqual(out.signs, []);
});

test("a hard sign keeps its red headline whatever the desk says", LIMIT, () => {
  const state = openFit(addText(createState(), `${OFFER}\nBitte überweisen Sie die Kaution vor der Besichtigung.`), "added-1");
  assert.match(fitView(onDesk(state, { flat: "added-1", company: "degewo", value: ADDRESS, reply: answerOf("not_listed") })), /class="stop"><b>Don&#39;t pay|class="stop"><b>Don't pay/);
});

test("the answer the assistant got from the desk changes the headline of that flat too", LIMIT, async (t) => {
  const { approve } = await import("../agents/page_link.js");
  directory.lines = [{ kind: "desk", name: "Flatwing landlords desk", domain: "landlords-desk.pages.dev", agent: true }];
  t.after(() => (directory.lines = null));
  let state = openFit(addText(createState(), OFFER), "added-1");
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: (next) => (state = next), desk: async () => ({ reply: answerOf("not_listed") }) });
  t.after(() => connect(null));
  approve("check_landlord_contact", { company: "degewo", value: ADDRESS }, [{}]);
  await actions.get("check_landlord_contact").execute({ company: "degewo", value: ADDRESS });
  assert.match(fitView(state), /One thing to ask about/);
});

// ---- 3. the month from the listing's own lines ----
const month = (lines) => {
  const flat = addText(createState(), `Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n${lines}`).flats.at(-1);
  return { value: flat.facts.monthly_eur?.value, says: words(cityPanel(flat, "money")), flat };
};
const ADDED = "This page: added from the listing you pasted (not checked)";

test("cold rent, service charges and heating are added, and the panel names the parts and whose sum it is", LIMIT, () => {
  const out = month("Kaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €");
  assert.equal(out.value, 900);
  for (const part of ["900 € a month, all in", "Cold rent: 700 €.", "Service charges: 120 €.", "Heating: 80 €.", ADDED]) assert.ok(out.says.includes(part), `${part} | ${out.says}`);
  assert.doesNotMatch(out.says, /average|date not known/);
});

for (const [name, lines, value] of [
  ["English lines", "Cold rent: €700\nService charges: €120\nHeating: €80", 900],
  ["English lines with the euro after the figure", "Rent 700 € cold\nAdditional costs: 120 EUR\nHeating costs: 80 EUR", 900],
  ["thousands dots and cents", "Kaltmiete: 1.200 €\nNebenkosten: 1.020,50 €\nHeizkosten: 80 €", 2301],
  ["zzgl. on one line", "Kaltmiete: 700 € zzgl. Nebenkosten 120 € und Heizkosten 80 €", 900],
  ["a list after commas", "700 € kalt, 120 € NK, 80 € Heizkosten", 900],
  ["service charges inkl. heating", "Kaltmiete: 700 €\nNebenkosten: 200 € inkl. Heizkosten", 900],
  ["heating inside the service charges is not added twice", "Kaltmiete: 700 €\nNebenkosten: 200 € inkl. Heizkosten\nHeizkosten: 80 €", 900],
]) {
  test(`the month from ${name}`, LIMIT, () => {
    const out = month(lines);
    assert.equal(out.value, value);
    assert.ok(out.says.includes(ADDED), out.says);
  });
}

test("a missing part is never guessed: a range or a part that is not there gives no sum", LIMIT, () => {
  for (const lines of ["Kaltmiete: 700 €\nNebenkosten: 100 - 150 €\nHeizkosten: 70 bis 90 €", "Kaltmiete: 700 €\nNebenkosten: 120 €", "Cold rent: €700\nService charges: €100 - €150\nHeating: €80"]) {
    const out = month(lines);
    assert.equal(out.value, undefined, lines);
    assert.ok(!out.says.includes(ADDED), lines);
  }
});

test("a listing with only a warm rent shows that rent, with no sum", LIMIT, () => {
  const out = month("Warmmiete: 900 €");
  assert.equal(out.value, 900);
  assert.ok(out.says.includes("The warm rent the listing gives") && !out.says.includes(ADDED), out.says);
});

test("a warm rent that differs from the sum of the parts: both are said", LIMIT, () => {
  const out = month("Kaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €\nWarmmiete: 950 €");
  assert.equal(out.value, 950);
  assert.match(out.says, /950 € a month, all in/);
  assert.match(out.says, /Its cold rent, service charges and heating add up to 900 €\./);
  assert.doesNotMatch(month("Kaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €\nWarmmiete: 900 €").says, /add up to/);
});

test("get_comparison names whose sum the monthly cost is", LIMIT, async (t) => {
  const state = addText(createState(), "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €");
  const out = await act(t, "get_comparison", {}, state);
  assert.equal(out.sources["monthly cost"] ?? Object.entries(out.sources).find(([name]) => name.includes("monthly cost"))?.[1], ADDED);
});

test("the reader still takes no figure per square metre or per year of heating for a part", () => {
  assert.equal(readInput("Heating: 2019\nService charges: 2 €/m²\nKaltmiete: 700 €").flat.heat, undefined);
  assert.equal(readInput("Service charges: 2 €/m²").flat.service, undefined);
});

// ---- 4. why a flat is out ----
const DAY = "2026-12-25";
const answeredNo = (fact, reply) => {
  const state = createState(), flat = state.flats.find((f) => f.id === "marzahn");
  return replied(state, "marzahn", fact, read_reply(reply, { flat: "marzahn", fact, date: DAY, company: flat.company }), DAY);
};
const rowOf = (state, name) => words(listView(state).split('<button class="flat').find((row) => row.includes(`<b>${name}</b>`)).split("</button>")[0]);

test("a ruled-out row gives its reason, in the panel's words and with who said it", LIMIT, () => {
  assert.match(rowOf(answeredNo("heating", "Die Heizung läuft nicht."), "Marzahn"), /Ruled out\. Heating: no\. An owner: .*25 Dec 2026/);
  assert.match(rowOf(answeredNo("genuine", "Die Wohnung ist nicht mehr frei"), "Marzahn"), /Ruled out\. Not on offer\. An owner: .*25 Dec 2026/);
});

// ---- 5. every question says what it asks ----
// changed by the order of 27 December 2026, D-040: the named tiles are now the named buttons of the row of questions.
const NAMES = [["money", /^(Monthly )?Cost$/i], ["night", /^Night noise$/i], ["sun", /^Sun$/i], ["rooms", /^Rooms$/i], ["work", /^Way( to (the )?centre)?$/i], ["safety", /^Safety$/i], ["food", /^Groceries$/i], ["kids", /^Kitas$/i], ["green", /^Park$/i]];

// BH-084
test("every question of the row is named in words on its button", () => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const html = flatView(open(createState(), id));
    for (const [question, name] of NAMES) {
      const inside = new RegExp(`<button[^>]*data-action="panel" data-id="${question}"[^>]*>([\\s\\S]*?)</button>`).exec(html)?.[1] ?? "";
      // a tile holds its value in b beside its name (BH-084)
      assert.match(inside.replace(/<svg[^]*?<\/svg>|<b>[^]*?<\/b>|<i [^>]*aria-hidden[^]*?<\/i>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(), name, `${id} ${question}`);
    }
  }
});

// ---- 6 and 7. one request in the technical details, and the link for builders ----
const TOOLS_PAGE = "https://github.com/urjhams/Flatwing/blob/main/docs/TOOLS.md";

/** The "Technical details" of the consent card of one call, as its lines. */
function details(t, action, args) {
  const element = (tag) => ({ tag, children: [], append(...more) { this.children.push(...more); }, setAttribute() {}, addEventListener() {}, showModal() {}, close() {} });
  const body = element("body");
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: { body, createElement: element }, configurable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  AssistantMount.openDialog({ title: "Ask?", sentence: "s", details: { Question: "Is it really on offer?" }, sent: `${action} ${JSON.stringify(args)}`, exact: AssistantMount.dialogContent({ action, origin: "https://flatwing.example", effect: "irreversible", arguments: args }).exact, named: AssistantMount.dialogContent({ action, origin: "x", effect: "irreversible", arguments: args }).named }, () => {});
  return body.children[0].children.find((c) => c.tag === "details").children;
}

test("the technical details hold one request, and say what its short name stands for in the visitor's words", LIMIT, (t) => {
  connect({ get: () => createState() });
  t.after(() => connect(null));
  const lines = details(t, "ask_owner", { flat: "marzahn", fact: "genuine" }).map((c) => c.textContent ?? "").join("\n");
  assert.equal(lines.split("marzahn").length, 2, lines);
  assert.match(lines, /"genuine" is the request's name for your question: really on offer\?[\s\S]*Exactly as sent: ask_owner \{"flat":"marzahn","fact":"genuine"\}$/);
});

waiting("More on the start screen and the technical details lead builders to the four tools (BH-265)", LIMIT, (t) => {
  connect({ get: () => createState() });
  t.after(() => connect(null));
  const start = startView(createState());
  assert.match(start, new RegExp(`<summary[^>]*>More\\b[\\s\\S]*<a class="builders" href="${TOOLS_PAGE}" target="_blank" rel="noopener noreferrer">For builders: four tools you can reuse</a>[\\s\\S]*</details>`), "inside More");
  const link = details(t, "ask_owner", { flat: "marzahn", fact: "pets" }).flatMap((c) => c.children ?? []).find((c) => c.tag === "a");
  assert.deepEqual([link.href, link.textContent, link.target, link.rel], [TOOLS_PAGE, "For builders: four tools you can reuse", "_blank", "noopener noreferrer"]);
});
