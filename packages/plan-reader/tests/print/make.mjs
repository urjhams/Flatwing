// Draws and writes every fixture of the lane "real print" (ANSWERS-7, -8 and -9 of 1 January 2027). All invented: the
// streets are real names of the city's register, the flats, people and companies are not. Nothing here is copied from a
// portal: the shapes are built by hand from the builder's description.
//   node packages/plan-reader/tests/print/make.mjs      writes the files beside it, and the words of the PDFs as plain
//   data into sites/flatwing/tests/fixtures/print/ (the site's tests do not import this package).
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { readPdf } from "../../pdf/read_pdf.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, "../../../../sites/flatwing/tests/fixtures/print");
const fonts = join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts");
for (const face of ["Regular", "Bold"]) GlobalFonts.registerFromPath(join(fonts, "LiberationSans-" + face + ".ttf"), "Sheet Sans");

// ---------------------------------------------------------------- floor plans

const STYLES = {
  // dark grey walls, brown wood, grey tiles, furniture: what a portal's coloured plan looks like
  colour: { paper: "#ffffff", wall: "rgb(84,84,88)", wood: "rgb(176,128,84)", plank: "rgb(150,104,64)", tile: "rgb(196,198,200)", joint: "rgb(168,170,172)", thing: "rgb(96,64,40)", soft: "rgb(226,214,196)", line: "rgb(60,44,32)" },
  colour2: { paper: "rgb(246,244,240)", wall: "rgb(70,72,76)", wood: "rgb(164,116,72)", plank: "rgb(138,94,56)", tile: "rgb(184,188,192)", joint: "rgb(150,154,158)", thing: "rgb(80,52,34)", soft: "rgb(214,200,180)", line: "rgb(52,38,28)" },
  ink: { paper: "#ffffff", wall: "#141414", line: "#141414" },
  sheet: { paper: "rgb(238,238,236)", wall: "#1c1c1c", line: "#1c1c1c", room: "#ffffff" },
};

/**
 * One flat. Metres from the inner top left corner; ppm pixels to the metre at [ox, oy]. rooms: { box, floor }.
 * walls: [x0, y0, x1, y1] centre lines, outer ones first (count outer); t: [outer, inner] thickness in pixels.
 * windows: gaps in outer walls drawn as thin lines. things: [kind, x0, y0, x1, y1].
 */
function drawFlat(g, { ox, oy, ppm, rooms, walls, outer, t, windows = [], things = [], swap }, style) {
  const c = STYLES[style];
  const P = (x, y) => (swap ? [ox + y * ppm, oy + x * ppm] : [ox + x * ppm, oy + y * ppm]);
  const box = ([x0, y0, x1, y1]) => { const [a, b] = P(x0, y0), [d, e] = P(x1, y1); return [Math.min(a, d), Math.min(b, e), Math.abs(d - a), Math.abs(e - b)]; };
  for (const { box: b, floor } of rooms) {
    const [x, y, w, h] = box(b);
    g.fillStyle = floor === "wood" ? c.wood : floor === "tile" ? c.tile : c.room ?? c.paper;
    g.fillRect(x, y, w, h);
    g.lineWidth = 1;
    if (floor === "wood" && c.plank) { g.strokeStyle = c.plank; for (let q = y + 9; q < y + h; q += 9) { g.beginPath(); g.moveTo(x, q); g.lineTo(x + w, q); g.stroke(); } }
    if (floor === "tile" && c.joint) { g.strokeStyle = c.joint; for (let q = y + 14; q < y + h; q += 14) { g.beginPath(); g.moveTo(x, q); g.lineTo(x + w, q); g.stroke(); } for (let q = x + 14; q < x + w; q += 14) { g.beginPath(); g.moveTo(q, y); g.lineTo(q, y + h); g.stroke(); } }
  }
  for (const [kind, ...b] of things) {
    const [x, y, w, h] = box(b);
    g.fillStyle = kind === "bed" || kind === "sofa" ? c.soft ?? c.paper : c.thing ?? c.paper; g.strokeStyle = c.line; g.lineWidth = 1;
    if (kind === "round") { g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); g.stroke(); continue; }
    g.fillRect(x, y, w, h); g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (kind === "bed") g.strokeRect(x + 4.5, y + 4.5, w - 9, Math.min(h, w) * 0.25);
    if (kind === "sofa") g.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
  }
  g.fillStyle = c.wall;
  walls.forEach(([x0, y0, x1, y1], i) => {
    const th = t[i < outer ? 0 : 1], [a, b] = P(x0, y0), [d, e] = P(x1, y1);
    g.fillRect(Math.round(Math.min(a, d) - th / 2), Math.round(Math.min(b, e) - th / 2), Math.round(Math.abs(d - a) + th), Math.round(Math.abs(e - b) + th));
  });
  g.strokeStyle = c.line; g.lineWidth = 1;
  for (const [x0, y0, x1, y1] of windows) {
    const [a, b] = P(x0, y0), [d, e] = P(x1, y1), flat = Math.abs(e - b) < 1;
    for (const o of [-t[0] / 2 + 0.5, 0.5, t[0] / 2 - 0.5]) { g.beginPath(); g.moveTo(a + (flat ? 0 : o), b + (flat ? o : 0)); g.lineTo(d + (flat ? 0 : o), e + (flat ? o : 0)); g.stroke(); }
  }
}

