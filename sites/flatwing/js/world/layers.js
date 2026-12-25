// What a button shows in the city: noise bars, the sun, the trip, pins, the police area, the cost as a stack.
// The data comes from shows.js. Sizes and colours are prototype/world.js (layer).
import * as T from "three";
import { isTall } from "./houses.js";
import { roofsOf, stand } from "./fronts.js";

const HEAD = 0.0165; // a numbered head, by the height of the screen: 26 px on a phone of 844 px
const LOUD = 53, QUIET = 45; // dB: from here on red, below this green

export function createLayers() {
  const G = {
    bar: new T.CylinderGeometry(0.62, 0.62, 1, 12).translate(0, 0.5, 0), ball: new T.SphereGeometry(1, 20, 14), pole: new T.CylinderGeometry(1, 1, 1, 8),
    step: new T.SphereGeometry(1.9, 10, 8), box: new T.BoxGeometry(1, 1, 1), disc: new T.CylinderGeometry(1, 1, 2, 24), hour: new T.SphereGeometry(1.5, 8, 6), sun: new T.SphereGeometry(1, 24, 18),
  };
  const kept = new Map(); // one material for each look, kept until dispose(): so a button is quick the second time
  const once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
  const over = (color, opacity = 1) => once(`over ${color} ${opacity}`, () => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, fog: false }));
  const lit = (color) => once(`lit ${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.25 }));
  const block = (color) => once(`block ${color}`, () => new T.MeshStandardMaterial({ color, roughness: 0.8 }));
  const bright = (color) => once(`bright ${color}`, () => new T.MeshBasicMaterial({ color, fog: false }));
  const bars = () => once("bars", () => new T.MeshStandardMaterial({ roughness: 0.5 }));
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

  const DRAW = {
    noise(points, { g, layer }) {
      const m = many(G.bar, bars(), points.length), c = new T.Color();
      points.forEach(([, , db], i) => m.setColorAt(i, c.set(db < QUIET ? "#2fae78" : db < LOUD ? "#ffb52e" : "#ee5a2a")));
      m.castShadow = true; g.add(m);
      let start = null;
      layer.live = (t, side) => side || start === null || t < start + 1.1; // the bars grow once, and beat while one side is heard
      layer.tick = (t, side) => {
        start ??= t;
        const grown = 1 - (1 - Math.min(1, (t - start) / 0.8)) ** 3;
        points.forEach(([x, y, db], i) => {
          const on = !side || (side === "street" ? db >= LOUD : db < QUIET), beat = on && side ? 1 + Math.sin(t * (3 + (i % 5)) + i) * 0.09 : 1, wide = on ? 1 : 0.55;
          stand(m.instanceMatrix.array, i, x, y, 0, [wide, Math.max(0.01, (db - 26) * 0.5 * grown * beat * (on ? 1 : 0.75)), wide]);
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
    lines(list, { g }) {
      for (const [points, colour, wide = 9] of list) for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]], east = b[0] - a[0], north = b[1] - a[1];
        const m = mesh(G.box, over(colour, 0.95), [(a[0] + b[0]) / 2, 2, -(a[1] + b[1]) / 2], [Math.hypot(east, north) + wide, 1, wide]);
        m.rotation.y = Math.atan2(north, east); m.renderOrder = 6; g.add(m);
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
    h.g.remove(g); g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); own.forEach((geometry) => geometry.dispose());
    h.layer = null;
  }
  return {
    clear,
    /** Shows one layer on a house, in place of the one before. what: see shows.js. Null clears it. */
    put(h, what) {
      clear(h);
      if (!what) return;
      const layer = h.layer = { g: new T.Group(), own: [], stack: false, sunAt: null, tick: null, live: null };
      for (const [name, data] of Object.entries(what)) DRAW[name](data, { g: layer.g, own: layer.own, layer, house: h.house });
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
