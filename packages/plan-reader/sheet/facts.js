// The printed facts of a sheet, from the words and their boxes alone. A fact is read only when its label and value are
// joined by the words themselves or it stands whole in one line, its value has the form of that fact and it passes a
// plain check. Everything else is not read, with the reason and the values found (candidates). The confidence of the
// engine is no proof. One reading is never sure: the assembly makes a fact sure when a second witness agrees.
import { parts, toLines, union, cell } from "./lines.js";
import { A_ROOM, FIRM, LABELS, STORE, roomNames } from "./words.js";

const UNIT = "(?:m²|m2|m\\?|qm)";
const NUMBER = "(\\d{1,3}(?:[.,]\\d{1,2})?)";
const SIZE = new RegExp(`^(?:ca\\.\\s*)?${NUMBER}\\s*${UNIT}$`, "i");
const SIZE_FIRST = new RegExp(`^(?:ca\\.\\s*)?${NUMBER}\\s*${UNIT}\\s*(Wohnfläche|Wfl\\.?|Fläche|living area|living space)$`, "i");
// on an English plan this may be the living room's own stamp: without a colon it confirms or disputes, never states
const LIVING = /^living (?:area|space)/i;
// these labels also head a room's or a cellar's stamp, so any other words close by put them in doubt
const BARE = /^(?:Fläche|Area|Size)/i;
// "Keller: ja" names a feature of the flat, not the room a value belongs to
const HAS = /^(?:ja|nein|vorhanden|yes|no)$/i;
// a line of a list: a name and its area, as in "Wohnen 18,4 m²"
const LISTED = new RegExp(`\\s${NUMBER}\\s*${UNIT}$`, "i");
const ROOMS = /^(\d{1,2}(?:[.,]\d+)?)$/;
const ROOMS_FIRST = /^(\d{1,2}(?:[.,]\d+)?)(?:\s*(?:Zimmer|Zi\.?|rooms)|-Zimmer-Wohnung)$/i;
// A floor phrase: "4. OG", "4th floor", "EG", or after a floor label the number alone, also "4 von 5". EG only in capitals.
const SIDE = "(?:\\s+(?:links|rechts|[Mm]itte))?";
const PHRASE = `(?:(\\d+)\\s*\\.\\s*(?:OG|Obergeschoss|Etage|Stock)|(\\d+)(?:st|nd|rd|th) [Ff]loor|(EG|[Ee]rdgeschoss|[Gg]round [Ff]loor))${SIDE}`;
const FLOOR = new RegExp(`^(?:${PHRASE}|(\\d{1,2})\\.?(?:\\s*(?:von|of|/)\\s*\\d{1,2})?)$`, "u");
// without a label a floor counts only when nothing but words about the flat stands with it
const ALONE = new RegExp(`^${PHRASE}$`, "u");
const FLAT = /^(?:(?:Wohnung|Whg\.?|WE|Haus|Flat|Apartment)\s*\d{1,4}[a-z]?|\d{1,2}(?:[.,]5)?\s*(?:Zimmer|rooms))$/i;
const TOP = /(?<![\p{L}\d])(?:DG|[Dd]achgeschoss)(?![\p{L}\d])/u;
const HOUSE = "\\d{1,3}(?: ?[a-zA-Z](?!\\p{L}))?";
const CITY = "Berlin(?:[- ]\\p{Lu}[\\p{L}-]+)?(?:, ?(?:Germany|Deutschland))?";
const STREET = new RegExp(`^(\\p{Lu}[\\p{L} .'-]*?) ?(${HOUSE}(?: ?[-/] ?${HOUSE})?)(?: ?[,·|])? ?(\\d{5}) ${CITY}$`, "u");
const TOWN = new RegExp(`^\\d{5} ${CITY}$`, "u");
// only a street part in the form of a street is sure: by its ending, or by how it begins ("Am", "Zur", "Unter den")
const FORM = /(?:\p{L}{2}|\p{L}[ -])(?:straße|strasse|str\.|weg|allee|gasse|platz|damm|ufer|ring|chaussee|pfad|steig|stieg|zeile|promenade|markt)$|^(?:Am|An|Zum|Zur|Unter|Auf|Im|In der|In den|Hinter|Straße (?:der|des|am)) \p{L}/iu;
// a part of a house with its number is no street
const UNIT_LINE = /^Hof(?!\p{L})|(?:stell|park)platz(?!\p{L})|(?<!\p{L})(?:Haus|Vorderhaus|Hinterhaus|Gartenhaus|Quergebäude|Seitenflügel|Gebäude|Bauteil|Eingang|Aufgang|Block|Stand|Wohnung|Whg|WE|Einheit|Objekt|Top|Nr|Stellplatz|Garage|Keller|Etage|Stock|Zimmer|Flat|Apartment|Apt|Unit|Building|Floor)(?!\p{L})/iu;
const ROAD = new RegExp(`^\\p{Lu}[\\p{L} .'-]*?(?:straße|str\\.|weg|allee|gasse|platz|damm|ufer) ?${HOUSE},?$`, "iu");
// what may stand above a floor without a label: only words about the flat
const ABOUT = [FLAT, SIZE, SIZE_FIRST, ROOMS_FIRST, ALONE, STREET, TOWN, ROAD];

