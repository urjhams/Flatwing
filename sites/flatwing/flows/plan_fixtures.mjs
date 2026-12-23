// The package's own drawings, read by its own reader, for the tests of the floor plan step.
import { readPng } from "../../../packages/plan-reader/tests/png.mjs";
import { readPicture } from "../../../packages/plan-reader/ui/plan_math.js";

const read = new Map();
export function readPlan(name, size = 72) {
  const key = `${name} ${size}`;
  if (!read.has(key)) {
    const image = readPng(new URL(`../../../packages/plan-reader/fixtures/plans/${name}.png`, import.meta.url));
    read.set(key, readPicture(image, { kind: "scan", size }).flat);
  }
  return structuredClone(read.get(key));
}
