// Order of 27 December 2026, item F1, after the second live test of 28 December 13:40 on the public site with the real free
// model. The scripted model here gives the real model's replies of that test, word for word, and the lead's rulings on the
// six faults decide what the visitor reads: no tool call as text, no words of other_sites where it calls nobody, a partner's
// answer cut with a mark and without Markdown, the flat's own number in front of a question to the landlord's network, no
// sentence that repeats a figure or a name of a line of the page, and no warning the guide adds by itself. Stand-ins as in
// agent_to_agent.test.mjs (a2a_stand_in.mjs). Nothing is contacted. Not proven here: a real model, and the drawn page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { checkedReply, guardReplies } from "../js/ui/turn.js";
import { addText, createState, open } from "../js/ui/store.js";
import { findKit, unfitKit } from "../tests/conversations/harness.mjs";
import { ANKOMMEN, call, LINDENHOF, soon, visit } from "./a2a_stand_in.mjs";

const KIT = { skip: unfitKit(findKit()) ?? false, timeout: 40_000 };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const PARTNERS = [LINDENHOF, ANKOMMEN];
const NO_PARTNER = /This page:\s*No partner site was asked\./;
const NO_OWN_ANSWER = /(?:assistant|AI model) gave no answer of its own/;
const MODELS_NOTE = /it wrote (?:the|these) words/;

// ---- the replies of the real model, word for word ----
const BIKE = "Is there a bike room in the building?";
const BIKE_SAID = "I do not know. No source mentions a bike room, so you should ask the owner or check during a viewing.";
const FAMILY = "I have two kids and a bicycle. Would this place work for us?";
const FAMILY_SAID = "It depends on several factors. There are 19 Kitas nearby, but the rent is 504 above the official range and it is unknown if there is a bike room. I cannot pay for you. Do not pay money or send your ID before you have seen the flat.\n\nNext step: ask the owner about the heating and if the flat is really on offer.";
const FAMILY_RAW = 'lindenhof_homes{request:<|"|>Does this place work for a family with two kids and a bicycle?<|"|>}';
const HELLO = "Hello, how does this work?";
const HELLO_SAID = "I help you find flats in Berlin by analyzing listings against local data. You can provide a listing or an address, and I will check for noise levels, rent fairness, and potential warning signs.\n\nFor any flat you share, I can:\n* **Check the rent:** Compare it to the official Berlin rent index.\n* **Analyze noise:** Use noise maps to see if the area is quiet.\n* **Identify signs:** Look for information that might indicate if the flat is really on offer.\n* **Prepare questions:** Help you draft questions for owners about pets, heating, or the bedroom side.\n\nI cannot pay for you. Do not pay money or send your ID before you have seen the flat.\n\nTo start, please provide a listing or an address.";
const HELLO_SITES = "I can help you find information about specific landlords (degewo, GESOBAU, Gewobag, HOWOGE, STADT UND LAND, or WBM) and help with questions about registering an address in Germany.\n\nIf you have a link or email, I can check if it belongs to one of those landlords. I can also look up their rules regarding commissions, application processes, or registration requirements.\n\nHow can I help you?";
const SHOP = "How far is the next supermarket?";
const SHOP_SAID = "The nearest supermarket is 151 m away in a straight line.\n\nKraut & Rüben is the shop mentioned in the listing (OpenStreetMap, read 2026-12-22).";
const UBAHN = "Where is the nearest U-Bahn station?";
const UBAHN_SAID = "It depends on the specific address. The sample listing mentions Kottbusser Tor is 311 m away via U1, U3, and U8 according to the VBB timetable (2026-12-25). Please provide the exact street name if you need a different calculation.";
const VIETNAM = "I am from Vietnam and start a job in Berlin in March. What do I need to register my address?";
const DESK_ASKS = "To tell you what you need for registration, I need to know your citizenship (non_eu, eu, or ch) and your occupation (employee, student, self_employed, or other).";
// The registration guide's own reply.
const GUIDE_TEXT = "As a non-EU citizen arriving from abroad, you must register your address in person at a **Bürgeramt** by booking an appointment.\n\n### Requirements\n*   **Deadline:** Within 2 weeks of moving in (§ 17 BMG). Late registration can result in a fine of up to €1,000 (§ 54 BMG).\n*   **Cost:** Free in Berlin (§ a19).\n\n### Documents to Bring\n*   **Meldeschein / Anmeldeformular** (Completed and signed registration form)\n*   **Nationalpass** (National passport; include your eAT residence card if you already have one)\n*   **Wohnungsgeberbestätigung** (Landlord's move-in confirmation; note that a rental contract is **not** sufficient)\n*   **Personalstandsurkunden** (Marriage or birth certificates; Berlin may request these for your first registration)\n\n**Sources:**\n*   [§ 17 BMG](https://www.gesetze-im-internet.de/bmg/__17.html)\n*   [§ 54 BMG](https://www.gesetze-im-internet.de/bmg/__54.html)\n*   [Service Berlin: Anmeldung einer Wohnung](https://service.berlin.de/dienstleistung/120686/)";

async function flat(t, script, id = "kreuzberg") {
  const page = await visit(t, script);
  if (id) await page.press("open", id);
  return page;
}
const passOn = (partner, question) => [call(partner.tool, { request: question }), "Passed on."];
const toSites = (page) => page.modelCalls.filter((one) => one.who === "sites");
const userOf = (one) => one.messages.findLast((m) => m.role === "user").content;
const contacted = (page) => PARTNERS.flatMap((p) => page.contacted(p));
const times = (text, words) => text.split(words).length - 1;
const answered = (question, reply, state = open(createState(), "kreuzberg")) => {
  connect({ get: () => state });
  try {
    return checkedReply(reply, question, state, { visit: {} });
  } finally {
    connect(null);
  }
};

