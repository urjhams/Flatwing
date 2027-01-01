// Lane read, F1: BH-170 to BH-176. The model is a stand-in: an async generator that yields fixed claims.
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";

const load = async () => (await import("./read_listing.js")).readListing;

const LISTING = [
  "Helle Wohnung in Musterstadt (invented, this flat does not exist)",
  "Kaltmiete: 700 €",
  "Wohnfläche: 58 m²",
  "Zimmer: 2",
  "Etage: 3. OG",
  "Gas-Zentralheizung",
  "Haustiere nach Absprache",
].join("\n");

const claim = (quote, kind, place, more) => ({ quote, kind, place, ...more });
const stand = (claims, sent = []) => async function* model(text) { sent.push(text); yield* claims; };
const oneSpace = (s) => s.replace(/\s+/g, " ");
const assertVerbatim = (claims, text) => {
  assert.ok(claims.length > 0, "no claim at all");
  for (const c of claims) assert.ok(oneSpace(text).includes(oneSpace(c.quote)), `not in the listing: ${c.quote}`);
};

test("BH-170 the listing reader hands on only claims with the listing's exact words", async () => {
  const readListing = await load();
  const good = claim("Wohnfläche: 58 m²", "size", "flat");
  const changed = claim("Wohnfläche: 68 m²", "size", "flat");
  const answer = await readListing(LISTING, { model: stand([good, changed]) });
  assert.equal(answer.by, "model");
  assert.deepEqual(answer.claims, [good]);
});

test("BH-171 names, contacts, other flats and adverts are not sent to the model", async () => {
  const readListing = await load();
  const about = ["Wohnfläche: 58 m²", "Kaltmiete: 700 €", "Die Küche ist neu."];
  const private_ = [
    "Ihre Ansprechpartnerin: Frau Erika Beispiel",
    "E-Mail: erika.beispiel@example.com",
    "Telefon: 030 00000012",
    "Werbung: Jetzt zu Beispielstrom wechseln und 100 € sparen!",
    "Viele Grüße",
    "Max Mustermann",
    "Ähnliche Angebote",
    "4 Zimmer in Beispielhausen, Kaltmiete: 1.999 €",
  ];
  const named = [
    "Herr Beispiel zeigt Ihnen die Wohnung.", "Bitte melden Sie sich bei Frau Dr. Muster-Mann.", "Familie Beispiel wohnt im Haus.",
    "Mr Sample will show you the flat.", "Mrs. Sample has the keys.", "Ask Ms Sample.",
  ];
  const asText = ["2 Zimmer in Musterstadt", ...about, ...named, ...private_].join("\n");
  // The same page as the words of a PDF come out: two pages, the contact on the second.
  const asPdf = [["Exposé", "2 Zimmer in Musterstadt", ...about, ...named].join("\n"), private_.join("\n")].join("\n\n");
  for (const text of [asText, asPdf]) {
    const sent = [];
    await readListing(text, { model: stand([], sent) });
    assert.equal(sent.length, 1);
    for (const line of about) assert.ok(sent[0].includes(line), `the description is gone: ${line}`);
    for (const word of ["Erika", "Beispiel@", "erika.beispiel", "@", "00000012", "Mustermann", "Beispielstrom", "Beispielhausen", "1.999"]) {
      assert.ok(!sent[0].includes(word), `sent to the model: ${word}`);
    }
    for (const name of ["Beispiel", "Muster-Mann", "Sample"]) assert.ok(!sent[0].includes(name), `sent to the model: ${name}`);
    for (const rest of ["zeigt Ihnen die Wohnung", "will show you the flat"]) assert.ok(sent[0].includes(rest), `the sentence is gone: ${rest}`);
  }
  const sent = [];
  const wishes = { rent_limit: 987 };
  await readListing(asText, { model: stand([], sent), wishes });
  assert.equal(sent.length, 1);
  assert.ok(!sent[0].includes("987"), "a wish was sent to the model");
});

