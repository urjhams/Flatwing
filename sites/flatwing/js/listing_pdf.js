// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). A label is joined with its own value by position, never by the order of the words.
// Nothing but those facts and the words they were read from leaves this module. No DOM, no network, no AI.
//
// The main block, this flat's, is found from positions and type size:
//   - the title is the largest line of words on the first page, if it is clearly larger than the rest; what stands above
//     it is left out (a browser's header, the person who is logged in, a teaser);
//   - the body's type size is that of the first words under the title; clearly smaller type is left out (other flats in
//     cards, footers, adverts);
//   - the block ends where a second, different address begins, or a heading that announces other flats (OTHER_FLATS).
import { amount } from "./cost_lines.js";
import { OTHER_FLATS, readInput } from "./read_input.js";
import { listedYear } from "./rent_agent.js";

const money = (v) => (/^(?:ca\.\s*)?(?:€\s*\d[\d.,]*|\d[\d.,]*(?:,-)?\s*(?:€|EUR|Euro))$/i.test(v) ? amount(v) : undefined);
const floorOf = (v) => (/^(?:\d{1,2}(?:\.?\s?(?:OG|Obergeschoss|Stock))?(?:\s*(?:von|\/|of)\s*\d{1,2})?|EG|Erdgeschoss)$/i.test(v) ? readInput(`Etage: ${v}`).flat : {});

// The whole value, not a figure: the heating is in the service charges, or it is not.
const IN_CHARGES = "in (?:den )?(?:neben|betriebs)kosten enthalten|included in (?:the )?(?:service|additional) (?:charges|costs)";
const INCLUDED = new RegExp(`^(?:(?:ist|sind|are|is) )?(?:${IN_CHARGES})$`, "i");
const APART = new RegExp(`^(?:(?:ist|sind|are|is) )?(?:nicht|not) (?:${IN_CHARGES})$`, "i");

// [the label, what its value says: { fact: value }]. A value of another shape says nothing.
const LABELS = [
  [/^(?:netto-?\s?)?(?:kalt|grund)miete$|^(?:cold|base) rent$/i, (v) => ({ rent: money(v) })],
  [/^(?:warm|gesamt|brutto)miete$|^(?:warm|total) rent$/i, (v) => ({ warm: money(v) })],
  [/^(?:neben|betriebs)kosten$|^service charges?$/i, (v) => ({ service: money(v) })],
  [/^heizkosten$|^heating(?: costs?| charges?)?$/i, (v) => (INCLUDED.test(v) ? { heatingIn: "inside" } : APART.test(v) ? { heatingIn: "apart" } : { heat: money(v) })],
  // Garage or parking is a cost of its own.
  [/^[\p{L}/ -]{0,20}(?:garage|stellplatz|parking)[\p{L}/ -]{0,20}$/iu, (v) => ({ parking: money(v) })],
  [/^(?:wohnfläche|living (?:space|area))$/i, (v) => ({ size: /^(?:ca\.\s*)?\d{2,3}(?:[.,]\d{1,2})?\s*(?:m²|m2|qm|sqm)$/i.test(v) ? amount(v.replace(/m2$/i, "")) : undefined })],
  [/^(?:(?:anzahl (?:der )?)?zimmer|rooms)$/i, (v) => ({ rooms: /^\d(?:[.,]5)?$/.test(v) ? amount(v) : undefined })],
  [/^(?:etage|geschoss|floor)$/i, (v) => { const { floor, floors } = floorOf(v); return { floor, floors }; }],
  [/^(?:baujahr|year built)$/i, (v) => ({ year: /^\d{4}$/.test(v) ? listedYear(`Baujahr: ${v}`) : undefined })],
];
const reader = (word) => LABELS.find(([name]) => name.test(word.replace(/\s*:$/, "").trim()))?.[1];

const size = ({ box }) => box[3] - box[1];
const byPlace = (a, b) => a.page - b.page || a.box[1] - b.box[1] || a.box[0] - b.box[0];

/** The words as printed lines, cut where a wide gap starts another column. */
function segments(words) {
  const lines = [];
  for (const word of [...words].sort(byPlace)) {
    const line = lines.find((l) => l[0].page === word.page && Math.abs(l[0].box[1] - word.box[1]) < size(word) / 2);
    if (line) line.push(word); else lines.push([word]);
  }
  return lines.flatMap((line) => line.sort((a, b) => a.box[0] - b.box[0]).reduce((out, word) => {
    const last = out.at(-1)?.at(-1);
    if (last && word.box[0] - last.box[2] < 2 * size(word)) out.at(-1).push(word); else out.push([word]);
    return out;
  }, []));
}

