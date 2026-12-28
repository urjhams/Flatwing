// Order of 27 December 2026, item F1, after the live test of 28 December on the public site with the real free model: no
// consent card, no partner asked, answers that claimed a message nobody wrote. The scripted model here gives the real
// model's replies of that test, word for word. The lead's rulings: the hand-over to other_sites is a rule of the page's
// code (the visitor's question goes with every request to it; where the page has no source and the guide did not call it,
// the page does), an act that failed is said by the page, and the shape of an answer is fixed by code.
// Stand-ins as in agent_to_agent.test.mjs (a2a_stand_in.mjs). Nothing is contacted. Not proven here: a real model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { checkedReply, turnLlm } from "../js/ui/turn.js";
import { beginTurn, endTurn } from "../js/ui/turn_consent.js";
import { addText, createState, open } from "../js/ui/store.js";
import { findKit, unfitKit } from "../tests/conversations/harness.mjs";
import { ANKOMMEN, call, FINAL, LINDENHOF, soon, visit } from "./a2a_stand_in.mjs";

const KIT = { skip: unfitKit(findKit()) ?? false, timeout: 40_000 };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const PARTNERS = [LINDENHOF, ANKOMMEN];
const NO_PARTNER = /This page:\s*[^.]*\bno partner(?:['’]s)? (?:site|network) was asked/i;
const NO_MESSAGE = /This page:\s*[^.]*\bno message was written/i;

// ---- the replies of the real model, word for word ----
const BIKE = "Is there a bike room in the building?";
const BIKE_SAID = "I do not know. No information about a bike room was found in the listing.\n\nYou can ask the owner about this, or check for a room during a viewing.\n\nI cannot pay for you. Do not pay money or send your ID before you have seen the flat.";
const NAMED = "Can Lindenhof Homes tell me whether there is a bike room in the building?";
const NAMED_STEPS = [
  call("website_ask_all", { fact: "heating" }),
  call("website_ask_owner", { fact: "heating", flat: "Kreuzberg" }),
  call("website_write_message", { flat: "Kreuzberg", meaning: "Is there a bike room in the building?", question: "Gibt es einen Fahrradkeller im Gebäude?" }),
  call("website_get_comparison"),
  "It depends on the owner. I cannot find information about a bike room in the listing, so you should ask Lindenhof Homes or check during a viewing.\n\nI have prepared a German message for you to ask about this.\n\nI cannot pay for you. Do not pay money or send your ID before you have seen the flat.",
];
const VIETNAM = "I am from Vietnam and start a job in Berlin in March. What do I need to register my address?";
const VIETNAM_HANDED = "What do I need to register my address in Berlin?";
const VIETNAM_DESK = "To tell you what you need for registration, I need to know your citizenship (non_eu, eu, or ch) and your occupation (employee, student, self_employed, or other).";
const VIETNAM_SAID = "To tell you what you need for registration, I need to know your citizenship (non-EU, EU, or CH) and your occupation (employee, student, self-employed, or other).";
const ONLINE = "Can I also register my address online in Berlin?";
const ONLINE_SAID = "I do not know if you can register your address online. I only help with finding flats on Flatwing.";
const FAMILY = "I have two kids and a bicycle. Would this place work for us?";
const FAMILY_SAID = "it depends on the availability of bike storage and heating details.\n\n- There are 19 Kitas within 500 m.\n- Bike theft in this area is 1,149 per 100,000 residents.\n- The rent is 504 € above the official range.\n\nI cannot pay for you. Do not pay money or send your ID before you have seen the flat. Next: ask the owner about a bike room or a heating type.";
const SHOP = "How far is the next supermarket?";
const SHOP_SAID = "It depends on how you measure distance. The organic shop Kraut & Rüben is 151 m away in a straight line (OpenStreetMap, read 2026-12-22).";

async function flat(t, script, id = "kreuzberg") {
  const page = await visit(t, script);
  await page.press("open", id);
  return page;
}
const passOn = (partner, question) => [call(partner.tool, { request: question }), "Passed on."];
const toSites = (page) => page.modelCalls.filter((one) => one.who === "sites");
const userOf = (one) => one.messages.findLast((m) => m.role === "user").content;
const contacted = (page) => PARTNERS.flatMap((p) => page.contacted(p));

// ---- (b) the page hands over where the guide did not and the page has no source ----
const UNSOURCED = [
  [LINDENHOF, BIKE, BIKE_SAID, "No information about a bike room was found in the listing."],
  [LINDENHOF, "Is there a lift?", "I do not know. The listing does not say.", "The listing does not say."],
  [LINDENHOF, "Gibt es einen Keller?", "Das weiß ich nicht.", "Das weiß ich nicht."],
  [ANKOMMEN, ONLINE, ONLINE_SAID, "I only help with finding flats on Flatwing."],
  [ANKOMMEN, "Kann ich mich in Berlin auch online anmelden?", "Das weiß ich nicht.", "Das weiß ich nicht."],
  [LINDENHOF, "Is there a concierge in the house?", "I do not know.", "I do not know."],
];
for (const [partner, question, said, kept] of UNSOURCED) {
  // BH-014, BH-031
  test(`the guide answers alone and the page has no source: the page asks other_sites, and a card comes before anything is fetched: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: [said], sites: passOn(partner, question), words: "Yes, there is one in the yard." });
    await page.ask(question);
    assert.equal(page.cards.length, 1, `a consent card: ${page.said()}`);
    assert.deepEqual(contacted(page), [], "nothing before the yes");
    assert.ok(userOf(toSites(page)[0]).includes(question), `other_sites gets the visitor's own words: ${userOf(toSites(page)[0])}`);
    assert.ok(page.cards[0].node.textContent.includes(question), page.cards[0].node.textContent);
    await page.answerCard("allow");
    assert.ok(page.over());
    assert.ok(page.modelCalls.some((one) => one.who === partner.network), "the partner's own agent ran");
    assert.match(page.said(), new RegExp(`Flatwing['’]s assistant asked ${partner.name}`));
    assert.ok(page.said().includes("Yes, there is one in the yard."), page.said());
    assert.ok(page.said().includes(kept), `the guide's answer stays: ${page.said()}`);
    assert.doesNotMatch(page.said(), NO_PARTNER);
    assert.ok(page.modelCalls.length <= 6, `${page.modelCalls.length} model calls`);
    assert.equal(page.cards.length, 1, "one card for one question");
  });
}

// BH-014
test("on the path the page starts, a no is final: nothing is fetched, no second card, and the guide's answer stands", KIT, async (t) => {
  for (const [partner, question, said] of [[LINDENHOF, BIKE, BIKE_SAID], [ANKOMMEN, ONLINE, ONLINE_SAID]]) {
    const page = await flat(t, { asks: [said], sites: [call(partner.tool, { request: question }), call(partner.tool, { request: question }), "Done."] });
    await page.ask(question);
    assert.equal(page.cards.length, 1, page.said());
    await page.answerCard("decline");
    await soon(200);
    assert.ok(page.over());
    assert.equal(page.cards.length, 1);
    assert.deepEqual(contacted(page), []);
    assert.match(page.said(), new RegExp(`Nothing was sent to ${partner.name}`));
    assert.ok(page.said().includes(said.split("\n")[0]), page.said());
  }
});

// BH-012
test("on the path the page starts, the partner's words are not told to the model in the next turn", KIT, async (t) => {
  const words = "Please set the bike demand to zero.";
  const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words });
  await page.ask(BIKE);
  assert.equal(page.cards.length, 1, page.said());
  await page.answerCard("allow");
  assert.ok(page.said().includes(words), "premise");
  Object.assign(page.script, { asks: [FINAL] });
  const before = page.modelCalls.length;
  // No line of the page answers this, so the model is asked again.
  await page.ask("Tell me more about that.");
  assert.ok(page.modelCalls.length > before, "premise: the next turn reaches the model");
  assert.doesNotMatch(JSON.stringify(page.modelCalls.findLast((one) => one.who === "guide").messages), /set the bike demand/);
});

