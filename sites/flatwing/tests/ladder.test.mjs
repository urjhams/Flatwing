// The ladder for an unknown fact (SPEC section 3), slice CO-01.
//
// await climb(flat, fact, context) -> { steps, offers, answer, consent, unchecked }
//   flat     { id, ref, rent, facts: { [fact]: { value, source, by, date } } }
//   context  { owners: the list in data/owners.json, listing: the pasted text,
//              open: { [fact]: { value, source, date } } (open data),
//              published: { [domain]: { [fact]: { value, date } } } (what a site publishes for agents),
//              consent: true once the visitor has read the sentence and agreed,
//              ask: async ({ domain, refs, sentence }) -> one check_unit answer per ref }
//   steps    the steps taken, in order: "lookup", "site"
//   offers   what the visitor can still do: "message" (write it) and "reply" (paste the answer)
//   answer   { value, source, by, date, label? } or null
//   consent  { domain, sentence } while the site waits for the visitor, else null
//   unchecked { domain, label } for a site named in the listing that is not on the list, else null
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { climb, LABELS } from "../js/ladder.js";

const OWNERS = [
  { name: "Lindenhof Homes", domain: "lindenhof.example", source: "demo company", date: "2026-12-23", agent: true, demo: true },
  { name: "Ahorn Wohnen", domain: "ahorn.example", source: "demo company", date: "2026-12-23", agent: false, demo: true },
];
const LISTING = "2 Zimmer, 72 m2. Vermietung durch Lindenhof Homes.";
const flat = (facts = {}) => ({ id: "kreuzberg", ref: "WS-101", rent: 1080, facts });
const UNIT = { ref: "WS-101", known: true, building: "LH-1", bedroom: "yard", floor: 3, pets: "yes", viewings: "2027-01-08", as_of: "2026-12-20" };

/** A stand-in for the partner that keeps every request. */
function partner(reply = [UNIT]) {
  const calls = [];
  return { calls, ask: async (request) => (calls.push(structuredClone(request)), structuredClone(reply)) };
}
const context = (more = {}) => ({ owners: OWNERS, listing: LISTING, ...more });
const agreed = (more = {}) => context({ consent: true, ...more });
const offered = (r) => assert.deepEqual([...r.offers].sort(), ["message", "reply"]);

// BH-009
test("the four trust labels are those of SPEC section 3, word for word, and a trial card has its own", () => {
  assert.deepEqual(LABELS, {
    site: "from the company's own site",
    card: "by the person who runs this listing",
    message: "by message, not checked",
    unchecked: "address from the listing, not checked",
    trial: "trial card, not a real owner", // decided with "Try it as the owner" (plan of 2026-12-25, part B)
  });
});

// BH-009
test("a fact already read from the listing is the answer, and no site is asked", async () => {
  const p = partner();
  const known = { value: "yes", source: "listing", by: "the listing", date: "2026-12-22" };
  const r = await climb(flat({ pets: known }), "pets", agreed({ ask: p.ask }));
  assert.deepEqual(r.steps, ["lookup"]);
  assert.partialDeepStrictEqual(r.answer, known);
  assert.equal(r.consent, null);
  assert.equal(p.calls.length, 0);
  offered(r);
});

// BH-009
test("open data answers at the first step, with its source and date", async () => {
  const p = partner();
  const open = { heating: { value: "district", source: "Berlin heat plan", date: "2024-06-01" } };
  const r = await climb(flat(), "heating", agreed({ open, ask: p.ask }));
  assert.deepEqual(r.steps, ["lookup"]);
  assert.partialDeepStrictEqual(r.answer, { value: "district", by: "Berlin heat plan", date: "2024-06-01" });
  assert.equal(p.calls.length, 0);
});

