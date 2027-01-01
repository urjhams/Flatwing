// The monthly cost: where the figure is from, what it is made of, and the panel's lines.
import { SOURCES } from "../../../flats.js";
import { ADDED, notUsed, span, sumOf, UNSORTED } from "../../../cost.js";
import { rawFields, unclearMonth } from "../../store.js";
import { costOf } from "../../world_bridge.js";
import { eur } from "../html.js";
import { line } from "./common.js";

// The warm rent the listing or the visitor gives, and the sum of the listing's three parts (cost.js).
const warmOf = (flat) => (!flat.sample && flat.text ? rawFields(flat).warm : undefined);
const addedOf = (flat) => (!flat.sample && flat.text ? sumOf(rawFields(flat), flat.text) : undefined);

/** The line for a warm rent that the page did not use, because the listing's own figures are higher. */
export const refusedOf = (flat) => { const said = !flat.sample && flat.text ? notUsed(rawFields(flat)) : ""; return said && line(said); };

// The tiles, the capsule and the panel all ask for it at each redraw, and a listing's text takes long to parse.
// A flat is never changed in place, so once for each flat is enough.
const once = (work) => {
  const done = new WeakMap();
  return (flat) => (done.has(flat) ? done.get(flat) : done.set(flat, work(flat)).get(flat));
};
/** The monthly cost, with what it is made of: a warm rent from the listing, or the cold rent and two averages. */
export const moneyOf = once(monthOf);
function monthOf(flat) {
  const value = flat.facts.monthly_eur?.value, unclear = unclearMonth(flat);
  if (unclear) return { value: unclear.range, source: ADDED, date: null };
  if (value === undefined) return undefined;
  if (warmOf(flat) !== undefined) return { value, source: "The warm rent of the listing", date: null };
  if (addedOf(flat)) return { value, source: ADDED, date: null };
  const from = flat.sample ? SOURCES.monthly_eur : { source: "The listing's cold rent, plus Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
  return { value, source: from.source, date: from.date };
}
/** What the month is made of, as shares for the capsule's donut, and whether a part of it is an average. */
export const costParts = once(partsOf);
function partsOf(flat) {
  if (warmOf(flat) !== undefined) return { about: false, parts: [1] };
  const added = addedOf(flat);
  return added ? { about: false, parts: added.parts.map(([, part]) => part) } : { about: true, parts: costOf(flat).map(({ value }) => value) };
}

export function money(flat, value) {
  const added = addedOf(flat), sums = added?.range ?? [added?.total], differs = added && warmOf(flat) !== undefined && !sums.includes(value);
  const said = () => added.parts.map(([title, part]) => line(`${title}: ${eur(part)}.`)).join("");
  if (Array.isArray(value)) return line(`<b>${span(value)} a month</b>`) + said() + line(added.unclear);
  const parts = warmOf(flat) !== undefined ? line("The warm rent the listing gives, so no average is added.") + (flat.rent ? line(`Cold rent: ${eur(flat.rent)}.`) : "")
      + (differs ? line(`${added.unclear ? `${added.unclear} ` : ""}Its cold rent${added.unclear === UNSORTED ? " and the costs it names" : ", service charges and heating"} add up to ${added.range ? span(added.range) : eur(added.total)}.`) : "")
    : added ? said() + (added.inside ? line(`Heating: ${eur(added.inside)}, already in the service charges.`) : "")
      : costOf(flat).map(({ title, value: part }) => line(`${title}: ${eur(part)}${title === "Rent" ? "" : ", an average"}.`)).join("");
  return line(`<b>${eur(value)} a month, all in</b>`) + parts;
}
