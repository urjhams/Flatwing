// What a button shows in the city: noise bars, the sun, the trip, pins, the police area, the cost as a stack.
// The data comes from shows.js. Sizes and colours are prototype/world.js (layer), except the noise bars: they have the
// colour of the side they stand on (D-019), not of their loudness, and a wall without a figure of its own is pale (D-018).
import * as T from "three";
import { isTall } from "./houses.js";
import { roofsOf, stand } from "./fronts.js";
import { colourOf, PALE, SIDE, sideAt, wallsNamed, windAt } from "./sides.js";

const HEAD = 0.0165; // a numbered head, by the height of the screen: 26 px on a phone of 844 px
const NO_VALUE = 6; // metres: how high a bar without a figure stands

const OVER_HOUSE = 6.5; // after the glass, the edges and the glow of the house (city.js), under the paths and the heads

/** A bar looks round without a light: one side of it is a little darker, day and night. */
function rounded(shape) {
  const { normal } = shape.attributes, shade = (i) => 0.86 + 0.14 * Math.max(normal.getY(i), normal.getX(i) * 0.6 + normal.getZ(i) * 0.8);
  return shape.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: normal.count }, (_, i) => Array(3).fill(shade(i))).flat(), 3));
}

/** calm (reduced motion): the bars stand at once and never beat. */
export function createLayers({ calm = false } = {}) {
  const G = {
    bar: rounded(new T.CylinderGeometry(0.62, 0.62, 1, 12).translate(0, 0.5, 0)), ball: new T.SphereGeometry(1, 20, 14), pole: new T.CylinderGeometry(1, 1, 1, 8),
    step: new T.SphereGeometry(1.9, 10, 8), box: new T.BoxGeometry(1, 1, 1), disc: new T.CylinderGeometry(1, 1, 2, 24), hour: new T.SphereGeometry(1.5, 8, 6), sun: new T.SphereGeometry(1, 24, 18),
  };
  const kept = new Map(); // one material for each look, kept until dispose(): so a button is quick the second time
  const once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
  const over = (color, opacity = 1) => once(`over ${color} ${opacity}`, () => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, fog: false }));
  const lit = (color) => once(`lit ${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.25 }));
  const block = (color) => once(`block ${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.8 }));
  const bright = (color) => once(`bright ${color}`, () => new T.MeshBasicMaterial({ color, fog: false }));
  // The colour of a bar says which wall it stands on (D-023), so no light may change it: the moon made pale bars blue. And they
  // are drawn after the house, whose amber glass and glow would turn the blue ones behind it grey.
  const bars = () => once("bars", () => new T.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false }));
  const wall = (color) => once(`wall ${color}`, () => new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, fog: false, depthWrite: false }));
  const area = () => once("area", () => new T.MeshBasicMaterial({ color: "#ffd257", transparent: true, opacity: 0.5, fog: false, depthWrite: false }));

  /** The head of a pin with its row's number: a disc of one size on the screen, seen through every house. */
  const head = (number, colour) => once(`head ${number} ${colour}`, () => new T.SpriteMaterial({ map: discOf(number, colour), sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  function discOf(number, colour) {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d");
    canvas.width = canvas.height = 96;
    for (const [fill, r] of [["#ffffff", 47], [colour, 40]]) { c.fillStyle = fill; c.beginPath(); c.arc(48, 48, r, 0, 2 * Math.PI); c.fill(); }
    c.fillStyle = "#111318"; c.font = "700 56px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillText(String(number), 48, 68);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }

  const many = (geometry, material, count) => { const m = new T.InstancedMesh(geometry, material, count); m.frustumCulled = false; return m; };
  const mesh = (geometry, material, [x, y, z], [w, h, d]) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.scale.set(w, h, d); return m; };
  const shapeOf = (points) => new T.Shape(points.map((p) => new T.Vector2(p[0], p[1])));
  const lying = (geometry, material, up) => { const m = new T.Mesh(geometry, material); m.rotation.x = -Math.PI / 2; m.position.y = up; return m; };

  /** Lights the walls of a house that this name means (sides.js) in this colour, in place of the ones before. Null puts the light out. */
  function light(layer, house, name, colour) {
    if (layer.wall === name) return;
    layer.wall = name;
    if (layer.glow) { layer.g.remove(layer.glow); layer.glow.geometry.dispose(); layer.glow = null; }
    const places = name ? wallsNamed(house, name).flatMap(({ a, b, out, high }) => {
      const at = ([x, y], up) => [x + out[0] * 0.2, up, -(y + out[1] * 0.2)], [low, right, top, left] = [at(a, 0), at(b, 0), at(b, high), at(a, high)];
      return [low, right, top, low, top, left].flat();
    }) : [];
    if (!places.length) return;
    const geometry = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(places, 3));
    layer.glow = new T.Mesh(geometry, wall(colour)); layer.glow.renderOrder = 5; layer.g.add(layer.glow);
  }

  const DRAW = {
    noise(points, { g, layer, house }) {
      const m = many(G.bar, bars(), points.length), c = new T.Color();
      const sides = points.map(([x, y, , side]) => side ?? sideAt(house, [x, y])), winds = points.map((p) => windAt(house, p)), isOn = (i, name) => sides[i] === name || winds[i] === name;
      points.forEach(([, , db], i) => m.setColorAt(i, c.set(colourOf(db, sides[i]))));
      m.castShadow = true; m.renderOrder = OVER_HOUSE; g.add(m);
      let start = null;
      layer.live = (t, heard) => (heard && !calm) || start === null || (!calm && t < start + 1.1); // the bars grow once, and beat while one side is heard
      // name: the wall that is heard or shown. beats: it is heard
      layer.tick = (t, name, beats = !!name) => {
        start ??= t;
        light(layer, house, name, points.some(([, , db], i) => db !== null && isOn(i, name)) ? SIDE[name] ?? SIDE.end : PALE);
        const grown = calm ? 1 : 1 - (1 - Math.min(1, (t - start) / 0.8)) ** 3;
        points.forEach(([x, y, db], i) => {
          const on = !name || isOn(i, name), beat = on && beats && !calm ? 1 + Math.sin(t * (3 + (i % 5)) + i) * 0.09 : 1, wide = on ? 1 : 0.55;
          stand(m.instanceMatrix.array, i, x, y, 0, [wide, Math.max(0.01, (db === null ? NO_VALUE : (db - 26) * 0.5) * grown * beat * (on ? 1 : 0.75)), wide]);
        });
        m.instanceMatrix.needsUpdate = true;
      };
    },
    pins(list, { g }) {
      for (const [x, y, colour, size = 1, tall = 34, number] of list) {
        const pole = mesh(G.pole, lit(colour), [x, tall / 2, -y], [0.55, tall, 0.55]);
        if (!number) {
          const ball = mesh(G.ball, lit(colour), [x, tall, -y], [4.6 * size, 4.6 * size, 4.6 * size]);
          ball.castShadow = true; g.add(ball, pole);
          continue;
        }
        const disc = new T.Sprite(head(number, colour));
        disc.center.set(0.5, 1); // it hangs from the point where the name's arrow ends (shows.js: marks), however far away it is
        disc.position.set(x, tall + 5 * size, -y); disc.scale.set(HEAD, HEAD, 1); disc.renderOrder = 20 - number; // the nearer place lies on top
        g.add(disc, pole);
      }
    },
    paths(list, { g }) {
      for (const [x, y, colour] of list) {
        const count = Math.floor(Math.hypot(x, y) / 9), m = many(G.step, over(colour, 0.95), count);
        for (let i = 0; i < count; i++) { const k = (i + 1) / (count + 0.4); stand(m.instanceMatrix.array, i, x * k, y * k, 0); m.instanceMatrix.array[i * 16 + 13] = 2; }
        m.renderOrder = 7; g.add(m);
      }
    },
    lines(list, { g, merge }) {
      for (const [points, colour, wide = 9] of list) {
        // merge: the police area's outline has a part for each corner, so its parts share one mesh. The trip's stay apart.
        const shared = merge && many(G.box, over(colour, 0.95), points.length - 1);
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]], east = b[0] - a[0], north = b[1] - a[1];
          const m = mesh(G.box, over(colour, 0.95), [(a[0] + b[0]) / 2, 2, -(a[1] + b[1]) / 2], [Math.hypot(east, north) + wide, 1, wide]);
          m.rotation.y = Math.atan2(north, east); m.renderOrder = 6;
          if (merge) { m.updateMatrix(); shared.setMatrixAt(i - 1, m.matrix); } else g.add(m);
        }
        if (merge) { shared.renderOrder = 6; g.add(shared); }
      }
    },
    dots(list, { g }) {
      for (const [x, y, colour, r = 11] of list) {
        const rim = mesh(G.disc, over("#ffffff"), [x, 3, -y], [r, 1, r]), dot = mesh(G.disc, over(colour), [x, 4, -y], [r * 0.6, 1, r * 0.6]);
        rim.renderOrder = 8; dot.renderOrder = 9; g.add(rim, dot);
      }
    },
    area(points, { g, own }) { const shape = new T.ShapeGeometry(shapeOf(points)); own.push(shape); g.add(lying(shape, area(), 0.6)); },
    sun(path, { g, layer, house }) {
      const R = isTall(house) ? 105 : 62, ball = mesh(G.sun, bright("#ffc64d"), [0, 0, 0], [R * 0.085, R * 0.085, R * 0.085]), m = many(G.hour, bright("#ffb52e"), path.length);
      const at = ([around, up]) => [house.at[0] + Math.sin(around) * Math.cos(up) * R, Math.sin(up) * R, -house.at[1] - Math.cos(around) * Math.cos(up) * R];
      path.forEach((p, i) => { const [x, y, z] = at(p); stand(m.instanceMatrix.array, i, x, -z, 0); m.instanceMatrix.array[i * 16 + 13] = y; });
      layer.sunAt = path[0];
      layer.tick = () => ball.position.set(...at(layer.sunAt));
      g.add(m, ball);
    },
    stack(shares, { g, own, layer, house }) {
      layer.stack = true; // the house itself is hidden
      const full = house.top - 3, roofs = roofsOf(house);
      let z = 0;
      for (const [share, colour] of shares) {
        for (const roof of roofs) {
          const shape = new T.ExtrudeGeometry(shapeOf(roof), { depth: Math.max(0.2, full * share - 0.35), bevelEnabled: false }), m = lying(shape, block(colour), z);
          own.push(shape); m.castShadow = m.receiveShadow = true; g.add(m);
        }
        z += full * share;
      }
    },
  };

  function clear(h) {
    if (!h?.layer) return;
    const { g, own } = h.layer;
    h.g.remove(g); g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); own.forEach((geometry) => geometry.dispose()); h.layer.glow?.geometry.dispose();
    h.layer = null;
  }
  return {
    clear,
    /** Shows one layer on a house, in place of the one before. what: see shows.js. Null clears it. */
    put(h, what) {
      clear(h);
      if (!what) return;
      const layer = h.layer = { g: new T.Group(), own: [], stack: false, sunAt: null, tick: null, live: null, wall: null, glow: null };
      for (const [name, data] of Object.entries(what)) DRAW[name](data, { g: layer.g, own: layer.own, layer, house: h.house, merge: !!what.area });
      h.g.add(layer.g);
    },
    /** One small thing of every look, to prepare the graphics card before a button is pressed. Those with a shadow have it here too. */
    samples() {
      const g = new T.Group(), one = (geometry, material, count) => (count ? many(geometry, material, 1) : new T.Mesh(geometry, material)), bar = one(G.bar, bars(), 1);
      const ball = one(G.ball, lit("#ff8a3d"));
      bar.setColorAt(0, new T.Color()); bar.castShadow = ball.castShadow = true;
      g.add(bar, ball, one(G.step, over("#ff8a3d", 0.95), 1), one(G.box, over("#ffb52e", 0.95)), one(G.hour, bright("#ffb52e"), 1), one(G.sun, bright("#ffc64d")));
      for (const o of g.children) o.frustumCulled = false;
      return g;
    },
    dispose() { for (const o of [...Object.values(G), ...kept.values()]) { o.map?.dispose(); o.dispose(); } },
  };
}
