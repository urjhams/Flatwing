// Two checks of the old flows/tour.test.mjs that hold after the tour is gone (31 December 2026): the recorded
// address in fixtures/recorded_address.json, which many browser tests use, and what the 3D says about a picture on its way.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers";
import { createState } from "../js/ui/store.js";
import { createBridge } from "../js/ui/world_bridge.js";

const LIMIT = { timeout: 20_000 };
const RECORD = JSON.parse(readFileSync(new URL("./fixtures/recorded_address.json", import.meta.url), "utf8"));
/** No wait of a test is for ever: 5 s of the real clock. */
async function within(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = realTimeout(() => reject(new Error("waited too long")), 5000); })]);
  } finally {
    clearTimeout(timer);
  }
}

test("what is recorded carries its sources, its dates and the licence", () => {
  assert.equal(RECORD.recorded, "2026-12-25");
  assert.match(RECORD.licence, /Datenlizenz Deutschland Zero 2\.0/);
  assert.equal(RECORD.address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
  for (const [key, figure] of Object.entries(RECORD.facts)) {
    if (["hints", "hintsUnread"].includes(key)) continue;
    for (const one of key === "crime" ? Object.values(figure) : [figure]) {
      assert.ok(one.source, key + " has a source");
      assert.ok(one.value !== null, key + " has a value");
      assert.ok(one.date || one.reason === "date not known", key + " has a date or says that it has none");
    }
  }
  assert.deepEqual(RECORD.demo.units, [{ ref: "WS-102", known: false, as_of: "2026-12-25" }]);
});

test("the world says whether the picture of a flat is still on its way", LIMIT, async () => {
  let ready, busy = false, seen = false;
  const world = { setSheet() {}, home() {}, showLayer() {}, look() {}, setFlat() {}, setFloorSign() {}, flyTo: () => new Promise(() => {}), shows: () => seen, get busy() { return busy; } };
  const make = (load) => createBridge({ canvas: { hidden: true, style: {} }, meta: {}, load });
  const bridge = make(async () => ({ mountWorld: (_, { onReady }) => { ready = onReady; return world; } })), state = createState(), flat = state.flats[1];
  assert.equal(bridge.arriving(flat), true, "it loads");
  await within(bridge.start(state));
  bridge.update({ ...state, at: flat.id });
  assert.equal(bridge.arriving(flat), true, "no first picture yet");
  ready();
  assert.equal(bridge.arriving(flat), true, "in the haze");
  seen = busy = true;
  assert.equal(bridge.arriving(flat), true, "it still moves");
  busy = false;
  assert.equal(bridge.arriving(flat), false, "there");
  assert.equal(bridge.arriving({ id: "x", address: {}, city: { house: { value: null, why: "none" } } }), false, "it has no picture in 3D");
  assert.equal(bridge.arriving(undefined), false);
  const none = make(async () => { throw new Error("no WebGL"); });
  await within(none.start(state));
  assert.equal(none.arriving(flat), false, "no 3D in this browser");
});
