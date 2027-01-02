// Facts about a Berlin address from the city's open geodata server. No key, no AI.
// Every call takes `get`, a function that fetches a URL and returns parsed JSON, so tests can replace it.
import { noiseSides } from "./walls.js";

const WFS = "https://gdi.berlin.de/services/wfs";

const url = (layer, filter, count, extra = "") => {
  const service = layer.split(":")[0];
  return `${WFS}/${service}?service=WFS&version=2.0.0&request=GetFeature&typeNames=${layer}&outputFormat=application/json&count=${count}&cql_filter=${encodeURIComponent(filter)}${extra}`;
};
const NOT_A_HOME = /garage|lager|schuppen|umform|carport/i;
const near = (p, metres) => `DWITHIN(geom,POINT(${p[0]} ${p[1]}),${metres},meters)`;
const inside = (p) => `INTERSECTS(geom,POINT(${p[0]} ${p[1]}))`;
const quote = (s) => `'${s.replaceAll("'", "''")}'`;

const LIMIT = 15_000;
// The timetable is an outside service that is often slow or down, and no other fact waits for it.
const TRANSIT_LIMIT = 4000;
/** `get` with a time limit: a source that never answers fails like one that is down. */
const limited = (get, ms = LIMIT) => (address) => {
  let timer;
  const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("late")), ms)));
  return Promise.race([get(address), late]).finally(() => clearTimeout(timer));
};

const layer = (name) => `City of Berlin, layer ${name}, ${WFS}`;
const dated = (date) => (date ? { date } : { date: null, reason: "date not known" });
const NOTHING = "the source has no figure for this place";
/** One city figure. When its source fails or has nothing here, the value is null and the reason says so. It never rejects. */
// `read` may leave note.places: where the things of the figure stand, in metres from the address (east, north), for the
// picture. It is no part of the value.
const figure = async (source, date, read, nothing = NOTHING) => {
  try {
    const note = {};
    const value = await read(note);
    return value == null ? { value: null, source, date, reason: nothing } : { value, source, ...dated(date), ...(note.places && { places: note.places }) };
  } catch (error) {
    return { value: null, source, reason: error.message === "late" ? "the source did not answer in time" : "the source could not be read" };
  }
};

export const DISTRICTS = "Adlershof,Alt-Hohenschönhausen,Alt-Treptow,Altglienicke,Baumschulenweg,Biesdorf,Blankenburg,Blankenfelde,Bohnsdorf,Borsigwalde,Britz,Buch,Buckow,Charlottenburg,Charlottenburg-Nord,Dahlem,Falkenberg,Falkenhagener Feld,Fennpfuhl,Französisch Buchholz,Friedenau,Friedrichsfelde,Friedrichshagen,Friedrichshain,Frohnau,Gatow,Gesundbrunnen,Gropiusstadt,Grünau,Grunewald,Hakenfelde,Halensee,Hansaviertel,Haselhorst,Heiligensee,Heinersdorf,Hellersdorf,Hermsdorf,Johannisthal,Karlshorst,Karow,Kaulsdorf,Kladow,Konradshöhe,Köpenick,Kreuzberg,Lankwitz,Lichtenberg,Lichtenrade,Lichterfelde,Lübars,Mahlsdorf,Malchow,Mariendorf,Marienfelde,Märkisches Viertel,Marzahn,Mitte,Moabit,Müggelheim,Neu-Hohenschönhausen,Neukölln,Niederschöneweide,Niederschönhausen,Nikolassee,Oberschöneweide,Pankow,Plänterwald,Prenzlauer Berg,Rahnsdorf,Reinickendorf,Rosenthal,Rudow,Rummelsburg,Schmargendorf,Schmöckwitz,Schlachtensee,Schöneberg,Siemensstadt,Spandau,Staaken,Steglitz,Tegel,Tempelhof,Tiergarten,Waidmannslust,Wannsee,Wartenberg,Wedding,Weißensee,Westend,Wilhelmsruh,Wilhelmstadt,Wilmersdorf,Wittenau,Zehlendorf".split(",");

