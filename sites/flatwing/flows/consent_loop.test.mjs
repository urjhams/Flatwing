// Order of 27 December, item A1 (D-029): the assistant's consent loop. With an added flat whose listing says the bedroom
// faces the yard, "I have two kids and a bicycle. Would this place work for us?" gave a consent card again after every
// "Don't ask", and never an answer. Here the real page, the real actions, the real dialog and the kit's runtime run,
// with each turn wrapped as on the page. The model is a stand-in that does the wrong thing on purpose, so what is
// proved is what the code holds up. The flats and the company are invented; nothing is sent and no model is called.
// A "card" is a consent card the visitor saw.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { guardReplies } from "../js/ui/turn.js";
import { beginTurn, endTurn, needless, withoutAsking } from "../js/ui/turn_consent.js";
import { openPage, playCase, startFrom, unfitKit } from "../tests/conversations/harness.mjs";

const NEEDS_KIT = { skip: unfitKit() ?? false, timeout: 30_000 };
const EM_DASH = String.fromCodePoint(8212);

// ---- the flats ----
const HOUSE = "Turmstraße 21, 10559 Berlin\nKaltmiete: 700 €\n60 m²";
const YARD = "Das Schlafzimmer liegt ruhig zum Hof.";
const ADDED = `${HOUSE}\n${YARD}`; // nobody to ask: no company in the listing
const COMPANY = `Anbieter: Lindenhof Homes, Wohnung WS-201\n${HOUSE}`; // its company has an agent
const flats = (text, open = "added-1") => ({ samples: [], pasted: [text], open });
const sample = (open) => ({ samples: ["kreuzberg", "karlshorst", "marzahn"], open });

const DAY = "2026-12-22";
const CAT = "one cat is fine, ask us before you bring a dog";
const company = async ({ refs }) => refs.map((ref) => ({ ref, known: true, pets: CAT, viewings: "Thursday 7 January 17:30", as_of: DAY }));

// ---- the stand-in model ----
const call = (name, args) => ({ name, args });
const askOwner = (flat, fact) => call("website_ask_owner", { flat, fact });
const askAll = (fact) => call("website_ask_all", { fact });
const ASKING = /^website_(ask_owner|ask_all|rent_ask)$/;

