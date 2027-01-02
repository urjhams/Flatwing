// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). Nothing but those facts and the words they were read from leaves this module.
// No DOM, no network, no AI.
//
// Two shapes of facts are read, and nothing else:
//   - a pair: a known label and, right of it on the same line, its value;
//   - a tile row: a line of two or more known labels and, directly under or over it, a line of as many values, each
//     overlapping exactly one label, with nothing else close above or below the two lines.
// An address is never read as a fact: the registered streets with a house number are suggested (see placesIn).
// Only this flat's block is read, on the first page: see firstBlock. Past its end no fact is read and no address suggested.
// A portal's print (BH-380): a unit cut from its figure is joined to it and icon letters are left out; the text under a
// heading of this flat and a box right of the facts are passed over; `end` is where the other flats begin. A house under
// another town's postcode is no suggestion: `elsewhere` is { plz, town } (BH-383). `flat.ready` is readyDate's (BH-392).
import { amount } from "./cost_lines.js";
import { DISTRICTS } from "./berlin.js";
import { OTHER_FLATS, buildingUntil, readInput, readyMatch } from "./read_input.js";
import { listedYear } from "./rent_agent.js";
import { normalise, readList } from "./streets.js";
// The city's register of streets, the same file the address field searches.
import SITE_STREETS from "../data/baked/streets.json" with { type: "json" };

const money = (v) => (/^(?:\+\s*)?(?:ca\.\s*)?(?:€\s*\d[\d.,]*|\d[\d.,]*(?:,-)?\s*(?:€|EUR|Euro))$/i.test(v) ? amount(v) : undefined);
const floorOf = (v) => (/^(?:\d{1,2}(?:\.?\s?(?:OG|Obergeschoss|Stock))?(?:\s*(?:von|\/|of)\s*\d{1,2})?|EG|Erdgeschoss)$/i.test(v) ? readInput(`Etage: ${v}`).flat : {});

// The whole value, not a figure: the heating is in the service charges, or it is not.
const IN_CHARGES = "in (?:den )?(?:neben|betriebs)kosten enthalten|included in (?:the )?(?:service|additional) (?:charges|costs)";
const INCLUDED = new RegExp(`^(?:(?:ist|sind|are|is) )?(?:${IN_CHARGES})$`, "i");
const APART = new RegExp(`^(?:(?:ist|sind|are|is) )?(?:nicht|not) (?:${IN_CHARGES})$`, "i");

// Known labels only: a price, or a rent that includes the space, names a garage too.
const SPACE = "(?:(?:tief)?garage(?:n-?stellplatz)?|(?:außen|pkw-?|kfz-?|tg-?)?stellplatz)";
const PARKING = new RegExp(`^(?:(?:miete (?:für (?:den |die )?)?)?${SPACE}(?: ?\\/ ?${SPACE})?(?:n?-?miete)?|(?:garage|parking(?: space)?)(?: rent| fee)?)$`, "i");

