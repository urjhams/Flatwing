// Three answers of the city's register of buildings, saved on 24 December 2026 for 300 m around a real address, with the
// fields geom, aog and bezgfk. Datenlizenz Deutschland Zero 2.0. `at` is the address point of the register.
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`fixtures/near/${name}.json`, import.meta.url), "utf8"));
export const ANSWERS = { kreuzberg: read("kreuzberg"), mitte: read("mitte"), spandau: read("spandau") };
/** Three houses that are hard to look at, 150 m around each: a corner, an L of 60 by 85 m, a slab of 140 m with 19 floors. */
export const HOUSES = { strausberger: read("strausberger"), karlmarx: read("karlmarx"), flatow: read("flatow") };

const partsOf = ({ geometry: g }) => (g?.type === "MultiPolygon" ? g.coordinates : g ? [g.coordinates] : []);
const reaches = (feature, [x, y], metres) => partsOf(feature).some(([ring]) => ring.some(([ax, ay], i) => {
  const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy) <= metres;
}));
/** The register for one saved answer: it reads the filter of the request like the city's server. asked: every request. */
export function registerOf({ features }) {
  const asked = [];
  return { asked, get: async (url) => {
    asked.push(url);
    const [inside, without] = [...new URL(url).searchParams.get("cql_filter").matchAll(/DWITHIN\(geom,POINT\((\S+) (\S+)\),(\d+),meters\)/g)].map(([, x, y, metres]) => [[+x, +y], +metres]);
    return { features: features.filter((f) => reaches(f, ...inside) && !(without && reaches(f, ...without))) };
  } };
}

const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout }; // stage.mjs has a clock of its own
/** A wait that ends: a promise that never settles fails the test, it does not hang it. */
export function within(promise, ms = 5000) {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = real.set(() => no(new Error("waited too long")), ms); })]).finally(() => real.clear(timer));
}
