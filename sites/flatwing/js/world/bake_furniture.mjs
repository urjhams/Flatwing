// node sites/flatwing/js/world/bake_furniture.mjs: sample furniture for the sample flats, into the "things" of sample_flat.js
// and ../marzahn_flat.js. Run it by hand after a change of a plan or of a rule (tests/furniture.test.mjs says when).
// Simple boxes of real sizes, placed by rules from the plan alone (D-053, D-057). Only a room whose name says its type is
// furnished, any other stays empty. Every piece stands with its back to a wall and has free floor in front; none stands in
// a wall or in the way of a door, and nothing tall before a window. What does not fit is taken smaller or left out.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KREUZBERG_FLAT } from "./sample_flat.js";
import { MARZAHN_FLAT } from "../marzahn_flat.js";

const DOOR = 0.9; // metres kept free on both sides of a door
const SILL = 1; // from this height on a piece is tall: the walls are cut at 1.5 m
const STEP = 0.1, NEAR = 0.06; // metres: between two places that are tried; how far a wall's drawn edge may lie behind a back

// A piece: [name, x, y, width, depth, ...boxes], in metres along the wall and away from it. A box: [kind (flat.js), x, y,
// width, depth, height, from the floor]. A group is one size of what belongs together: { w, d, front, pieces }.
const bed = (x, w) => ["Bed", x, 0, w, 2, ["l", 0, 0.05, w, 1.95, 0.5], ["w", 0, 0, w, 0.05, 1], ...(w > 1.2 ? [0.1, w / 2 + 0.05] : [0.1]).map((at) => ["p", at, 0.12, (w > 1.2 ? w / 2 : w) - 0.15, 0.4, 0.12, 0.5])];
const box = (name, kind, w, d, high, x = 0, y = 0) => [name, x, y, w, d, [kind, 0, 0, w, d, high]];
const sofa = (w, x = 0) => ["Sofa", x, 0, w, 0.95, ["s", 0, 0.24, w, 0.71, 0.42], ["s", 0, 0, w, 0.24, 0.85]];
const table = (name, w, d) => ({ w, d: d + 0.45, pieces: [box(name, "w", w, d, 0.74), box("Chair", "s", 0.45, 0.45, 0.46, w / 2 - 0.225, d)] });
const counter = (w) => ["Kitchen counter", 0, 0, w, 0.6, ["s", 0, 0, w, 0.6, 0.9], ["w", 0.15, 0.06, 0.55, 0.48, 0.02, 0.9], ["l", w - 0.75, 0.08, 0.6, 0.44, 0.02, 0.9]];
const one = (...pieces) => ({ w: Math.max(...pieces.map((p) => p[1] + p[3])), d: Math.max(...pieces.map((p) => p[2] + p[4])), pieces });
const NIGHT = (x) => box("Bedside table", "w", 0.45, 0.4, 0.45, x);
/** What a room gets, one after the other: each time the first size that has a place. */
const ROOMS = {
  Bedroom: [
    [one(NIGHT(0), bed(0.5, 1.8), NIGHT(2.35)), one(bed(0, 1.8)), one(bed(0, 1.4)), one(bed(0, 0.9))],
    [1.8, 1.2, 0.8].map((w) => one(box("Wardrobe", "w", w, 0.6, 1.4))),
  ],
  "Living room": [
    [one(sofa(2.2), box("Low table", "w", 1.1, 0.6, 0.36, 0.55, 1.35)), one(sofa(2.2)), one(sofa(1.6))],
    [1.6, 1.2].map((w) => ({ ...one(box("TV board", "w", w, 0.4, 0.5)), faces: true })),
    [table("Dining table", 1.4, 0.8), table("Dining table", 0.8, 0.8)],
  ],
  Kitchen: [[2.4, 1.8].map((w) => one(counter(w))), [table("Dining table", 1.2, 0.8), table("Dining table", 0.8, 0.8)]],
  Bath: [
    [0.9, 0.8].map((w) => one(box("Shower", "l", w, w, 0.12))),
    [one(box("Basin", "l", 0.6, 0.45, 0.85))],
    [one(["WC", 0, 0, 0.4, 0.65, ["l", 0, 0.18, 0.4, 0.47, 0.42], ["l", 0, 0, 0.4, 0.18, 0.9]])],
  ],
  Study: [[table("Desk", 1.4, 0.7), table("Desk", 1, 0.6)], [1.2, 0.8].map((w) => one(box("Shelf", "w", w, 0.35, 1.4)))],
};

const cross = (a, b, by = 1e-6) => a[0] < b[2] - by && b[0] < a[2] - by && a[1] < b[3] - by && b[1] < a[3] - by;
const middle = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
const inside = ([x, y], list) => list.some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
/** A rectangle [x, y, width, depth] of a group, on the drawing: side is where its back is, [along, back] its corner there. */
const laid = (side, along, back, x, y, w, d) => ({
  top: [along + x, back + y, along + x + w, back + y + d], bottom: [along + x, back - y - d, along + x + w, back - y],
  left: [back + y, along + x, back + y + d, along + x + w], right: [back - y - d, along + x, back - y, along + x + w],
})[side];
/** Floor everywhere under it: a room's floor is a list of rectangles side by side, so points close together are asked. */
function onFloor([x0, y0, x1, y1], floor) {
  const nx = Math.ceil((x1 - x0) / 0.2), ny = Math.ceil((y1 - y0) / 0.2);
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= ny; k++) if (!inside([x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * k) / ny], floor)) return false;
  return true;
}
const AGAINST = { top: "bottom", bottom: "top", left: "right", right: "left" };

