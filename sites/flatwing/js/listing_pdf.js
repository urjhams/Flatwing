// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). Nothing but those facts and the words they were read from leaves this module.
// No DOM, no network, no AI.
//
// Two shapes of facts are read, and nothing else:
//   - a pair: a known label and, right of it on the same line, its value;
//   - a tile row: a line of two or more known labels and, directly under or over it, a line of as many values, each
//     overlapping exactly one label, with nothing else close above or below the two lines.
// The address is read only where the whole file holds one thing that may be an address (see placesIn).
// Only the first flat's block is read: from the top to the first line that has a label a second time, or that announces
// other flats (OTHER_FLATS). Past that end no fact is read and no candidate taken.
import { DISTRICTS, parseAddress } from "./berlin.js";
import { amount } from "./cost_lines.js";
import { OTHER_FLATS, readInput } from "./read_input.js";
import { listedYear } from "./rent_agent.js";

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

// Ruling of 28 December 09:36: the reader never decides between two addresses. Anything in the whole file that may be
// an address (a five-digit postcode, or a word with a house number) is a place, found wider than a full address on
// purpose. One whole address and nothing else like it is read; in every other case the places of the first block are
// the candidates. No label, type size or position, and no list of streets' kinds or of who else has an address.
const NUMBER = /^(0[1-9]|[1-9]\d{0,2}[a-z]?)([-–/+&]\d{1,3}[a-z]?)?[,;:.)]?$/i;
const PLZ = /^(?:D-)?(\d{5})[,;:.)]?$/;
// What a number before these counts: no house. Whole words only, so "Minol" or "Mietdauer" is no unit.
const UNIT = /^(?:m²|m2|qm|sqm|m|km|€|eur|euro|%|kwh\S*|zi\.?(?:-\p{L}+)?|zimmern?(?:-\p{L}+)?|zimmerwohnung|rooms?|min\.?|(?:geh|fahr)?minuten?|sek\.?|sekunden|uhr|jahr|jahren?|monate?n?|mal|x|(?:netto-?)?(?:kalt|monats|grund)?(?:kalt)?mieten)[,.;:)]?$/iu;
const FLOOR_WORD = /^(?:OG|Ober|Stock|Etage|Geschoss)/;
const LAST_WORD = /^(?:\p{Lu}[\p{L}'’.-]+|\p{L}{4,}[\p{L}'’.-]*)$/u;
const SMALL_WORD = /^(?:am|an|auf|bei|dem|den|der|des|im|in|vor|von|zu|zum|zur)$/;
const CAPITAL_WORD = /^\p{Lu}[\p{L}\d'’.-]*$/u;
const PART_END = /[,;:|·•]$|^\p{Pd}$/u;
const DISTRICT_WORDS = new Set(DISTRICTS.flatMap((d) => d.split(" ")));

/** A line's text in pieces, each with the word it came from; `apart` where that word stands apart from the one before. */
const piecesOf = (line) => line.flatMap((word, j) => word.text.replace(/(\p{L}{4,}|\p{L}{2,}\.)(?=\d)|(?<=\d{5})(?=\p{L})/gu, "$1 ").trim().split(/\s+/)
  .map((t, k) => ({ t, word, apart: k === 0 && j > 0 && word.box[0] - line[j - 1].box[2] >= size(word) })));

/** Whether the word behind the figure at `i` belongs to it: nothing ends the figure, the word stands close and it is no
 *  fact label ("Zimmer:", "Zimmer 2"). */
function goesOn(pieces, i) {
  const next = pieces[i + 1];
  return Boolean(next) && !/[,;:)]$/.test(pieces[i].t) && !next.apart
    && !next.t.includes(":") && !(reader(next.t) && /^\d/.test(pieces[i + 2]?.t ?? ""));
}
const counts = (pieces, i) => goesOn(pieces, i) && UNIT.test(pieces[i + 1].t);

const postcodeAt = (pieces, i) => (counts(pieces, i) ? undefined : PLZ.exec(pieces[i]?.t ?? "")?.[1]);
const districtWord = ({ t }) => DISTRICT_WORDS.has(t.replace(/^\(|[,;)]+$/g, "")) || /^[-–|·•,]$/.test(t);