// [the label, what its value says: { fact: value }]. A value of another shape says nothing.
const LABELS = [
  [/^(?:netto-?\s?)?(?:kalt|grund)miete$|^(?:cold|base) rent$/i, (v) => ({ rent: money(v) })],
  [/^(?:warm|gesamt)miete$|^(?:warm|total) rent$/i, (v) => ({ warm: money(v) })],
  [/^(?:neben|betriebs)kosten$|^service charges?$/i, (v) => ({ service: money(v) })],
  [/^heizkosten$|^heating(?: costs?| charges?)?$/i, (v) => (INCLUDED.test(v) ? { heatingIn: "inside" } : APART.test(v) ? { heatingIn: "apart" } : { heat: money(v) })],
  // Garage or parking is a cost of its own.
  [PARKING, (v) => ({ parking: money(v) })],
  [/^(?:wohnfläche|living (?:space|area))$/i, (v) => ({ size: /^(?:ca\.\s*)?\d{2,3}(?:[.,]\d{1,2})?\s*(?:m²|m2|qm|sqm)$/i.test(v) ? amount(v.replace(/m2$/i, "")) : undefined })],
  [/^(?:(?:anzahl (?:der )?)?zimmer|rooms)$/i, (v) => ({ rooms: /^\d(?:[.,]5)?$/.test(v) ? amount(v) : undefined })],
  [/^(?:etage|geschoss|floor)$/i, (v) => { const { floor, floors } = floorOf(v); return { floor, floors }; }],
  [/^(?:baujahr|year built)$/i, (v) => ({ year: /^\d{4}$/.test(v) ? listedYear(`Baujahr: ${v}`) : undefined })],
  // Known, and no fact of these: Nutzfläche is never the size, and the ready date is read from the line's text.
  [/^(?:nutzfläche|bezugsfrei(?: ab)?|objektzustand|haustiere)$/i, () => ({})],
];
// A word that says a fact by itself, as a fact sheet prints it: "1-Zimmer-Wohnung", "4.OG". [the word, its label, the fact]
const ALONE = [
  [/^(\d)-Zimmer-(?:Wohnung|Apartment|Loft)$/i, "Zimmer", (m) => ({ rooms: +m[1] })],
  [/^(\d{1,2})\. ?OG$/i, "Etage", (m) => ({ floor: +m[1] })],
  [/^Gesamt(?:fläche)?: ?(\d{2,3}(?:,\d{1,2})?) ?(?:m²|m2|qm)$/i, "Wohnfläche", (m) => ({ size: amount(m[1]) })],
];
const bare = (text) => text.replace(/(?:\s+ca\.?)?\s*:\s*$/i, "").trim();
const reader = (text) => LABELS.find(([name]) => name.test(bare(text)))?.[1];
const factsOf = (read, value) => Object.entries(read(value.trim())).filter(([, v]) => v !== undefined);
const isValue = ({ text }) => LABELS.some(([, read]) => factsOf(read, text).length);
/** "Label: value" in one word, else null. */
const inOne = (text) => /^([^:\d]+):\s*(\S.*)$/.exec(text);
const labelOn = ({ text }) => { const name = inOne(text)?.[1] ?? text; return reader(name) ? bare(name).toLowerCase() : null; };

const size = ({ box }) => box[3] - box[1];
const boxOf = (words) => [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...words.map((w) => w.box[i])));

/** The words as printed lines, top first, each from the left: the same baseline within half a letter's height. */
function linesOf(words) {
  const lines = [];
  for (const word of [...words].sort((a, b) => a.page - b.page || a.box[3] - b.box[3])) {
    const line = lines.at(-1);
    if (line && line[0].page === word.page && word.box[3] - line[0].box[3] < size(word) / 2) line.push(word); else lines.push([word]);
  }
  return lines.map((line) => line.sort((a, b) => a.box[0] - b.box[0]));
}

// The families of words a label can mention, by the fact. A fact mentioned by two labels, in any spelling, is not read.
const FAMILIES = {
  rent: /kalt|netto|grundmiete|base rent|cold rent/i,
  warm: /warm(?!wasser)|brutto|gesamtmiete|total rent/i,
  service: /(?:neben|betriebs)kosten|service charge|additional (?:charges|costs)/i,
  heat: /heiz|heating/i,
  parking: /garage|stellplatz|parking/i,
  size: /wohnfläche|(?<!nutz)fläche|wfl|living (?:space|area)|size/i,
  rooms: /zimmer|rooms/i,
  floor: /etage|geschoss|floor/i,
  year: /baujahr|year built/i,
  deposit: /kaution|deposit/i,
};
const familiesIn = (name) => Object.keys(FAMILIES).filter((key) => FAMILIES[key].test(name));
const FAMILY_OF = { heatingIn: "heat", floors: "floor" };

/** Whether a word is a label: a known one, or a short one without a figure that starts with a family's word or names one
 *  before a colon. A value that says "in Nebenkosten enthalten" is none. */
function isLabel({ text }) {
  const name = bare(text);
  if (reader(text)) return true;
  if (/\d/.test(name) || INCLUDED.test(name) || APART.test(name) || name.split(/\s+/).length > 4) return false;
  return Object.values(FAMILIES).some((family) => { const at = family.exec(name)?.index; return at === 0 || (at > 0 && /:\s*$/.test(text)); });
}

/** A line as pairs, each value alone right of its label: { labels, found: [[word of the value, its facts, how]] }.
 *  Null where the line is anything else. */