// A five-digit postcode where an address has one: at the start, after a comma or a label, or after the house number.
const PLACED = /((?:^|[,:\n]|(?<=\s)\/|\d\s?[a-z]?(?=\s))[ \t]*(?:D-)?)(\d{5})(?![\d.,])(?:[ \t]+(\p{L}[^,\n(]*))?(?=[ \t]*(?:$|[,\n(]))/gimu;
const NOT_A_PLACE = /^(?:€|eur|m²|qm|kwh)/i;
// "25000 Wohnungen", "15000 zufriedene Mieter": the number counts something, so it is no postcode.
const A_COUNT = /(?<!\p{L})(?:\p{L}*(?:wohnungen|wohneinheiten|mitgliedern?|mieterinnen|haushalten?|mitarbeitenden?|quadratmetern?|kunden|bewohnern?|menschen)|(?:mietern?|einheiten|objekte|angebote|anzeigen|inserate|immobilien|häuser|flats|apartments|homes|members|tenants|residents|customers|units|listings)(?!\p{L}))/iu;
// A town's name: one word, or capitalised words with "am", "an der" and the like. "Schritte zum See" is none.
// Only the separator takes a hyphen: with it in a word too, a line of "A-A-A-" could be split in countless ways.
const PLACE_NAME = /^\p{L}[\p{L}.']*(?:(?:\s*[\/–-]\s*|\s+)(?:\p{Lu}[\p{L}.']*|am|an|der|im|in|bei|ob|vor|auf|unter|a\.|d\.))*$/u;
/** How a street's name ends or begins. */
export const STREET_WORD = /(?:str\.|straße|strasse|weg|allee|platz|damm|ufer|chaussee|ring|park|hof|steig|stieg|pfad|zeile|markt|linden|gasse|brücke|promenade|tor|graben|heide|berg|aue|stern|hain|feld|see|winkel|höhe|blick|garten|kamp|horst|grund|bogen|gang|busch|wald|insel)(?!\p{L})|^(?:Avenue|Am|An|Alt|Auf|Im|In|Unter|Zum|Zur|Hinter|Vor|Bei|Straße)[\s-]/iu;
// The house number, or range, that ends a line. What stands before it is read apart, so that no pattern has to try
// every way of splitting a long line.
const NUMBER_LAST = /(?<!\d)\d{1,4}(?:\s?[a-z])?(?:\s?[-–\/]\s?\d{1,4}(?:\s?[a-z])?)?$/iu;
// Without a postcode only a large city named after a street and number says that it is not Berlin.
const LARGE_CITIES = "Hamburg|München|Köln|Frankfurt(?: am Main)?|Stuttgart|Düsseldorf|Leipzig|Dresden|Hannover|Nürnberg|Bremen|Potsdam";
const OTHER_CITY = new RegExp(`,[ \\t]*(${LARGE_CITIES})(?:-\\p{Lu}\\p{L}+)?(?=(?:[ \\t]*,[ \\t]*(?:Germany|Deutschland))?[ \\t]*$)`, "gimu");
// The towns that are refused even after a number in Berlin's range: the large cities above, for a mistyped number, and
// the municipality of Schönefeld with its parts, which has 12529 (from general knowledge: no list is in the repository).
// Any other word there is left to the city's register.
// What follows a hyphen is a part of the town, whatever its name: "Frankfurt-Innenstadt", "Frankfurt-Westend".
const TOWN_OUTSIDE = new RegExp(`^(?:${LARGE_CITIES}|Schönefeld|Waltersdorf|Waßmannsdorf|Großziethen)(?!\\p{L})`, "iu");
const BERLIN_NEXT = /^[\s,]*Berlin(?!\p{L})/iu;
// Every postcode of the city's register of streets (data/baked/streets.json; data/tests/postcodes.test.mjs holds them equal).
export const POSTCODES = new Set("10115,10117,10119,10178,10179,10243,10245,10247,10249,10315,10317,10318,10319,10365,10367,10369,10405,10407,10409,10435,10437,10439,10551,10553,10555,10557,10559,10585,10587,10589,10623,10625,10627,10629,10707,10709,10711,10713,10715,10717,10719,10777,10779,10781,10783,10785,10787,10789,10823,10825,10827,10829,10961,10963,10965,10967,10969,10997,10999,12043,12045,12047,12049,12051,12053,12055,12057,12059,12099,12101,12103,12105,12107,12109,12157,12159,12161,12163,12165,12167,12169,12203,12205,12207,12209,12247,12249,12277,12279,12305,12307,12309,12347,12349,12351,12353,12355,12357,12359,12435,12437,12439,12459,12487,12489,12524,12526,12527,12555,12557,12559,12587,12589,12619,12621,12623,12627,12629,12679,12681,12683,12685,12687,12689,13051,13053,13055,13057,13059,13086,13088,13089,13125,13127,13129,13156,13158,13159,13187,13189,13347,13349,13351,13353,13355,13357,13359,13403,13405,13407,13409,13435,13437,13439,13465,13467,13469,13503,13505,13507,13509,13581,13583,13585,13587,13589,13591,13593,13595,13597,13599,13627,13629,14050,14052,14053,14055,14057,14059,14089,14109,14129,14163,14165,14167,14169,14193,14195,14197,14199,15537,15566,15569".split(","));
export const BERLIN_ONLY = "Flatwing knows Berlin only for now.";
/** The answer to an address in another town, as a file's row says it (BH-383). `found`: what elsewhere() gave. */
export function awayReason(read, found) {
  const town = found.replace(/^\d{5}\s*/, "");
  return town ? `This flat is in ${town}. I only know Berlin.` : `I read: ${read}. ${BERLIN_ONLY}`; // a postcode alone names no town
}

/** True when the text names Berlin or one of its districts. */
export const namesBerlin = (text) => /(?<!\p{L})Berlin(?!\p{L})/iu.test(text) || DISTRICT_NAMED.test(text);
// "Hamburg-Mitte" and "Frankfurt-Westend" are not Berlin's districts.
const DISTRICT_NAMED = new RegExp(`(?<!\\p{L}|(?:${LARGE_CITIES}|Schönefeld)[-–])(?:${DISTRICTS.join("|")})(?!\\p{L}|[-–](?:${LARGE_CITIES}|Schönefeld))`, "u");

/** What stands right before a postcode or a city: does a line start there, is it a street, with a house number? */
function before(head) {
  // The lookbehind lets a run of commas and spaces be tried once, at its start.
  // A district in brackets after the number says nothing about the number: "Hauptstraße 5 (Altona)".
  const bare = head.trimEnd().replace(/D-$/, "").trimEnd().replace(/(?<=\s)\/$/, "").replace(/(?<![,\s])[,\s]+$/, "").replace(/\([^()\n]*\)$/, "");
  const part = bare.split(/[,;:\n]/).at(-1).trim();
  const number = NUMBER_LAST.exec(part);
  const name = number && part.slice(0, number.index).trim();
  const numbered = /\p{L}/u.test(name ?? "") ? name : undefined;
  return {
    atStart: /(?:^|\n)[ \t]*(?:[^\n,:]{0,20}:[ \t]*)?(?:D-)?$/.test(head),
    street: STREET_WORD.test(numbered ?? part) || /str$/i.test(numbered ?? part), // "Hauptstr 3" without the dot
    numbered: numbered !== undefined,
  };
}

