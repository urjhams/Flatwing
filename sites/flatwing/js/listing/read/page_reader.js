// Lane read: the page's own reader of a listing. Plain words, no model and no network. It finds less than a model
// does, and every quote is a whole sentence or line of the listing.
import { sentencesOf, thisFlat } from "../../read_input.js";

/** The closed list of the contract "Claim from a listing": each kind with its places, the first is the default. */
export const KINDS = {
  size: ["flat"], rooms: ["flat"], floor: ["flat"], rent: ["flat"], heating: ["building"], "year built": ["building"],
  balcony: ["flat", "street side", "yard side", "roof", "ground floor"], quiet: ["flat", "street side", "yard side"],
  sun: ["flat", "street side", "yard side", "roof"], way: ["building"], nearby: ["building"], pets: ["about you"], "asks for": ["about you"],
};

// For each kind its words, the surest first: a labelled line ("Zimmer: 3") wins over a headline ("3 Zimmer in ...").
// ponytail: one claim per kind, the first sentence of the surest word. More needs the model.
const WORDS = {
  rent: [/(?:kalt|warm)miete\b.*\d/i, /(?:cold|warm|monthly) rent\b.*\d/i, /\bmiete\b.*\d/i],
  size: [/(?:wohnfl(?:ä|ae)che|living (?:area|space))\b.*\d/i, /\d\s*(?:m²|m2\b|qm\b|sqm\b)/i],
  rooms: [/^(?:zimmer|rooms)\s*:\s*\d/i, /\d\s*-?\s*(?:zimmer|rooms?\b)/i],
  floor: [/^(?:etage|stockwerk|geschoss|floor)\s*:/i, /\d\.\s*(?:OG|Obergeschoss|Etage|Stock)\b|\b(?:Erdgeschoss|EG|Dachgeschoss|DG)\b|\b(?:\d+(?:st|nd|rd|th)|ground|top) floor\b/],
  heating: [/heizung|fernw(?:ä|ae)rme|w(?:ä|ae)rmepumpe|\bheating\b/i],
  "year built": [/(?:baujahr|erbaut|built(?: in)?)\b.*\b(?:1[6-9]|20)\d\d\b/i],
  balcony: [/balkon|loggia|terrasse|\bgarten|balcony|terrace|\bgarden/i],
  quiet: [/\bruhig|\bquiet/i],
  sun: [/sonnig|lichtdurchflutet|viel licht|\bsunny\b/i, /\bhell(?:e[rsnm]?)?\b|\bbright\b/i],
  way: [/\b[US]-Bahn|\btram\b|stra(?:ß|ss)enbahn|haltestelle|\bbahnhof|minuten? (?:zu|bis)|minutes? to\b/i],
  nearby: [/supermarkt|einkauf|\bkita|\bschule|\bpark\b|supermarket|\bshops?\b|\bschool/i],
  pets: [/haustier|\bhund|\bkatze|\bpets?\b|\bdogs?\b|\bcats?\b/i],
  // ponytail: a short list of its own. The full word list is lane tasks' (ASK_WORDS, BH-234), and F4 runs it on every listing.
  "asks for": [/ausweis|schufa|gehaltsnachweis|selbstauskunft|\bID (?:copy|card)|\bpassport|payslip/i],
};

const SIDE = { "yard side": /\bhof|courtyard|\byard/i, "street side": /stra(?:ß|ss)e|\bstreet/i };

/** The claims that plain words find in a listing: { quote, kind, place }, and no result. */
export function pageClaims(text) {
  const sentences = sentencesOf(thisFlat(String(text ?? "")));
  return Object.entries(WORDS).flatMap(([kind, words]) => {
    for (const word of words) {
      const quote = sentences.find((s) => word.test(s));
      if (quote) return [{ quote, kind, place: KINDS[kind].find((place) => SIDE[place]?.test(quote)) ?? KINDS[kind][0] }];
    }
    return [];
  });
}
