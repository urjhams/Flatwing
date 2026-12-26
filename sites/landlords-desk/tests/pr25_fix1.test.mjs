// Pull request 25, fix round 1: the example in the desk's field can be read in both colour schemes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const roots = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(([, body]) => Object.fromEntries([...body.matchAll(/--(\w+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])));

/** [red, green, blue, share] of #rrggbb or rgba(). */
const parts = (colour) => (colour[0] === "#" ? [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16)).concat(1) : colour.match(/[\d.]+/g).map(Number));
const over = (front, back) => front.slice(0, 3).map((one, i) => one * front[3] + back[i] * (1 - front[3]));
const light = rgb => rgb.map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (one, two) => { const [dark, bright] = [light(one), light(two)].sort((a, b) => a - b); return (bright + 0.05) / (dark + 0.05); };

// BH-022
test("the placeholder of the desk's field has the second ink at full opacity: at least 4.5 to 1 in both schemes", () => {
  const rule = /input::placeholder\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /color:\s*var\(--ink2\)/);
  assert.match(rule, /opacity:\s*1\b/);
  assert.equal(roots.length, 2, "the light and the dark scheme");
  for (const scheme of [roots[0], { ...roots[0], ...roots[1] }]) {
    const field = over(parts(scheme.fill), parts(scheme.card)), seen = contrast(parts(scheme.ink2).slice(0, 3), field);
    assert.ok(seen >= 4.5, `${seen.toFixed(2)} to 1 on ${scheme.card}`);
  }
});