/**
 * The postcode and town, or the city, of an address that is not in Berlin, else null. Only what reads as an address
 * counts: a street with a house number and then a postcode or a city, or a postcode and a town at the start of a line
 * or after a street. A postcode that Berlin follows is never refused, a mistyped one included. A district never
 * overrides a postcode or a city: "20095 Hamburg-Mitte" is in Hamburg. Berlin's postcodes run from 10115 to
 * 14199 (no source for this range is in the repository). A town next to Berlin has a number inside it, so a known
 * town after the number counts too.
 */
export function elsewhere(text) {
  for (const m of text.matchAll(PLACED)) {
    const [, lead, plz, town = ""] = m;
    if (NOT_A_PLACE.test(town) || A_COUNT.test(town)) continue;
    if (BERLIN_NEXT.test(text.slice(m.index + lead.length + plz.length))) continue;
    // A number in Berlin's range that the register does not have, with a town's name behind it, is another town's (12529
    // Selchow). Without a name it may be mistyped, and is left to the register.
    if (!(+plz < 10115 || +plz > 14199 || TOWN_OUTSIDE.test(town) || (!POSTCODES.has(plz) && PLACE_NAME.test(town.trim())))) continue;
    const at = before(text.slice(0, m.index + lead.length));
    // "Nur 2" is no street, so it needs a known town behind the number to read as one.
    const address = (at.numbered && (at.street || TOWN_OUTSIDE.test(town))) || ((at.atStart || at.street) && PLACE_NAME.test(town.trim()));
    if (address) return `${plz} ${town}`.trim();
  }
  for (const m of text.matchAll(OTHER_CITY)) {
    const at = before(text.slice(0, m.index));
    if (at.numbered && at.street) return m[1];
  }
  return null;
}

// What may follow street and number and says nothing more: Berlin, with a district or not, and the country.
// A district between the number and the postcode, as portals write it: ", Kreuzberg" and ", Mitte (Ortsteil)".
const DISTRICT_LAST = new RegExp(`(?<=\\d\\s?[a-z]?)\\s*,\\s*(?:${DISTRICTS.join("|")})(?:\\s*\\((?:Ortsteil|Bezirk)\\))?\\s*$`, "iu");
const BERLIN_AFTER = new RegExp(`(?:[,\\s]+(?:Berlin(?:[-\\s](?:${DISTRICTS.join("|")}))?|Germany|Deutschland))+\\s*$`, "i");

/** Read "Turmstr. 21, 10559 Berlin" as {street, number, suffix, plz}, or null. */
export function parseAddress(text) {
  const plz = /\b(1[0-4]\d{3})\b/.exec(text)?.[1] || null;
  const line = text.trim().replace(/(str\.)(?=\d)/gi, "$1 ").replace(/[,\s]*\b(?:D-)?1[0-4]\d{3}\b.*$/s, "").replace(BERLIN_AFTER, "").replace(DISTRICT_LAST, "");
  const m = /^(\p{L}.*?)\s+(\d{1,4})\s?([a-zA-Z])?$/su.exec(line);
  if (!m) return null;
  const street = m[1].replace(/(s)tr\.?$/iu, "$1traße").replace(/(s)tr\.(?=\s)/iu, "$1traße").replace(/(s)trasse/iu, "$1traße").replace(/\s+/g, " ").trim();
  return { street, number: +m[2], suffix: m[3]?.toUpperCase() || null, plz };
}

const SHORT = 120;
const RANGE = /(\d{1,4}\s?[a-z]?)\s?[-–\/]\s?\d{1,4}\s?[a-z]?(?![\p{L}\d])/iu;
const AFTER_THE_NUMBER = /^(.*?(?:str\.|straße|strasse|allee|weg|platz|damm|ufer|chaussee|ring|park|hof|steig|pfad|zeile|markt|linden).*?\d{1,4}(?:\s?[a-z](?!\p{L}))?)\s+[\p{L}\s.-]+$/iu;