function pairs(line, words, width) {
  const row = line.filter((w) => w.text.trim() !== ":");
  const labels = [], found = [];
  for (let i = 0; i < row.length; i++) {
    const label = row[i], one = inOne(label.text), name = one ? one[1] : label.text;
    const alone = ALONE.map(([word, as, fact]) => [as, fact, word.exec(label.text.trim())]).find(([, , m]) => m);
    if (alone) { labels.push(alone[0]); found.push([label, Object.entries(alone[1](alone[2])), "a word that says it", alone[0]]); continue; }
    if (!(one ? isLabel({ text: `${name}:` }) : isLabel(label))) return null;
    labels.push(bare(name));
    const read = reader(name);
    if (one) { if (read) found.push([label, factsOf(read, one[2]), "label and value in one word", bare(name)]); continue; }
    const value = row[i + 1];
    // An empty field. A line that ends in a label may hold values left of their labels: it is none of pairs.
    if (!value || isLabel(value)) {
      if (!/:\s*$/.test(label.text) || (i && !value)) return null;
      continue;
    }
    if (value.box[0] - label.box[2] > 4 * size(label) && !inValueColumn(label, value, words, width)) return null;
    if (read) found.push([value, factsOf(read, value.text), "on the label's line", bare(name)]);
    i++;
  }
  return labels.length ? { labels, found } : null;
}

/** Whether a value far to the right is the label's: it stands in the value column of the labels that stand with it. An
 *  empty field takes nothing from across the page. */
function inValueColumn(label, value, words, width) {
  const near = (a, b) => Math.abs(a - b) <= size(label);
  const peers = words.filter((w) => w !== label && w.page === label.page && near(w.box[0], label.box[0]) && reader(w.text))
    .map((p) => words.filter((v) => v.page === p.page && v.box[0] >= p.box[2] - 1 && v.box[1] < p.box[3] && v.box[3] > p.box[1]).sort((a, b) => a.box[0] - b.box[0])[0])
    .filter((v) => v && isValue(v));
  if (!peers.length) return value.box[0] - label.box[2] <= width / 2;
  const shared = peers.filter((v) => near(v.box[0], value.box[0]) || near(v.box[2], value.box[2])).length;
  return 2 * shared >= peers.length;
}

/** The pairs of a tile row whose labels are lines[i], as above. */
function tiles(lines, i) {
  const names = lines[i];
  if (names.length < 2 || !names.every((w) => reader(w.text))) return [];
  const reach = 1.5 * size(names[0]);
  const close = (a, b) => Boolean(a && b) && a[0].page === b[0].page && boxOf(b)[1] - boxOf(a)[3] <= reach;
  const under = close(names, lines[i + 1]), over = close(lines[i - 1], names);
  if (under === over) return [];
  const j = under ? i + 1 : i - 1, values = lines[j];
  // Nothing else close to the two lines: a third one would leave open whose the values are.
  const [top, bottom] = [Math.min(i, j), Math.max(i, j)];
  if (close(lines[top - 1], lines[top]) || close(lines[bottom], lines[bottom + 1]) || values.length !== names.length) return [];
  const overlap = (a, b) => a.box[0] < b.box[2] && b.box[0] < a.box[2];
  if (!values.every((v) => names.filter((n) => overlap(n, v)).length === 1)) return [];
  const out = names.map((name) => {
    const own = values.filter((v) => overlap(name, v));
    return own.length === 1 ? [own[0], factsOf(reader(name.text), own[0].text), `${under ? "under" : "over"} the label, in a row of tiles`] : null;
  });
  return out.every((pair) => pair?.[1].length) ? out : [];
}

// Rulings of 28 December 09:46 and 10:02: no address is a fact. The net is the city's register of streets: a registered
// street followed by a house number, on its line or directly under it, is a place, and nothing else is. A place is only
// suggested, for the page to ask, and is written from the register and the number: no other word of the page is in it.
// The number: digits, a letter only where it is glued to them, a range only as "-" or "+" between digits; the rest is left off.
const NUMBER = /^(\d{1,4})(?!\d)([a-z](?!\p{L}))?([-+]\d{1,4}(?!\d)(?:[a-z](?!\p{L}))?)?/iu;
const PLZ = /^(?:D-)?(\d{5})[,;:.)]?$/;
const LONGEST_NAME = 10; // words
const DISTRICT = `(?:${DISTRICTS.join("|")})(?: ?\\( ?(?:Ortsteil|Bezirk)\\))?`;
const TOWN_NEXT = new RegExp(`^(?:${DISTRICT},? )?(?:D-)?\\d{5}(?!\\d)`, "i");

