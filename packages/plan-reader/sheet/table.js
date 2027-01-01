// The table of a sales sheet: "1  Wohnen / Living  21,62 m²" in each row, and the number 1 in the drawing. The numbers put the
// names on the rooms, and the printed areas are a witness for the measured ones. Pure but for the ocr() that is handed in.
import { parts } from "../read_plan.js";
import { isOutdoor } from "./checks.js";
import { toLines, union } from "./lines.js";

// What the OCR makes of a small "m²" and of "sqm": believed only behind a number with two decimals.
export const MISREAD_UNIT = /^(?:m ?[*?'’‘"“”„]|sqm|sam)$/i;
const UNIT = "(?:m ?[^\\p{L}\\d\\s]?|m2|qm|sqm|sam)", AREA = `(\\p{L}.*?)\\s+(?:ca\\.\\s*)?(\\d{1,3}[.,]\\d{1,2})(?:\\s*${UNIT}(?:\\s*[|/]\\s*${UNIT})?)?$`;
const ROW = new RegExp(`^(\\d{1,2})[.)]?\\s+${AREA}`, "iu"), NO_NUMBER = new RegExp(`^()${AREA}`, "iu");
const near = (a, b) => Math.abs(a - b) <= 0.06;

/** The last row in these words of one line: a headline can stand left of the table. `from`: the first word that may begin it. */
function rowIn(words, form, from = words.length - 1) {
  for (let i = from; i >= 0; i--) {
    const own = words.slice(i), m = form.exec(own.map((w) => w.text).join(" "));
    if (m) return [{ n: m[1], name: m[2].split(/[/|]/)[0].replace(/[^\p{L}\d)]+$/u, ""), m2: Number(m[3].replace(",", ".")), box: union(own), at: own[0].box }];
  }
  return [];
}

/** { rows: [{ n, name, m2, box }], indoor } or null. indoor: the rooms' sum, where the rows add up to the printed size. */
export function readTable(words, printed) {
  const lines = toLines(words).map((line) => line.flatMap((c) => c.words)), all = lines.flatMap((line) => rowIn(line, ROW));
  // the numbers of a table stand under each other
  const column = ({ at }) => all.filter((r) => Math.abs(at[0] - r.at[0]) < 2 * (at[3] - at[1]));
  const rows = all.map(column).reduce((a, b) => (b.length > a.length ? b : a), []).sort((a, b) => a.at[1] - b.at[1]);
  if (rows.length < 3 || new Set(rows.map((r) => r.n)).size < rows.length) return null;
  const sum = (list) => list.reduce((a, r) => a + r.m2, 0);
  const table = (rows) => {
    const inside = sum(rows.filter((r) => !isOutdoor(r.name))), outside = sum(rows.filter((r) => isOutdoor(r.name)));
    // a balcony counts a quarter to a half, and is printed whole or as it counts
    const adds = [1, 1 / 2, 1 / 4].some((f) => near(printed - inside, outside * f));
    return { rows, indoor: adds ? +inside.toFixed(2) : null };
  };
  const found = table(rows), lost = rows.findIndex((r, i) => i && Number(r.n) === Number(rows[i - 1].n) + 2);
  if (found.indoor || lost < 0) return found;
  // one number was not read: the line between its neighbours is that row, if the table then adds up
  const [above, below] = [rows[lost - 1], rows[lost]];
  const between = lines.map((line) => line.filter(({ box }) => box[0] > above.at[2] && box[1] > above.at[3] - 2 && box[3] < below.at[1] + 2)).flatMap((line) => rowIn(line, NO_NUMBER, 0));
  const whole = between.length === 1 && table(rows.toSpliced(lost, 0, { ...between[0], n: String(Number(below.n) - 1) }));
  return whole?.indoor ? whole : found;
}

/**
 * The names of the table at the places of their numbers in the drawing: [{ name, box }]. roomAt(box) gives the room there.
 * A number that stands in two rooms names none. A lone figure is easily missed in a whole picture: those are read one by one.
 */
export async function placed({ rows }, { image: { data, width: w, height: h }, image, words, ocr, roomAt, signal }) {
  const inTable = ({ box }) => rows.some((r) => box[1] < r.box[3] && box[3] > r.box[1] && box[0] < r.box[2] && box[2] > r.box[0]);
  const figures = words.filter((o) => rows.some((r) => r.n === o.text) && !inTable(o) && roomAt(o.box));
  if (rows.some((r) => !isOutdoor(r.name) && !figures.some((o) => o.text === r.n))) {
    const high = rows[0].at[3] - rows[0].at[1], ink = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) ink[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2] < 128 ? 1 : 0;
    const alone = parts(ink, w, h).map((p) => p.box).filter((b) => {
      const tall = b[3] - b[1] + 1, wide = b[2] - b[0] + 1;
      return tall > high * 0.6 && tall < high * 2.2 && wide < tall * 1.1 && wide > tall * 0.15 && roomAt(b) && !words.some((o) => o.text.length > 1 && o.box[0] <= b[0] && o.box[1] <= b[1] + 2 && o.box[2] >= b[2] && o.box[3] >= b[3] - 2);
    });
    // ponytail: the first 40 such shapes; a plan full of small signs keeps its later numbers unread
    for (const b of alone.slice(0, 40)) {
      if (figures.some((o) => o.box[0] <= b[2] && o.box[2] >= b[0] && o.box[1] <= b[3] && o.box[3] >= b[1])) continue;
      signal?.throwIfAborted();
      const pad = b[3] - b[1] + 1, [found, ...more] = (await ocr(image, [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad], 4)).filter((o) => /[\p{L}\d]/u.test(o.text));
      if (found && !more.length && found.confidence >= 80 && rows.some((r) => r.n === found.text)) figures.push({ text: found.text, box: b });
    }
  }
  return rows.flatMap(({ n, name }) => {
    const own = figures.filter((o) => o.text === n);
    return new Set(own.map((o) => roomAt(o.box))).size === 1 ? [{ name, box: own[0].box }] : [];
  });
}
