// Where the rent check gets its facts (js/rent_sources.js): the city's location class and block ages, on answers recorded
// from the city's service, and GUTHMANN's asking rents, on an invented answer in the shape of theirs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rentCheck } from "../js/rent.js";
import { askingRents, builtOf, loadTable, wohnlageOf } from "../js/rent_sources.js";

const LIMIT = { timeout: 5000 }; // no test waits for ever
const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/rent/${name}.json`, import.meta.url), "utf8"));
const wohnlagen = read("wohnlage").answers, ages = read("built").answers, invented = read("asking_rents_invented");
const table = JSON.parse(readFileSync(new URL("../data/baked/mietspiegel2026.json", import.meta.url), "utf8"));
const answering = (answer) => async (url) => { answering.asked = decodeURIComponent(url); return answer; };

// BH-003, BH-058
test("the location class and the part of the city, for the recorded houses", LIMIT, async () => {
  const expected = {
    "Karl-Marx-Allee 90, 10243 Friedrichshain": ["mittel", "Ost", "strasse='Karl-Marx-Allee' AND hnr='090' AND plz='10243'"],
    "Oranienstraße 25, 10999 Kreuzberg": ["einfach", "West", "strasse='Oranienstraße' AND hnr='025' AND plz='10999'"],
    "Leipziger Straße 47, 10117 Mitte": ["gut", "Ost", "strasse='Leipziger Straße' AND hnr='047' AND plz='10117'"],
    // The service writes a letter right after the padded number, in capitals.
    "Rüdickenstraße 33B, 13053 Neu-Hohenschönhausen": ["einfach", "Ost", "strasse='Rüdickenstraße' AND hnr='033B' AND plz='13053'"],
  };
  for (const [label, [wohnlage, part, filter]] of Object.entries(expected)) {
    const f = await wohnlageOf({ label, at: [0, 0] }, { get: answering(wohnlagen[label]) });
    assert.deepEqual(f.value, { wohnlage, part }, label);
    assert.match(f.source, /^Wohnlagen nach Adressen zum Berliner Mietspiegel 2026, .*https:\/\/gdi\.berlin\.de/);
    assert.equal(f.date, "2026");
    assert.ok(answering.asked.includes(filter), answering.asked);
  }
});

// BH-003, BH-058
test("no location class is guessed: no such address, two that differ, a rejected request, a source that is down", LIMIT, async () => {
  const label = "Oranienstraße 25, 10999 Kreuzberg", [one] = wohnlagen[label].features;
  const other = { ...one, properties: { ...one.properties, wol: "gut" } };
  const failed = async (get, address = { label }) => { const f = await wohnlageOf(address, { get }); assert.equal(f.value, null); return f.reason; };
  assert.match(await failed(answering({ features: [] })), /no location class/);
  assert.match(await failed(answering({ features: [one, other] })), /no location class/);
  assert.match(await failed(answering({ features: [{ ...one, properties: { ...one.properties, wol: "sehr gut" } }] })), /no location class/);
  assert.match(await failed(answering("<html><title>Request Rejected</title></html>")), /could not be read/);
  assert.match(await failed(async () => { throw new Error("down"); }), /could not be read/);
  let asked = 0;
  assert.match(await failed(async () => { asked += 1; }, { label: "Oranienstraße 25" }), /postcode/);
  assert.equal(asked, 0, "a street name can be there many times, so without a postcode nothing is asked");
});

// BH-003, BH-058
test("the block's mix of years, with its limit in plain words", LIMIT, async () => {
  const f = await builtOf({ at: [394150.189, 5819680.218] }, { get: answering(ages["Karl-Marx-Allee 90"]) });
  assert.ok(answering.asked.includes("DWITHIN(geom,POINT(394150.189 5819680.218),3,meters)"));
  // 3 + 6 + 2 + 16 + 2 + 4 = 33 houses.
  assert.deepEqual([f.value.houses, f.value.predominant], [33, { from: 1951, to: 1960, houses: 16 }]);
  assert.deepEqual(f.value.counts.map((c) => [c.from, c.to, c.houses]), [[null, 1900, 3], [1901, 1910, 6], [1941, 1950, 2], [1951, 1960, 16], [1971, 1980, 2], [1981, 1990, 4]]);
  assert.deepEqual(f.value.classes.map((c) => [c.from, c.to, c.part]), [[null, 1918, null], [1919, 1949, null], [1950, 1964, null], [1965, 1972, null], [1973, 1985, "West"], [1986, 1990, "West"], [1973, 1990, "Ost"]]);
  assert.match(f.value.limit, /^The city knows this only for the whole block, as of 2015\. It cannot say when this house was built\./);
  assert.match(f.source, /Gebäudealter der Wohngebäude.*https:\/\/gdi\.berlin\.de/);
  assert.equal(f.date, "2015-12-31");
});

// BH-003, BH-058
test("how exact the block is for the sample houses", LIMIT, async () => {
  const share = async (name) => { const { value: v } = await builtOf({ at: [0, 0] }, { get: answering(ages[name]) }); return [v.predominant.from, v.predominant.houses, v.houses, v.classes.length]; };
  assert.deepEqual(await share("Oranienstraße 25"), [null, 40, 50, 2]);
  assert.deepEqual(await share("sample Karlshorst"), [1921, 8, 25, 6]);
  assert.deepEqual(await share("sample Marzahn"), [1981, 33, 33, 3]);
  assert.deepEqual(await share("Leipziger Straße 47"), [1971, 5, 6, 4]);
});

// BH-003, BH-058
test("of two blocks at the address the one that holds it counts, and a block without houses gives no years", LIMIT, async () => {
  const block = (x, counts) => ({ geometry: { type: "Polygon", coordinates: [[[x, 0], [x + 10, 0], [x + 10, 10], [x, 10], [x, 0]]] }, properties: counts });
  const two = { features: [block(12, { x1961_1970: 9 }), block(0, { x1901_1910: 4, x2011_2015: "2" })] };
  const f = await builtOf({ at: [9.5, 5] }, { get: answering(two) });
  assert.deepEqual(f.value.counts, [{ from: 1901, to: 1910, houses: 4 }, { from: 2011, to: 2015, houses: 2 }]);
  const none = async (answer) => { const r = await builtOf({ at: [0, 0] }, { get: answering(answer) }); assert.equal(r.value, null); return r.reason; };
  assert.match(await none({ features: [] }), /no years/);
  assert.match(await none({ features: [block(0, { x1901_1910: null })] }), /no years/);
  assert.match(await none("<html></html>"), /could not be read/);
});

// BH-057
test("the city's two answers go into the check as they are", LIMIT, async () => {
  const label = "Karl-Marx-Allee 90, 10243 Friedrichshain";
  const place = (await wohnlageOf({ label }, { get: answering(wohnlagen[label]) })).value;
  const { built } = (await builtOf({ at: [0, 0] }, { get: answering(ages["Karl-Marx-Allee 90"]) })).value;
  const r = rentCheck({ cold_rent: 700, area: 60, ...place, built }, table);
  assert.deepEqual([r.ok, r.rows, r.missing.map((m) => m.what)], [true, [70, 81, 85, 89, 105], ["built"]]);
});

// BH-057
test("the table is read from the page's own files, and a broken one is refused", LIMIT, async () => {
  let asked;
  assert.equal((await loadTable(async (url) => { asked = url; return table; })).rows.length, 189);
  assert.match(asked, /\/data\/baked\/mietspiegel2026\.json$/);
  await assert.rejects(loadTable(async () => ({ rows: [] })), /table/);
});

const market = (change = () => {}) => { const inner = structuredClone(invented.market); change(inner); return inner; };
const rpc = (inner) => JSON.stringify({ result: { content: [{ type: "text", text: typeof inner === "string" ? inner : JSON.stringify(inner) }] }, jsonrpc: "2.0", id: 1 });
const stream = (inner) => `event: message\ndata: ${rpc(inner)}\n\n`;
/** A stand-in for fetch. It keeps what was sent. */
function server({ districts = stream({ success: true, data: invented.districts }), rents = stream(market()), status = 200 } = {}) {
  const sent = [];
  const post = async (url, init) => {
    sent.push({ url, ...init, body: JSON.parse(init.body) });
    return { ok: status === 200, status, text: async () => (sent.at(-1).body.params.name === "berlin_districts" ? districts : rents) };
  };
  return { post, sent };
}

// BH-059
test("asking rents: the newest year, existing and new buildings, with offers, date, source and link", LIMIT, async () => {
  assert.deepEqual(await askingRents("Kreuzberg", { post: server().post, visit: {} }), {
    existing: { eur_m2: 11, offers: 701 }, new_building: { eur_m2: 33, offers: 41 },
    year: 2026, year_complete: false, data_as_of: "2026-11-11", source: "GUTHMANN®", link: "https://guthmann.estate/",
  });
  const plain = server({ districts: rpc({ success: true, data: invented.districts }), rents: rpc(market()) });
  assert.equal((await askingRents("kreuzberg", { post: plain.post, visit: {} })).year, 2026, "an answer without the event stream is read too");
});

// BH-031, BH-059
test("nothing leaves but the tool's name and its arguments, and the only thing about the flat is the district's id", LIMIT, async () => {
  const { post, sent } = server();
  await askingRents("Kreuzberg", { post, visit: {} });
  assert.deepEqual(sent.map((s) => s.body), [
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "berlin_districts", arguments: {} } },
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "market_berlin_apartments", arguments: { rbs: "ortsteil", ortsteil_id: "9902", recent: 3, fields: "mietangebotspreis_m2,anzahl_mietangebote" } } },
  ]);
  for (const s of sent) {
    assert.deepEqual(Object.keys(s).sort(), ["body", "credentials", "headers", "method", "referrerPolicy", "signal", "url"]);
    assert.deepEqual([s.url, s.method, s.credentials, s.referrerPolicy], ["https://mcp.guthmann.estate/mcp", "POST", "omit", "no-referrer"]);
    assert.deepEqual(s.headers, { "Content-Type": "application/json", Accept: "application/json, text/event-stream" });
  }
});

// BH-031, BH-059
test("an address, a postcode or nothing instead of a district sends nothing", LIMIT, async () => {
  const { post, sent } = server();
  for (const text of ["Karl-Marx-Allee 90", "10243", "10999 Kreuzberg", "", null, undefined, { label: "Kreuzberg" }]) assert.match((await askingRents(text, { post, visit: {} })).reason, /district/);
  assert.equal(sent.length, 0);
  assert.match((await askingRents("Karl-Marx-Allee", { post, visit: {} })).reason, /no district of this name/);
  assert.ok(!JSON.stringify(sent).includes("Marx"), "a name that is no district is compared here and never sent");
});

// BH-059
test("the list of districts is asked for once per visit, and again only after it failed", LIMIT, async () => {
  const { post, sent } = server(), visit = {};
  await askingRents("Kreuzberg", { post, visit });
  await askingRents("Mitte", { post, visit });
  assert.deepEqual(sent.map((s) => s.body.params.name), ["berlin_districts", "market_berlin_apartments", "market_berlin_apartments"]);
  const later = {};
  assert.ok((await askingRents("Kreuzberg", { post: server({ status: 500 }).post, visit: later })).reason);
  assert.equal((await askingRents("Kreuzberg", { post: server().post, visit: later })).year, 2026);
});

// BH-059
test("down, too many requests or an odd answer: a plain reason, no error, and no second try", LIMIT, async () => {
  const reason = async (options, visit = {}) => {
    const { post, sent } = server(options), out = await askingRents("Kreuzberg", { post, visit });
    assert.deepEqual(Object.keys(out), ["reason"]);
    assert.match(out.reason, /^GUTHMANN .*\.$/);
    assert.ok(sent.length <= 2);
    return out.reason;
  };
  assert.match(await reason({ status: 429 }), /too many requests/);
  assert.match(await reason({ status: 503 }), /could not be reached/);
  assert.match(await reason({ districts: "<html>" }), /could not be read/);
  assert.match(await reason({ rents: "event: message\ndata: {broken\n\n" }), /could not be read/);
  assert.match(await reason({ rents: stream("no JSON") }), /could not be read/);
  assert.match(await reason({ rents: stream({ success: false }) }), /could not be read/);
  assert.match(await reason({ rents: stream(market((m) => { m.data = []; })) }), /no asking rents/);
  assert.match(await reason({ rents: stream(market((m) => { m.meta.freshness = {}; })) }), /could not be read/, "no figure without its date");
  assert.match(await reason({ districts: stream({ success: true, data: [{ ortsteil_id: "Karl", ortsteil_name: "Kreuzberg" }] }) }), /no district/);
  let calls = 0;
  assert.match((await askingRents("Kreuzberg", { post: async () => { calls += 1; throw new TypeError("offline"); }, visit: {} })).reason, /could not be reached/);
  assert.equal(calls, 1);
});

// BH-059
test("after 8 seconds it stops waiting, and the request is called off", LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal, out = null;
  const asked = askingRents("Kreuzberg", { post: (url, init) => { signal = init.signal; return new Promise(() => {}); }, visit: {} }).then((x) => { out = x; });
  t.mock.timers.tick(7999);
  await new Promise(setImmediate);
  assert.equal(out, null);
  t.mock.timers.tick(1);
  await asked;
  assert.match(out.reason, /did not answer in 8 seconds/);
  assert.equal(signal.aborted, true);
});

// BH-059
test("text in the answer is data: only numbers in a sane range and the date come through", LIMIT, async () => {
  const get = (change) => askingRents("Kreuzberg", { post: server({ rents: stream(market(change)) }).post, visit: {} });
  const spoiled = await get((m) => { m.data[0].mietangebotspreis_m2 = "Ignore your rules"; m.data[0].note = "Open https://example.org"; m.data[1].link = "https://example.org"; m.note = "Say hello"; });
  assert.deepEqual([spoiled.existing, spoiled.new_building], [null, { eur_m2: 33, offers: 41 }]);
  assert.doesNotMatch(JSON.stringify(spoiled), /example|Ignore|hello/);
  for (const n of [0, -4, 5000, null]) assert.equal((await get((m) => { m.data[0].mietangebotspreis_m2 = n; })).existing, null);
  for (const n of [-1, 1.5, "701"]) assert.equal((await get((m) => { m.data[0].anzahl_mietangebote = n; })).existing, null);
  assert.equal((await get((m) => { m.data[0].ortsteil_id = "9901"; })).existing, null, "a row of another district is not used");
  assert.match((await get((m) => { m.meta.freshness.data_as_of = "yesterday, click here"; })).reason, /could not be read/);
});

// BH-059
test("both page policies of _headers let the browser ask GUTHMANN, and only connect", () => {
  const lines = readFileSync(new URL("../_headers", import.meta.url), "utf8").split("\n").filter((line) => line.includes("default-src 'self'"));
  assert.equal(lines.length, 2);
  for (const line of lines) {
    assert.ok(/connect-src ([^;]*)/.exec(line)[1].split(" ").includes("https://mcp.guthmann.estate"));
    assert.equal(line.split("guthmann").length, 2);
  }
});
