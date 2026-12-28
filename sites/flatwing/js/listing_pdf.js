// A listing as PDF: the facts of this flat, from the words of its text layer and where they stand (the pages of
// readPdf in packages/plan-reader). Nothing but those facts and the words they were read from leaves this module.
// No DOM, no network, no AI.
//
// Three shapes are read, and nothing else:
//   - a pair: a known label and, right of it on the same line, its value;
//   - a tile row: a line of two or more known labels and, directly under or over it, a line of as many values, each
//     overlapping exactly one label, with nothing else close above or below the two lines;
//   - an address: a whole line (or a street line and a postcode line under it), alone or joined to an address label of
//     the flat on its line. Words that stand apart are not one line, and a street of
//     two words is one only if the second names its kind (STREET_KIND). No word says whose an address is: of several unlabelled ones none is read, and a single one
//     only where it stands above the facts. Else they are the candidates.
// Only the first flat's block is read: from the top to the first line that has a label a second time, or that announces
// other flats (OTHER_FLATS). Past that end nothing is read.
// An address without a label of the flat is withheld where the page holds anything else that may be the flat's (doubted).
import { DISTRICTS } from "./berlin.js";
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

// The labels that say an address is the flat's. A bare "Adresse" is the one a provider's address carries too.
const ADDRESS_LABEL = /^(?:(?:objekt)?adresse|lage|anschrift der wohnung|address|location)$/i;
const BARE_LABEL = /^(?:adresse|address)$/i;
const DISTRICT = `(?:${DISTRICTS.join("|")})`;
// Two words of a street at most: more cannot be told from a name or a company in front of it.
const STREET = "(\\p{Lu}[\\p{L}.'-]*(?: [\\p{L}.'-]+)?) ?(\\d{1,3}(?: ?[a-z])?)";
const STREET_KIND = /^(?:straße|strasse|str\.|allee|weg|damm|platz|ufer|chaussee|ring)$/i;
const STREET_LINE = new RegExp(`^${STREET},?$`, "u");
const ADDRESS = new RegExp(`^${STREET},? (?:${DISTRICT},? )?(1[0-4]\\d{3}) Berlin(?:(?:-|, | | \\()${DISTRICT}\\)?)?$`, "u");

/** The address a line is, as a whole, with the label it is joined to: { place, from, label }, or null. */
function addressAt(lines, i) {
  let words = lines[i], label = "", text = words.map((w) => w.text).join(" ");
  const one = inOne(words[0].text);
  if (one && ADDRESS_LABEL.test(one[1].trim())) { label = one[1].trim(); text = text.slice(text.indexOf(":") + 1).trim(); }
  else if (words.length > 1 && ADDRESS_LABEL.test(bare(words[0].text))) {
    label = bare(words[0].text);
    words = words.slice(1).filter((w) => w.text.trim() !== ":");
    text = words.map((w) => w.text).join(" ");
  }
  let how = "one line";
  if (words.length && STREET_LINE.test(text)) {
    const under = lines[i + 1], x = words[0].box[0], h = size(words[0]);
    if (under && under[0].page === words[0].page && Math.abs(under[0].box[0] - x) < h && boxOf(under)[1] - boxOf(words)[3] < h) {
      text = `${text.replace(/,$/, "")}, ${under.map((w) => w.text).join(" ")}`;
      words = [...words, ...under];
      how = "two lines, one under the other";
    }
  }
  // Words that stand apart are two things on one line, so something else is on it.
  if (words.some((word, j) => j && word.box[0] - words[j - 1].box[2] >= size(word))) return null;
  const [, street, number, plz] = ADDRESS.exec(text) ?? [];
  // Of two words the second names the kind of street, else the first may be anybody's: "Büro Amtsweg".
  if (street?.includes(" ") && !STREET_KIND.test(street.split(" ")[1])) return null;
  // Without the district's name, which readInput is not asked about.
  const { address } = street ? readInput(`${street} ${number}, ${plz} Berlin`).place : {};
  // A word readInput leaves out of the street is another word on the line.
  if (!address?.plz || address.street.split(" ").length !== street.split(" ").length) return null;
  return { place: { address, plz: address.plz }, label, from: { page: words[0].page, text, box: boxOf(words), how } };
}