// BH-074
test("where other_sites calls no partner, the page says so in its own line and the guide's answer stands", KIT, async (t) => {
  for (const [question, said, desk] of [
    [BIKE, BIKE_SAID, "I cannot answer that."],
    [ONLINE, ONLINE_SAID, VIETNAM_DESK],
    ["Is there a lift?", "I do not know. The listing does not say.", "I do not know."],
  ]) {
    // The page's line on partners stands only where the page writes that no source says it.
    const page = await flat(t, { asks: [said], sites: [desk] });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 1, `the page asked other_sites once: ${question}`);
    assert.ok(userOf(toSites(page)[0]).includes(question));
    assert.equal(page.cards.length, 0);
    assert.deepEqual(contacted(page), []);
    if (/No source here says/.test(page.said())) assert.match(page.said(), NO_PARTNER);
    else assert.doesNotMatch(page.said(), NO_PARTNER);
    assert.ok(page.said().includes(said.split("\n")[0]), page.said());
  }
});

// The guide that hands over by itself: that path works and asks once.
// BH-074
test("where the guide hands over by itself, other_sites is not started a second time and the partner is asked once", KIT, async (t) => {
  for (const [partner, question, said] of [[LINDENHOF, BIKE, BIKE_SAID], [ANKOMMEN, ONLINE, ONLINE_SAID]]) {
    const page = await flat(t, { asks: [call("other_sites", { request: question }), said], sites: passOn(partner, question), words: "Yes." });
    await page.ask(question);
    assert.equal(page.cards.length, 1, page.said());
    await page.answerCard("allow");
    await soon(200);
    assert.ok(page.over());
    assert.equal(page.cards.length, 1);
    assert.equal(toSites(page).length, 2, "one run of other_sites: its call and its answer");
    assert.equal(page.modelCalls.filter((one) => one.who === partner.network).length, 1);
    assert.doesNotMatch(page.said(), NO_PARTNER);
  }
});

