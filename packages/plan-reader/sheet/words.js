// The words a sheet prints, German and English. A sheet has no fixed layout, so these words say what a thing is.

/** Matches a cell that starts with a label, also "Wohnfläche / Area:". Group 1 is the colon, group 2 what follows. */
const label = (list) => new RegExp(`^(?:${list})(?!\\p{L})(?:\\s*/\\s*(?:${list})(?!\\p{L}))?\\s*(:?)\\s*(.*)$`, "iu");

// "Etagen" and "Geschosse" count the floors of the house: the word has to end where the label ends.
export const LABELS = {
  address: label("Adresse|Anschrift|Address"),
  floor: label("Etage|Lage|Geschoss|Stockwerk|Floor"),
  size: label("Wohnfläche|Wfl\\.?|Fläche|Living area|Living space|Area|Size"),
  rooms: label("Anzahl Zimmer|Zimmer|Zi\\.?|Rooms"),
};

const GERMAN = [
  "Wohnen", "Wohnzimmer", "Schlafen", "Schlafzimmer", "Kochen", "Küche", "Essen", "Esszimmer", "Kind", "Kinderzimmer",
  "Arbeiten", "Arbeitszimmer", "Flur", "Diele", "Bad", "WC", "Abstellraum", "Balkon", "Terrasse", "Loggia",
];
const ENGLISH = ["Living room", "Living", "Bedroom", "Kitchen", "Dining", "Hall", "Bathroom", "Bath", "Storage", "Balcony", "Terrace"];
const ROOM = [...GERMAN, ...ENGLISH].join("|");

/** Printed room names with slashes between them, with or without an area behind. Group 1 is the names. */
const NAMED = new RegExp(`^((?:${ROOM})(?:\\s*/\\s*(?:${ROOM}))*)(?:\\s+(?:ca\\.\\s*)?\\d{1,3}(?:[.,]\\d{1,2})?\\s*(?:m²|m2|m\\?|qm))?$`, "iu");
const isEnglish = (name) => ENGLISH.some((e) => e.toLowerCase() === name.toLowerCase());

// any cell that names one room, also numbered or not on the list: "Bedroom 1", "Gästezimmer", "Master bedroom"
const ONE = `(?:\\p{L}+[\\s-]+)?(?:${ROOM}|\\p{L}*zimmer|\\p{L}*room|Ankleide|Kammer|Gäste)(?:\\s*\\d{1,2})?`;
export const A_ROOM = new RegExp(`^${ONE}(?:\\s*/\\s*${ONE})*\\s*:?$`, "iu");

/** The names of a printed room. A German name's second language behind the slash is left out. */
export function roomNames(text) {
  const all = NAMED.exec(text)?.[1].split("/").map((s) => s.trim()) ?? [];
  return all.filter((name, i) => i === 0 || isEnglish(all[0]) || !isEnglish(name));
}

/** A cell that names or reaches the letting firm: an address in one block with it is the firm's, not the flat's. */
// Firm words in any case, as letterheads are often set in capitals. AG and KG only as whole capital words.
export const FIRM = [
  /Immobilien|Immo(?!\p{L})|Verwaltung|Makler|GmbH|Wohnbau|Real Estate|(?<!\p{L})(?:Büro|Tel|Telefon|Fax|Inh)(?!\p{L})|www\.|@/iu,
  /(?<!\p{L})(?:AG|KG)(?!\p{L})/u,
];
