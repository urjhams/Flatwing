import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carelessSheets } from "./careless_shared.mjs";

// The plan step with corners that nobody put exactly. Same seeded offsets as careless.test.mjs: up to 60 px in a photo 1200 px wide.
// The folded sheets are here, the screens in plan_step_careless_screen.test.mjs.
carelessSheets("fold");

// BH-044
test("the README shows the path for photos and claims no phone photos", () => {
  const text = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8"), readme = text("README.md");
  assert.ok(readme.includes("toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), size)"), "the line for photos is missing");
  assert.doesNotMatch(readme, /phone photo/i);
  assert.doesNotMatch(text("demo/index.html"), /phone photo/i);
  assert.match(readme, /curl/i, "it must say that a curled sheet does not work");
});