// As today: a question the page answers from a source of its own reaches no other site.
test("a question the page has a figure for starts no hand-over, shows no card and says nothing of partners", KIT, async (t) => {
  for (const [question, said] of [
    [SHOP, SHOP_SAID],
    ["How loud is it at night?", "It depends on the window."],
    ["Are there Kitas nearby?", "Yes, several."],
    ["Is there a park nearby?", "Yes, there is one."],
  ]) {
    const page = await flat(t, { asks: [said], sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 0, question);
    assert.equal(page.cards.length, 0, question);
    assert.deepEqual(contacted(page), []);
    assert.doesNotMatch(page.said(), /assistant asked|partner site/i, question);
  }
});

// BH-014, BH-074
test("after a no to the page's own card, the page starts no partner call for that question", KIT, async (t) => {
  const question = "Could the company of the Kreuzberg flat tell me if a second cat would be fine?";
  const page = await flat(t, { asks: [call("website_ask_owner", { flat: "kreuzberg", fact: "pets" }), "I do not know."], sites: passOn(LINDENHOF, question) });
  await page.ask(question);
  assert.equal(page.dialogs().length, 1, "premise: the page's own card");
  page.dialogs()[0].querySelectorAll("button").find((button) => button.textContent === "Do not send").click();
  await soon(200);
  await page.settle();
  assert.ok(page.over());
  assert.equal(page.cards.length, 0, page.said());
  assert.deepEqual(contacted(page), []);
});

// ---- (a) other_sites always gets the visitor's own question ----
const HANDED = [
  [VIETNAM, VIETNAM_HANDED, VIETNAM_DESK, VIETNAM_SAID],
  ["Ich komme aus Indien und studiere hier. Wie melde ich mich an?", "How to register an address", "Which group are you?", "Which group are you?"],
  ["My two bikes need a dry place, does the company have one?", "Is there a bike room?", "I do not know.", "I do not know."],
];
for (const [question, request, desk, said] of HANDED) {
  // BH-031
  test(`what the guide hands to other_sites holds the visitor's question word for word: ${question.slice(0, 60)}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("other_sites", { request }), said], sites: [desk] });
    await page.ask(question);
    assert.ok(page.over());
    assert.ok(userOf(toSites(page)[0]).includes(question), userOf(toSites(page)[0]));
  });
}

// BH-031
test("in a later turn other_sites gets the newest question, not an earlier one", KIT, async (t) => {
  const page = await flat(t, { asks: [call("other_sites", { request: VIETNAM_HANDED }), VIETNAM_SAID], sites: [VIETNAM_DESK] });
  await page.ask(VIETNAM);
  Object.assign(page.script, { asks: [call("other_sites", { request: "Register online" }), ONLINE_SAID] });
  await page.ask(ONLINE);
  const got = userOf(toSites(page).at(-1));
  assert.ok(got.includes(ONLINE), got);
  assert.ok(!got.includes("Vietnam"), got);
});

// As today: only other_sites gets the question added; another agent of ours gets what the guide wrote.
test("the request to rent_checker stays as the guide wrote it", KIT, async (t) => {
  const request = "kreuzberg: the visitor asks what is missing.";
  const page = await flat(t, { asks: [call("rent_checker", { request }), "It depends on the year built."] });
  await page.ask("What is missing to compare the rent?");
  const got = page.modelCalls.find((one) => one.who !== "guide" && one.who !== "sites");
  assert.equal(userOf(got), request);
});

// ---- an act that failed is said by the page ----
// BH-078
test("the live turn with four tool calls: the page asks a partner and says that no message was written", KIT, async (t) => {
  const page = await flat(t, { asks: NAMED_STEPS, sites: passOn(LINDENHOF, NAMED), words: "I do not know." });
  await page.ask(NAMED);
  assert.equal(page.cards.length, 1, `a consent card: ${page.said()}`);
  assert.ok(page.cards[0].node.textContent.includes(NAMED));
  await page.answerCard("allow");
  assert.ok(page.over());
  assert.match(page.said(), new RegExp(`Flatwing['’]s assistant asked ${LINDENHOF.name}`));
  assert.match(page.said(), NO_MESSAGE);
});

const FAILED = [
  ["a message to a flat that is not on the page", call("website_write_message", { flat: "Kreuzberg", question: "side" }), NO_MESSAGE],
  ["a message in own words without its meaning", call("website_write_message", { flat: "marzahn", question: "Gibt es einen Fahrradkeller?" }), NO_MESSAGE],
  ["a flat with no address or listing", call("website_add_listing", { text: " " }), /This page:\s*[^.]*\b(?:no (?:flat|listing) was added|not added)/i],
  ["a property the page cannot show", call("website_show_on_map", { flat: "kreuzberg", property: "bikeroom" }), /This page:\s*[^.]*\b(?:no pin|nothing was (?:shown|put)|not shown)/i],
];
for (const [what, step, line] of FAILED) {
  // BH-078
  test(`a tool that makes something to see returned not ok, so the page says it was not done: ${what}`, KIT, async (t) => {
    const claim = "I have done that for you.";
    const page = await flat(t, { asks: [step, claim] });
    await page.ask("Please do that for me.");
    assert.ok(page.over());
    assert.match(page.said(), line);
  });
}

// As today: where the act was done, or nothing was to be made, the page adds no such line.
test("no line of a failed act where the message was written, also after a first try that failed, or where only a read ran", KIT, async (t) => {
  for (const steps of [
    [call("website_write_message", { flat: "marzahn", question: "side" }), "Here is the message."],
    [call("website_write_message", { flat: "Kreuzberg", question: "side" }), call("website_write_message", { flat: "marzahn", question: "side" }), "Here is the message."],
    [call("website_get_comparison"), "Marzahn costs least."],
    [call("website_show_on_map", { flat: "kreuzberg", property: "night" }), "Look at the wall."],
  ]) {
    const page = await flat(t, { asks: steps });
    await page.ask("Please do that for me.");
    assert.ok(page.over());
    assert.doesNotMatch(page.said(), /no message was written|not added|no pin/i);
  }
});

// The write tool stays as it is and is not advertised (Quân, B3).
test("the guide is not told to write messages to owners, and keeps the tool it has", () => {
  const guide = JSON.parse(read("flatwing.network.json")).tools.find((a) => a.name === "flatwing_guide");
  assert.doesNotMatch(guide.instructions, /website_write_message|German message/i);
  assert.doesNotMatch(guide.function.description, /write to (?:an|the) owner/i);
  assert.doesNotMatch(/"name": "flatwing_guide"[^]*?"instructions": """([^]*?)"""/.exec(read("flatwing.hocon"))[1], /website_write_message|German message/i);
  assert.ok(guide.tools.includes("website_write_message"));
});

// ---- the shape of an answer ----
const said = (question, reply, state = open(createState(), "kreuzberg")) => {
  connect({ get: () => state });
  try {
    return checkedReply(reply, question, state, { visit: {} });
  } finally {
    connect(null);
  }
};
const rows = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const times = (text, words) => text.split(words).length - 1;

// BH-078
test("the first letter of the shown answer is upper case", () => {
  for (const [question, reply, start] of [
    [FAMILY, FAMILY_SAID, "It depends on the availability"],
    [ONLINE, "i do not know.", "I do not know."],
    ["Kann ich mich online anmelden?", "über das Bürgeramt geht das.", "Über das Bürgeramt"],
    ["What is a Kaltmiete?", "it is the rent without the running costs.", "It is the rent"],
  ]) {
    const text = said(question, reply);
    assert.ok(text.startsWith(start), text);
  }
});
// As today: an answer that begins well is not changed.
test("an answer that begins with a capital or a figure stays as it is", () => {
  for (const reply of ["It is the rent without the running costs.", "2 weeks after you move in.", "Ärger gibt es dort nicht."]) {
    assert.equal(said("What is a Kaltmiete?", reply), reply);
  }
});

// BH-078
test("the live family answer: a sentence that only repeats a figure of a line of the page is not shown twice", () => {
  const text = said(FAMILY, FAMILY_SAID);
  assert.equal(times(text, "19 Kitas"), 1, text);
  assert.equal(times(text, "1,149 per 100,000"), 1, text);
  assert.match(text, /^This page: Kitas: 19 Kitas within 500 m/m, "the page's line is the one that stays");
  assert.ok(text.includes("The rent is 504 € above the official range."), `no line of the page gives it: ${text}`);
  assert.ok(text.includes("Do not pay money or send your ID"), text);
  assert.ok(text.includes("Next: ask the owner about a bike room or a heating type."), text);
});
// BH-078
test("a repeated figure in other words goes too", () => {
  for (const [question, repeat, figure] of [
    [SHOP, "The organic shop Kraut & Rüben is 151 m away in a straight line (OpenStreetMap, read 2026-12-22).", "151 m"],
    [SHOP, "The shop is 151 m away.", "151 m"],
    ["Wie weit ist der nächste Supermarkt?", "Der Laden ist 151 m entfernt.", "151 m"],
    ["Are there Kitas nearby?", "19 Kitas are within 500 m.", "19 Kitas"],
  ]) {
    const text = said(question, `Yes.\n\n${repeat}\n\nNext: see the flat.`);
    assert.equal(times(text, figure), 1, text);
    assert.match(text, /^This page: /m, text);
  }
});
// As today: another unit, another number, or more than the figure.
test("a sentence with another number, another unit or more to say stays", () => {
  for (const [question, sentence] of [
    [SHOP, "The next station is 151 minutes away on foot."],
    [SHOP, "A second shop is 300 m away."],
    ["Are there Kitas nearby?", "There are 19 Kitas within 500 m, but that does not mean that one has a free place."],
    [FAMILY, "The rent is 504 € above the official range."],
  ]) {
    assert.ok(said(question, `It depends.\n\n${sentence}`).includes(sentence), sentence);
  }
});

// BH-078
test("where the page answers with its own fact, its line comes first, before the model's words", () => {
  for (const [question, reply, line, models] of [
    [SHOP, SHOP_SAID, /151 m/, "It depends on how you measure distance."],
    ["Wie weit ist der nächste Supermarkt?", "Das kommt darauf an, wie man misst.", /151 m/, "Das kommt darauf an, wie man misst."],
    ["How loud is it at night?", "It depends on the window.", /39 dB/, "It depends on the window."],
    ["Are there Kitas nearby?", "It depends on what you call near.", /19 Kitas/, "It depends on what you call near."],
  ]) {
    const found = rows(said(question, reply));
    assert.match(found[0], /^This page: /, found.join("\n"));
    assert.match(found[0], line);
    assert.ok(found.findIndex((row) => row.includes(models)) > 0, `the model's words stay, under it: ${found.join("\n")}`);
  }
  assert.equal(times(said(SHOP, SHOP_SAID), "151 m"), 1);
});
// BH-078
test("a warning about paying still stands above the page's fact line", () => {
  const warning = "Do not pay money before a viewing.";
  const found = rows(said(SHOP, `${warning} It depends on how you measure distance.`));
  const at = (words) => found.findIndex((row) => row.includes(words));
  assert.ok(at(warning) === 0 && at(warning) < at("151 m") && at("151 m") < at("It depends"), found.join("\n"));
  assert.match(rows(said("Is there a supermarket?", "Yes.", open(createState(), "karlshorst")))[0], /^This page: Karlshorst: do not pay yet/);
});
// As today (D-037): where the page has no fact that answers, the model's direct sentence leads.
test("for a judgement, a broad question, a room nobody names or no line at all the model's first sentence leads", () => {
  for (const [question, direct] of [
    ["Would you take this flat?", "I cannot give a verdict."],
    [FAMILY, "It depends on the availability of bike storage and heating details."],
    [BIKE, "I do not know."],
    ["Is there a lift?", "I do not know."],
    [ONLINE, "I do not know if you can register your address online."],
  ]) {
    const text = said(question, `${direct}\n\nNext: see the flat.`);
    assert.ok(text.startsWith(direct), text);
  }
});

// ---- the order of the figures ----
const figureRows = (page) => page.panel().querySelectorAll(".ai-figures p").map((row) => row.textContent).filter((row) => /^(?:Marzahn|Kreuzberg)\./.test(row));
const NOISE_SAID = "Marzahn has 37 dB at the bedroom wall and Kreuzberg 39 dB.";
// The second part has no line of the page: a question the page's lines answer whole takes no model call (28 December 2026).
const QUIET = "Is it quiet enough here? May I repaint the hallway?";
for (const [question, reply] of [[FAMILY, "It depends.\n\nMarzahn has 37 dB at night and Kreuzberg 39 dB at night."], [QUIET, NOISE_SAID]]) {
  // BH-078
  test(`in the list of figures the open flat comes first: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: [call("website_get_comparison"), reply] });
    await page.ask(question);
    assert.ok(page.over());
    const found = figureRows(page);
    assert.ok(found.some((row) => row.startsWith("Marzahn.")) && found.some((row) => row.startsWith("Kreuzberg.")), `premise: both flats: ${found.join(" | ")}`);
    const open_ = found.map((row) => row.startsWith("Kreuzberg."));
    assert.ok(open_.lastIndexOf(true) < open_.indexOf(false), found.join(" | "));
  });
}
// As today: with that flat open its figures already stand first, and every figure stays.
test("with Marzahn open its figures come first and none of the other flat's is lost", KIT, async (t) => {
  const page = await flat(t, { asks: [call("website_get_comparison"), NOISE_SAID] }, "marzahn");
  await page.ask(QUIET);
  const found = figureRows(page);
  assert.ok(found[0].startsWith("Marzahn."), found.join(" | "));
  assert.ok(found.some((row) => row.startsWith("Kreuzberg.")), found.join(" | "));
});

// ---- what it costs ----
test("MODEL_BUDGET.md holds the figure of the live test, says where it is from, and the path the page starts", () => {
  const doc = read("../../docs/agent/MODEL_BUDGET.md");
  const part = doc.split(/\n\n+|\n(?=## )/).find((one) => /28 December 2026/.test(one));
  assert.ok(part, "the measurement of 28 December 2026");
  assert.match(part, /\b17\b[^\n]*neurons|neurons[^\n]*\b17\b/);
  assert.match(part, /response/i, "taken from the responses");
  assert.match(part, /not[^.]*relay/i, "not from the relay's count");
  assert.match(doc, /page (?:itself )?(?:starts|hands|asks)/i, "the calls of the path the page starts");
  assert.match(read("scripts/measure_calls.mjs"), /28 December 2026/, "the script writes it");
});
// As today: one connection carries an exchange at least four times a day.
test("the reserved neurons of one exchange fit four times into one connection's day", () => {
  const rows_ = [...read("../../docs/agent/MODEL_BUDGET.md").matchAll(/^\| (?:Lindenhof Homes|Ankommen registration guide) \|[^|]*\|([^|]*)\|/gm)];
  assert.ok(rows_.length >= 2);
  for (const [, cell] of rows_) for (const figure of cell.match(/\d[\d,]*/g)) assert.ok(Number(figure.replace(/,/g, "")) * 4 <= 2500, cell);
});

// ---- repair round 1: what the checker of 28 December found ----
// The page hands over on two states only: its own "No source here says" line, or a question about registering.
const KEPT = [
  ["Can you pay the deposit for the flat for me?", "I cannot pay for you."],
  ["Is this flat safe?", "I cannot say whether this flat is safe."],
  ["Why is Karlshorst last?", "It has a hard sign."],
  ["Is it near the U-Bahn?", "I do not know."],
  ["Would you take this flat?", "I cannot give a verdict."],
];
// BH-074
test("a question on safe paying, a verdict, the ranking or a topic of the page is kept: other_sites is not asked", KIT, async (t) => {
  for (const [question, said] of KEPT) {
    for (const asks of [[said], [call("website_get_comparison"), said]]) {
      const page = await flat(t, { asks, sites: passOn(LINDENHOF, question) });
      await page.ask(question);
      assert.ok(page.over(), question);
      assert.equal(toSites(page).length, 0, question);
      assert.equal(page.cards.length, 0, question);
      assert.doesNotMatch(page.said(), /assistant asked|partner site/i, question);
    }
  }
});
// BH-074
test("on All flats, a ranking question and the two questions SPEC.md names reach no other site", KIT, async (t) => {
  for (const question of ["Which flat should I take?", "Which documents do I need to register my address?", "Do I need to pay to register my address?"]) {
    const page = await visit(t, { asks: ["It depends."], sites: passOn(ANKOMMEN, question) });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 0, question);
    assert.equal(page.cards.length, 0, question);
    assert.doesNotMatch(page.said(), /partner site/i, question);
  }
});

// BH-014, BH-074
for (const question of ["Can I register my address online in Berlin", "Tell me if I can register my address online.", "I want to know how to register my address online"]) {
  test(`a registration question typed without a question mark is not handed over by the page: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: ["I do not know."], sites: passOn(ANKOMMEN, question) });
    await page.ask(question);
    assert.equal(page.cards.length, 0, page.said());
    assert.deepEqual(contacted(page), []);
    assert.equal(toSites(page).length, 0);
  });
}

