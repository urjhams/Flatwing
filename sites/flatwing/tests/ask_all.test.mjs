// One question for all flats, sorted by door (SPEC section 3, "One sentence, every door"), slice CO-06.
//
// await askAll(flats, fact, context) -> { cards, answers, messages, notes }
//   flats    [{ id, ref, rent, facts }]
//   context  as for climb() in ladder.js, with listings: { [flatId]: the pasted text } instead of listing,
//            demands (the weights) and limits (the budget) as they are now, and consent:
//            absent while no card was answered, else the list of the cards the visitor agreed to
//            (the objects from cards; [] when the visitor declined)
//   cards    one consent card per partner still to be asked: { domain, name, refs, sentence }
//   answers  one per flat that has an answer: { flat, value, source, by, date, label? }, ready for settle()
//   messages the ids of the flats for which the message is the way
//   notes    plain sentences for the visitor
// What leaves for a partner is context.ask({ domain, refs, sentence }), as in climb().
import test from "node:test";
import assert from "node:assert/strict";
import { askAll } from "../js/ask_all.js";
import { settle } from "../js/settle.js";

const owner = (name, domain, agent = true) => ({ name, domain, source: "demo company", date: "2026-12-23", agent, demo: true });
const OWNERS = [owner("Lindenhof Homes", "lindenhof.example"), owner("Ahorn Wohnen", "ahorn.example"), owner("Birken Haus", "birken.example", false)];
const flat = (id, ref, facts = {}) => ({ id, ref, rent: 1080, facts, open: [] });
// Three flats, two owners: Lindenhof has two of them, Ms Weber is private.
const FLATS = [flat("kreuzberg", "WS-101"), flat("karlshorst", "WS-102"), flat("marzahn", "WS-103")];
const LISTINGS = {
  kreuzberg: "2 Zimmer, 72 m2. Vermietung durch Lindenhof Homes.",
  karlshorst: "2 Zimmer Karlshorst. Anbieter: Lindenhof Homes.",
  marzahn: "2 Zimmer in Marzahn, privat von Frau Weber.",
};
const unit = (ref, pets = "yes") => ({ ref, known: true, pets, as_of: "2026-12-20" });
const context = (more = {}) => ({ owners: OWNERS, listings: LISTINGS, demands: { quiet: 3, child: 2 }, limits: { rent: 1234 }, today: "2026-12-23", ...more });

/** A stand-in for all partners that keeps every request. */
function partners(reply = (request) => request.refs.map((ref) => unit(ref))) {
  const calls = [];
  return { calls, ask: async (request) => (calls.push(structuredClone(request)), reply(request)) };
}

/** First the cards are shown, then the visitor agrees to all of them. */
async function agreed(flats, more = {}) {
  const { cards } = await askAll(flats, "pets", context(more));
  return { cards, result: await askAll(flats, "pets", context({ ...more, consent: cards })) };
}
const ids = (list) => list.map((x) => x.flat ?? x).sort();

