// Reads whatever the visitor pastes: a map link, a listing link, an address, a copied listing.
// Plain code, no AI and no network. It never opens the link: it reads only what the text itself says.
import { parseAddress } from "./berlin.js";

const DISTRICTS = "Adlershof,Alt-Hohenschönhausen,Alt-Treptow,Altglienicke,Baumschulenweg,Biesdorf,Blankenburg,Blankenfelde,Bohnsdorf,Borsigwalde,Britz,Buch,Buckow,Charlottenburg,Charlottenburg-Nord,Dahlem,Falkenberg,Falkenhagener Feld,Fennpfuhl,Französisch Buchholz,Friedenau,Friedrichsfelde,Friedrichshagen,Friedrichshain,Frohnau,Gatow,Gesundbrunnen,Gropiusstadt,Grünau,Grunewald,Hakenfelde,Halensee,Hansaviertel,Haselhorst,Heiligensee,Heinersdorf,Hellersdorf,Hermsdorf,Johannisthal,Karlshorst,Karow,Kaulsdorf,Kladow,Konradshöhe,Köpenick,Kreuzberg,Lankwitz,Lichtenberg,Lichtenrade,Lichterfelde,Lübars,Mahlsdorf,Malchow,Mariendorf,Marienfelde,Märkisches Viertel,Marzahn,Mitte,Moabit,Müggelheim,Neu-Hohenschönhausen,Neukölln,Niederschöneweide,Niederschönhausen,Nikolassee,Oberschöneweide,Pankow,Plänterwald,Prenzlauer Berg,Rahnsdorf,Reinickendorf,Rosenthal,Rudow,Rummelsburg,Schmargendorf,Schmöckwitz,Schlachtensee,Schöneberg,Siemensstadt,Spandau,Staaken,Steglitz,Tegel,Tempelhof,Tiergarten,Waidmannslust,Wannsee,Wartenberg,Wedding,Weißensee,Westend,Wilhelmsruh,Wilhelmstadt,Wilmersdorf,Wittenau,Zehlendorf".split(",");
const PORTALS = [["immobilienscout24.de", "ImmoScout24"], ["immowelt.de", "Immowelt"], ["kleinanzeigen.de", "Kleinanzeigen"], ["wg-gesucht.de", "WG-Gesucht"], ["inberlinwohnen.de", "inberlinwohnen"], ["degewo.de", "degewo"], ["gewobag.de", "Gewobag"], ["howoge.de", "HOWOGE"], ["gesobau.de", "GESOBAU"], ["wbm.de", "WBM"], ["stadtundland.de", "STADT UND LAND"]];

// Below this line a portal shows other flats. Their floors and rents must never be taken for this one.
export const OTHER_FLATS = /^.*(?:Ähnliche (?:Objekte|Angebote|Wohnungen|Anzeigen|Immobilien)|Weitere (?:Angebote|Objekte|Wohnungen|Anzeigen)|Das könnte (?:dich|Sie|dir|Ihnen)|Andere Nutzer|Similar (?:homes|flats|properties|listings)).*$/im;
const ABOUT_FLOOR = /\b(?:Etagen?|Stock(?:werke?)?|Geschosse?|Floor)\b/i;

/** The part of a pasted page that belongs to this flat. */
export function thisFlat(text) {
  const others = OTHER_FLATS.exec(text);
  return others && others.index > 0 ? text.slice(0, others.index) : text;
}

const plain = (s) => s.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss").replace(/[^a-z0-9]+/g, " ");
const district = (text) => {
  const t = ` ${plain(text)} `;
  const named = DISTRICTS.map((name) => ({ name, at: t.indexOf(` ${plain(name)} `) })).filter((d) => d.at >= 0);
  return named.sort((a, b) => a.at - b.at || b.name.length - a.name.length)[0]?.name || null;
};
const inBerlin = ([lat, lon]) => lat > 52.33 && lat < 52.69 && lon > 13.08 && lon < 13.77;
const number = (s) => +s.replace(/\.(?=\d{3})/g, "").replace(",", ".");
const decode = (s) => { try { return decodeURIComponent(s.replaceAll("+", " ")); } catch { return s; } };

