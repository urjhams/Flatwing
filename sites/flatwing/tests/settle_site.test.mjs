// Review findings on settle(): what the company's own site answers about a flat number is a clear answer, in
// whatever words. The values are the sample answers of Lindenhof's check_unit fixture and of the spike.
import test from "node:test";
import assert from "node:assert/strict";
import { FLATS } from "../js/flats.js";
import { climb } from "../js/ladder.js";
import { settle, undo } from "../js/settle.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const start = () => ({ flats: structuredClone(FLATS) });
const flatOf = (state) => state.flats.find((f) => f.id === "kreuzberg");
const give = (state, fact, value, source) => settle(state, { flat: "kreuzberg", fact, value, source, by: source, date: "2026-12-23" });
const look = (flat, fact, unit) => climb(flat, fact, { owners: OWNERS, listing: "Vermietung durch Lindenhof Homes.", consent: true, ask: async () => [{ ref: "WS-101", known: true, as_of: "2026-12-23", ...unit }] });
/** The answer of the site, asked while nothing was held, so a reply pasted meanwhile can be held when it arrives. */
const fromSite = async (fact, value) => (await look(flatOf(start()), fact, { [fact]: value })).answer;

const CASES = [
  ["pets", "yes", "one cat is fine, ask us before you bring a dog"],
  ["pets", "no", "one cat is fine"],
  ["viewings", "8.1. 15:00", "Thursday 7 January 17:30, Saturday 9 January 11:00"],
  ["viewings", "Sat 10:00", "Tue and Thu 17:00"],
  ["floor", 3, "ground"],
];

// BH-009
for (const [fact, held, value] of CASES) {
  test(`${fact}: the site's "${value}" replaces "${held}" by message and nothing is asked again`, async () => {
    const before = give(start(), fact, held, "message");
    const answer = await fromSite(fact, value);
    const after = settle(before, { flat: "kreuzberg", fact, ...answer });
    assert.partialDeepStrictEqual(flatOf(after).got[fact], { value, source: "site", by: "Lindenhof Homes" });
    assert.equal(flatOf(after).apart, undefined);
    assert.deepEqual(undo(after), before);
    const again = await look(flatOf(after), fact, {});
    assert.equal(again.consent, null);
    assert.partialDeepStrictEqual(again.answer, { value, source: "site" });
  });
}

// BH-012
test("an answer of the site in its own words is not replaced by an unclear text from the same source", async () => {
  const held = settle(start(), { flat: "kreuzberg", fact: "pets", ...(await fromSite("pets", "one cat is fine")) });
  const after = give(held, "pets", "Rufen Sie mich an", "site");
  assert.deepEqual(flatOf(after).got.pets, flatOf(held).got.pets);
  assert.equal(flatOf(after).apart?.[0].quote, "Rufen Sie mich an");
});