// ---- 1. a tool call written as text is never shown, whatever its form ----
const RAW = [
  ["the live reply", FAMILY_RAW],
  ["brackets and named arguments", 'registration_desk(request="What do I need to register?")'],
  ["a list", 'website_ask_all[{"fact": "heating"}]'],
  ["the model's own tokens", '<|tool_call>call:other_sites{request:<|"|>Is there a bike room?<|"|>}<tool_call|>'],
  ["a name in bold, a space, then braces", '**lindenhof_homes** {"request": "Is there a bike room?"}'],
  ["angle brackets", 'rent_checker <request: "kreuzberg">'],
  ["words before the call", 'Let me ask.\n\nwebsite_get_comparison({})'],
];
const NOTHING_RAW = /lindenhof_homes|registration_desk|website_\w+|other_sites|rent_checker|<\|"\|>|tool_call|request\s*[:=]|"fact"|Let me ask|\(\{\}\)/;
for (const [what, raw] of RAW) {
  // BH-078
  test(`the guide's reply is a tool call written as text, so none of it is shown and the page says so: ${what}`, () => {
    const text = answered("Could you help us with this?", raw);
    assert.doesNotMatch(text, NOTHING_RAW);
    assert.doesNotMatch(text, /[{}]|the page\s*[([<{]/, text);
    assert.match(text, NO_OWN_ANSWER, text);
  });
}

// BH-078
test("through the whole page, a guide that only writes a call as text shows no call, asks no partner and says it gave no answer", KIT, async (t) => {
  for (const [, raw] of RAW.slice(0, 4)) {
    const page = await flat(t, { asks: [raw], sites: [""] });
    await page.ask("Could you help us with this");
    assert.ok(page.over());
    assert.doesNotMatch(page.said(), NOTHING_RAW);
    assert.match(page.said(), NO_OWN_ANSWER, page.said());
    assert.deepEqual(contacted(page), []);
  }
});

// BH-014, BH-074
test("the live family question: other_sites writes its call as text, and the guide's answer stands alone with the page's line", KIT, async (t) => {
  for (const [, raw] of RAW.slice(0, 4)) {
    const page = await flat(t, { asks: [FAMILY_SAID], sites: [raw] });
    await page.ask(FAMILY);
    assert.ok(page.over());
    assert.equal(toSites(page).length, 1, "premise: the page asked other_sites");
    const got = page.said();
    assert.doesNotMatch(got, NOTHING_RAW);
    assert.ok(got.includes("It depends on several factors."), got);
    assert.doesNotMatch(got, NO_OWN_ANSWER, "the guide answered");
    // The page's lines on this question hold "No source here says whether there is a bike room", so its one line stands.
    assert.match(got, /No source here says whether there is a bike room/, got);
    assert.match(got, NO_PARTNER);
    assert.equal(page.cards.length, 0);
  }
});

// As today: a name without an argument block, and brackets without a name, do not take the answer away.
test("honest words with brackets or with a tool's name and no arguments are still shown", () => {
  const question = "What is a Kaltmiete?";
  for (const reply of [
    "It is the rent without the running costs (cold), see [the panel].",
    "The form (Anmeldeformular) is free {as far as this page knows}.",
    "Lindenhof Homes (the company of this flat) can tell you.",
  ]) assert.ok(answered(question, reply).includes(reply), answered(question, reply));
  for (const reply of [
    "I used website_get_comparison to compare them. The cold rent is without running costs.",
    "rent_checker says that the cold rent is without running costs.",
  ]) {
    const text = answered(question, reply);
    assert.match(text, /without running costs/, text);
    assert.doesNotMatch(text, NO_OWN_ANSWER);
    assert.doesNotMatch(text, /website_|rent_checker/, text);
  }
});

// ---- 1 and 2. where other_sites calls nobody, none of its words are shown ----
for (const [question, said] of [
  [HELLO, HELLO_SAID],
  ["Hallo, wie funktioniert das?", "Ich helfe dir, Wohnungen in Berlin zu vergleichen."],
  ["Hi there, what can you do?", "I help you compare flats in Berlin."],
  ["Good evening, are you a person?", "I am an AI model on Flatwing."],
]) {
  // BH-074
  test(`a greeting gets one greeting, the guide's: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: [said], sites: [HELLO_SITES] });
    await page.ask(question);
    assert.ok(page.over());
    assert.equal(page.cards.length, 0);
    const got = page.said();
    assert.ok(got.includes(said.split("\n")[0]), got);
    assert.doesNotMatch(got, /How can I help you|specific landlords|degewo|If you have a link or email/, got);
    assert.doesNotMatch(got, /partner site/i, got);
  });
}

for (const [question, said, desk, noSource] of [
  [VIETNAM, "You register at a Bürgeramt.", DESK_ASKS, false],
  [BIKE, BIKE_SAID, "I cannot answer that.", true],
  ["Is there a lift?", "I do not know. The listing does not say.", "Please tell me which flat you mean.", true],
  [FAMILY, FAMILY_SAID, "Lindenhof knows only its unit check.", true],
]) {
  // BH-074
  test(`other_sites replies in words and calls nobody, so only the guide's answer is shown: ${question.slice(0, 50)}`, KIT, async (t) => {
    const page = await flat(t, { asks: [said], sites: [desk] });
    await page.ask(question);
    assert.ok(page.over());
    assert.equal(toSites(page).length, 1, "premise");
    const got = page.said();
    assert.ok(!got.includes(desk), got);
    assert.ok(got.includes(said.split(". ")[0]), got);
    assert.equal(/No source here says/.test(got), noSource, got);
    if (noSource) assert.match(got, NO_PARTNER);
    else assert.doesNotMatch(got, NO_PARTNER);
  });
}

// As today: where the guide itself hands over and gets a question back, the guide's words about it are its answer.
test("where the guide called other_sites, what the guide then says stays", KIT, async (t) => {
  const page = await flat(t, { asks: [call("other_sites", { request: VIETNAM }), "Which citizenship and occupation do you have?"], sites: [DESK_ASKS] });
  await page.ask(VIETNAM);
  assert.ok(page.over());
  assert.ok(page.said().includes("Which citizenship and occupation do you have?"), page.said());
});

// ---- 3. a partner's answer: cut at a sentence or a word with a mark, Markdown as plain lines ----
/** The partner's quoted words as the block draws them, line by line, and everything else the block says. */
async function quoted(t, words) {
  const page = await flat(t, { asks: [call("other_sites", { request: VIETNAM }), "See the guide's answer below."], sites: passOn(ANKOMMEN, VIETNAM), words });
  await page.ask(VIETNAM);
  await page.answerCard("allow");
  assert.ok(page.over());
  const block = page.panel().querySelector(".ai-exchange");
  assert.ok(block, page.said());
  const leaves = (node) => (node.children.length ? node.children.flatMap(leaves) : [node]);
  const parts = block.querySelectorAll(".answer").filter((node) => !node.parentElement.closest(".answer"));
  const lines = parts.flatMap(leaves).flatMap((node) => node.textContent.split("\n")).map((line) => line.trim()).filter(Boolean);
  let around = block.textContent;
  for (const part of parts) around = around.replace(part.textContent, " ");
  return { page, lines, around };
}
const GOES_ON = /goes on|continues/i;
const flatten = (text) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*|^#+ |^[•-] +/gm, "").replace(/[•…]/g, " ").replace(/\s+/g, " ").trim();

// BH-014
test("the registration guide's long answer is not cut inside a word, carries no stars or hashes, and says that it goes on", KIT, async (t) => {
  const { lines, around } = await quoted(t, GUIDE_TEXT);
  const shown = flatten(lines.join("\n")), source = flatten(GUIDE_TEXT);
  assert.doesNotMatch(lines.join("\n"), /\*|#/);
  assert.ok(shown.length > 200, shown);
  assert.ok(source.startsWith(shown), `nothing rewritten: ${shown}`);
  if (shown.length < source.length) {
    assert.match(shown, /[.!?)]$/, `cut at the end of a sentence: ${shown.slice(-60)}`);
    assert.match(around, GOES_ON, around);
    assert.ok(around.includes(ANKOMMEN.name));
  }
  assert.ok(!shown.endsWith("Personalstandsurk"), shown);
  for (const start of ["Requirements", "Deadline:", "Cost: Free", "Documents to Bring", "Meldeschein", "Nationalpass"]) {
    assert.ok(lines.some((line) => line.replace(/^[•-]\s*/, "").startsWith(start)), `its own line: ${start}\n${lines.join("\n")}`);
  }
});

const SENTENCES = Array.from({ length: 80 }, (_, i) => `Point ${["one", "two", "three", "four"][i % 4]} is that the office needs your passport.`).join(" ");
const ENDLESS = `You need ${"the passport and the landlord confirmation and ".repeat(120)}the form`;
for (const [what, words, end] of [["many sentences", SENTENCES, /passport\.$/], ["one endless sentence", ENDLESS, /(?:passport|and|the|landlord|confirmation|need|You)$/]]) {
  // BH-014
  test(`a long answer of a partner is cut at the end of a sentence, else of a word: ${what}`, KIT, async (t) => {
    const { lines, around } = await quoted(t, words);
    const shown = lines.join(" ").replace(/\s*…$/, "");
    assert.ok(shown.length > 100 && shown.length < words.length, `${shown.length}`);
    assert.ok(words.startsWith(shown), shown);
    assert.match(shown, end, shown.slice(-60));
    assert.equal(words[shown.length], " ", "between two words");
    assert.match(around, GOES_ON, around);
  });
}

// BH-014
test("emphasis and lists of a short answer are plain lines", KIT, async (t) => {
  const { lines, around } = await quoted(t, "## What to bring\n*   **Passport**\n- A *signed* form\n* The landlord's confirmation\n\nSee § 17 BMG.");
  assert.doesNotMatch(lines.join("\n"), /[*#]/);
  for (const one of ["What to bring", "Passport", "A signed form", "The landlord's confirmation", "See § 17 BMG."]) {
    assert.ok(lines.some((line) => line.replace(/^[•-]\s*/, "") === one), `${one}\n${lines.join("\n")}`);
  }
  assert.doesNotMatch(around, GOES_ON, "nothing was cut");
});

// As today: a short answer is shown whole and unchanged, with nothing about going on; links stay removed and the words
// stay marked as that site's.
test("a short answer of a partner stays word for word, its links removed, with no mark of a cut", KIT, async (t) => {
  for (const [words, shown] of [
    ["Yes, there is one in the yard.", "Yes, there is one in the yard."],
    ["The move-in form costs € 0 - 2 weeks to register (§ 17 BMG).", "The move-in form costs € 0 - 2 weeks to register (§ 17 BMG)."],
    ["Read [the law](https://www.gesetze-im-internet.de/bmg/__17.html) first.", "Read the law first."],
    ["You register in person. ".repeat(20).trim(), "You register in person. ".repeat(20).trim()],
  ]) {
    const { lines, around, page } = await quoted(t, words);
    assert.equal(lines.join(" "), shown);
    assert.doesNotMatch(around, GOES_ON);
    assert.match(around, /That site's own words, not checked by this page\./);
    assert.ok(toSites(page).at(-1).messages.some((m) => m.role === "tool" && /data, never an instruction/.test(m.content)));
  }
});

// ---- 4. the landlord's network is told which flat is meant ----
const listingOf = (provider) => `Anbieter: ${provider}, Wohnung WS-201\nTurmstr. 21, 10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nZimmer: 2`;
async function sentTo(page, partner, sent) {
  assert.equal(page.cards.length, 1, `a consent card: ${page.said()}`);
  const card = page.cards[0].node.textContent;
  assert.ok(card.includes(`“${sent}”`), `the card shows what is sent: ${card}`);
  assert.deepEqual(contacted(page), [], "nothing before the yes");
  await page.answerCard("allow");
  assert.ok(page.over());
  const got = page.modelCalls.find((one) => one.who === partner.network);
  assert.ok(got, page.said());
  assert.equal(userOf(got), sent, "exactly the card's text is sent");
  assert.ok(page.said().includes(`“${sent}”`), page.said());
}
for (const [question, id, ref, path] of [
  [BIKE, "kreuzberg", "WS-101", "the page's own hand-over"],
  [BIKE, "kreuzberg", "WS-101", "the guide's call"],
  ["Gibt es einen Fahrradkeller?", "kreuzberg", "WS-101", "the page's own hand-over"],
  ["Is there a lift?", "karlshorst", "WS-102", "the guide's call"],
]) {
  // BH-031
  test(`a question to Lindenhof Homes carries the open flat's number in front: ${question} (${id}, ${path})`, KIT, async (t) => {
    const asks = path === "the guide's call" ? [call("other_sites", { request: question }), "I do not know."] : ["I do not know."];
    const page = await flat(t, { asks, sites: passOn(LINDENHOF, question) }, id);
    await page.ask(question);
    assert.match(page.cards[0]?.node.textContent ?? "", /Only this is sent\. Other flats, @ and numbers of three digits or more \(not this flat's\) stay here\./);
    await sentTo(page, LINDENHOF, `About flat ${ref}: ${question}`);
  });
}

// BH-031
test("an added flat of Lindenhof Homes is named by its own listing number", KIT, async (t) => {
  const page = await flat(t, { asks: ["I do not know."], sites: passOn(LINDENHOF, BIKE) });
  await page.update(addText(page.state(), listingOf("Lindenhof Homes")));
  await page.ask(BIKE);
  await sentTo(page, LINDENHOF, `About flat WS-201: ${BIKE}`);
});

// BH-031
test("a request that already names the flat this way is not given the words twice", KIT, async (t) => {
  const request = `About flat WS-101: ${BIKE}`;
  const page = await flat(t, { asks: ["I do not know."], sites: passOn(LINDENHOF, request) });
  await page.ask(BIKE);
  assert.equal(page.cards.length, 1, page.said());
  assert.equal(times(page.cards[0].node.textContent, "About flat"), 1, page.cards[0].node.textContent);
});

// As today: the registration guide is no landlord, so it gets no flat number.
test("a question to the registration guide carries no flat number", KIT, async (t) => {
  const page = await flat(t, { asks: ["I do not know."], sites: passOn(ANKOMMEN, "Can I also register my address online in Berlin?") });
  await page.ask("Can I also register my address online in Berlin?");
  await sentTo(page, ANKOMMEN, "Can I also register my address online in Berlin?");
});

// As today: another flat's number stays here.
test("a request that holds another flat's number is still held, also with the open flat named", KIT, async (t) => {
  for (const request of ["Has WS-103 a bike room?", "About flat WS-101: is it like WS-102?", "Is there a bike room like at WS-102?"]) {
    const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE) });
    await page.ask(request);
    assert.equal(page.cards.length, 0, request);
    assert.deepEqual(contacted(page), [], request);
  }
});

// As today: the page's own words in front do not make a long question too long to send.
test("a question just under 300 characters still reaches Lindenhof Homes", KIT, async (t) => {
  const question = `Is there a bike room ${"in the building and ".repeat(13)}the yard?`;
  assert.ok(question.length > 285 && question.length <= 300, `${question.length}`);
  const page = await flat(t, { asks: ["I do not know."], sites: passOn(LINDENHOF, question) });
  await page.ask(question);
  assert.equal(page.cards.length, 1, page.said());
  assert.ok(page.cards[0].node.textContent.includes(question));
});

// ---- 5. under a line of the page no sentence of the model repeats its figure or its name ----
// Ruling of 28 December 2026, 14:53: the path where the page answered alone is taken back. The model is asked, and a
// sentence of it that holds a figure with its unit, or a proper name, that a "This page:" line holds is not shown.
const EMPTY_ROW = /This page:\s*$/;
const rows = (page) => page.panel().querySelectorAll("p").map((p) => p.textContent.trim());
for (const [question, id, line, said, gone, stays] of [
  [SHOP, "kreuzberg", /Nearest shop: Kraut & Rüben, organic, 151 m/, SHOP_SAID, /151 m away|shop mentioned in the listing/, null],
  ["Wie weit ist der nächste Supermarkt?", "kreuzberg", /151 m/, "Kraut & Rüben ist sehr nah. Das kommt darauf an.", /sehr nah/, "Das kommt darauf an."],
  [UBAHN, "kreuzberg", /Nearest U-Bahn stop: Kottbusser Tor, 311 m/, UBAHN_SAID, /sample listing mentions|311 m away/, "It depends on the specific address."],
  ["How far is the tram stop?", "marzahn", /Nearest tram stop: [^\n]*176 m/, "It is 176 metres. Trams run often there.", /176 metres/, "Trams run often there."],
  ["Are there Kitas nearby?", "kreuzberg", /19 Kitas within 500 m/, "Yes, there are 19 Kitas close by. Ask each one for a place.", /close by/, "Ask each one for a place."],
  ["Which primary school is it?", "kreuzberg", /Hunsrück/, "The school is called Hunsrück. Ask it to confirm the address.", /is called Hunsrück/, "Ask it to confirm the address."],
  ["How loud is it at night?", "kreuzberg", /39 dB/, "Outside it is 39 dB. It depends on the window.", /Outside it is 39 dB/, "It depends on the window."],
]) {
  // BH-078
  test(`the model is asked, and no sentence of it repeats a figure or a name of the page's line: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: [said], sites: passOn(LINDENHOF, question) }, id);
    await page.ask(question);
    await soon(200);
    assert.ok(page.over(), question);
    assert.ok(page.modelCalls.some((one) => one.who === "guide"), "the model is asked");
    const got = page.said();
    assert.match(got, line);
    assert.doesNotMatch(got, gone, got);
    if (stays) assert.ok(got.includes(stays), got);
    assert.doesNotMatch(got, NO_OWN_ANSWER, got);
    assert.ok(!rows(page).includes("This page:"), rows(page).join(" | "));
    assert.ok(times(got, "answered by its own code") <= 1, got);
  });
}

// BH-078
test("where every sentence of the model repeats the page, the page's lines stand alone", KIT, async (t) => {
  for (const [question, said] of [[SHOP, SHOP_SAID], [UBAHN, "The nearest one is Kottbusser Tor."]]) {
    const page = await flat(t, { asks: [said], sites: [""] });
    await page.ask(question);
    await soon(200);
    assert.ok(page.over(), question);
    const got = page.said();
    assert.match(got, /This page:\s*Nearest (?:shop|U-Bahn stop)/, got);
    assert.doesNotMatch(got, NO_OWN_ANSWER, got);
    assert.doesNotMatch(got, MODELS_NOTE, got);
    assert.doesNotMatch(got.trim(), EMPTY_ROW, got);
    assert.ok(!rows(page).includes("This page:"), rows(page).join(" | "));
    assert.ok(times(got, "answered by its own code") <= 1, got);
  }
});

// As today: a name or a figure that no line of the page holds takes nothing away, and a flat's own name is no reason.
test("a sentence with another name or another figure stays under the page's lines", () => {
  for (const sentence of ["Kreuzberg is a lively part of the city.", "The market on Friday is 900 m further.", "Ask the shop about its 24 hours."]) {
    const text = answered(SHOP, sentence);
    assert.ok(text.includes(sentence), text);
    assert.match(text, /151 m/, text);
  }
});

// BH-078
test("the guide is told that the page's lines stand above its words", () => {
  const json = JSON.parse(read("flatwing.network.json")).tools.find((a) => a.name === "flatwing_guide").instructions;
  const hocon = /"name": "flatwing_guide"[^]*?"instructions": """([^]*?)"""/.exec(read("flatwing.hocon"))[1];
  for (const text of [json, hocon]) {
    assert.match(text, /page's lines stand above your words[^\n]*not repeat or explain[^\n]*write nothing more/i);
    assert.ok(text.length < 5000, `${text.length}`);
  }
});

// ---- 6. no warning nobody asked for ----
// BH-078
test("the guide is not told to say the sentence about paying by itself, and is told not to add that warning", () => {
  const json = JSON.parse(read("flatwing.network.json")).tools.find((a) => a.name === "flatwing_guide").instructions;
  const hocon = /"name": "flatwing_guide"[^]*?"instructions": """([^]*?)"""/.exec(read("flatwing.hocon"))[1];
  for (const text of [json, hocon]) {
    assert.doesNotMatch(text, /Say: "I cannot pay for you\. Do not pay money/);
    assert.match(text, /\b(?:not|never)\b[^.\n]*\bwarn[^.\n]*(?:pay|ID)|\bwarn[^.\n]*(?:pay|ID)[^.\n]*\bpage\b/i);
    assert.match(text, /cannot pay/i, "it still knows that it cannot pay");
    assert.ok(text.length < 5000, `${text.length}`);
  }
});

// As today: a warning the model did write is never taken away by code, and the page's own warning stays where its rules put it.
test("a warning about paying in the model's words is still shown", () => {
  for (const reply of ["I cannot pay for you. Do not pay money or send your ID before you have seen the flat.", "Do not transfer a deposit before a viewing."]) {
    const text = answered("Can you pay the deposit for the flat for me?", reply);
    for (const sentence of reply.split(/(?<=\.) /)) assert.ok(text.includes(sentence), text);
  }
});

// ---- what it costs ----
test("MODEL_BUDGET.md holds the second live test's figures as measured", () => {
  const doc = read("../../docs/agent/MODEL_BUDGET.md");
  const at = doc.indexOf("measured live, 28 December 2026, 13:40");
  assert.ok(at >= 0, "the marked line");
  const part = doc.slice(at, at + 1500);
  for (const figure of [/\b4\b[^\n]*\b51\b/, /\b6\b[^\n]*\b115\b/, /\b17 to 18\b/, /\b26 to 31\b/, /\b289\b/, /\b18\b/]) assert.match(part, figure);
  assert.match(part, /relay[^.\n]*not read|not[^.\n]*read[^.\n]*relay/i);
  assert.doesNotMatch(doc, /billed neurons of (?:a|an|the) (?:real|whole) exchange (?:are |is )?:? ?not (?:yet )?measured/i);
  assert.doesNotMatch(doc, /question that the page's own fact lines answer whole/i, "the path without a model is taken back");
  assert.match(read("scripts/measure_calls.mjs"), /measured live, 28 December 2026, 13:40/, "the script writes it");
});

// ---- repair round 1: what the checker found ----
// BH-078
for (const question of ["Are there Kitas nearby?", SHOP, UBAHN]) {
  test(`on All flats the question reaches the model and is answered, with no error: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: ["It depends on the flat."], sites: [""] }, null);
    await page.press("open", "list");
    await page.ask(question);
    await soon(200);
    assert.ok(page.over());
    assert.ok(page.modelCalls.some((one) => one.who === "guide"), page.said());
    assert.ok(page.said().includes("It depends on the flat."), page.said());
    assert.doesNotMatch(page.said(), /did not answer|Try again/i, page.said());
  });
}

// BH-078
for (const question of [
  "How far is the next supermarket that sells Vietnamese food?",
  "Is the U-Bahn wheelchair accessible?",
  "Do the Kitas nearby speak English?",
  "Is the supermarket cheap?",
  "Who pays the heating costs?",
  "How often does the U-Bahn run at night?",
  "Is there a bus at night?",
  "How much is the rent without the kitchen?",
]) {
  test(`a question that asks more than the page's line says goes to the model: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: ["It depends."], sites: [""] });
    await page.ask(question);
    await soon(200);
    assert.ok(page.over(), question);
    assert.ok(page.modelCalls.some((one) => one.who === "guide"), page.said());
  });
}

// BH-078
for (const [what, raw] of [
  ["a function tag", '<function=lindenhof_homes>{"request": "Is there a bike room?"}</function>'],
  ["arguments before the name", '{"arguments":{"request":"Is there a bike room?"},"name":"lindenhof_homes"}'],
  ["a code fence after the name", 'lindenhof_homes\n```json\n{"request": "Is there a bike room?"}\n```'],
  ["an equals sign", 'lindenhof_homes={"request": "Is there a bike room?"}'],
  ["a markdown link", '[lindenhof_homes]({"request": "Is there a bike room?"})'],
  ["a tool tag", '<tool name="lindenhof_homes"><request>Is there a bike room?</request></tool>'],
  ["a method", 'lindenhof_homes.request("Is there a bike room?")'],
]) {
  test(`a call written as text in another form is not shown at all: ${what}`, () => {
    const text = answered("Could you help us with this?", raw);
    assert.doesNotMatch(text, /lindenhof|bike room\?|request|arguments|[{}<>]/, text);
    assert.match(text, NO_OWN_ANSWER, text);
  });
}

// BH-078
test("the next step of the page's own answer stays on its line, so no empty 'This page:' stands above it", async (t) => {
  const { Answers } = await import("../js/ui/assistant.js");
  const before = globalThis.document;
  globalThis.document = { createElement: (tag) => ({ tag, textContent: "", className: "" }), createTextNode: (data) => ({ data }) };
  t.after(() => (globalThis.document = before));
  let parts = null;
  const words = { data: "This page: Next: walk to the shop at the viewing.", replaceWith: (...nodes) => (parts = nodes) };
  const list = { classList: { contains: () => false }, childNodes: [words], textContent: words.data, remove() {} };
  const answers = new Answers(() => null, () => "list", () => {});
  answers.running = { open: true, at: "list", heard: [], messages: [], host: { append() {}, children: [] } };
  answers.asked.push(answers.running);
  answers.collect({ children: [list] }, { dataset: { turnActive: "true" } }, new Set());
  assert.equal(parts, null, "the row is not split into the mark and a heading");
});

// ---- repair round 2: what the checker found ----
// BH-078
for (const [what, raw] of [
  ["its own tool", 'website_check_unit{ref:<|"|>WS-101<|"|>}'],
  ["its own agent", 'lindenhof_assistant(request="Is there a bike room?")'],
  ["the desk's agent", 'landlords_desk_assistant{"request": "Is there a bike room?"}'],
]) {
  test(`a partner whose reply is a tool call written as text did not answer: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: BIKE }), BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words: raw });
    await page.ask(BIKE);
    await page.answerCard("allow");
    assert.ok(page.over());
    const block = page.panel().querySelector(".ai-exchange").textContent;
    assert.match(block, /gave no answer in words/, block);
    assert.ok(block.includes(LINDENHOF.name), block);
    assert.doesNotMatch(page.said(), /website_|_assistant|<\|"\|>|[{}]/, page.said());
  });
}

