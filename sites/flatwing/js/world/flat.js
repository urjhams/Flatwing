// The flat that stands in its house, and the floor that is not there. Numbers from prototype/world.js (setFlat, turn, ghost).
import * as T from "three";
import { flatTurn } from "./houses.js";
import { isMissingFloor, roofsOf, signHeight, yardsOf } from "./fronts.js";
import { shapeOfRoof } from "./city.js";
import { nightShare } from "./sky.js";

const smooth = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const WHITE = new T.Color(1, 1, 1);
const CUT = 1.5; // the walls are cut at this height, metres
// Surface and edges. Red needs a hard sign; a floor sign alone is grey (amber is for the main action and the first place).
const SIGN = { grey: ["#d9dde5", "#4a5266"], red: ["#e2562b", "#b8371a"] };
const SIGN_OPACITY = 0.34, LISTED_OPACITY = 0.66; // a missing floor, and the one the listing names
const GAP = 0.6; // metres of air under the next floor, so that they can be counted
const CAP = 0.15; // how much of a floor's opacity its top and bottom keep: more would close the gaps
const RIM = 0.25, LISTED_RIM = 0.6; // metres: the outline along the lower edge, and the heavier one around the listed floor
const RIM_SEEN = 0.95; // the opacity of an outline

/**
 * WebGL draws every line one pixel wide, so an outline is a low strip of wall that belongs to the floor itself: the walls
 * of the extruded shape once more, `rim` metres high. Colour and strength are factors on the floor's own material.
 */
