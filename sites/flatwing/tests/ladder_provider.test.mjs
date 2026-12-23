// CC-2: a line that names the provider with a company on our list makes that company the owner,
// whatever other lines say. Without such a line, a private listing has no owner company.
import test from "node:test";
import assert from "node:assert/strict";
import { climb } from "../js/ladder.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const look = (listing) => climb({ id: "karlshorst", ref: "WS-102", facts: {} }, "pets", { owners: OWNERS, listing });

const PROVIDER = [
  "Anbieter: Lindenhof Homes",
  "Vermieter: Lindenhof Homes",
  "Vermietung durch Lindenhof Homes",
  "Provider: Lindenhof Homes",
  "Landlord: Lindenhof Homes",
  "Managed by Lindenhof Homes",
  "Let by Lindenhof Homes",
];
const OTHER_LINES = ["Tiefgaragenplatz wird privat vermietet.", "Nicht von privat.", "Für Privatanbieter", "Keine Haustiere"];

// BH-009
for (const provider of PROVIDER) {
  test(`the company is the owner by "${provider}", whatever other lines say`, async () => {
    for (const other of OTHER_LINES) {
      for (const listing of [`2 Zimmer\n${provider}\n${other}`, `2 Zimmer\n${other}\n${provider}`]) {
        assert.equal((await look(listing)).consent?.domain, "lindenhof.example", JSON.stringify(listing));
      }
    }
  });
}

// BH-010
for (const listing of [
  "2 Zimmer, privat von Frau Weber.\nDas Nachbarhaus gehört Lindenhof Homes.",
  "Anbieter: privat\nDas Nachbarhaus gehört Lindenhof Homes.",
  "Anbieter: Frau Weber\nFrau Weber vermietet privat, früher bei Lindenhof Homes.",
]) {
  test(`without a provider line for the company, no owner in ${JSON.stringify(listing)}`, async () => {
    assert.equal((await look(listing)).consent, null);
  });
}