// Two rooms, kitchen, hall and bath: 7 by 11.4 m inside.
const TWO_ROOMS = {
  rooms: [{ box: [0, 0, 7, 4.6], floor: "wood" }, { box: [0, 4.6, 3.2, 7.4], floor: "tile" }, { box: [3.2, 4.6, 7, 7.4], floor: "wood" }, { box: [0, 7.4, 4.4, 11.4], floor: "wood" }, { box: [4.4, 7.4, 7, 11.4], floor: "tile" }],
  outer: 10,
  walls: [
    [0, 0, 2, 0], [5, 0, 7, 0], [0, 11.4, 1, 11.4], [3, 11.4, 7, 11.4], [0, 0, 0, 5.4], [0, 6.6, 0, 11.4], [7, 0, 7, 5], [7, 5.9, 7, 11.4], [0, 0, 0, 0], [7, 11.4, 7, 11.4],
    [0, 4.6, 1, 4.6], [1.9, 4.6, 4.5, 4.6], [5.4, 4.6, 7, 4.6], [3.2, 4.6, 3.2, 7.4], [0, 7.4, 3.4, 7.4], [4.2, 7.4, 5, 7.4], [5.8, 7.4, 7, 7.4], [4.4, 7.4, 4.4, 11.4],
  ],
  windows: [[2, 0, 5, 0], [1, 11.4, 3, 11.4], [0, 5.4, 0, 6.6]],
  things: [["sofa", 0.4, 0.5, 2.8, 1.5], ["table", 3.6, 2.2, 5.4, 3.2], ["round", 5.8, 0.5, 6.6, 1.3], ["table", 0.2, 4.8, 0.8, 7.2], ["bed", 0.4, 8.6, 2.2, 10.8], ["table", 3.4, 7.7, 4.1, 9.7], ["table", 4.7, 10.3, 6.7, 11.1], ["round", 6.0, 7.8, 6.6, 8.5]],
};
// Three rooms side by side over a hall with kitchen and bath: 12 by 7.6 m inside.
const THREE_ROOMS = {
  rooms: [{ box: [0, 0, 4.4, 4.4], floor: "wood" }, { box: [4.4, 0, 8.2, 4.4], floor: "wood" }, { box: [8.2, 0, 12, 4.4], floor: "wood" }, { box: [0, 4.4, 3.6, 7.6], floor: "tile" }, { box: [3.6, 4.4, 9, 7.6], floor: "wood" }, { box: [9, 4.4, 12, 7.6], floor: "tile" }],
  outer: 9,
  walls: [
    [0, 0, 1.2, 0], [3, 0, 5.4, 0], [7.2, 0, 9.2, 0], [11, 0, 12, 0], [0, 7.6, 5.6, 7.6], [6.6, 7.6, 12, 7.6], [0, 0, 0, 7.6], [12, 0, 12, 5.2], [12, 6.4, 12, 7.6],
    [4.4, 0, 4.4, 4.4], [8.2, 0, 8.2, 4.4], [0, 4.4, 1.6, 4.4], [2.5, 4.4, 5.6, 4.4], [6.5, 4.4, 9.6, 4.4], [10.5, 4.4, 12, 4.4], [3.6, 4.4, 3.6, 5.2], [3.6, 6.1, 3.6, 7.6], [9, 4.4, 9, 5.6], [9, 6.5, 9, 7.6],
  ],
  windows: [[1.2, 0, 3, 0], [5.4, 0, 7.2, 0], [9.2, 0, 11, 0], [12, 5.2, 12, 6.4]],
  things: [["bed", 0.4, 0.4, 2.2, 2.6], ["sofa", 4.8, 3, 7.6, 4], ["table", 5.4, 0.8, 7, 1.8], ["bed", 9.8, 0.4, 11.6, 2.6], ["table", 0.2, 6.8, 3.2, 7.4], ["round", 1, 5, 2, 6], ["table", 9.3, 6.6, 11.7, 7.4], ["round", 11, 4.8, 11.6, 5.5]],
};

/** A coloured plan picture, as a canvas. */
export function colouredPlan(n) {
  const [w, h, flat, style, swap] = [[500, 760, TWO_ROOMS, "colour"], [760, 500, TWO_ROOMS, "colour2", true], [820, 560, THREE_ROOMS, "colour"]][n];
  const canvas = createCanvas(w, h), g = canvas.getContext("2d");
  g.fillStyle = STYLES[style].paper; g.fillRect(0, 0, w, h);
  const ppm = n === 2 ? 62 : 60;
  drawFlat(g, { ...flat, ox: n === 2 ? 38 : 40, oy: n === 2 ? 44 : 38, ppm, t: [5, 3], swap }, style);
  return canvas;
}

/** A picture that is no plan: soft light, a horizon and blocks, with grain. deterministic. */
export function photoLike(n) {
  const w = 480, h = 320, canvas = createCanvas(w, h), g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (n === 0) { sky.addColorStop(0, "rgb(214,206,190)"); sky.addColorStop(1, "rgb(120,96,70)"); } else { sky.addColorStop(0, "rgb(120,160,210)"); sky.addColorStop(0.6, "rgb(220,220,210)"); sky.addColorStop(1, "rgb(90,100,80)"); }
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.scale(0.75, 0.76);
  if (n === 0) { // a room: a window, a sofa, a rug, seen at an angle
    g.fillStyle = "rgb(236,240,244)"; g.beginPath(); g.moveTo(80, 60); g.lineTo(250, 40); g.lineTo(250, 230); g.lineTo(80, 210); g.fill();
    g.fillStyle = "rgb(70,78,96)"; g.beginPath(); g.moveTo(300, 240); g.lineTo(560, 220); g.lineTo(600, 330); g.lineTo(320, 350); g.fill();
    g.fillStyle = "rgb(150,60,50)"; g.beginPath(); g.ellipse(300, 380, 220, 30, -0.05, 0, 7); g.fill();
  } else { // a house front: rows of windows
    g.fillStyle = "rgb(190,170,150)"; g.fillRect(120, 90, 400, 300);
    g.fillStyle = "rgb(50,60,80)"; for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) g.fillRect(140 + q * 64, 110 + r * 68, 40, 46);
  }
  const image = g.getImageData(0, 0, w, h);
  let seed = 11;
  for (let i = 0; i < image.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const d = Math.round((seed / 2147483647 - 0.5) * 3) * 6; /* coarse grain: a small file */ for (let k = 0; k < 3; k++) image.data[i + k] += d; }
  g.putImageData(image, 0, 0);
  return canvas;
}

