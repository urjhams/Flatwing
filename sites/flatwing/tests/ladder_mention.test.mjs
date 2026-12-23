// Review finding on the ladder: a company's name in a listing does not make it the owner when the listing says
// that the flat is not the company's. An honest private listing never turns red.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const look = (listing, more) => climb({ id: "marzahn", ref: "WS-103", facts: {} }, "genuine", { owners: OWNERS, listing, ...more });

// BH-010
for (const listing of [
  "2 Zimmer, privat von Frau Weber. Das Nachbarhaus gehört Lindenhof Homes.",
  "Nicht von Lindenhof Homes, sondern privat.",
  "2 Zimmer. Das Nachbarhaus gehört Lindenhof Homes.",
  "2 Zimmer, nicht von Lindenhof Homes.",
  "This flat is not managed by Lindenhof Homes.",
  "Kein Angebot der Lindenhof Homes.",
  "Frau Weber vermietet privat, früher bei Lindenhof Homes.",
]) {
  test(`no company is asked for ${JSON.stringify(listing)}`, async () => {
    const calls = [];
    const r = await look(listing, { consent: true, ask: async (q) => (calls.push(q), [{ ref: "WS-103", known: false }]) });
    assert.deepEqual([r.consent, r.answer, r.company, calls], [null, null, undefined, []]);
    assert.ok(r.offers.includes("message"));
  });
}

// BH-009
for (const listing of [
  "Anbieter: Lindenhof Homes, Wohnung WS-103",
  "Keine Provision, Lindenhof Homes vermietet direkt.",
  "Nicht verpassen! Vermietung durch Lindenhof Homes.",
  "Ruhiges Nachbarhaus. Anbieter: Lindenhof Homes",
  "Privater Balkon. Vermietung durch Lindenhof Homes.",
]) {
  test(`the company is still the owner in ${JSON.stringify(listing)}`, async () => {
    assert.equal((await look(listing)).consent?.domain, "lindenhof.example");
  });
}
