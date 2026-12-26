// The parts of fit.js that read no sentences: the figures of the city (floor, rent, heating) and the answers of the card and
// the company. A figure is a reference, not proof: its sign asks, and carries its source and date.
import { quoteOf, sentencesOf } from "./read_input.js";
import { FUEL, HEAT_NAME } from "./fit_words.js";

const FAR_BELOW = 0.7; // of the rent per m2 that others nearby ask

const UNSTATED = false; // the figure differs, but no line of the listing says so: no sign, and nothing was compared

export const sign = (id, kind, check, quote, from, says, source) => ({ id, kind, check, quote, from, says, source });

/** A sign that rests on a city figure also carries the date of that figure. */
function citySign(check, kind, quote, says, source, date) {
  return { ...sign(check, kind, check, quote, "listing", says, source), date: date ?? null };
}

/** The sentence of the listing that holds the first match, or the lines around a match that no one sentence holds. */
function lineWith(text, pattern) {
  const sentence = sentencesOf(text).find((s) => pattern.test(s));
  if (sentence) return quoteOf(sentence, pattern);
  const m = pattern.exec(text);
  if (!m) return undefined;
  const end = text.indexOf("\n", m.index + m[0].length);
  return text.slice(text.lastIndexOf("\n", m.index) + 1, end < 0 ? text.length : end).trim();
}

/** BH-034: a floor above the house, one level allowed for the attic. Soft until another hard sign joins it. */
export function floorSign(text, listed, { floors: register, floors_date }, red) {
  if (listed == null || register == null || listed <= register + 1) return null;
  const n = "(?<!\\d)" + listed;
  const stated = new RegExp(n + "(?:\\.\\s*(?:OG|Obergeschoss|Stock|Etage)|(?:st|nd|rd|th) floor)|\\b(?:Etage|Floor)\\s*:?\\s*" + listed + "(?!\\d)", "i");
  const quote = lineWith(text, stated);
  if (!quote) return UNSTATED;
  const says = "The listing says floor " + listed + ", the city counts " + register + " floors for the house. Floors are sometimes added. Ask when.";
  return citySign("floor", red ? "hard" : "soft", quote, says, "Berlin city register of buildings (ALKIS, field aog)", floors_date);
}

/** The line of the listing that holds this figure, written the German or the English way. */
function rentLine(text, euros) {
  const holds = (line) => (line.match(/\d[\d.,]*/g) || []).some((n) => +n.replace(/\.(?=\d{3})/g, "").replace(",", ".") === euros);
  const lines = sentencesOf(text).filter(holds), named = /kalt|cold|rent|miete/i;
  const line = lines.find((l) => named.test(l)) ?? lines[0];
  return line && quoteOf(line, named);
}

/**
 * BH-036 for an added address, where no source gives the rents asked nearby: low is a rent nearer to the bottom of the
 * official range than to its middle. The soft sign says whether it is still inside the range.
 */
function officialSign(text, flat, perMetre, { low, middle, source, date }) {
  if (perMetre >= (low + middle) / 2) return null;
  const quote = rentLine(text, flat.rent);
  if (!quote) return UNSTATED;
  const says = `The rent is low. It is ${perMetre < low ? "under" : "still inside"} the official range. See the flat first.`;
  return citySign("rent_official", "soft", quote, says, source, date);
}

/** BH-036: an honest cheap flat gets a soft sign, and hears when it is still inside the rent index. */
export function rentSign(text, flat, rent) {
  if (!flat.rent || !flat.size || !(rent?.nearby || rent?.official)) return null;
  const perMetre = flat.rent / flat.size;
  if (!rent.nearby) return officialSign(text, flat, perMetre, rent.official);
  if (perMetre >= rent.nearby * FAR_BELOW) return null;
  const quote = rentLine(text, flat.rent);
  if (!quote) return UNSTATED;
  let says = "Far below what others nearby ask per m².";
  const [low, high] = rent.index ?? [];
  let source = "Rents asked nearby";
  if (perMetre <= high) {
    says += perMetre < low ? " It is also under the rent index range." : " It is still inside the rent index.";
    source += " and the Berlin rent index (" + (rent.index_date ?? "date not known") + ")";
  }
  says += " See the flat first.";
  return citySign("rent_low", "soft", quote, says, source, rent.nearby_date);
}

/** SPEC table: the kind of heating differs. The city's figure is for the block, so it stays soft. */
export function heatingSign(text, listed, { heating: block, heating_date }) {
  const own = FUEL[listed];
  if (!own || !block || own === block) return null;
  const quote = lineWith(text, /Gas-?etagenheizung|Fernwärme/i);
  if (!quote) return UNSTATED;
  const says = "The listing names " + HEAT_NAME[own] + ", the city has " + (HEAT_NAME[block] ?? block) + " for the block. Ask which it is.";
  return citySign("heating", "soft", quote, says, "Berlin heat plan (waermeplanung), a figure for the block", heating_date);
}

/** SPEC table: the answers site knows the code from another listing; a listed company does not know the flat. */
export function answerSigns(text, card, company) {
  const signs = [];
  const lineOf = (words) => lineWith(text, words) ?? "";
  if (card?.otherListing) {
    signs.push(sign("other_listing", "hard", "other_listing", lineOf(/\bFW-\w+|\bcode\b/i), "card", "This code belongs to another listing. The text may be copied.", "The answers site"));
  }
  if (company?.onList && company.knows === false) {
    signs.push(sign("company_unknown", "hard", "company_unknown", lineOf(new RegExp(company.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")), "company", company.name + " does not know this flat.", "The agent of " + company.name));
  }
  return signs;
}

/** The checks that had a figure on both sides, less those whose difference no line states (found = what each check gave).
    Without one the page may not say that nothing contradicts the city. */
export function comparedWith(flat, house, rent, found) {
  return [
    flat.floor != null && house.floors != null && "floor",
    flat.rent && flat.size && (rent?.nearby || rent?.official) && "rent", // the range in flats.js alone compares nothing
    FUEL[flat.heating] && house.heating && "heating",
  ].filter((check) => check && found[check] !== UNSTATED);
}