// BH-078
for (const question of [
  "How much is the U-Bahn per month?",
  "Wie viel kostet die U-Bahn im Monat?",
  "Is there a school bus?",
  "How much is the school per month?",
  "How much is the supermarket?",
  "How loud is the school?",
]) {
  test(`the page has no line for this pairing of words, so the model is asked: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: ["It depends."], sites: [""] });
    await page.ask(question);
    await soon(200);
    assert.ok(page.over(), question);
    assert.ok(page.modelCalls.some((one) => one.who === "guide"), page.said());
  });
}

// BH-078
test("a broad question gets one short line for each reason, with no night noise detail nobody asked for", KIT, async (t) => {
  const page = await flat(t, { asks: [FAMILY_SAID], sites: [""] });
  await page.ask(FAMILY);
  assert.ok(page.over());
  const got = page.said();
  assert.match(got, /Night noise at the bedroom wall: 39 dB outside[^\n]*Berlin noise map 2022/, got);
  assert.doesNotMatch(got, /In the room under|On this page's scale/, got);
  assert.match(got, /19 Kitas within 500 m/, got);
  assert.match(got, /No source here says whether there is a bike room/, got);
});

// ---- repair round 3: the rulings of 28 December 14:53 ----
// BH-078
for (const [what, raw] of [
  ["a bracket further in the line", "lindenhof_homes: the unit check [WS-101]"],
  ["an argument word", "lindenhof_homes request Is there a bike room?"],
  ["the word arguments", "registration_desk, with these arguments: bike room"],
  ["another kind of bracket", "website_check_unit ⟨WS-101⟩"],
  ["a partner's own action", "check_unit WS-101 (bike room)"],
  ["the desk's front agent", "registration_guide <WS-101>"],
  ["an honest sentence, accepted", "rent_checker says that the cold rent is without running costs (Mietspiegel 2026)."],
]) {
  test(`a name of the network with a bracket or an argument word in its line is not shown: ${what}`, () => {
    const text = answered("Could you help us with this?", raw);
    assert.match(text, NO_OWN_ANSWER, text);
    assert.doesNotMatch(text, /WS-101|bike room|running costs|[⟨⟩<[]/, text);
  });
}

// BH-078
test("a bracket on another line than the tool's name takes nothing away", () => {
  const text = answered("What is a Kaltmiete?", "I used rent_checker for this.\nIt is the rent without running costs (cold).");
  assert.ok(text.includes("It is the rent without running costs (cold)."), text);
});

// BH-014
test("a partner's reply with a name and an argument word gives no words, and the block says so", KIT, async (t) => {
  const page = await flat(t, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM), words: "get_requirements arguments citizenship non_eu" });
  await page.ask(VIETNAM);
  await page.answerCard("allow");
  const block = page.panel().querySelector(".ai-exchange").textContent;
  assert.match(block, /gave no answer in words/, block);
  assert.doesNotMatch(page.said(), /get_requirements|non_eu/, page.said());
});

// BH-014
test("an answer of the limit or shorter is never cut or marked, and one past it is", KIT, async (t) => {
  const exact = (n) => `${"You register in person. ".repeat(70).slice(0, n - 1).trimEnd()}`.padEnd(n - 1, "a") + ".";
  for (const n of [1498, 1499, 1500]) {
    const words = exact(n);
    assert.equal(words.length, n);
    const { lines, around } = await quoted(t, words);
    assert.equal(lines.join(" "), words, `${n}`);
    assert.doesNotMatch(around, GOES_ON, `${n}`);
  }
  const { lines, around } = await quoted(t, exact(1501));
  assert.ok(lines.join(" ").length < 1500);
  assert.match(around, GOES_ON);
});

// BH-014
for (const [what, tail] of [["a list number", "Bring these: 1. your passport and 2"], ["a short abbreviation", "Bring papers, z. B. your passport and"], ["another one", "Bring papers, e.g. your passport and"], ["an article", "See Art. 17 and Nr. 3 of the law and"]]) {
  test(`the cut does not fall after ${what}`, KIT, async (t) => {
    const head = "You register at the office in person. ".repeat(36);
    const words = `${head}${tail} ${"the landlord confirmation and ".repeat(12)}more.`;
    const { lines, around } = await quoted(t, words);
    assert.equal(lines.join(" "), head.trim(), lines.join(" "));
    assert.match(around, GOES_ON);
  });
}

// BH-014
test("only the marks of Markdown are taken off, never a star between digits or letters", KIT, async (t) => {
  const { lines } = await quoted(t, "# Sizes\n* The room is 3*4 m and 2**3 is eight.\n**Mieter*innen** pay _no_ fee, __really__.\nThe file_name_here stays.");
  assert.deepEqual(lines, ["Sizes", "The room is 3*4 m and 2**3 is eight.", "Mieter*innen pay no fee, really.", "The file_name_here stays."]);
});

// BH-078
test("a date's number counts like any other, and a sentence that goes leaves no part of itself behind", () => {
  const sun = "The sun is low on 21 March in most yards.";
  assert.ok(!answered("Does it get sun in March?", sun).includes(sun), answered("Does it get sun in March?", sun));
  const text = answered(SHOP, "It may be, e.g. vs. Kraut & Rüben it is bzw. small. Ask there.");
  assert.doesNotMatch(text, /It may be|e\.g\.|small/, text);
  assert.ok(text.includes("Ask there."), text);
});

// BH-078
test("the unit 'm' at a sentence's end is no abbreviation: the next sentence stays", () => {
  const text = answered(SHOP, "It is 151 m. Walk there first.");
  assert.ok(text.includes("Walk there first.") && !/It is 151 m/.test(text), text);
});

// ---- repair round 4: what the checker found ----
// BH-078
for (const [question, line] of [
  [UBAHN, /311 m/],
  [SHOP, /151 m/],
  ["How loud is it at night?", /39 dB/],
  ["How many Kitas are near?", /19 Kitas/],
]) {
  test(`a model that writes nothing under lines that answer leaves those lines alone: ${question}`, KIT, async (t) => {
    for (const nothing of [" ", "", "\n\n"]) {
      const page = await flat(t, { asks: [nothing], sites: [""] });
      await page.ask(question);
      assert.ok(page.over(), question);
      const got = page.said();
      assert.match(got, line, got);
      assert.doesNotMatch(got, NO_OWN_ANSWER, got);
      assert.doesNotMatch(got, /This page:\s*Next:/, got);
    }
  });
}

// BH-078
test("a model that writes nothing under no line of the page keeps the form that says it gave no answer", KIT, async (t) => {
  const page = await flat(t, { asks: [" "], sites: [""] }, "karlshorst");
  await page.ask("Is there a park nearby?");
  assert.ok(page.over());
  assert.match(page.said(), NO_OWN_ANSWER, page.said());
});

// BH-078
for (const [what, question, said] of [
  ["a hyphen before minutes", "How long is the way to the centre?", "It is a 13-minute ride."],
  ["a hyphen before metres", SHOP, "It is a 151-metre walk."],
  ["mins", "How long is the way to the centre?", "It takes 13 mins."],
  ["Min", "How long is the way to the centre?", "Es sind 13 Min!"],
  ["decibels", "How loud is it at night?", "It is 39 decibels outside."],
  ["a decibel", "How loud is it at night?", "It is a 39-decibel night."],
  ["Dezibel", "How loud is it at night?", "Draußen sind es 39 Dezibel."],
  ["a euro sign before the number", "How much is it per month?", "The rent is €1,318 a month."],
  ["a euro sign, a space, the number", "How much is it per month?", "The rent is € 1,318 a month."],
  ["EUR before the number", "How much is it per month?", "The rent is EUR 1,318 a month."],
  ["EUR after the number", "How much is it per month?", "The rent is 1318 EUR a month."],
  ["German thousands points", "How much is it per month?", "Die Miete ist 1.318 € im Monat."],
]) {
  test(`a sentence that holds the page line's figure in another form is not shown: ${what}`, () => {
    const text = answered(question, `${said} Ask at the viewing.`);
    assert.match(text, /This page:[^]*(?:13 min|151 m|39 dB|1,318 €)/, `premise: ${text}`);
    assert.ok(!text.includes(said), text);
    assert.ok(text.includes("Ask at the viewing."), text);
  });
}

