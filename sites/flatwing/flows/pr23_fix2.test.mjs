// The second fix round of "Remember and continue": keys in pasted text, a night figure without its road answer, the kit's link
// entries, an honest "nothing here", several facts on one card, and the limits of time, presses and length. The page is the
// one of remembered_page.mjs: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { noKeys, read, write } from "../js/keep.js";
import { isAnsweredBy } from "../js/ui/remember.js";
import { createState } from "../js/ui/store.js";
import { daysAgo, device, flatOf, LIMIT, LISTING, PRIVATE, rewrite, soon, today, until, visit } from "./remembered_page.mjs";

const LEFT = "[left out: looks like a key]";
const KARL = "Karl-Marx-Allee 90";
const chars = (n) => "Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z".repeat(4).slice(0, n);
const kept = (text) => read(write({ ...createState(), flats: [flatOf("added-1", KARL, { text, replies: [{ words: text, clear: true }] })], next: 2 }, { today: today() })).flats[0];

// ---- 1. keys ----
const PREFIXES = {
  Otari: "otk_", "Otari EU": "otk_v1_eu_", "Otari self-hosted": "tk-", "Gemini, older": "AIza", Gemini: "AQ.", Groq: "gsk_", OpenRouter: "sk-or-v1-", OpenAI: "sk-proj-", "OpenAI service account": "sk-svcacct-", "OpenAI, plain": "sk-",
  Anthropic: "sk-ant-", xAI: "xai-", "Hugging Face": "hf_", Perplexity: "pplx-", Replicate: "r8_", "GitHub, classic": "ghp_", "GitHub, fine-grained": "github_pat_", "a Bearer token": "Bearer ",
};
// BH-060
for (const [name, prefix] of Object.entries(PREFIXES)) {
  test("a key of " + name + " in the middle of a sentence is not kept", () => {
    const key = prefix + chars(24);
    const flat = kept(`Meine Notiz: ${key}. Kaltmiete 900 €`), secret = prefix === "Bearer " ? "Bearer " : "";
    assert.deepEqual([flat.text, flat.replies[0].words], [`Meine Notiz: ${secret}${LEFT}. Kaltmiete 900 €`, `Meine Notiz: ${secret}${LEFT}. Kaltmiete 900 €`]);
  });
}

// BH-060
test("a long run of letters and digits that no listing needs is not kept, whoever made it", () => {
  for (const key of [chars(32), "0123456789abcdef".repeat(2), "eyJhbGciOiJ9.eyJzdWIiOiIxMjM0NSJ9.c2ln-bmF0_dXJl", "550e8400-e29b-41d4-a716-446655440000", "zz_" + chars(40)]) {
    assert.equal(noKeys("Schlüssel " + key + ", bitte."), "Schlüssel " + LEFT + ", bitte.", key);
  }
  assert.equal(noKeys(chars(31)), chars(31), "31 characters are not 32");
});

// BH-060
test("web addresses, account numbers, long words and file names stay as they were pasted", () => {
  const stays = [
    "https://www.immobilien.example/expose/" + chars(40) + "?ref=" + chars(36),
    "www.example.de/wohnung-" + chars(40), "immobilien.example.de/angebote/" + chars(40),
    "IBAN DE89370400440532013000 und MT84MALT011000012345MTLCAST001S",
    "Wohnungsgenossenschaftsmitgliedschaftsbescheinigung2026",
    "Erstbezug-nach-Sanierung-2026-mit-Einbaukueche-und-75m2-Balkon-3OG",
    "Grundriss_Wohnung_Karl-Marx-Allee_90_2026-12-25.pdf",
    "ua_gebaeudealter_baualter.0501170171000100 de_strassen_oberirdischeubahn2022",
  ];
  for (const text of stays) assert.equal(noKeys(text), text);
  assert.equal(noKeys("https://a.example/?key=AIza" + chars(30)), "https://a.example/?key=" + LEFT, "a key of a known provider goes from an address too");
});

