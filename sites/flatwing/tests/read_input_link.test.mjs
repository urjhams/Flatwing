// CO-09: a link is recognised and never opened. Every address here is made up by hand.
import test from "node:test";
import assert from "node:assert/strict";
import * as input from "../js/read_input.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const SENTENCE = { other: "I can't open this site. Copy the page and paste it here.", portal: "It does not let me in. Print that page as a PDF and add it here." };

// Fails on this assertion, not on the import, while readLink is not there.
const readLink = (...args) => {
  assert.equal(typeof input.readLink, "function", "not built: readLink in read_input.js");
  return input.readLink(...args);
};
// Every case is compared at once, so a failure shows all the links that are read wrongly.
const kinds = (kind, links) => {
  const got = links.map((link) => [link, readLink(link)?.kind, readLink(link)?.sentence]);
  assert.deepEqual(got, links.map((link) => [link, kind, SENTENCE[kind]]));
};

waiting("a portal link is named as a portal and the visitor is told to add the page as a PDF (BH-269)", () => {
  const links = [
    "https://www.immobilienscout24.de/expose/123456789",
    "https://www.kleinanzeigen.de/s-anzeige/helle-wohnung/1234567890-203-3331",
    "https://www.wg-gesucht.de/wohnungen-in-Berlin-Mitte.12345678.html",
    "http://immobilienscout24.de/expose/123456789",
    "https://m.kleinanzeigen.de/s-anzeige/1234567890",
  ];
  const want = "It does not let me in. Print that page as a PDF and add it here.";
  assert.deepEqual(links.map((link) => [link, readLink(link)?.kind, readLink(link)?.sentence]), links.map((link) => [link, "portal", want]));
});

test("any other site gets the same sentence, also a name that only looks like a portal", () => {
  kinds("other", [
    "https://www.wohnung-berlin.example/ws101",
    "http://flats.example/listing?id=7",
    "https://immobilienscout24.de.evil.example/expose/1",
    "https://not-kleinanzeigen.de.example/s-anzeige/1",
    "https://wohnung.example/?from=www.wg-gesucht.de",
  ]);
});

test("a typed link without http, or with space around it, is still a link", () => {
  kinds("portal", [
    "www.immobilienscout24.de/expose/123456789",
    "kleinanzeigen.de/s-anzeige/1234567890",
    "  https://www.wg-gesucht.de/12345678.html\n",
  ]);
  kinds("other", ["www.wohnung-berlin.example"]);
});

test("nothing is fetched: the fetch that throws is never called", () => {
  const calls = [];
  const fetch = (...args) => { calls.push(args); throw new Error("no network"); };
  const before = globalThis.fetch;
  globalThis.fetch = fetch;
  try {
    for (const link of ["https://www.immobilienscout24.de/expose/1", "https://www.wohnung-berlin.example/a"]) {
      const answer = readLink(link, { fetch });
      assert.equal(typeof answer.then, "undefined", "the answer is there at once");
      assert.equal(answer.sentence, SENTENCE[answer.kind]);
    }
  } finally {
    globalThis.fetch = before;
  }
  assert.deepEqual(calls, []);
});

// BH-040
test("a link inside listing text does not turn the text into a link", () => {
  const listing = "2 Zimmer in Mitte\n54 m²\nKaltmiete: 690 €\nMehr Bilder: https://www.immobilienscout24.de/expose/123456789";
  assert.equal(readLink(listing), null);
  assert.equal(readLink("https://www.wohnung-berlin.example/ws101\n3 Zimmer, 78 m², 2. OG, Kaltmiete 1.150 €"), null);
  const { flat } = input.readInput(listing);
  assert.deepEqual([flat.rooms, flat.size, flat.rent], [2, 54, 690]);
});

test("text without any link is not a link", () => {
  for (const text of ["", "hello", "Schönhauser Allee 100, 10439 Berlin", "Ruhige Wohnung, 3.OG, 78 m²"]) {
    assert.equal(readLink(text), null, text);
  }
});
