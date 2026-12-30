// Draws a sheet of list.mjs in memory and says what is where. Nothing is written to a file.
// The only font is the one that pdfjs-dist ships, so the pixels do not depend on the machine's fonts.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { areaOf, cut } from "./list.mjs";
import { photograph } from "./photo.mjs";

const fonts = join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts");
for (const face of ["Regular", "Bold"]) GlobalFonts.registerFromPath(join(fonts, `LiberationSans-${face}.ttf`), "Sheet Sans");

const INK = "#141414", WOOD = "rgb(208,166,112)";
const comma = (n) => String(n).replace(".", ",");
const rgb = (c) => `rgb(${c.join(",")})`;

function pen(width, height) {
  const ctx = createCanvas(width, height).getContext("2d"), words = [];
  const rect = ([x0, y0, x1, y1], color) => { ctx.fillStyle = color; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); };
  const frame = ([x0, y0, x1, y1], w = 2, color = INK) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); };
  const path = (points, { w = 2, color = INK, fill } = {}) => {
    ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  };
  // writes word by word, so each word gets its own box; "upright" reads from the bottom to the top
  const text = (line, x, y, { size = 22, bold = false, upright = false, center = false } = {}) => {
    ctx.font = `${bold ? "bold " : ""}${size}px "Sheet Sans"`; ctx.fillStyle = INK;
    const space = ctx.measureText(" ").width;
    let at = center ? -ctx.measureText(line).width / 2 : 0;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (upright) ctx.rotate(-Math.PI / 2);
    for (const word of line.split(" ")) {
      const m = ctx.measureText(word), l = at - m.actualBoundingBoxLeft, r = at + m.actualBoundingBoxRight, t = -m.actualBoundingBoxAscent, b = m.actualBoundingBoxDescent;
      ctx.fillText(word, at, 0);
      const box = upright ? [x + t, y - r, x + b, y - l] : [x + l, y + t, x + r, y + b];
      words.push({ text: word, box: [Math.floor(box[0]), Math.floor(box[1]), Math.ceil(box[2]), Math.ceil(box[3])], ...(upright && { upright }) });
      at += m.width + space;
    }
    ctx.restore();
  };
  return { ctx, words, rect, frame, path, text };
}

/** The pieces of a wall that are left between its gaps. */
function pieces({ box, gaps }) {
  const axis = box[2] - box[0] >= box[3] - box[1] ? 0 : 1, part = (from, to) => { const b = box.slice(); b[axis] = from; b[axis + 2] = to; return b; };
  const out = [], open = [];
  let at = box[axis];
  for (const gap of [...gaps].sort((a, b) => a.from - b.from)) {
    out.push(part(at, gap.from)); open.push({ box: part(gap.from, gap.from + gap.len), kind: gap.kind, axis });
    at = gap.from + gap.len;
  }
  out.push(part(at, box[axis + 2]));
  return { out, open };
}

const FURNITURE = {
  bed: (p, [x0, y0, x1, y1]) => { p.frame([x0, y0, x1, y1]); p.frame([x0 + 10, y0 + 10, x1 - 10, y0 + 45]); p.path([[x0, y0 + 60], [x1, y0 + 60]]); },
  sofa: (p, [x0, y0, x1, y1]) => { p.frame([x0, y0, x1, y1]); p.frame([x0 + 14, y0, x1 - 14, y1 - 18]); p.path([[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1 - 18]]); },
  table: (p, [x0, y0, x1, y1]) => { const s = (x1 - x0) / 4; p.frame([x0 + s, y0 + s, x1 - s, y1 - s]); for (const [a, b] of [[x0 + 1.5 * s, y0], [x0 + 1.5 * s, y1 - s + 6], [x0, y0 + 1.5 * s], [x1 - s + 6, y0 + 1.5 * s]]) p.frame([a, b, a + s - 6, b + s - 6]); },
  tub: (p, [x0, y0, x1, y1]) => { p.frame([x0, y0, x1, y1]); p.ctx.beginPath(); p.ctx.roundRect(x0 + 8, y0 + 8, x1 - x0 - 16, y1 - y0 - 16, 18); p.ctx.stroke(); },
};

