// What the three sure files share: the judge of a reading, and the OCR of the file that imports this.
import { after } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, ImageData } from "@napi-rs/canvas";
import { loadOcr } from "../sheet/ocr.js";
import { readSheet } from "../sheet/read_sheet.js";

export let reader;
export const ocr = async (image, rect) => {
  reader ??= await loadOcr();
  assert.ok(reader.ok, "OCR did not load");
  return reader.ocr(image, rect);
};
after(() => reader?.close());

export const isSure = (x) => x?.sure === true || x?.reading === "sure";
export const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180); // degrees between two directions

/** What the drawing says about the small map: the middle of the mark along the house, and its side. */
export function mapOf({ outline, part: [x0, y0, x1, y1] }) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // every drawn house is wider than it is high: houseAxis 90, "left" is the upper wall
  const upper = y0 - top < 0.1 * (bottom - top), lower = bottom - y1 < 0.1 * (bottom - top);
  return { houseAxis: 90, along: ((x0 + x1) / 2 - left) / (right - left), side: upper && lower ? "both" : upper ? "left" : "right" };
}

/** Whether every sure room is exactly one drawn room by its one name and about its area, and no two are the same one. */
export function matches(sure, drawn, tolerance) {
  const hits = sure.map((room) => drawn.flatMap((d, i) =>
    room.names.length === 1 && (d.names ?? []).includes(room.names[0]) && Math.abs(room.m2 - d.m2) <= tolerance * d.m2 ? [i] : []));
  return hits.every((h) => h.length === 1) && new Set(hits.flat()).size === sure.length;
}

/** Everything in a reading that is shown as sure and is wrong. truth: { facts, rooms, level, sheet } */
export function wrong(reading, { facts, rooms, level, sheet }) {
  const out = [];
  for (const [key, fact] of Object.entries(reading.facts ?? {})) {
    if (isSure(fact) && fact.value !== facts[key]) out.push(`sure ${key} ${JSON.stringify(fact.value)}, drawn ${JSON.stringify(facts[key])}`);
    if ((fact.sure === true) !== (fact.reading === "sure")) out.push(`${key}: sure and reading disagree`);
  }
  const all = reading.rooms ?? [], sure = all.filter((r) => r.sure), shown = () => JSON.stringify(sure.map((r) => [r.names, r.m2]));
  if (reading.roomsComplete) out.push("the list of rooms is said to be complete");
  if (!matches(sure, rooms, sheet?.bar ? 0.05 : 0.1)) out.push(`a sure room is wrong: ${shown()}, drawn ${JSON.stringify(rooms.map((r) => [r.names, r.m2]))}`);
  for (const r of reading.flat?.rooms ?? []) if (r.sure && !sure.some((s) => s.id === r.id)) out.push(`flat.rooms ${r.id} is sure and rooms[] is not`);
  if (reading.flat?.text !== undefined) out.push("flat.text is set");
  const { north, map } = reading;
  if (north?.sure) {
    if (!sheet?.compass) out.push(`sure north ${north.deg}, no compass drawn`);
    else if (off(north.deg, sheet.compass.deg) > 10) out.push(`sure north ${north.deg}, drawn ${sheet.compass.deg}`);
  }
  if (map && north?.sure) {
    if (level !== "c") out.push(`level c claimed, drawn ${level}`);
    else {
      const d = mapOf(sheet.map);
      if (off(map.houseAxis * 2, d.houseAxis * 2) > 20 || Math.abs(map.along - d.along) > 0.1 || map.side !== d.side) out.push(`level c with a wrong map ${JSON.stringify(map)}, drawn ${JSON.stringify(d)}`);
    }
  }
  return out;
}

/** Reads a picture, holds every step and the result against the truth. */
export async function read(image, truth, options = {}) {
  const steps = [];
  const reading = await readSheet(image, { ocr, onStep: (s) => steps.push(structuredClone(s)), ...options });
  for (const s of steps) assert.deepEqual(wrong(s, truth), [], "shown as sure and wrong on the way (onStep)");
  assert.deepEqual(wrong(reading, truth), [], "shown as sure and wrong");
  if (!reading.flat) {
    assert.ok(reading.no, "no flat and no reason");
    assert.deepEqual(reading.rooms, []);
  }
  return { reading, steps };
}

export const truthOf = (sheet, rooms = sheet.expected.rooms) => ({ facts: sheet.expected.facts, level: sheet.expected.level, rooms, sheet });
export function read_(reading, sheet) {
  for (const key of sheet.expected.mustRead) assert.equal(reading.facts[key]?.value, sheet.expected.facts[key], `${key} has to be read`);
}

/** Draws with a canvas on top of a picture. */
export function paint({ data, width, height }, fn) {
  const ctx = createCanvas(width, height).getContext("2d");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  fn(ctx);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}
