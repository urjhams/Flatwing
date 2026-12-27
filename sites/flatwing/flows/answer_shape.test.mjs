// Order of 27 December 2026, item A3 (D-030, D-037): short, human answers. A warning about paying or sending an ID stands
// first; then the first sentence is the direct answer; then at most three reasons with figures; then one next step. The
// model is given the page's lines and does not repeat them. No tool, layer or web address and no "the tile says". Bars and
// pubs are from OpenStreetMap. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { flatLines } from "../js/ui/answer_first.js";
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

// ---- the first sentence is the direct answer, then the reasons, then one next step ----
const SHAPES = [
  ["Is this flat quiet enough for a light sleeper?", yard, "Yes, the bedroom should be quiet enough.", /40 dB/, "Next: listen at the viewing."],
  ["Is there a park nearby?", home, "Yes, there is one close by.", /243 m/, "Next: walk there after the viewing."],
  ["Is the area okay for my kids?", home, "It depends on which Kita has a place.", /7 Kitas/, "Next: call the Kitas."],
  ["Gibt es einen Supermarkt in der Nähe?", home, "Yes, one is very close.", /137 m/, "Next: walk past it at the viewing."],
  ["Is it loud at night?", home, "It depends on which side the bedroom faces.", /62/, "Next: ask which side the bedroom faces."],
];
for (const [question, state, direct, figure, next] of SHAPES) {
  // BH-078
  test(`the direct answer is first, the page's reason next, the next step last: ${question}`, LIMIT, () => {
    for (const reply of [`${direct}\n\n${next}`, `${direct} ${next}`, `${direct}\n${next}`]) {
      const text = said(state(), question, reply);
      assert.ok(rows(text)[0].startsWith(direct), `the first sentence is the direct answer: ${text}`);
      inOrder(text, direct, figure, next, question);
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
      assert.match(text, /^Yes, it works\./);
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
test("a sentence that says more than the page's line, or something else, stays", LIMIT, () => {
  for (const [question, sentence] of [
    ["Is there a park nearby?", "Probepark is 243 m away, so a walk with a pram takes a few minutes."],
    ["Is it loud at night?", "With the window tilted the street side would be loud at 62 dB."],
    ["How many Kitas are nearby?", "7 Kitas do not mean that one of them has a free place."],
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
test("the night tile says which source is for the bars and which for the city's part", LIMIT, () => {
  for (const hints of [[BARS, COBBLES, TRAM], [BARS, TRAM], [BARS]]) {
    const small = /<button class="tile door hinted"[^]*?<small>([^<]*)<\/small>/.exec(flatView(hinted(hints)))[1];
    const parts = small.split(/(?<=\.)\s+/), osm = parts.filter((p) => /OpenStreetMap/.test(p)), city = parts.filter((p) => /City of Berlin/.test(p));
    assert.equal(osm.length, 1, small);
    assert.match(osm[0], /bars|pubs/i, small);
    assert.match(osm[0], /2026-12-20/, small);
    assert.doesNotMatch(osm[0], /City of Berlin/, small);
    for (const part of city) assert.doesNotMatch(part, /bars|pubs/i, small);
    assert.ok(city.some((p) => /noise|tram/i.test(p)), `what the City of Berlin is the source of: ${small}`);
  }
});
test("a tile without bars names no OpenStreetMap, and a calculated wall keeps its figure", LIMIT, () => {
  const small = /<button class="tile door hinted"[^]*?<small>([^<]*)<\/small>/.exec(flatView(hinted([TRAM])))[1];
  assert.doesNotMatch(small, /OpenStreetMap|bars|pubs/);
  assert.match(small, /City of Berlin/);
  assert.doesNotMatch(flatView(home({ hints: [BARS] })), /bars or pubs within 100 m, /);
  assert.equal(cityOf(flatOf(home({ hints: [BARS] }))).noise.value.quiet, 40);
});

// ---- without a model answer ----
const NEXT = /^(?:This page: )?(?:Next(?: step)?[:,] )?(?:Then )?(?:ask|see|check|visit|add|open|walk|go|paste|upload|compare|press|try|look|view|listen|stand)\b/i;
const NOT_KNOWN = /not known|(?:does|do) not (?:know|say)|cannot (?:say|tell|weigh|answer)|can't (?:say|tell)|nobody (?:here )?knows|no source/i;
/** The page's own answer in the shape of D-037: its first sentence, at most three reasons, one next step at the end. */
async function shaped(question, state, first) {
  const text = await standIn(question, state), found = rows(text), parts = sentences(text);
  assert.match(sentences(found[0])[0], first, `${question}: the first sentence is the direct answer: ${text}`);
  assert.match(parts.at(-1), NEXT, `${question}: one next step at the end: ${text}`);
  assert.ok(found.length <= 5, `${question}: the answer, three reasons and one step at most: ${text}`);
  assert.equal(found.length, pageRows(text).length, `every line is the page's own: ${text}`);
  assert.deepEqual(ownLines(text), pageRows(text));
  assert.doesNotMatch(text, INSIDE, question);
  return text;
}
// BH-080
test("without a model answer the page says yes and why, where a tile shows the thing", LIMIT, async () => {
  for (const [question, figure] of [
    ["Is there a park nearby?", /243 m/], ["Gibt es einen Park in der Nähe?", /243 m/], ["Are there shops close by?", /137 m/], ["Is there a Kita nearby?", /7 Kitas/],
  ]) assert.match(await shaped(question, home(), /^This page: Yes\b/), figure, question);
});
// BH-080
test("without a model answer a question that turns on the bedroom side begins with it depends", LIMIT, async () => {
  for (const question of ["Is it quiet?", "Is it loud at night?", "Ist es nachts ruhig?"]) {
    const text = await shaped(question, home(), /^This page: It depends on /);
    assert.match(sentences(text)[0], /side|bedroom/i, question);
    assert.match(text, /40[^]*62|62[^]*40/, question);
  }
});
// BH-080
test("without a model answer what nobody knows is said in the first sentence", LIMIT, async () => {
  for (const [question, state] of [
    ["Is there a bike room?", home()], ["Gibt es einen Fahrradkeller?", home()], ["Is there a lift?", home()],
    ["Would my grandmother like it?", home()], ["Würde es meiner Oma gefallen?", yard()],
  ]) await shaped(question, state, NOT_KNOWN);
});
// BH-080
test("without a model answer a question about many things gets at most three reasons", LIMIT, async () => {
  for (const question of MANY) await shaped(question, yard(), /^This page: (?:Yes|No|It depends on )/);
});
test("without a model answer a flat with a hard sign has its warning first and no figure", LIMIT, async () => {
  for (const question of ["Is there a park nearby?", "Is it quiet?"]) {
    const text = await standIn(question, sample("karlshorst"));
    assert.match(rows(text)[0], /^This page: Karlshorst: do not pay yet: /);
    assert.doesNotMatch(text, /\b\d+ m\b|\d dB|^This page: Yes\b/m);
  }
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
    for (const [question, figure] of [["Is there a park nearby?", /243 m/], ["Are there Kitas here?", /7 Kitas/], ["Is it loud at night?", /It depends on /]]) {
      const text = shown(t, question, home());
      assert.match(text, figure, `${question}: ${text}`);
      assert.match(text, /This page:/, question);
      assert.match(text, sentence, "why there is no answer of the model stays said");
    }
  });
  // BH-080
  test(`${how}: for a question the page cannot answer it says in one sentence that it does not know`, LIMIT, (t) => {
    const text = shown(t, "Would my grandmother like it?", home());
    assert.equal(sentences(text).filter((s) => NOT_KNOWN.test(s)).length, 1, text);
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
test("in the panel the direct answer is read first, then the page's lines as the page's, then the next step", LIMIT, (t) => {
  for (const [question, state, direct, figure, next] of SHAPES) {
    const host = answered(t, state(), question, `${direct}\n\n${next}`);
    const read = host.children.filter((node) => node.className !== "src").map((node) => node.textContent).join(" ");
    const marked = classed(host, "ai-page").map((node) => node.textContent).join(" ");
    assert.ok(read.startsWith(direct), `${question}: ${read}`);
    assert.match(marked, figure, `${question}: the reason is set apart as the page's: ${read}`);
    assert.ok(!marked.includes(direct) && !marked.includes(next), "the model's words are not marked as the page's");
    assert.ok(read.indexOf("This page:") > 0 && read.indexOf("This page:") < read.indexOf(next), `${question}: ${read}`);
    assert.equal(times(read, next), 1, read);
    assert.match(host.textContent, /AI model: it wrote/, "whose words the others are stays said");
  }
});
test("the card of figures under an answer keeps the full source", LIMIT, (t) => {
  const from = { source: `City of Berlin, layer kita:kita, ${WFS}`, date: "2026-12-26" };
  const host = answered(t, home(), "What is a Kaltmiete?", "Karlshorst has 7 Kitas.", { figures: [{ flat: "Karlshorst", name: "Kitas in 500 m", value: "7", from }] });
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

// ---- repair round 1: the page's own direct answer ----
const firstOf = async (question, state) => sentences(rows(await standIn(question, state))[0])[0].replace(/^This page: /, "");

// BH-080
test("without a model answer a question that is not a plain is there gets no plain yes or no", LIMIT, async () => {
  for (const [question, first] of [
    ["Is it far to the park?", /^It depends on /], ["Do I have to walk far for groceries?", /^It depends on /],
    ["Are there no shops nearby?", /^It depends on /], ["Gibt es keinen Park in der Nähe?", /^It depends on /],
    ["Is it hard to get a Kita place here?", /does not know .*place/], ["Will my child have trouble finding a Kita?", /does not know .*place/],
    ["Is there a free Kita place nearby?", /does not know .*place/],
  ]) assert.match(await firstOf(question, home()), first, question);
});
// BH-080
test("without a model answer a question about bars is answered from OpenStreetMap, and the model gets the bars", LIMIT, async () => {
  const state = () => home({ hints: [BARS] });
  for (const question of ["Are there bars nearby?", "Gibt es Kneipen in der Nähe?"]) {
    const text = await shaped(question, state(), /^This page: Yes\b/);
    apart(rows(text).slice(1).join("\n"), question); // the line that names the source; the yes before it names none
    apart(sent(question, state()).split("[Page data]")[1], question);
  }
  await shaped("Is there much nightlife here?", home(), NOT_KNOWN);
  assert.doesNotMatch(said(state(), "Soll ich die Kaution bar zahlen?", "Nein."), /bars or pubs/);
});
// BH-080
test("without a model answer a question about the day is not answered with the night figure", LIMIT, async () => {
  for (const question of ["Is it noisy during the day?", "Ist es tagsüber laut?"]) {
    assert.match(await firstOf(question, yard()), /does not know .*day.*night figures/, question);
  }
});
// BH-080
test("without a model answer whether the bedroom faces the street is answered from the bedroom side", LIMIT, async () => {
  for (const question of ["Does the bedroom face a loud street?", "Does the bedroom face the street?"]) {
    assert.match(await firstOf(question, yard()), /^No, the bedroom faces the yard/, question);
    assert.match(await firstOf(question, home()), /^It depends on which side the bedroom faces/, question);
  }
});

// ---- repair round 1: the check of the model's words ----
// BH-078
test("the point of an abbreviation does not end the model's first sentence", LIMIT, () => {
  for (const sentence of [
    "It depends on how far you walk: approx. five minutes is fine.", "It depends on the pace: it is about 5 min. walk.",
    "It depends on your pace: approx. 5 minutes.", "Es kommt darauf an, was Sie suchen, ein Park bzw. Grünfläche ist nah.",
    "It depends on the way, max. 5 minutes.", "It depends, e.g. vs. Probepark it is inkl. a playground.",
  ]) {
    const text = said(home(), "Is there a park nearby?", `${sentence}\n\nNext: walk there.`);
    assert.equal(rows(text)[0], sentence, text);
  }
});
// BH-078
test("a removed address leaves a whole sentence with a plain source name, and a listing link stays", LIMIT, () => {
  const ask = (reply) => said(yard(), "How do I register after moving in?", reply);
  assert.equal(ask("Yes. Read more at https://service.berlin.de/dienstleistung/120686/ to register."), "Yes. Read more at the City of Berlin's site to register.");
  const links = "The listing is at https://example.com/flat.json and the site is https://www.howoge.de/wohnung/mcp-1.";
  assert.equal(ask(links), links);
  for (const host of ["gdi.berlin.de", "transport.rest", "v6.vbb.transport.rest", "service.berlin.de", "the WFS"]) {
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
test("a reply that is only the page's line still gives a direct answer and a next step", LIMIT, () => {
  const [line] = lines("Is there a park nearby?", home());
  const text = said(home(), "Is there a park nearby?", line);
  assert.match(rows(text)[0], /^This page: Yes\b/, text);
  assert.match(rows(text).at(-1), /^This page: Next: /, text);
  assert.equal(times(text, "243 m"), 1, text);
});
const figureRows = (text) => pageRows(text).filter((line) => /\d/.test(line) && !/do not pay yet/i.test(line));
// BH-080
test("without a model answer which flat is answered with the ranking's pick and at most three reasons", LIMIT, async () => {
  for (const question of ["Which flat should I take?", "Welche Wohnung soll ich nehmen?"]) {
    const text = await standIn(question, all());
    const direct = rows(text).find((line) => !/do not pay yet/.test(line));
    assert.match(direct, /ranking.*(?:Marzahn|Kreuzberg)/, text);
    assert.ok(figureRows(text).length <= 3, text);
    assert.match(rows(text).at(-1), /^This page: Next: /, text);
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

// ---- repair round 2: the checker's scenarios ----
const direct = (text) => bare(rows(text).find((line) => !/do not pay yet/.test(line)) ?? "");

// BH-078
test("without a model answer a flat with a hard sign has a direct sentence under its warning", LIMIT, async () => {
  for (const question of ["Is there a park nearby?", "Is there a gym?", "Is it quiet at night?", "What is the rent?"]) {
    const text = await standIn(question, sample("karlshorst"));
    assert.match(rows(text)[0], /do not pay yet/, text);
    assert.match(direct(text), /does not answer this for a flat with a warning/, `${question}: ${text}`);
  }
  for (const question of ["Should I take it?", "Should I pay the deposit?"]) {
    const text = await standIn(question, sample("karlshorst"));
    assert.match(direct(text), /^No, do not take it or pay/, `${question}: ${text}`);
  }
});

// BH-078
test("without a model answer the ranking's pick answers only a question that asks to choose", LIMIT, async () => {
  for (const question of ["Are there bars near these flats?", "Is there a gym near these flats?"]) {
    const text = await standIn(question, all());
    assert.doesNotMatch(text, /ranking picks/, `${question}: ${text}`);
  }
  assert.match(direct(await standIn("Are there bars near these flats?", all())), /^(?:Yes\b|No\b|No source here says)/);
  assert.match(direct(await standIn("Is there a gym near these flats?", all())), /^No source here says/);
  for (const question of ["Which would you pick of these flats?", "Which of these flats is better?"]) {
    assert.match(direct(await standIn(question, all())), /ranking picks/, question);
  }
});

// BH-078
test("without a model answer a distance or closeness limit in the question is not passed over with a yes", LIMIT, async () => {
  const state = home();
  for (const question of ["Is there a supermarket within 100 m?", "Is there a park within 50 metres?", "Is there a Kita next door?",
    "Is there a park within 2 minutes?", "Is there a shop directly by the house?", "Is there a Kita within 100 m?", "Gibt es einen Park in 100 m?"]) {
    const text = await standIn(question, state);
    assert.doesNotMatch(direct(text), /^Yes/, `${question}: ${text}`);
  }
  assert.match(direct(await standIn("Is there a supermarket within 100 m?", state)), /^No\b.*137 m/);
  assert.match(direct(await standIn("Is there a supermarket within 200 m?", state)), /^Yes\b/);
  assert.match(direct(await standIn("Is there a park within 1 km?", state)), /^Yes\b/);
  assert.match(direct(await standIn("Is there a Kita within 500 m?", state)), /^Yes\b/);
});

// BH-078
test("without a model answer a yes or no question about the flats begins with yes, no or that no source says it", LIMIT, async () => {
  for (const question of ["Do any of these flats allow cats?", "Are there Kitas near these flats?", "Is there a lift in any of them?", "Is there a balcony in any of them?"]) {
    const text = await standIn(question, all());
    assert.match(direct(text), /^(?:Yes\b|No\b|No source here says)/, `${question}: ${text}`);
  }
  assert.match(direct(await standIn("Are there Kitas near these flats?", all())), /^Yes\b/);
  assert.match(direct(await standIn("Is there a lift in any of them?", all())), /^No source here says.*lift/);
});

// BH-078
test("without a model answer the rent question has its yes or no, read by the question's direction", LIMIT, async () => {
  const above = () => sample("kreuzberg");
  assert.match(direct(await standIn("Is the rent fair?", above())), /^No, it is above the official range\./);
  assert.match(direct(await standIn("Is the rent too high?", above())), /^Yes, it is above the official range\./);
  const unknown = await standIn("Is the rent fair?", home({}, { listing: "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin" }));
  assert.match(direct(unknown), /^It does not know whether the rent/, unknown);
});

// BH-078
test("a tile's words begin their sentence with a capital, and another tile than the page's stays as written", LIMIT, () => {
  assert.equal(said(yard(), "How do I register after moving in?", "The night tile says 39 dB. Ask at the viewing."), "The page shows 39 dB. Ask at the viewing.");
  for (const reply of ['Yes. The kitchen tile says "Home".', "Yes, the bathroom floor tile shows cracks in the photo."]) {
    assert.equal(said(yard(), "How do I register after moving in?", reply), reply);
  }
});

// BH-078
test("without a model answer the flats are not said to have no source for what the page does hold", LIMIT, async () => {
  for (const question of ["Are any of these fairly priced?", "Is any of these flats a scam?"]) {
    const text = await standIn(question, all());
    assert.doesNotMatch(direct(text), /^No source here says/, `${question}: ${text}`);
  }
});
