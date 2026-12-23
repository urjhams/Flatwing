// Review finding on CF-16: domain names ignore case. A capital letter in a real address does not remove the
// label "address from the listing, not checked", and does not turn a foreign host into a listed company.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const look = (listing) => climb({ id: "karlshorst", ref: "WS-102", facts: {} }, "pets", { owners: OWNERS, listing });

// BH-038
test("a real address with a capital letter after the dot still gets the label", async () => {
  for (const [listing, domain] of [
    ["Wohnung-Berlin.De/ws102", "wohnung-berlin.de"],
    ["Infos: Wohnung-Mieten.Shop/ws101", "wohnung-mieten.shop"],
    ["Infos: Wohnung-Berlin.Shop/ws101", "wohnung-berlin.shop"],
    ["Mehr auf Wohnung-Mieten.De", "wohnung-mieten.de"],
    ["Mehr auf Immo-Direkt.Com", "immo-direkt.com"],
    ["Mehr auf Immo-Direkt.Shop", "immo-direkt.shop"],
    ["Mehr auf Wohnung.Online.", "wohnung.online"],
    ["Angebot auf Wohnung.Berlin.de", "wohnung.berlin.de"],
  ]) {
    assert.equal((await look(listing)).unchecked?.domain, domain, listing);
  }
});

// BH-038
test("a listed domain followed by another ending is not the listed company", async () => {
  for (const [listing, domain] of [
    ["lindenhof.example.Com/x", "lindenhof.example.com"],
    ["Mehr auf lindenhof.example.Shop und per Mail", "lindenhof.example.shop"],
    ["Mehr auf lindenhof.EXAMPLE.Online heute", "lindenhof.example.online"],
  ]) {
    const r = await look(listing);
    assert.equal(r.consent, null, listing);
    assert.equal(r.unchecked?.domain, domain, listing);
  }
});

// BH-009
test("the listed company's own domain is found however it is written", async () => {
  const r = await look("Infos auf Lindenhof.Example");
  assert.equal(r.consent?.domain, "lindenhof.example");
  assert.equal(r.unchecked, null);
});
