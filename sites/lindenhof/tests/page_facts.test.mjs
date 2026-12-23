// What the page a person reads says, checked against the data the assistant answers from.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UNITS } from "../unit-data.js";

const file = name => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

// BH-009
test("the page gives the floor and bedroom side that the data holds", () => {
  const text = file("index.html").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const flat = UNITS.get("WS-101");
  assert.ok(text.includes(`Floor: ${flat.floor} Bedroom: to the ${flat.bedroom} `));
});
