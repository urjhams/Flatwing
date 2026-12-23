// DA-03: any Berlin address, the odd cases, and the 7 day cache.
// lookupAddress(text, get, cache) resolves to { matches, reason?, plz?, district?, open? }.
//   matches: what findAddress returns. Two or more: the page asks which one. None: `reason` says why.
//   Only a postcode: matches is empty, district is a City figure with the district names, open names
//   the facts that need a house number.
//   cache: has get(key) and set(key, text), like a Map. The page wraps localStorage in the same two calls.
import test from "node:test";
import assert from "node:assert/strict";
import * as berlin from "../../js/berlin.js";

const house = (id, hnr, { suffix = null, plz = "10999", district = "Kreuzberg", street = "Sample Straße" } = {}) => ({
  properties: { adressid: id, str_name: street, hnr, hnr_zusatz: suffix, plz, ort_name: district, plr_nr: "02300321" },
  geometry: { coordinates: [392000 + hnr, 5818000] },
});
/** A stand-in for the address register. It counts the requests and keeps them readable. */
const register = (features) => {
  const get = async (url) => {
    get.asked.push(decodeURIComponent(url));
    if (features instanceof Error) throw features;
    return { features };
  };
  get.asked = [];
  return get;
};
const lookup = (text, get, cache) => {
  assert.equal(typeof berlin.lookupAddress, "function", "berlin.js has no lookupAddress() yet");
  return berlin.lookupAddress(text, get, cache);
};
const reason = (out, what) => assert.ok(typeof out.reason === "string" && out.reason.trim().length > 0, `${what}: no reason`);
const TWICE = [house("a", 7), house("b", 7, { plz: "13187", district: "Pankow" })];

// BH-017
test("an address that exists twice gives a choice", async () => {
  const out = await lookup("Sample Straße 7", register(TWICE));
  assert.deepEqual(out.matches.map((m) => m.label).sort(), ["Sample Straße 7, 10999 Kreuzberg", "Sample Straße 7, 13187 Pankow"]);
});

// BH-017
test("a number that exists only with letters gives those houses as the choice, not nothing", async () => {
  const found = await berlin.findAddress("Sample Straße 7", register([house("a", 7, { suffix: "A" }), house("b", 7, { suffix: "B" })]));
  assert.deepEqual(found.map((m) => m.label).sort(), ["Sample Straße 7A, 10999 Kreuzberg", "Sample Straße 7B, 10999 Kreuzberg"]);
});

// BH-017
test("an address that does not exist gives a reason", async () => {
  const out = await lookup("Sample Straße 9999, 10999 Berlin", register([]));
  assert.deepEqual(out.matches, []);
  reason(out, "unknown address");
});

// BH-017
test("a text that is no address gives a reason and asks the city nothing", async () => {
  const get = register([]);
  const out = await lookup("Nice flat near the park", get);
  assert.deepEqual(out.matches, []);
  reason(out, "no address");
  assert.equal(get.asked.length, 0);
});

// BH-017
test("a register that cannot be read gives another reason than an unknown address", async () => {
  const down = await lookup("Sample Straße 7", register(new Error("down")));
  const unknown = await lookup("Sample Straße 7", register([]));
  assert.deepEqual(down.matches, []);
  reason(down, "register down");
  assert.notEqual(down.reason, unknown.reason);
});

// BH-003
test("only a postcode gives the district and names the rest as open", async () => {
  const get = register([house("a", 1), house("b", 2), house("c", 3, { district: "Neukölln", street: "Other Straße" })]);
  const out = await lookup("10999 Berlin", get);
  assert.ok(get.asked.length > 0 && get.asked.every((a) => a.includes("plz='10999'")), "asks the register by postcode");
  assert.deepEqual(out.matches, [], "no house is picked for the visitor");
  assert.equal(out.plz, "10999");
  assert.deepEqual([...out.district.value].sort(), ["Kreuzberg", "Neukölln"]);
  assert.ok(out.district.source.includes("adressen_berlin"), "the district has its source");
  assert.ok("date" in out.district, "and a date, or null with a reason");
  if (out.district.date === null) assert.equal(out.district.reason, "date not known");
  for (const fact of ["noise", "kitas", "school", "wohnlage"]) assert.ok(out.open.includes(fact), `${fact} is not named as open`);
});

// BH-017
test("a postcode the register does not know gives a reason and no district", async () => {
  const out = await lookup("14999 Berlin", register([]));
  assert.deepEqual(out.matches, []);
  reason(out, "unknown postcode");
  assert.ok(!out.district?.value?.length);
});

const DAY = 86_400_000;
const START = Date.parse("2027-01-10T12:00:00Z");

// BH-003
test("an address is cached for 7 days", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: START });
  const cache = new Map(), get = register(TWICE);
  const first = await lookup("Sample Straße 7", get, cache);
  const asked = get.asked.length;
  assert.ok(asked > 0);
  assert.ok(cache.size > 0 && [...cache.values()].every((v) => typeof v === "string"), "the cache holds text, so localStorage can keep it");

  t.mock.timers.setTime(START + 7 * DAY - 60_000);
  assert.deepEqual(await lookup("Sample Straße 7", get, cache), first);
  assert.equal(get.asked.length, asked, "asked again inside 7 days");

  t.mock.timers.setTime(START + 7 * DAY + 60_000);
  assert.deepEqual(await lookup("Sample Straße 7", get, cache), first);
  assert.ok(get.asked.length > asked, "still served from the cache after 7 days");
});

test("the cache never answers for another address", async () => {
  const cache = new Map();
  await lookup("Sample Straße 7", register(TWICE), cache);
  const get = register([house("c", 8)]);
  const out = await lookup("Sample Straße 8", get, cache);
  assert.ok(get.asked.length > 0);
  assert.deepEqual(out.matches.map((m) => m.label), ["Sample Straße 8, 10999 Kreuzberg"]);
});

test("a failed lookup is not cached", async () => {
  const cache = new Map();
  await lookup("Sample Straße 7", register(new Error("down")), cache);
  const out = await lookup("Sample Straße 7", register(TWICE), cache);
  assert.equal(out.matches.length, 2);
});
