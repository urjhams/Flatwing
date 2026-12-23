// CF-21 (slice CO-01): the owner of a flat comes from this flat's part of the pasted page, never from another offer.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const flat = () => ({ id: "karlshorst", ref: "WS-102", facts: {} });

async function ladder(listing, fact, consent) {
  const calls = [];
  const ask = async (request) => (calls.push(structuredClone(request)), [{ ref: "WS-102", known: false }]);
  const result = await climb(flat(), fact, { owners: OWNERS, listing, consent, ask, today: "2026-12-23" });
  return { calls, result };
}

// BH-010
for (const [name, listing] of [
  ["on one line", "privat, Ms Weber. Ähnliche Anzeigen: 3 Zimmer, Lindenhof Homes"],
  ["with the heading in the first line", "privat, Ms Weber. Ähnliche Anzeigen\n3 Zimmer, Lindenhof Homes"],
  ["on one line under \"Weitere Angebote\"", "Frau Weber vermietet privat. Weitere Angebote: 3 Zimmer in Mitte, Lindenhof Homes"],
]) {
  test(`a private flat is not offered to a company from another offer, ${name}`, async () => {
    for (const fact of ["pets", "genuine"]) {
      const before = await ladder(listing, fact, false);
      assert.equal(before.result.consent, null, fact);
      const agreed = await ladder(listing, fact, true);
      assert.deepEqual(agreed.calls, [], fact);
      assert.equal(agreed.result.company, undefined, fact);
      assert.ok(agreed.result.offers.includes("message"), fact);
    }
  });
}

// BH-009
test("a heading about the provider's other offers above the owner line does not hide the owner", async () => {
  const listing = "2 Zimmer Karlshorst\nWeitere Anzeigen des Anbieters\nAnbieter: Lindenhof Homes\nWS-102";
  const { result, calls } = await ladder(listing, "pets", false);
  assert.deepEqual(result.consent, { domain: "lindenhof.example", sentence: "Flat WS-102: Are pets allowed?" });
  assert.deepEqual(calls, []);
});

// BH-009
test("the owner named before another offer on the same line is still the owner", async () => {
  const listing = "Vermietung durch Lindenhof Homes. Ähnliche Anzeigen: 3 Zimmer in Mitte";
  const { result } = await ladder(listing, "pets", false);
  assert.equal(result.consent?.domain, "lindenhof.example");
});