function write(g, text, x, y, { size = 12, bold = false, center = false, words } = {}) {
  g.font = (bold ? "bold " : "") + size + 'px "Sheet Sans"'; g.fillStyle = "#141414";
  let at = center ? x - g.measureText(text).width / 2 : x;
  for (const word of text.split(" ")) {
    const m = g.measureText(word);
    g.fillText(word, at, y);
    words?.push({ text: word, box: [Math.floor(at), Math.floor(y - m.actualBoundingBoxAscent), Math.ceil(at + m.width), Math.ceil(y + m.actualBoundingBoxDescent)], confidence: 95 });
    at += m.width + g.measureText(" ").width;
  }
}

/** "0 1 2 3 4 5m" (or "m 0 1 ...") under black and white blocks of one metre, thin as a sales plan prints them. */
function bar(g, x, y, ppm, { high = 3, unitFirst = false, size = 11, words } = {}) {
  g.fillStyle = "#141414"; g.strokeStyle = "#141414"; g.lineWidth = 1;
  for (let i = 0; i < 5; i++) { if (i % 2 === 0) g.fillRect(x + i * ppm, y, ppm, high); g.strokeRect(x + i * ppm + 0.5, y + 0.5, ppm - 1, high - 1); }
  for (let i = 0; i <= 5; i++) write(g, String(i) + (i === 5 && !unitFirst ? "m" : ""), x + i * ppm, y + high + size + 3, { size, center: true, words });
  if (unitFirst) write(g, "m", x - 22, y + high + size + 3, { size, words });
}

// A loft: one large room around a core of bathroom and WC. 15 by 8 m inside; with the L and the ring as further shapes.
const CORE = (x, y, w = 3.4, d = 2.6, s = 2.2) => ({
  walls: [[x, y, x + w, y], [x, y + d, x + 0.6, y + d], [x + 1.5, y + d, x + s + 0.2, y + d], [x + w - 0.2, y + d, x + w, y + d], [x, y, x, y + d], [x + w, y, x + w, y + d], [x + s, y, x + s, y + d]],
});
const LOFTS = {
  // the core stands in the middle, held by one wall: the room goes around three sides of it (main / floor under 0.40)
  loft_plan: { size: [900, 640], ppm: 56, at: [58, 50], W: 14, D: 8.4, core: [5.6, 2.7, 4.4, 3, 2.8], rest: [[7.8, 0, 7.8, 2.7]], marks: [["Bad", 7, 4.4], ["WC", 9.2, 4.4], ["Wohnen / Kochen / Schlafen", 7, 7.2]] },
  // an L: the lower right part is cut away
  loft_L: { size: [900, 640], ppm: 52, at: [50, 50], W: 15, D: 10, core: [0.0, 0], rest: [[9, 5.5, 15, 5.5], [9, 5.5, 9, 10]], cut: [9, 5.5], marks: [["Bad", 1.1, 1.3], ["WC", 2.8, 1.3], ["Loft", 8, 3]] },
  // a ring: the core stands free in the middle
  loft_ring: { size: [900, 620], ppm: 56, at: [50, 50], W: 14, D: 9, core: [5.3, 3.2], rest: [], marks: [["Bad", 6.4, 4.5], ["WC", 8.1, 4.5], ["Loft", 2.5, 4.5]] },
};
function loft(name) {
  const { size: [w, h], ppm, at: [ox, oy], W, D, core: [cx, cy, ...coreSize], rest, cut, marks } = LOFTS[name];
  const canvas = createCanvas(w, h), g = canvas.getContext("2d"), words = [];
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  const core = CORE(cx, cy, ...coreSize);
  const outer = cut
    ? [[0, 0, 4, 0], [7, 0, W, 0], [0, 0, 0, D], [0, D, cut[0], D], [W, 0, W, cut[1]]]
    : [[0, 0, 2, 0], [4.5, 0, 10.5, 0], [13, 0, W, 0], [0, 0, 0, D], [0, D, 5, D], [6, D, W, D], [W, 0, W, 3], [W, 5.5, W, D]];
  drawFlat(g, { ox, oy, ppm, rooms: [], outer: outer.length + rest.length, walls: [...outer, ...rest, ...core.walls], t: [9, 5],
    windows: cut ? [[4, 0, 7, 0]] : [[2, 0, 4.5, 0], [10.5, 0, 13, 0], [W, 3, W, 5.5]],
    things: [["bed", cx > 4 ? 0.5 : 11, 0.5, cx > 4 ? 2.5 : 13, 2.8], ["sofa", W - 5, cut ? 3.6 : D - 1.6, W - 2, cut ? 4.8 : D - 0.5], ["round", cx + 0.3, cy + 0.4, cx + 1, cy + 1.1], ["round", cx + (coreSize[2] ?? 2.2) + 0.3, cy + 0.4, cx + (coreSize[2] ?? 2.2) + 0.9, cy + 1.1]] }, "ink");
  for (const [text, x, y] of marks) write(g, text, ox + x * ppm, oy + y * ppm, { size: 15, center: true, words });
  bar(g, ox, oy + D * ppm + 34, ppm, { words });
  return { canvas, words, ppm };
}