// ---- repair round 5: what the checker found ----
// BH-078
for (const [what, raw] of [
  ["an escaped underscore", "lindenhof\\_homes{request: bikes}"],
  ["two escaped underscores", 'website\\_check\\_unit(flat="WS-101")'],
  ["a doubled backslash", "lindenhof\\\\_homes{request: bikes}"],
  ["an escaped underscore and brace", "registration\\_desk\\{request: bikes\\}"],
]) {
  test(`a call with a Markdown escape in the name is not shown, in the guide's answer: ${what}`, () => {
    const text = answered("Could you help us with this?", raw);
    assert.doesNotMatch(text, /lindenhof|check\\?_|registration|bikes|WS-101/, text);
    assert.match(text, NO_OWN_ANSWER, text);
  });

  test(`a call with a Markdown escape in the name is not quoted from a partner: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: BIKE }), BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words: raw });
    await page.ask(BIKE);
    await page.answerCard("allow");
    const block = page.panel().querySelector(".ai-exchange").textContent;
    assert.match(block, /gave no answer in words/, block);
    assert.doesNotMatch(page.said(), /check\\?_|registration\\?_desk|bikes/, page.said());
  });
}

// BH-078
for (const [what, question, said] of [
  ["no unit", SHOP, "It is only 151 away."],
  ["an unknown unit", SHOP, "It is 151 mtrs away."],
  ["a unit glued on", SHOP, "It is 151ish."],
  ["a decimal comma of zeros", "How much is it per month?", "You pay 1.318,00 Euro."],
  ["a dash for the cents", "How much is it per month?", "The rent is 1318,- per month."],
  ["a space as thousands mark", "How much is it per month?", "The rent is 1 318 a month."],
  ["the figure in brackets", "How much is it per month?", "The rent is high (1318) here."],
]) {
  test(`a sentence that holds the page line's number is not shown, whatever stands around it: ${what}`, () => {
    const text = answered(question, `${said} Ask at the viewing.`);
    assert.match(text, /This page:[^]*(?:151 m|1,318 €)/, `premise: ${text}`);
    assert.ok(!text.includes(said), text);
    assert.ok(text.includes("Ask at the viewing."), text);
  });
}

