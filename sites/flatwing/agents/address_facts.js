// What the city knows about one Berlin address. It needs no page and reads no visitor data, so the page
// (site-actions.js) and other sites (bridge/bridge-actions.js) share it. BH-020.
import * as berlin from "../js/berlin.js";
import { nightOf } from "../js/walls.js";

const ALEXANDERPLATZ = "900100003";
export const get = async (url) => {
  const reply = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!reply.ok) throw new Error(`the city answered ${reply.status}`);
  return reply.json();
};

/** The next Tuesday at 08:30, as the page asks it. */
function tuesday() {
  const day = new Date();
  day.setDate(day.getDate() + ((9 - day.getDay()) % 7 || 7));
  day.setHours(8, 30, 0, 0);
  return day.toISOString();
}

// The police table has 17 groups for ten years. The answer goes into a model call of at most 16,000 characters
// (SPEC section 8), so it keeps what the page shows: three groups of the latest year, and street robbery by year.
const ROBBERY = "Straßenraub, Handtaschen-raub";
function short({ value, ...figure }) {
  if (!value?.years) return { ...figure, value };
  const year = Math.max(...Object.keys(value.years).map(Number));
  const latest = value.years[year];
  return {
    ...figure,
    value: {
      name: value.name, year,
      street_robbery: latest[ROBBERY], break_ins: latest["Wohnraumeinbruch"], bike_theft: latest["Fahrraddiebstahl"],
      street_robbery_by_year: Object.fromEntries(Object.entries(value.years).map(([y, row]) => [y, row[ROBBERY]])),
    },
  };
}
// Where things stand is for the page's own picture. What other sites get is the figure (docs/agent/CONTRACTS.md).
const bare = ({ places, ...figure }) => figure;

/** What the night figure is (D-020). */
export const OUTSIDE = "outside the wall, traffic only, the average from 22:00 to 6:00";
/** The street in front has a figure that may count (D-018). */
export const isCalculated = (noise) => nightOf(noise, "street") !== null;
/** Why the night figure of an address does not count, in plain words. */
export const notCalculated = (noise) => (noise.street?.calculated === false ? "street side not calculated by the city: the figure is only traffic from further away"
  : noise.street === null ? "the city has no point on the street side: the figure is of another wall and may be only traffic from further away"
  : "it could not be checked whether the city calculated the street side: the figure may be only traffic from further away");
/** The back of such a house can have a calculated road of its own: its figure is no traffic from further away. */
export const calculatedBack = ({ yard }) => (yard?.calculated === true ? `; yard side ${yard.db} dB (${yard.faces}), its road is calculated` : "");
/** What to do then. */
export const NEXT_STEP = "ask the owner about the bedroom side and the night noise, or visit on a Friday after 22:00";

/**
 * The night noise for other sites, with what it means. Where the city did not calculate the street, or that is not known, no
 * figure is called quiet (D-018). There is no estimate for the room: other sites get only the outside figure (D-020).
 */
function noiseOf(noise) {
  const { value, ...figure } = bare(noise);
  if (!value) return { value, ...figure };
  if (isCalculated(value)) return { value, means: OUTSIDE, ...figure };
  const { quiet, ...rest } = value;
  return { value: rest, means: `${notCalculated(value)}${calculatedBack(value)}. It is ${OUTSIDE}.`, next_step: NEXT_STEP, ...figure };
}
const COUNTED = "Cases per 100,000 residents in the police area. Areas with many visitors look worse, because the count is per resident.";

/** The one house of an address that somebody else's site names: { house }, or the refusal. Also for rent_facts.js. */
export async function houseOf(address) {
  if (typeof address !== "string" || !address.trim()) return { ok: false, reason: "Give a Berlin street with a house number." };
  let matches;
  try {
    matches = await berlin.findAddress(address.slice(0, 200), get);
  } catch {
    return { ok: false, reason: "The city's address register could not be read. Try again later." };
  }
  if (!matches.length) return { ok: false, reason: "The city's address register has no such address." };
  // The page opens such a house and says the right postcode. Here a named postcode is part of the question.
  if (matches.some((m) => m.asked)) return { ok: false, reason: "The register has this street and number under another postcode.", matches: matches.map((m) => m.label) };
  if (matches.length > 1) return { ok: false, reason: "That address exists more than once. Add the postcode.", matches: matches.map((m) => m.label) };
  return { house: matches[0] };
}

async function addressFacts({ address } = {}) {
  const { house: a, ...refusal } = await houseOf(address);
  if (!a) return refusal;
  const [noise, kitas, school, transport, safety] = await Promise.all([
    berlin.nightNoise(a.at, get), berlin.kitas(a.at, get), berlin.primarySchool(a.at, get),
    berlin.minutesTo(a.lonLat, ALEXANDERPLATZ, tuesday(), get), berlin.crime(a.area, get),
  ]);
  return {
    ok: true, address: a.label, noise: noiseOf(noise), kitas: bare(kitas), school: bare(school), transport: { to: "Alexanderplatz, the city centre", ...bare(transport) },
    safety: { counted: COUNTED, area: short(safety.area), berlin: short(safety.berlin) },
  };
}

export const ADDRESS_FACTS = {
  name: "address_facts",
  description: "What Berlin knows about one address: night noise, Kitas, school, the way to Alexanderplatz, the city centre, and police figures, with sources and dates.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["address"],
    properties: { address: { type: "string", description: "Street, house number, postcode if known." } },
  },
  execute: addressFacts,
};