/** parseAddress for what a visitor types, which may also carry a house range, a floor or a district. */
function typedAddress(text) {
  if (text.length > SHORT) return parseAddress(text);
  const clean = text.replace(/(str\.)(?=\d)/gi, "$1 ").replace(RANGE, "$1"); // RANGE needs the space too
  const parts = [clean, ...clean.split(/[,;(]|\b(?:D-)?1[0-4]\d{3}\b/).map((p) => p.trim().replace(AFTER_THE_NUMBER, "$1"))];
  const found = parts.map(parseAddress).find(Boolean);
  return found ? { ...found, plz: /\b(1[0-4]\d{3})\b/.exec(text)?.[1] || null } : null;
}

// The register's ILIKE forgives only the case. When the spelling as typed finds nothing, it is asked again with "%" for
// a space, a hyphen or nothing between the parts of a name, and for "ß" or "ss". That can match too much, so only names
// that fold to the same letters are kept.
const loosely = (street) => street.replace(/(?<=\p{L})(?=(?:straße|allee|weg|platz|damm|ufer|chaussee)$)/iu, " ").replace(/[\s.\-–]+|ß|ss/giu, "%").replace(/%+/g, "%");
const fold = (name) => name.toLowerCase().replaceAll("ß", "ss").replace(/[^\p{L}\p{N}]/gu, "");
const PLAIN_NAME = /^[\p{L}\p{N}\s.\-–]+$/u; // anything else is asked only as typed

const describe = ({ properties: p, geometry }) => ({
  id: p.adressid, label: `${p.str_name} ${p.hnr}${p.hnr_zusatz || ""}, ${p.plz} ${p.ort_name}`,
  district: p.ort_name, ...(p.bez_name && { borough: p.bez_name }), area: p.plr_nr.slice(0, 6), at: geometry.coordinates,
});

/** The addresses in the city's register that match. Two or more means the page must ask which one. */
export async function findAddress(text, get) {
  const a = !(text.length <= SHORT && elsewhere(text)) && typedAddress(text);
  if (!a) return [];
  const ask = limited(get);
  const rows = async (name, plz) => {
    const filter = [`str_name ILIKE ${quote(name)}`, `hnr=${a.number}`, a.suffix && `hnr_zusatz ILIKE ${quote(a.suffix)}`, plz && `plz=${quote(plz)}`].filter(Boolean).join(" AND ");
    // Every row, not the first few: a street name can be in many districts, each with 5, 5A, 5B and so on.
    const [metres, degrees] = await Promise.all([ask(url("adressen_berlin:adressen_berlin", filter, 500)), ask(url("adressen_berlin:adressen_berlin", filter, 500, "&srsName=EPSG:4326"))]);
    const degree = new Map(degrees.features.map((f) => [f.properties.adressid, f.geometry.coordinates]));
    return metres.features.map((f) => ({ ...f, lonLat: degree.get(f.properties.adressid) }));
  };
  const spelled = async (plz) => {
    const exact = await rows(a.street, plz);
    if (exact.length || !PLAIN_NAME.test(a.street) || loosely(a.street) === a.street) return exact;
    return (await rows(loosely(a.street), plz)).filter((f) => fold(f.properties.str_name) === fold(a.street));
  };
  let features = await spelled(a.plz);
  // Nothing under the typed postcode: the address may stand under another one. Each match then says which was typed.
  const moved = !features.length && a.plz;
  if (moved) features = await spelled(null);
  const found = features.map((f) => ({ ...describe(f), lonLat: f.lonLat, ...(moved && { asked: moved }) }));
  // Without a letter, the plain number wins. When there are only lettered houses, they are the choice.
  const plain = found.filter((x) => !/\d[A-Z],/.test(x.label));
  return a.suffix || !plain.length ? found : plain;
}

/**
 * For an address the register does not have: the nearest house of the same street that it has, as findAddress gives
 * it, else null. Null too where the register has the address itself. The same number without its letter first, then
 * one and two numbers on either side.
 */
// ponytail: five numbers asked one after the other; one request for the whole street if a sixth is ever needed.
export async function nextDoor(text, get) {
  const a = !(text.length <= SHORT && elsewhere(text)) && typedAddress(text);
  if (!a || (await findAddress(text, get)).length) return null;
  const town = a.plz ? `, ${a.plz} Berlin` : "";
  for (const number of [a.suffix && a.number, a.number - 1, a.number + 1, a.number - 2, a.number + 2].filter((n) => n > 0)) {
    const [house] = await findAddress(`${a.street} ${number}${town}`, get);
    if (house) return house;
  }
  return null;
}

// A Berlin postcode, not a sum of money or a size.
const POSTCODE = /(?<!\d[.,]|(?:€|EUR)\s?)\b(1[0-4]\d{3})\b(?![.,]?\d)(?!\s*(?:€|EUR|m²|qm))/i;
const NEEDS_HOUSE_NUMBER = ["noise", "kitas", "school", "wohnlage", "heat", "built", "protectedArea", "parking", "summer", "crime", "commute"];
const WEEK = 7 * 86_400_000;
const UNREAD = "The city's address register could not be read. Try again later.";

/**
 * The addresses for what a visitor typed, or what can still be said when there is no single house:
 * { matches, reason?, plz?, district?, open? }. `cache`, if given, has get(key) and set(key, text), like a Map.
 */
export async function lookupAddress(text, get, cache) {
  const town = text.length <= SHORT && elsewhere(text);
  if (town) return { matches: [], reason: awayReason(text.replace(/\s*\n\s*/g, ", ").trim(), town) };
  const address = typedAddress(text);
  const plz = !address && text.length <= SHORT && POSTCODE.exec(text)?.[1];
  if (!plz && !address) return { matches: [], reason: "This is not an address. Type a street with a house number, or a postcode." };
  const key = `address:${plz || JSON.stringify(address).toLowerCase()}`;
  const kept = recall(cache, key);
  if (kept) return kept;
  const out = plz ? await postcode(plz, get) : await house(text, get);
  if (!out.reason) keep(cache, key, out);
  return out;
}

// A cache that is full, blocked or broken only costs one more request.
function recall(cache, key) {
  try {
    const { at, out } = JSON.parse(cache.get(key));
    return Date.now() - at < WEEK ? out : null;
  } catch {
    return null;
  }
}

function keep(cache, key, out) {
  try {
    cache?.set(key, JSON.stringify({ at: Date.now(), out }));
  } catch {
    // Not kept.
  }
}

async function house(text, get) {
  try {
    const matches = await findAddress(text, get);
    return matches.length ? { matches } : { matches, reason: "The city's address register has no such address." };
  } catch {
    return { matches: [], reason: UNREAD };
  }
}

async function postcode(plz, get) {
  const name = "adressen_berlin:adressen_berlin";
  const district = await figure(layer(name), null, async () => {
    const { features } = await limited(get)(url(name, `plz=${quote(plz)}`, 5000));
    return [...new Set(features.map((f) => f.properties.ort_name))];
  });
  if (!district.value) return { matches: [], plz, reason: UNREAD };
  if (!district.value.length) return { matches: [], plz, reason: "The city's address register has no such postcode." };
  return { matches: [], plz, district, open: NEEDS_HOUSE_NUMBER };
}

/** Latitude and longitude to the city's own metres (EPSG:25833). Within 1 cm of the register on 14 addresses. */
export function toMetres(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k = 0.9996, e = f * (2 - f), ep = e / (1 - e), rad = Math.PI / 180;
  const p = lat * rad, l = (lon - 15) * rad, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
  const N = a / Math.sqrt(1 - e * s * s), T = t * t, C = ep * c * c, A = l * c;
  const M = a * ((1 - e / 4 - (3 * e ** 2) / 64 - (5 * e ** 3) / 256) * p - ((3 * e) / 8 + (3 * e ** 2) / 32 + (45 * e ** 3) / 1024) * Math.sin(2 * p) + ((15 * e ** 2) / 256 + (45 * e ** 3) / 1024) * Math.sin(4 * p) - ((35 * e ** 3) / 3072) * Math.sin(6 * p));
  return [500000 + k * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120), k * (M + N * t * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720))];
}

