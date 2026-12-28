// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). Nothing but those facts and the words they were read from leaves this module.
// No DOM, no network, no AI.
//
// Two shapes of facts are read, and nothing else:
//   - a pair: a known label and, right of it on the same line, its value;
//   - a tile row: a line of two or more known labels and, directly under or over it, a line of as many values, each
//     overlapping exactly one label, with nothing else close above or below the two lines.
// An address is never read as a fact: the registered streets with a house number are suggested (see placesIn).
// Only the first flat's block is read: from the top to the first line that has a label a second time, or that announces
// other flats (OTHER_FLATS). Past that end no fact is read and no address suggested.
import { amount } from "./cost_lines.js";
import { OTHER_FLATS, readInput } from "./read_input.js";
import { listedYear } from "./rent_agent.js";
import { normalise, readList } from "./streets.js";
// The city's register of streets, the same file the address field searches.
import SITE_STREETS from "../data/baked/streets.json" with { type: "json" };

const money = (v) => (/^(?:ca\.\s*)?(?:€\s*\d[\d.,]*|\d[\d.,]*(?:,-)?\s*(?:€|EUR|Euro))$/i.test(v) ? amount(v) : undefined);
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
  [/^(?:warm|gesamt|brutto)miete$|^(?:warm|total) rent$/i, (v) => ({ warm: money(v) })],
  [/^(?:neben|betriebs)kosten$|^service charges?$/i, (v) => ({ service: money(v) })],
  [/^heizkosten$|^heating(?: costs?| charges?)?$/i, (v) => (INCLUDED.test(v) ? { heatingIn: "inside" } : APART.test(v) ? { heatingIn: "apart" } : { heat: money(v) })],
  // Garage or parking is a cost of its own.
  [PARKING, (v) => ({ parking: money(v) })],
  [/^(?:wohnfläche|living (?:space|area))$/i, (v) => ({ size: /^(?:ca\.\s*)?\d{2,3}(?:[.,]\d{1,2})?\s*(?:m²|m2|qm|sqm)$/i.test(v) ? amount(v.replace(/m2$/i, "")) : undefined })],
  [/^(?:(?:anzahl (?:der )?)?zimmer|rooms)$/i, (v) => ({ rooms: /^\d(?:[.,]5)?$/.test(v) ? amount(v) : undefined })],
  [/^(?:etage|geschoss|floor)$/i, (v) => { const { floor, floors } = floorOf(v); return { floor, floors }; }],
  [/^(?:baujahr|year built)$/i, (v) => ({ year: /^\d{4}$/.test(v) ? listedYear(`Baujahr: ${v}`) : undefined })],
];
const bare = (text) => text.replace(/\s*:\s*$/, "").trim();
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

/** The pairs of a line, as [word of the value, its facts, how]. A line is one of pairs only if it starts with a label and
 *  does not end in one: else its values may stand left of their labels. */
function pairs(line, words, width) {
  const row = line.filter((w) => w.text.trim() !== ":");
  const isLabel = (w) => Boolean(reader(w.text)) || /:\s*$/.test(w.text);
  if (!row.length || !(isLabel(row[0]) || inOne(row[0].text)) || isLabel(row.at(-1))) return [];
  return row.flatMap((label, i) => {
    const one = inOne(label.text), read = reader(one ? one[1] : label.text);
    if (!read) return [];
    if (one) return [[label, factsOf(read, one[2]), "label and value in one word"]];
    const value = row[i + 1];
    if (!value || (value.box[0] - label.box[2] > 4 * size(label) && !inValueColumn(label, value, words, width))) return [];
    return [[value, factsOf(read, value.text), "on the label's line"]];
  });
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
    }
    indexes.set(register, index);
  }
  return indexes.get(register);
}

const nameIn = (pieces) => normalise(pieces.map((p) => p.t).join(" ").replace(/^\(|[\s,:;|]*(?:\b(?:(?:haus|hs\.?)[\s-]*)?(?:(?:nummer|h?nr|no)\b|n°)\.?)?[\s,:;|]*$/gi, ""));

/** The house whose number starts at `n`: { start, end, street, number, suffix, range, printed }, else null. */
function houseAt(pieces, n, index) {
  const figure = NUMBER.exec(pieces[n].t);
  if (!figure) return null;
  const [printed, digits, letter, range] = figure;
  for (let start = Math.max(0, n - LONGEST_NAME); start < n; start++) {
    const street = index.get(nameIn(pieces.slice(start, n)));
    if (!street) continue;
    // "Straße 178" is a name, not house 178 of "Straße".
    if (index.has(nameIn(pieces.slice(start, n + 1)))) return null;
    return { start, end: n, street, number: +digits, suffix: letter?.toUpperCase() ?? null, range, printed };
  }
  return null;
}

const housesOn = (pieces, index) => pieces.map((_, n) => houseAt(pieces, n, index)).filter(Boolean);

/** Whether `under` stands directly below `above`, in its column. */
const below = (above, under) => under.page === above.page && Math.abs(under.box[0] - above.box[0]) < 2 * size(under) && under.box[1] - above.box[3] < size(under);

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

const postcodesIn = (pieces) => pieces.flatMap((p, at) => (PLZ.test(p.t) ? [{ at, word: p.word, plz: PLZ.exec(p.t)[1] }] : []));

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

const announcesOthers = (line) => OTHER_FLATS.test(line.map((w) => w.text).join(" "));

/** The first flat's lines: up to the first that has a label a second time, or that announces other flats. */
function firstBlock(lines) {
  const seen = new Set();
  const end = lines.findIndex((line) => announcesOthers(line)
    || line.map(labelOn).some((name) => name && (seen.has(name) || !seen.add(name))));
  return end < 0 ? lines : lines.slice(0, end);
}

/** The pages of readPdf, to { place, flat, from, both, suggestedAddresses }. place is always {}: no address is a fact.
 *  A fact with two values is not read: both holds them.
 *  `register` is the register of streets as data/baked/streets.json holds it. */
export function readListing(pages, register = SITE_STREETS) {
  const words = pages.flatMap((p, i) => p.words.map((w) => ({ ...w, page: i + 1 })));
  const found = {}, out = { place: {}, flat: {}, from: {}, both: {} };
  const all = linesOf(words), lines = firstBlock(all), block = lines.flat();
  for (const [i, line] of lines.entries()) {
    const width = pages[line[0].page - 1].width;
    for (const [word, facts, how] of [...pairs(line, block, width), ...tiles(lines, i)]) {
      for (const [key, value] of facts) {
        found[key] ??= new Map();
        if (!found[key].has(value)) found[key].set(value, { page: word.page, text: word.text, box: word.box, how });
      }
    }
  }
  // Of the first flat's block and the page's head only.
  out.suggestedAddresses = suggested(placesIn(lines, streetsOf(register)));
  for (const [key, values] of Object.entries(found)) {
    if (values.size > 1) out.both[key] = [...values.keys()];
    else [[out.flat[key], out.from[key]]] = values;
  }
  return out;
}
