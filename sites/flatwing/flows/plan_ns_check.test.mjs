// The check of random addresses (plan of 2026-12-25, parts N and S), fast: scripts/check_night.mjs holds the running page
// against its rules, here over recorded answers of the 11 fixed cases and 5 of the 30 random ones. Nothing asks the live service.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as realTimeout } from "node:timers";
import { fileURLToPath } from "node:url";
import { notCalculated } from "../agents/address_facts.js";
import { whyNotCompared } from "../js/ui/noise.js";
import { showOf } from "../js/world/shows.js";
import { broken, collect, FIXED, kindOf, main, middles, pick, politeFetch, rowOf, seeded, steady, words } from "../scripts/check_night.mjs";
import { cityOf, readCase } from "../tests/noise_sun.mjs";

const LIMIT = { timeout: 60_000 };
/** No await waits for ever: 25 s of the real clock, a page takes under 1 s. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 25_000); })]).finally(() => timer.close()); };

const MORE = JSON.parse(readFileSync(new URL("../tests/fixtures/noise_sun/check_night.json", import.meta.url), "utf8"));
/** A recorded case. Of four fixed ones the noise was recorded later than the houses. */
function caseOf(name) {
  if (MORE[name]?.address) return MORE[name];
  const one = readCase(name);
  return MORE[name] ? { ...one, answers: { ...one.answers, ...MORE[name].answers } } : one;
}
/** The network of a case for the whole page: the register, the houses, the points and the roads as recorded, all else empty. */
function networkOf(one) {
  const city = cityOf(one), [, street, number, letter] = /^(.*) (\d+) ?([A-Z]?)$/.exec(one.address);
  const house = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), hnr_zusatz: letter, plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  return async (from) => {
    const url = String(from);
    if (url.startsWith("file:") && !url.endsWith("night.json")) return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(fileURLToPath(url), "utf8")) }; // the baked files as they are
    if (url.endsWith("night.json")) return { ok: true, status: 200, json: async () => ({ date: "2026-12-25", bars: [], cobbles: {} }) };
    const read = url.includes("adressen_berlin") ? { features: [house] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [] };
    return { ok: true, status: 200, json: async () => read };
  };
}
const kept = new Map();
/** What the running page says about a case, collected once. */
const seenOf = (name) => { if (!kept.has(name)) { const one = caseOf(name); kept.set(name, collect(one.address + ", 10243 Berlin", { fetch: networkOf(one), limit: 5000 })); } return inTime(kept.get(name)); };

const CASES = {
  weserstrasse_50: "not calculated", karl_marx_allee_90: "calculated", rathenaustrasse_47: "not calculated", akeleiweg_2: "not calculated", gersdorfstrasse_85: "not calculated",
  rathausstrasse_30a: "not calculated", bornholmer_strasse_80: "calculated", sonnenallee_100: "calculated", nuernberger_strasse_38: "calculated", leipziger_strasse_47: "not calculated", no_points_next_door: "calculated",
  "Privatstraße 7 2": "calculated", "Weißenhöher Straße 87": "not calculated", "Wendenweg 4": "no point on the entrance wall", "Olbendorfer Weg 10": "not calculated", "Dottistraße 3": "not calculated",
  roads_not_read: "not checked", no_points: "no figure",
};
/* The rules, over the running page */

// BH-003, D-018, D-019, D-020, D-021
for (const [name, kind] of Object.entries(CASES)) test(`the check: ${name} breaks no rule about the night and the sun`, LIMIT, async () => {
  const seen = await seenOf(name);
  assert.equal(kindOf(seen), kind);
  assert.deepEqual(broken(seen), []);
  assert.ok(seen.flat.tile && seen.flat.panel && seen.flat.headline && seen.onlyQuiet.row && (!seen.message || seen.message.german) && seen.onlyQuiet.first, "every text was read");
});

/* What the first run found */

// BH-020, D-021
test("get_comparison gives the sun as a range and says that the floor is not known, and names the floor once it is", LIMIT, async () => {
  const seen = await seenOf("nuernberger_strasse_38");
  assert.match(seen.agentSun, /^street side 0 to 3\.8 h, yard side 2 to 7\.7 h on 21 March, from the lowest to the highest floor: the floor is not known/);
  assert.match(seen.ground.agent, /^street side .+ h, yard side .+ h on 21 March, ground floor/);
});

// BH-003, D-021
test("where all floors have the same hours the page says so, instead of one figure that looks like the flat's own", LIMIT, async () => {
  const seen = await seenOf("Olbendorfer Weg 10");
  assert.match(seen.flat.sunTile, /^[\d.]+ h on every floor North-west wall$/);
  assert.match(seen.sun.panel, /21 March [\d.]+ h on every floor/);
  assert.doesNotMatch(seen.ground.panel, /on every floor/, "with a floor it is that floor's own figure");
});

