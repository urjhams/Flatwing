// What the page holds for one sample flat, as lane check gets it (contract "Claim from a listing"). It asserts nothing.
import { FLATS } from "../../../flats.js";
import { cityOf, rentOf } from "../../../rent_agent.js";
import { mayAsk } from "../../../tasks/stages.js";
import { withListing } from "../../../ui/samples.js";

export const sampleOf = (ref) => withListing(FLATS.find((f) => f.ref === ref));

export async function dataOf(flat, { things = {} } = {}) {
  const { planForCheck } = await import("../plan_rooms.js"); // lane check has not built it
  const { planOf } = await import("../../../ui/plan.js");
  const sample = withListing(flat);
  const { check } = rentOf(sample);
  const shares = { gas: 0, district: 0, oil: 0, electric: 0 };
  for (const [, percent, kind] of flat.info.heat.matchAll(/(\d+)% (gas|district|oil|electric)/g)) shares[kind] = Number(percent);
  return {
    city: {
      house: sample.city.house,
      ages: cityOf(sample).ages,
      range: { value: { low: check.range.low.eur_month, high: check.range.high.eur_month, over_high: check.distance.over_high }, source: check.range.high.source, date: check.range.high.date },
      heat: { value: shares, source: "Berlin heat plan, share of the block's use", date: null },
    },
    plan: planForCheck(planOf({}, flat.id), { sample: true }),
    wishes: {},
    things,
    mayAsk,
  };
}
