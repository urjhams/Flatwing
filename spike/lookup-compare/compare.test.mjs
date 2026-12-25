// The builder's comparison page: the own street index beside Photon. A tool to choose with, not part of the product.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { boot, housesUrl, nearNumbers, parsePhoton, photonUrl, start } from "./compare.js";
import { stage } from "./stage.mjs";

const LIST = { districts: ["Charlottenburg", "Kreuzberg", "Tegel"], streets: [
  ["Oranienstraße", "001", [1], [10999]],
  ["Schloßstraße", "002", [0], [14059]],
  ["Schloßstraße", "003", [2], [13507]],
] };
const house = (hnr, hnr_zusatz = null) => ({ properties: { str_name: "Oranienstraße", hnr, hnr_zusatz, plz: "10999", ort_name: "Kreuzberg" } });
const HOUSES = { features: [house(27), house(3), house(12), house(12, "A"), house(25), house(9, "B"), house(null)] };
const PHOTON = { features: [
  { properties: { street: "Oranienstraße", housenumber: "25", postcode: "10999", district: "Kreuzberg", city: "Berlin", name: "<b>Shop</b>" } },
  { properties: { name: "Oranienburger Straße", city: "Oranienburg", postcode: "16515" } },
] };

function page({ fail = false, run = true } = {}) {
  const elements = new Map();
  const listeners = {};
  const element = () => ({ value: "", innerHTML: "", textContent: "", on: {}, addEventListener(type, run) { this.on[type] = run; } });
  const doc = {
    getElementById: (id) => elements.get(id) ?? elements.set(id, element()).get(id),
    addEventListener: (type, run) => (listeners[type] = run),
  };
  const timers = new Map();
  const asked = [];
  let next = 0;
  let clock = 0;
  const env = {
    now: () => (clock += 5),
    setTimeout: (run, ms) => (timers.set(++next, { run, ms }), next),
    clearTimeout: (id) => timers.delete(id),
    fetch: async (url, options) => {
      if (url.endsWith("streets.json")) return { ok: true, json: async () => LIST };
      asked.push({ url, options });
      return { ok: !fail, status: fail ? 503 : 200, json: async () => (url.includes("photon") ? PHOTON : HOUSES) };
    },
  };
  const settle = async () => { for (let i = 0; i < 30; i++) await null; };
  const at = (id) => doc.getElementById(id);
  return {
    asked, at, doc, env,
    ready: run ? start(doc, env) : null,
    type(value) { at("q").value = value; at("q").on.input(); },
    click(dataset) { listeners.click({ target: { closest: () => ({ dataset }) } }); },
    async wait() {
      const due = [...timers];
      timers.clear();
      for (const [, timer] of due) timer.run();
      await settle();
      return due.map(([, timer]) => timer.ms);
    },
    to: (host) => asked.filter((a) => a.url.includes(host)),
  };
}

test("Photon is asked for Berlin only, in German, six answers", () => {
  const url = new URL(photonUrl("Oranienstr 25"));
  assert.equal(url.origin + url.pathname, "https://photon.komoot.io/api/");
  assert.deepEqual(Object.fromEntries(url.searchParams), { q: "Oranienstr 25", bbox: "13.08,52.33,13.77,52.68", lang: "de", limit: "6" });
});

test("Photon answers outside Berlin are left out and counted", () => {
  const { items, outside } = parsePhoton(PHOTON);
  assert.equal(outside, 1);
  assert.deepEqual(items, [{ street: "Oranienstraße", number: "25", postcode: "10999", district: "Kreuzberg", name: "<b>Shop</b>" }]);
});

test("the register is asked for one street's houses by its key", () => {
  const url = new URL(housesUrl("04786"));
  assert.equal(url.host, "gdi.berlin.de");
  assert.equal(url.searchParams.get("cql_filter"), "str_nr='04786'");
});

test("a missing number gets the nearest numbers that exist", () => {
  const houses = [3, 12, 25, 27].map((number) => ({ number, suffix: "" }));
  assert.deepEqual(nearNumbers(houses, 24, 3).map((h) => h.number), [12, 25, 27]);
});

test("typing sends nothing until the pause, then one request to Photon after 250 ms", async () => {
  const p = page();
  await p.ready;
  p.type("Or");
  p.type("Orani");
  p.type("Oranien");
  assert.equal(p.asked.length, 0);
  assert.match(p.at("own-list").innerHTML, /Oranienstraße[^]*Kreuzberg[^]*10999/);
  assert.match(p.at("own-stats").innerHTML, /stayed in this browser/);
  assert.match(p.at("photon-stats").innerHTML, /nothing sent yet/);
  assert.deepEqual(await p.wait(), [250]);
  assert.equal(p.to("photon").length, 1);
  assert.equal(p.asked[0].options.referrerPolicy, "no-referrer");
  assert.match(p.at("photon-list").innerHTML, /Oranienstraße 25[^]*10999 Kreuzberg/);
  assert.match(p.at("photon-list").innerHTML, /&lt;b&gt;Shop/);
  assert.match(p.at("photon-list").innerHTML, /1 outside Berlin left out/);
  assert.match(p.at("photon-stats").innerHTML, /<dd>\d+ ms<\/dd>[^]*<dd>1<\/dd>[^]*sent to photon\.komoot\.io/);
});

