import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "../scripts/waiting.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const cases = () => JSON.parse(read("./cases.json"));
const FUNCTIONS = ["F1", "F2", "F3", "F4", "F5", "F6"];

test("BH-290 the set holds 100 cases, each with its input, expected answer and function, for F1 to F6", () => {
  const all = cases();
  assert.equal(all.length, 100);
  for (const one of all) {
    assert.ok(one.input && one.expected !== undefined && one.expected !== null, JSON.stringify(one));
    assert.ok(FUNCTIONS.includes(one.function), `function: ${one.function}`);
  }
  assert.deepEqual([...new Set(all.map((one) => one.function))].sort(), FUNCTIONS);
});

test("BH-291 every case names the behaviour or contract its expected answer rests on, not the code", () => {
  const behaviours = read("../docs/agent/BEHAVIORS.md"), contracts = read("../docs/agent/CONTRACTS.md");
  const known = new Set([
    ...[...behaviours.matchAll(/^## (BH-\d{3})\b/gm)].map((m) => m[1]),
    ...[...contracts.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]),
  ]);
  for (const one of cases()) assert.ok(known.has(one.source), `source: ${one.source}`);
  // A file of eval/ that loads the set takes nothing from sites/.
  const loaders = readdirSync(new URL("./", import.meta.url), { recursive: true })
    .filter((name) => /\.[cm]?js$/.test(name) && !name.endsWith(".test.mjs"))
    .filter((name) => read(`./${name}`).includes("cases.json"));
  for (const name of loaders) assert.doesNotMatch(read(`./${name}`), /(?:from|import\s*\(?)\s*["'][^"']*sites\//, name);
});

test("BH-292 not known is in the set: a claim to ask, and a flat Lindenhof does not know", () => {
  const all = cases();
  assert.ok(all.some((one) => one.function === "F1" && one.expected.claims?.some((c) => c.result === "ask")), "no claim expects ask");
  const unknown = all.filter((one) => ["F2", "F3", "F5"].includes(one.function) && one.input.ref === "WS-102");
  assert.ok(unknown.some((one) => one.expected.known === false), "no case expects that Lindenhof does not know WS-102");
  for (const one of unknown) {
    assert.equal(one.expected.known, false, JSON.stringify(one));
    assert.ok(!("statement" in one.expected) && !("fits" in one.expected), "no contradiction for WS-102");
  }
});
