// The contract of a sheet reading, shared by the reading lanes.
//
// readSheet(image, { ocr, listedSize, signal, onStep }) resolves to
//   { no, flat | null,
//     frames: { flat, table, map, north },
//     rooms: [{ id, names: [], m2, sure, printed? }],
//     roomsComplete: false,   never true: a small room can be missing or merged; sure is for the one room alone
//     facts: { address, floor, size, rooms, heating },  each { value, reading, join, sure, box }
//     map: { along, side, houseAxis } | null,
//     north: { deg, sure } | null }
//
// image is { data, width, height } (RGBA). listedSize is m², or absent. signal is an AbortSignal; an aborted reading rejects.
// onStep(reading) is called with a reading of the shape above, filled as far as it is by then.
// ocr(image, rect) resolves to [{ text, box, confidence }], confidence from 0 to 100. rect is a box; left out, the whole
// image is read. A third argument k asks for a reading at k times the size, for small print; the boxes stay the same. A box is [x0, y0, x1, y1] in pixels of the image, x to the right and y down, also for a read of a rect.
//
// no: null with a flat. Without one the reason, in the words of ui/plan_math.js: "corners", "plan", "slanted", "photo",
//   "size" or "levels".
// flat: what toFlat() in to_flat.js gives: metres from the middle of the drawing, x right, y down. scale is "bar",
//   "dimensions" (printed room sides) or "size". It has no text.
// rooms: the id is that of the room in flat.rooms. names are the printed names, [] with none. m2 is a number.
//   printed: the area that the sheet's table gives for these names, only where it has a row for each. m2 stays the measured one.
// frames: a box each, or null.
// facts: address is a string, "Street 1, 10999 Berlin". floor is a whole number, 0 for the ground floor. size is m² and
//   rooms is a count, both numbers (57.81, 1.5). heating is "included" (in the service charges) or "apart". box is where
//   the fact was read.
// map: the small map as it is drawn on the sheet, whatever north says. null without one.
//   houseAxis: the long side of the smallest box around the drawn house, in degrees clockwise from the top of the image,
//     0 or more and under 180. 90 is a house drawn from left to right, 0 one drawn from bottom to top.
//   along: the middle of the marked flat on that side, from 0 to 1, rising in the direction of houseAxis (at 90: 0 is
//     the left end; at 0: 0 is the bottom end).
//   side: where the flat lies across the house, looking in the direction of houseAxis: "left", "right" or "both" (it
//     reaches from one long wall to the other). At 90 "left" is the upper wall; at 0 it is the left one.
// north.deg: where north points, in degrees clockwise from the top of the image, 0 or more and under 360.
//
// reading: a reading lane says "read", never "sure": one reading is no proof. join is how it was joined: "label" (under
//   its own label) or "line" (whole in one line). The assembly sets "sure" and sure: true when a second, independent
//   witness agrees. A fact that was not read ("not_read") is absent.
// A fact is shown as sure only with sure: true.
// The text of a sheet or PDF never becomes flat.text. Pictures and cut-outs stay in memory.

export const FACTS = Object.freeze(["address", "floor", "size", "rooms", "heating"]);

export const READINGS = Object.freeze(["read", "not_read", "sure"]);

// a: floor unknown. b: floor known, place not sure. c: place known.
export const LEVELS = Object.freeze(["a", "b", "c"]);
