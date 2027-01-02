// Part B of Quân's addition 4 (1 January 2027) on the page: the call of the relay's task "read a listing", the row
// after the model's second reading, and what the start page says. Stand-ins only: no network, no real model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PROMPT, secondRead } from "../js/listing/read/second_reader.js";
import { askListing } from "../js/ui/read_send.js";
import { fileRow, pickStreet, secondRow } from "../js/ui/rows.js";
import { createState } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";

const TEXT = "angemeldet als Jonas Erfunden\nHelle Wohnung\nWiener Straße 12, Kreuzberg, 10999 Berlin\nKaltmiete: 1.000 €\nZimmer: 2\nBaujahr: 1962\nIhr Ansprechpartner\nPetra Ausgedacht\nTelefon 030 0000000";
const ADDRESS = "Wiener Straße 12, 10999 Berlin";
const rules = (facts) => ({ facts, unsure: {}, streets: [], plan: null, pictures: [], why: null, text: TEXT });
const ANSWER = JSON.stringify({ rent: { value: 1000, quote: "Kaltmiete: 1.000 €" }, rooms: { value: 2, quote: "Zimmer: 2" }, year: { value: 1962, quote: "Baujahr: 1962" } });

test("part B: the page asks the relay's task with the prompt and the lines only, and a refusal keeps its status", async (t) => {
  const calls = [];
  const replies = [{ ok: true, json: async () => ({ content: ANSWER, model: "stand-in" }) }, { ok: false, status: 429 }];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).endsWith("agent-manifest.json")) return { json: async () => ({ llm_router: { base_url: "https://relay.example/v1" } }) };
    calls.push([String(url), init]);
    return replies.shift();
  });
  const got = await secondRead(rules({ address: ADDRESS, rent: 1000, rooms: 3 }), askListing);
  const [[url, { method, body }]] = calls, sent = JSON.parse(body);
  assert.deepEqual([url, method, Object.keys(sent)], ["https://relay.example/v1/read-listing", "POST", ["system", "lines"]]);
  assert.equal(sent.system, PROMPT);
  assert.deepEqual(sent.lines, ["Wiener Straße 12, Kreuzberg, 10999 Berlin", "Kaltmiete: 1.000 €", "Zimmer: 2", "Baujahr: 1962"]);
  assert.doesNotMatch(body, /Jonas|Erfunden|Petra|Ausgedacht|angemeldet|030/, "no name, no login line, no contact box");
  assert.deepEqual([got.facts, got.unsure, got.quotes], [{ address: ADDRESS, rent: 1000, year: 1962 }, { rooms: [3, 2] }, { year: "Baujahr: 1962" }]);
  const before = rules({ rent: 1000 });
  assert.equal(await secondRead(before, askListing), before, "no credit: the result of the rules stands");
});

test("part B: the row shows what only the model read with its quote, says what is not sure, and hands the fact on to Search", async () => {
  const before = rules({ address: ADDRESS, rent: 1000, rooms: 3 });
  const first = fileRow(createState(), "print.pdf", before);
  const [{ id, line: was }] = first.rows;
  assert.ok(first.rows[0].opens, "the flat can be opened before the model has answered");
  const [row] = secondRow(first, id, before, await secondRead(before, async () => ANSWER)).rows;
  assert.match(row.line, /Year built: 1962, read by the AI model from "Baujahr: 1962"\./);
  assert.match(row.line, /Rooms not sure: 3 or 2\./);
  assert.doesNotMatch(was, /AI model|not sure/);
  assert.ok(row.listing.split("\n").includes("Baujahr: 1962") && !/Zimmer/.test(row.listing), row.listing);
  assert.equal(row.address, ADDRESS);
});

test("part B: an address he chose stays when the model answers, and a row that is gone is left alone", async () => {
  const before = { ...rules({ rent: 1000 }), streets: ["Ohlauer Straße 3, 10999 Berlin", "Wiener Straße 12, 10999 Berlin"] };
  const first = fileRow(createState(), "print.pdf", before), { id } = first.rows[0];
  const second = await secondRead(before, async () => ANSWER);
  const [row] = secondRow(pickStreet(first, id, "Ohlauer Straße 3, 10999 Berlin"), id, before, second).rows;
  assert.deepEqual([row.address, row.streets, row.facts.year, row.opens], ["Ohlauer Straße 3, 10999 Berlin", [], 1962, true]);
  const empty = createState();
  assert.deepEqual(secondRow(empty, id, before, second).rows ?? [], []);
});

test("part B: the line about the AI model stays word for word, and More names who can get the text", () => {
  const html = startView(createState());
  assert.ok(html.includes("An AI model reads the text of the listing. Contact details are taken out first."));
  const more = /<details id="more">([^]*?)<\/details>/.exec(html)[1];
  assert.match(more, /The text of a listing goes to an AI model of Cloudflare Workers AI through Flatwing's relay/);
  assert.doesNotMatch(startView(createState(), { modelReads: false }), /Workers AI/, "nothing is sent: no provider is named");
});
