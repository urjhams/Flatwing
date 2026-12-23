// Review finding on CF-21: a heading over other offers also ends this flat's part of the page when it has a
// comma, "!", "...", one "|" or a link after its words.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const look = (listing) => climb({ id: "karlshorst", ref: "WS-102", facts: {} }, "genuine", { owners: OWNERS, listing });

// BH-010
for (const heading of [
  "Ähnliche Anzeigen, die dir gefallen könnten",
  "Das könnte dir auch gefallen!",
  "Andere Nutzer suchten auch nach...",
  "Ähnliche Anzeigen | Alle ansehen",
  "Ähnliche Anzeigen (12) Alle anzeigen >",
  "Weitere Angebote in Berlin-Karlshorst, 2 Zimmer",
]) {
  test(`"${heading}" ends this flat's part of the page`, async () => {
    // No word here says "private": the heading alone has to do it.
    assert.equal((await look(`2 Zimmer Karlshorst, 690 €. Ms Weber, WS-102.\n${heading}\n3 Zimmer Mitte, Anbieter: Lindenhof Homes`)).consent, null);
  });
}

// BH-009
test("a sentence on its own line that starts with such words is no heading", async () => {
  const r = await look("2 Zimmer Karlshorst\nWeitere Wohnungen im Haus sind frei.\nAnbieter: Lindenhof Homes");
  assert.equal(r.consent?.domain, "lindenhof.example");
});