// The sales sheet of a new building: 590 by 830, light grey ground. Rooms by number, a table under the plan.
const SHEET_ROOMS = [
  // number, German, English, box in metres inside the walls, whether it has walls of its own
  [1, "Wohnen", "Living", [0, 0, 4.6, 4.7]], [2, "Schlafen", "Bedroom", [4.6, 0, 8.1, 3.6]],
  // kitchen and hallway have no wall between them
  [3, "Küche", "Kitchen", [4.6, 3.6, 6.4, 6.2]], [4, "Flur", "Hallway", [0, 4.7, 4.6, 6.2]], [5, "Bad", "Bathroom", [6.4, 3.6, 8.1, 6.2]],
];
const BALCONY = [0.6, -1.5, 3.8, 0]; // outside the top wall, counted half
const m2 = ([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0);
const comma = (n) => n.toFixed(2).replace(".", ",");
export const SHEET_AREAS = [...SHEET_ROOMS.map(([n, de, en, box]) => [n, de, en, +m2(box).toFixed(2)]), [6, "Balkon", "Balcony", +(m2(BALCONY) / 2).toFixed(2)]];
export const SHEET_TOTAL = +SHEET_AREAS.reduce((a, r) => a + r[3], 0).toFixed(2);
function salesSheet() {
  const w = 590, h = 830, canvas = createCanvas(w, h), g = canvas.getContext("2d"), words = [], ppm = 44, ox = 60, oy = 190;
  g.fillStyle = STYLES.sheet.paper; g.fillRect(0, 0, w, h);
  // logo
  g.fillStyle = "rgb(40,70,110)"; g.fillRect(40, 30, 34, 34);
  write(g, "Beispielhof Quartier", 84, 54, { size: 20, bold: true, words });
  drawFlat(g, { ox, oy, ppm, t: [7, 5], outer: 9,
    rooms: [...SHEET_ROOMS.map(([, , , box]) => ({ box })), { box: BALCONY }],
    walls: [
      [0, 0, 0.9, 0], [2.1, 0, 5.4, 0], [7.2, 0, 8.1, 0], [0, 6.2, 2, 6.2], [3, 6.2, 8.1, 6.2], [0, 0, 0, 6.2], [8.1, 0, 8.1, 6.2], [0, 0, 0, 0], [8.1, 6.2, 8.1, 6.2],
      [4.6, 0, 4.6, 2.2], [4.6, 3.1, 4.6, 4.7], [0, 4.7, 3.4, 4.7], [4.3, 4.7, 4.6, 4.7], [4.6, 3.6, 8.1, 3.6], [6.4, 3.6, 6.4, 4.3], [6.4, 5.2, 6.4, 6.2],
    ],
    windows: [[0.9, 0, 2.1, 0], [5.4, 0, 7.2, 0]], things: [["sofa", 0.3, 2.6, 2.6, 3.6], ["bed", 6.1, 0.4, 7.9, 2.6], ["table", 4.8, 5.6, 6.2, 6.1]] }, "sheet");
  // the balcony: a thin frame outside the walls
  g.strokeStyle = "#1c1c1c"; g.lineWidth = 1; g.strokeRect(ox + BALCONY[0] * ppm + 0.5, oy + BALCONY[1] * ppm + 0.5, (BALCONY[2] - BALCONY[0]) * ppm, -BALCONY[1] * ppm - 4);
  const middle = ([x0, y0, x1, y1]) => [ox + ((x0 + x1) / 2) * ppm, oy + ((y0 + y1) / 2) * ppm + 6];
  for (const [n, , , box] of SHEET_ROOMS) write(g, String(n), ...middle(box), { size: 16, bold: true, center: true, words });
  write(g, "6", ...middle(BALCONY), { size: 16, bold: true, center: true, words });
  // the small house plan with this flat marked, and the north arrow
  g.strokeStyle = "#1c1c1c"; g.lineWidth = 2; g.strokeRect(470, 40, 90, 50); g.fillStyle = "rgb(90,90,90)"; g.fillRect(474, 44, 30, 20);
  g.beginPath(); g.arc(515, 130, 16, 0, 7); g.lineWidth = 1; g.stroke(); g.fillStyle = "#1c1c1c"; g.beginPath(); g.moveTo(515, 114); g.lineTo(509, 134); g.lineTo(521, 134); g.fill();
  write(g, "N", 515, 108, { size: 12, bold: true, center: true, words });
  bar(g, 90, 508, ppm, { unitFirst: true, words });
  SHEET_AREAS.forEach(([n, de, en, area], i) => {
    const y = 572 + i * 26;
    write(g, String(n), 70, y, { size: 14, bold: true, words }); write(g, de + " / " + en, 100, y, { size: 14, words }); write(g, comma(area) + " m²", 400, y, { size: 14, words });
    g.strokeStyle = "rgb(170,170,170)"; g.lineWidth = 1; g.beginPath(); g.moveTo(60, y + 8.5); g.lineTo(530, y + 8.5); g.stroke();
  });
  write(g, "3. OG | 2 Zimmer | " + comma(SHEET_TOTAL) + " m² | Balkon", 70, 760, { size: 16, bold: true, words });
  return { canvas, words };
}

// ---------------------------------------------------------------- PDFs

const latin = (text) => text.replace(/€/g, "\x80").replace(/[\\()]/g, "\\$&");
const rgbOf = (canvas) => {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height), out = Buffer.alloc(canvas.width * canvas.height * 3);
  for (let i = 0; i < canvas.width * canvas.height; i++) out.set(data.subarray(i * 4, i * 4 + 3), i * 3);
  return out;
};
const stream = (bytes, more = "") => Buffer.concat([Buffer.from("<< /Length " + bytes.length + more + " >>\nstream\n", "latin1"), bytes, Buffer.from("\nendstream", "latin1")]);
// the icon font: letters A to F stand for private-use signs U+E900 to U+E905, as a portal's icon font gives them
const ICONS = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Icons def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <41> <46> <E900> endbfrange endcmap CMapName currentdict /CMap defineresource pop end end";

/**
 * One page. items: { t, x, y, s, f } text with its top left corner from the top of the page (f: 1 regular, 2 icons,
 * 3 bold); lines: [x0, y0, x1, y1] strokes; pictures: { canvas, at: [x, y, w, h], clip: [x, y, w, h] }.
 */