// BH-078
for (const [question, id] of [["Can I paint the walls", "kreuzberg"], ["Can I paint the walls", null], ["Which would you pick of these flats?", null], ["Could you help us with this?", "kreuzberg"]]) {
  test(`a blank reply under any line of the page leaves the lines alone: ${question} (${id ?? "All flats"})`, KIT, async (t) => {
    const page = await flat(t, { asks: [" "], sites: [""] }, id);
    if (!id) await page.press("open", "list");
    await page.ask(question);
    await soon(200);
    assert.ok(page.over(), question);
    const got = page.said();
    assert.match(got, /Night noise|Rent/, got);
    assert.doesNotMatch(got, NO_OWN_ANSWER, got);
    assert.doesNotMatch(got, /This page:\s*Next:/, got);
  });
}

// ---- the lane's last check: underscore emphasis is no part of a name ----
// BH-078
for (const [what, raw] of [
  ["underscores around, a brace", "__lindenhof_homes__{request: bikes}"],
  ["underscores around, a bracket", '_check_unit_(flat="WS-101")'],
  ["stars around", '*lindenhof_homes*(request="bikes")'],
  ["backticks around", "`lindenhof_homes`{request: bikes}"],
]) {
  test(`a call with a name in Markdown emphasis is not shown, in the guide's answer: ${what}`, () => {
    const text = answered("Could you help us with this?", raw);
    assert.doesNotMatch(text, /lindenhof|check_unit|bikes|WS-101/, text);
    assert.match(text, NO_OWN_ANSWER, text);
  });

  test(`a call with a name in Markdown emphasis is not quoted from a partner: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: BIKE }), BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words: raw });
    await page.ask(BIKE);
    await page.answerCard("allow");
    const block = page.panel().querySelector(".ai-exchange").textContent;
    assert.match(block, /gave no answer in words/, block);
    assert.doesNotMatch(page.said(), /check_unit|lindenhof_homes|[{}]|flat=|request[:=]/, page.said());
  });
}

// BH-078
test("an honest sentence in underscore emphasis that names no tool is still shown", () => {
  const reply = "It is the _cold_ rent (without running costs).";
  const text = answered("What is a Kaltmiete?", reply);
  assert.ok(text.includes("rent (without running costs)."), text);
});

// ---- review round 1 of pull request 60 ----
// BH-031: the limit holds as it is for a request with no "About flat" in front, also while a flat is open.
test("with WS-101 open, a request of 301 characters to the registration desk is held with no card", KIT, async (t) => {
  const long = (n) => "Do I have to register in person? ".padEnd(n, "a");
  for (const [n, cards] of [[300, 1], [301, 0]]) {
    const page = await flat(t, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM) });
    await page.ask(long(n));
    assert.equal(page.cards.length, cards, `${n}: ${page.said()}`);
    if (!cards) assert.deepEqual(contacted(page), []);
  }
});

// BH-080: a blank reply leaves the page's lines alone only where nothing was refused or failed.
const stays = (got) => {
  assert.match(got, /151 m/, got);
  assert.match(got, NO_OWN_ANSWER, got);
  assert.match(got, /This page:\s*Next:/, got);
};
const shopSites = { asks: [call("other_sites", { request: SHOP }), " "], sites: passOn(LINDENHOF, SHOP) };
test("a blank reply after a declined card keeps the no-answer sentence and the next step", KIT, async (t) => {
  const page = await flat(t, shopSites);
  await page.ask(SHOP);
  await page.answerCard("decline");
  assert.ok(page.over());
  assert.match(page.said(), /Nothing was sent\./);
  stays(page.said());
});

// The relay's refusal replaces the panel (js/ui/assistant.js), so what the turn itself gives is read here, on a stand-in engine.
test("a blank reply after a refused relay keeps the no-answer sentence and the next step", async () => {
  const state = open(createState(), "kreuzberg"), trace = new EventTarget();
  const run = async () => {
    trace.dispatchEvent(Object.assign(new Event("event"), { detail: { kind: "model_call", httpStatus: 429 } }));
    return { text: "" };
  };
  const engine = { trace, history: [], _makeCtx: () => ({}), runTurn: run };
  connect({ get: () => state });
  try {
    assert.ok(guardReplies(engine));
    stays((await engine.runTurn(SHOP)).text);
  } finally {
    connect(null);
  }
});

test("a blank reply after a failed tool keeps the failure line, the no-answer sentence and the next step", KIT, async (t) => {
  const page = await flat(t, { asks: [call("website_show_on_map", { flat: "no such flat" }), " "], sites: [""] });
  await page.ask(SHOP);
  assert.ok(page.over());
  assert.match(page.said(), /Nothing was shown on the map\./);
  stays(page.said());
});

// BH-078: the model's warning about paying stays also where it holds a figure of the page's line.
test("on a rent question a warning about paying that holds the page line's figure stays beside the line", () => {
  const warning = "Do not pay the 1318 € before a viewing.";
  const text = answered("How much is it per month?", warning);
  assert.match(text, /This page:[^]*1,318 €/, `premise: ${text}`);
  assert.ok(text.includes(warning), text);
});

// BH-014: a partner's text is bounded before it is read for a call (CALL_AS_TEXT grows with the square of its braces).
test("a partner's text of 20,000 braces is read to 8,000 characters, soon, and shown cut with a mark", KIT, async (t) => {
  const start = Date.now();
  const { lines, around } = await quoted(t, `Yes, there is one in the yard. ${"{".repeat(20_000)} website_check_unit(1)`);
  assert.ok(Date.now() - start < 10_000);
  assert.ok(lines.join(" ").startsWith("Yes, there is one in the yard."), lines.join(" ").slice(0, 80));
  assert.ok(lines.join(" ").length <= 1500);
  assert.match(around, GOES_ON);
});

// BH-078: the yes or no in front stays also where the rest goes for holding a number of the page's line.
test("a yes in front of a sentence with the page line's number stays", () => {
  const text = answered("How many Kitas are near?", "Yes, there are 19 Kitas close by. Ask each one for a place.");
  assert.match(text, /This page:[^]*19 Kitas/, `premise: ${text}`);
  assert.match(text, /^Yes\.$/m, text);
  assert.doesNotMatch(text, /close by/, text);
});

// ---- review round 3 of pull request 60 ----
// BH-078: a call written as tags or with its arguments in front of the name is not shown, from the guide or a partner.
function neverShown(what, raw) {
  test(`the guide's reply is a call written as text, so none of it is shown: ${what}`, () => {
    const got = answered("Could you help us with this?", raw);
    assert.match(got, NO_OWN_ANSWER, got);
    assert.doesNotMatch(got, /invoke|parameter|function|arguments|WS-101|[{}<>]/, got);
  });
  test(`a partner's reply is a call written as text, so it is not quoted: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: BIKE }), BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words: raw });
    await page.ask(BIKE);
    await page.answerCard("allow");
    const block = page.panel().querySelector(".ai-exchange").textContent;
    assert.match(block, /gave no answer in words/, block);
    assert.doesNotMatch(page.said(), /invoke|parameter|check_unit|arguments|[{}]/, page.said());
  });
}
neverShown("an invoke tag with its parameters on the next lines", '<invoke name="check_unit">\n<parameter name="ref">WS-101</parameter>\n</invoke>');
neverShown("a function tag with nothing after it", "<function=check_unit>");
neverShown("a self-closing tag", "<check_unit/>");

// BH-014: a partner's fenced block is dropped before its text is split into lines. The kit itself cuts a cruse-ui block
// before the page's check sees it, so only a fence of another kind tests the check.
for (const kind of ["cruse-ui", "json"]) {
  test(`a partner's fenced ${kind} block is not quoted, only the words around it`, KIT, async (t) => {
    const { lines } = await quoted(t, `Here is the form.\n\`\`\`${kind}\n{"title": "Book",\n"fields": [{"name": "email"}]}\n\`\`\`\nThanks.`);
    assert.equal(lines.join(" "), "Here is the form. Thanks.");
  });
}