/** The register address closest to a pin, within 60 m, as findAddress returns it. */
export async function addressAt(lat, lon, get) {
  const p = toMetres(lat, lon);
  const { features } = await limited(get)(url("adressen_berlin:adressen_berlin", near(p, 60), 40));
  const best = features.map((f) => ({ f, d: far(p, f.geometry.coordinates) })).sort((a, b) => a.d - b.d)[0]?.f;
  return best ? { ...describe(best), lonLat: [lon, lat] } : null;
}

/** What the city knows about the block and its surroundings. A value is null where nothing applies. */
export async function buildingPassport(at, get) {
  const ask = limited(get);
  const one = (name, filter, date, pick, nothing) => figure(layer(name), date, async () => {
    const p = (await ask(url(name, filter, 1))).features[0]?.properties;
    return p ? pick(p) ?? null : null;
  }, nothing);
  const [heat, built, protectedArea, parking, summer] = await Promise.all([
    one("waermeplanung:bc_endenergie_hauptquelle", near(at, 3), null, (p) => ({ main: p.hauptenergiequell, gas: p.ant_gas, district: p.ant_fernw, oil: p.ant_oel, electric: p.ant_elektr })),
    one("ua_gebaeudealter:ua_gebaeudealter_baualter", near(at, 3), null, (p) => p.ueberw_dekade_woh_neu),
    one("erhaltungsverordnungsgebiete:erhaltgeb_em", inside(at), null, (p) => p.gebietsname, "not in a protected area"),
    one("parkraumbewirtschaftung:parkzonen", inside(at), null, (p) => ({ hours: p.zeiten, fee: p.gebuehr }), "not in a parking zone"),
    one("ua_klimabewertung_2022:bj_ua_phk_biokl_siedl_2022", near(at, 3), "2022", (p) => p.phk_gesamt),
  ]);
  return { heat, built, protectedArea, parking, summer };
}

const tenth = (n) => Math.round(n * 10) / 10;
/** Metres east and north of the address, which is where the picture's middle is. */
const offset = ([ax, ay], [x, y]) => [tenth(x - ax), tenth(y - ay)];

/** The point of the line from a to b that is closest to p. */
const segment = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return [ax + t * dx, ay + t * dy];
};
const rings = (g) => (g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]).map((poly) => poly[0]);
/** [metres, point]: the outline's closest point to this one. */
const closest = (point, geometry) => rings(geometry).flatMap((r) => r.slice(1).map((b, i) => segment(point, r[i], b)))
  .reduce((best, q) => { const d = Math.hypot(point[0] - q[0], point[1] - q[1]); return d < best[0] ? [d, q] : best; }, [Infinity, point]);
const distance = (point, geometry) => closest(point, geometry)[0];
const contains = ([x, y], geometry) => rings(geometry).some((r) => r.reduce((odd, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false));
const far = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]));
/** The distance of a place given by its offset, as the map says it (world/shows.js): the panel and the map show one number. */
const away = ([east, north]) => Math.round(Math.hypot(east, north));

// The city calculates noise at the walls of homes. A house registered as something else (Oranienstraße 25 stands
// as "Fabrik") can have none, so the nearest house with figures stands in, this far from the address at most.
const NEXT_DOOR = 25;
const BETWEEN = 75; // metres: the buildings that can stand between a wall and a road 45 m before it

const NOISE = "ua_stratlaerm_2022";
const ROADS = ["da_autobahn2022", "db_bundesstrasse2022", "dc_sonstigestr2022", "de_strassen_oberirdischeubahn2022"];
/** One request for the roads the city calculated within 120 m. Four layers at once need brackets, and a filter for each. */
const roadsUrl = (at) => `${WFS}/${NOISE}?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&count=300`
  + `&typeNames=${encodeURIComponent(ROADS.map((name) => `(${NOISE}:${name})`).join(""))}&cql_filter=${encodeURIComponent(ROADS.map(() => near(at, 120)).join(";"))}`;

