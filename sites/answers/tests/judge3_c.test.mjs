// Judge round 3, task C: the answers site folds the kit's AI settings under one plain line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");

test("the AI settings are folded under one plain line, closed until opened", () => {
  const fold = /<details id="technical">\s*<summary>Technical details<\/summary>\s*<div data-ns-slot="settings"><\/div>\s*<\/details>/;
  assert.match(read("index.html"), fold);
});

test("a visitor who has to enter a key finds the fold already open", () => {
  assert.match(read("site.js"), /if \(needsKey\) document\.querySelector\("#technical"\)\?\.setAttribute\("open", ""\);/);
});
