// The flat that stands in its house, and the floor that is not there. Numbers from prototype/world.js (setFlat, turn, ghost).
import * as T from "three";
import { flatTurn } from "./houses.js";
import { isMissingFloor, roofsOf, signHeight, yardsOf } from "./fronts.js";
import { shapeOfRoof } from "./city.js";
import { nightShare } from "./sky.js";

const smooth = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const CUT = 1.5; // the walls are cut at this height, metres
const SIGN = { amber: ["#ffb52e", "#9a6200"], red: ["#e2562b", "#b8371a"] }; // surface and edges
const SIGN_OPACITY = 0.34, LISTED_OPACITY = 0.66; // a missing floor, and the one the listing names
const GAP = 0.6; // metres of air under the next floor, so that they can be counted
export function createRooms() {
  const paint = (color, roughness, more) => new T.MeshStandardMaterial({ color, roughness, ...more });
  const M = {
    wall: paint("#ffffff", 0.9), pane: paint("#a9d3f2", 0.1, { transparent: true, opacity: 0.55 }), bare: paint("#efe6d3", 0.95),
    soft: paint("#d8c9ab", 0.9), wood: paint("#b99b72", 0.8), linen: paint("#fbfaf6", 1),
  };
  const floor = (color) => paint(color, 0.95, { emissive: "#ff9a2e", emissiveIntensity: 0 });
  const FLOOR = { street: floor("#ffc79c"), yard: floor("#b5dfcb"), inside: floor("#eae7e0") };
  const THING = { w: M.wood, l: M.linen, p: M.linen, s: M.soft };
  const cube = new T.BoxGeometry(1, 1, 1);

  function box(to, [x0, z0, x1, z1], y0, y1, material, shadow = true) {
    const m = new T.Mesh(cube, material);
    m.scale.set(x1 - x0, y1 - y0, z1 - z0); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = shadow; m.receiveShadow = true; to.add(m);
    return m;
  }

  function remove(h) { if (h.flat) h.spot.remove(h.flat.g); h.flat = null; } // geometry and materials are shared

  /** The street is at this edge of the drawing: turn the flat in its house and colour the rooms again. */
  function turn(h, side) {
    h.spot.rotation.y = flatTurn(h.house, side);
    for (const { mesh, sides } of h.flat?.floors ?? []) mesh.material = sides.includes(side) ? FLOOR.street : sides.includes(OPPOSITE[side]) ? FLOOR.yard : FLOOR.inside;
  }

  return {
    remove, turn,
    /** plan: what toFlat() of the plan reader returns. things: furniture as [kind, x, y, width, depth, height, from the floor]. */
    put(h, plan, side, things = []) {
      remove(h);
      const f = h.flat = { g: new T.Group(), walls: new T.Group(), furniture: new T.Group(), floors: [] };
      for (const r of plan.walls) if (r[2] - r[0] > 0.03 && r[3] - r[1] > 0.03) box(f.walls, r, 0, CUT, M.wall);
      for (const room of plan.rooms) for (const r of room.floor ?? []) f.floors.push({ mesh: box(f.g, r, -0.16, 0, FLOOR.inside, false), sides: room.sides ?? [] });
      for (const { r, kind, axis } of plan.open ?? []) {
        box(f.g, r, -0.16, 0.002, M.bare, false);
        if (kind !== "window") continue;
        const x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2, thin = 0.05;
        box(f.walls, r, 0, 0.72, M.wall);
        box(f.walls, axis ? [x - thin, r[1], x + thin, r[3]] : [r[0], z - thin, r[2], z + thin], 0.72, CUT - 0.06, M.pane, false);
      }
      for (const [kind, x, z, w, d, high = 0.5, from = 0] of things) box(f.furniture, [x, z, x + w, z + d], from, from + high, THING[kind] ?? M.soft);
      f.g.add(f.walls, f.furniture); h.spot.add(f.g);
      turn(h, side);
    },
    /** listed: the floor in the listing. register: how many floors the city has. A block for every floor up to the listed one, none without a missing floor. */
    sign(h, facts) {
      if (h.sign) {
        h.g.remove(h.sign.g);
        for (const geometry of new Set(h.sign.g.children.map((o) => o.geometry))) geometry.dispose();
        for (const [material] of h.sign.looks) material.dispose();
        h.sign = null;
      }
      if (!isMissingFloor(facts)) return;
      const [low, high] = signHeight(h.house), step = high - low, count = facts.listed - facts.register + 1, [fill, line] = SIGN[facts.colour] ?? SIGN.amber, g = new T.Group();
      const surface = (opacity) => new T.MeshBasicMaterial({ color: fill, transparent: true, opacity, depthWrite: false, fog: false });
      const below = surface(SIGN_OPACITY), listed = surface(LISTED_OPACITY), edges = new T.LineBasicMaterial({ color: line, transparent: true, fog: false });
      for (const roof of roofsOf(h.house)) {
        const block = (depth) => { const shape = new T.ExtrudeGeometry(shapeOfRoof(roof, yardsOf(h.house)), { depth, bevelEnabled: false }); return [shape, new T.EdgesGeometry(shape, 30)]; };
        const top = block(step), under = count > 1 && block(step - GAP);
        for (let n = 0; n < count; n++) {
          const last = n === count - 1, [shape, rim] = last ? top : under;
          for (const o of [new T.Mesh(shape, last ? listed : below), new T.LineSegments(rim, edges)]) {
            o.rotation.x = -Math.PI / 2; o.position.y = low + n * step; o.renderOrder = o.isLine ? 4.5 : 5; g.add(o);
          }
        }
      }
      h.sign = { g, looks: [[below, SIGN_OPACITY], [listed, LISTED_OPACITY], [edges, 1]], low, top: low + count * step, listed: facts.listed, register: facts.register }; h.g.add(g);
    },
    update(s, h) {
      const whole = !h.layer?.stack, night = nightShare(s.day);
      for (const m of Object.values(FLOOR)) m.emissiveIntensity = 0.38 * night;
      if (h.flat) {
        const { g, walls, furniture } = h.flat;
        g.visible = whole && Math.max(s.glass, night) > 0.01;
        walls.scale.y = Math.max(0.001, s.lift); furniture.scale.y = Math.max(0.001, smooth(s.lift * 1.6 - 0.6)); furniture.visible = s.lift > 0.4;
      }
      if (h.sign) { h.sign.g.visible = whole && s.flat < 0.98; for (const [material, opacity] of h.sign.looks) material.opacity = opacity * (1 - s.flat); }
    },
    dispose() { cube.dispose(); for (const m of [...Object.values(M), ...Object.values(FLOOR)]) m.dispose(); },
  };
}
