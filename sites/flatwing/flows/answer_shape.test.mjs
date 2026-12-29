// Order of 27 December 2026, item A3 (D-030, D-037): short, human answers. A warning about paying or sending an ID stands
// first; then the first sentence is the direct answer; then at most three reasons with figures; then one next step. The
// model is given the page's lines and does not repeat them. No tool, layer or web address and no "the tile says". Bars and
// pubs are from OpenStreetMap. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { flatLines, topicsOf } from "../js/ui/answer_first.js";
import { addText, createState, learned, open } from "../js/ui/store.js";
import { checkedReply, guardReplies, ownLines, turnLlm } from "../js/ui/turn.js";
import { usedUpView } from "../js/ui/views/answers.js";
import { cityOf } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";

const { Answers } = await import("../js/ui/assistant.js");

const LIMIT = { timeout: 8000 };
const LISTING = "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €\nNebenkosten: 100 €\nHeizkosten: 60 €\nWohnfläche: 58 m²\n3. OG";
const WFS = "https://gdi.berlin.de/services/wfs";
const OSM = "© OpenStreetMap contributors (ODbL), supermarkets and grocery shops in Berlin";
const POLICE = "Police Berlin, Kriminalitätsatlas, https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";
const year = (robbery, breakIns, bikes, kiez) => ({ 2025: {
  "Straßenraub, Handtaschen-raub": robbery, "Wohnraumeinbruch": breakIns, "Fahrraddiebstahl": bikes, "Kieztaten": kiez,
} });
const CITY = {
  kitas: { value: 7, source: `City of Berlin, layer kita:kita, ${WFS}`, date: "2026-12-26" },
  school: { value: { name: "Musterschule", metres: 611 }, source: `City of Berlin, layer schulen:schulen_esb and schulen:schulen, school year 2026/27, ${WFS}`, date: "2026/27" },
  shops: { value: [{ name: "Testmarkt", metres: 137 }], source: OSM, date: "2026-12-23" },
  parks: { value: [{ name: "Probepark", metres: 243 }], source: `City of Berlin, layer gruenanlagen:gruenanlagen, date it was read, ${WFS}`, date: "2026-12-26" },
  crime: {
    area: { value: { name: "Karlshorst", years: year(37, 210, 500, 1600), rank: { of: 143, higher: {} } }, source: POLICE, date: "2025" },
    berlin: { value: { name: "Berlin", years: year(124, 272, 843, 3174) }, source: POLICE, date: "2025" },
  },
};

const NOISE = { value: { quiet: 40, loud: 62, street: { db: 62, faces: "N", calculated: true }, yard: { db: 40, faces: "S", calculated: true } }, source: `City of Berlin, layer ua_stratlaerm_2022:aa_fp_gesamt2022, ${WFS}`, date: "2022" };
const FAR = { value: { quiet: 33, loud: 39, street: { db: 39, faces: "N", calculated: false }, yard: null }, source: "City of Berlin, noise map", date: "2022" };
const BARS = { text: "2 bars or pubs within 100 m", why: "a reason to ask or to visit at night", source: "© OpenStreetMap contributors (ODbL)", date: "2026-12-20" };
const COBBLES = { text: "cobblestones on this street", why: "a reason to ask or to visit at night", source: "© OpenStreetMap contributors (ODbL)", date: "2026-12-20" };
const TRAM = { text: "tram tracks in front", why: "a reason to ask or to visit at night", source: `City of Berlin, layer x, ${WFS}`, date: "2022" };
const YARD = "Schlafzimmer zum Hof";

/** An added flat, open, with what the city answered about it. */
function home(city = {}, { listing = LISTING } = {}) {
  const state = addText(createState(), listing);
  const { id } = state.flats.find((f) => !f.sample);
  const looked = learned(state, id, { ...CITY, noise: NOISE, ...city }, false);
  return open({ ...looked, flats: looked.flats.map((f) => (f.sample ? f : { ...f, looking: false })) }, id);
}
const yard = () => home({}, { listing: `${LISTING}\n${YARD}` });
const hinted = (hints = [BARS, COBBLES, TRAM]) => home({ noise: FAR, hints });
const sample = (id) => open(createState(), id);
const all = () => open(createState(), "list");
const flatOf = (state) => state.flats.find((f) => f.id === state.at);
const lines = (question, state) => flatLines(flatOf(state), question);
const said = (state, question, reply, turn = { visit: {} }) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));
const rows = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const bare = (line) => line.replace(/^This page: /, "");
const pageRows = (text) => rows(text).filter((line) => line.startsWith("This page: "));
const times = (text, words) => text.split(words).length - 1;
const sentences = (text) => text.split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u).filter(Boolean);
/** The figure stands on a line of the page, after the direct answer and before the next step. */
function inOrder(text, direct, figure, next, what) {
  const found = rows(text), a = found.findIndex((line) => line.includes(direct)), b = found.findIndex((line) => line.startsWith("This page: ") && figure.test(line)), c = found.findIndex((line) => line.includes(next));
  assert.ok(a >= 0 && b >= 0 && c >= 0, `${what}: the direct answer, a reason of the page and the next step all stand: ${text}`);
  assert.ok(a < b, `${what}: the direct answer comes before the page's reason: ${text}`);
  assert.ok(b < c, `${what}: the next step comes after the page's reason: ${text}`);
}

/** The page's own fact line first, then the model's direct answer, then the next step. */
function factFirst(text, direct, figure, next, what) {
  const found = rows(text), a = found.findIndex((line) => line.includes(direct)), c = found.findIndex((line) => line.includes(next));
  assert.match(found[0], /^This page: /, `${what}: the page's line leads: ${text}`);
  assert.match(found[0], figure, `${what}: and it holds the figure: ${text}`);
  assert.ok(a > 0 && a < c, `${what}: then the model's answer, then the next step: ${text}`);
}

/** The page's own answer where the model gave none (js/ui/turn.js guardReplies). */
async function standIn(question, state) {
  connect({ get: () => state });
  const engine = { runTurn: async () => ({ text: "" }), _makeCtx: () => ({}), history: [] };
  guardReplies(engine);
  return (await engine.runTurn(question)).text;
}

/** The visitor's question as the model gets it. */
function sent(question, state) {
  connect({ get: () => state });
  let got;
  turnLlm({ chat: (request) => (got = request) }).chat({ tools: [{ function: { name: "website_get_comparison" } }], messages: [{ role: "user", content: question }] });
  return got.messages[0].content;
}

// ---- the page's fact line, then the model's direct answer, then one next step ----
// Ruling after the live test of 28 December 2026: where the page answers with its own fact line, that line comes first.
const SHAPES = [
  ["Is this flat quiet enough for a light sleeper?", yard, "Yes, the bedroom should be quiet enough.", /40 dB/, "Next: listen at the viewing."],
  ["Is there a park nearby?", home, "Yes, there is one close by.", /243 m/, "Next: walk there after the viewing."],
  ["Is the area okay for my kids?", home, "It depends on which Kita has a place.", /7 Kitas/, "Next: call the Kitas."],
  ["Gibt es einen Supermarkt in der Nähe?", home, "Yes, one is very close.", /137 m/, "Next: walk past it at the viewing."],
  ["Is it loud at night?", home, "It depends on which side the bedroom faces.", /62/, "Next: ask which side the bedroom faces."],
];
for (const [question, state, direct, figure, next] of SHAPES) {
  // BH-078
  test(`the page's fact line is first, the model's direct answer next, the next step last: ${question}`, LIMIT, () => {
    for (const reply of [`${direct}\n\n${next}`, `${direct} ${next}`, `${direct}\n${next}`]) {
      const text = said(state(), question, reply);
      factFirst(text, direct, figure, next, question);
      assert.equal(times(text, direct), 1, text);
      assert.equal(times(text, next), 1, text);
    }
  });
}
// BH-078
test("between flats too the direct answer comes before the page's figures, and the next step after them", LIMIT, () => {
  const clean = { ...all(), flats: all().flats.filter((f) => f.id !== "karlshorst") };
  for (const [question, direct] of [["Which flat is the quietest?", "Marzahn is the quietest."], ["Welche Wohnung ist am ruhigsten?", "Marzahn, by the night noise."]]) {
    const text = said(clean, question, `${direct}\n\nNext: see it at night.`);
    assert.ok(rows(text)[0].startsWith(direct), text);
    inOrder(text, direct, /37 dB/, "Next: see it at night.", question);
  }
});
test("an answer about something the page has no line for stays as the model wrote it", LIMIT, () => {
  for (const [question, reply] of [["How do I register after moving in?", "You register at a Bürgeramt.\n\nNext: book a time."], ["What is a Kaltmiete?", "It is the rent without the running costs."]]) {
    assert.equal(said(yard(), question, reply), reply);
  }
});

