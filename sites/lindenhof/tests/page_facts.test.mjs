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

test("the provider notice and the chat checkbox label are at least 17 px", () => {
  const css = file("styles.css");
  for (const selector of [".assistant .assistant-note", "#agent-app .ns-w-toggle"]) {
    const rules = [...css.matchAll(/^([^{}\n]+)\{([^}]*)\}/gm)].filter(rule => rule[1].trim() === selector);
    const sizes = rules.flatMap(rule => [...rule[2].matchAll(/font-size:\s*(\d+)px/g)].map(size => Number(size[1])));
    assert.ok(sizes.length && sizes.every(size => size >= 17), `${selector}: ${sizes}`);
  }
});