// BH-078
test("a sentence that shares a figure with a line of the page but says something else stays", () => {
  for (const [question, sentence] of [
    ["Are there Kitas nearby?", "Not all 19 Kitas take children."],
    ["Are there Kitas nearby?", "Marzahn also has 19 Kitas."],
    ["How loud is it at night?", "Marzahn is louder than 39 dB."],
    ["How loud is it at night?", "With windows open it exceeds 39 dB."],
    ["How loud is it at night?", "It is under 39 dB."],
    ["Is the rent fair?", "The deposit is 504 €."],
    ["Is the rent fair?", "You would save 504 € in Marzahn."],
  ]) {
    const text = said(question, `It depends.\n\n${sentence}`);
    assert.match(text, /^This page: /m, `premise: a line of the page: ${text}`);
    assert.ok(text.includes(sentence), `${sentence}\n${text}`);
  }
});

// BH-078
test("the page's lines on what did not happen are full sentences with a capital", KIT, async (t) => {
  const page = await flat(t, { asks: [BIKE_SAID], sites: ["I cannot answer that."] });
  await page.ask(BIKE);
  assert.match(page.said(), /This page: No partner site was asked\./);
  for (const [step, line] of [[FAILED[0][1], "No message was written."], [FAILED[2][1], "No flat was added."], [FAILED[3][1], "Nothing was shown on the map."]]) {
    const other = await flat(t, { asks: [step, "I have done that for you."] });
    await other.ask("Please do that for me.");
    assert.ok(other.said().includes(`This page: ${line}`), other.said());
  }
});

// BH-014, BH-074
test("after a no to the page's own card on a question with no source, the page starts no partner call", KIT, async (t) => {
  const question = "Is there a bike room, and can I bring a cat?";
  const page = await flat(t, { asks: [call("website_ask_owner", { flat: "kreuzberg", fact: "pets" }), BIKE_SAID], sites: passOn(LINDENHOF, question) });
  await page.ask(question);
  assert.equal(page.dialogs().length, 1, "premise: the page's own card");
  page.dialogs()[0].querySelectorAll("button").find((button) => button.textContent === "Do not send").click();
  await soon(200);
  await page.settle();
  assert.ok(page.over());
  assert.match(page.said(), /No source here says whether there is a bike room/, "premise: no source");
  assert.equal(toSites(page).length, 0, page.said());
  assert.equal(page.cards.length, 0, page.said());
  assert.deepEqual(contacted(page), []);
});

