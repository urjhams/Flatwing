import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readInput, thisFlat } from "../js/read_input.js";

// Pasted text is not ours: a long run of one kind of character must not freeze the page.
const hostile = {
  "a run of dots": (n) => ".".repeat(n),
  "a run of digits and commas": (n) => "1,".repeat(n / 2),
  "energiebedarf repeated on one line": (n) => "energiebedarf ".repeat(Math.ceil(n / 14)).slice(0, n),
};
const best = (text) => Math.min(...[0, 1, 2].map(() => { const from = performance.now(); readInput(text); return performance.now() - from; }));

for (const [name, make] of Object.entries(hostile)) {
  test(`reading time grows with the length, not with its square: ${name}`, () => {
    readInput(make(1000));
    // Growth, not speed: four times the text gives about 4 for linear code and about 16 for quadratic code.
    // The floor of 5 ms keeps timer noise on very short runs from deciding.
    const small = best(make(10_000)), large = best(make(40_000)), ratio = large / Math.max(small, 5);
    assert.ok(ratio < 8, `10,000 characters took ${small.toFixed(0)} ms, 40,000 took ${large.toFixed(0)} ms, ratio ${ratio.toFixed(1)}`);
  });

  test(`a very long paste does not hang: ${name}`, () => {
    // The vm timeout stops a reading that would otherwise run for minutes.
    assert.doesNotThrow(() => vm.runInNewContext("read(text)", { read: readInput, text: make(200_000) }, { timeout: 5000 }));
  });
}

const flat = (text) => readInput(`${text}\n60 m²`).flat;

test("a warm rent after the word Kaltmiete is not taken as the cold rent", () => {
  for (const text of ["Kaltmiete auf Anfrage, 700 € warm", "Nicht kalt, sondern warm: 700 €"]) {
    const { rent, warm } = flat(text);
    assert.deepEqual({ rent, warm }, { rent: undefined, warm: 700 }, text);
  }
});

test("a label that says both cold and warm does not make the figure a cold rent", () => {
  for (const text of ["Miete (kalt/warm): 700 €", "Miete (warm/kalt): 700 €"]) {
    const { rent, warm, price } = flat(text);
    assert.equal(rent, undefined, text);
    assert.ok(warm === 700 || price === 700, `${text}: the figure must be kept as warm or as price, so the visitor is asked`);
  }
});

test("a page that states both rents keeps each one, in either order", () => {
  for (const text of [
    "550 € kalt, 700 € warm",
    "700 € warm, 550 € kalt",
    "700 € warm / 550 € kalt",
    "550 € kalt (700 € warm)",
    "700 € warm (550 € kalt)",
    "550 € Kaltmiete 700 € Warmmiete",
    "Kaltmiete: 550 €, 700 € warm",
    "700 € warm, Kaltmiete: 550 €",
  ]) {
    const { rent, warm } = flat(text);
    assert.deepEqual({ rent, warm }, { rent: 550, warm: 700 }, text);
  }
});

test("the labelled field Etage wins over an N. OG in the prose", () => {
  for (const [text, want] of [
    ["Die Fenster im 7. OG wurden erneuert.\nEtage: 2", 2],
    ["Etage: 2\nDie Fenster im 7. OG wurden erneuert.", 2],
    ["Im 5. OG wohnt der Hausmeister.\nEtage\n2", 2],
    ["Im 5. OG ist der Speicher. Etage: 0", 0],
    // Without a label the prose is still read.
    ["Die Wohnung liegt im 5. OG.", 5],
  ]) assert.equal(flat(text).floor, want, text);
});

// Pins after review

test("a heading of other flats on the first line cuts nothing", () => {
  const text = "Weitere Angebote\nEtage: 2";
  assert.equal(thisFlat(text), text);
});

test("every English heading of similar flats cuts the page", () => {
  for (const what of ["homes", "flats", "properties", "listings"]) assert.equal(thisFlat(`2 Zimmer\nSimilar ${what}\nEtage: 7`), "2 Zimmer\n", what);
});

test("a heading in the middle of a line cuts the whole line", () => {
  assert.equal(thisFlat("2 Zimmer\nHier sehen Sie ähnliche Angebote\nEtage: 7"), "2 Zimmer\n");
});

test("the tail of a number with a decimal comma is not an amount", () => {
  assert.equal(flat("7,50 € Nebenkosten").service, undefined);
});

test("an energy figure is found after a long label", () => {
  assert.equal(flat("Endenergiebedarf laut Energieausweis für dieses Wohngebäude: 95").energy, 95);
});

test("an energy figure is found under Energiebedarf and Energieverbrauch too", () => {
  for (const label of ["Energiebedarf", "Energieverbrauch"]) assert.equal(flat(`${label}: 95`).energy, 95, label);
});

test("a cold rent followed by a warm rent with its own figure stays the cold rent", () => {
  assert.equal(flat("Kaltmiete: 550 € Warmmiete: 700 €").rent, 550);
});

test("a figure with (warm) behind it is not the cold rent", () => {
  assert.equal(flat("Kaltmiete auf Anfrage, 700 € (warm)").rent, undefined);
});

test("in '3. Etage: 2 Zimmer' the floor is 3", () => {
  assert.equal(flat("Die Wohnung liegt in der 3. Etage: 2 Zimmer mit Bad.").floor, 3);
});