/** The postcode at or behind `i`, a district's name between, and whether "Berlin" follows it. */
function townAt(pieces, i) {
  while (pieces[i] && districtWord(pieces[i])) i++;
  const plz = pieces[i] && postcodeAt(pieces, i);
  if (!plz) return null;
  const berlin = /^Berlin(?!\p{L})/u.test(pieces[i + 1]?.t ?? "");
  return { plz, berlin, at: i, end: i + (berlin ? 1 : 0) };
}

/** The places of one line: { street, number, suffix, range, plz, berlin, weak, start, end }. A weak one (its number set
 *  apart from the word, and no postcode) keeps another address from being read, but is no candidate. */
function placesOn(pieces) {
  const places = [], taken = new Set();
  pieces.forEach(({ t, apart }, n) => {
    const [, digits, range] = NUMBER.exec(t) ?? [], before = pieces[n - 1]?.t, last = before?.replace(/,$/, ""), next = pieces[n + 1]?.t ?? "";
    // A known label and its figure ("Etage 3") are a fact, not a street.
    if (!digits || !last || !LAST_WORD.test(last) || UNIT.test(last) || reader(last) || counts(pieces, n) || (t.endsWith(".") && FLOOR_WORD.test(next))) return;
    // Behind a comma a number is a street's only if it counts nothing: "Papierweg, 8", not "ruhig, 2 Balkone".
    const comma = last !== before;
    if (comma && (!/^\p{Lu}/u.test(last) || (goesOn(pieces, n) && /^\p{L}/u.test(next)))) return;
    // Far from its word a number may be a table's cell, unless it goes on as an address does.
    const far = apart && !t.endsWith(",");
    if (far && (!/^\p{Lu}/u.test(last) || /zimmer$/i.test(last))) return; // "Schlafzimmer      2"
    // The street's words before the number, back to a comma, a wide gap or a word that is no name.
    let start = n - 1;
    while (start > 0 && !pieces[start].apart && !PART_END.test(pieces[start - 1].t)
      && (CAPITAL_WORD.test(pieces[start - 1].t) || SMALL_WORD.test(pieces[start - 1].t) || /^\d{1,2}\.$/.test(pieces[start - 1].t))) start--;
    while (start < n - 1 && !/^\p{Lu}/u.test(pieces[start].t)) start++;
    const letter = /^[a-z][,;]?$/i.test(next) ? next[0] : "";
    let end = letter ? n + 1 : n;
    const town = townAt(pieces, end + 1);
    if (town) { end = town.end; taken.add(town.at); }
    const street = pieces.slice(start, n).map((p) => p.t).join(" ").replace(/,$/, "").replace(/ (?:Nr|No)\.?$/i, "");
    places.push({ street, number: digits + letter, range, plz: town?.plz, berlin: town?.berlin, weak: far && !town, start, end });
  });
  pieces.forEach((_, i) => {
    const plz = !taken.has(i) && postcodeAt(pieces, i);
    if (plz) places.push({ plz, berlin: /^Berlin(?!\p{L})/u.test(pieces[i + 1]?.t ?? ""), start: i, end: i });
  });
  return places.sort((a, b) => a.start - b.start);
}

/** A house number on the line below its street, in the same column: the places the two make, onto the upper line. */
function joinNumbersBelow(lines, pieces, on) {
  lines.slice(1).forEach((under, i) => pieces[i + 1].forEach((piece, j) => {
    if (!NUMBER.test(piece.t) || pieces[i + 1][j - 1]?.word === piece.word) return;
    const [x, top] = piece.word.box, h = size(piece.word);
    const above = lines[i].find((w) => w.page === piece.word.page && Math.abs(w.box[0] - x) < 2 * h && top - w.box[3] < h);
    if (!above) return;
    const upper = pieces[i].slice(0, pieces[i].findLastIndex((p) => p.word === above) + 1);
    const both = [...upper, { ...piece, apart: false }, ...pieces[i + 1].slice(j + 1)];
    const place = placesOn(both).find((p) => p.street && p.start < upper.length && p.end >= upper.length);
    if (!place) return;
    const below = pieces[i + 1].slice(j, j + place.end - upper.length + 1);
    on[i] = on[i].filter((p) => p.end < place.start);
    on[i + 1] = on[i + 1].filter((p) => p.start < j || p.start >= j + below.length);
    on[i].push({ ...place, weak: !place.plz, below });
  }));
}