/** From the house to its street, as the sun takes it (world/near.js), so that noise and sun mean the same wall. */
async function streetFrom(at, buildings, nearest) {
  const { sift, streetOf } = await import("./world/near.js"), found = {};
  for (const step of sift(buildings, at, found)) step();
  return found.ground?.street ?? streetOf(rings(nearest)[0], at, buildings.filter((b) => b.geometry !== nearest).flatMap((b) => rings(b.geometry)));
}

/**
 * The night noise on the walls of the building at this address, in dB, as calculated by the city: `quiet` and `loud`, its
 * lowest and highest point, and `street` and `yard`, the middle of each side and whether the city calculated the road in
 * front of it (docs/agent/CONTRACTS.md, "City figure"). `next`: the building at the address has no figure, so these are
 * the walls of a house this many metres from the address.
 */
export function nightNoise(at, get) {
  return figure(layer("ua_stratlaerm_2022:aa_fp_gesamt2022 with alkis_gebaeude:gebaeude, calculated from 2022 traffic"), "2022", (note) => wallNoise(at, limited(get), note),
    `the city calculated no night noise on the walls of this house or of one within ${NEXT_DOOR} m`);
}

async function wallNoise(at, get, note) {
  const buildings = (await get(url("alkis_gebaeude:gebaeude", near(at, BETWEEN), 500, "&propertyName=aog,bezgfk,geom"))).features;
  if (!buildings.length) return null;
  const homes = buildings.filter((b) => !NOT_A_HOME.test(b.properties.bezgfk || ""));
  if (!homes.length) return null;
  const byDistance = homes.map((b) => ({ b, d: contains(at, b.geometry) ? 0 : distance(at, b.geometry) })).sort((x, y) => x.d - y.d || !x.b.properties.bezgfk - !y.b.properties.bezgfk); // a part of a building after the whole one
  // Without the roads the figures stay, and nobody knows whether the street was calculated: null, never an empty list.
  const [{ features }, roads] = await Promise.all([
    get(url("ua_stratlaerm_2022:aa_fp_gesamt2022", near(at, 90), 2000)),
    get(roadsUrl(at)).then((answer) => (Array.isArray(answer?.features) ? answer.features : null), () => null),
  ]);
  const points = features.map((f) => f.properties);
  const on = ({ geometry }) => points.filter((p) => p.ges_n != null && distance([p.x, p.y], geometry) <= 1.6);
  const own = byDistance[0].b;
  let house = own, walls = on(own), next = 0;
  if (!walls.length) {
    // Only a whole building stands in: the register gives a part of one no use (bezgfk).
    const other = byDistance.find(({ b, d }) => d <= NEXT_DOOR && b.properties.bezgfk && on(b).length);
    if (!other) return null;
    [house, walls, next] = [other.b, on(other.b), Math.round(other.d)];
  }
  const outlines = rings(house.geometry);
  const { sides, ...both } = noiseSides({
    points: walls, outlines, own: house === own ? outlines : rings(own.geometry), roads,
    street: await streetFrom(at, homes, own.geometry), houses: homes.flatMap((b) => rings(b.geometry)),
  });
  note.places = walls.map((p, i) => [...offset(at, [p.x, p.y]), p.ges_n, sides[i]]);
  const mine = walls.map((p) => p.ges_n);
  return { quiet: Math.round(Math.min(...mine)), loud: Math.round(Math.max(...mine)), points: mine.length, ...(next && { next }), ...both };
}

// A green space smaller than this is a strip beside a street, not a park to walk to.
const PARK_M2 = 3000;
const PARK_REACH = 1000;
const GREEN = "gruenanlagen:gruenanlagen";

/** The nearest public green spaces, to their nearest edge in a straight line. The layer has no date of its own. */
export function parks(at, get) {
  const read = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  return figure(`${layer(GREEN)}, date it was read`, read, async (note) => {
    const { features } = await limited(get)(url(GREEN, near(at, PARK_REACH), 1000));
    const found = features.filter((f) => f.properties.katasterfl >= PARK_M2)
      .map(({ properties: p, geometry }) => {
        const edge = contains(at, geometry) ? at : closest(at, geometry)[1];
        return { name: (p.namenr ?? "").replace(/,\s*Grünanl\.?$/, "").trim() || "Green space", metres: away(offset(at, edge)), edge };
      })
      .sort((a, b) => a.metres - b.metres)
      .filter((park, i, all) => all.findIndex((other) => other.name === park.name) === i)
      .slice(0, 3);
    if (!found.length) return null;
    note.places = found.map(({ name, edge }) => [name, ...offset(at, edge)]);
    return found.map(({ name, metres }) => ({ name, metres }));
  }, `no green space of 3,000 m² or more within 1 km in the city's list`);
}

const SHOPS = "© OpenStreetMap contributors (ODbL), supermarkets and grocery shops in Berlin";