const number = (s) => Number(s.replace(",", "."));
const size = (s) => (number(s) >= 5 && number(s) < 1000 ? number(s) : null);
const rooms = (s) => (number(s) >= 1 && number(s) <= 12 && number(s) % 0.5 === 0 ? number(s) : null);
const floor = (m) => {
  if (!m) return null;
  const n = m[3] ? 0 : Number(m[1] ?? m[2] ?? m[4]);
  return n <= 30 ? n : null;
};
const about = (text) => ABOUT.some((re) => re.test(text))
  || [LABELS.address, LABELS.size].some((re) => re.exec(text)?.[2])
  // "Zimmer 1" and "Zi. 3" are rooms: only with its colon is it a count
  || Boolean(LABELS.rooms.exec(text)?.[1] && LABELS.rooms.exec(text)[2]);
const aboutCell = (c) => parts(c).every((p) => about(p.text) || p.text.split(",").every((s) => about(s.trim())));
// the floor in a part such as "Wohnung 17, 3. OG", or undefined: "Fahrradkeller im EG" and "1. bis 4. OG" say none
const unlabelled = (text) => {
  const rest = text.split(",").map((s) => s.trim()).filter((s) => !FLAT.test(s));
  return rest.length === 1 ? ALONE.exec(rest[0]) : null;
};