function readMap(url) {
  const full = decode(url.href);
  if (/^(maps\.app\.goo\.gl|goo\.gl)$/.test(url.hostname)) return { kind: "map", short: true };
  // The pin (!3d, !4d) is the place. The part after @ is only where the camera looked.
  const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(full) || /[?&](?:q|query|ll|center|destination|mlat)=(-?\d+\.\d+)[, ]+(-?\d+\.\d+)/.exec(full) || /[?&]mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/.exec(full);
  const named = /\/maps\/(?:place|search)\/([^/@]+)/.exec(full)?.[1] || url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("address") || "";
  const camera = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(full);
  const at = pin || camera;
  return { kind: "map", coords: at ? [+at[1], +at[2]] : null, rough: !pin && !!camera, address: parseAddress(named) };
}

/** The floor of the flat and the number of floors the listing claims for the house. Ground floor is 0. */
function levels(text) {
  const pair = /\bEtage\s*:?\s*(\d{1,2})\s*(?:von|\/)\s*(\d{1,2})/i.exec(text);
  if (pair) return { floor: +pair[1], floors: +pair[2] };
  // The labelled field (at the start of a line, or with a colon) counts before any floor named in the prose.
  const field = /(?:^[^\S\n]*Etage\s*:?|(?<!\d\.\s?)\bEtage\s*:)\s*(\d{1,2})\b/im.exec(text);
  const one = field || /(\d{1,2})\.\s*(?:OG|Obergeschoss|Stock|Etage)/i.exec(text) || /\bEtage\s*:?\s*(\d{1,2})\b/i.exec(text);
  const house = /\b(?:Etagenzahl|Etagen(?:anzahl)?|Anzahl der (?:Etagen|Geschosse)|Geschosse)\s*:?\s*(\d{1,2})\b/i.exec(text) || /(\d{1,2})[- ]?(?:geschossig|stöckig)/i.exec(text);
  return { floor: one ? +one[1] : /\bErdgeschoss\b|\bEG\b/.test(text) ? 0 : undefined, floors: house ? +house[1] : undefined };
}

const EURO = "(?:€|EUR\\b|Euro\\b)";
const AMOUNT = "(?<![\\d.,])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{2,5}(?:,\\d{1,2})?)";
const COSTS = /^(?:Netto-?\s?)?(?:Kaltmiete|Grundmiete|Nebenkosten|Betriebskosten|Heizkosten|Warmmiete|Gesamtmiete|Miete|Kaution)/i;
const FIELDS = /^(?:Zimmer|Anzahl|Wohnfläche|Fläche|Größe|Etage|Baujahr|Objekt)/i;
const COMPANY = /\b(?:AG|KG|eG|UG|GmbH|mbH|Impressum|Anbieter|Postfach|Tel(?:efon)?|Fax)\b/;

/** The value beside a label: on its line, on the line below or on the line above, whichever way the page is built.
 *  `other` is the opposite kind of rent ("warm" or "kalt"): a figure that it claims is not taken. */
function beside(lines, label, value, known, other) {
  const starts = new RegExp(`^(?:${label})`, "i"), same = new RegExp(`(?:${label})[^\\d\\n]{0,25}${value}`, "i"), before = new RegExp(`${value}[^\\S\\n]*(?:${label})`, "i"), alone = new RegExp(`^[+\\s]*(?:ca\\.\\s*)?${value}$`, "i");
  // Claimed: the other word stands between label and figure, or right after the figure without a figure of its own.
  const between = new RegExp(`\\b${other}(?:miete)?\\b`, "i"), after = new RegExp(`^\\s*\\(?${other}(?:\\b|miete\\b(?![^\\d\\n]{0,25}\\d))`, "i");
  const claimed = (m) => other && (between.test(m[0]) || after.test(m.input.slice(m.index + m[0].length)));
  for (const line of lines) {
    const labelled = same.exec(line), m = labelled && !claimed(labelled) ? labelled : before.exec(line);
    if (m) return m[1];
  }
  for (let i = 0; i < lines.length; i++) {
    if (!starts.test(lines[i])) continue;
    const above = i > 0 && alone.exec(lines[i - 1]), below = i + 1 < lines.length && alone.exec(lines[i + 1]);
    if (!above) { if (below) return below[1]; continue; }
    // A value stands above: walk up the table. If it starts with a label, the values stand below their labels.
    let top = i;
    while (top > 0 && (alone.test(lines[top]) ? known.test(lines[top - 1]) : alone.test(lines[top - 1]))) top--;
    const own = known.test(lines[top]) ? below : above;
    if (own) return own[1];
  }
  return undefined;
}
const firstOf = (labels, find) => { for (const l of labels) { const v = find(l); if (v !== undefined) return number(v); } return undefined; };

