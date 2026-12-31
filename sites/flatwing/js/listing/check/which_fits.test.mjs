// Lane check, F3: BH-187 to BH-189.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";
import { claim, data, house, REGISTER } from "./fixtures/data.mjs";

const floor = claim("Etage: 5. OG", "floor");
const register = data({ city: { house: house(3) } });
const owner = { ref: "WS-102", known: true, statement: "The flat is on the 2nd floor.", kind: "floor", by: "Lindenhof Homes", as_of: "2026-12-31" };

test("BH-187 a claim that differs has its evidence, one that fits has none", async () => {
  const { evidence } = await import("./which_fits.js");
  const differs = { ...floor, result: "differs", source: REGISTER, date: "2026-12-22" };
  const got = evidence(differs, register);
  assert.deepEqual({ ...got, data: undefined }, { quote: floor.quote, kind: "floor", data: undefined, source: REGISTER, date: "2026-12-22" });
  assert.match(got.data, /^[^.]*\b3 floors\b[^.]*\.$/);
  assert.equal(evidence({ ...differs, quote: "Etage: 2. OG", result: "fits" }, register), null);
  // What the visitor wishes, and who he is, never stands in what would be sent.
  const rent = { ...claim("Kaltmiete: 1.080 €", "rent"), result: "differs", source: "your wish", date: null };
  assert.equal(evidence(rent, data({ wishes: { rent_limit: 900 } })), null);
  assert.equal(evidence({ ...rent, source: "Berliner Mietspiegel 2026", date: "2025-09-01" }, register), null);
  assert.equal(evidence({ ...claim("Nur an Berufstätige", "pets", "about you"), result: "differs", source: REGISTER, date: "2026-12-22" }, register), null);
  const private_ = { group: "non_eu", activity: "student", phone: "0170 1234567", email: "max@example.org" };
  const sent = evidence(differs, data({ city: { house: house(3) }, wishes: { rent_limit: 987 }, visitor: private_ }));
  assert.deepEqual(sent, got);
  for (const word of ["987", ...Object.values(private_)]) assert.ok(!JSON.stringify(sent).includes(word), `in the evidence: ${word}`);
});

test("BH-188 code says which statement the data fits, or not known", async () => {
  const { whichFits } = await import("./which_fits.js");
  assert.equal(whichFits(floor, owner, register), "the owner");
  assert.equal(whichFits(floor, owner, data()), "not known");
  const says = (nth) => ({ ...owner, statement: `The flat is on the ${nth} floor.` });
  assert.equal(whichFits(claim("Etage: 2. OG", "floor"), says("5th"), register), "the listing");
  assert.equal(whichFits(floor, says("4th"), register), "neither");
});

test("BH-189 an owner who does not know the flat makes no contradiction", async () => {
  const { whichFits } = await import("./which_fits.js");
  assert.equal(whichFits(floor, { ref: "WS-102", known: false }, register), "does not know this flat");
});
