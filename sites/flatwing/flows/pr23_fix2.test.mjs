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
  assert.deepEqual([[...page.on.device.keys()], [...page.on.tab.keys()]], [["another-key", "flatwing-forget"], ["flatwing-forget-seen"]], "of this site only the time of the forgetting stays");
});

// ---- 4. an honest "nothing here", and several questions on one card ----
// BH-063
test("a source that now has nothing here is said so, the old figure stays, and the day is set", LIMIT, async (t) => {
  const { id, back } = await oldFlat(t);
  const before = back.own()[0].city.noise, { fetch } = globalThis;
  globalThis.fetch = async (url) => (decodeURIComponent(String(url)).includes("aa_fp_gesamt2022") ? { ok: true, status: 200, json: async () => ({ features: [] }) } : fetch(url));
  await again(back, id);
  assert.match(back.shown(), /The city has nothing here now: Night noise\. The old figures stay\. Read again today\./);
  assert.doesNotMatch(back.shown(), /Could not be read|Nothing changed/);
  assert.deepEqual([back.own()[0].read, back.own()[0].city.noise], [today(), before]);
  assert.doesNotMatch((await back.reload()).shown(), /Read them again\?/);
});

/** Two flats with questions on answer cards: two questions on the first card, one on the second. card: what each code answers. */
async function twoCards(t, card) {
  const page = await visit(t);
  await page.addListed(KARL, LISTING);
  await page.addListed("Leipziger Straße 47", PRIVATE);
  await page.press("keep-yes");
  rewrite(page.on, (entry) => {
    const [one, two] = entry.flats.map((f) => f.id), date = today(), to = (code) => ({ kind: "card", code });
    entry.put = [{ flat: one, fact: "pets", to: to("FW-AAAA"), date }, { flat: one, fact: "heating", to: to("FW-AAAA"), date }, { flat: two, fact: "pets", to: to("FW-BBBB"), date }];
  });
  const back = await page.reload({ card });
  await back.press("keep-check");
  return back;
}
const answered = (answers) => async ({ ref }) => ({ ref, known: true, answers, as_of: today(), by: "card" });

// BH-062
test("a card is asked once for all its questions, and each question without an answer is named", LIMIT, async (t) => {
  const back = await twoCards(t, answered({ heat: "no" }));
  assert.equal(back.shown().split("FW-AAAA, listing WS-201").length - 1, 1, "one line for one card");
  await back.press("keep-send", "card");
  assert.deepEqual(back.seen.cards, [{ code: "FW-AAAA", ref: "WS-201" }, { code: "FW-BBBB", ref: "AB-7788" }]);
  assert.match(back.shown(), /Karl-Marx-Allee 90: Heating: no\./);
  assert.equal(back.shown().split("Karl-Marx-Allee 90: the card FW-AAAA has no answer to this yet.").length - 1, 1);
  assert.equal(back.state().flats.find((f) => f.name === KARL).got.heating.value, "no");
});

// BH-062
test("one of two cards does not answer: it is named, and nothing says that nothing changed", LIMIT, async (t) => {
  const back = await twoCards(t, async (request) => {
    if (request.code === "FW-BBBB") throw new Error("down");
    return answered({ heat: "no", cats: "yes" })(request);
  });
  await back.press("keep-send", "card");
  assert.equal(back.state().flats.find((f) => f.name === KARL).got.pets.value, "yes");
  assert.match(back.shown(), /Leipziger Straße 47: the card FW-BBBB did not answer\./);
  assert.doesNotMatch(back.shown(), /Nothing changed|has no answer/);
});

// ---- 5. the limits of days, time, presses and length ----
// BH-063
test("a reading of 31 days is offered to be read again, one of 30 is not", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  for (const [days, offered] of [[30, false], [31, true]]) {
    rewrite(page.on, (entry) => void (entry.flats[0].read = daysAgo(days)));
    assert.equal(/Read them again\?/.test((await page.reload()).shown()), offered, days + " days");
  }
});