// BH-003, D-019
test("the 3D names the walls as the panel does, and a back with a calculated road has its dB", LIMIT, async () => {
  assert.deepEqual((await seenOf("rathenaustrasse_47")).labels, ["South-west wall: not calculated", "North-east wall: 57 dB"]);
  assert.deepEqual((await seenOf("karl_marx_allee_90")).labels, ["Street wall: N, 62 dB", "Yard wall: S, 40 dB"]);
  assert.deepEqual((await seenOf("weserstrasse_50")).labels, ["North-east wall: not calculated", "South-west wall: not calculated"]);
  const walls = { street: null, yard: { db: 41, calculated: false, faces: "W" } };
  assert.equal(showOf("night", {}, { noise: [[0, 0, 41, "yard"]], walls }).marks[0].small, "W, not calculated");
});

// BH-020, D-018
test("agents are told that a back has a calculated road, and that a wall has no point, not that either is far traffic or unchecked", LIMIT, async () => {
  const seen = await seenOf("rathenaustrasse_47");
  assert.match(seen.onlyQuiet.agent.figures.night_noise, /only traffic from further away \(39 dB outside\); yard side 57 dB \(NE\), its road is calculated/);
  assert.match(seen.facts.noise.means, /yard side 57 dB \(NE\), its road is calculated/);
  assert.match(notCalculated({ street: null, yard: { db: 41, calculated: false } }), /^the city has no point on the street side/);
  assert.match((await seenOf("Wendenweg 4")).facts.noise.means, /^the city has no point on the street side/);
});

// D-018
test("the page's own answers give the true reason why a street is not compared", LIMIT, async () => {
  const why = async (name) => words((await seenOf(name)).onlyQuiet.quietest);
  assert.match(await why("weserstrasse_50"), /is not compared: the city did not calculate the noise of its street\./);
  assert.match(await why("gersdorfstrasse_85"), /is not compared: no road that the city calculated runs in front of it\./);
  assert.match(await why("Wendenweg 4"), /is not compared: the city has no point on its wall towards the entrance\./);
  assert.match(await why("roads_not_read"), /is not compared: the road data could not be read\./);
  assert.match(words((await seenOf("gersdorfstrasse_85")).onlyQuiet.first), /stands behind the flats with a night figure: no road that the city calculated runs in front of it\./);
  assert.match(whyNotCompared({ value: { street: { calculated: false } } }), /did not calculate/);
});

/* The check itself: it must see what is wrong */

test("the rules catch praise, a figure that is not the wall's own, a sound, a wrong place and an internal word", LIMIT, async () => {
  const seen = await seenOf("weserstrasse_50");
  const wrong = (change) => { const copy = structuredClone(seen); change(copy); return broken(copy).map(([where]) => where); };
  assert.deepEqual(wrong(() => {}), []);
  for (const [where, change] of [
    ["headline", (s) => { s.flat.headline = "Sleep in the quiet."; }], ...(seen.message ? [["message", (s) => { s.message.german += " Die Wohnung ist ruhig."; }]] : []), // the message goes (BH-274)
   
    ["row, only Quiet nights", (s) => { s.onlyQuiet.row += ", quiet nights"; }], ["get_comparison, all wishes", (s) => { s.allWishes.agent.meets.push("Quiet nights"); }],
    ["answer quietest, only Quiet nights", (s) => { s.onlyQuiet.quietest = "<p><b>Weserstraße 50 is the quietest</b> of the flats.</p>"; }],
    ["notice", (s) => { s.notices = ["Weserstraße 50 is now your first choice"]; }], ["tile", (s) => { s.flat.tile = "33 or 38 dB at night"; }],
    ["panel", (s) => { s.flat.listens = ["street"]; }], ["panel", (s) => { s.flat.panel = s.flat.panel.replace("38 dB from further away", "38 dB"); }],
    ["list, only Quiet nights", (s) => { s.onlyQuiet.order.reverse(); }], ["ranking, wall yard", (s) => { s.chosen.yard.night_db = 33; }],
    ["figures", (s) => { s.noise.value.street.db = 20; }], ["sun tile", (s) => { s.flat.sunTile = "3 h street side"; }], ["get_comparison, sun", (s) => { s.agentSun += " undefined"; }],
  ]) assert.ok(wrong(change).includes(where), where);
  const loud = structuredClone(await seenOf("karl_marx_allee_90"));
  loud.flat.panel = loud.flat.panel.replace("46 dB tilted", "50 dB tilted").replace("62 dB outside the wall", "62 dB");
  assert.deepEqual(broken(loud).map(([, what]) => what), ["no '62 dB outside the wall' for the street", "no right estimate for the room for 62 dB"]);
});

