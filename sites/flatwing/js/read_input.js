// Reads whatever the visitor pastes: a map link, a listing link, an address, a copied listing.
// Plain code, no AI and no network. It never opens the link: it reads only what the text itself says.
import { DISTRICTS, elsewhere, namesBerlin, parseAddress } from "./berlin.js";
import { ALONE, collect, forCosts, forRents, warmAfterCosts } from "./cost_lines.js";

const PORTALS = [["immobilienscout24.de", "ImmoScout24"], ["immowelt.de", "Immowelt"], ["kleinanzeigen.de", "Kleinanzeigen"], ["wg-gesucht.de", "WG-Gesucht"], ["inberlinwohnen.de", "inberlinwohnen"], ["degewo.de", "degewo"], ["gewobag.de", "Gewobag"], ["howoge.de", "HOWOGE"], ["gesobau.de", "GESOBAU"], ["wbm.de", "WBM"], ["stadtundland.de", "STADT UND LAND"]];

// Below this line a portal shows other flats. Their floors and rents must never be taken for this one.
export const OTHER_FLATS = /^.*(?:Ähnliche (?:Objekte|Angebote|Wohnungen|Anzeigen|Immobilien)|Weitere (?:Angebote|Objekte|Wohnungen|Anzeigen|Einheiten)|Weiteres vom Anbiete(?:r|nden)|Das könnte (?:dich|Sie|dir|Ihnen)|Andere Nutzer|Similar (?:homes|flats|properties|listings)).*$/im;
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