// BH-026
test("before consent there is one card per partner, a message for the flat without an agent, and nothing is sent", async () => {
  const p = partners();
  const r = await askAll(FLATS, "pets", context({ ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.equal(r.cards.length, 1);
  assert.partialDeepStrictEqual(r.cards[0], { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101", "WS-102"] });
  assert.match(r.cards[0].sentence, /WS-101.*WS-102/);
  assert.deepEqual(ids(r.messages), ["marzahn"]);
  assert.deepEqual(r.answers, []);
});

// BH-026
test("after consent each partner gets one call with all its flat numbers, and each flat has an answer or a message", async () => {
  const flats = [...FLATS, flat("pankow", "AW-7"), flat("wedding", "BH-3")];
  const listings = { ...LISTINGS, pankow: "Vermietung durch Ahorn Wohnen.", wedding: "Vermietung durch Birken Haus." };
  const p = partners();
  const { cards, result } = await agreed(flats, { listings, ask: p.ask });
  assert.deepEqual(cards.map((c) => c.domain).sort(), ["ahorn.example", "lindenhof.example"]);
  assert.deepEqual(p.calls.map((c) => [c.domain, c.refs]).sort(), [["ahorn.example", ["AW-7"]], ["lindenhof.example", ["WS-101", "WS-102"]]]);
  for (const call of p.calls) assert.equal(call.sentence, cards.find((c) => c.domain === call.domain).sentence);
  assert.deepEqual(ids(result.answers), ["karlshorst", "kreuzberg", "pankow"]);
  assert.deepEqual(ids(result.messages), ["marzahn", "wedding"]);
  assert.partialDeepStrictEqual(
    result.answers.find((a) => a.flat === "kreuzberg"),
    { value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-20", label: "from the company's own site" },
  );
});

// BH-026
test("an answer goes into settle() as it is, and a flat the company does not know gets the message", async () => {
  const p = partners((request) => request.refs.map((ref) => (ref === "WS-101" ? unit(ref, "no") : { ref, known: false })));
  const { result } = await agreed(FLATS, { ask: p.ask });
  assert.deepEqual(ids(result.answers), ["kreuzberg"]);
  assert.deepEqual(ids(result.messages), ["karlshorst", "marzahn"]);
  const state = settle({ flats: FLATS }, { fact: "pets", ...result.answers[0] });
  assert.partialDeepStrictEqual(state.flats[0].got.pets, { value: "no", source: "site", by: "Lindenhof Homes" });
});

// BH-026
test("a fact that is already known needs no card and no call", async () => {
  const known = { pets: { value: "no", source: "listing", by: "the listing", date: "2026-12-22" } };
  const flats = [flat("kreuzberg", "WS-101", known), FLATS[1]];
  const p = partners();
  const { cards, result } = await agreed(flats, { ask: p.ask });
  assert.deepEqual(cards.map((c) => c.refs), [["WS-102"]]);
  assert.deepEqual(p.calls.map((c) => c.refs), [["WS-102"]]);
  assert.partialDeepStrictEqual(result.answers.find((a) => a.flat === "kreuzberg"), { value: "no", source: "listing" });
});

// BH-031
test("the request that leaves holds the flat numbers and the question, and nothing else", async () => {
  const p = partners();
  await agreed(FLATS, { ask: p.ask });
  assert.equal(p.calls.length, 1);
  const [call] = p.calls;
  assert.deepEqual(Object.keys(call).sort(), ["domain", "refs", "sentence"]);
  assert.deepEqual(call.refs, ["WS-101", "WS-102"]); // not WS-103, which is someone else's
  const sent = JSON.stringify(call);
  assert.doesNotMatch(sent, /WS-103|1234|1080|quiet|child|rent|budget|demand|rank|first|kreuzberg|karlshorst|marzahn|Weber/i);
});

// BH-031
test("a partner gets at most 8 flat numbers in one call, the sentence stays under 140 characters, the other flats get a message", async () => {
  const flats = Array.from({ length: 10 }, (_, i) => flat(`f${i}`, `WS-10${i}`));
  const listings = Object.fromEntries(flats.map((f) => [f.id, "Vermietung durch Lindenhof Homes."]));
  const p = partners();
  const { result } = await agreed(flats, { listings, ask: p.ask });
  assert.equal(p.calls.length, 1);
  assert.ok(p.calls[0].refs.length <= 8, p.calls[0].refs.join(" "));
  assert.ok(p.calls[0].sentence.length < 140, p.calls[0].sentence);
  assert.deepEqual(ids([...result.answers, ...result.messages]), ids(flats.map((f) => f.id)));
});

// BH-026
test("one question makes at most 4 partner calls, the flats behind further doors get a message", async () => {
  const owners = ["Eins", "Zwei", "Drei", "Vier", "Fuenf", "Sechs"].map((n) => owner(`Haus ${n}`, `${n.toLowerCase()}.example`));
  const flats = owners.map((_, i) => flat(`f${i}`, `X-${i}`));
  const listings = Object.fromEntries(flats.map((f, i) => [f.id, `Vermietung durch ${owners[i].name}.`]));
  const p = partners();
  const { cards, result } = await agreed(flats, { owners, listings, ask: p.ask });
  assert.equal(cards.length, 4);
  assert.equal(p.calls.length, 4);
  assert.equal(result.answers.length, 4);
  assert.equal(result.messages.length, 2);
  assert.deepEqual(ids([...result.answers, ...result.messages]), ids(flats.map((f) => f.id)));
});

// BH-015
test("demands that changed while the card was open mean that nothing is sent, and the new card is shown", async () => {
  for (const change of [{ demands: { quiet: 1, sun: 3 } }, { limits: { rent: 900 } }]) {
    const p = partners();
    const { cards } = await askAll(FLATS, "pets", context({ ask: p.ask }));
    const r = await askAll(FLATS, "pets", context({ ...change, consent: cards, ask: p.ask }));
    assert.equal(p.calls.length, 0, JSON.stringify(change));
    assert.deepEqual(r.answers, []);
    assert.deepEqual(r.cards.map((c) => c.domain), ["lindenhof.example"]);
    assert.match(r.notes.join(" "), /Nothing was sent/);
    // Agreeing to the new card sends.
    await askAll(FLATS, "pets", context({ ...change, consent: r.cards, ask: p.ask }));
    assert.equal(p.calls.length, 1, JSON.stringify(change));
  }
});

// BH-014
test("declining sends nothing and says so", async () => {
  const p = partners();
  const r = await askAll(FLATS, "pets", context({ consent: [], ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.deepEqual(r.answers, []);
  assert.match(r.notes.join(" "), /Nothing was sent/);
});

// BH-014
test("a partner whose card was not agreed to is not asked", async () => {
  const flats = [FLATS[0], flat("pankow", "AW-7")];
  const listings = { ...LISTINGS, pankow: "Vermietung durch Ahorn Wohnen." };
  const p = partners();
  const { cards } = await askAll(flats, "pets", context({ listings, ask: p.ask }));
  const r = await askAll(flats, "pets", context({ listings, consent: cards.filter((c) => c.domain === "ahorn.example"), ask: p.ask }));
  assert.deepEqual(p.calls.map((c) => c.domain), ["ahorn.example"]);
  assert.deepEqual(ids(r.answers), ["pankow"]);
});

// BH-013
test("a partner that does not answer in time is named, its flats get the message, the others still answer", { timeout: 5000 }, async () => {
  const flats = [...FLATS, flat("pankow", "AW-7")];
  const listings = { ...LISTINGS, pankow: "Vermietung durch Ahorn Wohnen." };
  const p = partners((request) => (request.domain === "lindenhof.example" ? new Promise(() => {}) : request.refs.map((ref) => unit(ref))));
  const { result } = await agreed(flats, { listings, limit: 20, ask: p.ask });
  assert.equal(p.calls.length, 2);
  assert.deepEqual(ids(result.answers), ["pankow"]);
  assert.deepEqual(ids(result.messages), ["karlshorst", "kreuzberg", "marzahn"]);
  assert.deepEqual(result.notes, ["Lindenhof Homes did not answer. Nothing changed."]);
});
