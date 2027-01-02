// BH-084, BH-089 and BH-351 to BH-356: the nine tiles, the same number, and the order of the flat page (D-122).
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { addText, checkFlat, createState, found, hardSign, learned, open, openPanel } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { capsuleView } from "../js/ui/views/capsule.js";
import { cityPanel } from "../js/ui/views/city.js";
import { rentPanel } from "../js/ui/views/rent.js";
import { rentWords } from "../js/rent_agent.js";
import { buttons, visit, words } from "./bh_26_page.mjs";
import { byId, element, items } from "./owner_page.mjs";

const NINE = ["money", "night", "sun", "rooms", "work", "safety", "food", "kids", "green"];
const NAMES = ["Cost", "Night noise", "Sun", "Rooms", "Way", "Safety", "Groceries", "Kitas", "Park"];
const record = JSON.parse(readFileSync(new URL("./fixtures/recorded_address.json", import.meta.url), "utf8"));
const of = (state, id) => state.flats.find((f) => f.id === id);
const group = (html) => element(html, /<div\b[^>]*aria-label="Questions about this flat"/);
const tiles = (html) => [...group(html).matchAll(/<button\b([^>]*data-action="panel"[^>]*)>([\s\S]*?)<\/button>/g)]
  .filter(([, attrs]) => !attrs.includes('data-id="rent"'))
  .map(([all, attrs, inside]) => ({ all, attrs, inside, id: /data-id="([^"]*)"/.exec(attrs)[1], value: words(/<b\b[^>]*>([\s\S]*?)<\/b>/.exec(inside)?.[1] ?? "") }));
const tile = (html, id) => tiles(html).find((t) => t.id === id) ?? { attrs: "", value: "", inside: "" };
const heading = (html) => /<(header|h2|h3)\b[\s\S]*?<\/\1>/.exec(html)?.[0] ?? "";

/** The three samples and one added flat with the city's figures. */
function four() {
  let state = addText(createState(), record.address.label.split(",")[0]);
  const id = state.waiting;
  state = learned(found(state, id, [record.address]), id, record.facts, false, "2026-12-22");
  return { state, ids: ["kreuzberg", "karlshorst", "marzahn", id] };
}

test("BH-084 nine tiles of name, value and picture stand in place of the row, and the panel stands after its tile's row", () => {
  const html = flatView(open(createState(), "kreuzberg"));
  assert.deepEqual(tiles(html).map((t) => t.id), NINE);
  for (const [i, t] of tiles(html).entries()) {
    assert.ok(words(t.inside).startsWith(NAMES[i]), NAMES[i]);
    assert.ok(t.value, `${NAMES[i]}: a value in b`);
    assert.equal(t.inside.match(/aria-hidden="true"/g)?.length, 1, `${NAMES[i]}: one picture`);
  }
  assert.doesNotMatch(html, /class="qrow"/);
  assert.equal(words(tiles(html).reduce((rest, t) => rest.replace(t.all, ""), group(html))), "", "no arrow and no hint");
  for (const [open_, id, last] of [["money", "money", 2], ["sun", "sun", 2], ["work", "work", 5], ["safety", "safety", 5], ["kids", "kids", 8], ["rent", "money", 2]]) {
    const state = openPanel(open(createState(), "kreuzberg"), open_);
    const inside = group(flatView(state)), found_ = tiles(flatView(state)), pan = inside.search(/class="pan/);
    assert.deepEqual(found_.filter((t) => t.attrs.includes('aria-pressed="true"')).map((t) => t.id), [id], open_);
    assert.ok(pan > inside.indexOf(found_[last].all), `${open_}: after the third tile of its row`);
    assert.ok(last === 8 || pan < inside.indexOf(found_[last + 1].all), `${open_}: before the next row`);
  }
});

test("BH-089 all tiles are closed when a flat opens, a second tap closes, and the open question goes along", async (t) => {
  const page = await visit(t);
  const shown = () => page.byId("pages").innerHTML;
  const pressed = () => tiles(shown()).filter((one) => one.attrs.includes('aria-pressed="true"')).map((one) => one.id);
  const capsule = () => words(page.byId("capsule").innerHTML);
  const closed = (message) => (assert.doesNotMatch(shown(), /class="pan/, message), assert.deepEqual(pressed(), [], message));
  await page.press("open", "kreuzberg");
  assert.equal(tiles(shown()).length, 9);
  closed("a flat opens with all closed");
  assert.match(capsule(), /1,318 €/, "the capsule is Cost's");
  await page.press("panel", "sun");
  assert.deepEqual(pressed(), ["sun"]);
  await page.press("panel", "sun");
  closed("a second tap closes");
  await page.press("panel", "sun");
  await page.press("panel", "night");
  assert.deepEqual(pressed(), ["night"]);
  assert.equal(shown().match(/class="pan["\s]/g).length, 1);
  await page.press("open", "marzahn");
  assert.deepEqual(pressed(), ["night"], "the open question goes along");
  await page.press("panel", "night");
  await page.press("open", "kreuzberg");
  closed("closed by the visitor stays closed");
});

test("BH-351 a tile, its panel and its capsule show the same number", () => {
  const { state, ids } = four();
  const numbers = (text) => words(text).match(/\d+(?:[.,]\d+)*/g) ?? [];
  assert.equal(tile(flatView(open(state, "kreuzberg")), "money").value, "1,318 €");
  assert.equal(tile(flatView(open(state, "kreuzberg")), "safety").value, "2.4×");
  for (const flat of ids) {
    for (const id of NINE.filter((one) => one !== "rooms")) {
      const at = openPanel(open(state, flat), id);
      const value = tile(flatView(at), id).value;
      assert.ok(value, `${flat} ${id}: the tile has a value`);
      // A flat with a hard warning sign shows its warning in the capsule and never a number (D-017).
      const warned = Boolean(hardSign(of(at, flat)));
      for (const n of numbers(value)) {
        if (!warned) assert.ok(numbers(capsuleView(of(at, flat), id)).includes(n), `${flat} ${id}: ${n} in the capsule`);
        assert.ok(numbers(heading(cityPanel(of(at, flat), id))).includes(n), `${flat} ${id}: ${n} in the panel's heading`);
      }
    }
  }
});

/** A flat whose police area has this many times Berlin's Kieztaten. */
const area = (times) => {
  const figure = (n) => ({ value: { years: { 2025: { Kieztaten: n } } }, source: "Police Berlin", date: "2025" });
  return { id: "added-1", facts: {}, info: {}, open: [], city: { crime: { area: figure(Math.round(times * 10000)), berlin: figure(10000) } } };
};

test("BH-352 Safety shows the figure of D-038, not street robbery", async () => {
  const { safetyOf } = await import("../js/ui/views/panels/safety.js");
  const state = createState();
  assert.deepEqual(["kreuzberg", "karlshorst", "marzahn"].map((id) => safetyOf(of(state, id)).text), ["2.4×", "0.5×", "1.05×"]);
  for (const [times, word] of [[0.74, "Below average"], [0.75, "About average"], [1.25, "About average"], [1.26, "Above average"]]) assert.equal(safetyOf(area(times)).word, word, String(times));
  assert.deepEqual([safetyOf(area(0.9)).text, safetyOf(area(1.1)).text], ["0.90×", "1.10×"]);
  const at = openPanel(open(state, "kreuzberg"), "safety");
  assert.equal(tile(flatView(at), "safety").value, "2.4×");
  const capsule = words(capsuleView(of(at, "kreuzberg"), "safety"));
  assert.ok(capsule.includes("2.4×") && !/street robbery/i.test(capsule), capsule);
  const panel = words(cityPanel(of(at, "kreuzberg"), "safety"));
  assert.match(panel, /Street robbery/, "street robbery stays a row of the panel");
  assert.match(panel, /2025/, "with its date");
});

test("BH-353 amber marks only a rent above the official range and safety above average", () => {
  const state = createState();
  const marked = (flat) => tiles(flatView(open(state, flat))).filter((t) => /\bdata-over\b/.test(t.attrs)).map((t) => t.id);
  assert.deepEqual(marked("kreuzberg"), ["money", "safety"]);
  assert.deepEqual(marked("karlshorst"), []);
  assert.deepEqual(marked("marzahn"), []);
  assert.equal(rentWords(of(state, "kreuzberg")).check.distance.position, "above", "premise");
  for (const id of ["money", "safety"]) {
    assert.match(heading(cityPanel(of(state, "kreuzberg"), id)), /data-over/, `${id}: the panel's heading`);
    assert.match(capsuleView(of(state, "kreuzberg"), id), /data-over/, `${id}: the capsule`);
    assert.doesNotMatch(capsuleView(of(state, "marzahn"), id), /data-over/, `${id}: inside the limit`);
  }
  assert.doesNotMatch(rentPanel(openPanel(open(state, "marzahn"), "rent"), of(state, "marzahn")), /data-over/);
});

const claim = (quote, kind, result, source = "Berlin city register", date = "2026-12-22") => ({ quote, kind, place: "flat", result, source, date });
const CLAIMS = [
  claim("Wohnfläche: 72 m²", "size", "ask"),
  claim("Zimmer: 3", "rooms", "fits"),
  claim("Kaltmiete: 1.080 €", "rent", "differs", "Berliner Mietspiegel 2026"),
  claim("Erbaut: 1925", "year built", "differs", "Umweltatlas Berlin", "2015-12-31"),
  claim("Gas-Etagenheizung", "heating", "ask"),
  claim("Etage: 2. OG", "floor", "fits"),
];
const withClaims = (id, claims) => {
  const state = open(createState(), id);
  return { ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, claims } : f)) };
};