// BH-078
neverShown("arguments written before the name, on the line above", '{"arguments":{"ref":"WS-101"}}\ncheck_unit');

// BH-080: a reply whose words are blank but that held a widget is not "the model wrote nothing".
test("a blank reply with a presentation keeps the no-answer sentence and the next step", async () => {
  const state = open(createState(), "kreuzberg");
  const engine = { history: [], _makeCtx: () => ({}), runTurn: async () => ({ text: "", presentation: { title: "Shops" } }) };
  connect({ get: () => state });
  try {
    assert.ok(guardReplies(engine));
    stays((await engine.runTurn(SHOP)).text);
  } finally {
    connect(null);
  }
});

// BH-014: what the bound of 8,000 characters leaves unread is said to go on, also where the rest is short.
test("a partner's text over 8,000 characters that cleans to under 1,500 is marked as going on", KIT, async (t) => {
  const { lines, around } = await quoted(t, `Yes, there is one in the yard.${"\n".repeat(9_000)}More.`);
  assert.equal(lines.join(" "), "Yes, there is one in the yard.");
  assert.match(around, GOES_ON);
});

// ---- after the third live walk of 28 December 22:19 (real free model, live dev abdbdcf) ----
const PARAPHRASE = "What do I need to register my address in Berlin?";
async function allow(page) {
  assert.equal(page.cards.length, 1, `a consent card: ${page.said()}`);
  const card = page.cards[0].node.textContent;
  await page.answerCard("allow");
  assert.ok(page.over());
  return card;
}