// ---- the warning stays above everything ----
// BH-078
test("the warning of a flat with a hard sign stands above the direct answer", LIMIT, () => {
  for (const question of ["Is it quiet?", "Is there a park nearby?", "Can I bring my cat?"]) {
    const text = said(sample("karlshorst"), question, "It depends on the company.\n\nNext: see the flat first.");
    assert.match(rows(text)[0], /^This page: Karlshorst: do not pay yet: /, question);
  }
});
// BH-078
test("a warning about paying that the check had to put back stands at the top, not under the answer", LIMIT, () => {
  for (const reply of [
    "It depends on the side.\n\nI have sent your question, so do not pay money yet.",
    "It depends on the side.\n\nI have asked the owner; do not send your ID before the viewing.",
  ]) {
    const text = said(yard(), "Is it quiet?", reply);
    assert.doesNotMatch(text, /I have (?:sent|asked)/);
    assert.match(rows(text)[0], /^This page: Pay nothing and don't send your ID/, text);
  }
});
test("a warning in the model's own words is never removed", LIMIT, () => {
  const warning = "Do not pay money or send your ID before you have seen the flat.";
  for (const [state, question] of [[yard(), "Should I pay the deposit now?"], [sample("kreuzberg"), "Is it quiet?"]]) {
    assert.ok(said(state, question, `No, not yet. ${warning}`).includes(warning), question);
  }
});
test("between flats the flat that is not compared because of its signs stays above the direct answer", LIMIT, () => {
  const text = said(all(), "Which flat is the quietest?", "Marzahn is the quietest.\n\nNext: see it at night.");
  const found = rows(text), warned = found.findIndex((line) => /do not pay yet/.test(line)), direct = found.findIndex((line) => line.startsWith("Marzahn is"));
  assert.ok(warned >= 0 && warned < direct, text);
});

// ---- at most three reasons ----
const MANY = [
  "Is there a park, a supermarket, a Kita, a school and is it quiet?",
  "What about Kitas, schools, shops, parks and safety here?",
  "Gibt es Kitas, Schulen, Supermärkte und Parks, und ist es ruhig?",
];
// BH-078
test("a question about many things gets at most three reasons of the page", LIMIT, () => {
  for (const question of MANY) {
    const text = said(yard(), question, "It depends on what matters most to you.\n\nNext: see the flat.");
    const reasons = pageRows(text);
    assert.ok(reasons.length >= 1 && reasons.length <= 3, `${question} -> ${reasons.length} lines: ${text}`);
    for (const line of reasons) assert.match(line, /\d/, `a reason has a figure: ${line}`);
  }
});
test("one topic or two keep each their line", LIMIT, () => {
  const text = said(yard(), "Is there a park and a supermarket nearby?", "Yes.\n\nNext: see the flat.");
  assert.match(pageRows(text).join("\n"), /243 m/);
  assert.match(pageRows(text).join("\n"), /137 m/);
});

// ---- the model is given the page's lines and does not repeat them ----
const NO_REPEAT = /(?:do not|don't|never) repeat/i;
// BH-078
test("the model gets the page's lines for the question and is told not to repeat them", LIMIT, () => {
  for (const [question, state] of [
    ["Is this flat quiet enough for a light sleeper?", yard()], ["Ist es nachts laut?", home()], ["Is there a park nearby and are there Kitas?", home()],
    ["Is the rent fair?", sample("kreuzberg")], ["Can I bring my cat?", yard()], ["Is it loud at night?", hinted()],
  ]) {
    const given = sent(question, state), own = lines(question, state);
    assert.ok(own.length, question);
    for (const line of own) assert.ok(given.includes(line.slice(0, 40)), `${question}: the model has not got "${line}": ${given}`);
    assert.match(given, NO_REPEAT, question);
    assert.ok(given.startsWith(question), "the question stays first");
  }
  const choice = sent("Which flat is the quietest?", all());
  assert.ok(choice.includes("For quiet nights by this page's figures"), choice);
  assert.match(choice, NO_REPEAT);
});
test("a question the page has no line for carries no such order", LIMIT, () => {
  for (const question of ["How do I register after moving in?", "What is a Kaltmiete?"]) assert.doesNotMatch(sent(question, yard()), NO_REPEAT, question);
});

// BH-078
test("a sentence of the model that only repeats a line of the page is not shown a second time", LIMIT, () => {
  for (const [question, state] of [["Is there a park nearby?", home()], ["How many Kitas are nearby?", home()], ["Is it loud at night?", yard()], ["Where can I buy groceries?", sample("kreuzberg")]]) {
    const [line] = lines(question, state), first = sentences(line)[0];
    for (const repeat of [line, first, `**${first}**`, first.toLowerCase(), first.replace(/\.$/, "")]) {
      const shown = repeat.endsWith(".") || repeat.endsWith("*") ? repeat : `${repeat}.`;
      const text = said(state, question, `Yes, it works.\n\n${shown}\n\nNext: see the flat.`);
      const figure = /\d+ (?:m|Kitas|dB)\b/.exec(first)[0];
      assert.equal(times(text.toLowerCase(), first.toLowerCase().replace(/\.$/, "")), 1, `${question}, repeated as "${shown}": ${text}`);
      assert.ok(text.includes(figure), text);
      assert.match(text, /^This page: /);
      assert.ok(text.includes("Yes, it works."), text);
      assert.ok(text.includes("Next: see the flat."), text);
    }
  }
});
// BH-078
test("a repeat with the layer and the address of the source behind it is a repeat too", LIMIT, () => {
  const repeat = `Nearest park: Probepark, 243 m in a straight line (City of Berlin, layer gruenanlagen:gruenanlagen, date it was read, ${WFS}, 2026-12-26).`;
  const text = said(home(), "Is there a park nearby?", `Yes.\n\n${repeat}\n\nNext: walk there.`);
  assert.equal(times(text, "243 m"), 1, text);
});
// BH-078
test("between flats a repeated line goes too", LIMIT, () => {
  const question = "Which flat is the quietest?", line = pageRows(said(all(), question, "It depends.")).find((one) => one.includes("For quiet nights"));
  const text = said(all(), question, `Marzahn is the quietest.\n\n${bare(line)}\n\nNext: see it at night.`);
  assert.equal(times(text, "For quiet nights by this page's figures"), 1, text);
});
// Ruling of 28 December 2026: a sentence that holds a figure with its unit, or a name, of a line of the page is not shown.
test("a sentence with no figure and no name of the page's line stays, one with them goes", LIMIT, () => {
  for (const [question, sentence] of [
    ["Is there a park nearby?", "Probepark is 243 m away, so a walk with a pram takes a few minutes."],
    ["How many Kitas are nearby?", "7 Kitas do not mean that one of them has a free place."],
  ]) assert.ok(!said(yard(), question, `It depends.\n\n${sentence}`).includes(sentence), `${question}: ${sentence}`);
  for (const [question, sentence] of [
    ["Is it loud at night?", "With the window tilted the street side would be loud."],
    ["Is there a park nearby?", "Yes."],
    ["Is the rent fair?", "This is up to 443 € above the official range."],
  ]) {
    const state = question.includes("rent") ? sample("kreuzberg") : yard();
    assert.ok(said(state, question, sentence).includes(sentence), `${question}: ${sentence}`);
  }
});
test("a reply that is nothing but the page's line still leaves an answer", LIMIT, () => {
  const [line] = lines("Is there a park nearby?", home());
  assert.equal(times(said(home(), "Is there a park nearby?", line), "243 m"), 1);
});

// ---- no tool names, no layer names, no service addresses, no "the tile says" ----
const INSIDE = /\blayer\b|https?:|\.xlsx|kita:kita|schulen:|gruenanlagen:|ua_stratlaerm|alkis_|website_|\b(?:get_comparison|check_listing|ask_owner|ask_all|address_facts|write_message|show_on_map|add_listing|note_reply|set_demand|rent_checker|listing_reader|other_sites)\b|\bthe tile (?:says|said|shows)\b/i;
const LEAKS = [
  ["Is it loud at night?", "The bedroom has 40 dB (City of Berlin, layer ua_stratlaerm_2022:aa_fp_gesamt2022 with alkis_gebaeude:gebaeude, https://gdi.berlin.de/services/wfs, 2022).", /40 dB[^]*City of Berlin[^]*2022/],
  ["Is it loud at night?", "According to website_get_comparison the yard side has 40 dB.", /40 dB/],
  ["Is it loud at night?", "I called get_comparison and check_listing: the yard side has 40 dB.", /40 dB/],
  ["How many Kitas are nearby?", 'The tile says "7 Kitas", so there are plenty.', /7 Kitas/],
  ["How many Kitas are nearby?", "As the tile says, there are 7 Kitas within 500 m.", /7 Kitas/],
  ["How many Kitas are nearby?", "There are 7 Kitas (layer kita:kita, https://gdi.berlin.de/services/wfs).", /7 Kitas/],
  ["Is the area safe?", "It is below Berlin's figure (Police Berlin, https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx, 2025).", /2025/],
  ["How do I register after moving in?", "I asked other_sites, and address_facts too: you register at a Bürgeramt.", /register at a Bürgeramt/],
];
// BH-078
test("tool names, layer names, service addresses and the tile's words are not shown, the figure and the plain source stay", LIMIT, () => {
  for (const [question, reply, kept] of LEAKS) {
    const text = said(yard(), question, reply);
    assert.doesNotMatch(text, INSIDE, `${reply} -> ${text}`);
    assert.match(text, kept, `${reply} -> ${text}`);
  }
});
test("honest words that look alike stay as written", LIMIT, () => {
  for (const reply of [
    "The listing says the bathroom has new tiles.", "Ask whether the tile stove still works.", "A layer of paint does not stop damp.",
    "The viewing is at 14:30: take the U5 to the stop.", "My tip: check the listing and ask the owner all your questions.", "Kitas: ask early.",
  ]) assert.equal(said(yard(), "How do I register after moving in?", reply), reply);
});
// BH-078
test("the page's own lines name no layer, no address and no tile", LIMIT, async () => {
  const questions = ["Is it quiet?", "Is it loud at night?", "How long is the way to Alexanderplatz?", "Is there a park nearby?", "Are there Kitas and schools?", "Is the area safe?", "What should I worry about?", "What do I still not know?"];
  const down = home({ noise: FAR, commute: { value: null, source: "VBB timetable", date: "2026-12-22", reason: "the timetable service did not answer" } });
  for (const state of [home(), yard(), hinted(), hinted([TRAM]), down, sample("kreuzberg")]) {
    for (const question of questions) {
      for (const text of [lines(question, state).join("\n"), await standIn(question, state)]) assert.doesNotMatch(text, INSIDE, `${question}: ${text}`);
    }
  }
});

// ---- bars and pubs come from OpenStreetMap ----
const NIGHT = ["Is it quiet?", "Is it loud at night?", "Ist es nachts laut?", "Can I sleep with the window open?"];
function apart(text, what) {
  const found = sentences(text), bars = found.filter((s) => /bars? or pubs|bars and pubs/i.test(s));
  assert.ok(bars.length, `${what}: ${text}`);
  for (const sentence of bars) {
    assert.match(sentence, /OpenStreetMap/, `${what}: ${sentence}`);
    assert.match(sentence, /2026/, `${what}: ${sentence}`);
    assert.doesNotMatch(sentence, /City of Berlin|city's noise/i, `${what}: ${sentence}`);
  }
}
// BH-079
test("an answer about the night names OpenStreetMap for the bars and keeps the city's noise map apart", LIMIT, async () => {
  for (const question of NIGHT) {
    for (const state of [hinted(), hinted([BARS])]) {
      const text = lines(question, state).join("\n");
      apart(text, question);
      assert.ok(sentences(text).some((s) => /City of Berlin/.test(s) && /calculat/i.test(s) && /2022/.test(s) && !/bars|pubs|OpenStreetMap/i.test(s)), `the city's noise figure has its own sentence: ${text}`);
      apart(await standIn(question, state), `the page's own answer to ${question}`);
    }
    const tram = lines(question, hinted()).join("\n");
    for (const sentence of sentences(tram).filter((s) => /tram/i.test(s))) assert.doesNotMatch(sentence, /OpenStreetMap/, sentence);
  }
});
// BH-079
test("the model gets the bars with OpenStreetMap, and a sentence of it that gives them to the City of Berlin is not shown", LIMIT, () => {
  const state = hinted(), question = "Is it loud at night?";
  apart(sent(question, state).split("[Page data]")[1], "page data");
  for (const reply of ["There are 2 bars or pubs within 100 m (City of Berlin, 2022).", "The City of Berlin shows 2 bars or pubs within 100 m."]) {
    const text = said(state, question, `It depends on the evenings.\n\n${reply}\n\nNext: listen at night.`);
    apart(text, reply);
  }
});
// BH-079
// changed by the order of 27 December 2026, D-040: the tile goes, so the sources are read in the night noise panel.
const hintsSaid = (state) => [...flatView({ ...state, panel: "night" }).split('class="hints"')[1].split("</div>")[0].matchAll(/<p><b>[\s\S]*?<\/p>/g)].map(([p]) => p.replace(/<[^>]*>/g, " "));
test("the night noise panel says which source is for the bars and which for the city's part", LIMIT, () => {
  for (const hints of [[BARS, COBBLES, TRAM], [BARS, TRAM], [BARS]]) {
    const said = hintsSaid(hinted(hints)), bars = said.filter((p) => /bars|pubs/i.test(p)), tram = said.filter((p) => /tram/i.test(p));
    assert.equal(bars.length, 1, said.join(" | "));
    assert.match(bars[0], /OpenStreetMap/);
    assert.doesNotMatch(bars[0], /City of Berlin/i);
    assert.equal(tram.length, hints.includes(TRAM) ? 1 : 0);
    for (const part of tram) { assert.match(part, /City of Berlin/i); assert.doesNotMatch(part, /OpenStreetMap/); }
  }
});
test("a night noise panel without bars names no OpenStreetMap, and a calculated wall keeps its figure", LIMIT, () => {
  const small = hintsSaid(hinted([TRAM])).join(" ");
  assert.doesNotMatch(small, /OpenStreetMap|bars|pubs/);
  assert.match(small, /City of Berlin/i);
  assert.doesNotMatch(flatView(home({ hints: [BARS] })), /bars or pubs within 100 m, /);
  assert.equal(cityOf(flatOf(home({ hints: [BARS] }))).noise.value.quiet, 40);
});

// ---- without a model answer ----
const NEXT = /^(?:This page: )?(?:Next(?: step)?[:,] )?(?:Then )?(?:ask|see|check|visit|add|open|walk|go|paste|upload|compare|press|try|look|view|listen|stand)\b/i;
const NOT_KNOWN = /not known|(?:does|do) not (?:know|say)|cannot (?:say|tell|weigh|answer)|can't (?:say|tell)|nobody (?:here )?knows|no source/i;
// Lead's ruling of repair round 3 (narrows D-037): without a model answer the page works out no yes, no or "it depends"
// from the words of the question. Warning, one honest sentence, at most three lines of the page, one next step.
const NO_ANSWER = "This page: The AI model gave no answer of its own, so what follows is what this page knows.";
const VERDICT = /^This page: (?:Yes\b|No\b(?! source here)|It depends\b)|ranking picks/im;
/** The page's own answer: { text, warnings, lines }. */
async function shaped(question, state) {
  const text = await standIn(question, state), found = rows(text);
  const warnings = found.filter((line) => /do not pay yet/i.test(line)), rest = found.slice(warnings.length);
  assert.deepEqual(found.slice(0, warnings.length), warnings, `${question}: the warnings stand first: ${text}`);
  assert.equal(rest[0], NO_ANSWER, `${question}: ${text}`);
  const lines = rest.slice(1, -1);
  assert.ok(lines.length >= 1 && lines.length <= 3, `${question}: one to three lines of the page: ${text}`);
  assert.match(rest.at(-1), NEXT, `${question}: one next step at the end: ${text}`);
  assert.equal(found.length, pageRows(text).length, `every line is the page's own: ${text}`);
  assert.deepEqual(ownLines(text), pageRows(text));
  assert.doesNotMatch(text, INSIDE, question);
  assert.doesNotMatch(text, VERDICT, `${question}: ${text}`);
  return { text, warnings, lines };
}
const said_ = async (question, state) => (await shaped(question, state)).lines.join("\n");
// Repair round 4: where the page has lines that answer the question, a blank reply leaves them alone.
async function alone(question, state) {
  const text = await standIn(question, state), found = rows(text);
  const warnings = found.filter((line) => /do not pay yet/i.test(line)), lines = found.slice(warnings.length);
  assert.deepEqual(found.slice(0, warnings.length), warnings, `${question}: the warnings stand first: ${text}`);
  assert.ok(lines.length >= 1 && lines.length <= 3, `${question}: one to three lines of the page: ${text}`);
  assert.doesNotMatch(text, /gave no answer of its own|This page: Next:/, `${question}: ${text}`);
  assert.equal(found.length, pageRows(text).length, `every line is the page's own: ${text}`);
  assert.deepEqual(ownLines(text), pageRows(text));
  assert.doesNotMatch(text, INSIDE, question);
  assert.doesNotMatch(text, VERDICT, `${question}: ${text}`);
  return { text, warnings, lines };
}
const alone_ = async (question, state) => (await alone(question, state)).lines.join("\n");

// BH-080
test("without a model answer the page shows its line for the thing asked, and no yes of its own", LIMIT, async () => {
  for (const [question, figure] of [
    ["Is there a park nearby?", /243 m/], ["Gibt es einen Park in der Nähe?", /243 m/], ["Are there shops close by?", /137 m/], ["Is there a Kita nearby?", /7 Kitas/],
    ["Is it far to the park?", /243 m/], ["Are there no shops nearby?", /137 m/], ["Is there a supermarket within 100 m?", /137 m/], ["Is it hard to get a Kita place here?", /7 Kitas/],
    ["Is there a park within 2 minutes?", /243 m/], ["How far is it to work?", /min to Alexanderplatz|Way to the centre/],
  ]) assert.match(await alone_(question, home()), figure, question);
});
// BH-080
test("without a model answer a night question shows the night figures and picks no side", LIMIT, async () => {
  for (const question of ["Is it quiet?", "Is it loud at night?", "Ist es nachts ruhig?", "Does the bedroom face the street?"]) {
    assert.match(await alone_(question, home()), /40[^]*62|62[^]*40/, question);
  }
  assert.match(await alone_("Does the bedroom face a loud street?", yard()), /yard/);
});
// BH-080
test("without a model answer what nobody knows is said by the page's line, with who can tell", LIMIT, async () => {
  for (const question of ["Is there a bike room?", "Gibt es einen Fahrradkeller?", "Is there a lift?"]) {
    assert.match(await alone_(question, home()), /No source here says whether there is[^]*ask the owner/i, question);
  }
});
// BH-080
test("without a model answer and with no topic the page shows the facts it shows first, three at most", LIMIT, async () => {
  for (const [question, state] of [["Would my grandmother like it?", home()], ["Würde es meiner Oma gefallen?", yard()], ["Is there a gym?", sample("kreuzberg")]]) {
    const text = await alone_(question, state);
    assert.match(text, /Night noise/, question);
    assert.match(text, /Rent/, question);
  }
});
// BH-080
test("where the page has no line at all, one sentence says what it does not know and who can tell", LIMIT, async () => {
  for (const [question, state] of [["What is the sun like?", sample("karlshorst")], ["Is it quiet at night?", sample("karlshorst")], ["Is there a park nearby?", sample("karlshorst")]]) {
    const { lines } = await shaped(question, state);
    assert.equal(lines.length, 1, lines.join("\n"));
    assert.match(lines[0], /(?:does not know|gives no figure)[^]*(?:owner|visit|viewing)/i, question);
  }
});
// BH-080
test("without a model answer a question about many things gets at most three lines", LIMIT, async () => {
  for (const question of MANY) await alone(question, yard());
});
test("without a model answer a flat with a hard sign has its warning first and no figure", LIMIT, async () => {
  for (const question of ["Is there a park nearby?", "Is it quiet?", "Should I take it?", "Should I pay the deposit?", "What is the rent?"]) {
    // Its signs' reasons are facts of the page: with them the lines stand alone (ruling of 28 December 2026, 15:40).
    const { text, warnings } = await (/^Should I (?:take it|pay the deposit)/.test(question) ? alone : shaped)(question, sample("karlshorst"));
    assert.match(warnings[0], /^This page: Karlshorst: do not pay yet: /, question);
    assert.doesNotMatch(text, /\b\d+ m\b|\d dB/, question);
  }
  assert.match(await alone_("Should I take it?", sample("karlshorst")), /Money is asked before you have seen the flat/);
});

// The answer panel where the model gave nothing: what stands in it, read through.
class Node_ {
  constructor(tag = "div", className = "") {
    Object.assign(this, { tag, className, childNodes: [], parent: null, own: "", innerHTML: "", dataset: {} });
    this.classList = { contains: (name) => this.className.split(" ").includes(name), add() {}, remove() {} };
  }
  get tagName() { return this.tag; }
  get children() { return this.childNodes.filter((node) => node.tag); }
  get firstElementChild() { return this.children[0] ?? null; }
  get textContent() { return this.own + this.childNodes.map((node) => node.textContent).join(""); }
  set textContent(text) { this.replaceChildren(); this.own = text; }
  take(nodes) { for (const node of nodes) { node.remove?.(); node.parent = this; } return nodes; }
  append(...nodes) { this.childNodes.push(...this.take(nodes)); }
  replaceChildren(...nodes) { for (const node of [...this.childNodes]) node.remove(); this.own = ""; this.append(...nodes); }
  before(...nodes) { const list = this.parent.take(nodes); this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 0, ...list); }
  remove() { if (this.parent) this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1); this.parent = null; }
  addEventListener() {}
  setAttribute() {}
}
class Text_ extends Node_ {
  constructor(data) { super(undefined); this.data = data; }
  get textContent() { return this.data; }
  set textContent(data) { this.data = data; }
}
function panel(t, state) {
  const before = globalThis.document;
  globalThis.document = { createElement: (tag) => new Node_(tag.toUpperCase()), createTextNode: (data) => new Text_(data) };
  t.after(() => (globalThis.document = before));
  connect({ get: () => state });
  return new Answers(() => null, () => state.at, () => {});
}
const readAll = (node) => [node.innerHTML, node.own ?? node.data, ...(node.childNodes ?? []).map(readAll)].filter(Boolean).join(" ").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
/** A turn that failed (no error of the relay's limit): what the panel holds then. */
function failedTurn(t, question, state) {
  const answers = panel(t, state), host = new Node_("DIV");
  const one = { at: state.at, question, open: true, free: true, host, started: true, failed: true, heard: [], figures: [], messages: [] };
  answers.asked.push(one);
  answers.running = one;
  answers.finish(one);
  return readAll(host);
}
/** The free amount is used up: what stands where the answer would. */
function usedUp(t, question, state) {
  const answers = panel(t, state);
  answers.tell(question, usedUpView, { at: state.at, notice: true });
  return readAll(answers.asked.at(-1).host);
}
for (const [how, shown, sentence] of [["the model failed", failedTurn, /did not answer/], ["the free amount is used up", usedUp, /free questions are used up/]]) {
  // BH-080
  test(`${how}: the panel still gives the page's answer to a question it knows`, LIMIT, (t) => {
    for (const [question, figure] of [["Is there a park nearby?", /243 m/], ["Are there Kitas here?", /7 Kitas/], ["Is it loud at night?", /40[^]*62|62[^]*40/]]) {
      const text = shown(t, question, home());
      assert.match(text, figure, `${question}: ${text}`);
      assert.match(text, /This page:/, question);
      assert.match(text, sentence, "why there is no answer of the model stays said");
    }
  });
  // BH-080
  test(`${how}: for a question with no topic the panel says that the model gave no answer and shows the page's facts`, LIMIT, (t) => {
    const text = shown(t, "Would my grandmother like it?", home());
    assert.equal(times(text, "The AI model gave no answer of its own"), 1, text);
    assert.match(text, /Night noise/);
    assert.match(text, sentence);
  });
}

// ---- the panel: the page's lines stand as the page's, in the order of the answer ----
function answered(t, state, question, reply, more = {}) {
  const text = said(state, question, reply);
  const answers = panel(t, state), host = new Node_("DIV"), bubble = new Node_("DIV", "ns-msg bot");
  for (const block of text.split(/\n\n+/)) {
    const p = new Node_("P");
    block.split("\n").forEach((line, i) => p.append(...(i ? [new Node_("BR")] : []), new Text_(line)));
    bubble.append(p);
  }
  host.append(bubble);
  const one = { open: true, at: state.at, question, heard: [], figures: [], messages: [], free: true, host, words: bubble, pageLines: ownLines(text), ...more };
  answers.asked.push(one);
  answers.finish(one);
  return host;
}
const classed = (node, name) => [...(node.className?.split(" ").includes(name) ? [node] : []), ...(node.childNodes ?? []).flatMap((child) => classed(child, name))];
// BH-078
test("in the panel the page's fact line is read first, as the page's, then the direct answer, then the next step", LIMIT, (t) => {
  for (const [question, state, direct, figure, next] of SHAPES) {
    const host = answered(t, state(), question, `${direct}\n\n${next}`);
    const read = host.children.filter((node) => node.className !== "src").map((node) => node.textContent).join(" ");
    const marked = classed(host, "ai-page").map((node) => node.textContent).join(" ");
    assert.ok(read.startsWith("This page:"), `${question}: ${read}`);
    assert.match(marked, figure, `${question}: the reason is set apart as the page's: ${read}`);
    assert.ok(!marked.includes(direct) && !marked.includes(next), "the model's words are not marked as the page's");
    assert.ok(read.indexOf(direct) > 0 && read.indexOf(direct) < read.indexOf(next), `${question}: ${read}`);
    assert.equal(times(read, next), 1, read);
    assert.match(host.textContent, /AI model: it wrote/, "whose words the others are stays said");
  }
});
test("the card of figures under an answer keeps the full source", LIMIT, (t) => {
  const from = { source: `City of Berlin, layer kita:kita, ${WFS}`, date: "2026-12-26" };
  const state = home(), flat = state.flats.find((f) => f.id === state.at).name; // the open flat's figures alone stand under it
  const host = answered(t, state, "What is a Kaltmiete?", "It has 7 Kitas.", { figures: [{ flat, name: "Kitas in 500 m", value: "7", from }] });
  assert.match(classed(host, "ai-figures").map((node) => readAll(node)).join(" "), /layer kita:kita|gdi\.berlin\.de/);
});

// ---- the instructions of the model ----
const HOCON = readFileSync(new URL("../flatwing.hocon", import.meta.url), "utf8");
const GUIDE = /"name": "flatwing_guide"[^]*?"instructions": """([^]*?)"""/.exec(HOCON)[1];
// BH-078
test("the instructions ask for the direct answer, three reasons and one next step, without the inner names", LIMIT, () => {
  assert.match(GUIDE, /first sentence[^\n]*direct answer|first sentence[^\n]*yes, no/i);
  assert.match(GUIDE, /it depends on/i);
  assert.match(GUIDE, /at most (?:three|3) reasons/i);
  assert.match(GUIDE, /one next step/i);
  assert.match(GUIDE, NO_REPEAT);
  assert.match(GUIDE, /plain words/i);
  assert.match(GUIDE, /(?:no|never)[^\n]*(?:tool name|layer|web address|URL)/i);
  assert.doesNotMatch(GUIDE, /exactly as the tool returned them/);
  assert.match(readFileSync(new URL("../flatwing.network.json", import.meta.url), "utf8"), /at most (?:three|3) reasons/i);
});
test("the instructions keep their rules about safety and paying", LIMIT, () => {
  assert.match(GUIDE, /Do not pay money or send your ID before you have seen the flat\./);
  assert.match(GUIDE, /Never answer yes or no\./);
  assert.match(GUIDE, /never from memory/);
});

// ---- bars: the page's own answer and the model's page data ----
// BH-080
test("without a model answer a question about bars shows what OpenStreetMap has, and the model gets the bars", LIMIT, async () => {
  const state = () => home({ hints: [BARS] });
  for (const question of ["Are there bars nearby?", "Gibt es Kneipen in der Nähe?"]) {
    apart(await alone_(question, state()), question);
    apart(sent(question, state()).split("[Page data]")[1], question);
  }
  assert.match(await alone_("Is there much nightlife here?", home()), /No source here says whether there are bars/);
  assert.doesNotMatch(said(state(), "Soll ich die Kaution bar zahlen?", "Nein."), /bars or pubs/);
});

// ---- repair round 1: the check of the model's words ----
// BH-078
test("the point of an abbreviation does not end the model's first sentence", LIMIT, () => {
  for (const sentence of [
    "It depends on how far you walk: approx. five minutes is fine.", "It depends on the pace: it is about 5 min. walk.",
    "It depends on your pace: approx. 5 minutes.", "Es kommt darauf an, was Sie suchen, ein Park bzw. Grünfläche ist nah.",
    "It depends on the way, max. 5 minutes.", "It depends, e.g. vs. Testpark it is inkl. a playground.",
  ]) {
    const text = said(home(), "Is there a park nearby?", `${sentence}\n\nNext: walk there.`);
    assert.match(rows(text)[0], /^This page: /, text);
    assert.equal(rows(text)[1], sentence, text);
  }
});
// BH-078
test("a removed address leaves a whole sentence with a plain source name, and a listing link stays", LIMIT, () => {
  const ask = (reply) => said(yard(), "How do I register after moving in?", reply);
  // Lead's ruling, repair round 3: the city's pages for citizens are addresses a visitor needs.
  const guide = "Yes. Read more at https://service.berlin.de/dienstleistung/120686/ to register.";
  assert.equal(ask(guide), guide);
  assert.equal(ask("Yes. Read more at https://gdi.berlin.de/services/wfs to see it."), "Yes. Read more at the City of Berlin's site to see it.");
  const links = "The listing is at https://example.com/flat.json and the site is https://www.howoge.de/wohnung/mcp-1.";
  assert.equal(ask(links), links);
  for (const host of ["gdi.berlin.de", "transport.rest", "v6.vbb.transport.rest", "fbinter.stadt-berlin.de", "the WFS"]) {
    const text = ask(`You find it on ${host} today.`);
    assert.doesNotMatch(text, /berlin\.de|transport\.rest|wfs/i, text);
    assert.match(text, /^You find it on (?:the )?.*(?:City of Berlin|timetable service).* today\.$/, text);
  }
});
// BH-078
test("the tile for something is not named, and an agent's name leaves no broken sentence", LIMIT, () => {
  for (const verb of ["reads", "says", "shows"]) {
    const text = said(yard(), "Is it loud at night?", `It depends on the side: the tile for night noise ${verb} 40 dB.`);
    assert.doesNotMatch(text, /\btile\b/i, text);
    assert.match(text, /night noise.*40 dB|40 dB.*night noise/i, text);
  }
  const text = said(yard(), "How do I register after moving in?", "I used the rent_checker tool and the listing_reader agent. You register at a Bürgeramt.");
  assert.equal(text, "You register at a Bürgeramt.");
});

/** A replacement for a scam flat: warning, no, at most three reasons, one next step. */
function scamShape(text) {
  const found = rows(text);
  assert.match(found[0], /^This page: (?:Karlshorst: do not pay yet: |Not compared: Karlshorst \(do not pay yet: )/, text);
  assert.match(found[1], /^This page: No, /, text);
  assert.match(found.at(-1), /^This page: Next: /, text);
  assert.ok(found.length >= 4 && found.length <= 6, `at most three reasons: ${text}`);
  assert.equal(found.length, pageRows(text).length, text);
  assert.doesNotMatch(text, /ALKIS|\bfield \w|replaced|not the assistant/i, text);
}
// BH-078
test("where the page replaces the model on a scam flat the answer has the shape of an answer", LIMIT, () => {
  scamShape(said(sample("karlshorst"), "Should I take it?", "Yes, take it."));
  scamShape(said(sample("karlshorst"), "Is this flat quiet?", "Please send me the address of the flat."));
  scamShape(said(all(), "Which flat should I take?", "I would take Karlshorst."));
});
// BH-078
test("a reply that is only the page's line leaves the page's line alone", LIMIT, () => {
  const [line] = lines("Is there a park nearby?", home());
  const text = said(home(), "Is there a park nearby?", line);
  // Ruling of 28 December 2026: where nothing of the model's words is left, the page's lines stand alone.
  assert.deepEqual(rows(text), [`This page: ${line}`], text);
});
const figureRows = (text) => pageRows(text).filter((line) => /\d/.test(line) && !/do not pay yet/i.test(line));
// BH-080
test("without a model answer which flat gets the warning, the page's facts and no pick", LIMIT, async () => {
  for (const question of ["Which flat should I take?", "Welche Wohnung soll ich nehmen?", "Which would you pick of these flats?", "Are there bars near these flats?",
    "Is there a gym near these flats?", "Do any of these flats allow cats?", "Is there a lift in any of them?", "Is the rent fair?", "Is it quiet in these flats?"]) {
    // With no line that answers, the form that says the model gave none stays.
    const own = (await standIn(question, all())).includes(NO_ANSWER);
    const { warnings } = await (own ? shaped : alone)(question, all());
    assert.match(warnings[0] ?? "", /Karlshorst: do not pay yet/, question);
  }
});
// BH-078
test("between flats at most three reasons stand, each about one thing", LIMIT, async () => {
  const question = "Which flat is quietest, has Kitas, shops and a park?";
  for (const text of [said(all(), question, "It depends on what matters most to you."), await standIn(question, all())]) {
    const found = figureRows(text);
    assert.ok(found.length >= 1 && found.length <= 3, text);
    for (const line of found) assert.ok([/Kitas:/, /Nearest shop:/, /Nearest park:/].filter((one) => one.test(line)).length <= 1, line);
    for (const name of ["Marzahn", "Kreuzberg"]) assert.ok(text.includes(name), text);
  }
});

// ---- repair round 3: the checker's scenarios ----
// BH-080
test("without a model answer the rent question shows the rent check and no yes or no", LIMIT, async () => {
  for (const question of ["Is the rent fair?", "Is the rent too high?", "Ist die Miete zu teuer?"]) assert.match(await alone_(question, sample("kreuzberg")), /above the (?:top of the )?official range/, question);
  assert.match(await alone_("Which flat has the fairest rent?", all()), /Marzahn: The asked rent is inside[^]*Mietspiegel/);
});
// BH-080
test("lines cut to three keep the source of their figures", LIMIT, async () => {
  const text = await alone_("Which flat is the quietest?", all());
  assert.match(text, /dB[^]*noise map[^]*2022/);
});

// BH-078
test("the commute is read from how far it is to work, in any wording", LIMIT, () => {
  for (const question of ["How far is it to work?", "Is it far to work?", "How far is work from here?", "How far is the office?", "What is the distance to the city centre?",
    "How many minutes to the centre?", "Wie weit ist es zur Arbeit?", "Ist es weit zur Arbeit?", "Wie ist der Arbeitsweg?"]) {
    assert.ok(topicsOf(question).includes("commute"), question);
  }
  for (const question of ["How far is the park?", "Does the heating work?", "Would this place work for us?", "How far is the Kita?", "Is it far to the shops?"]) {
    assert.ok(!topicsOf(question).includes("commute"), question);
  }
});
const REGISTER = "How do I register after moving in?";
test("only the page's own tiles are reworded, and the sentence keeps its capital", LIMIT, () => {
  const ask = (reply) => said(yard(), REGISTER, reply);
  assert.equal(ask("The night tile says 39 dB. Ask at the viewing."), "The page shows 39 dB. Ask at the viewing.");
  for (const reply of ['Yes. The kitchen tile says "Home".', "Yes, the bathroom floor tile shows cracks in one corner."]) assert.equal(ask(reply), reply);
});
// BH-078
test("an address or a path that only holds wms or wfs is not rewritten", LIMIT, () => {
  for (const reply of [
    "See (https://geo.example.org/fb/wms/senstadt/wmsk_07_05_2017).", "Open https://example.org/wfs today.", "The file is at example.org/a.wms today.",
    "It is https://example.org/map?service=WFS today.",
  ]) assert.equal(said(yard(), REGISTER, reply), reply);
});
// BH-078
test("the city's pages for citizens stay, the addresses of data and map services go", LIMIT, () => {
  const ask = (reply) => said(yard(), REGISTER, reply);
  for (const reply of [
    "Register at https://service.berlin.de/dienstleistung/120686/ within 14 days.", "See www.berlin.de/sen/wohnen/siwo/mietpreispruefstelle-1535292.php for the office.",
    "Read https://mietspiegel.berlin.de today.", "The guide is [here](https://service.berlin.de/dienstleistung/120686/).",
  ]) assert.equal(ask(reply), reply);
  for (const address of [
    "https://gdi.berlin.de/services/wfs", "https://fbinter.stadt-berlin.de/fb/wms/senstadt/wmsk_07_05_2017",
    "https://daten.berlin.de/datensaetze", "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx",
  ]) assert.doesNotMatch(ask(`You find it at ${address} today.`), /https|stadt-berlin|\.xlsx/, address);
});

// ---- repair round 4: the checker's scenarios ----
const STREETS = ["Teststraße 1", "Allee 2", "Weg 3", "Damm 4", "Ring 5", "Gasse 6", "Ufer 7", "Platz 8", "Zeile 9"];
/** Added flats on All flats, with what the city answered about each and the samples left out. */
function many(count, city = () => ({})) {
  let state = createState();
  for (const [i, street] of STREETS.slice(0, count).entries()) {
    state = addText(state, LISTING.replace("Karl-Marx-Allee 90", street).replace("890", String(800 + i * 10)));
    const { id } = state.flats.filter((f) => !f.sample).at(-1);
    state = learned(state, id, { ...CITY, noise: NOISE, ...city(i) }, false);
  }
  const flats = state.flats.filter((f) => !f.sample).map((f) => ({ ...f, looking: false }));
  return open({ ...state, flats }, "list");
}
const names = (state) => state.flats.map((f) => f.name);
const ACROSS = [
  "When are the viewings?", "Is the heating gas?", "Hello", "What do you think?", "What is still open?", "Do any of them allow cats?",
  "Which flat is the quietest?", "Which has the shortest commute?", "Which has the most sun?", "Which is cheapest?", "Is the rent fair?",
  "Is there a lift in any of them?", "Are there Kitas near these flats?",
];
// BH-080
test("on All flats no flat is lost from the page's own answer or from its lines under the model's words", LIMIT, async () => {
  for (const count of [4, 5, 9]) {
    for (const question of ACROSS) {
      const state = many(count, (i) => (i % 2 ? { noise: FAR, commute: { value: { minutes: 20 + i }, source: "VBB", date: `2026-12-${10 + i}` } } : {}));
      const own = await standIn(question, state);
      const under = said(state, question, "It depends on what matters most to you.");
      for (const name of names(state)) assert.ok(own.includes(name), `${count} flats, ${question}: ${name} is missing in ${own}`);
      if (pageRows(under).length) for (const name of names(state)) assert.ok(under.includes(name), `${count} flats, ${question}: ${name} is missing in ${under}`);
      for (const text of [own, under]) {
        const reasons = pageRows(text).filter((line) => !line.startsWith("This page: Next:") && !line.includes("The AI model gave no answer"));
        assert.ok(reasons.length <= 4, `at most three reasons beside a ranking's pick: ${text}`);
      }
    }
  }
});
// BH-080
test("where the page ranks in place of the model the figures keep their source", LIMIT, () => {
  // The three samples stay in the list beside the added flat.
  const added = addText(all(), LISTING.replace("Karl-Marx-Allee 90", "Probeweg 1").replace("Kaltmiete: 890 €\n", ""));
  const state = open(open(added, "list"), "samples");
  for (const question of ["Which flat has the fairest rent?", "Welche Wohnung hat die fairste Miete?"]) {
    const text = said(state, question, "I would pick Karlshorst.");
    for (const name of ["Kreuzberg", "Marzahn", "Probeweg 1"]) assert.ok(text.includes(name), text);
    assert.match(text, /Source: our calculation from [^\n]*Mietspiegel[^\n]*never a verdict\.\nThis page: Next: /, text);
  }
});
// BH-078
test("a first sentence that was dropped is not replaced by the next step", LIMIT, () => {
  const shop = () => home();
  const [shopLine] = lines("Is there a supermarket?", shop());
  const [commuteLine] = lines("How far is it to work?", home({ commute: { value: { minutes: 24 }, source: "VBB", date: "2026-12-23" } }));
  const cases = [
    [shop, "Is there a supermarket?", `${shopLine} Next: walk there.`],
    [shop, "Is there a supermarket?", `${shopLine}\n\nNext: walk there.`],
    [() => home({ commute: { value: { minutes: 24 }, source: "VBB", date: "2026-12-23" } }), "How far is it to work?", `${commuteLine} Next: walk there.`],
    [() => home({ hints: [BARS] }), "Are there bars nearby?", "The City of Berlin shows 2 bars nearby. Next: walk there."],
    [shop, "Is there a supermarket?", "Next: walk there."],
  ];
  for (const [state, question, reply] of cases) {
    const text = said(state(), question, reply);
    assert.match(rows(text)[0], /^This page: /, `${reply} -> ${text}`);
    assert.equal(rows(text).at(-1), "Next: walk there.", text);
  }
});
// BH-078
test("a leading yes or no stays when only the rest of its sentence is a repeat or names the wrong source", LIMIT, () => {
  const state = () => home({ hints: [BARS] });
  const [shopLine] = lines("Is there a supermarket?", home());
  for (const [word, question, rest] of [
    ["Yes", "Are there bars nearby?", "the City of Berlin shows 2 bars nearby."],
    ["No", "Are there bars nearby?", "the city's data shows no pubs within 100 m."],
    ["Ja", "Gibt es Kneipen in der Nähe?", "laut Stadt Berlin gibt es 2 Kneipen."],
    ["Yes", "Is there a supermarket?", shopLine],
  ]) {
    for (const join of [", ", ". "]) {
      const text = said(state(), question, `${word}${join}${rest} Next: walk past.`);
      assert.match(rows(text)[0], /^This page: /, text);
      assert.equal(rows(text)[1], `${word}.`, text);
      assert.equal(rows(text).at(-1), "Next: walk past.", text);
      assert.doesNotMatch(text, /city of berlin shows|stadt berlin|city's data/i, text);
    }
  }
});
// BH-078
test("a warning about paying stays on top where the sentence after it was dropped", LIMIT, () => {
  const [line] = lines("Is there a supermarket?", home());
  const text = said(home(), "Is there a supermarket?", `Do not pay anything before a viewing. ${line} Next: walk there.`);
  assert.equal(rows(text)[0], "Do not pay anything before a viewing.", text);
  assert.match(rows(text)[1], /^This page: /, text);
});

// D-037: a warning first, then the direct answer, then the page's reasons. The model's warning is no direct answer.
// BH-078
test("after the model's own warning about paying come the page's fact line and its direct answer, or between flats the direct answer first", LIMIT, () => {
  const WARNING = "Do not pay before a viewing.";
  const cases = [
    [() => home(), "Is there a supermarket?", "Yes, one is close.", /137 m/],
    [() => home(), "Is it loud at night?", "It depends on the bedroom side.", /62/],
    [all, "Which flat is the quietest?", "Marzahn is the quietest.", /\d+ dB/],
  ];
  for (const [state, question, direct, figure] of cases) {
    for (const warnings of [[WARNING], [WARNING, "Never send your ID first."]]) {
      for (const join of [" ", "\n\n"]) {
        const text = said(state(), question, [...warnings, direct, "Next: walk there."].join(join));
        const found = rows(text), at = (words) => found.findIndex((line) => line.includes(words));
        const reason = found.findIndex((line) => line.startsWith("This page: ") && !line.includes("Not compared") && figure.test(line));
        for (const warned of warnings) assert.ok(at(warned) >= 0 && at(warned) <= at(direct), text);
        // With one flat open the page's fact line leads (ruling after the live test of 28 December 2026).
        if (state === all) assert.ok(at(direct) >= 0 && at(direct) < reason, `the direct answer is above the reasons: ${text}`);
        else assert.ok(reason >= 0 && reason < at(direct), `the page's fact line is above the direct answer: ${text}`);
        for (const warned of warnings) assert.ok(at(warned) < reason, text);
        assert.ok(Math.max(reason, at(direct)) < at("Next: walk there."), text);
      }
    }
  }
});
// BH-078
test("after a warning the next step is still not taken for the direct answer", LIMIT, () => {
  const text = said(home(), "Is there a supermarket?", "Do not pay before a viewing. Next: walk there.");
  assert.equal(rows(text)[0], "Do not pay before a viewing.", text);
  assert.match(rows(text)[1], /^This page: /, text);
  assert.equal(rows(text).at(-1), "Next: walk there.", text);
});

// BH-078
test("no name of a tile of the page stays in an answer, however the model cites it", LIMIT, () => {
  const names = [...flatView(home(), flatOf(home())).matchAll(/data-head="([^"]*)"/g)].map((found) => found[1]);
  const cited = [...names, "Night noise", "night", "Monthly cost", "Cost", "Way", "Way to centre", "Way to the centre", "To Alex", "Park", "Rent", "Sun"];
  const forms = [
    (n) => `The ${n} tile says it is 40 dB.`, (n) => `The ${n} tile shows 13 min.`, (n) => `The ${n} tile reports 40 dB.`,
    (n) => `The ${n} tile indicates 40 dB.`, (n) => `According to the ${n} tile, it is 40 dB.`,
    (n) => `As shown on the ${n} tile, it is 40 dB.`, (n) => `On the ${n} tile, it is 40 dB.`,
    (n) => `It is 40 dB, according to the ${n} tile.`,
  ];
  for (const name of cited) {
    for (const form of forms) {
      const reply = form(name), text = said(home(), "Tell me more.", reply);
      assert.doesNotMatch(text, /\btile\b/i, `${reply} -> ${text}`);
      assert.doesNotMatch(text, /(^|\. )\p{Ll}|[,;] *[.]/u, `${reply} -> ${text}`);
    }
  }
  for (const kept of ["The kitchen tile reports damage.", "According to the bathroom floor tile, it is old.", "Tap the night tile to hear it."]) {
    assert.ok(said(home(), "Tell me more.", kept).includes(kept), kept);
  }
});

// BH-076
test("on All flats a source that the flats share stands once in each row", LIMIT, () => {
  let state = createState();
  for (let n = 1; n <= 9; n++) {
    state = addText(state, LISTING.replace("Karl-Marx-Allee 90", `Probeweg ${n}`));
    const { id } = state.flats.find((f) => f.address?.includes(`Probeweg ${n}`) || f.name === `Probeweg ${n}`);
    state = learned(state, id, CITY, false);
  }
  state = open(open({ ...state, flats: state.flats.map((f) => ({ ...f, looking: false })) }, "list"), "samples");
  const question = "Are there Kitas, shops and a park near these flats?";
  for (const text of [said(state, question, "I do not know."), said(state, question, "")]) {
    const reasons = pageRows(text).filter((line) => /Kitas: |Nearest (?:shop|park): /.test(line));
    assert.ok(reasons.length >= 1 && reasons.length <= 3, text);
    for (const line of reasons) {
      for (let n = 1; n <= 9; n++) assert.ok(line.includes(`Probeweg ${n}`), `every flat stays: ${line}`);
      for (const source of ["City of Berlin, 2026-12-26", "supermarkets and grocery shops in Berlin, 2026-12-23"]) {
        assert.ok(times(line, source) <= 1, `${source} once: ${line}`);
      }
    }
    assert.match(text, /supermarkets and grocery shops in Berlin, 2026-12-23/, text);
    assert.match(text, /City of Berlin, 2026-12-26/, text);
  }
});

// ---- repair round 2 ----
// BH-078
test("a tile cited as the subject is not named, whatever its marks, number or verb", LIMIT, () => {
  const ask = (reply) => said(yard(), REGISTER, reply);
  const forms = [
    "**The Kitas tile** shows 7 Kitas.", "The **Kitas** tile shows 7 Kitas.", "*The Kitas tile* shows 7 Kitas.", "The tiles show 7 Kitas.",
    "The Safety tile suggests caution.", "This tile lists 7 Kitas.", "These tiles give 7 Kitas.", "The tile mentions 7 Kitas.",
    "The Night and Safety tiles point to a quiet street.", "Yes. The Kitas tile counts 7.", "It is close, and the Parks tile puts it at 243 m.",
    "- The Groceries tile names a shop.", "**The tile** says 39 dB.",
  ];
  for (const reply of forms) {
    const text = ask(reply);
    assert.doesNotMatch(text, /\btiles?\b/i, `${reply} -> ${text}`);
    assert.doesNotMatch(text, /(^|\. |- )\p{Ll}|\bpage show\b|figures shows/u, `${reply} -> ${text}`);
    assert.equal((text.match(/\*\*/g)?.length ?? 0) % 2, 0, `${reply} -> ${text}`);
  }
  for (const kept of [
    "The kitchen tiles show damage.", "The bathroom floor tile is cracked.", "The tiles in the bathroom look old.", "The tiles are cracked.",
    "Tap the night tile to hear it.", "Open the Safety tile and the Parks tile for more.",
  ]) assert.equal(ask(kept), kept);
});

// BH-078
test("a tile before is, has or looks is not turned into the page", LIMIT, () => {
  const ask = (reply) => said(yard(), REGISTER, reply);
  for (const reply of [
    "The night tile is 39 dB outside the bedroom.", "The night noise tile is loud at 60 dB", "The night tile has 39 dB outside the bedroom.",
    "The Night tile looks quiet.", "The night tile also is 39 dB.", "The night tile isn't loud.",
  ]) assert.equal(ask(reply), reply);
  for (const verb of ["is", "are", "has", "have", "looks", "look", "was", "were"]) {
    for (const tile of ["The night tile", "The Night and Safety tiles", "**The night tile**", "The **night** tile", "The tile", "The tiles", "**The tile**"]) {
      const reply = `${tile} ${verb} quiet.`;
      assert.doesNotMatch(ask(reply), /\bpage(?:['’]s figures)?[*_]* (?:also )?(?:is|are|has|have|looks?|was|were)\b/i, reply);
    }
  }
});

// BH-078
test("a yes or no warning is not the direct answer where the answer still follows it", LIMIT, () => {
  for (const warning of ["No, do not pay anything before a viewing.", "Yes, but do not pay before a viewing."]) {
    for (const question of ["Is there a supermarket?", "Should I take it, and is there a supermarket?"]) {
      const text = said(home(), question, `${warning} There is a supermarket close by. Next: walk there.`);
      const found = rows(text), at = (words) => found.findIndex((line) => line.includes(words));
      const reason = found.findIndex((line) => line.startsWith("This page: ") && /137 m/.test(line));
      assert.ok(at(warning) >= 0 && at(warning) <= at("close by"), `${question}: ${text}`);
      // A question that asks for a judgement keeps the model's sentence first; else the page's fact line leads.
      if (question.startsWith("Should I")) assert.ok(at("close by") < reason, `${question}: ${text}`);
      else assert.ok(at(warning) < reason && reason < at("close by"), `${question}: ${text}`);
    }
  }
});

// BH-076
test("on All flats shared sources stand once also where the flats' dates differ, and each row ends with a full stop", LIMIT, async () => {
  const state = many(5, (i) => ({ commute: { value: { minutes: 20 + i }, source: "VBB timetable", date: `2026-12-1${i}` } }));
  for (const text of [await standIn("Which has the shortest commute?", state), said(state, "Which has the shortest commute?", "It depends.")]) {
    const found = pageRows(text).filter((line) => line.includes("Teststraße 1"));
    assert.ok(found.length, text);
    for (let i = 0; i < 5; i++) assert.ok(text.includes(`2026-12-1${i}`), `every date stays: ${text}`);
    for (const line of pageRows(text)) assert.ok(times(line, "VBB timetable") <= 1, line);
  }
  for (const count of [2, 5]) {
    for (const question of ["What do you think?", "Hello", "Which flat is the quietest?"]) {
      for (const line of pageRows(await standIn(question, many(count)))) {
        assert.match(line, /[.!?:]["”)]*$/, `${count}, ${question}: ${line}`);
        assert.doesNotMatch(line, /[^.!?:;,] (?:Night noise|Rent|Bedroom side)\b/, line);
      }
    }
  }
});

// ---- where an answer rests ----
function rested(t, { card }) {
  const state = home(), seen = [];
  const text = said(state, "Is there a supermarket?", "Yes, one is close.\n\nNext: walk there.");
  const answers = panel(t, state), host = new Node_("DIV"), bubble = new Node_("DIV", "ns-msg bot");
  for (const block of text.split(/\n\n+/)) {
    const p = new Node_("P");
    block.split("\n").forEach((line, i) => p.append(...(i ? [new Node_("BR")] : []), new Text_(line)));
    bubble.append(p);
  }
  if (card) host.append(new Node_("DIV", "ns-msg bot ns-consent"));
  host.append(bubble);
  const one = { open: true, at: state.at, question: "Is there a supermarket?", heard: [], figures: [], messages: [], free: true, host, words: bubble, pageLines: ownLines(text) };
  answers.asked.push(one);
  answers.finish(one);
  answers.panel = { scrollIntoView: () => seen.push("panel") };
  for (const node of host.children) node.scrollIntoView = () => seen.push(node);
  answers.rest();
  return { seen, host };
}
// BH-078
test("an answer without a consent card rests at the top of the panel, under its question title", LIMIT, (t) => {
  assert.deepEqual(rested(t, { card: false }).seen, ["panel"]);
});
test("an answer under a consent card rests at the line that says who wrote it", LIMIT, (t) => {
  const { seen, host } = rested(t, { card: true });
  assert.equal(seen.length, 1);
  assert.equal(seen[0], host.children[1], "the first node after the card");
});

// The page stand-ins of other flows give an element no list of its children, or one that cannot be walked.
// BH-078
test("an answer rests also where its element gives no list of children to walk", LIMIT, (t) => {
  for (const children of [undefined, null, { length: 0 }]) {
    const answers = panel(t, home()), seen = [];
    answers.panel = { scrollIntoView: () => seen.push("panel") };
    answers.asked.push({ open: true, at: home().at, host: { children }, words: null });
    answers.at = () => home().at;
    assert.doesNotThrow(() => answers.rest());
    assert.deepEqual(seen, ["panel"]);
  }
});