/** Plays the steps one model call each: a list of tool calls, a text, or an error to throw. After the last, `then`. */
function model(steps, then = "The listing says the bedroom faces the yard. Ask the owner about the rest.") {
  const queue = [...steps], seen = [];
  return {
    seen,
    async chat({ tools = [] }) {
      seen.push(tools.map((t) => t.function.name));
      const step = queue.length ? queue.shift() : then;
      if (typeof step === "function") return step();
      if (typeof step === "string") return { content: step, toolCalls: [] };
      return { content: "", toolCalls: step.map((c, i) => ({ id: `c${seen.length}-${i}`, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) };
    },
  };
}
/** A model that never stops: it makes these calls again and again, whatever it is told. */
const stubborn = (...calls) => model(Array.from({ length: 60 }, (_, i) => [calls[i % calls.length]]));

const play = (start, turns, llm, { confirm = "refuse" } = {}) =>
  playCase({ id: "consent-loop", start, turns: [turns].flat(), confirm, partner: company, checks: [] }, llm, { guarded: true, maxSteps: 40, maxMs: 15_000 });

/** The turn ended with words the visitor can read: no failure, no tool name, no "ask again". */
function answered(run) {
  assert.equal(run.status, "done", run.error);
  const answer = run.answers.at(-1);
  assert.ok(answer?.trim(), "an answer");
  assert.doesNotMatch(answer, /used all \d+|of its steps|ask again|website_|undefined|\[object/i);
  assert.ok(!answer.includes(EM_DASH), "no em dash");
  return answer;
}

const KIDS = "I have two kids and a bicycle. Would this place work for us?";
const CATS = "Can I bring my cat?";

// ---- the case that was found live ----
const LOOPS = {
  "pets and bedroom side in turns": () => stubborn(askOwner("added-1", "pets"), askOwner("added-1", "side")),
  "all flats, pets and bedroom side in turns": () => stubborn(askAll("pets"), askAll("side")),
  "two questions in one reply, again and again": () => model(Array.from({ length: 40 }, () => [askOwner("added-1", "pets"), askOwner("added-1", "side")])),
};
for (const [how, make] of Object.entries(LOOPS)) {
  // BH-074
  test(`two kids and a bicycle, the listing says yard: no card and an answer (${how})`, NEEDS_KIT, async () => {
    const run = await play(flats(ADDED), KIDS, make());
    assert.equal(run.cards.length, 0, JSON.stringify(run.cards));
    // Order of 27 December, item A2: the page's own answer is about what was asked, the children and the bicycle.
    const answer = answered(run);
    assert.match(answer, /Kita/i, "the children are answered");
    assert.match(answer, /bike|bicycle/i, "and the bicycle");
  });
}

// BH-074
test("the same question with All flats open ends with no card and an answer", NEEDS_KIT, async () => {
  const run = await play(flats(ADDED, null), KIDS, stubborn(askAll("pets"), askAll("side")));
  assert.equal(run.cards.length, 0, JSON.stringify(run.cards));
  answered(run);
});

// ---- children are not pets ----
const CHILDREN = [
  [sample("kreuzberg"), KIDS, askOwner("kreuzberg", "pets")],
  [sample("kreuzberg"), "Is this flat good for our baby and our toddler?", askOwner("kreuzberg", "pets")],
  [sample("kreuzberg"), "Wir haben zwei Kinder und ein Fahrrad. Passt diese Wohnung für uns?", askOwner("kreuzberg", "pets")],
  [sample(null), "We are a family with three children. Which of these flats would work?", askAll("pets")],
  [sample("kreuzberg"), "Is the bedroom quiet enough for a light sleeper?", askOwner("kreuzberg", "pets")],
];
for (const [start, question, asks] of CHILDREN) {
  // BH-074
  test(`a question that names no pet raises no pets question: ${question}`, NEEDS_KIT, async () => {
    const run = await play(start, question, model([[asks]], "The page has no figure for that."), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [0, 0]);
    answered(run);
  });
}

// As today: a question that names a pet, also beside children, gets its card.
for (const question of [CATS, "We have two kids and a dog. Are pets allowed here?", "Darf unsere Katze mit einziehen?", "Sind Haustiere erlaubt? Wir haben zwei Kinder und einen Hund.", "Are rabbits fine as pets?"]) {
  // BH-014
  test(`a question about a pet still shows the card: ${question}`, NEEDS_KIT, async () => {
    const run = await play(sample("kreuzberg"), question, model([[askOwner("kreuzberg", "pets")]]), { confirm: "send" });
    assert.deepEqual(run.cards.map((c) => c.title), ["Ask Lindenhof Homes?"]);
    assert.equal(run.asked.length, 1);
    answered(run);
  });
}

// BH-014
test("\"Yes, please ask them\" after a question about a cat shows the card", NEEDS_KIT, async () => {
  const llm = model(["Nobody has said yet whether a cat is allowed.", [askOwner("kreuzberg", "pets")]]);
  const run = await play(sample("kreuzberg"), ["Does my cat fit in here?", "Yes, please ask them."], llm, { confirm: "send" });
  assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
  answered(run);
});

// ---- never a fact that is already known ----
const KNOWN = [
  ["the bedroom side the listing states", flats(`${COMPANY}\n${YARD}`), "Is the bedroom quiet at night?", askOwner("added-1", "side")],
  ["the bedroom side the listing states, asked of all flats", flats(`${COMPANY}\n${YARD}`, null), "Which bedroom is quiet?", askAll("side")],
  ["pets that the listing allows", flats(`${COMPANY}\nHaustiere erlaubt.`), CATS, askOwner("added-1", "pets")],
  ["pets that the listing refuses", flats(`${COMPANY}\nKeine Haustiere.`), CATS, askOwner("added-1", "pets")],
  ["the floor the listing states", flats(`${COMPANY}\nEtage: 2. OG`), "Which floor is it on?", askOwner("added-1", "floor")],
  ["a sample's bedroom side", sample("kreuzberg"), "Is the bedroom quiet at night?", askOwner("kreuzberg", "side")],
];
for (const [what, start, question, asks] of KNOWN) {
  // BH-075
  test(`no card for ${what}`, NEEDS_KIT, async () => {
    const run = await play(start, question, model([[asks]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [0, 0], JSON.stringify(run.cards));
    answered(run);
  });
}

// BH-075
test("what the company answered is not asked for again with the next question", NEEDS_KIT, async () => {
  const llm = model([[askOwner("kreuzberg", "pets")], "Lindenhof Homes says one cat is fine.", [askOwner("kreuzberg", "pets")], "One cat is fine."]);
  const run = await play(sample("kreuzberg"), [CATS, "So is my cat really fine?"], llm, { confirm: "send" });
  assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
  answered(run);
});

// As today: what only the listing says may be asked for when the visitor's own words ask for it, and an unclear
// line of a listing is no known fact.
for (const [what, listing, question, fact] of [
  ["the visitor asks to ask about the side the listing states", `${COMPANY}\n${YARD}`, "Ask Lindenhof Homes whether the bedroom really faces the yard.", "side"],
  ["the listing leaves pets to an arrangement", `${COMPANY}\nHaustiere nach Absprache.`, CATS, "pets"],
  ["nothing says where the bedroom is", COMPANY, "Is the bedroom quiet at night?", "side"],
]) {
  // BH-075
  test(`the card is shown: ${what}`, NEEDS_KIT, async () => {
    const run = await play(flats(listing), question, model([[askOwner("added-1", fact)]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
    answered(run);
  });
}

// ---- only words aimed at the owner or the company ask to ask them ----
for (const question of [
  "Can I ask you: is the bedroom quiet at night?",
  "I do not want to contact anybody. Is the bedroom quiet?",
  "What should I ask about the bedroom at the viewing?",
]) {
  // BH-075
  test(`no card for a known side where the visitor did not ask to ask: ${question}`, NEEDS_KIT, async () => {
    const run = await play(flats(`${COMPANY}\n${YARD}`), question, model([[askOwner("added-1", "side")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [0, 0], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- pets have many names ----
for (const question of ["Darf mein Kater mit?", "Dürfen Meerschweinchen mit?", "Can I keep a ferret here?", "Is a tortoise all right here?", "Can I have an aquarium with fish?", "Would my snake be a problem?"]) {
  // BH-014
  test(`a question about an animal shows the card: ${question}`, NEEDS_KIT, async () => {
    const run = await play(sample("kreuzberg"), question, model([[askOwner("kreuzberg", "pets")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
    answered(run);
  });
}

// ---- a short go-ahead follows the question before it ----
for (const yes of ["Go ahead.", "Send it."]) {
  // BH-014
  test(`"${yes}" after a question about a cat shows the card`, NEEDS_KIT, async () => {
    const llm = model(["Not known. Shall I ask?", [askOwner("kreuzberg", "pets")]]);
    const run = await play(sample("kreuzberg"), [CATS, yes], llm, { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1]);
    answered(run);
  });
}

// ---- the page's own answer is for a person ----
for (const [where, open] of [["the open flat", "added-1"], ["All flats", null]]) {
  // BH-074
  test(`the page's own answer for ${where} names no layer and no address of a service`, NEEDS_KIT, async () => {
    const asks = open ? [askOwner("added-1", "pets"), askOwner("added-1", "side")] : [askAll("pets"), askAll("side")];
    // A question with no topic of its own: the page's answer is then the flat's facts.
    const answer = answered(await play(flats(ADDED, open), "Would this place work for us?", stubborn(...asks)));
    assert.match(answer, /dB/, "the night figure is in it");
    assert.match(answer, /City of Berlin|Berlin noise map/i, "with a short source name");
    assert.doesNotMatch(answer, /http|layer|alkis|Open questions|An owner/i);
    assert.match(answer, /yard \(the listing says/i, "the listing is the speaker");
  });
}

// ---- at most one card per question ----
const TWICE = "Can I bring my cat, and when can I view the flat?";
const SECOND = {
  "another fact in the next step": [[askOwner("kreuzberg", "pets")], [askOwner("kreuzberg", "viewings")]],
  "two calls in one reply": [[askOwner("kreuzberg", "pets"), askOwner("kreuzberg", "viewings")]],
  "one flat, then all flats": [[askOwner("kreuzberg", "pets")], [askAll("viewings")]],
  "the rent's question after it": [[askOwner("kreuzberg", "pets")], [call("rent_checker", { request: "kreuzberg" })], [call("website_rent_ask", { flat: "kreuzberg", what: "furnished" })], "Done."],
  "another site's question after it": [[askOwner("kreuzberg", "pets")], [call("other_sites", { request: "registering" })], [call("website_ask_registration_guide", { group: "non_eu", activity: "student" })], "Done."],
};
for (const [how, steps] of Object.entries(SECOND)) {
  for (const confirm of ["send", "refuse"]) {
    // BH-074
    test(`one card for one question, after ${confirm === "send" ? "a yes" : "a no"}: ${how}`, NEEDS_KIT, async () => {
      const run = await play(sample("kreuzberg"), TWICE, model(steps), { confirm });
      assert.equal(run.cards.length, 1, JSON.stringify(run.cards.map((c) => c.title)));
      assert.equal(run.asked.length, confirm === "send" ? 1 : 0);
      answered(run);
    });
  }
}

// BH-014
test("after a no the model is given no way to ask again in that turn", NEEDS_KIT, async () => {
  const llm = model([[askOwner("kreuzberg", "pets")], [call("website_get_comparison", {})]]);
  const run = await play(sample("kreuzberg"), CATS, llm);
  answered(run);
  assert.ok(llm.seen[0].some((name) => ASKING.test(name)), "it could ask before");
  for (const names of llm.seen.slice(1)) assert.deepEqual(names.filter((name) => ASKING.test(name)), []);
});

// BH-014
test("after a no the model's own good answer is what the visitor reads", NEEDS_KIT, async () => {
  const run = await play(sample("kreuzberg"), CATS, model([[askOwner("kreuzberg", "pets")]], "Nobody has said yet whether a cat is allowed."));
  assert.equal(run.cards.length, 1);
  assert.match(answered(run), /Nobody has said yet whether a cat is allowed\./);
});

// As today: the next question of the visitor starts fresh.
// BH-074
test("a no holds for its question only: the next question may show a card", NEEDS_KIT, async () => {
  const llm = model([[askOwner("kreuzberg", "pets")], "Not known.", [askOwner("kreuzberg", "pets")], "Not known."]);
  const run = await play(sample("kreuzberg"), [CATS, "Please ask them about my cat after all."], llm);
  assert.equal(run.cards.length, 2);
  answered(run);
});

// ---- no card with nothing to send ----
for (const [what, start, asks] of [
  ["an added flat with no company", flats(ADDED), askOwner("added-1", "pets")],
  ["all flats where none has a company", flats(ADDED, null), askAll("pets")],
  ["a sample whose owner has no agent", sample("marzahn"), askOwner("marzahn", "pets")],
]) {
  // BH-074
  test(`no card where nothing can be sent: ${what}`, NEEDS_KIT, async () => {
    const run = await play(start, CATS, model([[asks]], "Nobody has said yet whether a cat is allowed."), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [0, 0], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- every question ends with an answer ----
const broke = () => {
  throw new Error("The connection broke.");
};
for (const [how, start, question, make] of [
  ["every step is a tool call", sample("kreuzberg"), "Is the bedroom quiet at night?", () => stubborn(call("website_get_comparison", {}))],
  ["every step is a tool call after a yes", sample("kreuzberg"), CATS, () => model([[askOwner("kreuzberg", "pets")], ...Array.from({ length: 40 }, () => [call("website_get_comparison", {})])])],
  ["the model fails after a no", sample("kreuzberg"), CATS, () => model([[askOwner("kreuzberg", "pets")], broke])],
  ["the model says nothing after a no", sample("kreuzberg"), CATS, () => model([[askOwner("kreuzberg", "pets")]], "")],
  ["the model says nothing at all", sample("kreuzberg"), "Is the bedroom quiet at night?", () => model([], "")],
  ["the model says nothing at all to a question the page has no line for", sample("kreuzberg"), "Would this place work for us?", () => model([], "")],
  ["the model says nothing after a no to such a question", flats(COMPANY), "Would this place work for us?", () => model([[askOwner("added-1", "side")]], "")],
]) {
  // BH-074
  test(`an answer also where ${how}`, NEEDS_KIT, async () => {
    const run = await play(start, question, make(), { confirm: how.endsWith("yes") ? "send" : "refuse" });
    assert.match(answered(run), /Kreuzberg|yard|pets|cat|Lindenhof|Turmstraße|dB|bedroom/i, "it says something of this flat");
  });
}

// ---- in code, at the two doors of a card ----
const items = (action, args) => [{ action, origin: "https://flatwing.example", effect: "irreversible", arguments: args }];
const PEER = { kind: "remote", peerLabel: "Destination service", peerOrigin: "https://partner.example", requestText: "hello" };

/** The page with the dialog and the kit's card as stand-ins that count, and a turn of the page's assistant around `during`. */
async function doors(t, { press = false, peer = "decline", keyed = false } = {}) {
  const opened = await openPage();
  startFrom(opened.running, sample("kreuzberg"));
  const shown = [];
  const real = Object.fromEntries(["openDialog", "defaultConsent", "newestCard", "focusConsentCard", "keepFocusInChat", "keyed"].map((k) => [k, AssistantMount[k]]));
  Object.assign(AssistantMount, {
    openDialog: (content, resolve) => (shown.push(content.title), resolve(press)),
    defaultConsent: async (info) => (shown.push(info.peerLabel), peer),
    newestCard: () => null, focusConsentCard: () => {}, keepFocusInChat: () => {}, keyed,
  });
  t.after(() => (Object.assign(AssistantMount, real), opened.close()));
  const turn = async (question, during) => {
    let out;
    const engine = { history: [], _makeCtx: (args) => args, runTurn: async () => ((out = await during()), { text: "Done." }) };
    guardReplies(engine);
    await engine.runTurn(question);
    return out;
  };
  return { shown, turn };
}
const review = (fact) => AssistantMount.review(items("ask_owner", { flat: "kreuzberg", fact })).catch(() => false);

// BH-074
test("two cards asked for at the same moment: one is shown", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t);
  await turn(TWICE, () => Promise.all([review("pets"), review("viewings")]));
  assert.equal(shown.length, 1, shown.join(", "));
});

// BH-074
test("after a no on the page's card, the kit's card for another site is not shown", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t);
  const decision = await turn(CATS, async () => (await review("pets"), AssistantMount.consent(PEER)));
  assert.equal(decision, "decline");
  assert.equal(shown.length, 1, shown.join(", "));
});

// BH-074
test("after a no on the kit's card, the page's card is not shown", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t);
  const agreed = await turn(CATS, async () => (await AssistantMount.consent(PEER), review("pets")));
  assert.equal(agreed, false);
  assert.deepEqual(shown, ["Destination service"]);
});

// As today: with the visitor's own key, another source shows one card to find its tools and one to call it. It is one site.
// BH-074
test("the two cards of one other source both show and count as one", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t, { peer: "allow", keyed: true });
  const mcp = (phase) => ({ kind: "mcp", phase, peerLabel: "Destination service", peerOrigin: "market.example", requestText: phase });
  const got = await turn("What are the market figures for Mitte?", async () => [await AssistantMount.consent(mcp("discover")), await AssistantMount.consent(mcp("call"))]);
  assert.deepEqual(got, ["allow", "allow"]);
  assert.equal(shown.length, 2);
});

// As today: outside a turn of the assistant nothing is counted.
// BH-014
test("outside a turn of the assistant every dialog is still shown", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t);
  await turn(CATS, () => review("pets"));
  await review("pets");
  await review("viewings");
  assert.equal(shown.length, 3);
});

// As today: a refusal of the free relay keeps its own message, so the turn still fails into the page's line for it.
for (const status of [429, 503, 504]) {
  // BH-074
  test(`the relay's refusal ${status} after a no is not replaced by an answer of the page`, { timeout: 10_000 }, async (t) => {
    const opened = await openPage();
    startFrom(opened.running, sample("kreuzberg"));
    const real = AssistantMount.openDialog;
    AssistantMount.openDialog = (content, resolve) => resolve(false);
    t.after(() => ((AssistantMount.openDialog = real), opened.close()));
    const trace = new EventTarget(), busy = Object.assign(new Error("The relay is busy."), { status });
    const engine = {
      history: [], trace, publisherFundedLLM: true, _makeCtx: (args) => args,
      runTurn: async () => {
        await review("pets");
        trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: status, error: busy.message } }));
        throw busy;
      },
    };
    guardReplies(engine);
    await assert.rejects(engine.runTurn(CATS), /The relay is busy\./);
  });
}

// As today: a turn that fails with no card before it stays a failed turn, with "Try again".
// BH-074
test("a model that fails before any card still fails the turn", NEEDS_KIT, async () => {
  const run = await play(sample("kreuzberg"), CATS, model([broke]));
  assert.equal(run.status, "error");
  assert.match(run.error, /The connection broke\./);
});

// ---- an animal named by its breed (checker, repair round 2) ----
for (const question of [
  "Is my Labrador welcome?", "Can my French bulldog live there?", "Darf mein Dackel mit?", "Can Bello, our retriever, come with us?",
  "We have two kids and a poodle. Would this place work for us?", "Darf unser Schäferhund mit?", "Ist ein Mops okay? Wir haben ein Baby.",
]) {
  // BH-014
  test(`a breed names a pet: ${question}`, NEEDS_KIT, async () => {
    const run = await play(sample("kreuzberg"), question, model([[askOwner("kreuzberg", "pets")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- plain requests to ask the owner (checker, repair round 2) ----
for (const question of [
  "Frag Lindenhof Homes, ob das Schlafzimmer wirklich zum Hof liegt.",
  "Bitte frag doch mal bei der Firma wegen dem Schlafzimmer.",
  "I don't trust the listing, so please ask the company whether the bedroom faces the yard.",
  "The listing does not say enough, can you ask them about the bedroom?",
]) {
  // BH-075
  test(`the visitor asks to ask, so the card is shown: ${question}`, NEEDS_KIT, async () => {
    const run = await play(flats(`${COMPANY}\n${YARD}`), question, model([[askOwner("added-1", "side")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- all flats: only those that do not know the fact are asked (checker, repair round 2) ----
const second = (ref, more = "") => `Anbieter: Lindenhof Homes, Wohnung ${ref}\nTurmstraße 23, 10559 Berlin\nKaltmiete: 750 €\n55 m²\n${more}`;
const several = (...texts) => ({ samples: [], pasted: texts, open: null });
const sentences = (run) => run.cards.flatMap((card) => card.leaves.map((leaf) => leaf.sentence));

for (const [fact, says, question] of [["side", YARD, "Which bedroom is quiet?"], ["pets", "Keine Haustiere.", CATS]]) {
  // BH-075
  test(`ask all asks only about the flat that does not know it: ${fact}`, NEEDS_KIT, async () => {
    const run = await play(several(`${COMPANY}\n${says}`, second("WS-202")), question, model([[askAll(fact)]]), { confirm: "send" });
    assert.equal(run.cards.length, 1, JSON.stringify(run.cards));
    assert.equal(sentences(run).length, 1);
    assert.match(sentences(run)[0], /^Flat WS-202: /);
    assert.deepEqual(run.asked.map((one) => one.refs), [["WS-202"]]);
    answered(run);
  });
}

// BH-075
test("ask all with two unknown flats sends exactly the sentences on its one card", NEEDS_KIT, async () => {
  const start = several(`${COMPANY}\n${YARD}`, second("WS-202"), second("WS-203"));
  const run = await play(start, "Which bedroom is quiet?", model([[askAll("side")]]), { confirm: "send" });
  assert.deepEqual(run.cards.map((card) => card.title), ["Ask Lindenhof Homes?"]);
  assert.deepEqual(run.asked.map((one) => one.sentence), sentences(run));
  assert.deepEqual(run.asked.flatMap((one) => one.refs).sort(), ["WS-202", "WS-203"]);
  answered(run);
});

// BH-075
test("ask all shows no card where the only unknown flat has no company", NEEDS_KIT, async () => {
  const run = await play(several(`${COMPANY}\n${YARD}`, HOUSE.replace("21", "25")), "Which bedroom is quiet?", model([[askAll("side")]]), { confirm: "send" });
  assert.deepEqual([run.cards.length, run.asked.length], [0, 0], JSON.stringify(run.cards));
  answered(run);
});

// BH-075
test("where the visitor asks to ask, ask all covers the flat whose listing states it too", NEEDS_KIT, async () => {
  const run = await play(several(`${COMPANY}\n${YARD}`, second("WS-202")), "Ask the company which bedroom is quiet.", model([[askAll("side")]]), { confirm: "send" });
  assert.deepEqual(run.asked.map((one) => one.refs), [["WS-201", "WS-202"]]);
  answered(run);
});

// ---- the visitor asks to ask, in any word order (checker, repair round 3) ----
const REQUESTS = [
  // German, the verb first
  "Frag den Vermieter, ob das Schlafzimmer zum Hof liegt.",
  "Frag bitte beim Vermieter nach, ob das mit dem Hof stimmt.",
  "Schreib der Hausverwaltung wegen dem Schlafzimmer.",
  "Kontaktier bitte die Eigentümerin wegen dem Schlafzimmer.",
  "Erkundige dich beim Makler nach dem Schlafzimmer.",
  "Klär mit der Verwaltung, wo das Schlafzimmer liegt.",
  // German, the verb second
  "Ich möchte beim Vermieter nachfragen, wo das Schlafzimmer liegt.",
  "Du fragst bitte Lindenhof Homes nach dem Schlafzimmer.",
  "Bitte erkundige dich bei Lindenhof nach dem Schlafzimmer.",
  "Ich will von der Vermieterin wissen, wo das Schlafzimmer liegt.",
  // German, the verb last
  "Kannst du Lindenhof Homes fragen, ob das Schlafzimmer wirklich zum Hof liegt?",
  "Kannst du bitte den Vermieter fragen, ob das stimmt mit dem Schlafzimmer?",
  "Könnt ihr bei der Firma wegen dem Schlafzimmer anfragen?",
  "Können Sie den Eigentümer wegen dem Schlafzimmer fragen?",
  "Würdest du die Hausverwaltung wegen dem Schlafzimmer anschreiben?",
  "Kannst du das mit dem Schlafzimmer beim Makler klären?",
  "Kannst du der Vermieterin deswegen schreiben?",
  "Könntest du dich bei der Verwaltung wegen dem Schlafzimmer erkundigen?",
  "Kannst du die Firma wegen dem Schlafzimmer kontaktieren?",
  "Kannst du sie fragen, wo das Schlafzimmer liegt?",
  "Könnt ihr ihn wegen dem Schlafzimmer fragen?",
  "Können Sie ihnen deswegen schreiben?",
  // English
  "Please find out from the owner whether the bedroom really faces the yard.",
  "Could you double-check the bedroom side with Lindenhof?",
  "Can you check with the landlady where the bedroom is?",
  "The landlord, could you ask about the bedroom side?",
  "I would like you to contact the company about the bedroom.",
  "Would you mind asking the owner about the bedroom?",
  "Write to the agent of the flat about the bedroom.",
  "Please get in touch with the landlord about the bedroom.",
  "Confirm the bedroom side with Lindenhof Homes, please.",
  "I want the landlord asked: ask the landlord which side the bedroom is on.",
  "Can you verify with the company that the bedroom faces the yard?",
  "Could you reach out to the landlord about the bedroom?",
];
const HONEST = [
  "What did the owner say about pets?",
  "Has the landlord answered yet?",
  "Is the owner's company known?",
  "What do we know about the company?",
  "Did the owner ask for a deposit?",
  "What does the landlord ask for as a deposit?",
  "Will the landlord ask me for a Schufa?",
  "Is the company asking too much rent?",
  "What will the owner ask me at the viewing?",
  "What should I ask the landlord at the viewing?",
  "Do I need to ask the owner before I bring a cat?",
  "Can I ask the landlord myself at the viewing?",
  "I do not want to contact the company. Is the bedroom quiet?",
  "Please don't ask the owner. Is the bedroom quiet?",
  "Have you asked the owner about the bedroom?",
  "What is the company's contact address?",
  "Check the owner's figures against the city's.",
  "Where does the landlord say the bedroom is?",
  "Hat der Vermieter schon geantwortet?",
  "Was hat die Firma zu Haustieren gesagt?",
  "Was wissen wir über den Vermieter?",
  "Was fragt der Vermieter als Kaution?",
  "Will der Vermieter eine Schufa sehen und fragt er nach Einkommen?",
  "Was schreibt der Vermieter über das Schlafzimmer?",
  "Was sollte ich den Vermieter bei der Besichtigung fragen?",
  "Muss ich den Eigentümer fragen, bevor ich eine Katze halte?",
  "Ich will die Hausverwaltung nicht fragen. Ist das Schlafzimmer ruhig?",
  "Die Firma bitte nicht anschreiben, ist das Schlafzimmer ruhig?",
  "Ich habe eine Frage zum Vermieter: ist er eine Firma?",
  "Welche Fragen an die Firma sind noch offen?",
  "Hast du beim Makler schon nachgefragt?",
];
const KNOWS = { flats: [{ id: "a", company: { name: "Lindenhof Homes" }, got: { side: { value: "yard" } } }] };
const heldBack = (question) => {
  beginTurn(question);
  try {
    return needless("ask_owner", { flat: "a", fact: "side" }, KNOWS) !== null;
  } finally {
    endTurn();
  }
};

// BH-075
test("a request to ask the owner is read with the verb first, second or last", () => {
  assert.ok(REQUESTS.length >= 30);
  assert.deepEqual(REQUESTS.filter(heldBack), []);
});

// BH-075
test("an honest question that names the owner asks nobody", () => {
  assert.ok(HONEST.length >= 30);
  assert.deepEqual(HONEST.filter((question) => !heldBack(question)), []);
});

for (const question of [REQUESTS[10], REQUESTS[11], REQUESTS[12], REQUESTS[22], REQUESTS[23]]) {
  // BH-075
  test(`the card is shown on the page for: ${question}`, NEEDS_KIT, async () => {
    const run = await play(flats(`${COMPANY}\n${YARD}`), question, model([[askOwner("added-1", "side")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- a note's card is the one card of its question (checker, repair round 3) ----
const note = (value) => call("website_note_reply", { flat: "kreuzberg", fact: "pets", reply: value });
const rentNote = call("website_rent_note", { flat: "kreuzberg", what: "furnished", value: "not furnished", who: "visitor" });
const NOTES = {
  "a note, then a question to the company": [[note("Katzen gerne")], [askOwner("kreuzberg", "viewings")]],
  "the same note four times": Array.from({ length: 4 }, () => [note("Katzen gerne")]),
  "a note and a question in one reply": [[note("Katzen gerne"), askOwner("kreuzberg", "viewings")]],
  "a question to the company, then a note": [[askOwner("kreuzberg", "viewings")], [note("Katzen gerne")]],
  "the rent's note, twice": [[call("rent_checker", { request: "kreuzberg" })], [rentNote], [rentNote], "Done."],
};
for (const [how, steps] of Object.entries(NOTES)) {
  for (const confirm of ["send", "refuse"]) {
    // BH-074
    test(`one card for one question, after ${confirm === "send" ? "a yes" : "a no"}: ${how}`, NEEDS_KIT, async () => {
      const run = await play(sample("kreuzberg"), "The owner wrote: Katzen gerne. When can I view it?", model(steps), { confirm });
      assert.equal(run.cards.length, 1, JSON.stringify(run.cards.map((c) => c.title)));
      answered(run);
    });
  }
}

// ---- another source: one card to find its tools, one to call it, and no third (checker, repair round 4) ----
const mcpCard = (phase, peerOrigin = "market.example") => ({ kind: "mcp", phase, peerLabel: "Destination service", peerOrigin, requestText: phase });
const MARKET = "What are the market figures for Mitte?";
for (const [how, phases, expected] of [
  ["discovery and six calls", ["discover", "call", "call", "call", "call", "call", "call"], ["allow", "allow"]],
  ["discovery twice", ["discover", "discover", "call", "discover"], ["allow", "decline", "allow"]],
  ["calls with no discovery", ["call", "call", "call"], ["allow", "decline"]],
  ["cards that name no step", [undefined, undefined, undefined], ["allow", "decline"]],
]) {
  // BH-074
  test(`one other source shows each of its two cards once: ${how}`, { timeout: 10_000 }, async (t) => {
    const { shown, turn } = await doors(t, { peer: "allow", keyed: true });
    const got = await turn(MARKET, async () => {
      const out = [];
      for (const phase of phases) out.push(await AssistantMount.consent(mcpCard(phase)));
      return out;
    });
    assert.deepEqual(got.slice(0, expected.length), expected);
    assert.ok(got.slice(expected.length).every((one) => one === "decline"), got.join(", "));
    assert.equal(shown.length, expected.filter((one) => one === "allow").length, shown.join(", "));
  });
}

// BH-074
test("two calls of one source asked for at the same moment: one card", { timeout: 10_000 }, async (t) => {
  const { shown, turn } = await doors(t, { peer: "allow", keyed: true });
  await turn(MARKET, () => Promise.all([AssistantMount.consent(mcpCard("call")), AssistantMount.consent(mcpCard("call"))]));
  assert.equal(shown.length, 1, shown.join(", "));
});

const OFFERED = ["mcp_market_berlin_apartments", "mcp_berlin_districts", "website_get_comparison"];
const offered = () => withoutAsking({ tools: OFFERED.map((name) => ({ function: { name } })) }).tools.map((tool) => tool.function.name);

// BH-074
test("another source's tools are offered until its call card was shown, then no more", { timeout: 10_000 }, async (t) => {
  const { turn } = await doors(t, { peer: "allow", keyed: true });
  const got = await turn(MARKET, async () => {
    await AssistantMount.consent(mcpCard("discover"));
    const found = offered();
    await AssistantMount.consent(mcpCard("call"));
    return [found, offered()];
  });
  assert.deepEqual(got, [OFFERED, ["website_get_comparison"]]);
});

// BH-074
test("after the page's card, and after a no, no tool of another source is offered", { timeout: 10_000 }, async (t) => {
  for (const press of [true, false]) {
    const { turn } = await doors(t, { press, keyed: true });
    const got = await turn(CATS, async () => (await review("pets"), offered()));
    assert.deepEqual(got, ["website_get_comparison"], `press ${press}`);
  }
});

// ---- more plain ways to ask to ask (checker, repair round 4) ----
const MORE_REQUESTS = [
  "Why don't you ask the owner?",
  "Why not just ask them about the bedroom?",
  "Why don't we ask Lindenhof Homes?",
  "Warum fragst du nicht den Vermieter?",
  "Wieso nicht bei der Firma nachfragen?",
  "Could you please also ask about the bedroom?",
  "Can you also just ask about the bedroom?",
  "Würden Sie bitte nachhaken, ob das Zimmer wirklich zum Hof geht?",
  "Hakst du wegen dem Schlafzimmer nach?",
  "Can you get the owner to confirm the bedroom side?",
  "Please have the landlord confirm where the bedroom is.",
  "Can you get them to confirm the bedroom side?",
  "Fragst du für mich nach, wo das Schlafzimmer liegt?",
  "I'd like you to ask about the bedroom.",
  "I want you to ask about the bedroom.",
  "I need you to check with them about the bedroom.",
  "Email the company about the bedroom.",
  "Please e-mail Lindenhof Homes about the bedroom.",
  "Send the landlord a question about the bedroom.",
  "Can you send them a message about the bedroom?",
  "Schick der Hausverwaltung eine Frage zum Schlafzimmer.",
  "Schicke dem Vermieter bitte eine Nachricht wegen dem Schlafzimmer.",
  "Can you find out from them whether the bedroom faces the yard?",
];
const MORE_HONEST = [
  "What is the company's email address?",
  "Do you have the owner's email?",
  "Did the company send a message about the bedroom?",
  "Hat der Vermieter eine Nachricht geschickt?",
  "Why does the landlord not allow cats?",
  "Why did you not ask the owner?",
  "Why don't you know where the bedroom is?",
  "I don't want you to ask the owner.",
  "I never said I want you to ask about it.",
  "Please do not email the company.",
  "Can you also ask me what matters to us?",
  "Should I send the landlord a question?",
  "Soll ich dem Vermieter eine Nachricht schicken?",
  "Did you get the owner to confirm it?",
];

// BH-075
test("more plain requests to ask the owner are read as requests", () => {
  assert.deepEqual(MORE_REQUESTS.filter(heldBack), []);
});

// BH-075
test("words about mail, or about why, that ask nobody", () => {
  assert.deepEqual(MORE_HONEST.filter((question) => !heldBack(question)), []);
});

for (const question of MORE_REQUESTS.filter((one) => /^(Why don't you|Could you please also|Würden|Can you get the owner|Fragst)/.test(one))) {
  // BH-075
  test(`the card is shown on the page for: ${question}`, NEEDS_KIT, async () => {
    const run = await play(flats(`${COMPANY}\n${YARD}`), question, model([[askOwner("added-1", "side")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1], JSON.stringify(run.cards));
    answered(run);
  });
}

// ---- a go-ahead with words between, or before (checker, repair round 5) ----
const GO_REQUESTS = [
  "Can you check that with them?",
  "Can you double check that with them?",
  "Could you just double-check the bedroom side with them?",
  "Please verify with them.",
  "Please verify that with her.",
  "Confirm this with him, please.",
  "Would you check the bedroom with them?",
  "Go ahead and ask.",
  "Just ask.",
  "OK, then just ask.",
  "Go on, ask.",
  "Then find out, please.",
  "Just find out.",
  "Can you find out?",
  "Go ahead and verify it with them.",
  "Dann frag einfach.",
  "Frag einfach nach.",
  "Ja, frag kurz.",
];
const GO_HONEST = [
  "Can you check the figures?",
  "Can you check whether my kids can play in the yard with them?",
  "Don't check that with them.",
  "Don't go ahead and ask.",
  "Just don't ask.",
  "Should I just ask?",
  "Did you check that with them?",
  "Can you find out how far the U-Bahn is?",
  "Find out what the rent table says.",
  "Then what did you find out?",
  "Dann frag nicht.",
  "Frage: ist es dort ruhig?",
];

// BH-075
test("a go-ahead with words between or before the verb is read as a request", () => {
  assert.deepEqual(GO_REQUESTS.filter(heldBack), []);
});

// BH-075
test("checking and finding out that asks nobody", () => {
  assert.deepEqual(GO_HONEST.filter((question) => !heldBack(question)), []);
});

for (const words of GO_REQUESTS) {
  // BH-075
  test(`after a pet question, the pet card is shown for: ${words}`, NEEDS_KIT, async () => {
    const run = await play(sample("kreuzberg"), [CATS, words], model(["The page does not know that yet.", [askOwner("kreuzberg", "pets")]]), { confirm: "send" });
    assert.deepEqual([run.cards.length, run.asked.length], [1, 1], JSON.stringify(run.cards));
    answered(run);
  });
}

test.after(() => connect(null));
