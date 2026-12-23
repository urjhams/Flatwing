// Writes prototype.json: what the approved prototype itself computes, by running its own lines (not ours) with small
// stand-ins for the page and three.js. Run it only if the approved prototype changes:
//   node sites/flatwing/js/world/tests/fixtures/make_prototype.mjs
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../../../../prototype/", import.meta.url), read = (f) => readFileSync(new URL(f, root), "utf8");
const app = read("app.js"), world = read("world.js");
const cut = (text, from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error("not in the prototype: " + (a < 0 ? from : to)); return text.slice(a, b); };
const { PLACES } = await import(new URL("places.js", root));
const plan = JSON.parse(read("plans.json")).kreuz;

const HOMES = new Function(cut(world, "const HOMES = {", "// sky, haze, light") + "return HOMES;")();
const SCREENS = { phone: [390, 844, 447], phone_open: [390, 844, 778], desktop: [1280, 800, 0] };

function page([innerWidth, innerHeight, vis], S, now) {
  const K = { off: [0, 0], haze: 0 }, W = { S: K, U: { uWave: { value: 0 }, uClear: { value: 0 } }, shown: null, show(id) { this.shown = id; }, home: (id) => ({ spot: { rotation: { y: Math.atan2(HOMES[id].street[0], -HOMES[id].street[1]) } } }) };
  const el = { classList: { toggle() {}, contains: () => false }, style: {} };
  const body = cut(app, "const A = {}, K = W ? W.S : {},", "let flatK = 0").replace("K = W ? W.S : {}, ", "") + "let flatK = 0, zoom = 1, dirty = true, flying = null;"
    + cut(app, "const get = { wave", "const look = (v") + cut(app, "const PLACE_KM", "// ---------- the sheet");
  return new Function("W", "K", "S", "HOMES", "PLACES", "innerWidth", "innerHeight", "vis", "wide", "clamp", "calm", "$", "B", "performance",
    body + "return { shot, fly, set1, read1, ease, inout, soft, step: (k) => flying.step(k) };")(W, K, S, HOMES, PLACES, innerWidth, innerHeight, vis, () => innerWidth >= 860, (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), false, () => el, el, { now: () => now });
}

const out = { about: "Computed by the prototype's own code, see make_prototype.mjs", screens: {}, shots: {}, flights: {}, sky: {}, eyes: [], fog: [], glow: [] };
for (const [name, size] of Object.entries(SCREENS)) {
  out.screens[name] = { width: size[0], height: size[1], sheet: size[2] };
  out.shots[name] = {};
  for (const id in HOMES) {
    const p = page(size, { at: id, plan: { kreuzberg: { F: plan } } }, 0);
    out.shots[name][id] = Object.fromEntries(["land", "city", "house", "sun", "near", "work", "area", "stack", ...(id === "kreuzberg" ? ["flat"] : [])].map((v) => [v, p.shot(v, id)]));
  }
}
// the houses around, and the ones that sink in front of the flat
const around = new Function("D", "H", "n36", "T", "rnd", "const dir = [Math.sin(H.yaw), -Math.cos(H.yaw)], boxes = [];" + cut(world, "for (let i = 0; i < D.B.length / 8", "const seen = dist") + "} return boxes;");
const { HM } = await import(new URL("homes.js", root));
out.around = Object.fromEntries(Object.entries(HOMES).map(([id, H]) => {
  const all = around(HM[H.hm], H, (t, i, l = 2) => parseInt(t.slice(i, i + l), 36), { Color: class {} }, () => 0), sum = (f) => all.reduce((s, b) => s + f(b), 0);
  return [id, { boxes: all.length, sinking: sum((b) => b.aB), dist: sum((b) => b.aD), volume: sum((b) => b.s[0] * b.s[1] * b.s[2]), first: { x: all[0].p[0], y: -all[0].p[2], w: all[0].s[0], h: all[0].s[1], d: all[0].s[2], a: all[0].a } }];
}));

const KEYS = ["yaw", "pitch", "dist", "offx", "offy", "glass", "flat", "clear", "lx", "lz", "haze"];
for (const [name, from, to, view, night] of [["here", "kreuzberg", "kreuzberg", "land", false], ["there", "kreuzberg", "marzahn", "house", false], ["there_at_night", "marzahn", "karlshorst", "house", true]]) {
  const p = page(SCREENS.phone, { at: to, night, plan: {} }, 0);
  for (const [k, v] of Object.entries(p.shot(view, from))) p.set1(k, v);
  p.fly(from, to, 3000);
  out.flights[name] = { from, to, view, night, steps: [0, 0.1, 0.25, 0.4, 0.42, 0.5, 0.75, 0.9, 1].map((k) => { p.step(k); return [k, Object.fromEntries(KEYS.map((q) => [q, p.read1(q)]))]; }) };
}

// three.js colours: linear light inside, sRGB outside, by the formula of the standard
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
class Color { constructor(h) { this.v = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)); } lerp(b, t) { this.v = this.v.map((c, i) => c + (b.v[i] - c) * t); return this; } hex() { return "#" + this.v.map((c) => Math.round(srgb(c) * 255).toString(16).padStart(2, "0")).join(""); } }
const tools = cut(world, "const n36", "const rnd") + cut(world, "const SKY = [", "const polysOf");
const small = tools.replace(/V = \(x, y, z\) => new T\.Vector3\(x, y, z\), /, "");
const col = new Function("T", small + "return col;")({ Color });
for (const k of [0, 0.25, 0.5, 0.75, 1]) out.sky[k] = Object.fromEntries(["top", "low", "fog", "base", "ground", "hemi", "sun", "hemiI", "sunI", "el"].map((key) => { const c = col(k, key); return [key, c.hex ? c.hex() : c]; }));

const vec = (x, y, z) => ({ x, y, z, clone() { return vec(this.x, this.y, this.z); }, add(b) { this.x += b.x; this.y += b.y; this.z += b.z; return this; } });
const eye = new Function("S", "h", "flat", "V", "cam", small + cut(world, "const at = h.spot.position.clone()", "cam.setViewOffset") );
for (const [name, view] of [["kreuzberg", "land"], ["kreuzberg", "flat"], ["marzahn", "house"], ["karlshorst", "near"], ["marzahn", "work"]]) {
  const S = out.shots.phone[name][view], H = HOMES[name], cam = { position: { set: (...p) => (cam.at = p) }, lookAt: (t) => (cam.target = [t.x, t.y, t.z]) };
  eye(S, { H, spot: { position: vec(H.at[0], H.z, -H.at[1]) } }, S.flat, vec, cam);
  out.eyes.push({ house: name, view, position: cam.at, target: cam.target, near: cam.near, far: cam.far });
}
const fog = new Function("S", "k", "sc", small + cut(world, "sc.fog.near = S.dist", "wallM.color.copy")), glow = new Function("S", "k", "flat", "h", small + "const nightK" + cut(world, "const nightK", ", near = Math.max(S.glass").slice(13) + ";" + cut(world, "const far = clamp((S.dist - 90)", "if (h.flat) { const f"));
for (const k of [0, 0.3, 1]) for (const dist of [80, 236, 430]) for (const haze of [0, 0.5, 1]) {
  const sc = { fog: {} }; fog({ dist, haze }, k, sc); out.fog.push([k, dist, haze, sc.fog.near, sc.fog.far]);
  const h = { glow: { material: {}, scale: { setScalar(v) { h.size = v; } } }, lamp: {} }; glow({ dist, haze }, k, 0, h); out.glow.push([k, dist, haze, h.glow.material.opacity, h.size, h.lamp.intensity]);
}
writeFileSync(new URL("prototype.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