/** Every place of the file, in the order they stand: { line, address, whole, weak, from }. */
function placesIn(lines) {
  const pieces = lines.map(piecesOf), on = pieces.map(placesOn);
  joinNumbersBelow(lines, pieces, on);
  return on.flatMap((places, i) => places.map((place) => {
    let words = pieces[i].slice(place.start, place.end + 1), text = words.map((p) => p.t).join(" "), how = "one line";
    let { street, number, range, plz, berlin, weak } = place;
    if (place.below) {
      words = [...pieces[i].slice(place.start), ...place.below];
      text = words.map((p) => p.t).join(" ");
      how = "two lines, one under the other";
    }
    // A street line and its postcode line directly under it are one place.
    const under = lines[i + 1], first = words[0].word, h = size(first);
    const at = under && place === places.at(-1) && street && !plz && !place.below ? on[i + 1].find((p) => !p.street) : undefined;
    const town = at && townAt(pieces[i + 1], 0);
    if (town && town.at === at.start) {
      const second = pieces[i + 1].slice(0, town.end + 1), [x, top] = second[0].word.box;
      if (under[0].page === first.page && Math.abs(x - first.box[0]) < 2 * h && top - boxOf(words.map((p) => p.word))[3] < h) {
        ({ plz, berlin } = town);
        text = `${text.replace(/,$/, "")}, ${second.map((p) => p.t).join(" ")}`;
        words = [...words, ...second];
        how = "two lines, one under the other";
        on[i + 1].splice(on[i + 1].indexOf(at), 1);
      }
    }
    const parsed = street && parseAddress(`${street} ${number}`);
    const address = { street: parsed?.street ?? street ?? null, number: parsed?.number ?? null, suffix: parsed?.suffix ?? null, plz: plz ?? null };
    return {
      line: i, address, weak: weak && !plz,
      whole: Boolean(parsed) && !range && berlin === true && /^1[0-4]/.test(plz),
      from: { page: first.page, text: text.replace(/[,;:.)]+$/, ""), box: boxOf(words.map((p) => p.word)), how },
    };
  }));
}

/** The flat's address: { own } where the file holds one place and it is whole, else { choices } from the first block. */
function flatAddress(places, blockLines) {
  const key = ({ address: a }) => [a.street, a.number, a.suffix, a.plz].join("|").toLowerCase();
  const distinct = (list) => [...new Map(list.map((p) => [key(p), p])).values()];
  const all = distinct(places), block = distinct(places.filter((p) => p.line < blockLines && !p.weak));
  // The same address twice is one; past the block it is not this flat's to read.
  if (all.length === 1 && all[0].whole && block.length === 1) return { own: block[0] };
  return block.length ? { choices: block.map((p) => p.address) } : {};
}

const announcesOthers = (line) => OTHER_FLATS.test(line.map((w) => w.text).join(" "));

/** The first flat's lines: up to the first that has a label a second time, or that announces other flats. */
function firstBlock(lines) {
  const seen = new Set();
  const end = lines.findIndex((line) => announcesOthers(line)
    || line.map(labelOn).some((name) => name && (seen.has(name) || !seen.add(name))));
  return end < 0 ? lines : lines.slice(0, end);
}

/** The pages of readPdf, to { place, flat, from, both }. A fact with two values is not read: both holds them. */
export function readListing(pages) {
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
  const { own, choices } = flatAddress(placesIn(all), lines.length);
  if (choices) out.both.address = choices;
  if (own) { out.place = { address: own.address, plz: own.address.plz }; out.from.address = own.from; }
  for (const [key, values] of Object.entries(found)) {
    if (values.size > 1) out.both[key] = [...values.keys()];
    else [[out.flat[key], out.from[key]]] = values;
  }
  return out;
}
