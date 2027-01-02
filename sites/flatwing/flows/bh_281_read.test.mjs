// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { day } from "../js/ui/views/html.js";
import { headlineOf } from "../js/ui/views/fit.js";
import { asText, LISTING, TAG, visit, words } from "./bh_26_page.mjs";
import { EXPECTED } from "./owner_page.mjs";

const rows = () => import("../js/ui/rows.js");
const claimsHtml = async () => (await import("../js/ui/views/claims.js")).claimsView;
const WORKING = /asking|reading|working|looking it up/i;
const CLAIMS = [
  { quote: "Wohnfläche: 60 m²", kind: "size", place: "flat", result: "fits", source: "your floor plan", date: null },
  { quote: "Kaltmiete: 700 €", kind: "rent", place: "flat", result: "differs", source: "your wish", date: "2026-12-30" },
  { quote: "Zimmer: 2", kind: "rooms", place: "flat", result: "ask" },
  { quote: "Bitte schicken Sie eine Ausweiskopie", kind: "asks for", place: "about you", result: "too early", source: "the annex, page 1", date: "2026-01-05" },
  { quote: "Religion angeben", kind: "asks for", place: "about you", result: "not allowed", source: "the annex, page 2", date: "2026-01-05" },
];
const wordsOfResult = async () => (await import("../js/tasks/claim_words.js")).resultWords;

test("BH-281 reading starts by itself at Search, and each claim shows its words, result, source and date", async () => {
  const { putInBox, search, gotClaims } = await rows();
  const claimsView = await claimsHtml();
  const calls = [];
  const reader = (text) => (calls.push(text), new Promise(() => {}));
  const boxed = putInBox(createState(), LISTING);
  assert.equal(calls.length, 0);
  assert.doesNotMatch(words(startView(boxed, { modelReads: true }).replace(/An AI model reads[^<]*/, "")), WORKING, "no sign of reading before");
  const flown = await search(boxed, { read: reader });
  assert.deepEqual(calls, [LISTING], "once, with no further action");
  const flat = () => done.flats.find((f) => f.id === flown.flying);
  const done = gotClaims(flown, flown.flying, { claims: CLAIMS, by: "model" });
  assert.equal(claimsView(flown.flats.find((f) => f.id === flown.flying)), "", "no claim yet");
  const items = claimsView(flat()).match(/<li\b[\s\S]*?<\/li>/g) ?? [];
  assert.equal(items.length, CLAIMS.length);
  const resultWords = await wordsOfResult();
  // the order and the fold are BH-355's; a claim is no longer marked with its place
  for (const claim of CLAIMS) {
    const said = words(items.find((li) => words(li).includes(claim.quote)) ?? "");
    const result = claim.kind === "rent" ? resultWords(claim) : claim.result;
    for (const part of [claim.quote, result, claim.source, claim.date && day(claim.date)]) if (part) assert.ok(said.includes(part), `${part} in "${said}"`);
    if (claim.kind === "rent") assert.ok(said.includes("above your rent limit") && !/\bdiffers\b/.test(said), said);
  }
  assert.doesNotMatch(words(claimsView(flat())), WORKING, "no agent at work after the answer");
});

test("BH-282 a sample's own listing is read live, stays marked, and a used-up free amount is said", async () => {
  const { addSamples, search, gotClaims, seeFlat } = await rows();
  const claimsView = await claimsHtml();
  const calls = [];
  const flown = await search(addSamples(createState()), { read: async (text) => (calls.push(text), { claims: [], by: "model" }) });
  const own = createState().flats.find((f) => f.id === "kreuzberg").text;
  assert.deepEqual(calls, [own]);
  const site = new URL("../", import.meta.url);
  for (const file of ["js", "data"].flatMap((dir) => readdirSync(new URL(`${dir}/`, site), { recursive: true }).map((f) => `${dir}/${f}`)).filter((f) => /\.(js|json)$/.test(f) && !/fixtures|test/.test(f))) {
    assert.doesNotMatch(readFileSync(new URL(file, site), "utf8"), /quote"?\s*:\s*["'][^"'\n]*(Kaltmiete: (1\.080|690|450)|Wohnfläche: 72|Etage: (2|5|12)\. OG)/, `${file} holds no claim of a sample`);
  }
  let done;
  for (const why of ["The free amount of the AI model is used up, so only the page's own checks are shown.", "The AI model did not answer, so only the page's own checks are shown."]) {
    done = gotClaims(flown, "kreuzberg", { claims: [], by: "page", why });
    assert.ok(words(claimsView(done.flats.find((f) => f.id === "kreuzberg"))).includes(why), why);
  }
  assert.match(words(flatView(seeFlat(done, "kreuzberg"))), /\binvented\b/i);
});

