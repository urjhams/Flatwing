// The printed facts of a sheet, from the words and their boxes alone. A fact is sure only when its label and value are
// joined by the words themselves, its value has the form of that fact and it passes a plain check. Everything else is
// not read, with the reason. The confidence of the engine is no proof. The floor against the house and the size against
// the measured rooms are checked elsewhere.
import { parts, toLines, union, cell } from "./lines.js";
import { FIRM, LABELS, ROOM_NAME } from "./words.js";

const UNIT = "(?:m²|m2|m\\?|qm)";
const NUMBER = "(\\d{1,3}(?:[.,]\\d{1,2})?)";
const SIZE = new RegExp(`^(?:ca\\.\\s*)?${NUMBER}\\s*${UNIT}$`, "i");
const SIZE_FIRST = new RegExp(`^(?:ca\\.\\s*)?${NUMBER}\\s*${UNIT}\\s*(?:Wohnfläche|living area|living space)$`, "i");
const ROOMS = /^(\d{1,2}(?:[.,]\d+)?)$/;
const ROOMS_FIRST = /^(\d{1,2}(?:[.,]\d+)?)(?:\s*(?:Zimmer|rooms)|-Zimmer-Wohnung)$/i;
const FLOOR = /^(\d{1,2})\.?(?:\s*(?:von|of|\/)\s*\d{1,2})?$/;
// floor words that say it by themselves, wherever they stand. EG and DG only in capitals.
const FLOORS = [
  /(?<![\p{L}\d.,])(\d+)\s*\.\s*(?:OG|Obergeschoss|Etage|Stock)(?!\p{L})/gu,
  /(?<![\p{L}\d.,])(\d+)(?:st|nd|rd|th) [Ff]loor(?!\p{L})/gu,
];
const GROUND = /(?<![\p{L}\d])(?:EG|[Ee]rdgeschoss|[Gg]round [Ff]loor)(?![\p{L}\d])/u;
const TOP = /(?<![\p{L}\d])(?:DG|[Dd]achgeschoss)(?![\p{L}\d])/u;
const STREET = /^(\p{Lu}[\p{L} .'-]*?) ?(\d{1,3}(?: ?[a-z](?!\p{L}))?)(?: ?[,·|])? ?(\d{5}) Berlin$/u;
const TOWN = /^\d{5} Berlin$/;

const number = (s) => Number(s.replace(",", "."));
const size = (s) => (number(s) >= 5 && number(s) < 1000 ? number(s) : null);
const rooms = (s) => (number(s) >= 1 && number(s) <= 12 && number(s) % 0.5 === 0 ? number(s) : null);
const floor = (s) => (Number(s) <= 30 ? Number(s) : null);

export function readFacts(words) {
  const lines = toLines(words), cells = lines.flat(), names = [];
  // per fact every value found, null for one that failed its check
  const found = { address: [], floor: [], size: [], rooms: [] };
  const add = (key, value, box, labelled = false) => found[key].push({ value, box, labelled });
  let top = false;

  const address = (at, labelled) => {
    let text = at.text, used = [at];
    const above = (low) => cells.find((c) => c !== low && low.box[1] - c.box[3] < 1.2 * low.h && low.box[1] - c.box[3] > -0.3 * low.h
      && Math.abs(c.box[0] - low.box[0]) < 2 * low.h);
    if (TOWN.test(text)) {
      const street = above(at);
      if (!street) return add("address", null);
      used = [street, at];
      text = `${street.text.replace(LABELS.address, "$2").replace(/,$/, "")}, ${text}`;
      labelled ||= LABELS.address.test(street.text);
    }
    const m = STREET.exec(text);
    if (!m) return /\d{4,} Berlin|Berlin$/.test(text) ? add("address", null) : undefined;
    const firm = above(used[0]);
    if (firm && FIRM.test(firm.text)) return;
    const plz = Number(m[3]);
    add("address", plz >= 10115 && plz <= 14199 ? `${m[1]} ${m[2]}, ${m[3]} Berlin` : null, union(used), labelled);
  };

  for (const line of lines) {
    // the cell that a label alone in the cell before it points to
    const taken = new Set();
    line.forEach((whole, i) => {
      if (!taken.has(whole) && !LABELS.address.test(whole.text)) address(whole, false);
      const next = line[i + 1], near = next && next.box[0] - whole.box[2] < 20 * whole.h;
      for (const part of parts(whole)) {
        const { text, box } = part;
        const name = ROOM_NAME.exec(text)?.[1];
        if (name) names.push({ name, box: cell(part.words.slice(0, name.split(" ").length), part.h).box });

        for (const re of FLOORS) for (const m of text.matchAll(re)) add("floor", floor(m[1]), box);
        if (GROUND.test(text)) add("floor", 0, box);
        if (TOP.test(text)) top = true;
        const first = SIZE_FIRST.exec(text), count = ROOMS_FIRST.exec(text);
        if (first) add("size", size(first[1]), box);
        if (count) add("rooms", rooms(count[1]), box);

        for (const [key, re] of Object.entries(LABELS)) {
          const m = re.exec(text);
          if (!m) continue;
          let [, colon, rest] = m, value = part;
          if (!rest) {
            if (!near) { add(key, null); continue; }
            value = next;
            rest = next.text;
            taken.add(next);
          } else if (key === "rooms" && !colon) continue; // "Zimmer 1" is a room with a number, not a count
          if (key === "address") address(rest === value.text ? value : { ...value, text: rest }, true);
          else if (key === "floor") { const f = FLOOR.exec(rest); add(key, f ? floor(f[1]) : null, value.box); }
          else { const v = (key === "size" ? SIZE : ROOMS).exec(rest); add(key, v ? (key === "size" ? size : rooms)(v[1]) : null, value.box); }
        }
      }
    });
  }

  const facts = {}, notRead = {};
  for (const [key, all] of Object.entries(found)) {
    let good = all.filter((f) => f.value !== null);
    if (good.some((f) => f.labelled)) good = good.filter((f) => f.labelled);
    const values = new Set(good.map((f) => f.value));
    if (key === "floor" && top) notRead.floor = values.size ? "DG and a floor number are both printed" : "DG, the top floor, without a number";
    else if (values.size === 1) facts[key] = { value: good[0].value, sure: true, box: good[0].box };
    else notRead[key] = values.size ? "two different values are printed" : all.length ? "what is printed did not pass the check" : "not found on the sheet";
  }
  return { facts, names, notRead };
}