test("BH-172 if the cleaning fails nothing is sent and the page's own reader does the work", async () => {
  const readListing = await load();
  const failures = {
    "the cleaning throws": () => { throw new Error("cleaning broke"); },
    "an email address is left": (text) => `${text}\nerika.beispiel@example.com`,
    "a phone number is left": (text) => `${text}\nTelefon: 030 00000012`,
  };
  for (const [name, clean] of Object.entries(failures)) {
    const sent = [];
    const answer = await readListing(LISTING, { model: stand([], sent), clean });
    assert.equal(sent.length, 0, `${name}: the model was called`);
    assert.equal(answer.by, "page", name);
    assert.ok(typeof answer.why === "string" && answer.why.trim(), `${name}: no sentence why`);
    assertVerbatim(answer.claims, LISTING);
  }
});

test("BH-173 unknown kinds are dropped, a wrong place is set right, nothing is added", async () => {
  const readListing = await load();
  const answer = await readListing(LISTING, { model: stand([
    claim("Haustiere nach Absprache", "vibe", "flat"),
    claim("Etage: 3. OG", "floor", "roof"),
    claim("Haustiere nach Absprache", "pets", "street side"),
  ]) });
  assert.deepEqual(answer.claims, [
    claim("Etage: 3. OG", "floor", "flat"),
    claim("Haustiere nach Absprache", "pets", "about you"),
  ]);
});

test("BH-174 a result, source or date from the model is thrown away", async () => {
  const readListing = await load();
  const answer = await readListing(LISTING, { model: stand([
    claim("Kaltmiete: 700 €", "rent", "flat", { result: "fits", source: "the model", date: "2026-01-01", verdict: "good" }),
  ]) });
  assert.deepEqual(answer.claims, [claim("Kaltmiete: 700 €", "rent", "flat")]);
});

test("BH-175 the first claim is handed on within 2 seconds, before the model has finished", async (t) => {
  const readListing = await load();
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const settle = () => new Promise((done) => setImmediate(done));
  async function* model() {
    await wait(1000);
    yield claim("Kaltmiete: 700 €", "rent", "flat");
    await wait(4000);
    yield claim("Zimmer: 2", "rooms", "flat");
  }
  const got = [];
  const done = readListing(LISTING, { model, onClaim: (c) => got.push({ quote: c.quote, at: Date.now() }) });
  await settle();
  t.mock.timers.tick(1000);
  await settle();
  assert.deepEqual(got, [{ quote: "Kaltmiete: 700 €", at: 1000 }]);
  t.mock.timers.tick(4000);
  assert.equal((await done).claims.length, 2);
});

test("BH-176 when the free amount is used up the page's own reader does the work and says so", async () => {
  const readListing = await load();
  // eslint-disable-next-line require-yield
  async function* model() { throw Object.assign(new Error("429"), { httpStatus: 429 }); }
  const answer = await readListing(LISTING, { model });
  assert.equal(answer.by, "page");
  assert.match(answer.why, /free .*used up/i);
  assertVerbatim(answer.claims, LISTING);
});

test("BH-178 a model that hangs or fails hands the work to the page's own reader after the time limit", { timeout: 5000 }, async () => {
  const { readListing, MODEL_WAIT_MS } = await import("./read_listing.js");
  assert.equal(MODEL_WAIT_MS, 6000);
  const never = () => new Promise(() => {});
  const fail = (more) => { throw Object.assign(new Error("down"), more); };
  const models = {
    "never a claim": async function* () { await never(); },
    "throws with no status": async function* () { fail(); },
    "throws with 500": async function* () { fail({ httpStatus: 500 }); },
    "one claim, then nothing": async function* () { yield claim("Kaltmiete: 700 €", "rent", "flat"); await never(); },
  };
  for (const [name, model] of Object.entries(models)) {
    const start = Date.now();
    const answer = await readListing(LISTING, { model, waitMs: 20 });
    if (name === "never a claim") assert.ok(Date.now() - start < 1000, "waited more than 1 second");
    assert.equal(answer.by, "page", name);
    assert.match(answer.why, /AI model/, name);
    assert.match(answer.why, /did not answer/, name);
    assertVerbatim(answer.claims, LISTING);
  }
});

test("BH-264 with the switch off the listing's text is not sent to a model", async () => {
  const { readListing, MODEL_READS } = await import("./read_listing.js");
  assert.equal(typeof MODEL_READS, "boolean");
  const sent = [];
  const answer = await readListing(LISTING, { model: stand([], sent), modelReads: false });
  assert.equal(sent.length, 0, "the model was called");
  assert.equal(answer.by, "page");
});