// English floors, in digits and in words. A floor of a shop or a laundry in the house is not the flat's floor.
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
const EN_FLOOR = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)|(${ORDINALS.join("|")})|ground)[- ]floor\\b(?![- ](?:heating|plan))`, "gi");
const THINGS = "(?:shops?|stores?|supermarket|market|bakery|caf[eé]|restaurant|bar|pub|gym|fitness|laundry|offices?|practice|doctor|dentist|pharmacy|kindergarten|daycare|bike|bicycle|storage|cellar|garage|(?:yoga|dance|music|(?<!of[- ]the[- ])art|pilates|tattoo|recording) studio|parking|lobby|entrance|mailbox(?:es)?|kiosk|hairdresser|salon|bank|clinic|florist)";
const THING_BEFORE = new RegExp(`\\b${THINGS}(?![\\p{L}])`, "iu");
// "Ground floor shop", "the ground floor has a bakery"
const THING_AFTER = new RegExp(`^[^\\S\\n]*(?:of the (?:house|building)[^\\S\\n]*)?(?:(?:is|has|houses)[^\\S\\n]+)?(?:(?:a|an|the)[^\\S\\n]+)?(?:(?!(?:near|next|close|with|above|by|and|flat|apartment)\\b)\\w+[^\\S\\n]+)?${THINGS}(?![\\p{L}])`, "iu");
// "flat with parking on the 4th floor", "flat close to shops on the 3rd floor": the thing only describes the flat.
// "Next to the gym on the 6th floor" says where the gym is, so with "near" and the like an article keeps the thing.
const BESIDE = new RegExp(`\\b(?:(?:(?:close|next) to|near)(?![^\\S\\n]+(?:a|an|the)\\b)|with(?=[^\\S\\n]+(?:(?:a|an|the)[^\\S\\n]+)?(?:bike|bicycle|storage|cellar|garage|parking|mailbox)))[^\\S\\n]+(?:(?:a|an|the)[^\\S\\n]+)?(?:${THINGS}(?![\\p{L}])[^\\S\\n]*(?:rooms?\\b[^\\S\\n]*)?)+`, "giu");
const ON_THE = /(?:\b(?:is|located|situated|lies)\s+)?\b(?:on|in|at)\s+(?:the\s+)?$/i;
const THE_FLAT = /\b(?:flat|apartment|apt|rooms?|bedrooms?|studio|maisonette|loft|penthouse|home|place|unit|it|we|you|sqm)\b|m²/i;

/** The floor the English words give the flat. Two different ones and nobody can tell: none. */
function englishFloor(text) {
  const found = [];
  for (const m of text.matchAll(EN_FLOOR)) {
    // only what stands in the same part of the sentence, and near: a page without any full stop stays fast
    let before = text.slice(Math.max(0, m.index - 80), m.index).split(/[.!?,](?=\s)|[;•|()\n]|\band(?= (?:the )?(?:flat|apartment)\b)/).at(-1);
    // shops sit on the ground floor, so there the words stay as they are
    const without = before.replace(BESIDE, "");
    const beside = without !== before && !!(m[1] || m[2]) && THE_FLAT.test(without);
    if (beside) before = without;
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (THING_BEFORE.test(before) || THING_AFTER.test(after)) continue;
    // "Florist on the ground floor": what stands on a floor must be the flat, or nothing at all
    const rest = before.replace(ON_THE, "");
    // "furnished on the 3rd floor", "newly renovated on the 2nd floor" describe the flat, they are no thing
    if (rest !== before && !/^\s*(?:(?:\w+ly\s+)?\w+ed\s+)?$/i.test(rest) && !THE_FLAT.test(rest)) continue;
    const floor = m[1] ? +m[1] : m[2] ? ORDINALS.indexOf(m[2].toLowerCase()) + 1 : 0;
    found.push({ floor, beside, bare: /^\s*(?:$|[.,;|•()])/.test(after), own: THE_FLAT.test(before) || /^\s*(?:flat|apartment)\b/i.test(after) });
  }
  // A floor after "with bike storage" may be the storage's, so it counts only if no other floor is named.
  // "Ground floor access" names no floor of the flat, a bare "Ground floor." does.
  const direct = found.filter((f) => !f.beside);
  const counted = direct.some((f) => f.floor || f.own || f.bare) ? direct : found;
  const own = counted.filter((f) => f.own);
  const floors = new Set((own.length ? own : counted).map((f) => f.floor));
  return floors.size === 1 ? [...floors][0] : undefined;
}

/** The floor of the flat and the number of floors the listing claims for the house. Ground floor is 0. */
function levels(text) {
  const pair = /\bEtage\s*:?\s*(\d{1,2})\s*(?:von|\/)\s*(\d{1,2})/i.exec(text);
  if (pair) return { floor: +pair[1], floors: +pair[2] };
  // The labelled field (at the start of a line, or with a colon) counts before any floor named in the prose.
  // The number must stand alone: in "Etage 2 Personen" and "Etage: 2 Zimmer" it belongs to the next word.
  // "Wohnungen pro Etage: 2" counts flats. Fields with different numbers are the headings of the levels of a maisonette.
  const fields = [...text.matchAll(/(?<!\b(?:je|jeder|pro|per)\s)(?:^[^\S\n]*Etage\s*:?|(?<!\d\.\s?)\bEtage\s*:)\s*(\d{1,2})(?=[^\S\n]*(?:$|[.,](?!\d)|[;|•()/]|(?:von|OG|Obergeschoss|Stock)\b))/gim)];
  const field = new Set(fields.map((m) => +m[1])).size === 1 && fields[0];
  const one = field || /(\d{1,2})\.\s*(?:OG|Obergeschoss|Stock|Etage)/i.exec(text) || /(?<!\b(?:je|jeder|pro|per)\s)\bEtage\s*:?\s*(\d{1,2})\b/i.exec(text);
  const house = /\b(?:Etagenzahl|Etagen(?:anzahl)?|Anzahl der (?:Etagen|Geschosse)|Geschosse)\s*:?\s*(\d{1,2})\b/i.exec(text) || /(\d{1,2})[- ]?(?:geschossig|stöckig)/i.exec(text);
  // English: the field "floor: 2", else "5th floor" or "ground floor". "Floor plan" and "wooden floors" say nothing.
  const labelledFloor = /(?:^|[,;|•(])[^\S\n]*floor[^\S\n]*:[^\S\n]*(\d{1,2})(?=[^\S\n]*(?:$|[.,;|•()/]|of\b))/im.exec(text)?.[1];
  const of = /\b(?:top|\d{1,2}(?:st|nd|rd|th))[- ]floor of (\d{1,2})\b/i.exec(text);
  const named = one?.[1] ?? labelledFloor;
  const floor = named !== undefined ? +named : englishFloor(text) ?? (/\bErdgeschoss\b|\bEG\b/.test(text) ? 0 : undefined);
  return { floor, floors: house || of ? +(house || of)[1] : undefined };
}

const EURO = "(?:€|EUR\\b|Euro\\b)";
const AMOUNT = "(?<![\\d.,])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{2,5}(?:,\\d{1,2})?)";
const COSTS = /^(?:Netto-?\s?)?(?:Kaltmiete|Grundmiete|Nebenkosten|Betriebskosten|Heizkosten|Warmmiete|Gesamtmiete|Miete|Kaution)/i;
const FIELDS = /^(?:Zimmer|Anzahl|Wohnfläche|Fläche|Größe|Etage|Baujahr|Objekt)/i;
const COMPANY = /\b(?:AG|KG|eG|UG|GmbH|mbH|Impressum|Anbieter|Postfach|Tel(?:efon)?|Fax)\b/;

// A line labelled as an office's address.
const OFFICE = /^(?:Büro|Office|Hausverwaltung|Kontakt)\s*:/i;

// English listings. These wordings do not occur in a German one, so the German reading stays as it is.
const EN_AMOUNT = "(?<![\\d.,])(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{2,5}(?:[.,]\\d{1,2})?)(?![.,]?\\d)";
const EN_EURO = "(?:€|EUR\\b|euros?\\b)";
// A price per area is no rent. "per month" and "/ Warm rent" after the figure are fine.
const EN_END = `(?!\\s*${EN_EURO}?\\s*(?:(?:/|per\\b|a\\b)\\s*(?:m²|m2|m\\b|qm\\b|sqm\\b|sq\\b|square\\b)|m²|sqm\\b))`;
const EN_MONTHLY = "(?:(?:/|per|a)\\s*month|monthly)";
const labelled = (label) => new RegExp(`\\b(?:${label})\\s*(?:${EN_MONTHLY}\\s*)?[:=]?\\s*(?:(?:is|of|approx\\.|ca\\.)\\s*)?(?:(?:€|EUR)\\s*)?${EN_AMOUNT}${EN_END}`, "i");
const COLD_LABEL = "cold rent|base rent|rent \\(cold\\)", WARM_LABEL = "warm rent|total rent|rent \\(warm\\)|(?<!(?:cold|base) )rent,? (?:including|incl\\.?) [^\\d\\n:€]{1,40}";
const EN_COLD = [labelled(COLD_LABEL), new RegExp(`${EN_AMOUNT}\\s*${EN_EURO}\\s*cold\\b`, "i"), new RegExp(`€\\s*${EN_AMOUNT}\\s*cold\\b`, "i")];
const EN_WARM = [labelled(WARM_LABEL), new RegExp(`${EN_AMOUNT}\\s*${EN_EURO}\\s*warm\\b`, "i")];
// A pasted page often puts the label and its figure on lines of their own
const EN_VALUE = `(?:(?:€|EUR)\\s*)?${EN_AMOUNT}(?:\\s*${EN_EURO})?(?:\\s*${EN_MONTHLY})?`;
const EN_COSTS = new RegExp(`^(?:${COLD_LABEL}|${WARM_LABEL}|total rent|(?:additional|extra|service|heating|utility|operating|running) (?:costs?|charges?)|utilities|deposit)(?!\\w)`, "i");
// The two other parts of a month in an English listing: a figure with its euro, never a year, a range or a price per area.
const EN_PART = (label) => [`(?:€|EUR)\\s*${EN_AMOUNT}`, `${EN_AMOUNT}\\s*${EN_EURO}`].map((figure) =>
  new RegExp(`^[^\\p{L}\\d]*(?:${label})\\s*(?:${EN_MONTHLY}\\s*)?[:=]?\\s*(?:(?:approx\\.|ca\\.)\\s*)?${figure}${EN_END}(?!\\s*(?:-|–|to\\b)\\s*(?:€|EUR)?\\s*\\d)`, "iu"));
const EN_HEATING = "heating(?: costs?| charges?)?";
const EN_SERVICE = EN_PART(`(?:(?:service|additional|extra|operating|running) (?:costs?|charges?)|utilities|utility costs)(?:\\s*\\(?(?:not )?(?:excluding|excl\\.?|without|plus|including|incl\\.?|with) (?:the )?${EN_HEATING}\\)?)?`);
const EN_HEAT = EN_PART(`${EN_HEATING}(?:\\s*\\([^()\\d\\n]{0,60}\\))?`);
const englishNumber = (s) => /,\d{3}/.test(s) ? +s.replaceAll(",", "") : number(s);
const englishAmount = (lines, patterns, label) => {
  for (const pattern of patterns) for (const line of lines) { const m = pattern.exec(line); if (m) return englishNumber(m[1]); }
  const found = beside(lines, `(?:${label})(?:\\s*${EN_MONTHLY})?\\s*:?$`, EN_VALUE, EN_COSTS);
  return found === undefined ? undefined : englishNumber(found);
};

// The heating named inside a label of the service charges, "Nebenkosten ohne Heizkosten: 120 €": that figure is the charges'.
const CHARGES = "(?:Nebenkosten|Betriebskosten|\\bNK\\b)";
const WITH_OR_WITHOUT = "(?:ohne|exkl\\.?|exklusive|zzgl\\.?|zuzüglich|plus|without|excluding|excl\\.?|inkl\\.?|inklusive|incl\\.?|including|einschl\\.?|einschließlich)";
const HEAT_LABEL = `(?<!${CHARGES}[^\\d\\n]{0,20}${WITH_OR_WITHOUT}\\s*(?:der |die )?)(?:Heizkosten|\\bHK\\b)`; // "HK" is the short form, as "NK" is
// "Heizkosten), Kaltmiete: 700 €" and "Heizkosten nicht in den Nebenkosten: ..." lead to the figure of the other word.
const HEAT_OWN = `${HEAT_LABEL}(?![^\\d\\n]{0,25}(?:miete|kosten|\\bNK\\b|Kaution))`;
const HEAT_APART = `${HEAT_LABEL} \\(?(?:sind )?nicht in (?:den )?(?:Neben|Betriebs)kosten enthalten\\)?`;
// "Miete inkl. NK" is a warm rent. LABELS: the lines of a table that name a figure of a month.
const RENT_WITH = "Miete (?:inkl\\.?|inklusive|einschl\\.?|einschließlich) (?:der |aller )?(?:NK|Nebenkosten|Betriebskosten|Heizkosten|Heizung)";
const LABELS = { test: (line) => COSTS.test(line) || EN_COSTS.test(line) || /^(?:NK|BK|Umlagen?|Heiz|Warmwasser|Brutto|utilities|heating|hot water)/i.test(line) };
// "Kaltmiete 700 € zzgl. 150 € Nebenkosten zzgl. 80 € Heizkosten": behind the rent the parts stand figure first, so the line is a list too.
const FIGURE_THEN_CHARGES = /(?<![\d.,])\d[\d.,]*\s*(?:€|EUR\b|Euro\b)\s*(?:\bNK\b|Nebenkosten|Betriebskosten)/i; // a figure starts where no digit stands before it, or a long run of digits is tried from each of them
const FIGURE_FIRST = new RegExp(`^(\\d[\\d.,]*\\s*(?:€|EUR|Euro)\\s*${CHARGES})\\s*\\(?(${WITH_OR_WITHOUT}[^\\d\\n]*Heiz.*)$`, "i");

/** The value beside a label: on its line, on the line below or on the line above, whichever way the page is built. past false: see below. */
function beside(lines, label, value, known, past = true) {
  const starts = new RegExp(`^(?:${label})`, "i"), same = new RegExp(`(?:${label})[^\\d\\n]{0,25}${value}`, "i"), before = new RegExp(`${value}[^\\S\\n]*(?:${label})`, "i"), alone = new RegExp(`^[+\\s]*(?:ca\\.\\s*)?${value}$`, "i");
  for (const line of lines) {
    let m = same.exec(line);
    // past false: where a figure stands right before the label ("230 € NK = 930 € warm"), the label has its figure already and what follows "=" is the line's total
    if (m && !past && m[0].includes("=") && /(?<![\d.,])\d[\d.,]*\s*(?:€|EUR|Euro)\s*$/i.test(line.slice(0, m.index))) m = null;
    m ||= before.exec(line);
    if (m) return m[1];
  }
  for (let i = 0; i < lines.length; i++) {
    const found = starts.test(lines[i]) ? valueNear(lines, i, alone, known) : undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}
/** The value of the label that is line i, from the line below or the line above. */
function valueNear(lines, i, alone, known) {
  const above = i > 0 && alone.exec(lines[i - 1]), below = i + 1 < lines.length && alone.exec(lines[i + 1]);
  if (!above) return below ? below[1] : undefined;
  // A value stands above: walk up the table. If it starts with a label, the values stand below their labels.
  let top = i;
  while (top > 0 && (alone.test(lines[top]) ? known.test(lines[top - 1]) : alone.test(lines[top - 1]))) top--;
  const own = known.test(lines[top]) ? below : above;
  return own ? own[1] : undefined;
}
const firstOf = (labels, find) => { for (const l of labels) { const v = find(l); if (v !== undefined) return number(v); } return undefined; };

const PAIR = /(\d[\d.,]*\s*(?:€|EUR|Euro)\s*(?:kalt|warm)(?![\p{L}])(?!\s*[:=]?\s*\d))/iu;
const BOTH_FIRST = ["kalt", "warm"].map((word) => new RegExp(`\\d\\s*(?:€|EUR|Euro)\\s*${word}(?![\\p{L}])(?!\\s*[:=]?\\s*\\d)`, "iu"));

// A line about rooms is no address, but Zimmerstraße, Zimmermannstraße and Zimmererweg are streets.
const ROOMS = /zimmer(?!(?:mann|er)?[- ]?(?:str\.|straße|strasse|weg))|zi\./i;

// A label that says the address beside it is the flat's own.
const FLAT_LABEL = /(?<![\p{L}])(?:Adresse|Anschrift|Lage|Objekt(?:adresse|anschrift)?|Standort|Address|Location)[^\S\n]*:[^\S\n]*$/iu;
// An address inside a sentence or a long line: a street's name and a house number, with what may follow them.
const SUFFIX = "(?:[Ss]tr\\.|[Ss]traße|[Ss]trasse|[Aa]llee|[Ww]eg|[Pp]latz|[Dd]amm|[Uu]fer|[Cc]haussee|[Rr]ing|[Gg]asse|[Zz]eile|[Ss]teig|[Pp]fad)";
const INLINE = new RegExp(`(?<![\\p{L}\\p{N}.'-])(` +
  `(?:\\p{Lu}[\\p{L}-]*(?:er|sche[rn]?)[ -](?:Straße|Strasse|Str\\.|Allee|Platz|Damm|Chaussee|Weg|Ufer|Ring))` +
  `|(?:(?:Am|An der|Alt|Zur|Zum|Unter den) \\p{Lu}[\\p{L}-]*)` +
  `|(?:(?:Straße|Allee|Platz) (?:der|des) (?:\\p{Lu}[\\p{L}-]*)(?: \\p{Lu}[\\p{L}-]*)?)` +
  `|\\p{Lu}[\\p{L}'.-]*${SUFFIX})` +
  `[^\\S\\n]*(\\d{1,3}(?:[^\\S\\n]?[a-zA-Z](?![\\p{L}]))?)(?![\\p{L}\\d]|[.,]\\d)` +
  `((?:[^\\S\\n]*[,(]?[^\\S\\n]*(?:in )?(?:D-)?1[0-4]\\d{3}(?![\\d.,]))?(?:[^\\S\\n]*,?[^\\S\\n]*(?:in )?Berlin(?![\\p{L}]))?)`, "gu");
// A company by its name. No street is called that.
const FIRM_NAME = /(?<!\p{L})(?:GmbH|mbH|AG|KG|OHG|UG|GbR|SE|eG|e\.G\.|Ltd|Inc|Immobilien|Hausverwaltung|\p{L}*(?:gesellschaft|genossenschaft))(?![\p{L}-])/u;
// What stands under or beside a company's own address: its imprint and its telephone.
const IMPRINT = /^(?:Tel(?:efon)?\b|Fax\b|Impressum\b|Postfach\b|HRB\b|Geschäftsführ)/i;
const FIGURES = /€|\bEUR\b|m²|\bqm\b|\bZimmer\b/i;

const keyOf = ({ street, number, suffix }) => `${street.toLowerCase().replaceAll("ß", "ss").replace(/str\.$/, "strasse").replace(/[^\p{L}]/gu, "")} ${number}${(suffix || "").toLowerCase()}`;

/** Every address the lines hold, each with what speaks for it: a line that is an address, or one inside a longer line. */
function addressesIn(lines) {
  const found = [];
  lines.forEach((line, i) => {
    const l = line.replace(/^[^:]{0,20}:\s*/, "").trim(), next = lines[i + 1] || "";
    const above = lines.slice(Math.max(0, i - 2), i);
    // "Adresse:" on the line, or alone on the line above
    const labelled = (before) => FLAT_LABEL.test(before) || (!before.trim() && FLAT_LABEL.test(lines[i - 1] ?? ""));
    const add = (address, { before, split, stated }) => {
      if (!address || address.number > 999) return; // a year, not a house number
      const around = lines.slice(Math.max(0, i - 2), i + (split ? 4 : 3)).join("\n");
      const own = labelled(before), figures = FIGURES.test(line);
      const company = !own && !figures && COMPANY.test(around);
      // The company's own address: an office's line, or a company's name with the imprint or a telephone under it.
      const footer = !own && (OFFICE.test(line) || (company && (lines.slice(i + 1, i + (split ? 4 : 3)).some((x) => IMPRINT.test(x)) || above.some((x) => /^Impressum\b/i.test(x)))));
      found.push({ address, i, labelled: own, company, footer, figures, placed: stated });
    };
    // The 60 letters do not count a district between the number and the postcode: "Neu-Hohenschönhausen (Ortsteil)".
    if (/^\S.{2,60}$/.test(l.replace(/(?<=\d\s?[a-z]?),[^,\d]{3,40}(?=,\s*(?:D-)?1[0-4]\d{3}\b)/i, "")) && !/€|m²|qm/i.test(l) && !ROOMS.test(l) && !ABOUT_FLOOR.test(l)
      && !/\b(?:cold|warm|base) rent\b|\brent \((?:cold|warm)\)/i.test(l)) { // "Cold rent 500" is a price
      const split = /^1[0-4]\d{3}\s/.test(next) && !/\b1[0-4]\d{3}\b/.test(l);
      const whole = split ? `${l.replace(/,\s*$/, "")}, ${next}` : l;
      const address = parseAddress(whole);
      // "Sample GmbH, Stefan-Heym-Platz 1" is no street: the street inside such a line is found below.
      if (address && !FIRM_NAME.test(address.street)) return add(address, { before: line.slice(0, line.length - l.length), split, stated: Boolean(address.plz) || namesBerlin(whole) });
    }
    for (const m of line.matchAll(INLINE)) {
      const before = line.slice(0, m.index), placed = Boolean(m[3].trim());
      // Without a postcode or "Berlin" only a label makes a street in a sentence the flat's address.
      if (placed || FLAT_LABEL.test(before)) add(parseAddress(`${m[1]} ${m[2]}${m[3]}`.replace(/\(| in (?=1|Berlin)/g, " ")), { before, stated: placed });
    }
  });
  return found;
}

/**
 * The address of the flat, not of the company that lets it: { address, i }, or { choices } where two Berlin addresses
 * stand in the text and nothing decides, or null where the text has none of the flat's.
 */
function flatAddress(lines) {
  const found = addressesIn(lines).filter((f) => !f.footer);
  const pool = [found.filter((f) => f.labelled), found.filter((f) => !f.company), found].find((list) => list.length);
  if (!pool) return null;
  const stated = pool.filter((f) => f.placed && !(f.address.plz && elsewhere(`${f.address.plz} Stadt`)));
  const distinct = new Map(stated.map((f) => [keyOf(f.address), f]));
  if (distinct.size < 2) return stated.find((f) => f.address.plz) || stated[0] || pool.find((f) => f.address.plz) || pool[0];
  const beside = new Set(stated.filter((f) => f.figures).map((f) => keyOf(f.address)));
  if (beside.size === 1) return stated.find((f) => f.figures);
  return { choices: [...distinct.values()].map(({ address: a }) => `${a.street} ${a.number}${a.suffix || ""}${a.plz ? `, ${a.plz}` : ""}`) };
}

/**
 * The lines without an office's address and the postcode line under it, where another address in the text is in
 * Berlin: the office is never the flat's address then. With no such address, all lines stay.
 */
function withoutOffice(lines) {
  const rest = lines.filter((l, i) => !OFFICE.test(l) && !(/^\d{5}\s/.test(l) && OFFICE.test(lines[i - 1] ?? "")));
  const other = flatAddress(rest);
  return other && (other.choices || other.address.plz || namesBerlin(rest.join("\n"))) ? rest : lines;
}

/**
 * The address of a pasted text that is not in Berlin (berlin.js elsewhere), else null. "" means: the address that was
 * read is a company's, so it is not used and nothing is refused.
 */
function awayFrom(lines, at, typed) {
  const nextTown = (i) => (/^\d{5}\s/.test(lines[i + 1] ?? "") && !/\d{5}/.test(lines[i]) ? `${lines[i].replace(/,\s*$/, "")}, ${lines[i + 1]}` : lines[i]);
  const companyAt = (i) => COMPANY.test(lines.slice(Math.max(0, i - 2), i + 2).join("\n"));
  const inBerlinToo = lines.some((l) => /(?<![\d.,])1[0-4]\d{3}(?![\d.,])/.test(l) && !elsewhere(l));
  const berlin = namesBerlin(lines.join("\n"));
  if (at) {
    const away = elsewhere(nextTown(at.i));
    // A company's address in another city, on a page that also is in Berlin: not the flat's, nothing to refuse.
    if (away && (inBerlinToo || berlin) && companyAt(at.i)) return "";
    return away;
  }
  // What was typed is read as one, for an address on two lines. A word about Berlin there does not speak for each line.
  const office = berlin && lines.some((l) => OFFICE.test(l)); // then each line speaks for itself, below
  const whole = typed && !office && elsewhere(lines.join("\n"));
  if (whole) return whole;
  if (inBerlinToo) return null;
  for (const [i, line] of lines.entries()) {
    // A text in Berlin may name an office elsewhere: that is not where the flat is.
    if (line.length > 80 || /€|m²|qm/i.test(line) || companyAt(i) || (berlin && OFFICE.test(line))) continue;
    const away = elsewhere(line);
    if (away && /\p{L}/u.test(away)) return away; // a number by itself can be anything
  }
  return null;
}

// A street's name by itself, as portals show it.
const STREET_NAME = /^\p{L}[\p{L}.' -]*(?:str\.?|straße|strasse|allee|weg|platz|damm|ufer|chaussee|ring|gasse)$/iu;

/**
 * A line that holds only a place without a house number: the street's name, "" where it names only a postcode,
 * district or Berlin, and undefined where it says anything else.
 */
export function houseless(line) {
  const rest = line.split(/[,;\n()]/)
    .map((part) => part.replace(/\b(?:D-)?\d{5}\b|\b(?:Berlin|Deutschland|Germany)\b/gi, "").trim())
    .filter((part) => part && !DISTRICTS.some((d) => d.toLowerCase() === part.toLowerCase()));
  if (!rest.length) return "";
  return rest.length === 1 && STREET_NAME.test(rest[0]) && rest[0].split(/\s+/).length <= 4 ? rest[0] : undefined;
}

/** The first line of a listing that names a street without a number and is not beside a company's name. */
export function listedStreet(text) {
  const lines = thisFlat(text).split(/\n|;|•|\|/).map((l) => l.trim());
  return lines.find((line, i) => houseless(line) && !COMPANY.test(lines.slice(Math.max(0, i - 2), i + 2).join("\n")));
}

// The endings a street's name has, for the forms a visitor types (typedForm).
const ENDING = "(?:str\\.|straße|strasse|allee|weg|platz|damm|ufer|chaussee|ring|gasse)";
const HOUSE_NUMBER = "\\d{1,4}(?:\\s?[a-z](?![\\p{L}]))?";
const SECOND = `(?:\\s?[-–/]\\s?${HOUSE_NUMBER})?`;
const NUMBER_FIRST = new RegExp(`^(${HOUSE_NUMBER})(${SECOND}),?\\s+([^,\\d]*?${ENDING})(?=\\s*(?:,|$))`, "iu");
const RANGE_AFTER = new RegExp(`((?:${ENDING}|linden|zeile|steig|pfad|markt|park|hof)\\s*)(${HOUSE_NUMBER})(\\s?[-–/]\\s?${HOUSE_NUMBER})(?![\\p{L}\\d])`, "iu");
// The same after any other name: "Alt-Moabit 5-7", "Am Friedrichshain 5-7". Whether the name can be a street's is decided
// where every typed name is (ui/store.js). Here only numbers that can be neighbours count: no phone number and no sum.
const RANGE_LAST = new RegExp(`^(\\p{L}[^\\n,;:€]*?\\s)(${HOUSE_NUMBER})(\\s?[-–/]\\s?(${HOUSE_NUMBER}))(?![\\p{L}\\d])`, "iu");
const neighbours = (first, last) => !first.startsWith("0") && parseInt(last) >= parseInt(first) && parseInt(last) - parseInt(first) <= 100;
// "Oranienstraße Nr. 25" and "Karl-Marx-Allee90".
const NUMBER_WORD = new RegExp(`(${ENDING}),?\\s*(?:Nr\\.?|Hausnummer)\\s*(?=\\d)`, "iu");
const GLUED = new RegExp(`(${ENDING})(?=\\d)`, "iu");
const DISTRICT_AFTER = new RegExp(`(\\d\\s?[a-z]?)(?:\\s*,\\s*|\\s+)(?:${DISTRICTS.join("|")})(?=\\s*(?:,|$)|\\s+1\\d{4}\\b)`, "iu");
const FLOOR_AFTER = /(?<=\d\s?[a-z]?)(?:\s*,\s*|\s+)(?:(\d{1,2})\s?\.?\s?(?:OG|Obergeschoss|Stock|Etage)|(\d{1,2})(?:st|nd|rd|th)[- ]floor|(EG|Erdgeschoss|ground[- ]floor))(?![\p{L}\d])\.?/iu;

const folded = (s) => s.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue");
const NAMED = new RegExp(`(?<![a-z-])(?:${DISTRICTS.map(folded).sort((a, b) => b.length - a.length).join("|")})(?![a-z-])`, "g");
// "2. OG Mitte" and "Mitte links" say where the flat is in the house.
const MIDDLE = /\b(?:og|eg|stock|etage|floor|hinterhaus|vorderhaus|vh|hh)\.?\s+mitte\b|\bmitte\s+(?:links|rechts)\b/g;
const AFTER_HOUSE = /\d{1,4}(?:\s?[a-z](?!\p{L}))?(?![\d.])(.*)$/iu;

/** The one district typed after the house number, else undefined: the register's answer is compared with it. */
function districtSaid(line) {
  const tail = folded(AFTER_HOUSE.exec(line)?.[1] ?? "").replaceAll("berlin-", " ").replace(MIDDLE, " ");
  const named = new Set(tail.match(NAMED));
  return named.size === 1 ? DISTRICTS.find((name) => named.has(folded(name))) : undefined;
}

// Words after a house number that name a part of the house. The register knows houses only, so they are left out.
const PART = /(?<![\p{L}\d])(?:Hinterhaus|Vorderhaus|Seitenflügel|Gartenhaus|Quergebäude|Hinterhof|Mitte (?:links|rechts)|links|rechts|VH|HH|SF|GH)(?![\p{L}\d])\.?/giu;
const FLOOR_SAID = /(?<![\p{L}\d])(?:(\d{1,2})\s?\.?\s?(?:OG|Obergeschoss|Stock|Etage)|(\d{1,2})(?:st|nd|rd|th)[- ]floor|(EG|Erdgeschoss|ground[- ]floor))(?![\p{L}\d])\.?/iu;
const DISTRICT_SAID = new RegExp(`(?<![\\p{L}-])(?:Berlin-)?(?:${DISTRICTS.join("|")})(?![\\p{L}-])`, "giu");
const floorOf = ([, german, english, ground]) => (ground ? 0 : +(german ?? english));

// A unit label with its number says where the flat is: "flat 5", "Wohnung Nr. 3", "WE 12" are no words of a sentence
// (ui/store.js), and the register knows houses only.
export const UNIT_NUMBER = /(?<![\p{L}\p{N}])(?:flat|apartment|apt|app|unit|floor|wohnung|whg|we|etage|og|eg|stock|obergeschoss|erdgeschoss)\.?\s*(?:(?:number|nummer|no|nr)\.?\s*|#\s*)?(?:[a-z]{1,5}-)?\d{1,4}[a-z]?(?![\p{L}\p{N}])/giu;
// Of these, the labels whose number is a floor.
const FLOOR_LABEL = /^(?:floor|etage|og|stock|obergeschoss)(?![\p{L}])/iu;

/**
 * Street and number, then only words that say nothing the register knows: a house part, a floor, a unit label, a
 * district, the city and its postcode. Gives the line without the first four, else the line as it is. Any other word:
 * nothing is guessed.
 */
function withoutExtras(line) {
  for (const m of line.matchAll(/\d{1,4}(?:\s?[a-z](?!\p{L}))?(?=$|[\s,;(])/giu)) {
    const end = m.index + m[0].length;
    let rest = line.slice(end), floor;
    const said = FLOOR_SAID.exec(rest);
    if (said) { floor = floorOf(said); rest = rest.replace(FLOOR_SAID, " "); }
    const parts = rest.match(PART) ?? [];
    const units = [];
    rest = rest.replace(PART, " ").replace(UNIT_NUMBER, (label) => {
      if (FLOOR_LABEL.test(label)) floor ??= +/\d+/.exec(label)[0];
      else units.push(label);
      return " ";
    }).replace(DISTRICT_SAID, " ");
    if (/[^\s,;()/.-]/.test(rest.replace(/\b(?:Berlin|Deutschland|Germany|1[0-4]\d{3})\b/gi, ""))) continue;
    const kept = rest.replace(/[()]/g, " ").replace(/\s+/g, " ").replace(/(?: ?[,;/])+(?= ?[,;/])/g, "").replace(/ (?=[,;])/g, "").replace(/[\s,;/.-]+$/, "");
    return { line: line.slice(0, end) + kept, floor, parts, units };
  }
  return { line, parts: [], units: [] };
}

/**
 * One typed line in the order "street number": the number before the street is moved behind it, of a range the first
 * number counts, and a district, a floor or a house part after the number is left out. What was left out is given back
 * beside the line.
 */
export function typedForm(line) {
  let floor, range;
  const spaced = line.replace(NUMBER_WORD, "$1 ").replace(GLUED, "$1 ");
  const ordered = spaced
    .replace(FLOOR_AFTER, (...found) => ((floor = floorOf(found)), ""))
    .replace(NUMBER_FIRST, (_, first, second, street) => (second && (range = { typed: first + second, first }), `${street} ${first}`))
    .replace(RANGE_AFTER, (_, street, first, second) => ((range = { typed: first + second, first }), street + first))
    .replace(RANGE_LAST, (all, street, first, second, last) => (range || !neighbours(first, last) ? all : ((range = { typed: first + second, first }), street + first)));
  const district = districtSaid(spaced.replace(NUMBER_FIRST, "$3 $1")); // with the floor's words still there
  const bare = withoutExtras(ordered.replace(DISTRICT_AFTER, "$1"));
  return { line: bare.line, floor: floor ?? bare.floor, ...(district && { district }), ...(range && { range }), ...(bare.parts.length && { left: bare.parts.join(" ") }), ...(bare.units.length && { unit: bare.units.join(" ") }) };
}

// A full stop after one of these ends no sentence: "3. OG", "ca.", "z.B.".
const SHORT_FORM = /(?<![\p{L}\d])(?:\d{1,2}|[a-z]|ca|inkl|incl|zzgl|bzw|ggf|evtl|mtl|max|min|str|tel|nr|approx|usw|dr|co|bj)\.$/iu;
const QUOTE_MOST = 240;

/** The sentences of a text, each an exact piece of one of its lines. */
export function sentencesOf(text) {
  return text.split("\n").flatMap((line) => {
    const out = [];
    let from = 0;
    for (const m of line.matchAll(/(?<![.!?])[.!?]+(?=\s+[\p{Lu}\p{N}"“„(])/gu)) {
      const end = m.index + m[0].length;
      if (SHORT_FORM.test(line.slice(Math.max(0, end - 12), end))) continue;
      out.push(line.slice(from, end));
      from = end;
    }
    return [...out, line.slice(from)].map((s) => s.trim()).filter(Boolean);
  });
}

/**
 * The sentence that holds the word `word` finds, whole. A very long one is cut at word borders around that word, with
 * "..." where something is left out. A label alone on its line ("Haustiere:") takes the line under it.
 */
export function quoteOf(sentence, word, under = "") {
  const whole = /:$/.test(sentence) && under ? `${sentence} ${under}` : sentence;
  if (whole.length <= QUOTE_MOST) return whole;
  const found = word.exec(whole), at = found?.index ?? 0, end = at + (found?.[0].length ?? 0);
  let from = Math.max(0, Math.min(at - QUOTE_MOST / 3, whole.length - QUOTE_MOST)), to = Math.min(whole.length, from + QUOTE_MOST);
  if (from) from = Math.min(at, whole.indexOf(" ", from) + 1 || at);
  if (to < whole.length) to = Math.max(end, whole.lastIndexOf(" ", to));
  return `${from ? "... " : ""}${whole.slice(from, to).replace(/[\s,;]+$/, "")}${to < whole.length ? " ..." : ""}`;
}

/** The sentences of a text that speak of `word`, at most three, each as quoteOf gives it. */
export function quotesOf(text, word) {
  const all = sentencesOf(text);
  return all.flatMap((s, i) => (word.test(s) ? [quoteOf(s, word, all[i + 1])] : [])).slice(0, 3);
}

// Where the listing says the bedroom is. Only words that put the two side by side, in one part of a sentence.
const BEDROOM = "(?:schlaf(?:zimmer|raum)|bedroom)";
const YARD = "(?:(?:zum|in den|im|to the|onto the|on the|towards the|facing the|faces the) (?:(?:ruhigen|grünen|quiet|green|inner|back) )?(?:innenhof|hinterhof|gartenhof|hof|courtyard|yard|backyard)|hofseite|hofseitig\\p{L}*)";
const STREET = "(?:(?:zur|to the|onto the|on the|towards the|facing the|faces the) (?:(?:ruhigen|quiet|main) )?(?:straße|strasse|street)|straßenseite|strassenseite|straßenseitig\\p{L}*|strassenseitig\\p{L}*)";
// Up to four plain words between: "liegt ruhig", "faces". A word that starts another room or says no breaks the link.
const BETWEEN = "(?:[ ](?!(?:und|and|nicht|not|no|kein\\p{L}*|wohnzimmer|küche|bad|balkon|living|kitchen|balcony)(?![\\p{L}]))[\\p{L}()-]+){0,4}?[ ]?[(]?";
const sideOfBedroom = (side) => new RegExp(`(?:${BEDROOM}${BETWEEN}(?<![\\p{L}])${side}(?![\\p{L}]))|(?:(?<![\\p{L}])(?:hofseitige[sn]?|straßenseitige[sn]?) ${BEDROOM}(?<=${side === YARD ? "hofseitige[sn]? " + BEDROOM : "straßenseitige[sn]? " + BEDROOM}))`, "iu");
const SIDES = [["yard", sideOfBedroom(YARD)], ["street", sideOfBedroom(STREET)]];

// A part of a sentence that says no, or asks, states nothing. The next part can take it back: "zum Hof, leider nicht".
const UNSAID = /(?<!\p{L})(?:nicht|kein\p{L}*|nie|weder|not|no|never|neither|nor|ob|whether|if|erfragen|(?:is|does|are)n['’]t)(?!\p{L})/iu;
const TAKEN_BACK = /^\s*(?:(?:aber|but|unfortunately) )?(?:leider )?(?:nein|no|nicht|not(?: so)?|(?:bitte )?(?:erfragen|anfragen))[\s.!)]*$/iu;
// The other side, named for no other room, in the same sentence as the bedroom's: "zum Hof, das zweite zur Straße".
const OTHER_ROOM = /(?<!\p{L})(?:\p{L}*(?:küche|bad|balkon)|(?!schlaf)\p{L}*zimmer|living|kitchen|bath|balcony|terrace|office)/iu;
const EITHER = [["yard", new RegExp(`${YARD}(?!\\p{L})|^the (?:court|back)?yard`, "iu")], ["street", new RegExp(`${STREET}(?!\\p{L})|^the street`, "iu")]];

/** The side the listing puts the bedroom on, "yard" or "street", when it states one and only one. Nobody has checked it. */
export function bedroomSide(text) {
  const said = new Set();
  for (const sentence of sentencesOf(thisFlat(text ?? "")).flatMap((s) => s.split(/(?<=\?)/))) {
    if (sentence.endsWith("?")) continue;
    const parts = sentence.replace(/\s+/g, " ").split(/[,;•|]/);
    const plain = parts.filter((part, i) => !UNSAID.test(part) && !TAKEN_BACK.test(parts[i + 1] ?? ""));
    const here = SIDES.filter(([, re]) => plain.some((part) => re.test(part))).map(([side]) => side);
    if (!here.length) continue;
    const others = plain.flatMap((part) => part.split(/ (?:und|oder|and|or) /i)).map((part) => part.trim()).filter((part) => !OTHER_ROOM.test(part));
    for (const side of here) said.add(side);
    for (const [side, re] of EITHER) if (others.some((part) => re.test(part))) said.add(side);
  }
  return said.size === 1 ? [...said][0] : undefined;
}

/** A text that is only a link: what kind of site it is, and what to tell the visitor. The link is never opened. */
export function readLink(text, directory) {
  // Without http a link is a host name with an ending, so "3.OG" is not one. A name before an "@" counts with http only.
  const link = /^(?:https?:\/\/(?:[^\s/?#@]*@)?)?((?:[a-z0-9äöü-]+\.)*[a-z0-9äöü-]{2,}\.[a-z]{2,}(?:[/?#:]\S*)?)$/i.exec(text.trim());
  if (!link) return null;
  let url;
  try { url = new URL(`https://${link[1]}`); } catch { return null; }
  const host = url.hostname;
  const portal = PORTALS.some(([h]) => host === h || host.endsWith(`.${h}`));
  // BH-177: an owner who answers through an agent, known by exactly the domain or the page's host of its line.
  const ref = url.searchParams.get("flat");
  const line = !portal && /^[A-Za-z0-9-]{1,20}$/.test(ref ?? "") && Array.isArray(directory)
    ? directory.find((one) => one.kind === "landlord" && (host === one.domain || host === new URL(one.page).hostname)) : undefined;
  if (line) return { kind: "owner", line, ref };
  return portal ? { kind: "portal", sentence: "It does not let me in. Print that page as a PDF and add it here." } : { kind: "other", sentence: "I can't open this site. Copy the page and paste it here." };
}

// "700,- €" and "€700,-" are 700. A price per area keeps its dash, so it is read as it was. Where the euro stands first,
// the look back to it starts only at a ",-": tried from every digit of a long run of them, it took seconds.
const PER_AREA = "(?:netto\\s*)?(?:(?:\\/|pro|per|je|a)\\s*)?(?:m²|m2|qm|sqm|Quadratmeter)";
const DASH = new RegExp(`(?:(?<=\\d)[.,][-–]{1,2}(?=\\s*(?:€|EUR\\b|Euro\\b)(?!\\s*${PER_AREA})(?![^\\d\\n]{0,20}(?:m²|m2|qm|sqm|Quadratmeter)))|[.,][-–]{1,2}(?<=(?:€|EUR)\\s*\\d[\\d.]*[.,][-–]{1,2})(?![\\p{L}\\d]|\\s*${PER_AREA}))`, "giu");
// "Kaltmiete: € 700", for the reader of rents only. Not a range and not a price per area.
const EURO_FIRST = new RegExp(`((?:Kaltmiete|Grundmiete|Warmmiete|Gesamtmiete|Bruttomiete)\\s*[:=]?\\s*)(?:€|EUR)\\s*(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{2,5}(?:,\\d{1,2})?)(?![.,]?\\d|[.,][-–])(?![^\\d\\n]{0,20}(?:m²|m2|qm|sqm|Quadratmeter))(?!\\s*(?:€|EUR\\b|Euro\\b|-|–|bis\\b|${PER_AREA}))`, "gi");
// A line that is headed by a deposit word names no rent: "Kaution: 3 Nettokaltmieten (2.100 €)". "3 Kaltmieten" only
// counts the deposit. Where a word for a rent is left beside that count, the line goes on with the rent and is read as
// it is. So is one "Kaltmiete" with a figure behind it.
const DEPOSIT_FIRST = /^[^\p{L}\d]*(?:(?:Miet)?Kaution|(?:security\s+)?deposit)(?!\p{L})/iu;
const TIMES = "(?<![\\d.,])(?:(?:[2-6](?:,5)?|zwei|drei|two|three)\\s*(?:\\([^()\\d]{0,6}\\d?\\)\\s*)?(?:x\\s*)?|(?:zwei|drei)fachen?\\s+)";
const RENT_WORD = "(?:Netto-?\\s?)?(?:Monats-?)?(?:Netto-?)?(?:kalt|grund)?-?miete";
const COUNTED = new RegExp(`${TIMES}${RENT_WORD}(?:n(?!\\p{L})|(?!\\p{L}|\\s*[:=]?\\s*(?:(?:€|EUR)\\s*)?\\d))`, "iu");
const NAMES_RENT = /kalt|warm|miete|rent|cold/i;
// Its deposit word stays in its place, so a table of labels and values keeps its rows.
function withoutDeposit(line) {
  const head = DEPOSIT_FIRST.exec(line);
  // With a second sum on the line it is a one-line listing, and that reads as it always did.
  const sums = line.match(/\d\s*(?:€|EUR\b|Euro\b)|(?:€|EUR)\s*\d/gi) ?? [];
  return head && sums.length <= 1 && !NAMES_RENT.test(line.replace(COUNTED, " ")) ? head[0] : line;
}

// Two columns of a print joined into one line, "Etage: 3 von 4 Zimmer: 2": a pair starts at the second label.
const TWO_PAIRS = /(?<=[^:\s])[^\S\n]+(?=(?:Etage|Wohnfläche(?: ca\.)?|Nutzfläche(?: ca\.)?|Zimmer|Baujahr|Bezugsfrei ab|Objektzustand|Haustiere):)/g;
// The date a new building is ready, as an ISO date as exact as it is written: "2027-03-01", "2027-09", "2027".
const MONTHS = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
const READY = new RegExp(`(?<![\\p{L}])(?:Bezugsfrei(?: ab)?|Verfügbar ab|frei ab|available from|Fertigstellung|Erstbezug|Neubau)\\s*:?\\s*(?:(?:ab|im|in|zum|voraussichtlich|ca\\.)\\s+)*(?:(\\d{1,2})\\.(\\d{1,2})\\.(20\\d\\d)|(\\d{1,2})/(20\\d\\d)|(${MONTHS.join("|")})\\s+(20\\d\\d)|(20\\d\\d))(?![\\d.,/])`, "iu");
const two = (n) => String(n).padStart(2, "0");
// These name the day the flat is free, which a standing house has too.
const FREE_FROM = /^(?:Bezugsfrei|Verfügbar|frei|available)/i;
const WORD = /^(?:Bezugsfrei(?: ab)?|Verfügbar ab|frei ab|available from|Fertigstellung|Erstbezug|Neubau)/i;
// A date on such a line is a parking space's or a viewing's.
const NOT_THE_FLAT = /stellpl[aä]tz|garage|parkpl[aä]tz|parking|carport|parker|besichtig|viewing/i;
const dateOf = ([, day, month, year, m, y, word, wordYear, only]) => {
  if (year && +month >= 1 && +month <= 12 && +day >= 1 && +day <= 31) return `${year}-${two(month)}-${two(day)}`;
  if (y && +m >= 1 && +m <= 12) return `${y}-${two(m)}`;
  if (word) return `${wordYear}-${two(MONTHS.indexOf(word.toLowerCase()) + 1)}`;
  return only;
};
/** Every dated match of READY that speaks of the flat: not of the line, or the heading above it, of another thing. */
function datesIn(text) {
  const all = String(text);
  return [...all.matchAll(new RegExp(READY, "giu"))].filter((one) => {
    const before = all.slice(0, one.index).split(/[\n;•|]|[.!?]\s+(?=\p{Lu})/u), own = before.pop();
    const rest = all.slice(one.index).split(/[\n;•|]|(?<=\p{L})[.!?]\s/u)[0], above = before.at(-1)?.trim() ?? "";
    return !NOT_THE_FLAT.test(`${own}${rest}`) && !(!own.trim() && above.endsWith(":") && NOT_THE_FLAT.test(above));
  });
}

/**
 * The date of a listing and the words it stands behind: "Bezugsfrei ab" is the day to move in and counts before the
 * other words. Two different free days say nothing.
 */
export function readyMatch(text) {
  const all = datesIn(text), free = all.filter((one) => FREE_FROM.test(one[0]));
  const days = free.map(dateOf).filter(Boolean);
  if (days.some((d) => !d.startsWith(days[0]) && !days[0].startsWith(d))) return {};
  const one = free[0] ?? all[0];
  return one ? { date: dateOf(one), word: WORD.exec(one[0])[0], free: Boolean(free[0]) } : {};
}
/** The date in "Bezugsfrei ab: 01.03.2027", "Fertigstellung: 09/2027", "Erstbezug: Oktober 2027", else undefined. */
export const readyDate = (text) => readyMatch(text).date;

/** Whether a date of readyDate() is still to come: "2027" is not, on a day of 2027. */
export const notReady = (ready, today = new Date().toISOString().slice(0, 10)) => Boolean(ready) && ready > today.slice(0, ready.length);

// Words of building work count only where they are about the house itself: a line of their own, or said of it.
const HOUSE = "(?:Haus|Wohnhaus|Gebäude|Neubau|Neubauprojekt|Projekt|Objekt|Wohnung|house|building|flat|apartment|project)";
const WORK = "(?:im Bau|in Bau|in der Bauphase|im Rohbau|under construction|being built)";
const BUILDING = new RegExp([
  `(?<!\\p{L})(?:Das|Der|Die|Unser|Dieses|The|This|Our) (?:neue |new )?${HOUSE} (?:(?:ist|befindet sich|is)(?: (?:noch|derzeit|aktuell|gerade|zurzeit|still|currently))* ${WORK}|wird(?: (?:noch|derzeit|aktuell|gerade|zurzeit|neu))* (?:gebaut|errichtet))`,
  "(?<!\\p{L})Neubau(?:projekt)? (?:im|in) Bau",
  "(?:^|[.!?•|;]\\s)\\s*(?:(?:Objektzustand|Zustand|Status):\\s*)?(?:noch )?(?:im Bau|in Bau|in der Bauphase|Rohbau|under construction)\\s*(?=$|[.!,;•|])",
  "(?<!\\p{L})off[- ]plan(?!\\p{L})",
].join("|"), "imu");
// A year built, as a labelled field says it; "built in 1905" and "Altbau von 1905" say it of a house that stands.
const YEAR_FIELD = /(?:(?:Baujahr|Erbaut|Year built|Year of construction)(?:\s*\([^)\n]*\))?\s*:?|^built in)\s*(?:(?:ca\.?|circa|approx\.?|voraussichtlich|im Jahr)\s*)*((?:18|19|20)\d\d)/imu;
const YEAR_SAID = /(?:built in|Altbau (?:von|aus)(?: dem Jahr)?)\s+((?:18|19|20)\d\d)/iu;
const REDONE = /(?:nach|after)\s+(?:\p{L}+\s+)?(?:Sanierung|Modernisierung|Renovierung|renovation|refurbishment)/iu;
/**
 * The move-in date of a house that is not finished yet, else undefined. A day the flat is free says nothing of that: it
 * takes a building year still to come, a completion or first use ahead, or words of building work. An earlier year built
 * says that the house stands; beside last year's, a completion ahead still counts.
 */
export function buildingUntil(text, today = new Date().toISOString().slice(0, 10)) {
  const ready = readyDate(text), now = +today.slice(0, 4);
  const field = +YEAR_FIELD.exec(text)?.[1], said = +YEAR_SAID.exec(text)?.[1], year = field || (said < now ? said : NaN);
  if (!notReady(ready, today)) return undefined;
  if (year > now) return ready;
  if (year < now - 1 || /(?<!\p{L})Altbau/iu.test(text)) return undefined;
  const ahead = !REDONE.test(text) && datesIn(text).some((one) => !FREE_FROM.test(one[0]) && notReady(dateOf(one), today));
  return ahead || (!(year < now) && BUILDING.test(text)) ? ready : undefined;
}

// A number and its unit often stand on two lines. Free prose is left for the AI step.
// "Kaltmiete je m²: 12,- €": with the unit before the figure it is a price per area too, and keeps its dash.
const AREA_BEFORE = /(?:\/|pro|per|je)\s*(?:m²|m2|qm|sqm|Quadratmeter)[^\d\n;•|]*$/i;
const linesOf = (rest) => rest.replace(/(?<![\d.,])([\d.,]+)[^\S\n]*\n\s*(?=(?:€|EUR\b|Euro\b|m²|qm\b))/g, "$1 ").replace(DASH, (dash, at, all) => (AREA_BEFORE.test(all.slice(Math.max(0, at - 80), at).replace(/[\d.,]+$/, "")) ? dash : "")).split(/\n|;|•|\|/).flatMap((l) => l.split(TWO_PAIRS)).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

/** Every figure on the cost lines of a listing, and the cold rents it names (collect in cost_lines.js). */
export function costsIn(text) {
  const lines = linesOf(thisFlat(text.replace(/https?:\/\/\S+/g, " ").trim()).trim());
  const { flat } = readInput(text);
  return { ...collect(lines, flat, (i) => valueNear(lines, i, ALONE, LABELS)), rent: flat.rent };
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
    const lines = linesOf(rest);
    const own = withoutOffice(lines), text = own.length < lines.length ? own.join("\n") : rest; // where the place is read
    const said = flatAddress(own), at = said?.address ? said : null;
    const away = said?.choices ? null : awayFrom(own, at, lines.length <= 3 && t.length <= 120 && out.kind === "text");
    if (said?.choices) out.place.choices = said.choices;
    if (at && away === null) out.place.address = at.address;
    const postcode = own.findIndex((l) => /\b1[0-4]\d{3}\s+\p{L}/u.test(l) && !COMPANY.test(l));
    const plz = at?.address.plz || /\b(1[0-4]\d{3})\s+\p{L}/u.exec(own[postcode] || "")?.[1] || /(?<![\d.,/-])(1[0-4]\d{3})(?![\d.,/-])(?!\s*(?:€|EUR|m²))/.exec(text)?.[1];
    if (plz && away === null) out.place.plz = plz;
    const near = at ? at.i : postcode;
    const d = (near >= 0 && district(own.slice(Math.max(0, near - 1), near + 2).join("\n"))) || (at?.address.plz ? null : district(text));
    if (d && away === null) out.place.district = d;
    if (away) out.place.elsewhere = away;
    // "700 € kalt, 120 € NK" is a list: each figure stands with the word behind it, not with the next one.
    // Only where such a line names all three parts of a month: other lines are read as they were.
    const items = lines.map(forCosts).flatMap((l) => ((/^\d[\d.,]*\s*(?:€|EUR\b|Euro\b)/.test(l) || FIGURE_THEN_CHARGES.test(l)) && /\bNK\b|Nebenkosten/i.test(l) && /Heiz|\bHK\b/i.test(l) ? l.split(/(?:,|\s*\+|\s+und|\s+zzgl\.?|\s+zuzüglich|\s+plus)\s+(?=\d)/) : [l]))
      // "120 € Nebenkosten zzgl. Heizkosten 90 €": the first figure is the charges', what follows is the heating's
      .flatMap((l) => FIGURE_FIRST.exec(l)?.slice(1) ?? [l]);
    // "890 € kalt, 1.050 € warm": each figure belongs to the word behind it, so each pair is read by itself
    const rents = lines.map((l) => withoutDeposit(l).replace(EURO_FIRST, "$1$2 €"))
      .flatMap((l) => (BOTH_FIRST.every((re) => re.test(l)) ? l.split(PAIR).filter(Boolean) : [l])).flatMap(forRents); // on a line about a cost, "warm" and "kalt" describe that cost
    const cost = (among, ...labels) => firstOf(labels, (l) => beside(among, l, `${AMOUNT}\\s*${EURO}(?!\\s*/)`, COSTS));
    // The label of a part never reaches past "=": what follows is a total ("230 € NK = 930 € warm"). The label of a total does ("Warmmiete = Kaltmiete + NK = 890 €").
    const part = (among, ...labels) => firstOf(labels, (l) => beside(among, l, `${AMOUNT}\\s*${EURO}(?!\\s*/)`, COSTS, false));
    // Nutzfläche is never the size: without such a line the text reads as it always did.
    const useful = lines.some((l) => /Nutzfläche/i.test(l)), living = useful ? lines.filter((l) => !/Nutzfläche/i.test(l)) : lines, livingText = useful ? living.join("\n") : rest;
    const flat = {
      ready: readyDate(rest),
      rent: cost(rents, "Netto-?\\s?kaltmiete", "Kaltmiete", "Grundmiete", "kalt\\b"),
      service: part(items, "(?<!\\bin (?:den )?)Nebenkosten", "(?<!\\bin (?:den )?)Betriebskosten(?! \\(warm\\))", "(?<!inkl\\.? )\\bNK\\b"),
      heat: part(items, HEAT_OWN, HEAT_APART, "Betriebskosten \\(warm\\)"),
      warm: cost(rents, "Warmmiete", "Gesamtmiete", "Bruttomiete", RENT_WITH, "warm\\b"),
      size: firstOf(["Wohnfläche", "Größe", "Fläche"], (l) => beside(living, l, "(\\d{2,3}(?:[.,]\\d{1,2})?)\\s*(?:m²|m2|qm)(?:.*)", FIELDS)) ?? firstOf([""], () => /(?<![\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:m²|m2|qm)/i.exec(livingText)?.[1]) ?? firstOf([""], () => /(?<![\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:sqm\b|sq\.? ?m\b|square met(?:re|er)s?\b)/i.exec(livingText)?.[1]),
      rooms: firstOf(["Zimmer|Zi\\b|rooms?"], () => lines.map((l) => /(?<![\d.,])(\d(?:[.,][05]0?)?)\s?-?\s?(?:Zimmer|Zi\b|rooms?)/i.exec(l) || /^(?:Anzahl (?:der )?)?Zimmer:\s*(\d(?:[.,][05]0?)?)$/i.exec(l)).find(Boolean)?.[1] ?? beside(lines, "(?:Anzahl (?:der )?)?Zimmer$", "(\\d(?:[.,][05]0?)?)", FIELDS) ?? lines.map((l) => /^Zimmer\s*(\d(?:[.,]5)?)$/i.exec(l)?.[1]).find(Boolean)),
      ...levels(rest),
      // Only the energy a home uses up itself. Primary energy is another figure and must not pass for it.
      energy: firstOf(["(?:End)?energie(?:bedarf|verbrauch)[^:]{0,200}:?"], (l) => { const own = lines.filter((x) => !/Primärenergie/i.test(x)); return /(?<![\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*kWh/i.exec(own.join("\n"))?.[1] ?? beside(own, l, "(\\d{2,3}(?:[.,]\\d{1,2})?)", /energie/i); }),
      heating: /Gas-?etagenheizung/i.test(rest) ? "own gas boiler" : /Fernwärme/i.test(rest) ? "district heating" : /Zentralheizung/i.test(rest) ? "central heating" : undefined,
      says: /\bruhig/i.test(rest) ? "quiet" : undefined,
    };
    const cold = englishAmount(rents, EN_COLD, COLD_LABEL);
    if (cold !== undefined) flat.rent = cold;
    // Beside an English cold rent, "650 € warm" is the warm rent, and the cold figure is never also the warm one.
    const warm = englishAmount(rents, cold === undefined ? EN_WARM.slice(0, 1) : EN_WARM, WARM_LABEL);
    if (warm !== undefined) flat.warm = warm;
    else if (cold !== undefined && flat.warm === cold) flat.warm = undefined;
    const service = firstOf(EN_SERVICE, (p) => items.map((l) => p.exec(l)?.[1]).find(Boolean)), heat = firstOf(EN_HEAT, (p) => items.map((l) => p.exec(l)?.[1]).find(Boolean));
    if (service !== undefined) flat.service ??= service;
    if (heat !== undefined) flat.heat ??= heat;
    flat.warm ??= warmAfterCosts(lines, flat.rent);
    // "Umlagen: 120 €", "Heizung: 80 €": a figure of its kind that stands alone. A range is none.
    const { costs } = collect(lines, flat, (i) => valueNear(lines, i, ALONE, LABELS)), only = (kind) => { const of = costs.filter((c) => c.kind === kind); return of.length === 1 && !of[0].vague && of[0].value >= 10 ? of[0].value : undefined; };
    flat.service ??= only("service");
    flat.heat ??= only("heat");
    // A price that stands alone near the top: the page does not say if it is with or without the extra costs, so the visitor is asked.
    if (flat.rent === undefined) { const alone = new RegExp(`^${AMOUNT}\\s*${EURO}(?:\\s*VB)?$`, "i"), named = (x = "") => COSTS.test(x) || EN_COSTS.test(x), l = lines.find((x, i) => alone.test(x) && !named(lines[i - 1]) && !named(lines[i + 1])); if (l) flat.price = number(alone.exec(l)[1]); }
    out.flat = Object.fromEntries(Object.entries(flat).filter(([, v]) => v !== undefined));
  }
  const p = out.place;
  out.level = p.address || (p.coords && !p.rough && !p.outside) ? "building" : p.plz || p.district || p.rough ? "area" : "none";
  return out;
}
