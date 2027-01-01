// The scale of a sheet and the plain checks: the second witnesses of a reading. Pure functions of plain data. A check says
// "agrees", "differs" or "cannot be checked" with its figures and a short reason. It marks nothing sure, the assembly does.

// How far apart two printed dimensions may put the pixels to the metre. A room box is off by a few pixels, about 1 % on a
// short side, and the smallest misread seen (2.50 for 2.60) is 4 % off.
export const DIMENSION_TOLERANCE = 0.02;
// How far the printed size may lie outside the measured range. On the drawn sheets with a bar where the reader finds the
// right rooms, today's measuring is off by up to 2.2 %; the rest is room for wall thickness and rounding on real sheets.
export const SIZE_TOLERANCE = 0.04;

// A number as a room side is written, and whatever unit is stuck to it.
const DIMENSION = /^(\d{1,2}[.,]\d{2})( ?m.*)?$/;
// The OCR mostly reads "m²" as "m?", also as "m", "m*" or "mz". A plain metre split from its number looks the same as "m",
// so that number is left out too: not read is acceptable, wrong is not.
const AREA_UNIT = /^(m(z|[^a-zäöü].*)?|qm)$/i;
const SURE_AREA = /^ ?(m²|m2|qm)$/i;

// Closed lists (lead's ruling of 28 December): a word outside them makes its room unknown. None is added to chase a case.
const HABITABLE = /^(wohnen|wohnbereich|wohnzimmer|wohnraum|living|schlafen|schlafzimmer|bedroom|gästezimmer|kind|kinderzimmer|child|child['’]s|children['’]s|arbeiten|arbeitszimmer|study|office)$/;
const SERVICE = /^(küche|kueche|kochen|kitchen|bad|badezimmer|bath|bathroom|wc|flur|diele|hall|hallway|abstell|abstellraum|abstellkammer|storage|utility|hauswirtschaftsraum|hwr|dressing|ankleide|keller|kellerraum|cellar|technik|technikraum|technical)$/;
// The outdoor word may be the last or a middle part of a compound: Südbalkon, Dachterrassenanteil. A Wintergarten is
// indoors, and a Balkonzimmer or a Dachterrassenzimmer is a room.
const OUTDOOR = /^(\p{L}*?)(balkon|loggia|terrasse|freisitz|balcony|terrace|garten|garden)(\p{L}*)$/u;
const outdoorWord = (w) => {
  const [, before, , after] = OUTDOOR.exec(w) ?? [];
  return before !== undefined && before !== "winter" && (!after || (before !== "" && !/(zimmer|raum|room)$/.test(after)));
};
const QUALIFIER = /^(dach|roof|süd|nord|ost|west|south|north|east)$/;
// Two words that name one use: "Gäste-WC", "Storage room", "Living room".
const ONE_USE = /gäste[ -]*(?=wc|bad)|(?<=(?<!\p{L})(?:bad|bath|abstell|storage|utility|dressing|cellar|keller|technik|technical|living|child['’]s|bed|study))[ -]+(?:zimmer|raum|room)(?!\p{L})/gu;

/** The kinds of use in a room's names. null: no name, or a word outside the lists. Two kinds are an unknown room. A
 * second living room name is marked too: a thin wall was missed, so such a room cannot be counted. */
function kindsOf(names) {
  const kinds = new Set();
  let qualified = false;
  for (const name of names) {
    const words = name.toLowerCase().replace(ONE_USE, "").split(/[^\p{L}\p{N}'’]+/u).filter((w) => w && !/^(und|mit|and|with|\d+)$/.test(w));
    for (const w of words) {
      // a bare "Zimmer" or "room" counts only with nothing but a number beside it
      if (HABITABLE.test(w) || (words.length === 1 && /^(zimmer|room)$/.test(w))) kinds.add(kinds.has("living") ? "second living" : "living");
      else if (SERVICE.test(w)) kinds.add("service");
      else if (outdoorWord(w)) kinds.add("outdoor");
      else if (QUALIFIER.test(w)) qualified = true;
      else return null;
    }
  }
  return kinds.size && !(qualified && !kinds.has("outdoor")) ? kinds : null;
}
/** true: outdoors. false: indoors, whatever its use. null: unknown. */
function outdoorRoom(r) {
  const kinds = kindsOf(r.names);
  if (!kinds?.has("outdoor")) return kinds && false;
  return kinds.size === 1 || null;
}
/** A balcony, a terrace or a garden, by its printed name alone. */
export const isOutdoor = (name) => outdoorRoom({ names: [name] }) === true;
const sum = (list, f) => list.reduce((a, v) => a + f(v), 0);
const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const holds = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
/** The unit printed as its own word right after a number, on the same line. */
const unitAfter = ({ box }, words) => words.find((u) => {
  const [x, y] = middle(u.box);
  return AREA_UNIT.test(u.text) && y >= box[1] && y <= box[3] && x > box[2] && u.box[0] - box[2] < 2 * (box[3] - box[1]);
})?.text;

/** Written along a wall of its room, and not as a second line beside a room's name, where an area stands. */
function alongWall(word, boxes, words) {
  const [x0, y0, x1, y1] = word.box, upright = y1 - y0 > x1 - x0, a = upright ? 0 : 1, high = upright ? x1 - x0 : y1 - y0;
  const low = Math.min(...boxes.map((b) => b[a])), far = Math.max(...boxes.map((b) => b[a + 2]));
  const named = words.some(({ text, box }) => kindsOf([text]) &&
    box[0] < x1 + 1.5 * high && box[2] > x0 - 1.5 * high && box[1] < y1 + 1.5 * high && box[3] > y0 - 1.5 * high);
  return !named && Math.min(word.box[a] - low, far - word.box[a + 2]) <= 2 * high;
}

/** The printed room sides, each with the pixels to the metre it stands for. One side of one room counts once.
 * A number whose unit is glued or lost, and that nothing around it shows to be a room side, is left out and named. */
function dimensions(words, rooms) {
  const out = new Map(), leftOut = [];
  for (const word of words) {
    const m = DIMENSION.exec(word.text.trim()), metres = m && Number(m[1].replace(",", "."));
    if (!metres) continue;
    const at = middle(word.box), room = rooms.findIndex((r) => r.boxes.some((b) => holds(b, at)));
    const unit = m[2] ?? unitAfter(word, words);
    if (room < 0 || (unit && SURE_AREA.test(unit))) continue;
    const boxes = rooms[room].boxes;
    if (unit || !alongWall(word, boxes, words)) { leftOut.push(metres); continue; }
    const upright = word.box[3] - word.box[1] > word.box[2] - word.box[0], a = upright ? 1 : 0;
    const side = Math.max(...boxes.map((b) => b[a + 2])) - Math.min(...boxes.map((b) => b[a]));
    out.set(`${room} ${a} ${metres}`, { side: `${room} ${a}`, metres, ppm: side / metres });
  }
  return { found: [...out.values()].sort((a, b) => a.ppm - b.ppm), leftOut };
}

/** The largest set of dimensions that agree, two at least. Two sets of the same size are a tie, and a tie is no scale. */
function agreeing(found) {
  // one value for each room side: the same side read twice is one witness
  const sets = found.map((low) => [...new Map(found.filter((d) => d.ppm >= low.ppm && d.ppm / low.ppm - 1 <= DIMENSION_TOLERANCE)
    .map((d) => [d.side, d])).values()]);
  const best = sets.reduce((a, s) => (s.length > a.length ? s : a), []);
  const tie = sets.some((s) => s.length === best.length && !s.some((d) => best.includes(d)));
  return best.length > 1 && !tie ? best : null;
}

/** The pixels to the metre: the scale bar first, then printed dimensions that agree with each other, the listed size last. */
export function scaleOf({ bar, words, rooms, size }) {
  const px = sum(rooms.filter((r) => outdoorRoom(r) !== true), (r) => sum(r.boxes, ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0)));
  // The listed size never overrules a bar or agreeing dimensions: a far-off one is for checkSize() to call out.
  if (bar) return { from: "bar", ppm: bar.stepPx, checksSize: true, dropped: [], leftOut: [], reason: "from the scale bar" };
  const { found, leftOut } = dimensions(words, rooms), best = agreeing(found);
  const dropped = found.filter((d) => !best?.includes(d)).map((d) => d.metres);
  const candidate = found.length === 1 ? found[0].ppm : null;
  const result = (from, ppm, reason) => ({
    from, ppm, checksSize: from === "dimensions", candidate, dropped, leftOut,
    reason: leftOut.length ? `${reason}; a figure with an unclear unit was left out` : reason,
  });
  if (best) return result("dimensions", sum(best, (d) => d.ppm) / best.length, "from printed dimensions that agree");
  if (size && px) return result("size", Math.sqrt(px / size), "from the listed size, so it cannot check that size");
  return result(null, null, "no scale bar, no agreeing dimensions, no listed size");
}

const witness = (verdict, reason, figures) => ({ verdict, reason, ...figures });
const CANNOT = "cannot be checked";

/** The printed size against the measured rooms. Balcony and terrace count a quarter, at most a half (WoFlV § 4).
 * The caller passes each one once: as a found room that names it, or in `outdoor`. In both it would count twice. */
export function checkSize({ size, rooms, outdoor = 0, from }) {
  if (!(size > 0)) return witness(CANNOT, "no printed size", { printed: size });
  if (from !== "bar" && from !== "dimensions") return witness(CANNOT, "the rooms have no scale of their own", { printed: size });
  const where = rooms.map(outdoorRoom);
  if (where.includes(null)) return witness(CANNOT, "not every room is known as indoor or outdoor", { printed: size });
  const indoor = sum(rooms.filter((r, i) => !where[i]), (r) => r.m2);
  if (!indoor) return witness(CANNOT, "no rooms measured", { printed: size });
  const out = outdoor + sum(rooms.filter((r, i) => where[i]), (r) => r.m2);
  const low = indoor + out / 4, high = indoor + out / 2;
  const fits = size >= low * (1 - SIZE_TOLERANCE) && size <= high * (1 + SIZE_TOLERANCE);
  const figures = { printed: size, low, high, included: Math.min(out, Math.max(0, size - indoor)) };
  return witness(fits ? "agrees" : "differs", fits ? "the measured rooms give this size" : "far from the measured rooms", figures);
}

/** The printed count of rooms against the living rooms and bedrooms found, told apart by their names. */
export function checkRooms({ count, rooms }) {
  if (!(count > 0)) return witness(CANNOT, "no printed count", { printed: count });
  const kinds = rooms.map((r) => kindsOf(r.names));
  if (kinds.some((k) => k?.has("second living"))) return witness(CANNOT, "two room names in one found room", { printed: count });
  if (!kinds.length || kinds.some((k) => k?.size !== 1)) return witness(CANNOT, "not every room has a known name", { printed: count });
  const found = kinds.filter((k) => k.has("living")).length, figures = { printed: count, found };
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
