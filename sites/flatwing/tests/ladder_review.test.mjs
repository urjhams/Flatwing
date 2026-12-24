// Review findings on the ladder (slice CO-01). Added to ladder.test.mjs, which stays as it was.
// climb() may also return company { name, onList, knows: false, date } (the shape answerSigns in fit_city.js reads)
// and noAnswer, the sentence that names a partner who did not answer. context.limit is that time limit in ms,
// context.today the date an answer arrived when the partner gives none.
import test from "node:test";
import assert from "node:assert/strict";
import { climb, LABELS } from "../js/ladder.js";
import { FLATS } from "../js/flats.js";
import { settle } from "../js/settle.js";
import { takeAllPlans } from "../flows/plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const LISTING = "2 Zimmer. Vermietung durch Lindenhof Homes.";
const flat = (facts = {}) => ({ id: "karlshorst", ref: "WS-102", facts });
const context = (more = {}) => ({ owners: OWNERS, listing: LISTING, today: "2026-12-23", ...more });
const agreed = (more = {}) => context({ consent: true, ...more });

function partner(reply) {
  const calls = [];
  return { calls, ask: async (request) => (calls.push(structuredClone(request)), structuredClone(reply)) };
}
const NOT_OURS = [{ ref: "WS-102", known: false }];

