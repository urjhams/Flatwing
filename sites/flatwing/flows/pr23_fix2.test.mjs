// The second fix round of "Remember and continue": keys in pasted text, a night figure without its road answer, the kit's link
// entries, an honest "nothing here", several facts on one card, and the limits of time, presses and length. The page is the
// one of remembered_page.mjs: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { noKeys, read, write } from "../js/keep.js";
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