test("BH-281 words of a listing show as text, never as markup", async () => {
  const { addSamples, search, gotClaims } = await rows();
  const claimsView = await claimsHtml();
  const flown = await search(addSamples(createState()), { read: async () => ({ claims: [], by: "model" }) });
  const shown = (answer) => claimsView(gotClaims(flown, "kreuzberg", answer).flats.find((f) => f.id === "kreuzberg"));
  const claim = { ...CLAIMS[0], quote: TAG };
  asText(shown({ claims: [claim], by: "model" }), "a quote");
  asText(shown({ claims: [{ ...claim, quote: "Zimmer: 2", source: TAG }], by: "model" }), "a source");
  asText(shown({ claims: [], by: "page", why: TAG }), "why");
});

test("BH-281 a rent claim never reads differs, and on WS-102 it has no green sign and no praise", async () => {
  const { addSamples, search, gotClaims } = await rows();
  const claimsView = await claimsHtml();
  const flown = await search(addSamples(createState()), { read: async () => ({ claims: [], by: "model" }) });
  const entry = (id, claim) => claimsView(gotClaims(flown, id, { claims: [claim], by: "model" }).flats.find((f) => f.id === id)).match(/<li\b[\s\S]*?<\/li>/)?.[0] ?? "";
  const source = "Berliner Mietspiegel 2026";
  const above = words(entry("kreuzberg", { quote: "Kaltmiete: 1.080 €", kind: "rent", place: "flat", result: "differs", source, date: "2025-09-01" }));
  assert.ok(above.includes("above the official range") && !/\bdiffers\b/.test(above), above);
  const inside = entry("karlshorst", { quote: "Kaltmiete: 690 €", kind: "rent", place: "flat", result: "fits", source });
  assert.ok(words(inside).includes("inside the official range"), words(inside));
  assert.doesNotMatch(inside, /data-tone="good"/);
  assert.doesNotMatch(words(inside), /\b(good|fair|cheap|great)\b/i);
});

test("BH-281 no good sign in the headline while a claim differs", () => {
  const state = open(createState(), "kreuzberg");
  const flat = state.flats.find((f) => f.id === "kreuzberg");
  const result = { level: "none", headline: "Nothing contradicts the city. That is a good sign, not a promise.", signs: [], ask: [] };
  const six = EXPECTED.samples["WS-101"].F1.map((c) => c.expect);
  const headline = (claims, of = result) => headlineOf(state, { ...flat, claims }, of);
  const counted = (claims, said) => {
    const got = headline(claims);
    assert.equal(got, said);
    assert.doesNotMatch(got, /good sign|Nothing contradicts/);
  };
  counted(six, "2 things to ask about.");
  counted(six.map((c) => ({ ...c, result: c.kind === "year built" ? "differs" : "fits" })), "One thing to ask about.");
  const calm = six.map((c, i) => ({ ...c, result: i % 2 ? "ask" : "fits" }));
  assert.equal(headline(calm), result.headline);
  assert.equal(headline([...calm, { quote: "Kaltmiete: 1.080 €", kind: "rent", place: "flat", result: "differs", source: "your wish" }]), result.headline);
  const hard = { ...result, level: "hard", headline: "Don't pay and don't send your ID" };
  assert.equal(headline([], hard), hard.headline);
  assert.equal(headline(six, hard), hard.headline);
});

test("BH-355 a sample opened by its tab shows what its listing says, with no request", async (t) => {
  const page = await visit(t);
  await page.press("samples");
  const before = page.fetched.length;
  await page.press("open", "kreuzberg");
  assert.match(page.byId("pages").innerHTML, /id="listing-says"[\s\S]*<q>Erbaut: 1925<\/q>/);
  assert.deepEqual(page.fetched.slice(before).filter((url) => /^https?:/.test(url)), []);
});
