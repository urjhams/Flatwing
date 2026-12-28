// Joins the word boxes of a reading into printed lines, and a line into cells, by the boxes alone.
// Every distance is measured in letter heights, so the size of the picture does not matter.

const cy = (w) => (w.box[1] + w.box[3]) / 2;

export const union = (items) => items.map((i) => i.box).reduce((a, b) =>
  [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

/**
 * Words -> lines, each a list of cells { words, text, box, h } from left to right. A new cell starts where the gap is
 * wider than a space. A word is compared with the last one of a line, so a line of a slanted photo stays one line.
 */
export function toLines(words) {
  const rows = [];
  // a row is as high as its typical word; a far taller word (headline, logo, a stroke) does not join far smaller ones.
  // A small sign (a middle dot, a colon, a dash) neither splits a row nor counts for its height.
  const typical = (heights) => [...heights].sort((a, b) => a - b)[heights.length >> 1];
  const high = (w) => w.box[3] - w.box[1];
  const worded = (w) => /[\p{L}\p{N}]/u.test(w.text);
  const height = (list) => typical((list.some(worded) ? list.filter(worded) : list).map(high));
  const big = 1.8 * height(words);
  const sign = (w) => !worded(w) && high(w) <= big;
  for (const w of [...words].sort((a, b) => a.box[0] - b.box[0])) {
    const h = high(w);
    let best, off = Infinity;
    for (const row of rows) {
      const last = row.words.at(-1), d = Math.abs(cy(w) - cy(last)), tall = Math.max(h, row.h);
      if (tall > big && tall > 2.5 * Math.min(h, row.h) && !sign(w) && !row.words.every(sign)) continue;
      if (d < off && d < 0.6 * tall && w.box[0] - last.box[2] > -0.5 * tall) [best, off] = [row, d];
    }
    if (best) { best.words.push(w); best.h = height(best.words); } else rows.push({ words: [w], h });
  }
  return rows.map(({ words: row, h }) => {
    const cells = [[row[0]]];
    for (const w of row.slice(1)) {
      if (w.box[0] - cells.at(-1).at(-1).box[2] > 1.2 * h) cells.push([w]);
      else cells.at(-1).push(w);
    }
    return cells.map((c) => cell(c, h));
  });
}

export const cell = (words, h) => ({ words, h, box: union(words), text: words.map((w) => w.text).join(" ") });

/** The parts of a cell between the dots or bars of a line such as "4. OG · 2 Zimmer". */
export function parts({ words, h }) {
  const out = [[]];
  for (const w of words) {
    if (w.text === "·" || w.text === "|") out.push([]);
    else out.at(-1).push(w);
  }
  return out.filter((p) => p.length).map((p) => cell(p, h));
}
