// Three answers of the city's register of buildings, saved on 24 December 2026 for 300 m around a real address, with the
// fields geom, aog and bezgfk. Datenlizenz Deutschland Zero 2.0. `at` is the address point of the register.
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`fixtures/near/${name}.json`, import.meta.url), "utf8"));
export const ANSWERS = { kreuzberg: read("kreuzberg"), mitte: read("mitte"), spandau: read("spandau") };

const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout }; // stage.mjs has a clock of its own
/** A wait that ends: a promise that never settles fails the test, it does not hang it. */
export function within(promise, ms = 5000) {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = real.set(() => no(new Error("waited too long")), ms); })]).finally(() => real.clear(timer));
}