/** A call that has no answer until the test ends. Then it fails, so that no timer of the page is left running. */
function unanswered(t) {
  const waiting = [];
  t.after(async () => {
    for (const fail of waiting) fail(new Error("the test is over"));
    await soon();
  });
  return () => new Promise((_, reject) => waiting.push(reject));
}
/** After 10 s of the mocked clock, and not before, the page says this. */
async function after10s(t, page, start, line, warm = 0, limit = 10_000) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // warm: the sources that do answer unpack what they got in turns, with short waits between them. Those waits run on the
  // mocked clock too, and how many there are depends on how fast this machine is just now. So the clock first goes on in
  // steps of 1 ms: at least `warm` of them, and on until no short wait has been open for 200 steps. Never past 5 s of it.
  const mocked = globalThis.setTimeout;
  let turns = 0, step = 0, calm = 0;
  if (warm) globalThis.setTimeout = (run, ms = 0, ...rest) => (ms > 50 ? mocked(run, ms, ...rest) : (turns++, mocked(() => { turns--; run(...rest); }, ms)));
  try {
    start();
    await soon();
    while (warm && step < 5_000 && (step < warm || calm < 200)) {
      t.mock.timers.tick(1);
      step++;
      await soon(2);
      calm = turns === 0 ? calm + 1 : 0;
    }
  } finally {
    globalThis.setTimeout = mocked;
  }
  t.mock.timers.tick(limit - 1 - step);
  await soon();
  assert.doesNotMatch(page.shown(), line, "not before");
  t.mock.timers.tick(1);
  await soon();
  assert.match(page.shown(), line);
}

// BH-063
test("a timetable that never answers gives the no-answer line after its 4 s", LIMIT, async (t) => {
  const { id, back } = await oldFlat(t);
  const { fetch } = globalThis;
  const never = unanswered(t);
  globalThis.fetch = (url) => (String(url).includes("bvg.transport") ? never() : fetch(url));
  await after10s(t, back, () => back.press("keep-again", id), /Could not be read again: To Alex\./, 500, 4_000);
});

/** A kept flat with one open question on an answer card, its consent card open. */
async function oneCard(t, card) {
  const page = await visit(t);
  await page.addListed(KARL, LISTING);
  await page.press("keep-yes");
  rewrite(page.on, (entry) => void (entry.put = [{ flat: entry.flats[0].id, fact: "pets", to: { kind: "card", code: "FW-AAAA" }, date: today() }]));
  const back = await page.reload({ card });
  await back.press("keep-check");
  return back;
}

// BH-062
test("an answer card that never answers gives the no-answer line after 10 s", LIMIT, async (t) => {
  const back = await oneCard(t, unanswered(t));
  await after10s(t, back, () => back.press("keep-send", "card"), /The answers site did not answer\. Nothing changed\./);
});

// BH-062
test("Send pressed twice while the first is on its way asks once", LIMIT, async (t) => {
  const back = await oneCard(t, unanswered(t));
  await back.press("keep-send", "card");
  await back.press("keep-send", "card");
  assert.equal(back.seen.cards.length, 1);
});

// BH-063
test("Read again pressed twice while the first is on its way asks once", LIMIT, async (t) => {
  const { id, back } = await oldFlat(t);
  const { fetch } = globalThis, asked = [], never = unanswered(t);
  globalThis.fetch = (url) => (String(url).includes("bvg.transport") && String(url).includes("/journeys?") ? (asked.push(url), never()) : fetch(url));
  await back.press("keep-again", id);
  await until(() => asked.length > 0, "the way is asked");
  const first = asked.length;
  await back.press("keep-again", id);
  await soon();
  assert.equal(asked.length, first);
});

// BH-060
test("a listing and a reply of 6,000 characters are read back cut to 5,000", () => {
  const long = "Wohnung. ".repeat(667).slice(0, 6000), flat = kept(long);
  assert.equal(long.length, 6000);
  assert.deepEqual([flat.text, flat.replies[0].words], [long.slice(0, 5000), long.slice(0, 5000)]);
});
