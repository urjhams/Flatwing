// F1: code holds every claim against the city data, the floor plan, the visitor's wishes and the stage table
// (contract "Claim from a listing", BH-180 to BH-186 and BH-332 to BH-336). No model. What cannot decide says "ask".

// "1.080" and "1,080" are 1080; "75,6" is 75.6.
const number = (text) => Number(text.replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", "."));
/** The one figure that the patterns find in the words, else undefined: two different figures decide nothing. */
function only(words, ...patterns) {
  for (const pattern of patterns) {
    const found = new Set([...words.matchAll(pattern)].map((m) => number(m.slice(1).find(Boolean))));
    if (found.size) return found.size === 1 ? [...found][0] : undefined;
  }
}

const STOREY = [/(?<![\d.,])(\d{1,2})(?:\.\s*(?:OG|Obergeschoss|Stock|Etage)|(?:st|nd|rd|th) floor)/giu, /(?<!\p{L})(?:Etage|Floor|Stockwerk)\s*:?\s*(\d{1,2})(?!\d)/giu];
const storey = (words) => only(words, ...STOREY) ?? (/(?<!\p{L})(?:EG|Erdgeschoss|ground floor)(?!\p{L})/iu.test(words) ? 0 : undefined);
export const yearOf = (words) => only(words, /(?<!\d)((?:1[6-9]|20)\d\d)(?!\d)/g);
const HEAT = { gas: /gas/iu, district: /fernwärme|fernheizung|district heating/iu, oil: /(?<!\p{L})(?:öl|oil)|heizöl/iu, electric: /nachtspeicher|elektro|strom|electric/iu };
export const heatKind = (words) => {
  const named = Object.keys(HEAT).filter((kind) => HEAT[kind].test(words));
  return named.length === 1 ? named[0] : undefined;
};
const EUROS = /(\d[\d.,]*\d|\d)(?:,-)?\s*(?:€|EUR(?!\p{L})|euros?)|(?:€|EUR)\s*(\d[\d.,]*\d|\d)/giu;
const COLD = /kalt|cold|netto|grundmiete|base rent/iu, NOT_COLD = /warm|brutto|gesamt|total/iu;
const COST = /neben|betriebs|heiz|umlage|(?<!\p{L})(?:NK|BK|HK)(?!\p{L})|charges|utilities|heating/iu;

const held = (result, { source, date }) => ({ result, source, date: date ?? null });
const ASK = { result: "ask" };
const ANSWERS = { allowed: "fits", "not yet": "too early", "not allowed": "not allowed", "not at viewing": "not allowed" };
export const planName = (plan) => (plan.sample ? "the sample's plan" : "your floor plan");

// One function for each kind that something the page holds can decide. Every other kind is a thing to ask.
const RULES = {
  size(quote, { plan }) {
    const listed = only(quote, /(\d[\d.,]*\d|\d)\s*(?:m²|m2|qm|sqm)/giu, /(\d[\d.,]*\d|\d)/g);
    // A plan scaled from the listing's own size proves nothing about that size (BH-332).
    if (!listed || !plan?.all_rooms_read || !["bar", "dimensions"].includes(plan.scale)) return ASK;
    const off = (Math.abs(plan.area - listed) * 100) / listed;
    return held(off <= 5 ? "fits" : off > 10 ? "differs" : "ask", { source: planName(plan) });
  },
  rooms(quote, { plan }) {
    const listed = only(quote, /(\d+(?:[.,]\d+)?)/g);
    if (!Number.isInteger(listed) || !plan?.all_rooms_read || plan.unclear) return ASK;
    return held(plan.rooms === listed ? "fits" : "differs", { source: planName(plan) });
  },
  floor(quote, { city }) {
    const listed = storey(quote), floors = city.house?.value?.floors;
    if (listed === undefined || !floors) return ASK;
    // The floors count the ground floor. A storey equal to them can be an attic, which the register leaves out.
    return held(listed < floors ? "fits" : listed > floors ? "differs" : "ask", city.house);
  },
  rent(quote, { city, wishes }) {
    const asked = only(quote, EUROS), cold = COLD.test(quote);
    if (asked === undefined || (COST.test(quote) && !cold && !NOT_COLD.test(quote))) return ASK;
    if (wishes.rent_limit) return held(asked > wishes.rent_limit ? "differs" : "fits", { source: "your wish" });
    const { over_high: over, words } = city.range?.value ?? {};
    if (NOT_COLD.test(quote) && !cold) return ASK; // the official range is for the cold rent
    // A new house never "differs": the rent verdict's own sentence stands instead (BH-353).
    if (words) return { ...held("ask", city.range), words };
    if (!over) return ASK;
    return held(over.from > 0 ? "differs" : over.to > 0 ? "ask" : "fits", city.range);
  },
  heating(quote, { city }) {
    const shares = city.heat?.value;
    if (!shares) return ASK;
    const kind = heatKind(quote), whole = shares.gas + shares.district + shares.oil + shares.electric >= 99;
    return held(kind && shares[kind] >= 95 ? "fits" : kind && shares[kind] === 0 && whole ? "differs" : "ask", city.heat);
  },
  "year built"(quote, { city }) {
    const year = yearOf(quote), spans = city.ages?.value?.built;
    if (!year || !spans?.length) return ASK;
    const there = spans.some(({ from, to }) => (from ?? 0) <= year && year <= (to ?? 9999));
    // A house newer than the city's data is not in it.
    return held(there ? "fits" : year > Number.parseInt(city.ages.date, 10) ? "ask" : "differs", city.ages);
  },
  "asks for"(quote, { things, mayAsk }) {
    const thing = things?.[quote];
    const { answer, file, page } = thing ? mayAsk("viewing", thing) : {};
    return ANSWERS[answer] ? held(ANSWERS[answer], { source: `${file}, page ${page}` }) : ASK;
  },
};

export function checkClaims(claims, data) {
  const holds = { ...data, city: data.city ?? {}, wishes: data.wishes ?? {} };
  return claims.map(({ quote, kind, place }) => ({ quote, kind, place, ...(RULES[kind]?.(quote, holds) ?? ASK) }));
}