const joined = (words, how) => ({
  page: words[0].page, text: words.map((w) => w.text).join(" "), how,
  box: [Math.min(...words.map((w) => w.box[0])), Math.min(...words.map((w) => w.box[1])), Math.max(...words.map((w) => w.box[2])), Math.max(...words.map((w) => w.box[3]))],
});

/** Every Berlin address of the lines, top first: on one line, or the street with the postcode line under it. */
function addresses(lines) {
  return lines.flatMap((line) => {
    const under = lines.find((l) => l !== line && l[0].page === line[0].page && /^1[0-4]\d{3}\s/.test(l[0].text)
      && Math.abs(l[0].box[0] - line[0].box[0]) < size(line[0]) && l[0].box[1] > line[0].box[1] && l[0].box[1] - line[0].box[3] < size(line[0]));
    for (const [words, how] of [[line, "one line"], ...(under ? [[[...line, ...under], "two lines, one under the other"]] : [])]) {
      const from = joined(words, how), { place } = readInput(from.text);
      if (place.address?.plz) return [{ place: { address: place.address, plz: place.address.plz }, from }];
    }
    return [];
  });
}
const sameHouse = ({ place: { address: a } }, { place: { address: b } }) => a.street === b.street && a.number === b.number && a.plz === b.plz;

/** The words of this flat's block (see the head of this file). */
function mainBlock(pages) {
  const all = pages.flatMap((p, i) => p.words.map((w) => ({ ...w, page: i + 1 })));
  if (!all.length) return all;
  const sizes = all.map(size).sort((a, b) => a - b), usual = sizes[sizes.length >> 1];
  const title = all.filter((w) => w.page === 1 && size(w) > 1.2 * usual && /\p{L}{2,}\s+\S*\p{L}{2,}/u.test(w.text))
    .sort((a, b) => size(b) - size(a) || byPlace(a, b))[0];
  const under = title && all.filter((w) => w.page === 1 && w.box[1] >= title.box[3] && w.box[0] < title.box[2] && w.box[2] > title.box[0]).sort(byPlace)[0];
  const body = under ? size(under) : usual;
  const block = all.filter((w) => size(w) >= 0.8 * body && !(title && w.page === 1 && w.box[1] < title.box[1]));
  const lines = segments(block), [first, ...more] = addresses(lines);
  const ends = [
    ...more.filter((other) => !sameHouse(first, other)).map((other) => other.from),
    ...lines.map((l) => joined(l)).filter((l) => OTHER_FLATS.test(l.text)),
  ].sort(byPlace)[0];
  return ends ? block.filter((w) => w.page < ends.page || (w.page === ends.page && w.box[1] < ends.box[1])) : block;
}

/** What one label says, with the word it was read from: its own word, else the nearest on its line, else the one under it. */
function valueOf(label, words) {
  const colon = /^([^:]+):\s*(\S.*)$/.exec(label.text);
  const read = reader(colon ? colon[1] : label.text);
  if (!read) return null;
  const says = (word, text, how) => {
    const facts = Object.entries(read(text.trim())).filter(([, v]) => v !== undefined);
    return facts.length ? { facts, from: { page: word.page, text: word.text, box: word.box, how } } : null;
  };
  if (colon) return says(label, colon[2], "label and value in one word");
  const [x0, y0, x1, y1] = label.box, near = words.filter((w) => w !== label && w.page === label.page);
  const right = near.filter((w) => w.box[0] >= x1 - 1 && w.box[1] < y1 && w.box[3] > y0).sort((a, b) => a.box[0] - b.box[0])[0];
  const below = near.filter((w) => w.box[1] >= y1 - 1 && w.box[1] - y1 <= 1.5 * size(label) && Math.abs(w.box[0] - x0) <= size(label)).sort((a, b) => a.box[1] - b.box[1])[0];
  return (right && says(right, right.text, "on the label's line")) || (below && says(below, below.text, "under the label, in its column"));
}

/** The pages of readPdf, to { place, flat, from, both }. A fact with two values is not read: both holds them. */
export function readListing(pages) {
  const words = mainBlock(pages), found = {}, out = { place: {}, flat: {}, from: {}, both: {} };
  const address = addresses(segments(words))[0];
  if (address) { out.place = address.place; out.from.address = address.from; }
  for (const label of words) {
    const value = valueOf(label, words);
    for (const [key, v] of value?.facts ?? []) {
      found[key] ??= new Map();
      if (!found[key].has(v)) found[key].set(v, value.from);
    }
  }
  for (const [key, values] of Object.entries(found)) {
    if (values.size > 1) out.both[key] = [...values.keys()];
    else [[out.flat[key], out.from[key]]] = values;
  }
  return out;
}
