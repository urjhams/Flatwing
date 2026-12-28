// The contract of a sheet reading, shared by the reading lanes.
//
// readSheet(image, { ocr, listedSize, signal, onStep }) resolves to
//   { no, flat | null,
//     frames: { flat, table, map, north },
//     rooms: [{ id, names: [], m2, sure }],
//     facts: { address, floor, size, rooms, heating },  each { value, sure, box }
//     map: { along, side, houseAxis } | null,
//     north: { deg, sure } | null }
//
// ocr(image, rect) resolves to [{ text, box, confidence }]. A box is [x0, y0, x1, y1] in pixels.
// A fact is shown as sure only with sure: true. A fact that was not read is absent.
// The text of a sheet or PDF never becomes flat.text. Pictures and cut-outs stay in memory.

export const FACTS = Object.freeze(["address", "floor", "size", "rooms", "heating"]);

// a: floor unknown. b: floor known, place not sure. c: place known.
export const LEVELS = Object.freeze(["a", "b", "c"]);