/** The nearest shops in a straight line. `load` gives the baked file (scripts/bake_shops.mjs), with its date. */
export async function shops(at, load) {
  try {
    const baked = await limited(load)();
    const found = baked.shops.map(([name, kind, east, north]) => ({ name: name || (kind === "grocery" ? "Grocery shop" : "Supermarket"), where: offset(at, [east, north]) }))
      .map((shop) => ({ ...shop, metres: away(shop.where) }))
      .sort((a, b) => a.metres - b.metres)
      .slice(0, 4); // the panel lists them and the picture draws them (world/shows.js): the same four
    if (!found.length) throw new Error("empty");
    return { value: found.map(({ name, metres }) => ({ name, metres })), source: SHOPS, date: baked.date, places: found.map(({ name, where }) => [name, ...where]) };
  } catch {
    return { value: null, source: SHOPS, reason: "the list of shops could not be read" };
  }
}

export function kitas(at, get) {
  return figure(layer("kita:kita"), null, async (note) => {
    const { features } = await limited(get)(url("kita:kita", near(at, 500), 200));
    note.places = features.filter((f) => f.geometry?.coordinates).map(({ properties: p, geometry }) =>
      [p?.e_name || "Kita", ...offset(at, geometry.coordinates), Number(p?.e_platz) > 0 ? Number(p.e_platz) : "unknown number of"]);
    return features.length;
  });
}

/** The public primary school whose catchment holds the address. The value is null when the register does not give one clear answer. */
export function primarySchool(at, get) {
  return figure(layer("schulen:schulen_esb and schulen:schulen, school year 2026/27"), "2026/27", (note) => catchment(at, limited(get), note));
}

async function catchment(at, get, note) {
  const zone = (await get(url("schulen:schulen_esb", inside(at), 1))).features[0]?.properties.esb;
  if (!zone) return null;
  const school = (await get(url("schulen:schulen", `bsn=${quote(`${zone.slice(0, 2)}G${zone.slice(2)}`)}`, 1))).features[0];
  if (!school) return null;
  const where = offset(at, school.geometry.coordinates), metres = away(where);
  // A catchment code that points to a school across town is a shared catchment, so do not name a school.
  if (metres > 2500) return null;
  note.places = [school.properties.schulname, ...where];
  return { name: school.properties.schulname, metres };
}

export function rentArea(at, get) {
  return figure(layer("wohnlagenadr2026:wohnlagenadr2026"), "2026", async () => (await limited(get)(url("wohnlagenadr2026:wohnlagenadr2026", near(at, 12), 1))).features[0]?.properties.wol ?? null);
}

const TRANSIT = "https://v6.bvg.transport.rest";
export const TIMETABLE = `VBB timetable, read through ${TRANSIT}, date it was read`;

/**
 * Minutes door to door by public transport, from the community API that reads the VBB timetable. places.stops is the
 * figure of the stops near the address (stopsNear): both come from one service and stand in one panel. Without it the
 * stops could not be read.
 */
export async function commute(lonLat, toStop, when, get) {
  const [stops, trip] = await Promise.all([stopsNear(lonLat, get), minutesTo(lonLat, toStop, when, get)]);
  const read = stops.value || stops.reason === NO_STOP;
  return read ? { ...trip, places: { ...trip.places, stops } } : trip;
}

/** The trip alone, without the stops nearby: all that other sites are told (agents/address_facts.js). */
export function minutesTo(lonLat, toStop, when, get) {
  // The date is the day the timetable was read, in Berlin, not the day of the trip.
  const read = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  // A fault of the service is said as the service's, which other sites and the tile pass on.
  return figure(TIMETABLE, read, (note) => fastest(lonLat, toStop, when, limited(get, TRANSIT_LIMIT), note))
    .then((found) => (found.value === null && found.reason.startsWith("the source ") && found.reason !== NOTHING ? { ...found, reason: "the timetable service did not answer" } : found));
}

// The colour of a line in the picture, where the answer gives none.
const LINE_COLOURS = { suburban: "#008d4f", subway: "#0a4c9e", tram: "#be1414", bus: "#95276e" };
// The service's colour goes into the page, so only a plain hex colour is taken from it.
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const colourOf = ({ color, product }) => (typeof color?.bg === "string" && HEX.test(color.bg) ? color.bg
  : Object.hasOwn(LINE_COLOURS, product) ? LINE_COLOURS[product] : "#0a5fd0");
export const stopName = (name) => name.replace(/\s*\((?:Berlin|Bln)\)/g, "").replace(/^(?:S\+U|S|U) /, "").replace(/ Bhf\b/, "");

/**
 * The rides of a trip with their stops: { legs: [[line, colour, [[stop, minute, east, north]]]] }, the minute counted
 * from the departure from home. Walks are left out. A stop on the way without a place or a time is left out. Nothing
 * without a ride, or when a ride's first or last stop is not given: the picture would end at the wrong stop.
 */
function ridden(lonLat, legs) {
  const home = toMetres(lonLat[1], lonLat[0]), start = Date.parse(legs[0].plannedDeparture);
  const rides = legs.filter((leg) => leg.line && !leg.walking).map(({ line, stopovers = [] }) => [line.name, colourOf(line),
    stopovers.map(({ stop, plannedArrival, plannedDeparture }, i) => {
      // Where the ride begins the stop is left, everywhere else it is reached.
      const time = Date.parse((i ? plannedArrival ?? plannedDeparture : plannedDeparture ?? plannedArrival) ?? "");
      const { latitude, longitude } = stop?.location ?? {};
      return time && latitude && longitude ? [stopName(stop.name), Math.round((time - start) / 60000), ...offset(home, toMetres(latitude, longitude))] : null;
    })]);
  const whole = rides.every(([, , stops]) => stops.length > 1 && stops[0] && stops.at(-1));
  return rides.length && whole ? { legs: rides.map(([name, colour, stops]) => [name, colour, stops.filter(Boolean)]) } : undefined;
}

