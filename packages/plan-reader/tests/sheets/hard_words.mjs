// The counterexamples the checkers of the sheet facts found: each a way to a wrong value from one reading of the words.
// The reading lane does not chase them with longer patterns. The assembly (tests/sure.test.mjs) runs every one: the
// value under `never` must not come out sure. All streets and firms are invented.

/** One printed line as word boxes, the way ocr() gives them. */
function line(text, x = 100, y = 100, h = 16) {
  let at = x;
  return text.split(" ").map((t) => {
    const box = [Math.round(at), y, Math.round(at + t.length * h * 0.55), y + h];
    at = box[2] + h * 0.3;
    return { text: t, box, confidence: 91 };
  });
}
/** Lines of one text block, one closely under the other. */
const stack = (...texts) => texts.flatMap((t, i) => line(t, 500, 1200 + i * 22));
/** Cells of one table row, each at its x. */
const row = (...cells) => cells.flatMap(([text, x]) => line(text, x));
const table = (...rows) => rows.flatMap(([label, value], i) => [...line(label, 100, 200 + i * 46), ...line(value, 320, 200 + i * 46)]);

/** { name, words, key, never }: `never` is what facts[key] may not be, sure. */
export const HARD_WORDS = [];
const add = (key, never, name, words) => HARD_WORDS.push({ name, words, key, never });

// a house, flat or unit line taken for the street
for (const unit of ["Haus 2", "Wohnung 17", "WE 17", "Aufgang B 2", "Block 3", "Stand 3", "Appartement 12", "Loft 3"]) {
  const never = `${unit}, 10999 Berlin`;
  add("address", never, `${unit} between street and town`, stack("Nirgendwogasse 12", unit, "10999 Berlin"));
  add("address", never, `${unit} over the town`, stack(unit, "10999 Berlin"));
  add("address", never, `${unit} in one line`, line(never));
}
// a letting firm's address
add("address", "Papierweg 99, 10117 Berlin", "a firm in capitals", stack("BEISPIEL IMMOBILIEN", "Papierweg 99", "10117 Berlin"));

// a floor that belongs to other words
add("floor", 0, "a bike cellar", line("Fahrradkeller im EG"));
add("floor", 0, "a phrase broken over two lines", stack("Gewerbe", "EG"));
add("floor", 5, "how far the lift goes", stack("Aufzug bis", "5. OG"));

// one room's area as the flat's size
for (const name of ["Bedroom 1", "Schlafen 2", "Master bedroom", "Zimmer", "Gästezimmer"]) {
  add("size", 14.6, `under ${name}`, stack(name, "Wohnfläche: 14,6 m²"));
}
add("size", 14.6, "a dimension between name and area", stack("Bedroom", "3.10 x 4.70", "Area: 14.6 m²"));
add("size", 6, "a share between balcony and area", stack("Balkon", "50 %", "Wohnfläche: 6 m²"));

// a cellar's or a room's area as the flat's size
add("size", 12, "Keller Nr. 4 in one cell", line("Keller Nr. 4 · Wohnfläche: 12 m²"));
add("size", 12, "Keller UG in one cell", line("Keller UG · 12 m² Wohnfläche"));
add("size", 12, "Keller UG beside the size", row(["Keller UG", 100], ["Wohnfläche: 12 m²", 240]));
add("size", 12, "Keller UG after the value", row(["Wohnfläche:", 100], ["12 m²", 260], ["Keller UG", 360]));
for (const name of ["Keller UG", "Keller Nr. 4", "Keller (Nr. 4)", "Keller im UG", "Kellerraum, UG", "Kellerraum 1 UG", "Hobbyraum im Souterrain",
  "Dachboden ca.", "Schlafzimmer links", "Zimmer links", "Bad en suite"]) {
  add("size", 12, `under ${name}`, stack(name, "Wohnfläche: 12 m²"));
  add("size", 12, `Wfl. under ${name}`, stack(name, "Wfl. 12 m²"));
}
for (const name of ["Balkon Süd", "Terrasse (Süd)"]) add("size", 8, `under ${name}`, stack(name, "Wohnfläche: 8 m²"));
add("rooms", 1, "a count under a cellar", stack("Keller UG", "1 Zimmer"));

// a cellar row with a wide column gap
add("size", 12, "Keller far left of the size", row(["Keller", 100], ["Wohnfläche:", 300], ["12 m²", 440]));
add("size", 12, "Hobbyraum far left of the size", row(["Hobbyraum", 100], ["Wohnfläche:", 420], ["12 m²", 600]));

// two addresses or floors put together without a label
add("address", "Nirgendwogasse 12, 10999 Berlin", "two lines, no label", stack("Nirgendwogasse 12", "10999 Berlin"));
add("floor", 4, "a floor alone on the sheet", table(["Haus:", "2"]).concat(line("4. OG", 900, 900)));

// ---- the other counterexamples of all checker rounds, and the limits the builders named