export function pdf([W, H], items, pictures = [], lines = []) {
  const content = [
    ...lines.map(([x0, y0, x1, y1, w = 1]) => w + " w " + x0 + " " + (H - y0) + " m " + x1 + " " + (H - y1) + " l S"),
    ...pictures.map(({ at: [x, y, w, h], clip }, i) => "q " + (clip ? clip[0] + " " + (H - clip[1] - clip[3]) + " " + clip[2] + " " + clip[3] + " re W n " : "") + w + " 0 0 " + h + " " + x + " " + (H - y - h) + " cm /Im" + i + " Do Q"),
    ...items.map(({ t, x, y, s = 16, f = 1 }) => "BT /F" + f + " " + s + " Tf 1 0 0 1 " + x + " " + (H - y - s * 0.8).toFixed(1) + " Tm (" + latin(t) + ") Tj ET"),
  ].join("\n");
  const images = pictures.map(({ canvas }) => stream(deflateSync(rgbOf(canvas), { level: 9 }), " /Type /XObject /Subtype /Image /Width " + canvas.width + " /Height " + canvas.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode"));
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 8 0 R >> /XObject << " + pictures.map((_, i) => "/Im" + i + " " + (9 + i) + " 0 R").join(" ") + " >> >> /Contents 4 0 R >>",
    stream(Buffer.from(content, "latin1")),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 7 0 R >>", stream(Buffer.from(ICONS, "latin1")),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ...images,
  ].map((o) => (typeof o === "string" ? Buffer.from(o, "latin1") : o));
  const parts = [Buffer.from("%PDF-1.4\n", "latin1")], at = [];
  let length = parts[0].length;
  objects.forEach((body, i) => { const whole = Buffer.concat([Buffer.from(i + 1 + " 0 obj\n"), body, Buffer.from("\nendobj\n")]); at.push(length); parts.push(whole); length += whole.length; });
  parts.push(Buffer.from("xref\n0 " + (at.length + 1) + "\n0000000000 65535 f \n" + at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") + "trailer\n<< /Size " + (at.length + 1) + " /Root 1 0 R >>\nstartxref\n" + length + "\n%%EOF\n"));
  return Buffer.concat(parts);
}

const wide = (t, s) => t.length * s * 0.54;
/** A value cut the way a portal's page cuts it: the figure, then its unit as a word of its own in the bold face. */
const cutValue = (value, x, y, s) => {
  const m = /^(.*?)\s?(€|²)$/.exec(value);
  return m ? [{ t: m[1], x, y, s }, { t: m[2], x: x + wide(m[1], s) + (m[2] === "²" ? 0 : s * 0.3), y, s, f: 3 }] : [{ t: value, x, y, s }];
};
const ICON = (letter, x, y, s = 20) => ({ t: letter, x, y, s, f: 2 });

/** A portal print: one long page. flat: the facts as printed. */
function portalPrint({ title, address, addressAgain = address, big, left, right, year, agent, office, text, plan, others }) {
  const W = 1800, H = 7900, items = [], pictures = [], lines = [];
  const put = (t, x, y, s = 20, f = 1) => items.push({ t, x, y, s, f });
  // the top: menu words, buttons, a user name
  ["Suchen", "Merkzettel", "Nachrichten", "Anbieten", "Hilfe"].forEach((t, i) => put(t, 80 + i * 190, 40, 20));
  put("Erika Beispiel", 1500, 40, 20); items.push(ICON("A", 1460, 40));
  ["Merken", "Teilen", "Drucken", "Melden"].forEach((t, i) => { items.push(ICON("BCDE"[i], 80 + i * 200, 130)); put(t, 110 + i * 200, 130, 20); });
  put("Zurück zur Ergebnisliste", 80, 210, 18); put("Anzeige 4 von 37", 1500, 210, 18);
  put(title, 80, 300, 44, 3);
  put(address, 80, 380, 26); items.push(ICON("F", 50, 384));
  // big figures with small labels
  big.forEach(([label, value], i) => { const x = 80 + i * 330; items.push(...cutValue(value, x, 470, 44)); items.push(ICON("ABCD"[i], x - 34, 484)); put(label, x, 536, 18); });
  lines.push([80, 600, 1720, 600]);
  put("Kosten", 80, 640, 30, 3); put("Wohnungsdaten", 700, 640, 30, 3);
  const pair = ([label, value], x, valueX, y) => { put(label, x, y, 22); items.push(...cutValue(value, valueX, y, 22)); };
  left.forEach((row, i) => pair(row, 80, 360, 710 + i * 48));
  right.forEach((row, i) => pair(row, 700, 980, 710 + i * 48));
  // the agent's box at the right
  lines.push([1300, 640, 1720, 640], [1300, 1040, 1720, 1040], [1300, 640, 1300, 1040], [1720, 640, 1720, 1040]);
  put("Ihr Ansprechpartner", 1320, 664, 22, 3); put(agent.person, 1440, 730, 22); put(agent.company, 1320, 860, 20);
  put("Telefon anzeigen", 1350, 920, 20); items.push(ICON("A", 1320, 920)); put("Nachricht schreiben", 1350, 976, 20); items.push(ICON("B", 1320, 976));
  pictures.push({ canvas: portrait(), at: [1320, 710, 96, 96] }, { canvas: logo(), at: [1320, 1060, 200, 60] });
  // chips with questions: they are not facts
  put("Fragen Sie den Anbieter", 80, 1120, 24, 3);
  ["Ist die Kaltmiete verhandelbar?", "Was ist in den Nebenkosten enthalten?", "Sind die Heizkosten in der Gesamtmiete enthalten?", "Wann ist eine Besichtigung möglich?"].forEach((t, i) => { put(t, 100 + (i % 2) * 640, 1180 + Math.floor(i / 2) * 60, 20); lines.push([90 + (i % 2) * 640, 1172 + Math.floor(i / 2) * 60, 90 + (i % 2) * 640 + wide(t, 20) + 30, 1172 + Math.floor(i / 2) * 60]); });
  let y = 1360;
  for (const [heading, ...paragraph] of text) {
    put(heading, 80, y, 30, 3); y += 56;
    for (const line of paragraph) { put(line, 80, y, 20); y += 34; }
    y += 40;
  }
  put("Baujahr:", 80, y, 22); put(String(year), 360, y, 22); y += 90;
  // the plan: shown cropped, about 5 percent of the page, with photos beside it
  put("Grundriss und Bilder", 80, y, 30, 3); y += 60;
  pictures.push({ canvas: plan, at: [80, y, 800, Math.round(800 * plan.height / plan.width)], clip: [80, y, 800, 890] });
  pictures.push({ canvas: photoLike(0), at: [920, y, 640, 420] }, { canvas: photoLike(1), at: [920, y + 450, 640, 420] });
  y += 960;
  put("Lage", 80, y, 30, 3); y += 56; put(addressAgain, 80, y, 22); items.push(ICON("F", 50, y)); y += 40;
  put("Die vollständige Adresse der Immobilie erhalten Sie vom Anbietenden.", 80, y, 20); y += 110;
  // other flats: nothing from here on is this flat's
  for (const [heading, flats] of others) {
    put(heading, 80, y, 34, 3); y += 70;
    flats.forEach((other, i) => {
      const x = 80 + i * 560;
      pictures.push({ canvas: otherPlan(i), at: [x, y, 400, 300] });
      put(other.title, x, y + 320, 22, 3); put(other.address, x, y + 356, 20);
      other.rows.forEach((row, k) => pair(row, x, x + 220, y + 396 + k * 40));
    });
    y += 700;
  }
  put("Anbieter", 80, y, 30, 3); y += 56;
  for (const line of office) { put(line, 80, y, 20); y += 34; }
  ["Impressum", "Datenschutz", "AGB", "Kontakt", "Sicherheit"].forEach((t, i) => put(t, 80 + i * 200, 7800, 18));
  return pdf([W, H], items, pictures, lines);
}

/** The same kind of print as a real one stores it (ANSWERS-11 of 1 January 2027, part A): the order in the file is not
 *  the order on the page. The groups stand here in the file's order, each with its y on the page; x is 280 unless said. */
function portalPrint2({ title, address, addressAgain = address, tiles, facts, costs, deposit, year, agent, office, text, plan, others }) {
  const W = 1800, H = 7400, X = 280, items = [], pictures = [];
  const put = (t, x, y, s = 20, f = 1) => items.push({ t, x, y, s, f });
  const pair = ([label, value], x, valueX, y) => { put(label, x, y, 20); items.push(...cutValue(value, valueX, y, 20)); };
  const flats = (list, y) => list.forEach((other, i) => {
    const x = X + i * 520;
    put(other.title, x, y, 22, 3); put(other.address, x, y + 36, 20);
    other.rows.forEach((row, k) => pair(row, x, x + 220, y + 76 + k * 32));
  });
  // the footer, 7274
  ["Impressum", "Datenschutz", "AGB", "Kontakt", "Sicherheit"].forEach((t, i) => put(t, X + i * 200, 7274, 18));
  // the menu, 55
  ["Suchen", "Merkzettel", "Nachrichten", "Anbieten"].forEach((t, i) => put(t, X + i * 190, 55, 20));
  put("angemeldet als Erika Beispiel", 1300, 55, 20);
  // "Beschreibung", 3048
  put("Beschreibung", X, 3048, 28, 3);
  text[0].slice(1).forEach((line, i) => put(line, X, 3100 + i * 34, 20));
  // "Lage", 3320, and the address a second time, 3357
  put("Lage", X, 3320, 28, 3); put(addressAgain, X, 3357, 20);
  // the title and, under it, the address line, 780, with a heading beside it
  put(title, X, 700, 40, 3);
  items.push(ICON("F", X - 30, 784)); put(address, X, 780, 24); put("Karte", 900, 780, 24, 3);
  // the large figures, and under them at 906 "Kaltmiete" with the price of a square metre, "Zi.", "Warmmiete"
  tiles.forEach(([label, value, more], i) => {
    const x = X + i * 340;
    items.push(...cutValue(value, x, 850, 40)); put(label, x, 906, 18);
    if (more) items.push(...cutValue(more, x + 96, 906, 18));
  });
  // the costs: 1968, (1999,) 2030, 2060, 2091
  costs.forEach((row, i) => pair(row, X, 470, [1968, 1999, 2030, 2060, 2091][i]));
  // "Kaution o.", 1968, x 659
  pair(deposit, 659, 1040, 1968);
  put("Kosten", X, 1926, 28, 3);
  // "Weitere Einheiten", 5094
  put(others[0][0], X, 5094, 32, 3); flats(others[0][1], 5170);
  // "Typ:" 1053, "Etage:" 1084, "Wohnfläche ca.:" 1115, 1146, "Zimmer:" 1176
  facts.forEach((row, i) => pair(row, X, 520, i === 4 ? 1176 : 1053 + i * 31));
  // "Baujahr:", 2659
  pair(["Baujahr:", String(year)], X, 520, 2659); pair(["Objektzustand:", "Gepflegt"], X, 520, 2690);
  // the widgets above "Kosten" and the question chips, 1232 to 2955: none of them is a fact
  put("Ist die Kaltmiete verhandelbar?", X, 1232, 18); put("Was ist in den Nebenkosten enthalten?", 620, 1232, 18);
  put("Bonitätsauskunft", X, 1310, 24, 3); put("Mit einer Auskunft bewerben Sie sich schneller.", X, 1350, 18); put("Bonitätscheck starten", X, 1390, 20, 3);
  put("KI-Highlights", X, 1470, 24, 3);
  ["Heller Altbau mit Dielenboden", "Balkon nach Süden", "Ruhige Lage am Park"].forEach((t, i) => put(t, X, 1512 + i * 32, 18));
  put("Internetgeschwindigkeit", X, 1650, 24, 3); put("Bis zu 1.000 Mbit/s an dieser Adresse", X, 1690, 18);
  put("Dieses Angebot wurde 214 mal angesehen", X, 1780, 18);
  pictures.push({ canvas: plan, at: [X, 2150, 600, Math.round(600 * plan.height / plan.width)], clip: [X, 2150, 600, 460] });
  put("Fragen Sie den Anbieter", X, 2770, 24, 3);
  ["Sind die Heizkosten in der Gesamtmiete enthalten?", "Wann ist eine Besichtigung möglich?", "Wie hoch ist die Kaution?"].forEach((t, i) => put(t, X, [2830, 2890, 2955][i], 18));
  // the office, 5734, x 959
  put(agent.company, 959, 5700, 20, 3); office.slice(1).forEach((line, i) => put(line, 959, 5734 + i * 34, 20));
  // "Weiteres vom Anbietenden", 6017
  put(others[1][0], X, 6017, 32, 3); flats(others[1][1], 6090);
  return pdf([W, H], items, pictures);
}

const small = (w, h, paint) => { const canvas = createCanvas(w, h), g = canvas.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); paint(g); return canvas; };
const portrait = () => small(96, 96, (g) => { g.fillStyle = "rgb(200,210,220)"; g.fillRect(0, 0, 96, 96); g.fillStyle = "rgb(224,184,150)"; g.beginPath(); g.arc(48, 38, 20, 0, 7); g.fill(); g.fillStyle = "rgb(50,70,110)"; g.fillRect(18, 62, 60, 34); });
const logo = () => small(200, 60, (g) => { g.fillStyle = "rgb(40,70,110)"; g.fillRect(0, 0, 60, 60); g.fillStyle = "#141414"; g.font = 'bold 20px "Sheet Sans"'; g.fillText("Beispiel HV", 70, 38); });
/** The plan of another flat: black walls on white, 400 by 300, with a coloured corner so that a test can tell it. */
const otherPlan = (n) => small(400, 300, (g) => {
  g.fillStyle = "#141414";
  for (const [x, y, w, h] of [[20, 20, 360, 8], [20, 272, 360, 8], [20, 20, 8, 260], [372, 20, 8, 260], [150 + n * 40, 20, 6, 180], [20, 160, 130 + n * 40, 6]]) g.fillRect(x, y, w, h);
  g.fillStyle = "rgb(255,0,255)"; g.fillRect(0, 0, 6, 6);
});

const PORTAL = {
  title: "Helle 2-Zimmer-Wohnung mit Balkon nahe Görlitzer Park",
  address: "Wiener Straße 12, Kreuzberg, 10999 Berlin",
  big: [["Kaltmiete", "1.000 €"], ["Wohnfläche", "72 m²"], ["Zimmer", "2"], ["Nebenkosten", "+ 219 €"]],
  left: [["Kaltmiete:", "1.000 €"], ["Nebenkosten:", "+ 219 €"], ["Heizkosten:", "in Nebenkosten enthalten"], ["Gesamtmiete:", "1.219 €"], ["Kaution:", "3.000 €"], ["Etage:", "3 von 4"]],
  right: [["Wohnfläche ca.:", "72 m²"], ["Nutzfläche ca.:", "9 m²"], ["Bezugsfrei ab:", "01.03.2027"], ["Objektzustand:", "Gepflegt"], ["Haustiere:", "Nach Vereinbarung"], ["Zimmer:", "2"]],
  year: 1962,
  agent: { person: "Herr Max Beispiel", company: "Beispiel Hausverwaltung GmbH" },
  office: ["Beispiel Hausverwaltung GmbH", "Hauptstraße 12, 14467 Potsdam", "Telefon 0331 0000000", "Geschäftsführer: Max Beispiel"],
  text: [
    ["Objektbeschreibung", "Die Wohnung liegt im dritten Obergeschoss eines gepflegten Hauses mit vier Etagen und wurde zuletzt vor zwei Jahren renoviert.",
      "Vom Flur aus erreichen Sie das Wohnzimmer mit Zugang zum Balkon, das ruhige Schlafzimmer zum Hof, die Küche und das Bad mit Fenster.",
      "Alle Räume haben Dielenboden, die Küche und das Bad sind hell gefliest. Ein Kellerabteil gehört zur Wohnung.",
      "Die Fenster wurden vor einigen Jahren erneuert und schließen dicht. Im Hof stehen Fahrradbügel für alle Mieter bereit."],
    ["Ausstattung", "Balkon nach Süden, Einbauküche mit Herd und Spüle, Wannenbad mit Fenster, Dielenboden, Gegensprechanlage, Kellerabteil.",
      "Ein Anschluss für die Waschmaschine ist im Bad vorhanden. Die Einbauküche kann vom Vormieter übernommen werden.",
      "Der Balkon ist etwa vier Quadratmeter groß und vom Wohnzimmer aus zu erreichen."],
    ["Lagebeschreibung", "Ruhige Seitenlage und doch mitten im Kiez: Der Park, Cafés, Bäcker und ein Wochenmarkt sind in wenigen Minuten zu Fuß erreichbar.",
      "Die U-Bahn und mehrere Buslinien halten in der Nähe. Schulen, Kitas und Ärzte finden Sie in der direkten Umgebung.",
      "Mit dem Fahrrad sind Sie in einer Viertelstunde am Alexanderplatz."],
    ["Sonstiges", "Bitte senden Sie uns für einen Besichtigungstermin eine kurze Nachricht mit Ihren Kontaktdaten.",
      "Für die Anmietung benötigen wir die üblichen Unterlagen. Alle Angaben stammen vom Eigentümer und sind ohne Gewähr.",
      "Besichtigungen finden nach Absprache statt, in der Regel am frühen Abend oder am Samstag."],
  ],
  plan: colouredPlan(0),
  others: [
    ["Weitere Einheiten", [
      { title: "4-Zimmer-Wohnung im 1. OG", address: "Reichenberger Straße 80, 10999 Berlin", rows: [["Kaltmiete:", "1.450 €"], ["Wohnfläche:", "95 m²"], ["Zimmer:", "4"], ["Etage:", "1 von 5"], ["Baujahr:", "1998"]] },
      { title: "1-Zimmer-Apartment", address: "Wiener Straße 14, 10999 Berlin", rows: [["Kaltmiete:", "640 €"], ["Wohnfläche:", "33 m²"], ["Zimmer:", "1"]] },
    ]],
    ["Weiteres vom Anbietenden", [
      { title: "3-Zimmer-Wohnung mit Garten", address: "Lindenstraße 7, 10969 Berlin", rows: [["Gesamtmiete:", "1.780 €"], ["Wohnfläche:", "88 m²"], ["Zimmer:", "3"], ["Baujahr:", "2004"]] },
    ]],
  ],
};
// The print of part A: the same flat as PORTAL, with the heating as a figure of its own.
const PORTAL_2 = {
  ...PORTAL,
  tiles: [["Kaltmiete", "1.000 €", "13,89 €/m²"], ["Zi.", "2"], ["Wohnfläche", "72 m²"], ["Warmmiete", "1.309 €"]],
  facts: [["Typ:", "Etagenwohnung"], ["Etage:", "3 von 4"], ["Wohnfläche ca.:", "72 m²"], ["Bezugsfrei ab:", "01.03.2027"], ["Zimmer:", "2"]],
  costs: [["Kaltmiete:", "1.000 €"], ["Preis/m²:", "13,89 €/m²"], ["Nebenkosten:", "+ 219 €"], ["Heizkosten:", "+ 90 €"], ["Gesamtmiete:", "1.309 €"]],
  deposit: ["Kaution o. Genossenschaftsanteile:", "3.000 €"],
};
// The new-build loft of addition 2: the city's register has Gartenstraße 9 in 10115, and no 9 A.
const LOFT = {
  ...PORTAL,
  title: "Erstbezug: Loft mit 120 m² im Neubau",
  address: "Gartenstraße 9 A, Mitte, 10115 Berlin",
  big: [["Kaltmiete", "2.950 €"], ["Wohnfläche", "119,85 m²"], ["Zimmer", "1"], ["Nebenkosten", "+ 380 €"]],
  left: [["Kaltmiete:", "2.950 €"], ["Nebenkosten:", "+ 380 €"], ["Heizkosten:", "in Nebenkosten enthalten"], ["Gesamtmiete:", "3.330 €"], ["Kaution:", "8.850 €"], ["Etage:", "4 von 5"]],
  right: [["Wohnfläche ca.:", "119,85 m²"], ["Nutzfläche ca.:", "6 m²"], ["Bezugsfrei ab:", "01.09.2027"], ["Objektzustand:", "Erstbezug"], ["Haustiere:", "Nach Vereinbarung"], ["Zimmer:", "1"]],
  year: 2027,
  plan: loft("loft_plan").canvas,
};

/** The landlord's fact sheet of the loft: A4, the plan drawn as lines (no picture), the facts as short lines. */
function factSheet() {
  const items = [], lines = [], put = (t, x, y, s = 12, f = 1) => items.push({ t, x, y, s, f });
  put("Beispielhof Quartier", 60, 50, 20, 3); put("Datenblatt Wohnung 4.07", 60, 84, 14);
  put("Gartenstraße 9-10, 10115 Berlin", 60, 120, 12);
  put("1-Zimmer-Wohnung", 60, 150, 12); put("4.OG", 260, 150, 12); put("Gesamt: 119,85m2", 360, 150, 12);
  // the plan as strokes: outer walls, the core, a door
  const ox = 60, oy = 220, k = 30;
  for (const [x0, y0, x1, y1] of [[0, 0, 15, 0], [15, 0, 15, 8], [15, 8, 0, 8], [0, 8, 0, 0], [6, 0, 6, 2.6], [6, 2.6, 9.4, 2.6], [9.4, 2.6, 9.4, 0], [8.2, 0, 8.2, 2.6]]) lines.push([ox + x0 * k, oy + y0 * k, ox + x1 * k, oy + y1 * k, 3]);
  put("Bad", ox + 6.8 * k, oy + 1.2 * k, 10); put("WC", ox + 8.5 * k, oy + 1.2 * k, 10); put("Wohnen / Kochen / Schlafen", ox + 5 * k, oy + 5 * k, 10);
  put("Wohnen / Kochen / Schlafen", 60, 500, 11); put("109,30m2", 300, 500, 11); put("Bad", 60, 520, 11); put("7,25m2", 300, 520, 11); put("WC", 60, 540, 11); put("3,30m2", 300, 540, 11);
  put("Alle Angaben ohne Gewähr. Stand Dezember 2026.", 60, 800, 9);
  return pdf([595, 842], items, [], lines);
}

// ---------------------------------------------------------------- write

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(SITE, { recursive: true });
  const png = (name, canvas) => writeFileSync(join(HERE, name + ".png"), canvas.toBuffer("image/png"));
  const round = (n) => Math.round(n * 10) / 10;
  for (const n of [0, 1, 2]) png("plan_colour_" + (n + 1), colouredPlan(n));
  for (const n of [0, 1]) png("photo_like_" + (n + 1), photoLike(n));
  const words = {};
  for (const name of Object.keys(LOFTS)) { const made = loft(name); png(name, made.canvas); words[name] = { ppm: made.ppm, words: made.words }; }
  const sheet = salesSheet(); png("sales_sheet", sheet.canvas);
  words.sales_sheet = { words: sheet.words, areas: SHEET_AREAS, total: SHEET_TOTAL };
  writeFileSync(join(HERE, "words.json"), JSON.stringify(words) + "\n");
  for (const [name, bytes] of [["portal_print", portalPrint(PORTAL)], ["portal_print_2", portalPrint2(PORTAL_2)], ["loft_print", portalPrint(LOFT)], ["loft_factsheet", factSheet()]]) {
    writeFileSync(join(HERE, name + ".pdf"), bytes);
    const { no, pages } = await readPdf(new Uint8Array(bytes));
    if (no) throw new Error(name + ": " + no);
    writeFileSync(join(SITE, name + ".pages.json"), JSON.stringify(pages.map((p) => ({ width: p.width, height: p.height, text: p.text, words: p.words.map((w) => [w.text, ...w.box.map(round)]) }))) + "\n");
    console.log(name, bytes.length, "bytes,", pages[0].words.length, "pieces of text,", pages[0].words.flatMap((w) => w.text.split(/\s+/)).length, "words");
  }
}
