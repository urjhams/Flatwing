// Lindenhof asks Flatwing for the city's facts of an address. The kit's bridge client is a
// stand-in: no frame opens and nothing is sent. The address and every figure are samples.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const STAND_IN = "export const ActionBridgeClient = function (url) { return globalThis.standInBridge(url); };";
registerHooks({
  resolve: (specifier, context, next) => specifier === "./runtime/action-transport.js"
    ? { url: `data:text/javascript,${encodeURIComponent(STAND_IN)}`, shortCircuit: true }
    : next(specifier, context),
});

const { PARTNER, addressFacts } = await import("../city.js");

const LIMIT = { timeout: 5000 };
const ADDRESS = "Erfundene Straße 1, 10000 Berlin";
const answer = () => JSON.parse(readFileSync(new URL("./fixtures/address_facts.json", import.meta.url), "utf8"));
const NO_ANSWER = { ok: false, reason: "Flatwing could not be reached. Try again later." };
const TOO_LATE = { ok: false, reason: "Flatwing did not answer in time. Try again later." };
const BAD_SHAPE = { ok: false, reason: "Flatwing sent an answer this page cannot read." };
const never = () => new Promise(() => {});

/** The bridge as the kit's client offers it: connect, request, dispose. */
function bridge({ connect = async () => {}, request = async () => answer() } = {}) {
  const calls = { urls: [], connect: [], request: [], disposed: 0 };
  globalThis.standInBridge = url => {
    calls.urls.push(url);
    return {
      connect: (...args) => { calls.connect.push(args); return connect(); },
      request: (...args) => { calls.request.push(args); return request(); },
      dispose: () => { calls.disposed += 1; },
    };
  };
  return calls;
}

// BH-020
test("the request goes to Flatwing's bridge, in a hidden frame, and carries only the address", LIMIT, async () => {
  const calls = bridge();
  await addressFacts(ADDRESS);
  assert.equal(PARTNER, "https://flatwing.pages.dev");
  assert.deepEqual(calls.urls, [`${PARTNER}/bridge/action-bridge.html`]);
  assert.deepEqual(calls.connect, [[]]);
  const [[type, payload]] = calls.request;
  assert.equal(calls.request.length, 1);
  assert.equal(type, "execute");
  const { requestId, ...sent } = payload;
  assert.match(requestId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(sent, { name: "address_facts", args: { address: ADDRESS }, slyData: {} });
  assert.equal(calls.disposed, 1);
});

test("an answer in the contract's shape is returned as it is", LIMIT, async () => {
  const value = answer();
  bridge({ request: async () => value });
  const facts = await addressFacts(ADDRESS);
  assert.equal(facts, value);
  assert.deepEqual(facts, answer());
});

test("a refusal gives its reason, cut short, and never throws", LIMIT, async () => {
  bridge({ request: async () => ({ ok: false, reason: "The register has no such address." }) });
  assert.deepEqual(await addressFacts(ADDRESS), { ok: false, reason: "Flatwing said no: The register has no such address." });
  bridge({ request: async () => ({ ok: false, reason: "x".repeat(1000) }) });
  assert.equal((await addressFacts(ADDRESS)).reason, `Flatwing said no: ${"x".repeat(300)}`);
  const calls = bridge({ request: async () => { throw new Error("Action is not exposed to this caller."); } });
  assert.deepEqual(await addressFacts(ADDRESS), NO_ANSWER);
  assert.equal(calls.disposed, 1);
});

test("an answer in a wrong shape gives a plain reason", LIMIT, async () => {
  const figure = answer().kitas;
  const wrong = [
    null, undefined, "quiet", 7, [], [figure], {}, { address: ADDRESS }, { ok: false },
    { kitas: 3 },
    { kitas: figure, noise: 55 },
    { kitas: figure, noise: null },
    { kitas: figure, noise: [figure] },
    { kitas: { value: 3, date: "2022" } },
    { kitas: { value: 3, source: "", date: "2022" } },
    { kitas: { source: "Sample source", date: "2022" } },
    { kitas: { value: 3, source: "Sample source" } },
    { kitas: { value: null, source: "Sample source" } },
  ];
  for (const value of wrong) {
    bridge({ request: async () => value });
    assert.deepEqual(await addressFacts(ADDRESS), BAD_SHAPE, JSON.stringify(value));
  }
});

test("a site that is down gives a plain reason", LIMIT, async () => {
  const calls = bridge({ connect: async () => { throw new Error("Action bridge unavailable."); } });
  assert.deepEqual(await addressFacts(ADDRESS), NO_ANSWER);
  assert.deepEqual(calls.request, []);
  assert.equal(calls.disposed, 1);
});

test("no answer within 30 seconds gives a plain reason and closes the bridge", LIMIT, async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const silent of [{ connect: never }, { request: never }]) {
    const calls = bridge(silent);
    let result;
    const asked = addressFacts(ADDRESS).then(value => { result = value; });
    const turn = () => new Promise(resolve => setImmediate(resolve));
    for (let i = 0; i < 5; i += 1) await turn();
    t.mock.timers.tick(29_999);
    await turn();
    assert.equal(result, undefined);
    t.mock.timers.tick(1);
    for (let i = 0; i < 5; i += 1) await turn();
    assert.deepEqual(result, TOO_LATE);
    assert.equal(calls.disposed, 1);
    await asked;
  }
});
