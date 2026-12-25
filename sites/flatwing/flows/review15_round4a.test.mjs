// Findings of the fourth review round: the shared read and a typed postcode, the page's offer after an unknown address,
// which pasted listing fills an address-only flat, the answer panel's mark and what one address_facts call asks for.
// The register below is a stand-in: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADDRESS_FACTS } from "../agents/address_facts.js";

const LIMIT = { timeout: 5000 };
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const HOUSE = { geometry: { type: "Point", coordinates: [13.42, 52.5] }, properties: { adressid: "o25", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02100101" } };
const register = (url) => {
  const filter = new URL(url).searchParams.get("cql_filter") ?? "";
  if (!filter.includes("str_name")) return { features: [] };
  const plz = /plz='(\d+)'/.exec(filter)?.[1];
  return { features: filter.includes("Oranienstraße") && (!plz || plz === "10999") ? [HOUSE] : [] };
};
/** The city, for address_facts: gives the list of everything that was asked. */
function city(t) {
  const asked = [];
  const answer = (url) => (url.includes("/journeys?") ? { journeys: [{ legs: [{ line: { name: "U8", product: "subway" }, plannedDeparture: "2027-01-12T08:30:00+01:00", plannedArrival: "2027-01-12T08:43:00+01:00" }] }] }
    : url.includes("/locations/nearby") ? [] : register(url));
  t.mock.method(globalThis, "fetch", async (url) => (asked.push(String(url)), { ok: true, status: 200, json: async () => answer(String(url)) }));
  return asked;
}

// BH-020
test("address_facts refuses an address that the register has under another postcode, and names it", LIMIT, async (t) => {
  city(t);
  const out = await ADDRESS_FACTS.execute({ address: "Oranienstraße 25, 10997" });
  assert.deepEqual(out, { ok: false, reason: "The register has this street and number under another postcode.", matches: ["Oranienstraße 25, 10999 Kreuzberg"] });
  assert.equal((await ADDRESS_FACTS.execute({ address: "Oranienstraße 25, 10999" })).ok, true);
  assert.match(read("../../../docs/agent/CONTRACTS.md").split("## address_facts")[1].split("\n## ")[0], /another postcode/);
});
