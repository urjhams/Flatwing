// Asks Lindenhof Homes about one flat.
import { PARTNER } from "./partner-config.js";
import { askPartner } from "./partner.js";

const REF = /^[A-Z]{2}-[0-9]{3}$/;
const FACTS = { building: "string", bedroom: "string", floor: "number", pets: "string", viewings: "string", as_of: "string" };

/**
 * Ask the owner about one flat and show the answer. The page's buttons and the ask_owner
 * action both call this.
 *
 * :param ref: The flat number.
 * :param allowed: True only when the runtime's own dialog already asked the visitor.
 * :return: { ok, ref, known, ... } or { ok: false, reason }.
 */
export async function askOwner(ref, { allowed = false } = {}) {
  if (!REF.test(ref)) return { ok: false, field: "ref", reason: "That is not a flat number." };
  const output = document.querySelector("#answer");
  const result = await askPartner({
    partner: PARTNER, action: "check_unit", args: { refs: [ref] }, output, allowed,
    check: reply => {
      const unit = reply?.units?.[0];
      if (reply?.units?.length !== 1 || unit?.ref !== ref || typeof unit.known !== "boolean") throw new Error("The partner's answer has another shape.");
      if (unit.known && !Object.entries(FACTS).every(([key, type]) => typeof unit[key] === type)) throw new Error("The partner's answer lacks a fact.");
    },
  });
  if (!result.ok) return result;
  const [unit] = result.reply.units;
  if (!unit.known) {
    // check_unit sends no as_of for an unknown flat, so this is the time we got the answer.
    const as_of = new Date().toLocaleString("sv-SE").slice(0, 16);
    output.textContent = `${PARTNER.name}: not known (as of ${as_of})`;
    return { ok: true, source: PARTNER.name, ref, known: false, as_of };
  }
  const { building, bedroom, floor, pets, viewings, as_of } = unit;
  output.textContent = `${PARTNER.name}: ${ref} is known. Building ${building}, bedroom to the ${bedroom}, floor ${floor}, pets: ${pets}, viewings: ${viewings} (as of ${as_of})`;
  return { ok: true, source: PARTNER.name, ref, known: true, building, bedroom, floor, pets, viewings, as_of };
}
