// The scale of a sheet and the plain checks: the second witnesses of a reading. Pure functions of plain data. A check says
// "agrees", "differs" or "cannot be checked" with its figures and a short reason. It marks nothing sure, the assembly does.

// How far apart two printed dimensions may put the pixels to the metre. A room box is off by a few pixels, about 1 % on a
// short side, and the smallest misread seen (2.50 for 2.60) is 4 % off.
export const DIMENSION_TOLERANCE = 0.02;
// How far the printed size may lie outside the measured range. On the drawn sheets with a bar where the reader finds the
// right rooms, today's measuring is off by up to 2.2 %; the rest is room for wall thickness and rounding on real sheets.
export const SIZE_TOLERANCE = 0.04;

// The word may end a compound: Dachterrasse, Südbalkon.
const OUTDOOR = /^\S*?(balkon|loggia|terrasse|freisitz|balcony|terrace)\b/i;
const LIVING = /^(wohnen|wohnbereich|wohnzimmer|wohnraum|schlafen|schlafzimmer|kind|kinderzimmer|zimmer|arbeiten|arbeitszimmer|gästezimmer|esszimmer|living|bedroom|study|office|dining room|room)\b/i;
const OTHER = /^(küche|kueche|kochen|kitchen|bad|badezimmer|wc|gäste-?wc|bath|bathroom|flur|diele|hall|abstellraum|abstellkammer|abstell|storage)\b/i;
// "Kochen-Wohnen", "Küche | Wohnen" and "Kochen und Wohnen" join two uses too. These pairs are one room and stay whole.
const ONE_ROOM = /(?:gäste[\s-]*(?=wc|bad))|\b(bad|bath|storage|abstell)[\s-]+(?:zimmer|raum|room)\b/gi;
const wordsOf = (part) => part.replace(ONE_ROOM, "$1").split(/[\s|–-]+/).filter((w) => w && !/^(und|mit|\d+)$/i.test(w));
const DIMENSION = /^(\d{1,2}[.,]\d{2})( ?m)?$/;
// The OCR mostly reads "m²" as "m?", also as "m", "m*" or "mz". A plain metre split from its number looks the same as "m",
// so that number is dropped too: not read is acceptable, wrong is not.
const AREA_UNIT = /^(m(z|[^a-zäöü].*)?|qm)$/i;

// "Kochen/Wohnen" is one word on a sheet and names two uses.
const partsOf = (r) => r.names.flatMap((n) => n.split(/[\/,&+]/)).map((p) => p.trim()).filter(Boolean);
const outdoorRoom = (r) => partsOf(r).length > 0 && partsOf(r).every((p) => OUTDOOR.test(p));
/** true: a living room or bedroom. false: every part is another room. null: unknown. */
const livingRoom = (r) => {
  const parts = partsOf(r);
  if (parts.some((p) => wordsOf(p).some((w) => LIVING.test(w)))) return true;
  const other = (p) => OUTDOOR.test(p) || wordsOf(p).every((w) => OTHER.test(w) || OUTDOOR.test(w));
  return parts.length && parts.every(other) ? false : null;
};
const sum = (list, f) => list.reduce((a, v) => a + f(v), 0);
const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const holds = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
/** "14,57" with "m²" right after it on the same line is an area, no side of a room. */
const hasUnit = ({ box }, words) => words.some((u) => {
  const [x, y] = middle(u.box);
  return AREA_UNIT.test(u.text) && y >= box[1] && y <= box[3] && x > box[2] && u.box[0] - box[2] < 2 * (box[3] - box[1]);
});

/** The printed room sides, each with the pixels to the metre it stands for. One side of one room counts once. */
function dimensions(words, rooms) {
  const out = new Map();
  for (const word of words) {
    const m = DIMENSION.exec(word.text.trim()), metres = m && Number(m[1].replace(",", "."));
    if (!metres || hasUnit(word, words)) continue;
    const at = middle(word.box), room = rooms.findIndex((r) => r.boxes.some((b) => holds(b, at)));
    if (room < 0) continue;
    const upright = word.box[3] - word.box[1] > word.box[2] - word.box[0], a = upright ? 1 : 0;
    const boxes = rooms[room].boxes, side = Math.max(...boxes.map((b) => b[a + 2])) - Math.min(...boxes.map((b) => b[a]));
    out.set(`${room} ${a} ${metres}`, { metres, ppm: side / metres });
  }
  return [...out.values()].sort((a, b) => a.ppm - b.ppm);
}

