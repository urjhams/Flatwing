// Fix round 1 on pull request 15, the look of a typed address: the label Sample, the names in the 3D, the shops on the map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");
const px = (rule, property) => Number(new RegExp(`(?:^|;)${property}:(-?[\\d.]+)px`).exec(rule)?.[1]);

test("the label Sample is 14 px, sits half over its button's edge and takes no line", () => {
  const rule = declared("#tries em");
  assert.ok(px(rule, "font-size") >= 14, "text is at least 14 px");
  assert.ok(px(rule, "line-height") >= px(rule, "font-size"), "its line holds its letters");
  assert.equal(px(rule, "top"), -px(rule, "line-height") / 2, "its middle is on the button's edge");
  assert.match(rule, /position:absolute/);
});
