// BH-368 to BH-373: a scam flat in lists, All flats, and the end of the flat page (D-126; D-034, D-043 to D-045).
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { compare } from "../js/compare.js";
import { addText, createState, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { placeOf } from "../js/ui/views/citymap.js";
import { action, buttons, visit, words } from "./bh_26_page.mjs";
import { byId, element } from "./owner_page.mjs";

const samples = () => Object.fromEntries(createState().flats.map((f) => [f.id, f]));
const all = (flats) => ({ ...createState(), ...(flats && { flats }), at: "list" });
const view = (flats) => listView(all(flats));
/** A copy of a sample as a flat of the visitor, each numeric fact better (share < 0) or worse by a share. */
const copy = (flat, id, name, share = 0) => ({
  ...flat, id, name, sample: false, ref: undefined, address: { label: `${name}straße 1, 10243 Berlin`, at: placeOf(flat).map((m) => m + Number(id.slice(-1)) * 400) },
  facts: Object.fromEntries(Object.entries(flat.facts).map(([key, fact]) => [key, typeof fact.value === "number" ? { ...fact, value: fact.value * (["sun_h", "kitas_500m"].includes(key) ? 1 - share : 1 + share) } : fact])),
});
const pins = (html) => [...html.matchAll(/<button\b([^>]*class="pin\b[^>]*)>([\s\S]*?)<\/button>/g)].map(([all_, attrs]) => ({ all: all_, attrs }));

test("BH-368 a scam flat has its label in lists, a white pin on the map, and Leave this flat", () => {
  const page = flatView(open(createState(), "karlshorst"));
  const card = byId(page, "scam-card");
  assert.ok(card, "the warning card");
  const after = page.slice(page.indexOf(card) + card.length);
  assert.deepEqual(action(card + after.slice(0, after.search(/<h2\b/)), "remove").map((b) => b.text), ["Leave this flat"]);
  assert.deepEqual(action(card + after.slice(0, after.search(/<h2\b/)), "offer").map((b) => b.text), ["Check the company"]);
  const unlisted = addText(createState(), "Helle Wohnung\nKarl-Marx-Allee 90\n10243 Berlin\nKaltmiete: 700 €\nBitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.");
  const other = flatView(open(unlisted, "added-1"));
  assert.deepEqual(action(other, "remove").filter((b) => b.text === "Leave this flat").length, 1);
  assert.doesNotMatch(words(other), /Check the company/);
  for (const html of [page, other]) assert.doesNotMatch(html, /Guten Tag|data-action="copy"/);
  const list = view();
  const entry = element(list, /<[a-z]+\b[^>]*data-flat="karlshorst"/);
  assert.match(words(entry), /Warning signs of a scam/);
  assert.equal(action(entry, "keep").length, 0);
  assert.match(pins(list).find((p) => p.attrs.includes('data-id="karlshorst"'))?.attrs ?? "", /class="[^"]*\bscam\b/);
});

test("BH-369 All flats is the city map with every flat as a pin, one pin for one house", () => {
  const html = view();
  assert.deepEqual(pins(html).map((p) => /data-id="([^"]*)"/.exec(p.attrs)[1]).sort(), ["karlshorst", "kreuzberg", "marzahn"]);
  for (const name of ["Kreuzberg", "Karlshorst", "Marzahn"]) assert.ok(words(html).includes(name), name);
  const pin = (id) => pins(html).find((p) => p.attrs.includes(`data-id="${id}"`))?.attrs ?? "";
  for (const { id, rank } of compare(Object.values(samples()), { hard: ["karlshorst"] }).ranks) assert.match(pin(id), new RegExp(`aria-label="[^"]*\\brank ${rank}\\b`), id);
  assert.match(pin("karlshorst"), /aria-label="[^"]*not ranked/);
  assert.doesNotMatch(html, /<form\b/, "the one question box is the one at the bottom");
  const { kreuzberg, karlshorst, marzahn } = samples();
  const twin = { ...copy(kreuzberg, "added-0", "Second"), address: { label: "Adalbertstraße 1", at: placeOf(kreuzberg) } };
  const both = view([kreuzberg, karlshorst, marzahn, twin]);
  assert.equal(pins(both).length, 3);
  assert.match(words(both), /2 flats/);
  const ui = new URL("../js/ui/", import.meta.url);
  const code = readdirSync(ui, { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => readFileSync(new URL(f, ui), "utf8")).join("\n");
  for (const module of ["compare", "citymap"]) assert.match(code, new RegExp(`(from |import\\()"[./]*[\\w/]*${module}\\.js"`), module);
});

/** Five flats of which compare() says that two can go: one the owner's agent says is let, one beaten. */
function some() {
  const { kreuzberg, marzahn } = samples();
  const own = copy(kreuzberg, "added-1", "Anton"), base = copy(marzahn, "added-2", "Berta");
  const beaten = copy(marzahn, "added-3", "Caesar", 0.6);
  const let_ = { ...copy(kreuzberg, "added-4", "Dora"), got: { genuine: { value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-30" } } };
  const missing = copy(kreuzberg, "added-5", "Emil");
  return [own, base, beaten, let_, { ...missing, facts: { ...missing.facts, monthly_eur: undefined } }].map((f) => ({ ...f, facts: Object.fromEntries(Object.entries(f.facts).filter(([, v]) => v)) }));
}

test("BH-370 All flats says which flats can go and why, each with Keep, and sets none aside by itself", () => {
  const flats = some();
  const { canGo } = compare(flats);
  assert.deepEqual(canGo.map((g) => g.reason).sort(), ["beaten", "let"], "premise");
  const html = view(flats);
  assert.ok(words(html).includes(`${canGo.length} of your ${flats.length} flats can go`), words(html));
  for (const { id } of canGo) {
    const row = element(html, new RegExp(`<[a-z]+\\b[^>]*data-flat="${id}"`));
    assert.ok(words(row).includes(flats.find((f) => f.id === id).name), id);
    assert.equal(action(row, "keep").map((b) => b.text).join(), "Keep", id);
  }
  assert.equal(action(html, "keep").length, canGo.length, "no row for a flat with a missing figure");
  assert.doesNotMatch(words(html), /set aside\b.*Undo|\d+ set aside/);
});

test("BH-371 All flats asks the one question that can decide, with two equal buttons and Compare now", () => {
  const { kreuzberg, marzahn } = samples();
  const four = [copy(kreuzberg, "added-1", "Anton"), copy(marzahn, "added-2", "Berta"), copy(kreuzberg, "added-3", "Caesar"), copy(marzahn, "added-4", "Dora")];
  const found = compare(four);
  assert.ok(found.question && !found.canGo.length, "premise: one question can decide");
  const html = view(four);
  const ask = element(html, /<[a-z]+\b[^>]*id="decide"/);
  assert.ok(ask, "the question");
  const two = buttons(ask).filter((b) => b.text !== "Compare now");
  assert.equal(two.length, 2);
  const look = (b) => /class="([^"]*)"/.exec(b.attrs)?.[1];
  assert.equal(look(two[0]), look(two[1]), "of equal weight");
  assert.ok(buttons(html).some((b) => b.text === "Compare now"));
  const none = four.map((f) => ({ ...f, open: [] }));
  assert.equal(compare(none).question, null, "premise");
  assert.doesNotMatch(view(none), /id="decide"/);
  assert.match(view(none), /id="compare"/);
});

test("BH-371 a scam flat in the list does not take the one question away", () => {
  const { kreuzberg, marzahn, karlshorst } = samples();
  const html = view([copy(kreuzberg, "added-1", "Anton"), copy(marzahn, "added-2", "Berta"), copy(kreuzberg, "added-3", "Caesar"), copy(marzahn, "added-4", "Dora"), karlshorst]);
  assert.ok(element(html, /<[a-z]+\b[^>]*id="decide"/), "the question");
  assert.ok(buttons(html).some((b) => b.text === "Compare now"));
});

test("BH-372 All flats compares up to three side by side and says which to see first", () => {
  const { kreuzberg, marzahn } = samples();
  const three = [copy(kreuzberg, "added-1", "Anton"), copy(marzahn, "added-2", "Berta"), copy(kreuzberg, "added-3", "Caesar", 0.3)];
  const { side } = compare(three);
  const first = three.find((f) => f.id === side.first.id).name;
  const html = view(three);
  const table = element(html, /<[a-z]+\b[^>]*id="compare"/);
  for (const flat of three) assert.ok(words(table).includes(flat.name), flat.name);
  assert.doesNotMatch(words(table), /Kitas/, "a row that is the same for all three is not there");
  assert.ok(words(html).includes(`See ${first} first`), words(html));
  for (const line of ["For it", "Against it", "No rent limit"]) assert.ok(words(html).includes(line), line);
  assert.ok(buttons(html).some((b) => b.text === "Change"));
  assert.doesNotMatch(words(html), /you picked/i);
});

/** All flats on the real page, with five invented flats of the visitor. */
async function fiveOnThePage(t) {
  const page = await visit(t);
  for (const [i, rent] of [600, 700, 800, 1500, 1600].entries()) await page.addListing(`Helle Wohnung\nKarl-Marx-Allee ${90 + i * 2}\n10243 Berlin\nKaltmiete: ${rent} €\nWohnfläche: 60 m²\nZimmer: 2`);
  await page.press("open", "list");
  const html = () => page.byId("pages").innerHTML;
  const limit = async (value) => { await page.press("limit-open"); page.byId("rent-limit").value = value; await page.press("limit"); };
  return { ...page, html, limit, said: () => words(html()) };
}

test("BH-370 on the page: Keep takes a row away, Set aside counts the flats and Undo brings them back", async (t) => {
  const page = await fiveOnThePage(t);
  await page.limit("900");
  assert.match(page.said(), /2 of your 5 flats can go/);
  await page.press("keep", "added-4");
  assert.match(page.said(), /1 of your 5 flats can go/);
  assert.equal(action(page.html(), "keep").length, 1);
  await page.press("set-aside");
  assert.match(page.said(), /1 set aside/);
  await page.press("unaside");
  assert.doesNotMatch(page.said(), /\d set aside/);
  assert.equal(action(page.html(), "keep").length, 1);
});

test("BH-371 and BH-372 on the page: an answer moves the question on, Compare now compares, and the limit is used", async (t) => {
  const page = await fiveOnThePage(t);
  const asked = () => words(element(page.html(), /<[a-z]+\b[^>]*id="decide"/));
  assert.match(asked(), /Karl-Marx-Allee 90/);
  await page.press("decide", "added-1 genuine yes");
  assert.doesNotMatch(asked(), /Is Karl-Marx-Allee 90 really/);
  await page.press("compare-now");
  assert.equal(asked(), "");
  assert.match(page.said(), /No rent limit/);
  await page.limit("900");
  assert.match(page.said(), /Rent limit 900 €/);
});

test("BH-373 the flat page ends with two filled buttons with icons, and Remove offers Undo", async (t) => {
  const own = addText(createState(), "Helle Wohnung\nKarl-Marx-Allee 90\n10243 Berlin\nKaltmiete: 700 €");
  for (const state of [open(own, "added-1"), open(createState(), "kreuzberg")]) {
    const html = flatView(state);
    const end = html.slice(html.indexOf(byId(html, "owner-knows")) + byId(html, "owner-knows").length);
    const remove = /<button\b[^>]*data-action="remove"[^>]*>[\s\S]*?<\/button>/.exec(end)?.[0] ?? "";
    const samples_ = [...end.matchAll(/<(button|summary)\b[^>]*>[\s\S]*?<\/\1>/g)].map((m) => m[0]).find((b) => words(b) === "Samples") ?? "";
    assert.equal(words(remove), "Remove this flat");
    assert.ok(samples_, "Samples");
    const classes = (b) => (/^<\w+\b[^>]*?class="([^"]*)"/.exec(b)?.[1] ?? "").split(" ");
    for (const b of [remove, samples_]) {
      assert.equal(b.match(/<svg\b/g)?.length, 1, "one icon");
      assert.ok(!classes(b).includes("lnk") && classes(b)[0], "filled, no text link");
    }
    assert.ok(classes(remove).some((c) => classes(samples_).includes(c)), "the same look");
    assert.ok(!classes(remove).some((c) => /bad|warn|danger|red/.test(c)), "not red");
  }
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  await page.press("remove", "kreuzberg");
  assert.match(page.byId("pages").innerHTML, /data-action="undo"/);
});