/** A line's text in words, each with the printed word it came from: "Papierweg8" and "Wo:Papierweg" are two. */
// Every hyphen, dash and minus of a text layer is "-", between letters a middle dot too, and a soft hyphen or a
// zero-width mark is nothing. "Nr", "No", "N°" glued to the street or to its number stand alone.
const plain = (text) => text.replace(/[\u{2010}-\u{2015}\u{2043}\u{2212}\u{FE58}\u{FE63}\u{FF0D}]/gu, "-").replace(/[\u{AD}\u{200B}-\u{200D}\u{2060}]/gu, "")
  .replace(/(?<=\p{L})[\u{B7}\u{2027}\u{2219}](?=\p{L})/gu, "-").replace(/№/g, "Nr ").replace(/Nº/gi, "N°")
  .replace(/(\p{L}{3,}?)(h?nr(?!\p{L})|n°)/giu, "$1 $2").replace(/(\p{Ll}{3})(No(?!\p{L}))/gu, "$1 $2")
  .replace(/(?<!\p{L})((?:h?nr|no)\.?|n°)(?=\d)/giu, "$1 ")
  .replace(/\|/g, " | ");
const piecesOf = (line) => line.flatMap((word) => plain(word.text)
  .replace(/(\p{L}{4,}|\p{L}{2,}\.)(?=\d)|(?<=\d{5})(?=\p{L})|([:;,|(])(?=\p{L}|\d{5}(?!\d))/gu, "$1$2 ").trim().split(/\s+/)
  .map((t) => ({ t, word })));

const indexes = new WeakMap();
/** The register by the matcher's key: a name's own spelling and its postcodes. */
function streetsOf(register) {
  if (!indexes.has(register)) {
    const index = new Map();
    for (const { name, postcodes } of readList(register)) {
      const key = normalise(name);
      index.set(key, { name, postcodes: [...(index.get(key)?.postcodes ?? []), ...postcodes] });
      for (const plz of postcodes) (index.postcodes ??= new Set()).add(plz);
    }
    indexes.set(register, index);
  }
  return indexes.get(register);
}

// Cut off by hand: a pattern anchored at the end of a long run of commas takes seconds.
const trimEnd = (s) => { let i = s.length; while (i && /[\s,:;|]/.test(s[i - 1])) i--; return s.slice(0, i); };
const HOUSE_WORD = /\b(?:(?:haus|hs\.?)[\s-]?)?(?:(?:nummer|h?nr|no)\b|n°)\.?$/i;
const nameIn = (pieces) => normalise(trimEnd(trimEnd(pieces.map((p) => p.t).join(" ").replace(/^\(/, "")).replace(HOUSE_WORD, "")));

/** The house whose number starts at `n`: { start, end, street, number, suffix, range, printed }, else null. */
function houseAt(pieces, n, index) {
  const figure = NUMBER.exec(pieces[n].t);
  if (!figure) return null;
  let [printed, digits, letter, range] = figure, end = n;
  // "9 A, Mitte, 10115 Berlin": a letter apart is the house's only before a comma and the town. "u" and "o" join two
  // numbers, and I, V and X count a floor.
  const apart = printed === pieces[n].t && !letter && /^[a-hj-np-tw-z],$/i.test(pieces[n + 1]?.t ?? "") && TOWN_NEXT.test(pieces.slice(n + 2).map((p) => p.t).join(" "));
  if (apart) [letter, printed, end] = [pieces[n + 1].t[0], digits + pieces[n + 1].t[0].toUpperCase(), n + 1];
  for (let start = Math.max(0, n - LONGEST_NAME); start < n; start++) {
    const street = index.get(nameIn(pieces.slice(start, n)));
    if (!street) continue;
    // "Straße 178" is a name, not house 178 of "Straße".
    if (index.has(nameIn(pieces.slice(start, n + 1)))) return null;
    return { start, end, street, number: +digits, suffix: letter?.toUpperCase() ?? null, range, printed };
  }
  return null;
}

const housesOn = (pieces, index) => pieces.map((_, n) => houseAt(pieces, n, index)).filter(Boolean);

/** Whether `under` stands directly below `above`, in its column. */
const below = (above, under) => under.page === above.page && Math.abs(under.box[0] - above.box[0]) < 2 * size(under) && under.box[1] > above.box[1] && under.box[1] - above.box[3] < size(under);

/** The places of one line, or of a street and the number directly under it: { pieces, houses }. */
function rowsOf(lines, index) {
  const pieces = lines.map(piecesOf), rows = pieces.map((of) => ({ pieces: of, houses: housesOn(of, index) }));
  lines.slice(1).forEach((under, i) => pieces[i + 1].forEach((piece, j) => {
    if (pieces[i + 1][j - 1]?.word === piece.word) return;
    const above = lines[i].find((w) => below(w, piece.word));
    if (!above) return;
    const upper = pieces[i].slice(0, pieces[i].findLastIndex((p) => p.word === above) + 1);
    const both = [...upper, ...pieces[i + 1].slice(j)];
    const house = houseAt(both, upper.length, index);
    if (house) rows[i] = { pieces: both, houses: [...rows[i].houses.filter((h) => h.end < house.start), house] };
  }));
  return rows;
}

const postcodesIn = (pieces) => pieces.flatMap((p, at) => (PLZ.test(p.t) ? [{ at, word: p.word, plz: PLZ.exec(p.t)[1], next: pieces[at + 1]?.t }] : []));

/** Every place of these lines, in the order they stand, as an address to suggest. */
function placesIn(lines, index) {
  const rows = rowsOf(lines, index);
  return rows.flatMap(({ pieces, houses }, i) => houses.map((house, k) => {
    // The postcode behind the number, else the one before it on a line with one house, else the one on the line below.
    const here = postcodesIn(pieces);
    let town = here.find((p) => p.at > house.end && p.at < (houses[k + 1]?.start ?? Infinity)) ?? (houses.length === 1 ? here[0] : undefined);
    if (!town && !here.length && k === houses.length - 1 && rows[i + 1] && !rows[i + 1].houses.length) {
      town = postcodesIn(rows[i + 1].pieces).find((p) => below(pieces[house.start].word, p.word));
    }
    const { street, number, suffix, range, printed } = house;
    // A postcode no street of the register has, with a town behind it that is not Berlin: the house stands there.
    const named = town && !index.postcodes?.has(town.plz) && /^\p{L}[\p{L}.-]*/u.exec(town.next ?? "")?.[0];
    if (named && !/^Berlin$/i.test(named)) return { elsewhere: { plz: town.plz, town: named } };
    const plz = town && street.postcodes.includes(town.plz) ? town.plz : null;
    return { street: street.name, number, suffix, plz, ...(range && { range }), text: `${street.name} ${printed}${plz ? `, ${plz} Berlin` : ""}` };
  }));
}

/** At most three places, each house once, with its postcode where one of its places has it. */
function suggested(places) {
  const houses = new Map();
  for (const place of places) {
    const house = JSON.stringify([place.street, place.number, place.suffix, place.range]);
    if (!houses.get(house)?.plz) houses.set(house, place);
  }
  return [...houses.values()].slice(0, 3);
}

// The headings of this flat's own sections: a closed list.
const HEADING = /^(?:kosten|mietkosten|wohnungsdaten|ausstattung|objektbeschreibung|beschreibung|lage|lagebeschreibung|sonstiges|details|weitere daten|bausubstanz|energie|energieausweis|grundriss und bilder|fragen sie den anbieter|costs|features|description|location|energy)$/i;
const ADDRESS_LABEL = /^(?:(?:objekt)?adresse|anschrift|address) ?:?$/i;
const TOWN = /^(?:[,;|] ?)?(?:(?:D-)?\d{5})?,?(?: ?Berlin(?:[ -]\p{L}+)?)?[.,;]?$/u;
const PER_AREA = /m²|\bm2\b|\bqm\b|sqm/i;

const textOf = (line) => line.map((w) => w.text).join(" ");

// "…, 14482 Potsdam": a line's postcode and town, whatever its street. "|" stands for a gap, as before a heading beside it.
const PLACED = /(?:^|[,|])\s*(?:D-)?(\d{5})\s+(\p{Lu}[\p{L}.-]*(?:\s+(?:(?:an|am|bei|der|im|ob)\s+)*\p{Lu}[\p{L}.-]*){0,2})\s*(?=$|[,|(])/u;
/** The town of the first such line, the one under the title, when neither the register nor its name says Berlin (BH-383). */
function townAway(lines, index) {
  for (const line of lines) {
    const [, plz, town] = PLACED.exec(line.map((w, i) => (i && w.box[0] - line[i - 1].box[2] > 2 * size(w) ? "| " : "") + w.text).join(" ")) ?? [];
    if (plz) return index.postcodes.has(plz) || /^Berlin\b/i.test(town) ? undefined : { plz, town };
  }
}

/** Whether the line is, as a whole, a registered street with its number, or the postcode line of one. */
function isPlace(line, index) {
  const pieces = piecesOf(line), text = (of) => of.map((p) => p.t).join(" ");
  if (/^(?:D-)?\d{5}/.test(text(pieces))) return TOWN.test(text(pieces));
  const [house, more] = housesOn(pieces, index);
  if (!house || more) return false;
  const before = text(pieces.slice(0, house.start));
  return (!before || ADDRESS_LABEL.test(before)) && TOWN.test(text(pieces.slice(house.end + 1)));
}

/** This flat's lines and what they say. Reading goes down the first page and stops for good at the first line that is
 *  no pair, tile row, address place or heading of this flat. Above the first fact a few other lines may stand. */
function firstBlock(lines, index, width) {
  const tiled = new Map();
  lines.forEach((_, i) => {
    const row = tiles(lines, i);
    if (!row.length) return;
    tiled.set(lines[i], { labels: lines[i].map((w) => bare(w.text)), found: row });
    tiled.set(lines.find((line) => line.includes(row[0][0])), { labels: [], found: [] });
  });
  const repeated = (families) => new Set(families).size < families.length;
  // The words a value's column is judged by: those above the first line that may start another flat.
  const mentioned = [];
  const end = lines.findIndex((line) => OTHER_FLATS.test(textOf(line))
    || (mentioned.push(...line.filter(isLabel).flatMap((w) => familiesIn(bare(w.text)))), repeated(mentioned)));
  const words = (end < 0 ? lines : lines.slice(0, end)).flat();
  // A portal prints the key figures large and says them again in its table. Where the pairs say every figure of the
  // first tile row again, with the same value, they are no second flat. Where one is left or differs, nothing changes.
  const whole = walk(true);
  return whole.figures.size ? walk(false) : whole;

  function walk(again) {
    const labels = [], found = [], block = [], figures = new Map();
    let started = false, section = false, right = -Infinity, last = [], ends, tile = false;
    for (let line of lines) {
      if (OTHER_FLATS.test(textOf(line))) { ends = boxOf(line)[1]; break; }
      const row = tiled.get(line);
      let read = row ? { labels: [...row.labels], found: row.found.map((pair) => [...pair]) } : pairs(line, words, width);
      // A box right of every fact so far may share a line with the pairs: the line is read without its words.
      const left = read || !started ? [] : line.filter((w) => w.box[0] <= right + size(w));
      if (left.length && left.length < line.length && (read = pairs(left, words, width))) line = left;
      if (read && !row) {
        for (const pair of read.found.filter(([, facts]) => facts.length && facts.every(([key, value]) => figures.get(key) === value))) {
          for (const [key] of pair[1]) figures.delete(key);
          read.found.splice(read.found.indexOf(pair), 1);
          read.labels.splice(read.labels.indexOf(pair[3]), 1);
        }
      }
      if (read) {
        // A line that says a fact again is where another flat may begin, so nothing on it is this flat's: only its values
        // of the repeated facts are kept, as candidates beside the first, and reading stops. This also holds where another
        // flat stands in small type beside this one, on the same lines.
        const mentions = [...labels, ...read.labels].flatMap(familiesIn);
        if (repeated(mentions)) {
          const twice = ([key]) => { const family = FAMILY_OF[key] ?? key; return mentions.indexOf(family) !== mentions.lastIndexOf(family); };
          found.push(...read.found.map(([word, facts, how]) => [word, facts.filter(twice), how]));
          labels.push(...read.labels);
          break;
        }
        started = true;
        section = false;
        right = Math.max(right, boxOf(line)[2]);
        labels.push(...read.labels);
        found.push(...read.found);
        last = read.found;
        if (again && row?.found.length && !tile) { tile = true; for (const [, facts] of read.found) for (const [key, value] of facts) figures.set(key, value); }
      } else if (HEADING.test(bare(textOf(line))) || line.every((w) => HEADING.test(bare(w.text)))) started = section = true;
      else if (!isPlace(line, index) && started) {
        // The text of one of this flat's sections, or a box that stands right of every fact: not read, and no place.
        if (section || boxOf(line)[0] > right + size(line[0])) continue;
        // A note directly under a value changes what it says.
        for (const pair of last) if (line.some((w) => below(pair[0], w))) pair[1] = [];
        break;
      }
      block.push(line);
    }
    // A column headed by an area: its figures are per square metre.
    for (const pair of found) {
      if (words.some((w) => PER_AREA.test(w.text) && !isValue(w) && below(w, pair[0]))) pair[1] = [];
    }
    return { block, labels, found, ends, figures };
  }
}

// A print cuts a value from its unit and sets icons of a private font between the words.
const ICON = /^[\s\u{E000}-\u{F8FF}\u{F0000}-\u{10FFFF}]*$/u;
const UNIT = /^(?:€|EUR|Euro|²|m²|m2|qm)$/i;
/** The lines without their icons, each unit that stands alone joined to the word left of it. */
const mended = (lines) => lines.map((line) => line.reduce((out, word) => {
  const left = out.at(-1);
  if (left && UNIT.test(word.text.trim()) && word.box[0] - left.box[2] < size(word)) out[out.length - 1] = { ...left, text: `${left.text}${word.text.trim() === "²" ? "" : " "}${word.text.trim()}`, box: boxOf([left, word]) };
  else out.push(word);
  return out;
}, []));
const printed = (page) => mended(linesOf((page?.words ?? []).filter((w) => !ICON.test(w.text)).map((w) => ({ ...w, page: 1 }))));

/** A line too long to be a listing's, or with a word that is, is not read at all: it stands as a line of nothing. */
const readable = (line) => (textOf(line).length > 300 || textOf(line).split(/\s+/).some((t) => t.length > 60) ? [{ ...line[0], text: "" }] : line);

/** The pages of readPdf, to { place, flat, from, both, suggestedAddresses }. place is always {}: no address is a fact.
 *  A fact that two labels mention is not read: both holds the values.
 *  `register` is the register of streets as data/baked/streets.json holds it. */
export function readListing(pages, register = SITE_STREETS) {
  const index = streetsOf(register);
  const { block, labels, found, ends } = firstBlock(printed(pages[0]).map(readable), index, pages[0]?.width);
  const out = { place: {}, flat: {}, from: {}, both: {} };
  const values = {};
  for (const [word, facts, how] of found) {
    for (const [key, value] of facts) (values[key] ??= []).push([value, { page: word.page, text: word.text, box: word.box, how }]);
  }
  const mentions = labels.flatMap(familiesIn);
  for (const [key, all] of Object.entries(values)) {
    const family = FAMILY_OF[key] ?? key;
    if (all.length > 1 || mentions.filter((m) => m === family).length > 1) out.both[key] = all.map(([value]) => value);
    else [[out.flat[key], out.from[key]]] = all;
  }
  // ponytail: the ready date has no word in `from`; add it when the page shows where a date was read.
  const words = block.map(textOf).join("\n"), { date: ready, word } = readyMatch(words);
  if (ready) out.flat.ready = ready;
  // The words the date stands behind, when they are not "Bezugsfrei ab": rows.js writes them back, and no others.
  if (ready && !/^Bezugsfrei/i.test(word)) out.flat.readyWord = word;
  if (buildingUntil(words)) out.flat.building = true;
  // Of the first flat's block and the page's head only.
  const places = placesIn(block, index);
  out.suggestedAddresses = suggested(places.filter((place) => !place.elsewhere));
  const away = !out.suggestedAddresses.length && (places.find((place) => place.elsewhere)?.elsewhere ?? townAway(block, index));
  if (away) out.elsewhere = away;
  // Where the other flats begin, in the page's units from its top: no picture below it is this flat's.
  if (ends !== undefined) out.end = ends;
  return out;
}
