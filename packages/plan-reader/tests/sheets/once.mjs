// draw(), once per sheet and test file. A copy each time, so a test may paint on what it gets.
import { draw } from "./draw.mjs";

const drawn = new Map();
export async function drawOnce(sheet) {
  const key = JSON.stringify(sheet);
  if (!drawn.has(key)) drawn.set(key, draw(sheet));
  return structuredClone(await drawn.get(key));
}
