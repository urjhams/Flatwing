// BH-192, BH-193: the camera goes from claim to claim. The clock is the test's own: tick(ms).
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";
import { houseFrom } from "../houses.js";

const E = 400000, N = 5800000;
const outline = [[E - 10, N - 6], [E + 10, N - 6], [E + 10, N + 6], [E - 10, N + 6]];
const house = houseFrom({ id: "h1", centre: [E, N], outline, floors: 5, floor: 2, street: [0, -1] });
const size = { quote: "Wohnfläche: 58 m²", kind: "size", place: "flat" };
const roof = { quote: "Dachterrasse für alle", kind: "balcony", place: "roof" };
const quiet = { quote: "ruhig zum Hof", kind: "quiet", place: "yard side" };
const pets = { quote: "Keine Haustiere", kind: "pets", place: "about you" };

async function start() {
  const { createClaimStops } = await import("../claim_stops.js");
  const { pinsOf } = await import("../pins.js");
  const stops = createClaimStops(house, 2);
  let now = 0;
  stops.tick(now);
  return {
    stops,
    pin: (claim) => pinsOf(house, 2, [claim]).pins[0].at,
    run(ms) { for (const end = now + ms; now < end;) stops.tick((now = Math.min(end, now + 50))); },
  };
}
const same = (got, want, what) => got.forEach((value, i) => assert.ok(Math.abs(value - want[i]) < 0.01, `${what}: ${got} is not ${want}`));
const quotes = (stops) => stops.labels().map((label) => label.quote);

test("BH-192 the camera stops at a claim and shows its label", async () => {
  const { stops, pin, run } = await start();
  stops.add(size); run(5000);
  same(stops.camera().target, pin(size), "the camera looks at the first claim");
  assert.deepEqual(quotes(stops), [size.quote]);
  assert.equal(stops.labels()[0].result, undefined, "no result word before lane check gave one");
  stops.add(roof); run(5000);
  same(stops.camera().target, pin(roof), "then at the next claim");
  assert.deepEqual(quotes(stops), [size.quote, roof.quote]);
  stops.add(pets); run(5000);
  same(stops.camera().target, pin(roof), "a claim about you does not move the camera");
  assert.deepEqual(quotes(stops), [size.quote, roof.quote]);
  stops.add({ ...size, result: "differs" });
  assert.deepEqual(quotes(stops), [size.quote, roof.quote], "the same claim has one label");
  assert.equal(stops.labels()[0].result, "differs");
  const rent = { quote: "Kaltmiete: 1.080 €", kind: "rent", place: "flat", result: "differs", source: "Berliner Mietspiegel 2026" };
  stops.add(rent);
  const label = JSON.stringify(stops.labels().find((l) => l.quote === rent.quote));
  assert.ok(label.includes("above the official range"), label);
  assert.ok(!label.includes("differs"), label);
});

test("BH-193 a tap stops the camera", async () => {
  const { stops, pin, run } = await start();
  stops.add(size); run(5000);
  stops.add(roof); stops.add(quiet);
  const atFirst = structuredClone(stops.camera());
  run(100);
  assert.notDeepEqual(stops.camera(), atFirst, "premise: the camera is on its way");
  stops.tap();
  const stopped = structuredClone(stops.camera()), labels = quotes(stops);
  assert.notDeepEqual(stopped.target, pin(quiet), "premise: not yet at the last claim");
  run(20000);
  same(stops.camera().position, stopped.position, "the camera stays where it is");
  same(stops.camera().target, stopped.target, "it looks where it looked");
  for (const quote of labels) assert.ok(quotes(stops).includes(quote), `the label stays: ${quote}`);
  assert.ok(labels.includes(size.quote), "the first claim has its label");
});