test("the middle values are worked out a second time from the points and the outline, never for a house next door", LIMIT, async () => {
  assert.deepEqual(middles(await seenOf("karl_marx_allee_90")), { street: 62, yard: 40, faces: "N" });
  assert.equal(middles(await seenOf("no_points_next_door")), null);
});

test("a row of the table has the address, the figures by wall and the result", LIMIT, async () => {
  assert.equal(rowOf(await seenOf("rathenaustrasse_47"), []), "| Rathenaustraße 47, 10243 Mitte | not calculated | - | 39 dB SW, from further away | 57 dB NE | not calculated South-west wall | pass |");
  assert.match(rowOf(await seenOf("karl_marx_allee_90"), [["tile", "wrong"]]), /Karl-Marx-Allee, 25 m \| 62 dB N \| 40 dB S \| 40 or 62 dB at night \| FAIL \|$/);
});

test("the same seed takes the same addresses, only houses the register has, and names the streets it skips", LIMIT, async () => {
  const streets = [["Aweg", "1"], ["Bweg", "2"], ["Cweg", "3"]], asked = [];
  const get = async (url) => { const id = /str_nr='(\d)'/.exec(decodeURIComponent(url))[1]; asked.push(id); return { features: id === "2" ? [] : [7, 3].map((hnr) => ({ properties: { adressid: "x" + hnr, str_name: "Street" + id, hnr, hnr_zusatz: "A", plz: "10115" } })) }; };
  const one = await inTime(pick(streets, 5, seeded(7), get)), two = await inTime(pick(streets, 5, seeded(7), get));
  assert.deepEqual(one, two);
  assert.deepEqual(one.skipped, ["Bweg"]);
  assert.equal(one.picked.length, 2);
  for (const address of one.picked) assert.match(address, /^Street[13] [37]A, 10115 Berlin$/);
  assert.notEqual(seeded(7)(), seeded(8)());
  assert.equal(FIXED.length, 11);
});

test("the network asks at most four at once, keeps each answer, and a visit counts only when nothing had to be asked", LIMIT, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "check-night-")); t.after(() => rmSync(folder, { recursive: true }));
  let now = 0, most = 0, asked = 0;
  const ask = async () => { asked++; most = Math.max(most, ++now); await new Promise((done) => setImmediate(done)); now--; return { ok: true, status: 200, json: async () => ({ features: [asked] }) }; };
  const urls = Array.from({ length: 9 }, (_, i) => "https://example.org/" + i), first = politeFetch(folder, { gap: 0, ask });
  const read = await inTime(Promise.all(urls.map(async (url) => (await first(url)).json())));
  assert.deepEqual([asked, first.asked(), first.asked(), most <= 4], [9, 9, 0, true]);
  await inTime(first.settled());
  const second = politeFetch(folder, { gap: 0, ask });
  assert.deepEqual(await inTime(Promise.all(urls.map(async (url) => (await second(url)).json()))), read);
  assert.deepEqual([asked, second.asked()], [9, 0]);

  const baked = await inTime(second(new URL("../data/baked/crime.json", import.meta.url)));
  assert.ok((await baked.json()).berlin, "a baked file comes from the disk");
  assert.equal(second.asked(), 0);

  const network = networkOf(caseOf("weserstrasse_50"));
  const polite = politeFetch(join(folder, "page"), { gap: 0, ask: network });
  const seen = await inTime(steady("Weserstraße 50, 10243 Berlin", undefined, polite));
  assert.deepEqual([seen.flat.tile, polite.asked()], ["not calculated North-east wall", 0]);
});
test("the whole run prints a row for each address, the broken rules under it, and the count", LIMIT, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "check-night-")); t.after(() => rmSync(folder, { recursive: true, force: true }));
  const said = [], file = join(folder, "out.json");
  assert.equal(await inTime(main(["--count", "0", "--cache", join(folder, "kept"), "--out", file], { ask: networkOf(caseOf("weserstrasse_50")), fixed: [["Weserstraße 50, 10243 Berlin"]], say: (line) => said.push(line) })), 0);
  assert.deepEqual(said, ["| Weserstraße 50, 10243 Mitte | not calculated | - | 38 dB NE, from further away | 33 dB SW, from further away | not calculated North-east wall | pass |", "Seed 20261225. 1 addresses, 0 fail. The 0 random ones: ."]);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).map((seen) => seen.wrong), [[]]);
});
