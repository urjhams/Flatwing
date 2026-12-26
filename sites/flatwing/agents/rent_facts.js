// The rent check for other sites (docs/agent/CONTRACTS.md, "rent_check (shared read)"): an address, a size and a cold
// rent that the caller names, beside the official table. It needs no page, reads no flat of a visitor and keeps nothing.
import { LAST_LINE, rentFacts, rentMissing, rentOf, rentSays, sourceOf } from "../js/rent_agent.js";
import { isBuiltYear } from "../js/rent_questions.js";
import { exceptions } from "../js/rent.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";
import { get, houseOf } from "./address_facts.js";

const amount = (n, most) => typeof n === "number" && n > 0 && n <= most;
/** A figure as others get it: its source and date stand once, in sources. */
const figure = ({ eur_month, eur_m2, rows, pages }) => ({ eur_month, eur_m2, rows, pages });
const rangeOf = ({ low, middle, high }) => ({ low: figure(low), middle: { from: figure(middle.from), to: figure(middle.to) }, high: figure(high) });

async function rentFactsOf({ address, area, cold_rent, built } = {}) {
  if (!amount(area, 2_000)) return { ok: false, reason: "The size must be a number of square metres above 0." };
  if (!amount(cold_rent, 100_000)) return { ok: false, reason: "The cold rent must be a number of euros a month above 0." };
  if (built !== undefined && !isBuiltYear(built)) return { ok: false, reason: "The year built must be a year from 1850 to this year." };
  const { house, ...refusal } = await houseOf(address);
  if (!house) return refusal;
  const asked = rentFacts(house, get);
  const [place, ages] = await Promise.all([asked.place, asked.ages]);
  const flat = { rent: cold_rent, size: area, city: { place, ages }, ...(built !== undefined && { got: { built: { value: built } } }) };
  const { check } = rentOf(flat), cite = ({ source, date, reason }) => ({ source, date: date ?? null, ...(reason && { reason }) });
  return {
    ok: true, address: house.label,
    result: check.ok ? {
      range: rangeOf(check.range), position: check.distance.position, over_high: check.distance.over_high, under_low: check.distance.under_low, over_middle: check.distance.over_middle,
      ten_percent: { ...rangeOf(check.ten_percent), over: check.ten_percent.over }, settled: check.settled,
    } : null,
    ...(!check.ok && { reason: check.reason }),
    say: rentSays(flat).slice(0, -1),
    location: place.value ?? null, missing: rentMissing(flat), exceptions: exceptions().map(({ id, paragraph, links }) => ({ id, paragraph, link: links[0] })),
    sources: { table: { source: sourceOf(), date: MIETSPIEGEL.data_date, link: MIETSPIEGEL.sources[0] }, location: cite(place), block_ages: cite(ages) },
    last: LAST_LINE,
  };
}

export const RENT_FACTS = {
  name: "rent_check",
  description: "Compare a cold rent in Berlin with the official range of the Berliner Mietspiegel 2026, for an address, a size and, if known, the year built. Euros a month, each with its row and page, what is missing, and sources. A reason to ask, never legal advice or a verdict. Changes nothing and keeps nothing.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["address", "area", "cold_rent"],
    properties: {
      address: { type: "string", description: "A Berlin street with house number and, if known, the postcode." },
      area: { type: "number", description: "The size in m²." },
      cold_rent: { type: "number", description: "The cold rent in euros a month." },
      built: { type: "integer", description: "The year the house was built, if known." },
    },
  },
  execute: rentFactsOf,
};