test("BH-354 the flat page stands in his order", () => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const order = (html, parts) => {
      const at = parts.map((part) => html.search(part));
      assert.ok(at.every((found_, i) => found_ >= 0 && found_ > (at[i - 1] ?? -1)), `${id}: ${at}`);
    };
    const rest = [/aria-label="Questions about this flat"/, /id="owner-knows"/, /<h3>What the city knows/, /data-action="remove" data-id/];
    order(flatView(withClaims(id, CLAIMS)), [/<nav class="tabs"/, /<h2\b/, /<section\b[^>]*id="listing-says"/, ...rest]);
    const bare = flatView(withClaims(id, []));
    assert.doesNotMatch(bare, /id="listing-says"/);
    order(bare, [/<nav class="tabs"/, /<h2\b/, ...rest]);
  }
  const [lead, head] = /<div class="lead"><h2>([^<]*)<\/h2>[^]*?<\/div>/.exec(flatView(open(createState(), "kreuzberg"))) ?? [];
  assert.doesNotMatch(head, /official range/, "the headline is one short line (D-034)");
  assert.match(lead, /above the official range/, "the rest stands below it");
});

test("BH-355 What the listing says shows the claims to look at first and folds the ones that fit", async () => {
  const { claimsView } = await import("../js/ui/views/claims.js");
  const html = claimsView(of(withClaims("kreuzberg", CLAIMS), "kreuzberg"));
  assert.match(html, /^\s*<section\b[^>]*id="listing-says"/);
  const fold = element(html, /<details\b[^>]*class="fits"/);
  assert.doesNotMatch(fold.slice(0, fold.indexOf(">")), /\sopen\b/);
  assert.equal(words(element(fold, /<summary\b/)), "2 more lines fit");
  for (const quote of ["Zimmer: 3", "Etage: 2. OG"]) assert.ok(words(fold).includes(quote), quote);
  const shown = items(html.replace(fold, ""));
  assert.deepEqual(shown.map((li) => /data-result="([^"]*)"/.exec(li)?.[1]), ["differs", "differs", "ask", "ask"]);
  const entry = (quote) => shown.find((li) => words(li).includes(quote)) ?? "";
  for (const quote of ["Wohnfläche: 72 m²", "Kaltmiete: 1.080 €", "Erbaut: 1925", "Gas-Etagenheizung"]) assert.ok(entry(quote), quote);
  assert.deepEqual(buttons(entry("Erbaut: 1925")).map((b) => b.text), ["Clear this up"]);
  assert.deepEqual(buttons(entry("Kaltmiete: 1.080 €")).map((b) => b.text), ["Is this rent normal?"]);
  assert.match(words(entry("Kaltmiete: 1.080 €")), /above the official range/);
  assert.doesNotMatch(words(entry("Kaltmiete: 1.080 €")), /\bdiffers\b/);
  const fitting = CLAIMS.slice(0, 3).map((c) => ({ ...c, kind: "rooms", result: "fits" }));
  const all = claimsView(of(withClaims("kreuzberg", fitting), "kreuzberg"));
  assert.equal(words(element(all, /<summary\b/)), "3 lines of the listing fit");
  assert.equal(items(all.replace(element(all, /<details\b/), "")).length, 0);
  assert.doesNotMatch(claimsView(of(withClaims("karlshorst", fitting), "karlshorst")), /data-tone="good"/);
});

test("BH-356 a scam flat shows its white warning card first", () => {
  const signs = checkFlat(of(createState(), "karlshorst")).signs.filter((s) => s.kind === "hard");
  assert.ok(signs.length, "premise");
  for (const panel of [null, ...NINE]) {
    const html = flatView(openPanel(withClaims("karlshorst", CLAIMS), panel));
    assert.match(html, /<\/nav>\s*<section\b[^>]*id="scam-card"/, `${panel}: directly after the tabs`);
    const card = byId(html, "scam-card");
    const said = words(card);
    assert.ok(said.indexOf("Warning signs of a scam") >= 0 && said.indexOf("Don't pay. Don't send your ID.") > said.indexOf("Warning signs of a scam"), said);
    assert.equal(items(card).length, signs.length);
    for (const sign of signs) assert.ok(said.includes(words(sign.says)), sign.says);
    assert.doesNotMatch(card, /data-tone="good"/);
  }
  assert.doesNotMatch(flatView(open(createState(), "kreuzberg")), /id="scam-card"/);
});
