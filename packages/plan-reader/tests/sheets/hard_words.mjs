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
