// The words a sheet prints, German and English. A sheet has no fixed layout, so these words say what a thing is.

/** Matches a cell that starts with a label, also "Wohnfläche / Area:". Group 1 is the colon, group 2 what follows. */
const label = (list) => new RegExp(`^(?:${list})(?!\\p{L})(?:\\s*/\\s*(?:${list})(?!\\p{L}))?\\s*(:?)\\s*(.*)$`, "iu");

// "Etagen" and "Geschosse" count the floors of the house: the word has to end where the label ends.
export const LABELS = {
  address: label("Adresse|Anschrift|Address"),
  floor: label("Etage|Lage|Geschoss|Stockwerk|Floor"),
  size: label("Wohnfläche|Living area|Living space|Area"),
  rooms: label("Anzahl Zimmer|Zimmer|Rooms"),
};

const ROOM = [
  "Wohnen", "Wohnzimmer", "Schlafen", "Schlafzimmer", "Kochen", "Küche", "Essen", "Esszimmer", "Kind", "Kinderzimmer",
  "Arbeiten", "Arbeitszimmer", "Flur", "Diele", "Bad", "WC", "Abstellraum", "Balkon", "Terrasse", "Loggia",
  "Living room", "Living", "Bedroom", "Kitchen", "Dining", "Hall", "Bathroom", "Bath", "Storage", "Balcony", "Terrace",
].join("|");

/** A printed room name, alone or with its second language behind a slash. Group 1 is the name. */
export const ROOM_NAME = new RegExp(`^(${ROOM})(?:\\s*/\\s*(?:${ROOM}))?$`, "iu");

/** A cell that names or reaches the letting firm: an address in one block with it is the firm's, not the flat's. */
export const FIRM = /Immobilien|Immo(?!\p{L})|[Vv]erwaltung|Makler|GmbH|Wohnbau|Real Estate|(?<!\p{L})(?:AG|KG|Büro|BÜRO|Tel|Telefon|Fax|Inh)(?!\p{L})|[Ww][Ww][Ww]\.|@/u;