test("a street typed with its number is found in the register, asked once however the number changes", async () => {
  const p = page();
  await p.ready;
  p.type("Oranienstr 2");
  p.type("Oranienstr 25");
  await p.wait();
  assert.match(p.at("own-result").innerHTML, /Oranienstraße 25, 10999 Kreuzberg/);
  p.type("Oranienstr 12a");
  assert.match(p.at("own-result").innerHTML, /Oranienstraße 12A, 10999 Kreuzberg/);
  await p.wait();
  assert.equal(p.to("gdi.berlin.de").length, 1);
  assert.match(p.at("own-stats").innerHTML, /<dd>1<\/dd>[^]*stayed in this browser[^]*register key/);
});

test("a number that does not exist gets buttons with the numbers near it, and a button fills it in", async () => {
  const p = page();
  await p.ready;
  p.type("Oranienstraße 24");
  await p.wait();
  assert.match(p.at("own-result").innerHTML, /no number 24[^]*data-number="25"/);
  const before = p.to("photon").length;
  p.click({ number: "25" });
  assert.equal(p.at("q").value, "Oranienstraße 25");
  assert.match(p.at("own-result").innerHTML, /Oranienstraße 25, 10999/);
  await p.wait();
  assert.equal(p.to("photon").length, before, "a choice on the left sends nothing to Photon");
});

test("streets of one name are not guessed: the visitor chooses", async () => {
  const p = page();
  await p.ready;
  p.type("Schloßstr. 7");
  await p.wait();
  assert.equal(p.to("gdi.berlin.de").length, 0);
  assert.match(p.at("own-result").innerHTML, /2 streets have this name/);
  p.click({ own: "1" });
  await p.wait();
  assert.equal(p.to("gdi.berlin.de").length, 1);
  assert.match(decodeURIComponent(p.to("gdi.berlin.de")[0].url), /str_nr='00[23]'/);
});

test("a near spelling is offered, not taken", async () => {
  const p = page();
  await p.ready;
  p.type("Oranienstrase 25");
  await p.wait();
  assert.equal(p.to("gdi.berlin.de").length, 0);
  assert.match(p.at("own-result").innerHTML, /Choose a street/);
  p.click({ own: "0" });
  await p.wait();
  assert.equal(p.at("q").value, "Oranienstraße 25");
  assert.match(p.at("own-result").innerHTML, /Oranienstraße 25, 10999/);
});

test("a row without a house number is no house, and the register's time is shown only beside its street", async () => {
  const p = page();
  await p.ready;
  p.type("Oranienstraße");
  p.click({ own: "0" });
  await p.wait();
  assert.match(p.at("own-result").innerHTML, /^<p>6 addresses on this street/);
  assert.doesNotMatch(p.at("own-result").innerHTML, /null/);
  assert.match(p.at("own-stats").innerHTML, /register's house numbers/);
  assert.deepEqual([p.asked[0].options.cache, p.to("photon")[0].options.cache], ["no-store", "no-store"]);
  p.type("Xylophonweg");
  assert.doesNotMatch(p.at("own-stats").innerHTML, /register's house numbers/);
});

test("a test input fills the box and runs both sides; no street says so", async () => {
  const p = page();
  await p.ready;
  p.click({ try: "Xylophonweg 1" });
  assert.equal(p.at("q").value, "Xylophonweg 1");
  assert.match(p.at("own-result").innerHTML, /No street like this/);
  await p.wait();
  assert.equal(p.to("photon").length, 1);
});

test("a service that fails says so", async () => {
  const p = page({ fail: true });
  await p.ready;
  p.type("Oranienstraße 25");
  await p.wait();
  assert.match(p.at("own-result").innerHTML, /register could not be read/);
  assert.match(p.at("photon-list").innerHTML, /Photon did not answer/);
});

test("in a browser the page runs on the window's own fetch, timers and clock, and says when the list is missing", async () => {
  const p = page({ run: false });
  await boot({ document: p.doc, fetch: p.env.fetch, setTimeout: p.env.setTimeout, clearTimeout: p.env.clearTimeout, performance: { now: p.env.now } });
  p.type("Orani");
  p.type("Oranienstr 25");
  await p.wait();
  assert.equal(p.to("photon").length, 1);
  assert.match(p.at("own-result").innerHTML, /10999 Kreuzberg/);
  const broken = page({ run: false });
  await boot({ document: broken.doc, fetch: async () => { throw new Error("gone"); } });
  assert.match(broken.at("own-result").textContent, /list could not be loaded/);
});

test("the page names the third party, sends no referrer, loads no other host and offers the test inputs", () => {
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /connect-src 'self' https:\/\/gdi\.berlin\.de https:\/\/photon\.komoot\.io/);
  assert.match(html, /third party/);
  assert.match(html, /data-try="Karl-Marks-Allee 90"/);
  const all = html + readFileSync(new URL("./compare.css", import.meta.url), "utf8");
  assert.doesNotMatch(all, /(src|href)="https?:|url\(\s*["']?https?:/);
  assert.ok(!all.includes(String.fromCodePoint(0x2014)), "no long dash");
});

test("the staged folder holds all the page needs", async () => {
  const target = mkdtempSync(join(tmpdir(), "compare-"));
  assert.equal(stage(target), target);
  for (const file of ["index.html", "spike/lookup-compare/index.html", "spike/lookup-compare/compare.css", "sites/flatwing/data/baked/streets.json"]) assert.ok(existsSync(join(target, file)), file);
  await import(pathToFileURL(join(target, "spike/lookup-compare/compare.js")).href);
});