// BH-060
test("the rule cuts nothing in the listings, pages and samples of this repository", () => {
  const root = new URL("../", import.meta.url), files = [];
  const walk = (path) => (statSync(new URL(path, root)).isDirectory() ? readdirSync(new URL(path, root)).forEach((name) => walk(path + "/" + name)) : /\.(json|txt|md|js)$/.test(path) && files.push(path));
  ["tests/fixtures", "data", "js/flats.js", "js/ui/samples.js", "js/ui/sample_places.js"].forEach(walk);
  assert.ok(files.length > 20);
  for (const file of files) {
    const text = readFileSync(new URL(file, root), "utf8");
    assert.equal(noKeys(text), text, file);
  }
});

// BH-060
test("a key across the end of the kept text leaves no half behind, and a long run of dots costs no time", { timeout: 5000 }, () => {
  const flat = kept("x".repeat(4990) + " gsk_" + chars(40));
  assert.ok(!flat.text.includes("gsk_"), flat.text.slice(4980));
  assert.equal(noKeys(".".repeat(200_000)).length, 200_000);
});

// ---- 2. a night figure whose road question failed ----
const roadsDown = (url) => url.includes("dc_sonstigestr2022");
const again = async (page, id) => {
  await page.press("keep-again", id);
  await until(() => page.state().reread?.lines, "read again");
  await soon();
};
/** A kept flat whose figures are 40 days old, on a new visit. */
async function oldFlat(t, city) {
  const page = await visit(t);
  const { id } = await page.add(KARL);
  await page.press("keep-yes");
  rewrite(page.on, (entry) => void (entry.flats[0].read = daysAgo(40)));
  return { id, back: await page.reload({ city }) };
}

// BH-063
test("a night figure without its road answer counts as unanswered", () => {
  const night = (calculated) => ({ value: { quiet: 40, loud: 60, street: { db: 60, calculated }, yard: { db: 40, calculated } }, source: "s", date: "2022" });
  assert.deepEqual([true, false, null].map((c) => isAnsweredBy("noise", night(c))), [true, true, false]);
  assert.equal(isAnsweredBy("noise", { value: { street: null, yard: { db: 40, calculated: null } }, source: "s" }), false);
});

// BH-063
test("only the road question fails when the figures are read again: no day, the old night figure stays, and the page says which part", LIMIT, async (t) => {
  const { id, back } = await oldFlat(t, { down: roadsDown });
  const before = back.own()[0].city.noise;
  assert.equal(before.value.street.calculated, true);
  await again(back, id);
  assert.deepEqual([back.own()[0].read, back.own()[0].city.noise], [daysAgo(40), before]);
  assert.match(back.shown(), /Could not be read again: the roads for the night noise\. The old figures stay\./);
  assert.match((await back.reload()).shown(), /Read them again\?/);
});

// BH-063
test("only the road question fails at the first look: no day, and the next visit offers to read them again", LIMIT, async (t) => {
  const page = await visit(t, device(), { city: { down: roadsDown } });
  const { id } = await page.add(KARL);
  assert.equal(page.own()[0].read, undefined);
  const back = await page.reload({ city: { down: roadsDown } });
  assert.match(back.shown(), /were not all read/);
  await again(back, id);
  assert.match(back.shown(), /Could not be read again: the roads for the night noise\./);
  assert.equal(back.own()[0].read, undefined);
});

// ---- 3. forgetting and the kit's link entries ----
// BH-064
test("Forget everything takes the kit's link entries away too", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  const link = "nsdeploy-link-v1::https://flatwing.example/::network::partner";
  page.on.device.set(link, "https://partner.example").set("another-key", "stays");
  page.on.tab.set(link, "https://partner.example");
  await page.press("home");
  await page.press("keep-forget");
  await page.press("keep-forget-yes");
  await until(() => page.own().length === 0, "forgotten");
  assert.deepEqual([[...page.on.device.keys()], [...page.on.tab.keys()]], [["another-key"], []]);
});