// BH-009
test("\"Really on offer?\" can be asked at the company's site, with the sentence shown first", async () => {
  const p = partner(NOT_OURS);
  const before = await climb(flat(), "genuine", context({ ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.equal(before.consent?.sentence, "Flat WS-102: Is it really on offer?");
  await climb(flat(), "genuine", agreed({ ask: p.ask }));
  assert.deepEqual(p.calls, [{ domain: "lindenhof.example", refs: ["WS-102"], sentence: before.consent.sentence }]);
});

// BH-009
test("a company that does not know the flat answers no, and the flat goes last", async () => {
  const r = await climb(flat(), "genuine", agreed({ ask: partner(NOT_OURS).ask }));
  assert.partialDeepStrictEqual(r.answer, { value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-23", label: LABELS.site });
  const state = settle({ flats: structuredClone(FLATS) }, { flat: "karlshorst", fact: "genuine", ...r.answer });
  assert.equal(state.flats.find((f) => f.id === "karlshorst").facts.genuine.value, false);
});

// BH-009
test("a company that knows the flat answers yes", async () => {
  const r = await climb(flat(), "genuine", agreed({ ask: partner([{ ref: "WS-102", known: true, as_of: "2026-12-20" }]).ask }));
  assert.partialDeepStrictEqual(r.answer, { value: "yes", source: "site", date: "2026-12-20" });
});

// BH-009
test("\"not known\" is told apart from a site that is down, whatever was asked", async () => {
  const r = await climb(flat(), "pets", agreed({ ask: partner(NOT_OURS).ask }));
  assert.equal(r.answer, null);
  assert.deepEqual(r.company, { name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-23" });
  const down = await climb(flat(), "pets", agreed({ ask: async () => { throw new Error("down"); } }));
  assert.equal(down.company, undefined);
});

// BH-013
test("a site that fails is named, and the message is offered", async () => {
  const r = await climb(flat(), "pets", agreed({ ask: async () => { throw new Error("down"); } }));
  assert.equal(r.noAnswer, "Lindenhof Homes did not answer. Nothing changed.");
  assert.ok(r.offers.includes("message"));
  const answered = await climb(flat(), "pets", agreed({ ask: partner([]).ask }));
  assert.equal(answered.noAnswer, undefined);
});

// BH-013
test("a site that never answers is given up after 10 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let result;
  climb(flat(), "pets", agreed({ ask: () => new Promise(() => {}) })).then((r) => (result = r));
  const turn = () => new Promise((done) => setImmediate(done));
  await turn();
  t.mock.timers.tick(9999);
  await turn();
  assert.equal(result, undefined, "given up too early");
  t.mock.timers.tick(1);
  await turn();
  assert.match(result?.noAnswer ?? "", /Lindenhof Homes did not answer/);
});

// BH-009
test("a source that failed is no answer: the site is still offered", async () => {
  const failed = { value: null, source: "X", reason: "down" };
  for (const more of [{ open: { viewings: failed } }, { published: { "lindenhof.example": { viewings: { value: null } } } }]) {
    const r = await climb(flat(), "viewings", context(more));
    assert.equal(r.answer, null, JSON.stringify(more));
    assert.equal(r.consent?.domain, "lindenhof.example");
  }
});

// BH-009
test("an answer that settle() stored comes back with its source, date and label, and nothing is asked again", async () => {
  const start = { flats: structuredClone(FLATS) };
  const of = (state) => state.flats.find((f) => f.id === "karlshorst");
  for (const [fact, value, source] of [["genuine", "no", "message"], ["side", "yard", "message"], ["genuine", "yes", "site"], ["pets", "yes", "site"]]) {
    const given = { value, source, by: "Ms Weber", date: "2026-12-22" };
    const p = partner([]);
    const r = await climb(of(settle(start, { flat: "karlshorst", fact, ...given })), fact, agreed({ ask: p.ask }));
    assert.partialDeepStrictEqual(r.answer, { ...given, label: LABELS[source] }, fact);
    assert.equal(r.consent, null, fact);
    assert.equal(p.calls.length, 0, fact);
  }
});

// BH-030
test("a claim or an unclear reply that settle() stored does not stop the ladder", async () => {
  for (const [fact, value] of [["genuine", "yes"], ["side", "Rufen Sie mich an"], ["pets", "Rufen Sie mich an"]]) {
    const state = settle({ flats: structuredClone(FLATS) }, { flat: "karlshorst", fact, value, source: "message", by: "the owner", date: "2026-12-22" });
    const r = await climb(state.flats[1], fact, context());
    assert.equal(r.answer, null, fact);
    assert.equal(r.consent?.domain, "lindenhof.example", fact);
  }
});

// BH-010
test("a company named only under other offers is not the owner of this flat", async () => {
  const p = partner([]);
  const listing = "Frau Weber vermietet privat, 2 Zimmer.\nÄhnliche Anzeigen\n3 Zimmer in Mitte, Lindenhof Homes, https://andere.example/7";
  const r = await climb(flat(), "pets", agreed({ listing, ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.equal(r.consent, null);
  assert.equal(r.unchecked, null);
});

// BH-038
test("more kinds of address in a listing get the label", async () => {
  for (const [listing, domain] of [
    ["siehe wohnung-berlin.shop/ws101", "wohnung-berlin.shop"],
    ["siehe wohnung.online", "wohnung.online"],
    ["https://lindenhof.example@evil.example/x", "evil.example"],
    ["https://lindenhof.example:80@www.evil.example", "evil.example"],
  ]) {
    const p = partner([]);
    const r = await climb(flat(), "pets", agreed({ listing, ask: p.ask }));
    assert.deepEqual(r.unchecked, { domain, label: LABELS.unchecked }, listing);
    assert.equal(p.calls.length, 0, listing);
  }
});

// BH-038
test("ordinary words with dots are not addresses", async () => {
  for (const listing of ["Miete inkl.NK, 2.OG, z.B. ab Januar. Ruhige Lage.Top Zustand.", "Kontakt: frau.weber@post.example"]) {
    assert.equal((await climb(flat(), "pets", context({ listing }))).unchecked, null, listing);
  }
});

// BH-009
test("what a company publishes is not about this flat number, and says so", async () => {
  const published = { "lindenhof.example": { pets: { value: "yes", date: "2026-12-18" } } };
  const r = await climb(flat(), "pets", context({ published }));
  assert.equal(r.answer.note, "Lindenhof Homes says this on its site, not about this flat number.");
});

// BH-030
test("what a company publishes never answers \"Really on offer?\" for one flat", async () => {
  const published = { "lindenhof.example": { genuine: { value: "yes", date: "2026-12-18" } } };
  const r = await climb(flat(), "genuine", context({ published }));
  assert.equal(r.answer, null);
  assert.equal(r.consent?.domain, "lindenhof.example");
});
