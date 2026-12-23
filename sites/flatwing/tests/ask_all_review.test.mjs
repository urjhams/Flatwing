// Review finding on ask all (slice CO-06): a listed company that does not know a flat is a hard sign (SPEC
// section 3). askAll() hands it on in the shape answerSigns() reads, with the flat it is about.
import test from "node:test";
import assert from "node:assert/strict";
import { askAll } from "../js/ask_all.js";
import { answerSigns } from "../js/fit_city.js";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const FLATS = ["kreuzberg", "karlshorst"].map((id, i) => ({ id, ref: `WS-10${i + 1}`, facts: {}, open: [] }));
const listings = Object.fromEntries(FLATS.map((f) => [f.id, "Vermietung durch Lindenhof Homes."]));
const ask = async () => [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-20" }, { ref: "WS-102", known: false }];
const context = (more = {}) => ({ owners: OWNERS, listings, today: "2026-12-23", ask, ...more });

// BH-026, BH-042
for (const fact of ["pets", "genuine"]) {
  test(`asking all "${fact}": the flat the company does not know comes back as that, with name and date`, async () => {
    const { cards, companies: before } = await askAll(FLATS, fact, context());
    assert.deepEqual(before, []);
    const { companies, notes } = await askAll(FLATS, fact, context({ consent: cards }));
    assert.deepEqual(companies, [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-23" }]);
    assert.deepEqual(notes, ["Lindenhof Homes does not know flat WS-102."]);
    assert.equal(answerSigns(listings.karlshorst, undefined, companies[0])[0]?.id, "company_unknown");
  });
}