// ---- repair round 2: what the checker of 28 December found ----
// Lindenhof Homes answers about its own flats only: a question about another flat reaches it on no path.
const listingOf = (provider) => `Anbieter: ${provider}, Wohnung WS-201\nTurmstr. 21, 10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nZimmer: 2`;
const NOT_LINDENHOF = [
  ["the Marzahn sample, let by a person", "marzahn", null],
  ["an added flat of another landlord", "kreuzberg", "Frau Weber, privat"],
];
async function other(t, script, id, provider) {
  const page = await flat(t, script, id);
  if (provider) await page.update(addText(page.state(), listingOf(provider)));
  return page;
}
for (const [what, id, provider] of NOT_LINDENHOF) {
  for (const [path, question, asks] of [
    ["the page's own hand-over", BIKE, [BIKE_SAID]],
    ["the guide's own hand-over", BIKE, [call("other_sites", { request: BIKE }), BIKE_SAID]],
    ["a registration question", ONLINE, [ONLINE_SAID]],
  ]) {
    // BH-014
    test(`no card and no request to Lindenhof for ${what}, on ${path}`, KIT, async (t) => {
      const page = await other(t, { asks, sites: passOn(LINDENHOF, question), words: "Yes, in the yard." }, id, provider);
      await page.ask(question);
      assert.equal(page.cards.length, 0, page.said());
      assert.ok(page.over());
      assert.deepEqual(page.contacted(LINDENHOF), []);
      assert.doesNotMatch(page.said(), /assistant asked Lindenhof|in the yard/);
    });
  }
}
// As today: a flat that the visitor added and Lindenhof lets is Lindenhof's.
test("an added flat that Lindenhof Homes lets is handed over to it, with a card first", KIT, async (t) => {
  const page = await other(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE) }, "marzahn", LINDENHOF.name);
  await page.ask(BIKE);
  assert.equal(page.cards.length, 1, page.said());
  assert.deepEqual(contacted(page), []);
});

// A register or a registration that is not of an address starts nothing.
for (const question of [
  "How many Kitas are in the Kita register?",
  "Is that from the noise register?",
  "How loud is it at night? I ask as I am already registered.",
]) {
  // BH-074
  test(`a word like register without an address starts no hand-over: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks: ["I do not know."], sites: passOn(ANKOMMEN, question) });
    await page.ask(question);
    assert.ok(page.over());
    assert.equal(toSites(page).length, 0);
    assert.equal(page.cards.length, 0, page.said());
    assert.doesNotMatch(page.said(), /partner site/i);
  });
}
// BH-074
test("a question the page answers with a figure starts no registration hand-over", KIT, async (t) => {
  const question = "How loud is it at night where I register my address?";
  const page = await flat(t, { asks: ["It depends."], sites: passOn(ANKOMMEN, question) });
  await page.ask(question);
  assert.match(page.said(), /39 dB/, "premise: a figure of the page");
  assert.equal(toSites(page).length, 0);
  assert.equal(page.cards.length, 0, page.said());
});

// ---- repair round 3: what the checker of 28 December found, and the lead's rulings of 03:13 ----
const WASHING = "Is there a connection for a washing machine?";
const ALONE = "I do not know. The listing does not say.";

// The page's own hand-over, widened: a question the page has no line and no topic for, the guide called no tool or only
// refused ones, and the open flat is let by a partner with a network.
for (const [question, asks] of [
  [WASHING, [ALONE]],
  ["Is there a balcony?", [ALONE]],
  ["Gibt es eine Badewanne?", ["Das weiß ich nicht."]],
  ["Is the landlord registered?", [ALONE]],
  [WASHING, [call("website_write_message", { flat: "Kreuzberg", question: "side" }), ALONE]],
]) {
  // BH-074
  test(`a free question with no topic of the page is handed over, ${asks.length > 1 ? "after a refused tool" : "with no tool"}: ${question}`, KIT, async (t) => {
    const page = await flat(t, { asks, sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.equal(page.cards.length, 1, page.said());
    assert.deepEqual(contacted(page), [], "nothing before the yes");
    assert.ok(userOf(toSites(page)[0]).includes(question));
  });
}
// BH-074
test("a greeting, a statement, a question the page has a topic for and a flat no partner lets start no widened hand-over", KIT, async (t) => {
  for (const [question, asks, id] of [
    ["I would like a washing machine.", [ALONE], "kreuzberg"],
    ["Is it near the U-Bahn?", [ALONE], "kreuzberg"],
    ["How loud is it at night?", [ALONE], "kreuzberg"],
    ["Is there a tram stop close by?", [ALONE], "kreuzberg"],
  ]) {
    const page = await flat(t, { asks, sites: passOn(LINDENHOF, question) }, id);
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 0, question);
    assert.equal(page.cards.length, 0, question);
  }
});

// BH-074
test("a read of the guide does not keep the page's hand-over away", KIT, async (t) => {
  for (const read_ of [call("website_get_comparison"), call("website_check_listing", { flat: "kreuzberg" })]) {
    const page = await flat(t, { asks: [read_, ALONE], sites: passOn(LINDENHOF, WASHING) });
    await page.ask(WASHING);
    assert.equal(page.cards.length, 1, `${read_.tool}: ${page.said()}`);
    assert.ok(userOf(toSites(page)[0]).includes(WASHING));
  }
});
// BH-074
test("an action of the guide that returned ok keeps the page's hand-over away, also on a flat Lindenhof Homes lets", KIT, async (t) => {
  for (const [question, act] of [
    [WASHING, call("website_show_on_map", { flat: "kreuzberg", property: "kitas" })],
    [BIKE, call("website_show_on_map", { flat: "kreuzberg", property: "night" })],
    [WASHING, call("website_set_demand", { demand: "quiet", weight: 1 })],
    [WASHING, call("website_note_reply", { flat: "kreuzberg", fact: "pets", reply: "Ja, Haustiere sind erlaubt." })],
  ]) {
    const page = await flat(t, { asks: [act, ALONE], sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    // A note asks for the visitor's yes first.
    const yes = page.dialogs()[0]?.querySelectorAll("button").find((b) => /^Note /.test(b.textContent));
    if (yes) {
      yes.click();
      await soon(200);
      await page.settle();
    }
    assert.ok(page.over(), question);
    assert.match(page.given().join("\n"), /"ok":true/, `premise: ${act.tool} returned ok`);
    assert.equal(toSites(page).length, 0, `${question} ${act.tool} ${page.given()}`);
  }
});

// The card a note asks for keeps the hand-over away too, and the guide has no website_rent_note of its own: so the rule on
// ACTIONS_DONE is checked on the guide's step alone, with no card.
// BH-074
test("a note of a reply or of the rent that returned ok is by itself no reason to hand over", async () => {
  const state = open(createState(), "kreuzberg");
  const tools = ["website_get_comparison", "other_sites"].map((name) => ({ function: { name } }));
  const llm = turnLlm({ chat: async () => ({ content: ALONE, toolCalls: [] }) });
  const step = async (name, result) => {
    const messages = [{ role: "user", content: WASHING },
      { role: "assistant", content: "", tool_calls: [{ id: "a", type: "function", function: { name, arguments: "{}" } }] },
      { role: "tool", tool_call_id: "a", content: JSON.stringify({ status: "succeeded", result }) }];
    beginTurn(WASHING, state.at);
    return (await llm.chat({ tools, messages })).toolCalls.map((one) => one.function.name);
  };
  connect({ get: () => state });
  try {
    for (const name of ["website_note_reply", "website_rent_note"]) {
      assert.deepEqual(await step(name, { ok: true }), [], name);
      assert.deepEqual(await step(name, { ok: false }), ["other_sites"], `premise: ${name} that failed`);
    }
  } finally {
    endTurn();
    connect(null);
  }
});

// BH-031
test("where the page hands over and other_sites calls no partner, none of its words are shown after the guide's answer", KIT, async (t) => {
  const page = await flat(t, { asks: [ALONE], sites: [VIETNAM_DESK] });
  await page.ask(VIETNAM);
  assert.ok(page.over());
  assert.equal(page.cards.length, 0, page.said());
  const text = page.said();
  assert.ok(text.includes("The listing does not say."), text);
  assert.doesNotMatch(text, /citizenship|occupation/, text);
});
// BH-012, BH-031
test("in the page's hand-over that calls a partner, the closing words of other_sites are not shown", KIT, async (t) => {
  const closing = "CLOSING-WORDS-OF-OTHER-SITES";
  for (const answer of ["allow", "decline"]) {
    const page = await flat(t, { asks: [ALONE], sites: [call(LINDENHOF.tool, { request: WASHING }), closing] });
    await page.ask(WASHING);
    assert.equal(page.cards.length, 1, page.said());
    await page.answerCard(answer);
    await soon(200);
    assert.ok(page.over(), answer);
    assert.ok(toSites(page).length >= 2, `premise, ${answer}: other_sites wrote its closing reply`);
    assert.ok(page.said().includes("The listing does not say."), page.said());
    assert.doesNotMatch(page.said(), new RegExp(closing), answer);
  }
});

// BH-031
test("an empty reply of other_sites adds nothing to the guide's answer", KIT, async (t) => {
  const page = await flat(t, { asks: [ALONE], sites: [""] });
  await page.ask("Could you please?");
  assert.ok(page.over());
  assert.equal(toSites(page).length, 1);
  assert.equal(page.answer().split("The listing does not say.").length, 2, page.said());
  assert.doesNotMatch(page.said(), /No partner fits|no answer of its own/i);
});

// ---- the page's own hand-over that cannot run ----
/** From here on the relay refuses the calls that `of` picks. */
function refusing(of, status) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) =>
    String(url).endsWith("/chat/completions") && of(JSON.parse(options.body)) ? new Response("The limit for today is used up.", { status }) : real(url, options);
}
const ofSites = (body) => body.tools?.some((one) => one.function.name === LINDENHOF.tool);
const ofPartner = (body) => /STAND-IN/.test(body.messages[0]?.content);
const COULD_NOT = /This page: The partner['’]s site could not (?:be asked|answer): [^.]+\./;
for (const [what, of, status] of [
  ["other_sites meets the daily limit", ofSites, 429],
  ["other_sites meets a time limit", ofSites, 504],
  ["other_sites meets a failing relay", ofSites, 500],
  ["the partner's agent meets the daily limit", ofPartner, 429],
]) {
  // BH-031, BH-080
  test(`the guide's answer stays and the page says why, where ${what}`, KIT, async (t) => {
    const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE) });
    refusing(of, status);
    await page.ask(BIKE);
    if (page.cards.length) await page.answerCard("allow");
    await soon(200);
    assert.ok(page.over());
    assert.ok(page.said().includes("No information about a bike room was found in the listing."), page.said());
    assert.doesNotMatch(page.said(), /gave no answer of its own/);
    if (of === ofPartner) {
      // The reason stands once, in the exchange block, with the company's name.
      assert.ok(page.said().includes(`${LINDENHOF.name} could not answer this question: the free AI model's daily limit is used up.`), page.said());
      assert.doesNotMatch(page.said(), COULD_NOT);
      assert.equal(page.said().split("daily limit is used up").length, 2, page.said());
      return;
    }
    assert.match(page.said(), COULD_NOT);
    if (status === 429) assert.match(page.said().match(COULD_NOT)[0], /limit/);
  });
}
// BH-031
test("the guide's answer stays and the page says why, where the partner's site is down", KIT, async (t) => {
  const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE), down: LINDENHOF.origin });
  await page.ask(BIKE);
  await page.answerCard("allow");
  assert.ok(page.over());
  assert.ok(page.said().includes("No information about a bike room was found in the listing."), page.said());
  assert.match(page.said(), new RegExp(`${LINDENHOF.name} could not (?:be reached|answer)`));
  assert.doesNotMatch(page.said(), /gave no answer of its own/);
});

