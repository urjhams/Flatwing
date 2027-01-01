import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkUnits } from "../unit-data.js";
import { registerActions } from "../bridge/bridge-actions.js";

// The exact requests and answers of check_unit. The other side of the contract reads the same file.
const { now, cases } = JSON.parse(readFileSync(new URL("./fixtures/check_unit.json", import.meta.url), "utf8"));

/** What other sites get: the actions the bridge registers. */
function shared() {
  const actions = [];
  registerActions({ register: action => actions.push(action) });
  return actions;
}
const checkUnit = () => shared().find(action => action.name === "check_unit");

// Keywords the kit's bridge accepts (references/site_actions.md). "pattern" is not one of them.
const SUPPORTED = ["type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum",
  "minLength", "maxLength", "minItems", "maxItems", "format", "title", "description", "default"];

function keywords(schema) {
  return [...Object.keys(schema), ...Object.values(schema.properties ?? {}).flatMap(keywords),
    ...(schema.items ? keywords(schema.items) : [])];
}

/** Whether the bridge lets these refs through to the handler. */
function passes(schema, { refs }) {
  const { minItems = 0, maxItems = Infinity, items } = schema.properties.refs;
  return refs.length >= minItems && refs.length <= maxItems && refs.every(ref =>
    ref.length >= (items.minLength ?? 0) && ref.length <= (items.maxLength ?? Infinity) && (!items.enum || items.enum.includes(ref)));
}

// BH-009
// BH-026
for (const { name, request, answer } of cases) {
  test(`check_unit: ${name}`, async t => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
    assert.deepEqual(await checkUnits(structuredClone(request)), answer);
    assert.deepEqual(await checkUnit().execute(structuredClone(request)), answer);
  });
}

// BH-009
test("check_unit is the one shared action for every site: a read, over the bridge; the owner's two answers are shared beside it", () => {
  const actions = shared();
  assert.deepEqual(actions.map(action => action.name), ["check_unit", "answer_question", "answer_claim"]);
  const [{ effect, availability, callerOrigins }] = actions;
  assert.deepEqual({ effect, availability, callerOrigins }, { effect: "read", availability: "bridge", callerOrigins: ["*"] });
});

// BH-026
test("check_unit takes one to eight flat numbers and nothing else", () => {
  const { inputSchema } = checkUnit();
  assert.equal(inputSchema.type, "object");
  assert.equal(inputSchema.additionalProperties, false);
  assert.deepEqual(inputSchema.required, ["refs"]);
  assert.deepEqual(Object.keys(inputSchema.properties), ["refs"]);
  assert.equal(inputSchema.properties.refs.type, "array");
  assert.equal(inputSchema.properties.refs.items.type, "string");
  assert.equal(inputSchema.properties.refs.minItems, 1);
  assert.equal(inputSchema.properties.refs.maxItems, 8);
});

test("check_unit's schema uses only what the kit's bridge supports, so no pattern", () => {
  assert.deepEqual(keywords(checkUnit().inputSchema).filter(word => !SUPPORTED.includes(word)), []);
});

// An unknown or malformed number must reach the handler and get known false, not a schema error.
test("check_unit's schema lets every request of the fixture through", () => {
  const { inputSchema } = checkUnit();
  for (const { name, request } of cases) assert.ok(passes(inputSchema, request), name);
});

test("check_unit only reads: a caller that changes an answer changes nothing", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
  const { request, answer } = cases[0];
  const first = await checkUnits(structuredClone(request));
  Object.assign(first.units[0], { floor: 9, pets: "no" });
  assert.deepEqual(await checkUnits(structuredClone(request)), answer);
});
