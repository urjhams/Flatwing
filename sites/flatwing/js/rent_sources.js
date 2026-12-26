// Where the rent check (js/rent.js) gets its facts: the baked table, the city's location class and block ages, and
// GUTHMANN's asking rents. No model and no storage. Shapes: docs/agent/CONTRACTS.md, "Rent check".
import { contains, distance, figure, limited, near, parseAddress, quote, url, WFS } from "./berlin.js";
import { classesFor } from "./rent.js";

/** The official table for rentCheck and rowsFor. `get` fetches a URL and returns parsed JSON. */
export async function loadTable(get) {
  const table = await limited(get)(new URL("../data/baked/mietspiegel2026.json", import.meta.url).href);
  if (table?.rows?.length !== 189) throw new Error("the rent table could not be read");
  return table;
}

/** The features of an answer. The city's firewall refuses with status 200 and a page of HTML, which is no answer. */
const features = (answer) => {
  if (!Array.isArray(answer?.features)) throw new Error("no features");
  return answer.features.map((f) => ({ ...f.properties, geometry: f.geometry }));
};

const PLACES = "wohnlagenadr2026";
export const PLACES_SOURCE = `Wohnlagen nach Adressen zum Berliner Mietspiegel 2026, City of Berlin, ${WFS}/${PLACES}`;

/** The location class and the part of the city: value { wohnlage, part }. `address` is one of findAddress. */
export async function wohnlageOf(address, { get }) {
  const a = parseAddress(address?.label ?? "");
  if (!a?.plz) return { value: null, source: PLACES_SOURCE, reason: "without a street, a house number and a postcode the location class cannot be looked up" };
  const filter = [`strasse=${quote(a.street)}`, `hnr=${quote(String(a.number).padStart(3, "0") + (a.suffix ?? ""))}`, `plz=${quote(a.plz)}`].join(" AND ");
  return figure(PLACES_SOURCE, "2026", async () => {
    const found = features(await limited(get)(url(`${PLACES}:${PLACES}`, filter, 5)));
    const [first] = found;
    const clear = first && found.every((p) => p.wol === first.wol && p.stadtteil === first.stadtteil);
    return clear && ["einfach", "mittel", "gut"].includes(first.wol) && ["West", "Ost"].includes(first.stadtteil) ? { wohnlage: first.wol, part: first.stadtteil } : null;
  }, "the city's list has no location class for this address");
}

const AGES = "ua_gebaeudealter:ua_gebaeudealter_baualter";
export const AGES_SOURCE = `Gebäudealter der Wohngebäude, Umweltatlas Berlin, ${WFS}/ua_gebaeudealter`;
const BLOCK_ONLY = "The city knows this only for the whole block, as of 2015. It cannot say when this house was built.";

/**
 * When the houses of this street block were built, which is all the city knows: value { houses, counts, predominant, built,
 * classes, limit }. `built` is the list of spans that rentCheck takes, `classes` the table's year classes it could mean.
 */
export function builtOf(address, { get }) {
  return figure(AGES_SOURCE, "2015-12-31", async () => {
    const blocks = features(await limited(get)(url(AGES, near(address.at, 3), 5)));
    const away = (b) => (blocks.length < 2 || contains(address.at, b.geometry) ? 0 : distance(address.at, b.geometry));
    const block = blocks.sort((a, b) => away(a) - away(b))[0] ?? {};
    // x_bis_1900, x1901_1910 and so on; the last one, x2011_2015, comes as text.
    const counts = Object.entries(block).flatMap(([key, n]) => {
      const years = /^x(?:_bis|(\d{4}))_(\d{4})$/.exec(key);
      return years && Number(n) > 0 ? [{ from: years[1] ? +years[1] : null, to: +years[2], houses: Number(n) }] : [];
    }).sort((a, b) => a.to - b.to);
    return counts.length ? blockAges(counts) : null;
  }, "the city has no years for the houses of this block");
}

/** The value of builtOf from the houses of a block by their years: [{ from, to, houses }]. */
export function blockAges(counts) {
  const built = counts.map(({ from, to }) => ({ from, to }));
  return {
    houses: counts.reduce((sum, c) => sum + c.houses, 0), counts, built, classes: classesFor(built, null),
    predominant: counts.reduce((most, c) => (c.houses > most.houses ? c : most)),
    limit: `${BLOCK_ONLY} A house finished later is not counted.`,
  };
}

export const GUTHMANN = "https://mcp.guthmann.estate/mcp";
const WAIT = 8_000;
const UNREADABLE = "GUTHMANN sent an answer that could not be read.";
/** The two ends at which the server was not reached. */
export const UNREACHED = "GUTHMANN could not be reached.";
export const TOO_SLOW = "GUTHMANN did not answer in 8 seconds.";
/** An end that the visitor reads. Every other error means that the server was not reached. */
class Said extends Error {}

