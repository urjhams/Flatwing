// What lane check gets for one flat (contract "Claim from a listing"): only what the page holds, nothing is read here.
import { planForCheck } from "../listing/check/plan_rooms.js";
import { cityOf, rentOf } from "../rent_agent.js";
import { mayAsk } from "../tasks/stages.js";
import { planOf } from "./plan.js";

// ponytail: the block's heat shares and years are known for the samples only; an added flat's claims of them say "ask"
function heatOf({ info }) {
  const shares = { gas: 0, district: 0, oil: 0, electric: 0 };
  const found = [...(info?.heat ?? "").matchAll(/(\d+)% (gas|district|oil|electric)/g)];
  for (const [, percent, kind] of found) shares[kind] = Number(percent);
  return found.length ? { value: shares, source: "Berlin heat plan, share of the block's use", date: null } : undefined;
}

export function claimData(state, flat, { claims = [], early = null } = {}) {
  const { check } = rentOf(flat) ?? {};
  const { low, high } = check?.range ?? {};
  // The thing each "asks for" claim stands for: what F4 found in the same words.
  const things = Object.fromEntries(claims.flatMap((claim) => {
    const line = claim.kind === "asks for" && early?.lines.find((one) => one.quote.includes(claim.quote) || claim.quote.includes(one.quote));
    return line ? [[claim.quote, line.thing]] : [];
  }));
  return {
    city: {
      house: flat.city?.house,
      ages: cityOf(flat)?.ages,
      range: low && high ? { value: { low: low.eur_month, high: high.eur_month, over_high: check.distance?.over_high }, source: high.source, date: high.date } : undefined,
      heat: heatOf(flat),
    },
    plan: planForCheck(planOf(state, flat.id), { sample: Boolean(flat.sample && !state.plans?.[flat.id]) }),
    wishes: {},
    things,
    mayAsk,
  };
}
