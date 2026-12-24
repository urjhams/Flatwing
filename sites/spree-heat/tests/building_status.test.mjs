// building_status: the one action of Spree Heat, on the page and for every other site.
import test from "node:test";
import assert from "node:assert/strict";
import { BUILDING_STATUS, buildingStatus } from "../heat-data.js";
import { registerActions as registerShared } from "../bridge/bridge-actions.js";
import { registerActions as registerOnPage } from "../site-actions.js";
import { checkUnits } from "../../lindenhof/unit-data.js";

const NOW = Date.parse("2026-12-24T10:00:00Z");
const RUNNING = { building: "LH-1", known: true, kind: "gas", heating: "running", since: null, by: "Spree Heat", as_of: "2026-12-24" };
const FAULT = { building: "LH-7", known: true, kind: "district heating", heating: "fault", since: "2026-12-22", by: "Spree Heat", as_of: "2026-12-24" };
const REFUSAL = { ok: false, reason: "Give one building code, such as LH-1." };

const registered = register => {
  const actions = [];
  register({ register: action => actions.push(action) });
  return actions;
};

/** The same question to the function, to the page's action and to the shared action. */
async function everyDoor(request) {
  const [page] = registered(registerOnPage);
  const [shared] = registered(registerShared);
  return [buildingStatus(request), await page.execute(request), await shared.execute(request)];
}

for (const [name, building, answer] of [
  ["a building where the heating runs", "LH-1", RUNNING],
  ["a building with a fault says since when", "LH-7", FAULT],
  ["an unknown building is known false and nothing else", "LH-9", { building: "LH-9", known: false }],
  ["a word every object has is no building", "constructor", { building: "constructor", known: false }],
]) {
  test(name, async t => {
    t.mock.timers.enable({ apis: ["Date"], now: NOW });
    for (const got of await everyDoor({ building })) assert.deepEqual(got, answer);
  });
}

test("a code typed in another case is found, and answered with the stored code", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  for (const building of ["lh-7", "Lh-7"]) {
    for (const got of await everyDoor({ building })) assert.deepEqual(got, FAULT, building);
  }
  assert.deepEqual(buildingStatus({ building: "lh-9" }), { building: "lh-9", known: false });
});

test("bad input is refused with a reason, and nothing of it is repeated", async () => {
  const bad = [undefined, null, {}, { building: 7 }, { building: ["LH-1"] }, { building: "" }, { building: " LH-1" },
    { building: "L".repeat(21) }, { building: "LH-1, and my budget is 900" }, { building: "anna@example.org" }];
  for (const request of bad) {
    for (const got of await everyDoor(request)) assert.deepEqual(got, REFUSAL, JSON.stringify(request));
  }
});

test("a code of 20 characters is read, and one of 21 is refused", async () => {
  const longest = "L".repeat(20);
  for (const got of await everyDoor({ building: longest })) assert.deepEqual(got, { building: longest, known: false });
  for (const got of await everyDoor({ building: longest + "L" })) assert.deepEqual(got, REFUSAL);
});

test("only the building code is read from the request", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const read = [];
  const request = new Proxy({ building: "LH-1", name: "a sample name", budget: 900, ranking: ["WS-101"] }, {
    get: (target, key) => (read.push(key), target[key]),
    ownKeys: () => assert.fail("the request was listed"),
    has: (_, key) => assert.fail(`the request was asked for ${String(key)}`),
  });
  assert.deepEqual(buildingStatus(request), RUNNING);
  assert.deepEqual(read, ["building"]);
});

test("a caller that changes an answer changes nothing", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  buildingStatus({ building: "LH-1" }).heating = "fault";
  assert.deepEqual(buildingStatus({ building: "LH-1" }), RUNNING);
});

test("the chain works: flat number, building code from Lindenhof, heating answer", () => {
  const [unit] = checkUnits({ refs: ["WS-101"] }).units;
  assert.equal(buildingStatus({ building: unit.building }).heating, "running");
});

test("the page's assistant gets one local read", () => {
  const actions = registered(registerOnPage);
  assert.deepEqual(actions.map(action => [action.name, action.effect, action.availability ?? "local-only"]),
    [["building_status", "read", "local-only"]]);
});

test("building_status is the one shared action: a read, over the bridge, for every site", () => {
  const actions = registered(registerShared);
  assert.deepEqual(actions.map(action => [action.name, action.effect, action.availability, action.callerOrigins]),
    [["building_status", "read", "bridge", ["*"]]]);
});

test("the schema takes one building code and nothing else", () => {
  const { inputSchema } = BUILDING_STATUS;
  assert.equal(inputSchema.type, "object");
  assert.equal(inputSchema.additionalProperties, false);
  assert.deepEqual(inputSchema.required, ["building"]);
  assert.deepEqual(Object.keys(inputSchema.properties), ["building"]);
  assert.equal(inputSchema.properties.building.type, "string");
});
