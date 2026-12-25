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
// The fixture has the shape of Flatwing's address_facts answer, built by hand from
// sites/flatwing/agents/address_facts.js and the figures of sites/flatwing/js/berlin.js at commit 97db86b.
// Field names, source strings, the two fixed dates and the "counted" sentence are the real ones. The address,
// the names and every value are invented.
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

test("the answer Flatwing really gives is returned as it is", LIMIT, async () => {
  const value = answer();
  bridge({ request: async () => value });
  const facts = await addressFacts(ADDRESS);
  assert.equal(facts, value);
  assert.deepEqual(facts, answer());
});

test("a figure the city did not give is an answer too, with its reason", LIMIT, async () => {
  const { source } = answer().kitas;
  for (const figure of [
    { value: null, source, reason: "the source could not be read" },
    { value: null, source, date: null, reason: "the source has no figure for this place" },
    { value: null, source, date: "2022", reason: "the source has no figure for this place" },
  ]) {
    const value = answer();
    value.noise = value.safety.area = value.safety.berlin = figure;
    value.transport = { to: "Alexanderplatz", ...figure };
    bridge({ request: async () => value });
    assert.equal(await addressFacts(ADDRESS), value, JSON.stringify(figure));
  }
});

test("a refusal gives its reason, cut short, and never throws", LIMIT, async () => {
  bridge({ request: async () => ({ ok: false, reason: "The city's address register has no such address." }) });
  assert.deepEqual(await addressFacts(ADDRESS), { ok: false, reason: "Flatwing said no: The city's address register has no such address." });
  bridge({ request: async () => ({ ok: false, reason: "x".repeat(1000) }) });
  assert.equal((await addressFacts(ADDRESS)).reason, `Flatwing said no: ${"x".repeat(300)}`);
  const calls = bridge({ request: async () => { throw new Error("Action is not exposed to this caller."); } });
  assert.deepEqual(await addressFacts(ADDRESS), NO_ANSWER);
  assert.equal(calls.disposed, 1);
});

test("a refusal with several matches passes its reason on", LIMIT, async () => {
  const reason = "That address exists more than once. Add the postcode.";
  bridge({ request: async () => ({ ok: false, reason, matches: [ADDRESS, "Erfundene Straße 1, 10001 Berlin"] }) });
  assert.deepEqual(await addressFacts(ADDRESS), { ok: false, reason: `Flatwing said no: ${reason} It names "${ADDRESS}", "Erfundene Straße 1, 10001 Berlin".` });
});

// BH-020
test("a refusal names at most three of the addresses Flatwing offers, as escaped text, each cut short", LIMIT, async () => {
  const reason = "The register has this street and number under another postcode.";
  const refusal = async (matches) => {
    bridge({ request: async () => ({ ok: false, reason, matches }) });
    return (await addressFacts(ADDRESS)).reason;
  };
  assert.equal(await refusal(['<b>"A"\nnow', 7, { label: "no" }, "B", "C", "D"]), `Flatwing said no: ${reason} It names "&lt;b&gt;\\"A\\"\\nnow", "B", "C".`);
  assert.equal(await refusal(["y".repeat(500)]), `Flatwing said no: ${reason} It names "${"y".repeat(100)}".`);
  for (const nothing of [[], "Erfundene Straße 1", [7], undefined]) assert.equal(await refusal(nothing), `Flatwing said no: ${reason}`, JSON.stringify(nothing));
});

/** Each change makes the real answer wrong in one way. */
const WRONG = {
  "ok is missing": a => { delete a.ok; },
  "ok is not true": a => { a.ok = "true"; },
  "ok is false without a reason": a => { a.ok = false; },
  "the address is missing": a => { delete a.address; },
  "noise is missing": a => { delete a.noise; },
  "kitas is missing": a => { delete a.kitas; },
  "school is missing": a => { delete a.school; },
  "transport is missing": a => { delete a.transport; },
  "transport does not say where to": a => { delete a.transport.to; },
  "safety is missing": a => { delete a.safety; },
  "safety does not say what is counted": a => { delete a.safety.counted; },
  "safety has no area": a => { delete a.safety.area; },
  "safety has no Berlin": a => { delete a.safety.berlin; },
  "a figure is a bare number": a => { a.kitas = 3; },
  "a figure is null": a => { a.noise = null; },
  "a figure is a list": a => { a.school = [a.school]; },
  "a figure has no source": a => { delete a.noise.source; },
  "a figure has an empty source": a => { a.school.source = ""; },
  "a figure has no value": a => { delete a.kitas.value; },
  "a figure has a value and no date": a => { delete a.noise.date; },
  "a figure has a null date and no reason": a => { delete a.kitas.reason; },
  "a figure without value gives no reason": a => { a.school.value = null; },
  "the way has no source": a => { delete a.transport.source; },
  "the area figure has no source": a => { delete a.safety.area.source; },
  "the Berlin figure has no date": a => { delete a.safety.berlin.date; },
  "a bare number stands beside the figures": a => { a.rent = 900; },
};

test("an answer in a wrong shape gives a plain reason", LIMIT, async () => {
  const wrong = [null, undefined, "quiet", 7, [], [answer()], {}, { ok: true }].map(value => [JSON.stringify(value), value]);
  for (const [name, spoil] of Object.entries(WRONG)) {
    const value = answer();
    spoil(value);
    wrong.push([name, value]);
  }
  for (const [name, value] of wrong) {
    bridge({ request: async () => value });
    assert.deepEqual(await addressFacts(ADDRESS), BAD_SHAPE, name);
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
