// Invented pictures as a portal print holds them beside its plan: adverts, rooms, a house front, a map, an empty one. And the
// coloured plan with thick grey walls on a grained wood floor. Drawn when a test asks, without words, so no font counts.
import { createCanvas } from "@napi-rs/canvas";
import jpeg from "jpeg-js";

let seed;
const any = (most) => ((seed = (seed * 16807) % 2147483647) / 2147483647) * most;
function paper(w, h, colour) {
  seed = w * h;
  const canvas = createCanvas(w, h), g = canvas.getContext("2d");
  const box = (fill, ...b) => { g.fillStyle = fill; g.fillRect(...b); };
  const frame = (line, wide, ...b) => { g.strokeStyle = line; g.lineWidth = wide; g.strokeRect(...b); };
  box(colour, 0, 0, w, h);
  return { canvas, g, box, frame };
}
/** The picture after a JPEG, as { data, width, height }. */
export function asJpeg(canvas, quality = 75) {
  const { width, height } = canvas, { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  return jpeg.decode(jpeg.encode({ data, width, height }, quality).data, { useTArray: true });
}

/** An advert: a frame, lines of a headline, a button, and boxes or bars. */
export function advert(n) {
  const { canvas, box, frame } = paper(600, 400, ["rgb(0,60,130)", "rgb(250,230,90)", "#fff", "#fff"][n]), ink = n ? "#1a1a1a" : "#fff";
  if (n < 3) for (let i = 0; i < 4; i++) box(ink, 40, 50 + i * 50, 300 - i * 30, 26);
  box("rgb(220,60,40)", 40, 300, 180, 54);
  if (n < 3) frame("#222", 6, 6, 6, 588, 388);
  if (n === 2) { box("#222", 360, 60, 190, 130); frame("#222", 6, 360, 220, 190, 130); }
  if (n === 3) { for (let i = 0; i < 7; i++) box("#222", 240 + i * 50, 360 - i * 35, 30, i * 35 + 10); box("#222", 230, 370, 350, 5); box("#222", 230, 40, 5, 335); }
  return canvas;
}

/** A room seen from the front: a window with its frame, a dark screen, a sideboard, and with 2 a shelf. Uneven light, grain. */
export function room(n) {
  const { canvas, g, box, frame } = paper(800, 533, ["rgb(222,216,206)", "rgb(200,204,210)", "rgb(236,234,230)"][n]);
  box("rgb(168,130,92)", 0, 380, 800, 153);
  box("rgb(240,246,250)", 90, 70, 230, 210); frame("rgb(60,60,62)", 10, 90, 70, 115, 210); frame("rgb(60,60,62)", 10, 205, 70, 115, 210);
  box("rgb(40,42,46)", 470, 140, 230, 130); box("rgb(40,42,46)", 450, 300, 280, 70);
  if (n === 2) for (let i = 0; i < 4; i++) frame("rgb(50,50,50)", 8, 440, 60 + i * 80, 300, 80);
  const light = g.createLinearGradient(0, 0, 800, 0);
  light.addColorStop(0, "rgba(0,0,0,.25)"); light.addColorStop(1, "rgba(255,255,255,.2)");
  box(light, 0, 0, 800, 533);
  const image = g.getImageData(0, 0, 800, 533);
  for (let i = 0; i < image.data.length; i += 4) { const d = any(14) - 7; for (let k = 0; k < 3; k++) image.data[i + k] += d; }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** A city map: pale blocks, a park, water, streets and the bars of their names. */
export function map() {
  const { canvas, g, box } = paper(700, 460, "rgb(240,236,228)");
  box("rgb(200,226,190)", 420, 40, 200, 150); box("rgb(170,210,235)", 0, 380, 700, 50);
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = i % 3 ? "#fff" : "rgb(250,210,120)"; g.lineWidth = i % 3 ? 8 : 14;
    g.beginPath(); g.moveTo(i * 90 - 60, 0); g.lineTo(i * 90 + 20, 460); g.moveTo(0, i * 60); g.lineTo(700, i * 60 - 50); g.stroke();
  }
  for (let i = 0; i < 14; i++) box("rgb(70,70,70)", any(600), any(440), 50, 7);
  return canvas;
}

export const empty = () => paper(640, 480, "#fff").canvas;

/** Five rooms, 498 by 756: walls of rgb(75,75,75), outer and inner thickness t, a softer edge, wood with dark grain, furniture. */
export function thickWalls([outer, inner], { shadow } = {}) {
  const { canvas, g, box } = paper(498, 756, "#fff"), P = 56, X = 44, Y = 50, W = 7.3, H = 11.6;
  const metres = (fill, x0, y0, x1, y1) => box(fill, X + x0 * P, Y + y0 * P, (x1 - x0) * P, (y1 - y0) * P);
  const tiles = [[0, 4.6, 3.2, 7.4], [4.4, 7.4, W, H]];
  metres("rgb(184,152,120)", 0, 0, W, H);
  for (let i = 0; i < 5200; i++) {
    const x = any(W - 0.6), y = any(H), dark = any(35);
    box("rgba(" + [110 - dark, 84 - dark, 58 - dark].map(Math.round) + ",.55)", X + x * P, Y + y * P, 6 + any(26), 1 + any(1.5));
  }
  for (const b of tiles) metres("rgb(214,212,208)", ...b);
  for (const b of [[0.5, 0.6, 2.6, 1.6], [0.5, 8.6, 2.3, 10.9]]) metres("rgb(226,218,206)", ...b);
  for (const b of [[3.8, 2, 5.6, 3.1], [5, 10.4, 6.8, 11.1]]) metres("rgb(120,84,56)", ...b);
  const walls = [
    [0, 0, 2, 0], [5, 0, W, 0], [0, H, 1, H], [3, H, W, H], [0, 0, 0, 5.4], [0, 6.6, 0, H], [W, 0, W, 5], [W, 5.9, W, H],
    [0, 4.6, 1, 4.6], [1.9, 4.6, 4.5, 4.6], [5.4, 4.6, W, 4.6], [3.2, 4.6, 3.2, 7.4], [0, 7.4, 3.4, 7.4], [4.2, 7.4, 5, 7.4], [5.8, 7.4, W, 7.4], [4.4, 7.4, 4.4, H],
  ];
  for (const [more, colour] of [[2, "rgb(104,88,88)"], [0, "rgb(75,75,75)"]]) walls.forEach(([x0, y0, x1, y1], i) => {
    const t = (i < 8 ? outer : inner) + more;
    box(colour, X + x0 * P - t / 2, Y + y0 * P - t / 2, (x1 - x0) * P + t, (y1 - y0) * P + t);
  });
  for (const [x0, y0, x1, y1] of [[2, 0, 5, 0], [1, H, 3, H], [0, 5.4, 0, 6.6]]) {
    const [x, y, w, h] = y0 === y1 ? [X + x0 * P + outer / 2, Y + y0 * P - outer / 2, (x1 - x0) * P - outer, outer] : [X - outer / 2, Y + y0 * P + outer / 2, outer, (y1 - y0) * P - outer];
    box("#fff", x, y, w, h);
    for (const at of [0, 0.5, 1]) box("rgb(90,90,90)", Math.round(x + (w < h ? at * (w - 1) : 0)), Math.round(y + (w < h ? 0 : at * (h - 1))), w < h ? 1 : w, w < h ? h : 1);
  }
  if (shadow) { // a photo of the sheet: the light falls off across it
    const light = g.createLinearGradient(0, 0, 498, 756);
    light.addColorStop(0, "rgba(0,0,0,.3)"); light.addColorStop(1, "rgba(0,0,0,0)");
    box(light, 0, 0, 498, 756);
  }
  return canvas;
}
