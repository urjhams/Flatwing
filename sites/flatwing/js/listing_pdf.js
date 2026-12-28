// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). A label is joined with its own value by position, never by the order of the words.
// Nothing but those facts and the words they were read from leaves this module. No DOM, no network, no AI.
//
// The main block, this flat's, is found from positions and type size:
//   - the title is the first clearly large line of words on the first page with an address or a label under it, before the
//     next large line; what stands above it is left out (a browser's header, the person who is logged in, a teaser);
//   - the body's type size is that of the first words under the title; clearly smaller type is left out (other flats in
//     cards, footers, adverts);
//   - the block ends where a second, different address begins, a heading larger than the title, or a heading that
//     announces other flats (OTHER_FLATS).
// The flat's address is not one under or beside a provider's line (unless it stands directly under the title), nor one far
// below the facts.
// In a column, values may stand over their labels: the column says so by what it starts with (see inColumn).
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
// A line that names who offers the flat: the address by it is theirs.
const PROVIDER = /gmbh|anbieter|ansprechpartner|hausverwaltung|büro\s*:|^büro$/i, PROVIDER_AG = /(?<!\p{L})AG(?!\p{L})/u;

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

const isLabel = (w) => /:$/.test(w.text.trim()) || Boolean(reader(w.text));

/** Whether an address is the flat's: not by a provider's line, and not far below the facts. */
function ownAddress({ from }, lines, words, title) {
  const [, top, , bottom] = from.box, high = size(from) / (from.how === "one line" ? 1 : 2);
  const facts = words.filter((w) => w.page === from.page && reader(w.text.split(":")[0])).map((w) => w.box[3]);
  if (facts.length && top - Math.max(...facts) > 8 * high) return false;
  const over = (l) => l.box[0] < from.box[2] && l.box[2] > from.box[0];
  const others = lines.map((l) => joined(l)).filter((l) => l.page === from.page && l.text !== title?.text);
  // Directly under the title, with nothing between them, stands the flat's own address.
  if (title && from.page === 1 && over(title) && top >= title.box[3] && top - title.box[3] <= 2 * high
    && !others.some((l) => over(l) && l.box[1] >= title.box[3] && l.box[3] <= top)) return true;
  // A provider's line counts beside the address only when it is near it, not in a sidebar.
  return !others.some((l) => (PROVIDER.test(l.text) || PROVIDER_AG.test(l.text)) && l.box[1] < bottom
    && (l.box[3] > top ? Math.max(l.box[0] - from.box[2], from.box[0] - l.box[2]) <= 16 * high : top - l.box[3] < 5 * high && over(l)));
}

/** The words of this flat's block and its address (see the head of this file). */
function mainBlock(pages) {
  const all = pages.flatMap((p, i) => p.words.map((w) => ({ ...w, page: i + 1 })));
  if (!all.length) return { words: all };
  const sizes = all.map(size).sort((a, b) => a - b), usual = sizes[sizes.length >> 1];
  const large = all.filter((w) => w.page === 1 && size(w) > 1.2 * usual && /\p{L}{2,}\s+\S*\p{L}{2,}/u.test(w.text)).sort(byPlace);
  const title = large.find((w) => {
    const next = large.find((l) => l.box[1] >= w.box[3]);
    const under = all.filter((u) => u.page === 1 && u.box[1] >= w.box[3] && !(next && u.box[1] >= next.box[1]));
    return under.some(isLabel) || addresses(segments(under)).length > 0;
  });
  const under = title && all.filter((w) => w.page === 1 && w.box[1] >= title.box[3] && w.box[0] < title.box[2] && w.box[2] > title.box[0]).sort(byPlace)[0];
  const body = under ? size(under) : usual;
  const block = all.filter((w) => size(w) >= 0.8 * body && !(title && w.page === 1 && w.box[1] < title.box[1]));
  const lines = segments(block), found = addresses(lines);
  const own = found.find((a) => ownAddress(a, lines, block, title)), first = own ?? found[0];
  const ends = [
    ...found.filter((other) => byPlace(first.from, other.from) < 0 && !sameHouse(first, other)).map((other) => other.from),
    ...lines.map((l) => joined(l)).filter((l) => OTHER_FLATS.test(l.text)),
    ...(title ? block.filter((w) => w.box[1] >= title.box[3] || w.page > 1).filter((w) => size(w) > 1.05 * size(title) && /\p{L}{2,}\s+\S*\p{L}{2,}/u.test(w.text)) : []),
  ].sort(byPlace)[0];
  const words = ends ? block.filter((w) => w.page < ends.page || (w.page === ends.page && w.box[1] < ends.box[1])) : block;
  return { words, address: own && (!ends || byPlace(own.from, ends) < 0) ? own : undefined };
}

