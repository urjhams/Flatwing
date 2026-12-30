// Soft copies and variants on which the finder still reads something that is not drawn, kept as data for the assembly's test
// (lane A11): with the sheet's printed facts there, none of them may come out sure. "drawn" is what is on the sheet, the room
// areas in m²; "read" is what the finder gave on 28 December 2026. One case is a sharp sheet that is refused, not misread.
//
// for (const c of HARD) { const { image, truth, size } = await c.picture(); ... }   size is the listed size in m².
import { draw } from "./draw.mjs";
import { SHEETS } from "./list.mjs";
import { gauss, jpg, noise, resize, softCopy } from "./soft.mjs";

const sheet = (n) => SHEETS.find((s) => s.id.startsWith(`s${n}-`));
const coloured = (n, wall) => ({ ...sheet(n), coloured: { wall } });
/** The bare coloured plan with a glass door of len metres, from metres from the left. */
function glass(len, from, balcony = {}) {
  const s = sheet(10);
  return { ...s, plan: { ...s.plan, outer: s.plan.outer.map((o) => (o.kind === "glass" ? { ...o, len, from } : o)), balcony: { ...s.plan.balcony, ...balcony } } };
}
/** A black band along the foot of the page. */
function band(image) {
  const data = new Uint8ClampedArray(image.data);
  for (let i = 780 * image.width * 4; i < data.length; i += 4) data.set([20, 20, 20, 255], i);
  return { ...image, data };
}

/**
 * A flat in walls of 16 px and beside it a second level in walls of 6 px with a window of two lines and a solid 50 px square in
 * it, drawn here and not from a sheet. With `bare` the second level also has a bare gap.
 */
function chimney(bare) {
  const image = { data: new Uint8ClampedArray(1600 * 1000 * 4).fill(255), width: 1600, height: 1000 };
  const fill = (x0, y0, x1, y1, grey = 20) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) image.data.set([grey, grey, grey, 255], (y * image.width + x) * 4); };
  const outline = (x0, y0, x1, y1, t) => { fill(x0, y0, x1, y1); fill(x0 + t, y0 + t, x1 - t, y1 - t, 255); };
  outline(100, 100, 1000, 800, 16);
  fill(500, 100, 516, 400); fill(500, 500, 516, 800); // the inner wall with its door
  for (const x of [200, 700]) { fill(x, 100, x + 120, 116, 255); for (const y of [100, 108, 115]) fill(x, y, x + 120, y + 1); }
  fill(300, 784, 400, 800, 255);
  outline(1100, 100, 1450, 400, 6);
  fill(1200, 100, 1300, 106, 255); for (const y of [100, 105]) fill(1200, y, 1300, y + 1);
  if (bare) fill(1100, 180, 1106, 240, 255);
  fill(1250, 220, 1300, 270);
  return image;
}

async function picture(s, change) {
  const { image, truth } = await draw(s), rooms = truth.rooms.map((r) => r.m2);
  return { image: change(image), truth, size: s.expected.facts.size ?? Math.round(rooms.reduce((a, b) => a + b, 0)) };
}
const one = (name, s, how, change, drawn, read) => ({ name: `${name}, ${how}`, picture: () => picture(s, change), drawn, read });
const soft = (name, s, copy, drawn, read, change = (i) => i) => one(name, s, copy, (i) => softCopy(change(i), copy).image, drawn, read);

const S3 = [20.52, 6.84, 3.99, 3.71], S5 = [30.72, 10.08, 4.72, 5.04], S9 = [33, 12.96, 4.86, 4.56, 2.85], S10 = [29.14, 11.78, 2.92, 3.71];

export const HARD = [
  // review round 3: a solid thick thing inside a second level hides that level. drawn: the listed 60 m² over all three rooms
  ...[["a window", false], ["a window and a bare gap", true]].map(([what, bare]) => ({
    name: `a second level with ${what} and a solid thick square inside`,
    picture: async () => ({ image: chimney(bare), truth: { rooms: [23.1, 28.1, 8.8].map((m2) => ({ m2 })) }, size: 60 }),
    drawn: [23.1, 28.1, 8.8], read: "27 33: the second level left out without a word",
  })),
  // the todo tests STILL_WRONG of sheet_find_cases.mjs
  soft("s3 with a black band along the foot", sheet(3), "scale 0.55, box blur", S3, "the drawn rooms, but a wall outside the flat", band),
  soft("s9 with pale blue walls", coloured(9, [140, 175, 210]), "scale 1.5", S9, "32.9 13 3.3 1.5 4.5 2.8: a room cut in two"),
  soft("s9 with mustard walls", coloured(9, [190, 150, 40]), "blur 1.5", S9, "toFlatTwice gives a room of 58 m² outside the flat; readPicture refuses with \"plan\""),
  soft("s9 with mauve walls", coloured(9, [170, 120, 180]), "scale 1.5", S9, "32.9 13 3.3 1.5 4.5 2.8: a room cut in two"),
  soft("s10 with light grey walls", coloured(10, [160, 160, 160]), "scale 1.5", S10, "a room of 2.2 m² where 2.92 is drawn"),
  ...[["3.8 m", glass(3.8, 0.9)], ["4.2 m", glass(4.2, 0.5, { from: 0.4, len: 4.4 })]].flatMap(([len, s]) =>
    [["scale 0.55, box blur", "30.7 7.5 9.7"], ["scale 0.6, box blur", "30.7 7.5 9.7"], ["scale 0.6, box blur, noise 6", "30.8 7.5 9.7"], ["scale 0.6, box blur, JPEG 80", "30.8 7.5 9.6"]]
      .map(([copy, read]) => soft(`s10 with a glass door of ${len}`, s, copy, S10, `${read}: two small rooms run together`))),
  // review round 1: refused although sharp; from 1200 px up all five rooms read
  one("s1, the full sheet", sheet(1), "sharp at 1100 px", (i) => resize(i, 1100 / i.width), [18.4, 14.6, 8.48, 7.16, 5.83], '"levels": refused'),
  // found by the last check of the lane
  one("s5 with thin inner walls", sheet(5), "at 0.8, blur sigma 1.0, JPEG 65", (i) => jpg(65)(gauss(1)(resize(i, 0.8))), S5, "45.9 5.1: rooms run together"),
  one("s9 with mustard walls", coloured(9, [190, 150, 40]), "at 1100 px with noise 18", (i) => noise(18)(resize(i, 1100 / i.width)), S9, "12.9 32.9 2.1 2.3 4.5 2.8: six rooms for five"),
  one("s9 with green walls", coloured(9, [90, 150, 90]), "at 1100 px with noise 6", (i) => noise(6)(resize(i, 1100 / i.width)), S9, "33.6 13.3 2 1.5 4.7 2.9: six rooms for five"),
  ...[500, 600, 700].map((w) => one("s5 with thin inner walls, clean", sheet(5), `at ${w} px`, (i) => resize(i, w / i.width), S5, "51: one room for four")),
];
