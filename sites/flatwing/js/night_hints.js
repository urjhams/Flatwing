// Reasons to ask or to visit at night: bars, pubs and clubs nearby and cobblestones on the house's own street, from
// OpenStreetMap (data/baked/night.json, scripts/bake_night.mjs), and tram tracks in front, from the city's road data. They are
// words for the page: never a figure of loudness, and no part of the ranking (part N4 of the plan of 2026-12-25).
// No page in here. Coordinates are metres, east and north (EPSG:25833).
import { noiseSides, sideOf, wallsOf } from "./walls.js";

const WHY = "a reason to ask or to visit at night";
const NEARBY = 100, OWN_STREET = 60; // metres
const FILE = new URL("../data/baked/night.json", import.meta.url);
const TRACKS = "https://gdi.berlin.de/services/wfs/ua_stratlaerm_2022";
const TRAM_SOURCE = { source: `City of Berlin, layer ua_stratlaerm_2022:de_strassen_oberirdischeubahn2022, ${TRACKS}`, date: "2022" };

/** The street in an address or its label: what stands before the house number. */
export const streetIn = (label) => /^(.*?)\s+\d+\s*[a-z]?\s*(?:,|$)/i.exec(label)?.[1] ?? label.split(",")[0].trim();
const plain = (street) => street.toLowerCase().replace(/str(?:\.|asse\b)/g, "straße").replace(/[\s-]+/g, " ").trim();

/** Metres from a point to a line of the file: its first corner, then the way to each next one. */
function toLine([x, y], line) {
  let [a, b] = line, best = Math.hypot(x - a, y - b);
  for (let i = 2; i < line.length; i += 2) {
    const dx = line[i], dy = line[i + 1], k = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a - k * dx, y - b - k * dy));
    a += dx; b += dy;
  }
  return best;
}

/**
 * The hints for a house: [{ text, why, source, date }]. at: the address. street: the name of its street. tram: what
 * tramInFront() says. baked: the file, or null without it. What is not there is not mentioned: no hint does not mean a calm night.
 */
export function hintsNear({ at, street, tram }, baked) {
  const from = { source: "© OpenStreetMap contributors (ODbL)", date: baked?.date }, hints = [];
  const say = (text, { source, date } = from) => hints.push({ text, why: WHY, source, date });
  const near = (baked?.bars ?? []).filter(([, east, north]) => Math.hypot(east - at[0], north - at[1]) <= NEARBY);
  const clubs = near.filter(([kind]) => kind === "nightclub").length, bars = near.length - clubs;
  if (bars) say(`${bars} ${bars === 1 ? "bar or pub" : "bars or pubs"} within ${NEARBY} m`);
  if (clubs) say(`${clubs} ${clubs === 1 ? "club" : "clubs"} within ${NEARBY} m`);
  const own = street ? Object.entries(baked?.cobbles ?? {}).filter(([name]) => plain(name) === plain(street)).flatMap(([, lines]) => lines) : [];
  if (own.some((line) => toLine(at, line) <= OWN_STREET)) say("cobblestones on this street");
  if (tram === true) say("tram tracks in front", TRAM_SOURCE);
  return hints;
}

/**
 * Whether tram tracks run in front of the street side of a house, by the rule for its calculated road (js/walls.js). Null
 * when that is not known. ground: what world/near.js gives for the house. get: fetches a URL and gives the parsed JSON.
 */
export async function tramInFront(ground, get) {
  if (!ground) return null;
  try {
    const { centre: [x, y], outline, street, around } = ground;
    const { features } = await get(`${TRACKS}?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&count=200&typeNames=ua_stratlaerm_2022:de_strassen_oberirdischeubahn2022&cql_filter=${encodeURIComponent(`DWITHIN(geom,POINT(${x} ${y}),120,meters)`)}`);
    // noiseSides() asks for a point on the side and for roads with cars: here a wall's middle and the tracks stand in for them.
    const points = wallsOf(outline).filter((w) => sideOf(w, street) === "street").map(({ mid }) => ({ x: mid[0], y: mid[1], ges_n: 0 }));
    const roads = features.filter((f) => f.properties.gruppe_txt === "Tram").map((f) => ({ ...f, properties: { kfz: 1 } }));
    return noiseSides({ points, outlines: [outline], street, roads, houses: [outline, ...around.map((b) => b.outline)] }).street?.calculated === true;
  } catch {
    return null;
  }
}

let file; // read once, when the night noise panel first opens
const readFile = (get) => (file ??= get(FILE).catch((error) => {
  file = undefined; // read again next time
  throw error;
}));

/**
 * Everything for the panel of one address: { hints, reason }. reason says what could not be read. It never rejects.
 * place: { at, label, ground }, the address, its label ("Weserstraße 50, 12045 Neukölln") and the ground of its house, if there is one.
 */
export async function nightHints({ at, label, ground = null }, { get, load = () => readFile(get) }) {
  const [baked, tram] = await Promise.all([load().then((read) => (Array.isArray(read?.bars) && read.cobbles ? read : null), () => null), tramInFront(ground, get)]);
  const missing = [!baked && "The list of bars and cobblestones could not be read.", ground && tram === null && "The tram tracks could not be read."].filter(Boolean);
  return { hints: hintsNear({ at, street: streetIn(label), tram }, baked), ...(missing.length && { reason: missing.join(" ") }) };
}