/** The nearest word on a word's line, to its right. */
const beside = ({ page, box: [, y0, x1, y1] }, words) => words.filter((w) => w.page === page && w.box[0] >= x1 - 1 && w.box[1] < y1 && w.box[3] > y0).sort((a, b) => a.box[0] - b.box[0])[0];

const isValue = (w) => LABELS.some(([, read]) => Object.values(read(w.text.trim())).some((v) => v !== undefined));

/** The word a label takes in its column: under it, or over it where the column starts with a value and ends with a label.
 *  Where the column does not tell which, none. */
function inColumn(label, words) {
  const gap = 1.5 * size(label);
  const next = (word, up) => words.filter((w) => w.page === word.page && Math.abs(w.box[0] - word.box[0]) <= size(label)
    && (up ? w.box[3] <= word.box[1] + 1 && word.box[1] - w.box[3] <= gap : w.box[1] >= word.box[3] - 1 && w.box[1] - word.box[3] <= gap))
    .sort((a, b) => (up ? b.box[1] - a.box[1] : a.box[1] - b.box[1]))[0];
  // The end of the run of labels and values that the label stands in.
  const end = (up) => { let at = label; for (let w; (w = next(at, up)) && (isLabel(w) || isValue(w));) at = w; return at; };
  const top = end(true), labelFirst = isLabel(top), labelLast = isLabel(end(false));
  if (labelFirst && !labelLast) return { word: next(label), how: "under the label, in its column" };
  // A word over the run that is neither may be the label of its first value.
  if (next(top, true)) return {};
  if (labelFirst) return { word: next(label), how: "under the label, in its column" };
  return labelLast ? { word: next(label, true), how: "over the label, in its column" } : {};
}

/** What one label says, with the word it was read from: its own word, else the nearest on its line, else the one in its column. */
function valueOf(label, words, width) {
  const colon = /^([^:]+):\s*(\S.*)$/.exec(label.text);
  const read = reader(colon ? colon[1] : label.text);
  if (!read) return null;
  const says = (word, text, how) => {
    const facts = Object.entries(read(text.trim())).filter(([, v]) => v !== undefined);
    return facts.length ? { facts, from: { page: word.page, text: word.text, box: word.box, how } } : null;
  };
  if (colon) return says(label, colon[2], "label and value in one word");
  const [x0, , x1] = label.box, near = words.filter((w) => w !== label && w.page === label.page);
  let right = beside(label, near);
  // A value far to the right is this label's only in the value column of the labels that stand with it.
  if (right && right.box[0] - x1 > 4 * size(label)) {
    const peers = near.filter((w) => isLabel(w) && Math.abs(w.box[0] - x0) <= size(label)).map((w) => beside(w, words)).filter((v) => v && !isLabel(v));
    const shared = peers.filter((v) => Math.abs(v.box[0] - right.box[0]) <= size(label) || Math.abs(v.box[2] - right.box[2]) <= size(label)).length;
    if (peers.length ? !shared || 2 * shared < peers.length : right.box[0] - x1 > width / 2) right = undefined;
  }
  const onLine = right && says(right, right.text, "on the label's line");
  if (onLine) return onLine;
  const { word, how } = inColumn(label, near.filter((w) => w !== label));
  return word ? says(word, word.text, how) : null;
}

/** The pages of readPdf, to { place, flat, from, both }. A fact with two values is not read: both holds them. */
export function readListing(pages) {
  const { words, address } = mainBlock(pages), found = {}, out = { place: {}, flat: {}, from: {}, both: {} };
  if (address) { out.place = address.place; out.from.address = address.from; }
  for (const label of words) {
    const value = valueOf(label, words, pages[label.page - 1].width);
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
