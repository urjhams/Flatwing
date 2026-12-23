// Writes prototype_city.json: roofs, noise, windows, house lines and map layers as the approved prototype makes them, by
// running its own lines (not ours) with small stand-ins for the page and three.js. Run it only if the prototype changes:
//   node sites/flatwing/js/world/tests/fixtures/make_city.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { mark } from "../mark.mjs";
const root = new URL("../../../../../../prototype/", import.meta.url), read = (f) => readFileSync(new URL(f, root), "utf8");
const app = read("app.js"), world = read("world.js");
const cut = (text, from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error("not in the prototype: " + (a < 0 ? from : to)); return text.slice(a, b); };
const { HM } = await import(new URL("homes.js", root)), { PLACES } = await import(new URL("places.js", root)), { FLATS } = await import(new URL("../sites/flatwing/js/flats.js", root));
const HOMES = new Function(cut(world, "const HOMES = {", "// sky, haze, light") + "return HOMES;")();
const tools = cut(world, "const n36", "// where each flat sits").replace("V = (x, y, z) => new T.Vector3(x, y, z), ", "");
const run = (names, body) => new Function(...names, tools + body);
const T = { Color: class { constructor(...c) { this.c = c; } } };

const windows = run(["D", "H", "T"], cut(world, "WARM = [", ";").replace("WARM", "const WARM") + "; const dir = [Math.sin(H.yaw), -Math.cos(H.yaw)], boxes = [], wins = [];" + cut(world, "for (let i = 0; i < D.B.length / 8", "const unit = new T.BoxGeometry") + "return { boxes, wins };");
const frame = run(["D", "HOMES", "id", "V"], cut(world, "const polys = D.M.slice(2)", "polys.forEach((q) => T.ShapeUtils") + "return { polys, tri, line };");
const noise = run(["D"], "const P = []; for (let i = 0; i < D.F.length / 6; i++) { " + cut(world, "const x = n36(D.F, i * 6) / 4 - 90", "const c = new T.Color(db < 45") + "} return P;");

const eur = (n) => n.toLocaleString("en-GB") + " €", esc = (t) => String(t), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const show = new Function("S", "K", "W", "PLACES", "HOMES", "FLATS", "calm", "esc", "clamp", "eur", "far", "performance",
  "const flat = () => FLATS.find((f) => f.id === S.at); let dirty;" + cut(app, "const near = (id, k)", ", times =") + ";" + cut(app, "const AREA = (id)", "const look = ") + cut(app, "const solar = (h)", "const clock = ") + cut(app, "let marks = [], sunT = 0;", "function openProp") + "return (id) => { showOnMap(id); return marks; };");

const out = { about: "Computed by the prototype's own code, see make_city.mjs", houses: {}, layers: {} };
for (const [id, H] of Object.entries(HOMES)) {
  const D = HM[H.hm], { boxes, wins } = windows(D, H, T), f = frame(D, HOMES, id, (x, y, z) => [x, y, z]);
  out.houses[id] = {
    roofs: f.polys, noise: noise(D), walls: mark(f.tri), lines: mark(f.line),
    boxes: mark(boxes.map((b) => [...b.p, b.a, ...b.s, b.aD, b.aB, b.aH, ...b.c.c])),
    windows: mark(wins.map((w) => [...w.p, w.a, w.aD, w.aB, w.aY])), lit: Object.fromEntries([...new Set(wins.map((w) => w.c))].sort().map((c) => [c, mark(wins.flatMap((w, i) => (w.c === c ? [[i + 1]] : [])))])),
  };
  out.layers[id] = {};
  for (const name of ["sun", "food", "kids", "green", "work", "safety", "money"]) {
    let what; const K = {}, marks = show({ at: id, hour: 12 }, K, { layer: (_, w) => (what = w) }, PLACES, HOMES, FLATS, true, esc, clamp, eur, (p) => Math.round(Math.hypot(p[1], p[2])), performance)(name);
    out.layers[id][name] = { what, marks, reach: K.reach ?? null, sunAt: K.sunAt };
  }
}
writeFileSync(new URL("prototype_city.json", import.meta.url), JSON.stringify(out).replace(/("(?:kreuzberg|karlshorst|marzahn|roofs|noise|walls|boxes|sun|food|kids|green|work|safety|money|layers)":)/g, "\n$1") + "\n");
