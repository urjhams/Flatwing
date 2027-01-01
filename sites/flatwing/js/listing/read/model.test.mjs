// Lane read: the reader of the model's answer. The model is a stand-in that hands out pieces of text.
import assert from "node:assert/strict";
import { test } from "node:test";
import { modelOf, PROMPT } from "./model.js";
import { readListing } from "./read_listing.js";

test("each complete line of the model's answer gives its claim, a broken line gives none, and only the cleaned text is sent", async () => {
  const sent = [];
  const send = async function* (messages) {
    sent.push(messages);
    yield '{"quote":"Zimmer: 2","kind":"ro';
    yield 'oms","place":"flat"}\nnot json\n```\n{"quote":"Etage: 3. OG",';
    yield '"kind":"floor","place":"flat"}';
  };
  const got = [];
  const answer = await readListing("Zimmer: 2\nEtage: 3. OG\nTelefon: 030 00000012", { model: modelOf(send), onClaim: (c) => got.push(c.kind) });
  assert.deepEqual(answer, { claims: [{ quote: "Zimmer: 2", kind: "rooms", place: "flat" }, { quote: "Etage: 3. OG", kind: "floor", place: "flat" }], by: "model" });
  assert.deepEqual(got, ["rooms", "floor"]);
  assert.deepEqual(sent, [[{ role: "system", content: PROMPT }, { role: "user", content: "Zimmer: 2\nEtage: 3. OG" }]]);
});

test("the page's own reader finds the plain lines of the fixture, each with its kind", async () => {
  const { readFileSync } = await import("node:fs");
  const { text, claims } = JSON.parse(readFileSync(new URL("./fixtures/claims.json", import.meta.url), "utf8"));
  const { claims: found, by } = await readListing(text, { modelReads: false });
  assert.equal(by, "page");
  for (const claim of found) assert.deepEqual(claim, claims.find((c) => c.kind === claim.kind), claim.kind);
  assert.equal(found.length, claims.length);
});