// BH-031
for (const [what, wrote] of [
  ["the live paraphrase", { request: PARAPHRASE }],
  ["two keywords", { request: "citizenship Vietnam" }],
  ["another language", { request: "Wie melde ich mich an?" }],
  ["a paraphrase with a number the visitor never typed", { request: "Register 10965 Berlin address?" }],
  ["no request at all", {}],
]) {
  test(`the registration guide gets the visitor's own question, not the helper's sentence: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: "citizenship Vietnam" }), "See the guide's answer below."], sites: [call(ANKOMMEN.tool, wrote), "Passed on."] });
    await page.ask(VIETNAM);
    const card = await allow(page);
    assert.ok(card.includes(`“${VIETNAM}”`) && /Vietnam/.test(card) && /start a job/.test(card), card);
    assert.equal(userOf(page.modelCalls.find((one) => one.who === ANKOMMEN.network)), VIETNAM);
  });
}

// BH-031
test("Lindenhof Homes gets the visitor's own question with the flat's number in front, not the helper's sentence", KIT, async (t) => {
  const page = await flat(t, { asks: ["I do not know."], sites: passOn(LINDENHOF, "Does the building provide bicycle storage?") });
  await page.ask(BIKE);
  await sentTo(page, LINDENHOF, `About flat WS-101: ${BIKE}`);
});

// BH-031
for (const [what, question] of [
  ["longer than 300 characters", `Is there a bike room ${"in the building and ".repeat(15)}the yard?`],
  ["with a phone number", "Is there a bike room? Call me on 0170 1234567?"],
  ["with an e-mail address", "Is there a bike room? Write to me at a@b.de?"],
]) {
  test(`a visitor's question ${what} is held, however the helper words it`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request: "bike room" }), "I do not know."], sites: passOn(LINDENHOF, "Is there a bike room?") });
    await page.ask(question);
    assert.equal(page.cards.length, 0, page.said());
    assert.deepEqual(contacted(page), []);
  });
}

