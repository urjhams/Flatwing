// F3: the evidence of a claim that differs, and which statement the data fits (BH-187 to BH-189). Code only.
import { checkClaims, heatKind, planName, yearOf } from "./check_claims.js";

const some = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const SENTENCE = {
  floor: (quote, { city }) => `The city's register has ${some(city.house.value.floors, "floor")} for this building.`,
  "year built": (quote) => `The city's count has no house of ${yearOf(quote)} in this block.`,
  heating: (quote) => `The city's heat plan shows no ${heatKind(quote)} heating in this block.`,
  rooms: (quote, { plan }) => `${capital(planName(plan))} has ${some(plan.rooms, "room")}.`,
  size: (quote, { plan }) => `The rooms of ${planName(plan)} add up to ${plan.area} m².`,
};

/**
 * What would be sent to the owner, or null. Never for a wish or for a claim about the visitor, which stay on the device,
 * and never for a rent: the listing states its own rent.
 */
export function evidence(claim, data) {
  const { quote, kind, place, result, source, date } = claim;
  if (result !== "differs" || source === "your wish" || place === "about you" || !SENTENCE[kind] || (!data.plan && (kind === "rooms" || kind === "size"))) return null;
  return { quote, kind, data: SENTENCE[kind](quote, data), source, date };
}

/** "the listing", "the owner", "neither" or "not known"; "does not know this flat" compares nothing. */
export function whichFits(claim, owner, data) {
  if (owner.known === false) return "does not know this flat";
  // The same code checks both. A wish is no data, so it is left out.
  const [listing, theirs] = checkClaims([claim, { ...claim, quote: owner.statement }], { ...data, wishes: {} }).map((c) => c.result);
  if (theirs === "differs") return listing === "fits" ? "the listing" : listing === "differs" ? "neither" : "not known";
  return theirs === "fits" && listing === "differs" ? "the owner" : "not known";
}