function outlined(shape, depth, rims, rim, tint, strength) {
  const at = shape.getAttribute("position").array, points = [...at], colours = [];
  for (let i = 0; i < at.length / 3; i++) colours.push(1, 1, 1, 1);
  for (const { start, count, materialIndex } of shape.groups) {
    if (materialIndex === 0) for (let i = start; i < start + count; i++) colours[4 * i + 3] = CAP; // top and bottom
    else for (const from of rims) for (let i = start; i < start + count; i++) { // the walls
      points.push(at[3 * i], at[3 * i + 1], from(depth, rim, at[3 * i + 2] > depth / 2));
      colours.push(...tint, strength);
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  out.setAttribute("color", new T.Float32BufferAttribute(colours, 4));
  shape.dispose();
  return out;
}
const LOWER = (depth, rim, up) => (up ? rim : 0), UPPER = (depth, rim, up) => (up ? depth : depth - rim);
export function createRooms() {
  const paint = (color, roughness, more) => new T.MeshStandardMaterial({ color, roughness, ...more });
  const M = {
    wall: paint("#ffffff", 0.9), pane: paint("#a9d3f2", 0.1, { transparent: true, opacity: 0.55 }), bare: paint("#efe6d3", 0.95),
    soft: paint("#d8c9ab", 0.9), wood: paint("#b99b72", 0.8), linen: paint("#fbfaf6", 1),
    floor: paint("#ffffff", 0.95, { emissive: "#ff9a2e", emissiveIntensity: 0 }), // each room's colour is on its instances
  };
  const FLOOR = { street: new T.Color("#ffc79c"), yard: new T.Color("#b5dfcb"), inside: new T.Color("#eae7e0") };
  const THING = { w: M.wood, l: M.linen, p: M.linen, s: M.soft };
  const cube = new T.BoxGeometry(1, 1, 1);

  /** One mesh for all boxes of one material, [[x0, z0, x1, z1], y0, y1] each: one draw call, however many they are. */
  function merge(to, boxes, material, shadow = true) {
    if (!boxes.length) return null;
    const m = new T.InstancedMesh(cube, material, boxes.length), at = new T.Matrix4();
    boxes.forEach(([[x0, z0, x1, z1], y0, y1], i) => {
      m.setMatrixAt(i, at.makeScale(x1 - x0, y1 - y0, z1 - z0).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      // White, on every mesh: with a colour on each instance the shadow's shader is one the city's layers have warmed
      // already (index.js, warmLayers), so no flight into a flat waits for one. The floors get their room's colour.
      m.setColorAt(i, WHITE);
    });
    m.castShadow = shadow; m.receiveShadow = true; to.add(m);
    return m;
  }

  // Geometry and materials are shared, the instances are the flat's own.
  function remove(h) { if (h.flat) { h.flat.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); h.spot.remove(h.flat.g); } h.flat = null; }

  /** The street is at this edge of the drawing: turn the flat in its house and colour the rooms again. */
  function turn(h, side) {
    h.spot.rotation.y = flatTurn(h.house, side);
    h.flat?.floors.forEach(({ mesh, sides }, i) => {
      mesh.setColorAt(i, sides.includes(side) ? FLOOR.street : sides.includes(OPPOSITE[side]) ? FLOOR.yard : FLOOR.inside);
      mesh.instanceColor.needsUpdate = true;
    });
  }

  let furnished = true;
  return {
    remove, turn,
    /** Shows or hides the sample furniture of every flat. */
    furnish(on) { furnished = on; },
    /** Is sample furniture seen in this house? */
    furnished: (h) => !!h.flat?.furniture.visible && h.flat.furniture.children.length > 0,
    /** The piece that this ray meets first: { name: "Bed", size: "1.80 x 2.00 m", at: [x, up, y] on the drawing }, or null. */
    pieceAt(h, ray) {
      const [hit] = h.flat ? ray.intersectObject(h.flat.furniture) : [], [[x0, z0, x1, z1], , top, said] = hit?.object.userData.boxes[hit.instanceId] ?? [[]];
      if (!said) return null;
      const [name, size] = said.split(", ");
      return { name, size, at: [(x0 + x1) / 2, top, (z0 + z1) / 2] };
    },
    /** plan: what toFlat() of the plan reader returns. things: furniture as [kind, x, y, width, depth, height, from the floor, name and size]. */
    put(h, plan, side, things = []) {
      remove(h);
      const f = h.flat = { g: new T.Group(), walls: new T.Group(), furniture: new T.Group(), floors: [] };
      const walls = [], panes = [], floors = [], open = [], pieces = new Map();
      for (const r of plan.walls) if (r[2] - r[0] > 0.03 && r[3] - r[1] > 0.03) walls.push([r, 0, CUT]);
      for (const room of plan.rooms) for (const r of room.floor ?? []) { floors.push([r, -0.16, 0]); f.floors.push({ sides: room.sides ?? [] }); }
      for (const { r, kind, axis } of plan.open ?? []) {
        open.push([r, -0.16, 0.002]);
        if (kind !== "window") continue;
        const x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2, thin = 0.05;
        walls.push([r, 0, 0.72]);
        panes.push([axis ? [x - thin, r[1], x + thin, r[3]] : [r[0], z - thin, r[2], z + thin], 0.72, CUT - 0.06]);
      }
      for (const [kind, x, z, w, d, high = 0.5, from = 0, said = ""] of things) {
        const material = THING[kind] ?? M.soft;
        if (!pieces.has(material)) pieces.set(material, []);
        pieces.get(material).push([[x, z, x + w, z + d], from, from + high, said]);
      }
      merge(f.walls, walls, M.wall); merge(f.walls, panes, M.pane, false);
      const floor = merge(f.g, floors, M.floor, false); merge(f.g, open, M.bare, false);
      for (const room of f.floors) room.mesh = floor;
      for (const [material, boxes] of pieces) merge(f.furniture, boxes, material).userData.boxes = boxes;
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
      const [low, high] = signHeight(h.house), step = high - low, count = facts.listed - facts.register + 1, [fill, line] = SIGN[facts.colour] ?? SIGN.grey, g = new T.Group();
      const surface = (opacity) => new T.MeshBasicMaterial({ color: fill, vertexColors: true, transparent: true, opacity, depthWrite: false, fog: false });
      const full = new T.Color(fill), dark = new T.Color(line), tint = [dark.r / full.r, dark.g / full.g, dark.b / full.b];
      const below = surface(SIGN_OPACITY), listed = surface(LISTED_OPACITY), edges = new T.LineBasicMaterial({ color: line, transparent: true, fog: false });
      for (const roof of roofsOf(h.house)) {
        const block = (depth, rims, rim, opacity) => {
          const shape = new T.ExtrudeGeometry(shapeOfRoof(roof, yardsOf(h.house)), { depth, bevelEnabled: false }), edge = new T.EdgesGeometry(shape, 30);
          return [outlined(shape, depth, rims, rim, tint, RIM_SEEN / opacity), edge];
        };
        const top = block(step, [LOWER, UPPER], LISTED_RIM, LISTED_OPACITY), under = count > 1 && block(step - GAP, [LOWER], RIM, SIGN_OPACITY);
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
      M.floor.emissiveIntensity = 0.38 * night;
      if (h.flat) {
        const { g, walls, furniture } = h.flat;
        g.visible = whole && Math.max(s.glass, night) > 0.01;
        walls.scale.y = Math.max(0.001, s.lift); furniture.scale.y = Math.max(0.001, smooth(s.lift * 1.6 - 0.6)); furniture.visible = furnished && s.lift > 0.4;
        // Only deep on the way in: before that the rooms' shadow shows through the glass on the next house. Panes throw none.
        for (const o of [...walls.children, ...furniture.children]) o.castShadow = s.flat > 0.6 && !o.material.transparent;
      }
      if (h.sign) { h.sign.g.visible = whole && s.flat < 0.98; for (const [material, opacity] of h.sign.looks) material.opacity = opacity * (1 - s.flat); }
    },
    dispose() { cube.dispose(); for (const m of Object.values(M)) m.dispose(); },
  };
}