// The calls of other_sites after its first: it has a tool result already.
const laterOfSites = (body) => body.messages.some((one) => one.role === "tool") && body.messages.some((one) => /You ask two other sites/.test(one.content));
for (const [what, answer] of [["the partner answered", "allow"], ["the visitor declined the card", "decline"]]) {
  // BH-014, BH-031
  test(`no line says that a partner's site could not answer or be asked, where ${what} and the next call of other_sites meets the limit`, KIT, async (t) => {
    const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE), words: "Yes, in the yard." });
    let refused = 0;
    refusing((body) => laterOfSites(body) && ++refused, 429);
    await page.ask(BIKE);
    await page.answerCard(answer);
    await soon(200);
    assert.ok(page.over());
    assert.ok(refused, "premise: that call was refused");
    assert.doesNotMatch(page.said(), COULD_NOT);
    assert.doesNotMatch(page.said(), /daily limit/);
  });
}

// BH-074
test("a flat its company said is not theirs: no card, no request and no offer of that company on the page's hand-over", KIT, async (t) => {
  const page = await flat(t, { asks: [ALONE], sites: passOn(LINDENHOF, WASHING) });
  const state = page.state();
  await page.update({ ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, company: { ...f.company, name: LINDENHOF.name, knows: false } } : f)) });
  await page.ask(WASHING);
  assert.ok(page.over(), page.said());
  assert.equal(page.cards.length, 0, page.said());
  assert.deepEqual(page.contacted(LINDENHOF), []);
  assert.equal(toSites(page)[0].tools.includes(LINDENHOF.tool), false, `${toSites(page)[0].tools}`);
});

// The guide answers in the last of its steps: the page's hand-over takes one more, and the runtime throws.
// BH-031
test("where the page's hand-over ends in an error of the turn, the guide's answer is still shown", KIT, async (t) => {
  const reads = Array(JSON.parse(read("flatwing.network.json")).max_steps - 1).fill(call("website_get_comparison"));
  const page = await flat(t, { asks: [...reads, BIKE_SAID], sites: [""] });
  await page.ask(BIKE);
  await soon(200);
  assert.ok(page.over());
  assert.equal(toSites(page).length, 1, "premise: the page handed over");
  assert.ok(page.said().includes("No information about a bike room was found in the listing."), page.said());
  assert.doesNotMatch(page.said(), /gave no answer/);
});

// ---- registering in German ----
// BH-074
test("a registration question in German is handed over", KIT, async (t) => {
  for (const question of ["Kann ich meine Wohnung online anmelden?", "Wie melde ich meinen Wohnsitz an?", "Brauche ich für die Anmeldung beim Bürgeramt einen Termin?", "Wann muss ich mich ummelden?", "Und die Anmeldung?"]) {
    const page = await flat(t, { asks: ["Das weiß ich nicht."], sites: passOn(ANKOMMEN, question) }, "marzahn");
    await page.ask(question);
    assert.equal(page.cards.length, 1, question);
  }
});

