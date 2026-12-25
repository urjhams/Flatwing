// Finds a Berlin street from imperfect typing, in the browser, against the list baked from the city's register
// (data/baked/streets.json, scripts/bake_streets.mjs). No dependency, no network.

const squeeze = (text) => text.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[\s.\-–]+/g, "");
const lower = (text) => text.normalize("NFC").toLowerCase().trim();
/** "Str.", "Str" and "Strasse" are "Straße"; ß is ss; ä, ö, ü are ae, oe, ue; spaces, hyphens and dots are dropped. */
export const normalise = (text) => squeeze(lower(text).replace(/str(?:\.|(?!\p{L}))/gu, "strasse"));
// The second spelling: the umlaut without its dots. Applied to both sides, so "Kopenicker" meets "Köpenicker".
const bare = (key) => key.replace(/([aou])e/g, "$1");

/** A typed text as {street, number, suffix, rest}. `rest` is what follows a comma or starts with a postcode. */
export function split(text) {
  const [head, ...tail] = text.trim().split(/,|\s+(?=1[0-4]\d{3}\b)/);
  const line = head.trim().replace(/\s+nr\.?\s*(?=\d)/i, " ").replace(/(\d\s?[a-z]?)\s?[-–\/]\s?\d{1,4}\s?[a-z]?$/i, "$1");
  // The street may end in a digit only before a space: "Straße 160 4".
  const m = /^(.*?(?:[^\d\s]|\d(?=\s)))\s*(\d{1,4})\s?([a-z])?$/i.exec(line);
  return { street: m ? m[1] : line, number: m ? +m[2] : null, suffix: m?.[3]?.toUpperCase() ?? "", rest: tail.join(" ").trim() };
}

/** The baked file as one entry per street, with the keys the search compares. */
export function readList({ districts, streets }) {
  return streets.map(([name, id, at, postcodes]) => {
    const words = name.split(/[\s\-–]+/);
    const key = normalise(name);
    const later = words.slice(1).map((_, i) => normalise(words.slice(i + 1).join(" ")));
    return { name, id, districts: at.map((i) => districts[i]), postcodes: postcodes.map(String), lower: lower(name), key, loose: bare(key), later: [...later, ...later.map(bare)] };
  });
}

// Damerau distance (a swap counts once) from `a` to all of `b` and to the nearest start of `b`, as far as `max`.
function edits(a, b, max) {
  let before = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      next.push(d);
      if (d < least) least = d;
    }
    if (least > max) return [Infinity, Infinity];
    before = row;
    row = next;
  }
  return [row[b.length], Math.min(...row)];
}

/** The name, or one of its words, begins with the first two letters of what is typed. */
export function sharesStart(text, name) {
  const two = bare(normalise(split(text).street)).slice(0, 2);
  const words = name.split(/[\s\-–]+/);
  return words.some((_, i) => bare(normalise(words.slice(i).join(" "))).startsWith(two));
}

const HOW = ["exact", "exact", "exact", "start", "word", "near", "near"];

/**
 * Up to `limit` streets for what is typed, best first: the name itself, then names that start so, then a later word that
 * starts so, then names at most two slips away. `list` comes from readList. Each is {name, id, districts, postcodes,
 * how, distance, fits, house}: `fits` when a typed district or postcode is the street's, `house` as typed, or null.
 */
export function suggest(text, list, limit = 8) {
  const typed = split(text);
  // "Straße 160" is a name, not house 160 of "Straße".
  const whole = text.trim();
  const isName = typed.number !== null && list.some((s) => s.key === normalise(whole));
  const street = isName ? whole : typed.street;
  const house = isName || typed.number === null ? null : { number: typed.number, suffix: typed.suffix };
  const key = normalise(street);
  if (key.length < 2) return [];
  const asTyped = squeeze(lower(street)); // "Ostr" on the way to "Ostrower" is no "Ostraße"
  const spelled = lower(street);
  const loose = bare(key);
  const starts = [...new Set([key, loose, asTyped, bare(asTyped)])];
  const rest = typed.rest && normalise(typed.rest);
  const fits = (s) => !!rest && (s.postcodes.some((p) => rest.includes(p)) || s.districts.some((d) => rest.includes(normalise(d))));
  const found = [];
  const take = (s, rank, distance = 0) => found.push({ s, rank, distance, fits: fits(s) });
  const others = [];
  for (const s of list) {
    if (s.lower === spelled) take(s, 0);
    else if (s.key === key) take(s, 1);
    else if (s.loose === loose) take(s, 2);
    else if (starts.some((q) => s.key.startsWith(q) || s.loose.startsWith(q))) take(s, 3);
    else if (s.later.some((word) => starts.some((q) => word.startsWith(q)))) take(s, 4);
    else others.push(s);
  }
  // Short texts are near to too much: no slip under 4 letters, one under 6.
  const max = loose.length < 4 ? 0 : loose.length < 6 ? 1 : 2;
  if (max && found.length < limit) {
    const begun = [];
    for (const s of others) {
      if (s.loose.length < loose.length - max) continue;
      const [full, start] = edits(loose, s.loose.slice(0, loose.length + max + 1), max);
      // The cut keeps the work small; a longer name is never `max` near as a whole.
      if (full <= max && s.loose.length <= loose.length + max) take(s, 5, full);
      else if (start <= max) begun.push([s, start]);
    }
    // A slip in a name still being typed: offered only when nothing else is.
    if (!found.length) for (const [s, start] of begun) take(s, 6, start);
  }
  // Exact ones: the typed district or postcode decides before the spelling does.
  const tier = (x) => (x.rank < 3 ? 0 : x.rank);
  found.sort((a, b) => tier(a) - tier(b) || b.fits - a.fits || a.rank - b.rank || a.distance - b.distance || a.s.name.length - b.s.name.length || a.s.name.localeCompare(b.s.name, "de") || a.s.id.localeCompare(b.s.id));
  return found.slice(0, limit).map(({ s, rank, distance, fits }) => ({ name: s.name, id: s.id, districts: s.districts, postcodes: s.postcodes, how: HOW[rank], distance, fits, house }));
}