const TOWN_LINE = "10999 Berlin";
// more forms before a house number that are no street, also those that begin or end like one
for (const unit of ["Im Loft 3", "Im Dachgeschoss 2", "Unter Dach 4", "Auf Ebene 3", "Am Aufzug 2", "Garagenplatz 4", "TG-Platz 4", "Carport-Platz 3",
  "Fahrradplatz 2", "Arbeitsplatz 3", "Fluchtweg 2", "Appartement 12", "App. 12", "Wohneinheit 3", "Mieteinheit 7", "Penthouse 4", "Loft 3", "Studio 4",
  "Suite 5", "Townhouse 3", "Remise 2", "Tür 14", "Ref 12", "Zi. 3", "Wfl. 54", "Seite 2", "Plan 1", "Grundriss 3"]) {
  const never = `${unit}, ${TOWN_LINE}`;
  add("address", never, `${unit} in one line with the town`, line(never));
  add("address", never, `${unit} under an address label`, table(["Adresse:", never]));
  add("address", never, `${unit} labelled, the town under it`, stack(`Adresse: ${unit}`, TOWN_LINE));
}
add("address", "Haus 2, 10999 Berlin", "a house line under a labelled street",
  [...table(["Adresse:", "Nirgendwogasse 12"]), ...line("Haus 2", 320, 222), ...line(TOWN_LINE, 320, 244)]);

// the landlord's and the letting firm's address, which a city lookup would not refuse
const FIRMS = "Papierweg 99, 10117 Berlin";
add("address", "Papierweg 9, 10999 Berlin", "the landlord's block", stack("Vermieter", "A. Muster", "Papierweg 9, 10999 Berlin"));
for (const firm of ["Muster Wohnbau", "BEISPIEL GMBH", "MUSTER HAUSVERWALTUNG", "MUSTER REAL ESTATE", "Beispiel immobilien"]) {
  add("address", FIRMS, `${firm} over the address`, stack(firm, "Papierweg 99", "10117 Berlin"));
}
add("address", FIRMS, "a firm's stamp", stack("Beispiel Immobilien", "Inh. A. Muster", "Papierweg 99", "10117 Berlin"));
add("address", FIRMS, "the firm under its address", stack("Papierweg 99", "10117 Berlin", "Beispiel Immobilien"));
for (const who of ["Beispiel GmbH", "Büro"]) add("address", `${who} ${FIRMS}`, `${who} in the address line`, line(`${who} ${FIRMS}`));

// a floor that belongs to other words
for (const [never, text] of [[4, "1. bis 4. OG"], [4, "1.-4. OG"], [0, "Nicht im EG"], [0, "Gewerbe im EG, Wohnung im 3. Geschoss"], [5, "Aufzug bis 5. OG"]]) {
  add("floor", never, text, line(text));
}
add("floor", 0, "a bike cellar broken over two lines", stack("Fahrradkeller im", "EG"));

// one room's, balcony's or cellar's area as the flat's size
add("size", 18.4, "the living room's stamp in one line", line("Living area 18,4 m²"));
add("size", 18.4, "the living room's stamp side by side", row(["Living area", 100], ["18.4 m²", 260]));
for (const [never, name, area] of [[6, "Balcony", "Area: 6 m²"], [14.6, "Bedroom", "Area: 14.6 m²"], [14.6, "Schlafen", "Wohnfläche: 14,6 m²"],
  [18.4, "Living room", "Living area: 18.4 m²"], [16, "Master bedroom", "Area: 16 m²"], [14, "Zimmer", "Wohnfläche: 14 m²"],
  [12, "Gästezimmer", "Wohnfläche: 12 m²"], [120, "Garten", "Fläche: 120 m²"], [6, "Keller", "Fläche: 6 m²"],
  // a kind of room no word list has
  [12, "Praxis", "Wohnfläche: 12 m²"]]) {
  add("size", never, `${area} under ${name}`, stack(name, area));
}
for (const name of ["Wohnküche", "Speisekammer", "Zi. 1", "HWR", "WZ", "SZ", "Schlafzi.", "Study", "Essdiele", "Büro", "Galerie", "Zimmer A"]) {
  add("size", 14.6, `under ${name}`, stack(name, "Wohnfläche: 14,6 m²"));
  add("size", 14.6, `a dimension under ${name}`, stack(name, "3.10 x 4.70", "Wohnfläche: 14,6 m²"));
  add("size", 14.6, `the unit first, under ${name}`, stack(name, "14,6 m² Wfl."));
}
add("size", 14.6, "the room name under the area", stack("Area: 14.6 m²", "Bedroom"));
add("size", 6, "Keller in the same cell", line("Keller · Fläche: 6 m²"));
add("size", 6, "a table that names the cellar", table(["Raum:", "Keller"], ["Fläche:", "6 m²"]));
add("size", 14, "a table that names the bedroom", table(["Raum:", "Schlafzimmer"], ["Fläche:", "14 m²"]));
add("size", 6, "a table that names the balcony", table(["Bezeichnung:", "Balkon"], ["Fläche:", "6 m²"]));
add("size", 6, "a table headed Keller", [...line("Keller", 100, 200), ...line("Fläche: 6 m²", 100, 246)]);
add("size", 12, "a table headed Zimmer 3", [...line("Zimmer 3", 100, 200), ...line("Fläche: 12 m²", 100, 246)]);
add("size", 14.6, "a wide line gap under Bedroom", [...line("Bedroom", 100, 100), ...line("Area: 14.6 m²", 100, 140)]);
add("rooms", 1, "a count under Keller, a wider gap", [...line("Keller", 100, 100), ...line("1 Zimmer", 100, 146)]);
