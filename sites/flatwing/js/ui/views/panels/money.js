// The monthly cost: where the figure is from, what it is made of, and the panel's lines.
import { SOURCES } from "../../../flats.js";
import { ADDED, heatingIn, notUsed, span, sumOf, UNCLEAR, UNSORTED } from "../../../cost.js";
import { rawFields, unclearMonth } from "../../store.js";
import { costOf } from "../../world_bridge.js";
import { eur } from "../html.js";
import { line, missing, more, src } from "./common.js";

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
/** Beside a warm rent: the cold rent and service charges the listing names, and heating where the three make that warm rent. */
function namedOf(flat) {
  const warm = warmOf(flat);
  if (warm === undefined) return undefined;
  const { rent, service, heat } = rawFields(flat);
  if (!rent || !service) return undefined;
  return [["Cold rent", rent], ["Service charges", service], ...(heat && Math.abs(rent + service + heat - warm) <= 1 ? [["Heating", heat]] : [])];
}
/** The monthly cost, with what it is made of: a warm rent from the listing, or the cold rent and two averages. */
export const moneyOf = once(monthOf);
function monthOf(flat) {
  const value = flat.facts.monthly_eur?.value, unclear = unclearMonth(flat);
  if (unclear) return { value: unclear.range, source: ADDED, date: null };
  if (value === undefined) return undefined;
  if (warmOf(flat) !== undefined) return { value, source: "The warm rent of the listing", date: null };
  if (addedOf(flat)) return { value, source: ADDED, date: null };
  const own = !flat.sample && flat.text && rawFields(flat).service !== undefined;
  const from = flat.sample ? SOURCES.monthly_eur : own ? { source: "The listing's cold rent and service charges, plus the national average heating cost 2025", date: "2025" }
    : { source: "The listing's cold rent, plus Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
  return { value, source: from.source, date: from.date };
}
/** What the month is made of, as shares for the capsule's donut, and whether a part of it is an average. */
export const costParts = once(partsOf);
function partsOf(flat) {
  if (warmOf(flat) !== undefined) return { about: false, parts: namedOf(flat)?.map(([, part]) => part) ?? [1] };
  const added = addedOf(flat);
  return added ? { about: false, parts: added.parts.map(([, part]) => part) } : { about: true, parts: costOf(flat).map(({ value }) => value) };
}

// The slices keep neutral colours: amber and red mean something else (BH-353).
const SLICES = ["#3f4a66", "#8f9ab5", "#c6ccda"];
/** The picture: a donut of the parts, and one row for each with where it is from. */
function donut(rows) {
  const total = rows.reduce((sum, [, amount]) => sum + amount, 0);
  let at = 0;
  const stops = rows.map(([, amount], i) => `${SLICES[i % 3]} ${Math.round((at / total) * 360)}deg ${Math.round(((at += amount) / total) * 360)}deg`);
  const row = ([title, amount, from], i) => `<div><span><i class="key-dot" style="background:${SLICES[i % 3]}"></i>${title}<small>${from}</small></span><b>${eur(amount)}</b></div>`;
  return `<i class="donut" aria-hidden="true" style="background:conic-gradient(${stops.join(",")})"></i><div class="near">${rows.map(row).join("")}</div>`;
}

export function money(flat, figure) {
  const service = !flat.sample && flat.text ? rawFields(flat).service : undefined;
  if (figure?.value == null && !flat.sample && flat.rent) return line(`Cold rent: ${eur(flat.rent)}. ${service ? `Service charges: ${eur(service)}. What heating adds` : "What the charges and heating add"} is not known.`)
    + more(missing(figure, "it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing."));
  if (figure?.value == null) return missing(figure, "it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing.");
  const { value } = figure, warm = warmOf(flat) !== undefined;
  const added = addedOf(flat), sums = added?.range ?? [added?.total], differs = added && warm && !sums.includes(value);
  const said = () => added.parts.map(([title, part]) => line(`${title}: ${eur(part)}.`)).join("");
  const source = line(src(figure));
  if (Array.isArray(value)) return line(`<b>${span(value)} a month</b>`) + line(added.unclear) + more(said() + source);
  const named = namedOf(flat), heat = named?.length === 2 ? rawFields(flat).heat : undefined;
  const short = named && Math.abs(named.reduce((sum, [, part]) => sum + part, 0) - value) > 1;
  // Parts that do not make the warm rent stand as the listing says them: nothing is added to make them fit.
  const apart = differs ? line(`${added.unclear ? `${added.unclear} ` : ""}Its cold rent${added.unclear === UNSORTED ? " and the costs it names" : ", service charges and heating"} add up to ${added.range ? span(added.range) : eur(added.total)}.`)
    : short ? line(`Its cold rent and service charges add up to ${eur(named[0][1] + named[1][1])}. The warm rent it gives is ${eur(value)}.`) : "";
  const rows = named ? named.map(([title, part]) => [title, part, "from the listing"])
    : warm ? [["Warm rent", value, "from the listing"]]
    : added ? added.parts.map(([title, part]) => [title, part, "from the listing"])
      : costOf(flat).map(({ title, value: part, said: listed }) => [title, part, listed ? "from the listing" : "average"]);
  // Beside a warm rent a heating figure that is no part of the sum says where it stands.
  const heating = (heat) => {
    if (heatingIn(flat.text) === "inside") return line(`Heating: ${eur(heat)}, already in the service charges.`);
    return line(`Heating: ${eur(heat)}.`) + (short ? "" : line(UNCLEAR));
  };
  const parts = warm ? line("The warm rent the listing gives, so no average is added.")
      + (named ? named.map(([title, part]) => line(`${title}: ${eur(part)}.`)).join("") + (heat ? heating(heat) : "") : (flat.rent ? line(`Cold rent: ${eur(flat.rent)}.`) : "") + apart)
    : added ? said() + (added.inside ? line(`Heating: ${eur(added.inside)}, already in the service charges.`) : "")
      : costOf(flat).map(({ title, value: part, said: listed }) => line(`${title}: ${eur(part)}${listed ? "" : ", an average"}.`)).join("");
  return donut(rows) + (named ? apart : "") + more(line(`<b>${eur(value)} a month, all in</b>`) + parts + source);
}