function furnishRoom(room, groups, walls, windows, doors) {
  const things = [], floor = room.floor, around = [Math.min(...floor.map((r) => r[0])), Math.min(...floor.map((r) => r[1])), Math.max(...floor.map((r) => r[2])), Math.max(...floor.map((r) => r[3]))];
  const here = (r) => cross(r, [around[0] - 0.2, around[1] - 0.2, around[2] + 0.2, around[3] + 0.2]);
  const solid = [...walls, ...windows].filter(here), glass = windows.filter(here), ways = doors.map(({ r, axis }) => (axis ? [r[0] - DOOR, r[1], r[2] + DOOR, r[3]] : [r[0], r[1] - DOOR, r[2], r[3] + DOOR])).filter(here);
  const taken = [], fronts = [];
  let first = null; // where the first group stands: a TV board looks at it
  for (const sizes of groups) {
    let best = null;
    for (const group of sizes) {
      const { w, d, pieces } = group, tall = pieces.some((p) => p.slice(5).some((b) => b[5] + (b[6] ?? 0) >= SILL));
      for (const side of group.faces ? [AGAINST[first?.side]] : Object.keys(AGAINST)) {
        if (!side) continue;
        const flat = side === "top" || side === "bottom", [from, to] = flat ? [around[0], around[2]] : [around[1], around[3]];
        for (const back of new Set(solid.map((r) => r[{ top: 3, bottom: 1, left: 2, right: 0 }[side]]))) for (let along = from + 0.05; along + w <= to; along += STEP) {
          const all = laid(side, along, back, 0, 0, w, d), front = laid(side, along, back, 0, d, w, 0.5);
          if ([...solid, ...ways, ...taken, ...fronts].some((r) => cross(all, r)) || [...solid, ...taken].some((r) => cross(front, r))) continue;
          const behind = Array.from({ length: Math.ceil(w / STEP) + 1 }, (_, i, l = Math.ceil(w / STEP)) => middle(laid(side, along, back, (w * i) / l, -NEAR, 0, 0)));
          if (!behind.every((p) => inside(p, solid)) || (tall && behind.some((p) => inside(p, glass)))) continue;
          if (!onFloor(all, floor) || !onFloor(front, floor)) continue;
          // Away from the doors; a board as straight across from the sofa as it goes.
          const [x, y] = middle(all), score = group.faces ? -Math.abs(along + w / 2 - first.along) : Math.min(9, ...ways.map(middle).map(([a, b]) => Math.hypot(a - x, b - y)));
          if (!best || score > best.score + 1e-6) best = { score, side, back, all, front, group, along };
        }
      }
      if (best) break;
    }
    if (!best) continue;
    const { side, back, along, group } = best;
    first ??= { side, along: along + group.w / 2 };
    taken.push(best.all); fronts.push(best.front);
    for (const [name, x, y, w, d, ...boxes] of group.pieces) for (const [kind, bx, by, bw, bd, high, up = 0] of boxes) {
      const r = laid(side, along, back, x + bx, y + by, bw, bd);
      things.push([kind, ...[r[0], r[1], r[2] - r[0], r[3] - r[1], high, up].map((n) => Math.round(n * 1000) / 1000), `${name}, ${w.toFixed(2)} x ${d.toFixed(2)} m`]);
    }
  }
  return things;
}

/** The furniture of a plan, for put() in flat.js: [kind, x, y, width, depth, height, from the floor, name and size]. */
// ponytail: baked, and only the names of the samples. It takes 14 ms: for a visitor's plan run it in steps (steps.js), and only
// for names the reader is sure of.
export function furnitureOf({ walls, rooms, open = [] }) {
  const thick = walls.filter((r) => r[2] - r[0] > 0.03 && r[3] - r[1] > 0.03), windows = open.filter((o) => o.kind === "window").map((o) => o.r), doors = open.filter((o) => o.kind !== "window");
  return rooms.flatMap((room) => (Object.hasOwn(ROOMS, room.name) && room.floor ? furnishRoom(room, ROOMS[room.name], thick, windows, doors) : []));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [name, plan] of [["./sample_flat.js", KREUZBERG_FLAT], ["../marzahn_flat.js", MARZAHN_FLAT]]) {
  const path = new URL(name, import.meta.url), text = readFileSync(path, "utf8");
  writeFileSync(path, text.replace(/^  things: .*$/m, () => `  things: ${JSON.stringify(furnitureOf(plan))}, // kind, x, y, width, depth, height, from the floor, name and size: baked by bake_furniture.mjs`));
}
