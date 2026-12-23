// Review finding on the ladder: a clear reply by message to a fact with no question of its own (pets, viewings,
// floor) is an answer. SPEC section 3: it counts like one from an agent, with its own label.
import test from "node:test";
import assert from "node:assert/strict";
import { askAll } from "../js/ask_all.js";
import { FLATS } from "../js/flats.js";
import { climb, LABELS } from "../js/ladder.js";
import { settle } from "../js/settle.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const LISTING = "Vermietung durch Lindenhof Homes.";
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
const replied = (id, fact, value, flats = structuredClone(FLATS)) =>
  settle({ flats }, { flat: id, fact, value, source: "message", by: "the owner", date: "2026-12-23" });

// BH-011
for (const [fact, value] of [["pets", "yes"], ["viewings", "am 8.1. um 15 Uhr"], ["floor", 3]]) {
  test(`${fact}: the reply "${value}" is the answer, and nobody is asked or written to again`, async () => {
    for (const [id, listing] of [["marzahn", ""], ["karlshorst", LISTING]]) {
      const state = replied(id, fact, value);
      const r = await climb(flatOf(state, id), fact, { owners: OWNERS, listing });
      assert.partialDeepStrictEqual(r.answer, { value, source: "message", by: "the owner", date: "2026-12-23", label: LABELS.message }, id);
      assert.equal(r.consent, null, id);
      const all = await askAll([flatOf(state, id)], fact, { owners: OWNERS, listings: { [id]: listing } });
      assert.deepEqual([all.messages, all.cards], [[], []], id);
      assert.equal(all.answers[0]?.value, value, id);
    }
  });
}

// BH-011
test("the owner's reply wins over a value read from the listing", async () => {
  const flats = structuredClone(FLATS);
  flats[2].facts.pets = { value: "yes" };
  const r = await climb(flatOf(replied("marzahn", "pets", "no", flats), "marzahn"), "pets", {});
  assert.partialDeepStrictEqual(r.answer, { value: "no", source: "message" });
});