async function fastest(lonLat, toStop, when, get, note) {
  const q = new URLSearchParams({ "from.latitude": lonLat[1], "from.longitude": lonLat[0], "from.address": "Home", to: toStop, departure: when, results: "3", remarks: "false", stopovers: "true" });
  const { journeys } = await get(`${TRANSIT}/journeys?${q}`);
  const trips = journeys.map(({ legs }) => ({ legs, minutes: Math.round((Date.parse(legs.at(-1).plannedArrival) - Date.parse(legs[0].plannedDeparture)) / 60000), lines: legs.filter((l) => l.line).map((l) => l.line.name) }));
  const best = trips.sort((a, b) => a.minutes - b.minutes)[0];
  if (!best) return null;
  note.places = ridden(lonLat, best.legs);
  return { minutes: best.minutes, lines: best.lines };
}

const STOP_REACH = 600;
const NO_STOP = `no stop within ${STOP_REACH} m in the timetable`;
// The order of the badges of a stop. What is in none of these groups stands last.
const PRODUCTS = ["suburban", "subway", "tram", "bus"];
const group = (product) => (PRODUCTS.indexOf(product) + 5) % 5; // -1 becomes 4
// A bus that stands in for a train or a tram for some days carries the line's name and an id that ends like this.
const STANDS_IN = /-ev\d*$/;

/** The question for the stops around a place. `reach` in metres. */
export const nearbyUrl = ([longitude, latitude], reach = STOP_REACH) =>
  `${TRANSIT}/locations/nearby?${new URLSearchParams({ latitude, longitude, distance: reach, results: "20", stops: "true", poi: "false", linesOfStops: "true" })}`;

/** The lines that stop here as [name, product], each name once, S-Bahn first. */
function linesOf(lines = []) {
  const all = lines.filter((l) => l.name && !STANDS_IN.test(l.id ?? "")).map((l) => [l.name, l.product])
    .sort((a, b) => group(a[1]) - group(b[1]) || a[0].localeCompare(b[0], "de", { numeric: true }));
  return all.filter(([name], i) => all.findIndex((l) => l[0] === name) === i);
}

/** From the service's answer the five nearest stops with a line: [{ name, metres, lines, where }]. home: in the city's metres. */
export function stopsAround(answer, home) {
  return answer.filter((s) => s.name && s.location?.latitude && s.location.longitude)
    .map((s) => ({ name: stopName(s.name).replace(/\s*\[(.+)\]$/, ", $1").trim(), lines: linesOf(s.lines), where: offset(home, toMetres(s.location.latitude, s.location.longitude)) }))
    .map((s) => ({ ...s, metres: away(s.where) }))
    .filter((s) => s.lines.length && s.metres <= STOP_REACH)
    .sort((a, b) => a.metres - b.metres).slice(0, 5);
}

/** The stops near an address, in a straight line, each with the lines that stop there. */
export function stopsNear(lonLat, get) {
  const read = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  return figure(TIMETABLE, read, async (note) => {
    const found = stopsAround(await limited(get, TRANSIT_LIMIT)(nearbyUrl(lonLat)), toMetres(lonLat[1], lonLat[0]));
    if (!found.length) return null;
    note.places = found.map(({ name, where }) => [name, ...where]);
    return found.map(({ name, metres, lines }) => ({ name, metres, lines }));
  }, NO_STOP);
}

const CRIME_URL = "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";

/** In how many of the table's areas each group's rate of the newest year is higher than in this one. */
function rankOf(data, years) {
  const year = Math.max(...Object.keys(years));
  const rows = Object.values(data.areas).map((a) => a.years[year]).filter(Boolean);
  return { of: rows.length, higher: Object.fromEntries(data.groups.map((g, i) => [g, rows.filter((row) => row[i] > years[year][i]).length])) };
}

/** Police figures per 100,000 residents for a police area, and Berlin beside them, from the table baked by scripts/bake_crime.mjs. */
export async function crime(area, get) {
  const source = `Police Berlin, Kriminalitätsatlas, ${CRIME_URL}`;
  const table = limited(get)(new URL("../data/baked/crime.json", import.meta.url).href);
  const read = (pick, more, nothing) => figure(source, "2025", async () => {
    const data = await table;
    const [name, years] = pick(data);
    return years ? { name, years: Object.fromEntries(Object.entries(years).map(([y, row]) => [y, Object.fromEntries(data.groups.map((g, i) => [g, row[i]]))])), ...more(data, years) } : null;
  }, nothing);
  const [mine, city] = await Promise.all([
    read((d) => [d.areas[area]?.name, d.areas[area]?.years], (d, years) => ({ rank: rankOf(d, years) }), "this police area is not in the table"),
    read((d) => ["Berlin", d.berlin], () => ({})),
  ]);
  return { area: mine, berlin: city };
}

// For the rent check (rent_sources.js), which asks the same service the same way.
export { contains, distance, figure, limited, near, quote, url, WFS };

/** All facts at once. One source that fails leaves its own fact empty and never stops the others. */
export async function factsAt(address, get) {
  const [noise, kitaCount, school, wohnlage] = await Promise.all([nightNoise(address.at, get), kitas(address.at, get), primarySchool(address.at, get), rentArea(address.at, get)]);
  return { noise, kitas: kitaCount, school, wohnlage, area: address.area };
}