/** One call of one tool. Only the tool's name and its arguments are sent. Gives the inner JSON of the answer. */
async function call(post, signal, name, args) {
  const reply = await post(GUTHMANN, {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer", signal,
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  if (reply.status === 429) throw new Said("GUTHMANN has had too many requests from this connection. Try again in a minute.");
  if (!reply.ok) throw new Error(`status ${reply.status}`);
  const text = await reply.text();
  let inner;
  try {
    const line = text.split(/\r?\n/).find((l) => l.startsWith("data:"));
    inner = JSON.parse(line ? line.slice(5) : text).result.content[0].text;
  } catch {
    throw new Said(UNREADABLE);
  }
  return innerOf(inner);
}
/** The JSON inside an answer: { data: [...], meta }. */
function innerOf(text) {
  try {
    const inner = JSON.parse(text);
    if (inner.success === true && Array.isArray(inner.data)) return inner;
  } catch {
    // Said below.
  }
  throw new Said(UNREADABLE);
}

/** What is asked about one district. Nothing but the district's id is filled in. */
export const marketArgs = (ortsteil_id) => ({ rbs: "ortsteil", ortsteil_id, recent: 3, fields: "mietangebotspreis_m2,anzahl_mietangebote" });
export const plain = (name) => String(name).normalize("NFC").trim().toLowerCase();
/** The ids by name, from the server's own list. Kept for this visit only: never baked, never stored. */
async function idOf(district, ask, visit) {
  visit.districts ??= ask("berlin_districts", {}).then(({ data }) => new Map(data.map((d) => [plain(d?.ortsteil_name), d?.ortsteil_id])));
  const asked = visit.districts;
  const ids = await asked.catch((error) => { if (visit.districts === asked) visit.districts = null; throw error; });
  const id = ids.get(plain(district));
  if (!/^\d{4}$/.test(id)) throw new Said("GUTHMANN has no district of this name.");
  return id;
}

const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
/** From the rows only the numbers that can be right: the newest year with a rent, for existing and for new buildings. */
function rentsIn({ data, meta }, id) {
  const day = meta?.freshness?.data_as_of;
  if (!isDay(day)) throw new Said(UNREADABLE);
  const rows = data.filter((r) => r?.ortsteil_id === id && /^20\d\d$/.test(r.periode)
    && typeof r.mietangebotspreis_m2 === "number" && r.mietangebotspreis_m2 >= 3 && r.mietangebotspreis_m2 <= 100
    && Number.isInteger(r.anzahl_mietangebote) && r.anzahl_mietangebote > 0 && r.anzahl_mietangebote < 1_000_000);
  if (!rows.length) throw new Said("GUTHMANN has no asking rents for this district.");
  const year = Math.max(...rows.map((r) => +r.periode));
  const of = (kind) => {
    const row = rows.find((r) => +r.periode === year && r.baualtertyp === kind);
    return row ? { eur_m2: row.mietangebotspreis_m2, offers: row.anzahl_mietangebote } : null;
  };
  return { existing: of("Bestand"), new_building: of("Neubau"), year, year_complete: day >= `${year}-12-31`, data_as_of: day, source: "GUTHMANN®", link: "https://guthmann.estate/" };
}

// The same two answers for the model's own calls (mcp_guard.js), which come as text. Nothing the server wrote in words is
// in what these give. Both throw as the reads above do; reasonOf() is the sentence for it.
/** The lines of the server's list for the districts in `names`, in our spelling of the name: [{ ortsteil_id, ortsteil_name }]. */
export function readDistricts(text, names) {
  const ours = new Map(names.map((name) => [plain(name), name]));
  return innerOf(text).data.filter((d) => ours.has(plain(d?.ortsteil_name)) && typeof d.ortsteil_id === "string" && /^\d{4}$/.test(d.ortsteil_id))
    .map((d) => ({ ortsteil_id: d.ortsteil_id, ortsteil_name: ours.get(plain(d.ortsteil_name)) }));
}
/** The asking rents of the district with this id, as askingRents gives them. */
export const readMarket = (text, id) => rentsIn(innerOf(text), id);
/** Why a read gave nothing, in a sentence of ours: never the words of the server. */
export const reasonOf = (error) => (error instanceof Said ? error.message : UNREACHED);

const VISIT = {}; // the open tab
/**
 * What flats in this district are offered for, per m² and month, net cold. Call it only after the visitor said yes: the
 * visitor's browser asks a public source. `district` is the city's own name of the district (findAddress), never an
 * address. `post` is fetch. It gives the figures or { reason }, never throws and never tries again on its own.
 */
export async function askingRents(district, { post, visit = VISIT }) {
  if (typeof district !== "string" || !district.trim() || /\d/.test(district)) return { reason: "Asking rents can only be looked up for a district of Berlin." };
  const stop = new AbortController();
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => { reject(new Said(TOO_SLOW)); stop.abort(); }, WAIT); });
  const ask = (name, args) => Promise.race([call(post, stop.signal, name, args), late]);
  try {
    const id = await idOf(district, ask, visit);
    return rentsIn(await ask("market_berlin_apartments", marketArgs(id)), id);
  } catch (error) {
    return { reason: reasonOf(error) };
  } finally {
    clearTimeout(timer);
  }
}