// A Berlin postcode and "Berlin" on one line, read or not.
const PLZ = /(?<![\d.,])1[0-4]\d{3}(?!\d|[.,]\d)/;
const looksLikeAddress = (text) => PLZ.test(text) && /Berlin/i.test(text);
const namesAddress = ({ text }) => ADDRESS_LABEL.test(bare(inOne(text)?.[1] ?? text));

/** Whether the page holds something that may be the flat's address instead of `own`, an address without a label of the
 *  flat: another address anywhere, one more line that looks like an address and is not read, or an address label whose
 *  value is not read. A line with words before its street is no address (a provider's line), so it is passed over in one
 *  case only: it stands below the facts, and `own` stands under the page's title, not in a letterhead over it. */
function doubted(all, own) {
  const read = all.map((_, i) => addressAt(all, i));
  const facts = all.findIndex((line) => line.some(labelOn));
  const title = all.reduce((top, line, i) => (size(line[0]) > size(all[top][0]) ? i : top), 0);
  const underTitle = own.i > title && size(all[title][0]) > size(all[own.i][0]);
  const announced = all.findIndex(announcesOthers);
  return all.some((line, i) => {
    // Under the page's own heading for other flats, an address is theirs unless a label of the flat says otherwise.
    if (announced >= 0 && i >= announced) return Boolean(read[i]) && flatLabelled(read[i]) && key(read[i]) !== key(own);
    if (read[i]) return key(read[i]) !== key(own);
    if (read[i - 1]?.from.how.startsWith("two lines")) return false; // the postcode line of that address
    const text = line.map((w) => w.text).join(" ");
    if (line.some(namesAddress)) return true;
    return looksLikeAddress(text) && !(underTitle && facts >= 0 && i > facts && wordsBefore(line));
  });
}

/** Whether the line is one run of words with more before the house number and postcode than an address has. */
function wordsBefore(line) {
  if (line.some((word, j) => j && word.box[0] - line[j - 1].box[2] >= size(word))) return false;
  const [, street] = /^(.*?) ?\d{1,3}(?: ?[a-z])?,? 1[0-4]\d{3} Berlin$/u.exec(line.map((w) => w.text).join(" ")) ?? [];
  return street?.trim().includes(" ") ?? false;
}

/** The flat's address among the block's: { own }, or { choices } where the page does not settle it. */
function flatAddress(found) {
  const flats = found.filter(flatLabelled);
  const distinct = [...new Map((flats.length ? flats : found).map((a) => [key(a), a])).values()];
  // Without a label: the only one, and above the facts.
  const own = distinct.length === 1 && (flats[0] ?? found.find((a) => a.label || a.above));
  if (own) return { own };
  return distinct.length ? { choices: distinct.map((a) => a.place.address) } : {};
}

const flatLabelled = ({ label }) => label && !BARE_LABEL.test(label);
const key = ({ place: { address: a } }) => `${a.street} ${a.number}${a.suffix} ${a.plz}`;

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
  const found = {}, addresses = [], seen = new Set(), out = { place: {}, flat: {}, from: {}, both: {} };
  const all = linesOf(words), lines = firstBlock(all), block = lines.flat();
  for (const [i, line] of lines.entries()) {
    const address = addressAt(lines, i);
    if (address) addresses.push({ ...address, i, above: !seen.size });
    for (const name of line.map(labelOn)) if (name) seen.add(name);
    const width = pages[line[0].page - 1].width;
    for (const [word, facts, how] of [...pairs(line, block, width), ...tiles(lines, i)]) {
      for (const [key, value] of facts) {
        found[key] ??= new Map();
        if (!found[key].has(value)) found[key].set(value, { page: word.page, text: word.text, box: word.box, how });
      }
    }
  }
  let { own, choices } = flatAddress(addresses);
  // Nothing that raises the doubt is given back.
  if (own && !flatLabelled(own) && doubted(all, own)) own = undefined;
  if (choices) out.both.address = choices;
  if (own) { out.place = own.place; out.from.address = own.from; }
  for (const [key, values] of Object.entries(found)) {
    if (values.size > 1) out.both[key] = [...values.keys()];
    else [[out.flat[key], out.from[key]]] = values;
  }
  return out;
}
