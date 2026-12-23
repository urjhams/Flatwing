// Review finding on CF-21: the words of an "other offers" heading in a menu, in a sentence or in the first line
// are not a heading over other offers. The owner and the links of this flat stay.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const look = (listing) => climb({ id: "karlshorst", ref: "WS-102", facts: {} }, "genuine", { owners: OWNERS, listing });

// BH-009
for (const listing of [
  "Weitere Angebote | Merkliste | Login\n2 Zimmer Karlshorst\nAnbieter: Lindenhof Homes",
  "Startseite\nWeitere Angebote | Merkliste | Login\n2 Zimmer\nAnbieter: Lindenhof Homes",
  "2 Zimmer. Weitere Wohnungen im Haus sind frei. Vermietung durch Lindenhof Homes.",
  "2 Zimmer\nWeitere Angebote dieses Anbieters\nAnbieter: Lindenhof Homes",
  "Similar flats are gone in a day! Provider: Lindenhof Homes, WS-102",
]) {
  test(`the owner is found in ${JSON.stringify(listing)}`, async () => {
    assert.equal((await look(listing)).consent?.domain, "lindenhof.example");
  });
}

// BH-038
test("a phrase in the first line or in a sentence does not hide the company or a foreign link", async () => {
  const first = await look("Das könnte Ihnen gefallen: 2 Zimmer Karlshorst.\nAnbieter: Lindenhof Homes\nInfos: https://evil.shop/x");
  assert.deepEqual([first.consent?.domain, first.unchecked?.domain], ["lindenhof.example", "evil.shop"]);
  const prose = await look("Schöne Wohnung. Weitere Angebote und Bezahlung über https://evil.shop/x");
  assert.equal(prose.unchecked?.domain, "evil.shop");
});

// BH-010
for (const heading of ["Ähnliche Anzeigen in deiner Nähe", "Das könnte Sie auch interessieren", "Ähnliche Anzeigen (12)", "Weitere Angebote anderer Anbieter:"]) {
  test(`"${heading}" still ends this flat's part of the page`, async () => {
    assert.equal((await look(`privat, Ms Weber\n${heading}\n3 Zimmer, Lindenhof Homes`)).consent, null);
  });
}