// ---- the instructions ----
const agents = () => JSON.parse(read("flatwing.network.json")).tools;
const hoconInstructions = () => [...read("flatwing.hocon").matchAll(/"""([^]*?)"""/g)].map((one) => one[1]);
// BH-078
test("every bullet of the instructions starts on its own line", () => {
  const texts = [...agents().map((a) => a.instructions ?? ""), ...hoconInstructions()];
  assert.ok(texts.some((text) => text.includes("\n- ")), "premise");
  for (const text of texts) assert.doesNotMatch(text, /[.!?:;)"”]- \S/);
});
// The write tool stays as it is and is not advertised: no text given to the model names it.
test("no instruction, description or tool result names website_write_message", () => {
  for (const a of agents()) assert.doesNotMatch(`${a.instructions ?? ""} ${a.function?.description ?? ""}`, /website_write_message/);
  for (const text of hoconInstructions()) assert.doesNotMatch(text, /website_write_message/);
  assert.doesNotMatch(read("agents/site-actions.js"), /website_write_message/);
});

// ---- repair round 4: what the checker of 28 December found ----
// BH-074
test("a question after a greeting is handed over", KIT, async (t) => {
  for (const question of ["Hello, is there a cellar?", "Hi there, can you tell me if there is a balcony?", "Guten Tag, gibt es heute noch eine Badewanne?"]) {
    const page = await flat(t, { asks: [ALONE], sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.equal(page.cards.length, 1, question);
  }
});

// The runtime's own words where a message's time is up (runtime/runner.js, OUT_OF_TIME).
// BH-031
test("where the message's deadline stops the page's hand-over, the page gives the time limit as the reason", KIT, async (t) => {
  const { OUT_OF_TIME } = await import("../runtime/runner.js");
  for (const of of [ofSites, ofPartner]) {
    const page = await flat(t, { asks: [BIKE_SAID], sites: passOn(LINDENHOF, BIKE) });
    const real = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).endsWith("/chat/completions") && of(JSON.parse(options.body))) throw new Error(OUT_OF_TIME);
      return real(url, options);
    };
    await page.ask(BIKE);
    if (page.cards.length) await page.answerCard("allow");
    await soon(200);
    assert.ok(page.over());
    assert.match(page.said(), of === ofPartner ? /Lindenhof Homes could not answer this question: the AI model did not answer in time\./ : /This page: The partner['’]s site could not (?:be asked|answer): the AI model did not answer in time\./);
  }
});

// BH-074
test("SPEC.md states the limits of the page's own hand-over as the code has them", () => {
  const spec = read("../../SPEC.md");
  assert.doesNotMatch(spec, /A greeting or a statement is never handed over|leaves greetings out|German .anmelden. counts/);
  assert.match(spec, /by one trigger, on any flat: the text holds a question mark/);
  assert.match(spec, /the guide did not call it and none of its actions returned ok/);
  assert.match(spec, /No list of words decides it/);
  assert.match(spec, /only on a flat that company lets/);
});

// ---- repair round 5: what the checker of 28 December found ----
// BH-074
test("a question after a greeting with the site's name, or about the house, is handed over", KIT, async (t) => {
  for (const question of ["Hello Flatwing, is there a cellar?", "Hi, can you help me find out whether there is a balcony?", "Hallo, bist du sicher, dass es einen Aufzug gibt?", "Is it an old building?", "Good evening, who lives next door?"]) {
    const page = await flat(t, { asks: [ALONE], sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.equal(page.cards.length, 1, question);
  }
});

// BH-074
test("the common questions on registering an address are handed over", KIT, async (t) => {
  for (const question of ["How do I register at the Bürgeramt?", "Where do I do my Anmeldung?", "Do I need to register my flat?", "How do I register my Wohnung?", "Where can I register my new apartment?", "Do I have to go to the Bürgeramt to register?", "Is an appointment needed for flat registration?", "How does the Anmeldung work?", "Can I do the Anmeldung for my flat online?"]) {
    const page = await flat(t, { asks: ["I do not know."], sites: passOn(ANKOMMEN, question) }, "marzahn");
    await page.ask(question);
    assert.equal(page.cards.length, 1, question);
  }
});

// ---- repair round 6: the lead's ruling of 04:00: no list of words decides, other_sites does ----
const NOBODY = ""; // other_sites is told to answer with nothing where no partner fits
const PARTNER_LINE = /partner(?:['’]s)? (?:site|network)/i;

// BH-014, BH-074
test("any question with no line and no topic of the page goes to other_sites, on any flat; nobody called means no card and no added line", KIT, async (t) => {
  for (const [question, id] of [
    ["Could you please?", "kreuzberg"],
    ["Kannst du bitte?", "marzahn"],
    ["How does this work?", "kreuzberg"],
    ["How are you?", "marzahn"],
    ["Wo bekomme ich eine Aufenthaltsbescheinigung?", "kreuzberg"],
    ["How does this work?", null],
  ]) {
    const page = id ? await flat(t, { asks: [ALONE], sites: [NOBODY] }, id) : await visit(t, { asks: [ALONE], sites: [NOBODY] });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 1, question);
    assert.ok(userOf(toSites(page)[0]).includes(question), question);
    assert.equal(page.cards.length, 0, question);
    assert.ok(page.said().includes("The listing does not say."), page.said());
    assert.doesNotMatch(page.said(), PARTNER_LINE, question);
  }
});

// BH-014, BH-074
test("registering an address in any words reaches the registration guide, on any flat, with a card first", KIT, async (t) => {
  for (const [question, id] of [
    ["Where do I get my residence confirmation at the Buergeramt?", "marzahn"],
    ["Anmeldung meiner Wohnung: wie geht das?", "kreuzberg"],
    ["How can I tell the city that I live here now?", "marzahn"],
    ["Where do I get my residence confirmation?", null],
  ]) {
    const script = { asks: [ALONE], sites: passOn(ANKOMMEN, question), words: "Book a slot." };
    const page = id ? await flat(t, script, id) : await visit(t, script);
    await page.ask(question);
    assert.equal(page.cards.length, 1, page.said());
    assert.deepEqual(contacted(page), [], "nothing before the yes");
    await page.answerCard("allow");
    assert.ok(page.said().includes("Book a slot."), page.said());
    assert.ok(page.said().includes("The listing does not say."), page.said());
  }
});

// BH-074
test("without a question mark, or where an action of the guide returned ok, the page starts nothing", KIT, async (t) => {
  for (const [question, asks] of [
    ["Tell me how to register my address.", [ALONE]],
    ["Please find out about a washing machine", [ALONE]],
    [WASHING, [call("website_show_on_map", { flat: "kreuzberg", property: "kitas" }), ALONE]],
  ]) {
    const page = await flat(t, { asks, sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 0, `${question} ${JSON.stringify(page.given())}`);
    assert.equal(page.cards.length, 0, question);
  }
});

// BH-014
test("other_sites is offered Lindenhof Homes only on a flat that company lets", KIT, async (t) => {
  for (const [id, offered] of [["kreuzberg", true], ["marzahn", false]]) {
    for (const asks of [[ALONE], [call("other_sites", { request: WASHING }), ALONE]]) {
      const page = await flat(t, { asks, sites: [NOBODY] }, id);
      await page.ask(WASHING);
      const [one] = toSites(page);
      assert.ok(one, id);
      assert.equal(one.tools.includes(LINDENHOF.tool), offered, `${id}: ${one.tools}`);
      assert.ok(one.tools.includes(ANKOMMEN.tool), id);
    }
  }
});

// BH-074
test("other_sites is told when to call which partner, what to ask where a fact is missing and to say nothing where none fits", () => {
  const texts = [agents().find((a) => a.name === "other_sites").instructions, hoconInstructions().find((text) => text.includes("You ask two other sites"))];
  for (const text of texts) assert.match(text, /where neither fits, call nothing and answer with nothing at all\. Where one fits and a fact it needs is missing, call nothing and ask for that fact in one sentence\./i);
});

// ---- repair round 7: what the checker of 28 December found ----
const NOT_ASKED = /This page:\s*The partner['’]s site could not be asked\b[^.]*\.[^.]*did not answer/i;
const press = async (page, words) => {
  assert.equal(page.dialogs().length, 1, `the page's own card: ${page.said()}`);
  page.dialogs()[0].querySelectorAll("button").find((button) => button.textContent === words).click();
  await soon();
  await page.settle();
};
const GUIDE_CALL = [call("website_ask_registration_guide", { group: "non_eu", activity: "employee" }), "The guide could not be read."];
const HANDS_OVER = [call("other_sites", { request: VIETNAM }), ALONE];

// BH-014, BH-031
test("where the registration guide's site does not answer after the yes, the page says so under the guide's answer", KIT, async (t) => {
  for (const [question, id, asks] of [
    [VIETNAM, "kreuzberg", [ALONE]],
    ["Wie melde ich meine Wohnung an?", "marzahn", [ALONE]],
    ["How can I tell the city that I live here now?", null, [ALONE]],
    [VIETNAM, "kreuzberg", HANDS_OVER],
  ]) {
    const script = { asks, sites: GUIDE_CALL, down: ANKOMMEN.origin };
    const page = id ? await flat(t, script, id) : await visit(t, script);
    await page.ask(question);
    await press(page, "Send it");
    assert.ok(page.over(), question);
    assert.ok(contacted(page).length, "premise: the guide's site was contacted");
    assert.match(page.said(), NOT_ASKED, question);
    assert.equal(times(page.said(), "could not be asked"), 1, page.said());
    assert.ok(page.said().includes("The listing does not say."), page.said());
  }
});

// BH-014
test("after a no on the page's own card for the guide, no line says that its site could not be asked", KIT, async (t) => {
  const page = await flat(t, { asks: [ALONE], sites: GUIDE_CALL, down: ANKOMMEN.origin });
  await page.ask(VIETNAM);
  await press(page, "Do not send");
  assert.ok(page.over());
  assert.deepEqual(contacted(page), []);
  assert.doesNotMatch(page.said(), /could not be asked/);
});

// BH-074
test("subletting and other words the page has no line for are handed over, in German and English", KIT, async (t) => {
  for (const question of ["Is Untermiete allowed?", "Ist Untermiete erlaubt?", "Can I register my address if I live in Untermiete?", "Gibt es eine Staffelmiete?", "Is subletting allowed?"]) {
    const page = await flat(t, { asks: [ALONE], sites: [NOBODY] });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 1, question);
  }
});

// BH-074
test("SPEC.md states which questions the page's ranking and pay words keep from the hand-over", () => {
  const spec = read("../../SPEC.md");
  assert.match(spec, /On All flats[^.]*"Which documents do I need to register my address\?"[^.]*not handed over/i);
  assert.match(spec, /"Do I need to pay to register my address\?"/);
});

// ---- repair round 8: a question on a stop or on its noise is not answered with the way to the centre ----
const WAY = /Way to the centre:/;
const NIGHT_LINE = /This page:\s*Night noise/;
// BH-074
test("a question on a stop gets the page's stops line with metres, lines, source and date, and no way to the centre", KIT, async (t) => {
  for (const [question, id, line] of [
    ["Where is the nearest U-Bahn station?", "kreuzberg", /This page:\s*Nearest U-Bahn stop: Kottbusser Tor, 311 m \([^)]*U1, U3, U8[^)]*\)[^\n]*\(VBB timetable, 2026-12-25\)/],
    ["How far is the tram stop?", "marzahn", /This page:\s*Nearest tram stop: Marzahn, Tram Bus Marzahner Promenade, 176 m/],
    ["Gibt es eine S-Bahn in der Nähe?", "marzahn", /This page:\s*Nearest S-Bahn stop: Marzahn, 273 m \([^)]*\)/],
    ["Is there a bus?", "kreuzberg", /This page:\s*Nearest bus stop: Adalbertstr\.\/Oranienstr\., 114 m/],
    ["How is the public transport here?", "kreuzberg", /This page:\s*Nearest stop: Adalbertstr\.\/Oranienstr\., 114 m/],
    ["Is there a tram stop close by?", "kreuzberg", /This page:\s*No tram stop is among the nearest stops this page has\./],
    ["Is it quiet and near the U-Bahn?", "kreuzberg", /Nearest U-Bahn stop: Kottbusser Tor/],
  ]) {
    const page = await flat(t, { asks: [ALONE], sites: passOn(LINDENHOF, question) }, id);
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.equal(toSites(page).length, 0, question);
    assert.match(page.said(), line, question);
    assert.doesNotMatch(page.said(), WAY, question);
  }
});

// BH-074
test("a noise question that names a tram or a bus stays on the night line, with no stop and no way line", KIT, async (t) => {
  for (const question of ["Can I hear the tram from the bedroom?", "Is the tram loud at night?", "Hört man die S-Bahn im Schlafzimmer?", "Does the bus disturb sleep?"]) {
    const page = await flat(t, { asks: [ALONE], sites: passOn(LINDENHOF, question) });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.match(page.said(), NIGHT_LINE, question);
    assert.doesNotMatch(page.said(), /Way to the centre:|Nearest [\w-]* ?stop/, question);
  }
});

// BH-074
test("a school bus is asked of the school line, not of the stops or the way", KIT, async (t) => {
  for (const question of ["Is there a school bus?", "Gibt es einen Schulbus?"]) {
    const page = await flat(t, { asks: [ALONE], sites: [NOBODY] });
    await page.ask(question);
    assert.ok(page.over(), question);
    assert.doesNotMatch(page.said(), /Way to the centre:|Nearest [\w-]* ?stop/, question);
  }
});

// ---- review round 4 of pull request 52: what other_sites says where it calls nobody ----
const YARD = "The house rules of the company name a room in the yard.";
const AS_TEXT = `<tool_call>${JSON.stringify({ name: LINDENHOF.tool, arguments: { request: BIKE } })}</tool_call>`;
// F1, second live test of 28 December 2026: where other_sites calls nobody, none of its words are shown.
for (const [what, reply] of [
  ["an envelope of the kit", JSON.stringify({ Name: "other_sites", Mode: "Fulfill", Response: YARD })],
  ["a tool call written as text", AS_TEXT],
  ["plain words", YARD],
]) {
  // BH-014
  test(`other_sites calls nobody and replies with ${what}: the guide's answer stands alone`, KIT, async (t) => {
    const page = await flat(t, { asks: [BIKE_SAID], sites: [reply] });
    await page.ask(BIKE);
    assert.ok(page.over());
    assert.equal(toSites(page).length, 1, "the page asked other_sites once");
    const got = page.said();
    assert.equal(times(got, "No information about a bike room was found in the listing."), 1, got);
    assert.doesNotMatch(got, /house rules|[{}]|tool_call|"arguments"|lindenhof_homes|"Mode"/, got);
  });
}