export function readFacts(words) {
  const lines = toLines(words), cells = lines.flat(), names = [];
  // per fact every value found, null for one that failed its check
  const found = { address: [], floor: [], size: [], rooms: [] };
  // weak: a value that may confirm or dispute but never states the fact; a text is its reason
  // join: "label" when the value came under its label, "line" when it stands whole in one line
  const add = (key, value, box, join, weak = false) => found[key].push({ value, box, join, weak });
  let top = false;
  // floors without a label, judged once the title block is known: the block around an address printed in one line
  const unnamed = [], title = new Set();

  // the cells of a text block: each sits closely under or over another one of it
  const touches = (a, b) => a.box[0] < b.box[2] && a.box[2] > b.box[0]
    && Math.max(a.box[1], b.box[1]) - Math.min(a.box[3], b.box[3]) < 1.2 * Math.min(a.h, b.h);
  const block = (start) => {
    const all = [...start];
    for (const a of all) for (const c of cells) if (!all.includes(c) && touches(a, c)) all.push(c);
    return all;
  };

  // "Fahrradkeller im" over "EG" is one phrase: every cell stacked over a floor must be about the flat
  // each cell is judged once: stacked lines that all touch would otherwise be walked in every order
  const heads = new Map();
  const headed = (low) => {
    if (!heads.has(low)) {
      heads.set(low, cells.some((c) => c !== low && c.box[1] < low.box[1] - 0.5 * low.h && touches(low, c) && (!aboutCell(c) || headed(c))));
    }
    return heads.get(low);
  };
  // a room's own stamp: a room is named beside the value or higher up in its text block. A name with its area in the
  // same row is a list, and "Zimmer:" or "Zimmer" with a number beside it is a count.
  const room = (c, line) => A_ROOM.test(c.text) && !(LABELS.rooms.test(c.text) && ROOMS.test(line[line.indexOf(c) + 1]?.text));
  const stamp = (at, line) => {
    const i = line.indexOf(at);
    if ([line[i - 1], line[i + 1]].some((c) => c && room(c, line) && Math.max(c.box[0] - at.box[2], at.box[0] - c.box[2]) < 4 * at.h)) return true;
    return block([at]).some((c) => {
      const row = lines.find((l) => l.includes(c));
      return c.box[1] < at.box[1] - 0.5 * at.h && room(c, row) && !row.some((v) => SIZE.test(v.text));
    });
  };

  // the label of a table row: a value stands to its right
  const key = (c, row) => Boolean(c && row[row.indexOf(c) + 1])
    && (c.text.endsWith(":") || Object.values(LABELS).some((re) => re.exec(c.text)?.[2] === ""));
  // other words over, under or close beside a size may name a room or a cellar, whatever they are called. A row
  // of a table and a list of rooms with their areas may stand there.
  const foreign = (at, line) => {
    const i = line.indexOf(at);
    if ([line[i - 1], line[i + 1]].some((c) => c && Math.max(c.box[0] - at.box[2], at.box[0] - c.box[2]) < 8 * at.h && !aboutCell(c))) return true;
    return block(key(at, line) ? [at, line[i + 1]] : [at]).some((c) => {
      const row = lines.find((l) => l.includes(c)), floorRow = LABELS.floor.exec(c.text);
      return !aboutCell(c) && !key(c, row) && !key(row[row.indexOf(c) - 1], row) && !(floorRow?.[1] && floorRow[2])
        && !row.some((v) => SIZE.test(v.text) || LISTED.test(v.text));
    });
  };

  // a room or cellar word in a cell, alone, between dots or behind "Raum:"
  const roomy = (c, row) => {
    const next = row[row.indexOf(c) + 1]?.text;
    if (HAS.test(next) || (LABELS.rooms.test(c.text) && ROOMS.test(next))) return false;
    return parts(c).some(({ text }) => {
      const value = text.replace(/^[^:]*:\s*/, "").replace(LISTED, "");
      return !HAS.test(value) && [text, value].some((s) => A_ROOM.test(s) || STORE.test(s));
    });
  };
  // the next cell over (-1) or under (1) one, also across a wider gap than a text block has
  const nextTo = (low, way) => cells.filter((c) => c.box[0] < low.box[2] && c.box[2] > low.box[0]
    && way * (c.box[1] - low.box[1]) > 0.5 * low.h && Math.max(c.box[1], low.box[1]) - Math.min(c.box[3], low.box[3]) < 2.4 * low.h)
    .sort((a, b) => way * (a.box[1] - b.box[1]))[0];
  // does a room or a cellar own this value? Its cell, its row, its text block and the cell over it are asked, under a
  // bare label the whole column over and under it.
  // A list of rooms with their areas may stand by the total, but not by a bare label.
  const owned = (at, value, line, bare) => {
    const near = new Set(block([at, value]));
    for (const way of bare ? [-1, 1] : [-1]) {
      for (const start of [at, value]) for (let c = nextTo(start, way); c; c = bare && nextTo(c, way)) near.add(c);
    }
    near.add(at).add(value);
    return [...near].some((c) => {
      const row = lines.find((l) => l.includes(c)), close = row.filter((o) => Math.max(o.box[0] - c.box[2], c.box[0] - o.box[2]) < 8 * c.h);
      return (bare || c === at || !row.some((v) => SIZE.test(v.text) || LISTED.test(v.text))) && close.some((o) => roomy(o, row));
    });
  };
  // the words that put a size in doubt
  const doubtful = (at, value, line, label) =>
    stamp(at, line) || owned(at, value, line, BARE.test(label)) || (BARE.test(label) && foreign(at, line));

  const address = (at, labelled) => {
    let text = at.text, used = [at];
    const above = (low) => cells.find((c) => c !== low && low.box[1] - c.box[3] < 1.2 * low.h && low.box[1] - c.box[3] > -0.3 * low.h
      && Math.abs(c.box[0] - low.box[0]) < 2 * low.h);
    let lone = false;
    if (TOWN.test(text)) {
      let street = above(at), skipped = false;
      while (street && UNIT_LINE.test(street.text.replace(LABELS.address, "$2"))) [street, skipped] = [above(street), true];
      if (!street) return add("address", null);
      used = [street, at];
      text = `${street.text.replace(LABELS.address, "$2").replace(/,$/, "")}, ${text}`;
      // sure only under its own label, with no line between: otherwise the page has to ask
      labelled ||= LABELS.address.test(street.text);
      lone = !labelled || skipped;
    }
    const m = STREET.exec(text);
    if (m && UNIT_LINE.test(m[1])) return add("address", null);
    if (!m) return /\d{4,} Berlin|Berlin$/.test(text) ? add("address", null) : undefined;
    const around = block(used);
    if ([at, ...around].some((c) => FIRM.some((re) => re.test(c.text)))) return;
    const plz = Number(m[3]), street = FORM.test(m[1]);
    if (used.length === 1 && street && plz >= 10115 && plz <= 14199) around.forEach((c) => title.add(c));
    add("address", plz >= 10115 && plz <= 14199 ? `${m[1]} ${m[2]}, ${m[3]} Berlin` : null, union(used), labelled ? "label" : "line",
      (lone && "two lines, no label") || (!street && "not the form of a street"));
  };

  for (const line of lines) {
    // the cell that a label alone in the cell before it points to
    const taken = new Set();
    line.forEach((whole, i) => {
      if (!taken.has(whole) && !LABELS.address.test(whole.text)) address(whole, false);
      // "3. OG | 2 Zimmer | 52,62 m² | Balkon": one line that gives count and size between bars speaks of the flat
      const said = parts(whole), heading = said.length > 2 && said.some((p) => ROOMS_FIRST.test(p.text)) && said.filter((p) => SIZE.test(p.text)).length === 1;
      const next = line[i + 1], near = next && next.box[0] - whole.box[2] < 20 * whole.h;
      for (const part of said) {
        const { text, box } = part;
        let at = 0;
        for (const name of roomNames(text)) {
          const first = name.split(" ")[0];
          at = part.words.findIndex((w, j) => j >= at && w.text.includes(first));
          names.push({ name, box: cell(part.words.slice(at, at + name.split(" ").length), part.h).box });
        }

        // a cell close behind other words belongs to them, as in "Fahrradkeller:   EG"
        const prev = line[i - 1], after = prev && whole.box[0] - prev.box[2] < 20 * whole.h && !parts(prev).every((p) => FLAT.test(p.text));
        const stated = !after && !headed(whole) && unlabelled(text);
        if (stated) unnamed.push({ value: floor(stated), box, whole, line });
        if (TOP.test(text)) top = true;
        const first = SIZE_FIRST.exec(text), count = ROOMS_FIRST.exec(text);
        if (first) add("size", size(first[1]), box, "label", LIVING.test(first[2]) || doubtful(whole, whole, line, first[2]));
        if (heading && SIZE.test(text)) add("size", size(SIZE.exec(text)[1]), box, "line");
        if (count) add("rooms", rooms(count[1]), box, "line", !heading && (stamp(whole, line) || owned(whole, whole, line, false)));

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
          else if (key === "floor") add(key, floor(FLOOR.exec(rest)), value.box, "label");
          else { const v = (key === "size" ? SIZE : ROOMS).exec(rest); add(key, v ? (key === "size" ? size : rooms)(v[1]) : null, value.box, "label", (!colon && LIVING.test(text)) || (key === "size" ? doubtful(whole, value === part ? whole : value, line, text) : owned(whole, value === part ? whole : value, line, false))); }
        }
      }
    });
  }

  // a line that also says how large the flat is or how many rooms it has
  const measures = (line) => line.some((c) => parts(c).flatMap((p) => p.text.split(",")).some((s) => {
    const t = s.trim();
    return SIZE_FIRST.test(t) || ROOMS_FIRST.test(t) || [LABELS.size, LABELS.rooms].some((re) => re.exec(t)?.[2]);
  }));
  // a floor merely somewhere on the sheet is only asked about: it does not dispute one that is stated
  const stated = found.floor.some((f) => f.value !== null && !f.weak);
  for (const f of unnamed) {
    const sure = measures(f.line) || title.has(f.whole);
    if (sure || !stated) add("floor", f.value, f.box, "line", !sure && "not beside size or rooms, not in the title");
  }

  const facts = {}, notRead = {}, candidates = {};
  for (const [key, all] of Object.entries(found)) {
    const read = all.filter((f) => f.value !== null), values = new Set(read.map((f) => f.value)), good = read.filter((f) => !f.weak);
    if (key === "floor" && top) notRead.floor = values.size ? "DG and a floor number are both printed" : "DG, the top floor, without a number";
    else if (values.size === 1 && good.length) {
      // printed both ways, the label is the better join
      const { value, join, box } = good.find((f) => f.join === "label") ?? good[0];
      facts[key] = { value, reading: "read", join, sure: false, box };
    }
    else notRead[key] = values.size > 1 ? "two different values are printed"
      : read.find((f) => typeof f.weak === "string")?.weak ?? (all.length ? "what is printed did not pass the check" : "not found on the sheet");
    if (!facts[key] && values.size) candidates[key] = [...values];
  }
  return { facts, names, notRead, candidates };
}
