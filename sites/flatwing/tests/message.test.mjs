// The message the visitor sends to an owner (SPEC sections 3 and 4), slice CO-03.
//
// write_message(flat, question) -> { german, meaning }
//   flat      { id, ref?, name?, claim?, rent?, ... }
//   question  a fact ("genuine", "side", "pets", "heating", "floor", "viewings") or the visitor's own words
//   german    the text to copy and send
//   meaning   what it says, in English
import test from "node:test";
import assert from "node:assert/strict";
import { write_message } from "../js/message.js";

const flat = (more = {}) => ({ id: "marzahn", ref: "WS-103", name: "Marzahn", claim: "High floor, next to the S-Bahn", rent: 450, size: 72, ...more });
const FACTS = ["genuine", "side", "pets", "heating", "floor", "viewings"];

const texts = (value) => (typeof value === "string" ? [value] : Object.values(value ?? {}).flatMap(texts));
const EM_DASH = /\u{2014}/u;

/** No address of any site anywhere in what comes back. Every sentence has a space after its full stop. */
function noAddress(result, input) {
  for (const text of texts(result)) {
    const why = `${input} -> ${text}`;
    assert.doesNotMatch(text, /:\/\//, why);
    assert.doesNotMatch(text, /www\./i, why);
    assert.doesNotMatch(text, /[\p{L}\d-]{2,}\.\p{L}{2,}/u, why);
    assert.doesNotMatch(text, /(\d{1,3}\.){3}\d{1,3}/, why);
  }
}

// BH-010
test("each question gives a German text with the flat number and its meaning in English", () => {
  const about = {
    genuine: [/frei/i, /free|available/i],
    side: [/Schlafzimmer/, /bedroom/i],
    pets: [/Haustier|Katze/, /\bpets?\b|\bcat\b/i],
    heating: [/Heizung/, /heating/i],
    floor: [/Stock|Etage|Geschoss/, /floor/i],
    viewings: [/besichtig/i, /view|see (it|the flat)|visit/i],
  };
  for (const fact of FACTS) {
    const { german, meaning } = write_message(flat(), fact);
    assert.match(german, about[fact][0], fact);
    assert.match(meaning, about[fact][1], fact);
    assert.match(german, /WS-103/, fact);
    assert.notEqual(german, meaning, fact);
    assert.doesNotMatch(`${german} ${meaning}`, /undefined|null|\[object/, fact);
    assert.doesNotMatch(`${german} ${meaning}`, EM_DASH, fact);
  }
});

// BH-010
test("a yes or no question asks for a number: 1 = ja, 2 = nein", () => {
  for (const question of ["pets", "heating", "Ist eine Einbauküche dabei?"]) {
    const { german, meaning } = write_message(flat(), question);
    assert.match(german, /1 = ja\b.*, 2 = nein\b/, question);
    assert.match(meaning, /1 = yes\b.*, 2 = no\b/i, question);
  }
});

// BH-010
test("the side question asks for a number for the yard or the street", () => {
  const { german, meaning } = write_message(flat(), "side");
  assert.match(german, /1 = zum Hof, 2 = zur Straße/);
  assert.match(meaning, /1 = .*yard.*, 2 = .*street/i);
});

// BH-010
test("the question whether the flat is on offer asks for a number", () => {
  const { german, meaning } = write_message(flat(), "genuine");
  assert.match(german, /1 = ja\b.*2 = (nein|vergeben)/);
  assert.match(meaning, /1 = yes\b.*2 = /i);
});

// BH-010
test("the visitor's own question stands in the message", () => {
  const { german } = write_message(flat(), "Ist eine Einbauküche dabei?");
  assert.ok(german.includes("Ist eine Einbauküche dabei?"), german);
  assert.match(german, /WS-103/);
});

// BH-010
test("a flat without a number still gets a message", () => {
  const { german, meaning } = write_message(flat({ ref: undefined }), "pets");
  assert.match(german, /Wohnung/);
  assert.match(german, /1 = ja, 2 = nein/);
  assert.doesNotMatch(`${german} ${meaning}`, /undefined|null/);
});

// BH-031
test("the message holds neither the rent nor the listing's words", () => {
  for (const fact of FACTS) {
    const all = texts(write_message(flat(), fact)).join(" ");
    assert.doesNotMatch(all, /450|next to the S-Bahn/, fact);
  }
});

const ADDRESSES = [
  "https://www.wohnung-berlin.example/ws103?ref=1",
  "http://192.168.10.4/login",
  "HTTPS://EVIL.EXAMPLE",
  "www.immobilienscout24.de/expose/160384221",
  "lindenhof.example",
  "müller-wohnen.de/angebot",
  "bit.ly/3xYzAbC",
  "wa.me/4915100000000",
  "t.me/wohnung_berlin",
  "frau.weber@post.example",
];

// BH-037
test("no address in the visitor's question reaches the message, and the question stays", () => {
  for (const address of ADDRESSES) {
    const result = write_message(flat(), `Ist eine Einbauküche dabei? Siehe ${address}`);
    noAddress(result, address);
    assert.match(result.german, /Ist eine Einbauküche dabei\?/, address);
    assert.match(result.german, /1 = ja, 2 = nein/, address);
  }
});

// BH-037
test("no address in the flat data reaches any message", () => {
  for (const address of ADDRESSES) {
    const dirty = flat({ ref: `WS-103 ${address}`, id: address, name: address, claim: `Mehr auf ${address}`, listing: address, url: address });
    for (const question of [...FACTS, "Ist eine Einbauküche dabei?"]) {
      const result = write_message(dirty, question);
      noAddress(result, `${question}, ${address}`);
      assert.match(result.german, /Wohnung/, address);
    }
  }
});

// BH-037
test("a question that is nothing but an address still leaves no address", () => {
  for (const address of ADDRESSES) noAddress(write_message(flat({ ref: address }), address), address);
});