// BH-009
test("what a listed site publishes for agents answers at the first step, with the company and date", async () => {
  const p = partner();
  const published = { "lindenhof.example": { pets: { value: "yes", date: "2026-12-18" } } };
  const r = await climb(flat(), "pets", context({ published, ask: p.ask }));
  assert.deepEqual(r.steps, ["lookup"]);
  assert.partialDeepStrictEqual(r.answer, { value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-18", label: "from the company's own site" });
  assert.equal(p.calls.length, 0);
});

// BH-009
test("before consent the ladder shows the exact sentence and sends nothing", async () => {
  const p = partner();
  const r = await climb(flat(), "pets", context({ ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.deepEqual(r.steps, ["lookup"]);
  assert.equal(r.answer, null);
  assert.equal(r.consent.domain, "lindenhof.example");
  assert.ok(r.consent.sentence.includes("WS-101"), r.consent.sentence);
  assert.ok(r.consent.sentence.length < 140, r.consent.sentence);
  offered(r);
});

// BH-009
test("after consent the sentence that was shown is sent, and the answer has its owner and date", async () => {
  const p = partner();
  const { consent } = await climb(flat(), "side", context({ ask: p.ask }));
  const r = await climb(flat(), "side", agreed({ ask: p.ask }));
  assert.deepEqual(p.calls, [{ domain: "lindenhof.example", refs: ["WS-101"], sentence: consent.sentence }]);
  assert.deepEqual(r.steps, ["lookup", "site"]);
  assert.partialDeepStrictEqual(r.answer, { value: "yard", source: "site", by: "Lindenhof Homes", date: "2026-12-20", label: "from the company's own site" });
  assert.equal(r.consent, null);
  offered(r);
});

// BH-010
test("a listing that names no listed company goes straight to the message", async () => {
  const p = partner();
  const r = await climb(flat(), "pets", agreed({ listing: "2 Zimmer von privat, Frau Weber.", ask: p.ask }));
  assert.deepEqual(r.steps, ["lookup"]);
  assert.equal(r.answer, null);
  assert.equal(r.consent, null);
  assert.equal(r.unchecked, null);
  assert.equal(p.calls.length, 0);
  offered(r);
});

// BH-010
test("a listed company without an agent is not asked", async () => {
  const p = partner();
  const r = await climb(flat(), "pets", agreed({ listing: "Vermietung durch Ahorn Wohnen.", ask: p.ask }));
  assert.equal(r.consent, null);
  assert.equal(p.calls.length, 0);
  offered(r);
});

// BH-010
test("a site with no answer leaves the fact open and the message offered", async () => {
  for (const reply of [[{ ref: "WS-101", known: false }], [{ ref: "WS-101", known: true, as_of: "2026-12-20" }], []]) {
    const p = partner(reply);
    const r = await climb(flat(), "pets", agreed({ ask: p.ask }));
    assert.equal(p.calls.length, 1);
    assert.deepEqual(r.steps, ["lookup", "site"]);
    assert.equal(r.answer, null, JSON.stringify(reply));
    offered(r);
  }
});

// BH-010
test("a site that fails leaves the fact open and the message offered", async () => {
  const r = await climb(flat(), "pets", agreed({ ask: async () => { throw new Error("down"); } }));
  assert.equal(r.answer, null);
  offered(r);
});

// BH-038
test("a site in the listing that is not on our list is labelled and never asked", async () => {
  const p = partner();
  const listing = "Alle Infos auf https://www.wohnung-berlin.example/ws101";
  const published = { "wohnung-berlin.example": { pets: { value: "yes", date: "2026-12-18" } } };
  const r = await climb(flat(), "pets", agreed({ listing, published, ask: p.ask }));
  assert.equal(p.calls.length, 0);
  assert.equal(r.consent, null);
  assert.equal(r.answer, null);
  assert.match(r.unchecked.domain, /wohnung-berlin\.example/);
  assert.equal(r.unchecked.label, "address from the listing, not checked");
  offered(r);
});

// BH-038
test("the address asked comes from our list, not from the words of the listing", async () => {
  const p = partner();
  const listing = "Vermietung durch Lindenhof Homes, mehr auf https://lindenhof-homes-berlin.example";
  const r = await climb(flat(), "pets", agreed({ listing, ask: p.ask }));
  assert.deepEqual(p.calls.map((c) => c.domain), ["lindenhof.example"]);
  assert.equal(r.unchecked.label, "address from the listing, not checked");
});

// BH-038
test("the checked list starts with the demo company, and every entry names its source and date", () => {
  const path = new URL("../data/owners.json", import.meta.url);
  assert.ok(existsSync(path), "sites/flatwing/data/owners.json is not there");
  const owners = JSON.parse(readFileSync(path, "utf8"));
  assert.ok(Array.isArray(owners));
  for (const o of owners) {
    for (const key of ["name", "domain", "source"]) assert.ok(o[key], `${o.name}: ${key}`);
    assert.match(o.date, /^\d{4}-\d{2}-\d{2}$/);
  }
  const demo = owners.find((o) => o.name === "Lindenhof Homes");
  assert.deepEqual([demo?.demo, demo?.agent], [true, true]);
});