/** The largest set of dimensions that agree, two at least. Two sets of the same size are a tie, and a tie is no scale. */
function agreeing(found) {
  const sets = found.map((low) => found.filter((d) => d.ppm >= low.ppm && d.ppm / low.ppm - 1 <= DIMENSION_TOLERANCE));
  const best = sets.reduce((a, s) => (s.length > a.length ? s : a), []);
  const tie = sets.some((s) => s.length === best.length && !s.some((d) => best.includes(d)));
  return best.length > 1 && !tie ? best : null;
}

/** The pixels to the metre: the scale bar first, then printed dimensions that agree with each other, the listed size last. */
export function scaleOf({ bar, words, rooms, size }) {
  const px = sum(rooms.filter((r) => !outdoorRoom(r)), (r) => sum(r.boxes, ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0)));
  // As in toFlat(): a bar that puts the rooms far from the listed size was no bar.
  const m2 = bar && px / bar.stepPx ** 2;
  if (bar && !(size && px && (m2 < size * 0.45 || m2 > size * 1.6)))
    return { from: "bar", ppm: bar.stepPx, checksSize: true, dropped: [], reason: "from the scale bar" };
  const found = dimensions(words, rooms), best = agreeing(found);
  const dropped = found.filter((d) => !best?.includes(d)).map((d) => d.metres);
  if (best) return { from: "dimensions", ppm: sum(best, (d) => d.ppm) / best.length, checksSize: true, dropped, reason: "from printed dimensions that agree" };
  const candidate = found.length === 1 ? found[0].ppm : null;
  if (size && px) return { from: "size", ppm: Math.sqrt(px / size), checksSize: false, candidate, dropped, reason: "from the listed size, so it cannot check that size" };
  return { from: null, ppm: null, checksSize: false, candidate, dropped, reason: "no scale bar, no agreeing dimensions, no listed size" };
}

const witness = (verdict, reason, figures) => ({ verdict, reason, ...figures });
const CANNOT = "cannot be checked";

/** The printed size against the measured rooms. Balcony and terrace count a quarter, at most a half (WoFlV § 4). */
export function checkSize({ size, rooms, outdoor = 0, from }) {
  if (!(size > 0)) return witness(CANNOT, "no printed size", { printed: size });
  if (from !== "bar" && from !== "dimensions") return witness(CANNOT, "the rooms have no scale of their own", { printed: size });
  const indoor = sum(rooms.filter((r) => !outdoorRoom(r)), (r) => r.m2);
  if (!indoor) return witness(CANNOT, "no rooms measured", { printed: size });
  const out = outdoor + sum(rooms.filter(outdoorRoom), (r) => r.m2);
  const low = indoor + out / 4, high = indoor + out / 2;
  const fits = size >= low * (1 - SIZE_TOLERANCE) && size <= high * (1 + SIZE_TOLERANCE);
  const figures = { printed: size, low, high, included: Math.min(out, Math.max(0, size - indoor)) };
  return witness(fits ? "agrees" : "differs", fits ? "the measured rooms give this size" : "far from the measured rooms", figures);
}

/** The printed count of rooms against the living rooms and bedrooms found, told apart by their names. */
export function checkRooms({ count, rooms }) {
  if (!(count > 0)) return witness(CANNOT, "no printed count", { printed: count });
  const kinds = rooms.map(livingRoom);
  if (!kinds.length || kinds.includes(null)) return witness(CANNOT, "not every room has a known name", { printed: count });
  const found = kinds.filter(Boolean).length, figures = { printed: count, found };
  if (found === count) return witness("agrees", "as many rooms found", figures);
  if (!Number.isInteger(count) && Math.abs(found - count) < 1) return witness(CANNOT, "a half room has no sure match", figures);
  return witness("differs", "another number of rooms found", figures);
}

/** The floor against the house. floors counts the storeys with the ground floor, which is floor 0. */
export function checkFloor({ floor, floors, lowest = 0 }) {
  const figures = { printed: floor, floors };
  if (!Number.isInteger(floor) || !(floors > 0)) return witness(CANNOT, "the floor or the floors of the house are missing", figures);
  if (floor < lowest || floor > floors) return witness("differs", "the house has no such floor", figures);
  if (floor === floors) return witness(CANNOT, "one above the counted floors, perhaps the attic", figures);
  return witness("agrees", "the house has this floor", figures);
}
