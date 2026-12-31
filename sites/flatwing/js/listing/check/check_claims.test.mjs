// Lane check, F1: BH-180 to BH-186. Code only: no model anywhere.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";
import { claim, data, house, REGISTER } from "./fixtures/data.mjs";

const load = async () => (await import("./check_claims.js")).checkClaims;
const FIXTURE = JSON.parse(readFileSync(new URL("../read/fixtures/claims.json", import.meta.url), "utf8"));
const RESULTS = ["fits", "differs", "ask", "too early", "not allowed"];
// The fixture asks for a copy of the ID only, which is "not allowed": one more claim gives "too early".
const INCOME = claim("Bitte schicken Sie vorab einen Einkommensnachweis.", "asks for", "about you");
const CLAIMS = [...FIXTURE.claims, INCOME];
const full = () => data({
  city: { house: house(5), noise: { value: null, source: "Berlin noise map 2022", reason: "This street is not calculated." } },
  plan: { rooms: 2, all_rooms_read: true },
  wishes: { rent_limit: 900 },
  things: { "Bitte bringen Sie eine Kopie Ihres Ausweises zur Besichtigung mit.": "id_copy", [INCOME.quote]: "proof_of_income" },
});

test("BH-180 every claim gets one of five results, the same each time", async () => {
  const checkClaims = await load();
  const first = checkClaims(FIXTURE.claims, full());
  assert.equal(first.length, FIXTURE.claims.length);
  first.forEach((c, i) => {
    assert.equal(c.quote, FIXTURE.claims[i].quote);
    assert.ok(RESULTS.includes(c.result), `${c.kind}: ${c.result}`);
  });
  assert.deepEqual(checkClaims(FIXTURE.claims, full()), first);
});

test("BH-181 a floor above the register's house differs, one inside it fits, with the register's date", async () => {
  const checkClaims = await load();
  for (const [quote, floors, result] of [["Etage: 5. OG", 3, "differs"], ["Etage: 2. OG", 5, "fits"]]) {
    const [got] = checkClaims([claim(quote, "floor")], data({ city: { house: house(floors) } }));
    assert.deepEqual([got.result, got.source, got.date], [result, REGISTER, "2026-12-22"], quote);
  }
});

test("BH-182 the room count differs from a fully read plan; a plan that cannot decide gives ask", async () => {
  const checkClaims = await load();
  const rooms = (plan) => checkClaims([claim("Zimmer: 3", "rooms")], data({ plan }))[0];
  const read = rooms({ rooms: 2, all_rooms_read: true });
  assert.deepEqual([read.result, read.source], ["differs", "your floor plan"]);
  assert.equal(rooms({ rooms: 2, all_rooms_read: false }).result, "ask");
  assert.equal(rooms(null).result, "ask");
});

test("BH-183 the rent is held against the visitor's limit", async () => {
  const checkClaims = await load();
  for (const [rent_limit, result] of [[900, "differs"], [1200, "fits"]]) {
    const [got] = checkClaims([claim("Kaltmiete: 1.080 €", "rent")], data({ wishes: { rent_limit } }));
    assert.deepEqual([got.result, got.source], [result, "your wish"], `limit ${rent_limit}`);
  }
});

test("BH-184 with nothing to hold against it a claim says ask", async () => {
  const checkClaims = await load();
  const [pets, quiet] = checkClaims(
    [claim("Haustiere nach Absprache", "pets", "about you"), claim("Ruhige Lage", "quiet")],
    data({ city: { noise: { value: null, source: "Berlin noise map 2022", reason: "This street is not calculated." } } }),
  );
  assert.equal(pets.result, "ask");
  assert.equal(pets.source, undefined);
  assert.equal(pets.date, undefined);
  assert.equal(quiet.result, "ask");
});

test("BH-185 what an owner asks for gets the stage table's answer for a viewing", async () => {
  const checkClaims = await load();
  const asked = ["id_copy", "proof_of_income", "contact", "religion", "a thing the table lacks"];
  const claims = asked.map((thing) => claim(`Bitte schicken Sie: ${thing}`, "asks for", "about you"));
  const got = checkClaims(claims, data({ things: Object.fromEntries(claims.map((c, i) => [c.quote, asked[i]])) }));
  assert.deepEqual(got.map((c) => c.result), ["not allowed", "too early", "fits", "not allowed", "ask"]);
  for (const [c, page] of [[got[0], 12], [got[1], 9], [got[2], 7], [got[3], 5]]) {
    assert.ok(c.source.includes("invented_table.pdf"), c.source);
    assert.match(c.source, new RegExp(`\\b${page}\\b`));
  }
});

test("BH-186 every result that says something keeps its source and date", async () => {
  const checkClaims = await load();
  const said = checkClaims(CLAIMS, full()).filter((c) => c.result !== "ask");
  for (const result of ["fits", "differs", "too early", "not allowed"]) assert.ok(said.some((c) => c.result === result), `no ${result}`);
  for (const c of said) {
    assert.ok(typeof c.source === "string" && c.source, `${c.kind}: no source`);
    assert.ok(c.date === null || /^\d{4}(-\d{2}-\d{2})?$/.test(c.date), `${c.kind}: ${c.date}`);
  }
});