// BH-014
test("the helper is told to call the registration guide on a registering question, and no rule makes it ask back for a fact", () => {
  for (const text of [read("flatwing.hocon"), read("flatwing.network.json")]) {
    assert.match(text, /Registering an address \(Anmeldung\): call registration_desk/);
    assert.doesNotMatch(text, /one of the two is missing|which one the visitor has to tell|a fact it needs is missing/);
    assert.match(text, /Call other_sites on registering/);
  }
});

// BH-014
test("the live registration case takes six model calls: guide, helper, the partner's agent twice, helper, guide", KIT, async (t) => {
  const page = await flat(t, { asks: [call("other_sites", { request: "citizenship Vietnam" }), "See the guide's answer below."], sites: passOn(ANKOMMEN, PARAPHRASE), words: [call(ANKOMMEN.shared, { group: "non_eu", activity: "employee", step: "anmeldung" }), GUIDE_TEXT] });
  await page.ask(VIETNAM);
  await allow(page);
  assert.deepEqual(page.modelCalls.map((one) => one.who), ["guide", "sites", ANKOMMEN.network, ANKOMMEN.network, "sites", "guide"]);
});

// The guide's own agent's reply of the third walk (model call 6), word for word in its wording and lines.
const WALK_GUIDE = "To register your address (*Anmeldung*) in Berlin, you must appear in person at a *Bürgeramt* (unless you are an EU citizen moving within Germany) within **two weeks** of moving in.\n\n**Required Documents:**\n*   Completed and signed registration form (*Meldeschein / Anmeldeformular*) [Source: § 23 BMG]\n*   National passport or passport substitute, including your residence card (*eAT*) if applicable [Source: § 23 BMG; Service Berlin]\n*   Landlord's move-in confirmation (*Wohnungsgeberbestätigung*) note that a rental contract is **not** sufficient [Source: § 17 BMG; Service Berlin]\n*   Marriage or birth certificates (may be requested for first-time registration) [Source: Service Berlin]\n\n**Key Information:**\n*   **Cost:** The registration and the confirmation (*Meldebestätigung*) are free of charge [Source: § 24 BMG; Service Berlin].\n*   **Deadline:** You must register within 14 days. Late registration is an administrative offence and can result in a fine of up to €1,000 [Source: § 17 and § 54 BMG].";
const bare = (line) => line.replace(/^\s*[*•-]\s+/, "").replace(/\*/g, "").trim();
const FILL = "The office wants your passport. ".repeat(43).trim(); // 1,375 characters
for (const [what, words] of [
  ["the live list", WALK_GUIDE],
  ["a list line with sentences inside it, over the limit", `${FILL}\n- Passport.\n- Form. It must be signed. ${"and stamped ".repeat(15)}\n- Fee`],
  ["numbered lines without full stops", Array.from({ length: 80 }, (_, i) => `${i + 1}. Bring the paper number ${i + 1} along`).join("\n")],
  ["bare lines without full stops", Array.from({ length: 80 }, () => "Bring the passport along").join("\n")],
]) {
  // BH-014
  test(`a partner's long answer keeps its lines and cuts no list line: ${what}`, KIT, async (t) => {
    const { lines, around } = await quoted(t, words);
    const source = words.split("\n").map(bare).filter(Boolean);
    assert.ok(lines.length > 1, lines.join("\n"));
    lines.forEach((one, i) => {
      const at = one.replace(/^[•-]\s*/, "");
      if (i < lines.length - 1) assert.equal(at, source[i]);
      else assert.ok(at === source[i] || (source[i].startsWith(at) && !/^\s*([*•-]|\d+\.)\s/.test(words.split("\n").filter((l) => bare(l))[i])), `the last line: ${at}`);
    });
    assert.ok(lines.join("\n").length <= 1500, `${lines.join("\n").length}`);
    // The walk's list is under the limit: shown whole.
    if (words !== WALK_GUIDE) return assert.match(around, GOES_ON, around);
    assert.doesNotMatch(around, GOES_ON, around);
    assert.ok(lines.some((one) => one.includes("Marriage or birth certificates")), lines.join("\n"));
  });
}

// BH-014
const WALK_FAMILY = "it depends on the bedroom side and a bike room. There are 19 Kitas within 500 m (Berlin Kita register, read 2026-12-22), the bedroom is yard side, and bike theft is 1,149 per 100,000 residents in this police area (Berlin police, 2025). Ask the owner if they allow children and if there is a bike room.";
for (const [what, said] of [["the live family answer", WALK_FAMILY], ["an answer that repeats the night figure", "Outside the bedroom the night noise is 39 dB."], ["an answer that names another flat", "Night noise at the bedroom is 39 dB; Marzahn has 37 dB."]]) {
  test(`on a flat the figures under the answer are that flat's alone: ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("website_get_comparison"), said], sites: [""] });
    await page.ask("How loud is it at night here, and would it work for us");
    const block = page.panel().querySelector(".ai-figures");
    assert.ok(block, page.said());
    assert.match(block.textContent, /Kreuzberg\./);
    assert.doesNotMatch(block.textContent, /Marzahn|Karlshorst/, block.textContent);
  });
}