function drawFlat(p, s) {
  const { ppm, plan } = s, [ox, oy] = s.origin, { W, D, T, balcony } = plan;
  const px = ([x0, y0, x1, y1]) => [ox + x0 * ppm, oy + y0 * ppm, ox + x1 * ppm, oy + y1 * ppm].map(Math.round);
  const inner = cut(plan);
  const side = { top: [0, 0, W, T], bottom: [0, D - T, W, D], left: [0, T, T, D - T], right: [W - T, T, W, D - T] };
  const outer = Object.entries(side).map(([name, box]) => ({ box, outer: true, gaps: plan.outer.filter((o) => o.side === name) }));
  const wallColor = s.coloured ? s.coloured.wall : null, walls = [], openings = [], furniture = [], rooms = [];

  if (balcony) {
    const box = px([balcony.from, D, balcony.from + balcony.len, D + balcony.depth]);
    if (s.coloured) p.rect(box, "rgb(196,160,120)");
    p.frame(box); p.frame([box[0] + 6, box[1], box[2] - 6, box[3] - 6]);
    p.text("Balkon", (box[0] + box[2]) / 2, (box[1] + box[3]) / 2 + 8, { center: true });
  }
  for (const r of inner.rooms) {
    const box = px(r.box), [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2;
    rooms.push({ names: r.names, m2: areaOf(r.box), boxes: [box] });
    if (s.coloured) {
      p.rect(box, WOOD);
      for (let y = y0 + 18; y < y1; y += 18) p.path([[x0, y], [x1, y]], { w: 1, color: "rgb(182,140,92)" });
    }
    for (const [kind, dx, dy, w, h] of r.furniture ?? []) {
      const at = px([r.box[0] + dx, r.box[1] + dy, r.box[0] + dx + w, r.box[1] + dy + h]);
      FURNITURE[kind](p, at); furniture.push(at);
    }
    const size = s.thin ? 20 : 22;
    let line = y0 + 36;
    const write = (words) => { p.text(words, cx, line, { size, center: true }); line += size + 8; };
    for (const name of r.names) write(name);
    if (r.english) write(`/ ${r.english}`);
    if (s.roomSizes && r.size !== false) write(`${((r.box[2] - r.box[0]) * (r.box[3] - r.box[1])).toFixed(1).replace(".", ",")} m²`);
    if (s.dimensions) {
      p.text((r.box[2] - r.box[0]).toFixed(2), cx, y0 + 30, { center: true });
      p.text((r.box[3] - r.box[1]).toFixed(2), x0 + 28, y0 + (y1 - y0) * 0.4, { upright: true, center: true });
    }
  }
  for (const wall of [...outer, ...inner.walls]) {
    const { out, open } = pieces(wall);
    for (const piece of out) { const box = px(piece); p.rect(box, wallColor ? rgb(wallColor) : INK); walls.push({ box, outer: wall.outer }); }
    for (const { box: gap, kind, axis } of open) {
      const box = px(gap), [x0, y0, x1, y1] = box;
      openings.push({ box, kind });
      if (s.coloured && kind !== "window") p.rect(box, WOOD);
      if (kind === "door") {
        const len = axis ? y1 - y0 : x1 - x0, turn = axis ? 0 : Math.PI / 2;
        p.path([[x0, y0], axis ? [x0 + len, y0] : [x0, y0 + len]]);
        p.ctx.beginPath(); p.ctx.arc(x0, y0, len, axis ? turn : 0, axis ? Math.PI / 2 : turn); p.ctx.lineWidth = 1; p.ctx.stroke();
      } else {
        // thin lines across the gap; a glass door has two, a window three
        for (const f of kind === "glass" ? [0.35, 0.65] : [0, 0.5, 1])
          p.path(axis ? [[x0 + (x1 - x0) * f, y0], [x0 + (x1 - x0) * f, y1]] : [[x0, y0 + (y1 - y0) * f], [x1, y0 + (y1 - y0) * f]]);
      }
    }
  }
  return { walls, openings, rooms, furniture, flat: px([0, 0, W, D]), ...(wallColor && { wallColor }) };
}

function drawTable(p, s) {
  const [x, y, width] = s.tableAt, high = s.tableRow ?? 46, { address, floor, size, rooms } = s.expected.facts;
  const both = (de, en) => (s.lang === "de" ? de : `${de} / ${en}`);
  const rows = [
    address && [both("Adresse", "Address"), address],
    floor !== undefined && [both("Lage", "Floor"), floor === 0 ? "Erdgeschoss" : `${floor}. OG`],
    size && [both("Wohnfläche", "Area"), `${comma(size)} m²`],
    rooms && [both("Zimmer", "Rooms"), comma(rooms)],
    [both("Objekt", "Unit"), "WE 17"],
    ["Stand", "März 2026"],
  ].filter(Boolean);
  const box = [x, y, x + width, y + rows.length * high], split = x + Math.round(width * 0.32), font = s.tableRow ? 26 : 19;
  rows.forEach(([label, value], i) => {
    const base = y + i * high + Math.round(high / 2) + 7;
    p.frame([x, y + i * high, x + width, y + (i + 1) * high], s.tableLine);
    p.text(label, x + 10, base, { size: font, bold: true });
    p.text(value, split + 10, base, { size: font });
  });
  p.path([[split, y], [split, box[3]]], { w: s.tableLine });
  return box;
}

/** Without a table the facts stand as loose lines above the plan. */
function drawHeading(p, s) {
  const { address, floor, size, rooms } = s.expected.facts, [x] = s.origin;
  p.text(address ?? "Grundriss", Math.min(x, s.size[0] - 700), 55, { size: 30, bold: true });
  if (s.table) return;
  const facts = [
    floor !== undefined && (floor === 0 ? "Erdgeschoss" : `${floor}. OG`),
    size && `Wohnfläche ${comma(size)} m²`,
    rooms && `${comma(rooms)} Zimmer`,
  ].filter(Boolean);
  if (facts.length) p.text(facts.join(" · "), Math.min(x, s.size[0] - 700), 95, { size: 24 });
}

function drawMap(p, { at: [x, y, w, h], outline, part }) {
  const at = ([a, b]) => [x + 10 + a * (w - 20), y + 10 + b * (h - 20)];
  p.frame([x, y, x + w, y + h], 1);
  p.path([...outline, outline[0]].map(at), { w: 3 });
  p.rect([...at(part.slice(0, 2)), ...at(part.slice(2))], "rgb(90,90,90)");
  return [x, y, x + w, y + h];
}

function drawCompass(p, { deg, at: [x, y] }) {
  const a = (deg * Math.PI) / 180, on = (r, turn = 0) => [x + r * Math.sin(a + turn), y - r * Math.cos(a + turn)];
  p.ctx.beginPath(); p.ctx.arc(x, y, 48, 0, 2 * Math.PI); p.ctx.lineWidth = 2; p.ctx.strokeStyle = INK; p.ctx.stroke();
  p.path([on(44), on(22, 2.5), [x, y], on(22, -2.5), on(44)], { fill: INK });
  p.path([[x, y], on(44, Math.PI)]);
  const [nx, ny] = on(68);
  p.text("N", nx, ny + 9, { size: 26, bold: true, center: true });
  return [x - 82, y - 82, x + 82, y + 82];
}

function drawBar(p, { at: [x, y], steps }, ppm) {
  for (let i = 0; i < steps; i++) {
    const box = [x + i * ppm, y, x + (i + 1) * ppm, y + 14];
    if (i % 2 === 0) p.rect(box, INK);
    p.frame(box);
  }
  for (let i = 0; i <= steps; i++) p.text(String(i), x + i * ppm, y + 42, { size: 20, center: true });
  p.text("m", x + steps * ppm + 24, y + 42, { size: 20 });
  return [x, y, x + steps * ppm, y + 14];
}

function drawLogo(p, [width, height]) {
  const x = width - 290, y = height - 80;
  p.rect([x, y, x + 44, y + 44], "rgb(40,70,110)");
  p.path([[x + 8, y + 36], [x + 22, y + 10], [x + 36, y + 36]], { w: 4, color: "#ffffff" });
  p.text("Beispiel Immobilien", x + 56, y + 30, { size: 22, bold: true });
  return [x, y, width - 40, y + 44];
}

export async function draw(s) {
  if (s.photo) return photograph(await draw({ ...s, photo: false, size: s.photo.of }), s.size, s.photo.quad);
  const [width, height] = s.size, p = pen(width, height);
  p.rect([0, 0, width, height], "#ffffff");
  drawHeading(p, s);
  const { flat, ...plan } = drawFlat(p, s);
  const frames = {
    flat,
    table: s.table ? drawTable(p, s) : null,
    map: s.map ? drawMap(p, s.map) : null,
    north: s.compass ? drawCompass(p, s.compass) : null,
    bar: s.bar ? drawBar(p, s.bar, s.ppm) : null,
    logo: drawLogo(p, s.size),
  };
  return {
    image: { data: p.ctx.getImageData(0, 0, width, height).data, width, height },
    words: p.words,
    truth: { ppm: s.ppm, ...plan, frames, bar: s.bar ? { stepPx: s.ppm, steps: s.bar.steps } : null },
  };
}