/** The address of the flat, not of the company that lets it. A page without the flat's address gives null. */
function flatAddress(lines) {
  const found = [];
  lines.forEach((line, i) => {
    const l = line.replace(/^[^:]{0,20}:\s*/, "").trim(), next = lines[i + 1] || "";
    if (!/^\S.{2,60}$/.test(l) || /€|m²|qm|zimmer|zi\./i.test(l) || ABOUT_FLOOR.test(l)) return;
    const split = /^1[0-4]\d{3}\s/.test(next) && !/\b1[0-4]\d{3}\b/.test(l);
    const address = parseAddress(split ? `${l.replace(/,\s*$/, "")}, ${next}` : l);
    if (!address || address.number > 999) return; // a year, not a house number
    const around = lines.slice(Math.max(0, i - 2), i + (split ? 4 : 3)).join("\n");
    found.push({ address, company: address.plz !== null && COMPANY.test(around), i });
  });
  const own = found.filter((f) => !f.company);
  return own.find((f) => f.address.plz) || (found.some((f) => f.company) ? null : own[0]) || null;
}

/** What one pasted text tells about the place and the flat. Fields it does not find are left out. */
export function readInput(text) {
  const t = text.trim();
  const out = { kind: "text", place: {}, flat: {} };
  if (!t) return { ...out, kind: "empty" };
  const link = /https?:\/\/\S+/.exec(t)?.[0];
  if (link) {
    let url;
    try { url = new URL(link); } catch { return { ...out, kind: "unknown" }; }
    const host = url.hostname.replace(/^www\./, "");
    out.link = url.href;
    const isMap = /(^|\.)google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps") || /^maps\.google\./.test(host) || /^(maps\.app\.goo\.gl|goo\.gl|maps\.apple\.com|openstreetmap\.org)$/.test(host);
    if (isMap) {
      const m = readMap(url);
      out.kind = "map";
      if (m.short) out.place.short = true;
      if (m.address) out.place.address = m.address;
      if (m.coords) { out.place.coords = m.coords; if (m.rough) out.place.rough = true; if (!inBerlin(m.coords)) out.place.outside = true; }
    } else {
      out.kind = "listing";
      out.portal = PORTALS.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1] || host;
      out.ref = /(\d{5,})/.exec(url.pathname)?.[1];
      const d = district(decode(url.pathname));
      if (d) out.place.district = d;
    }
  }
  const rest = thisFlat(t.replace(/https?:\/\/\S+/g, " ").trim()).trim();
  if (rest) {
    const coords = /(-?\d{1,2}\.\d{4,})\s*,\s*(-?\d{1,2}\.\d{4,})/.exec(rest);
    if (coords) out.place.coords = [+coords[1], +coords[2]];
    // A number and its unit often stand on two lines. Free prose is left for the AI step.
    const lines = rest.replace(/(?<![\d.,])([\d.,]+)[^\S\n]*\n\s*(?=(?:€|EUR\b|Euro\b|m²|qm\b))/g, "$1 ").split(/\n|;|•|\|/).map((l) => l.replace(/\s+/g, " ").trim())
      // "kalt/warm" does not say which one the figure is: without the label it is a lone price, and the visitor is asked.
      .map((l) => l.replace(/^\D*?\b(?:kalt ?\/ ?warm|warm ?\/ ?kalt)\b\D*(?=\d)/i, "")).filter(Boolean);
    const at = flatAddress(lines);
    if (at) out.place.address = at.address;
    const postcode = lines.findIndex((l) => /\b1[0-4]\d{3}\s+\p{L}/u.test(l) && !COMPANY.test(l));
    const plz = at?.address.plz || /\b(1[0-4]\d{3})\s+\p{L}/u.exec(lines[postcode] || "")?.[1] || /(?<![\d.,/-])(1[0-4]\d{3})(?![\d.,/-])(?!\s*(?:€|EUR|m²))/.exec(rest)?.[1];
    if (plz) out.place.plz = plz;
    const near = at ? at.i : postcode;
    const d = (near >= 0 && district(lines.slice(Math.max(0, near - 1), near + 2).join("\n"))) || (at?.address.plz ? null : district(rest));
    if (d) out.place.district = d;
    const cost = (labels, other) => firstOf(labels, (l) => beside(lines, l, `${AMOUNT}\\s*${EURO}(?!\\s*/)`, COSTS, other));
    const flat = {
      rent: cost(["Netto-?\\s?kaltmiete", "Kaltmiete", "Grundmiete", "kalt\\b"], "warm"),
      service: cost(["Nebenkosten", "Betriebskosten(?! \\(warm\\))", "(?<!inkl\\.? )\\bNK\\b"]),
      heat: cost(["Heizkosten", "Betriebskosten \\(warm\\)"]),
      warm: cost(["Warmmiete", "Gesamtmiete", "Miete inkl\\.? NK", "warm\\b"], "kalt"),
      size: firstOf(["Wohnfläche", "Größe", "Fläche"], (l) => beside(lines, l, "(\\d{2,3}(?:[.,]\\d{1,2})?)\\s*(?:m²|m2|qm)(?:.*)", FIELDS)) ?? firstOf([""], () => /(?<![\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:m²|m2|qm)/i.exec(rest)?.[1]),
      rooms: firstOf(["Zimmer|Zi\\b|rooms?"], () => lines.map((l) => /(?<![\d.,])(\d(?:[.,][05]0?)?)\s?-?\s?(?:Zimmer|Zi\b|rooms?)/i.exec(l) || /^(?:Anzahl (?:der )?)?Zimmer:\s*(\d(?:[.,][05]0?)?)$/i.exec(l)).find(Boolean)?.[1] ?? beside(lines, "(?:Anzahl (?:der )?)?Zimmer$", "(\\d(?:[.,][05]0?)?)", FIELDS) ?? lines.map((l) => /^Zimmer\s*(\d(?:[.,]5)?)$/i.exec(l)?.[1]).find(Boolean)),
      ...levels(rest),
      // Only the energy a home uses up itself. Primary energy is another figure and must not pass for it.
      energy: firstOf(["(?:End)?energie(?:bedarf|verbrauch)[^:]{0,60}:?"], (l) => { const own = lines.filter((x) => !/Primärenergie/i.test(x)); return /(?<![\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*kWh/i.exec(own.join("\n"))?.[1] ?? beside(own, l, "(\\d{2,3}(?:[.,]\\d{1,2})?)", /energie/i); }),
      heating: /Gas-?etagenheizung/i.test(rest) ? "own gas boiler" : /Fernwärme/i.test(rest) ? "district heating" : /Zentralheizung/i.test(rest) ? "central heating" : undefined,
      says: /\bruhig/i.test(rest) ? "quiet" : undefined,
    };
    // A price that stands alone near the top: the page does not say if it is with or without the extra costs, so the visitor is asked.
    if (flat.rent === undefined) { const alone = new RegExp(`^${AMOUNT}\\s*${EURO}(?:\\s*VB)?$`, "i"), l = lines.find((x, i) => alone.test(x) && !COSTS.test(lines[i - 1] || "") && !COSTS.test(lines[i + 1] || "")); if (l) flat.price = number(alone.exec(l)[1]); }
    out.flat = Object.fromEntries(Object.entries(flat).filter(([, v]) => v !== undefined));
  }
  const p = out.place;
  out.level = p.address || (p.coords && !p.rough && !p.outside) ? "building" : p.plz || p.district || p.rough ? "area" : "none";
  return out;
}
