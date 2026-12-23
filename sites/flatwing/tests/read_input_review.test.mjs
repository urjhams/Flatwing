import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readInput, thisFlat } from "../js/read_input.js";

// Pasted text is not ours: a long run of one kind of character must not freeze the page.
const hostile = {
  "a run of dots": (n) => ".".repeat(n),
  "a run of digits and commas": (n) => "1,".repeat(n / 2),
  "energiebedarf repeated on one line": (n) => "energiebedarf ".repeat(Math.ceil(n / 14)).slice(0, n),
  "'kalt/warm ' repeated on one line": (n) => "kalt/warm ".repeat(Math.ceil(n / 10)).slice(0, n),
  "'warm / kalt ' repeated on one line": (n) => "warm / kalt ".repeat(Math.ceil(n / 12)).slice(0, n),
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

// Parked: PARKED.md, input reader. The rent reading is the one of commit dde16ef. What it gets right is asserted
// in the normal tests, what it gets wrong stays here as todo: it runs and is reported, but does not fail the suite.
const parked = (name, fn) => test(name, { todo: "parked: PARKED.md, input reader, warm read as cold" }, fn);

// Only the named fields of each row are compared.
const fields = (cases) => {
  for (const [text, want] of cases) {
    const got = flat(text);
    for (const [name, value] of Object.entries(want)) assert.equal(got[name], value, `${name} in ${JSON.stringify(text)}`);
  }
};

test("the warm figure after the word Kaltmiete is read as the warm rent", () => {
  fields(["Kaltmiete auf Anfrage, 700 € warm", "Nicht kalt, sondern warm: 700 €"].map((text) => [text, { warm: 700 }]));
});

parked("a warm rent after the word Kaltmiete is not taken as the cold rent", () => {
  fields(["Kaltmiete auf Anfrage, 700 € warm", "Nicht kalt, sondern warm: 700 €"].map((text) => [text, { rent: undefined }]));
});

test("the figure of a label that says both cold and warm is kept", () => {
  for (const text of ["Miete (kalt/warm): 700 €", "Miete (warm/kalt): 700 €"]) {
    const { warm, price } = flat(text);
    assert.ok(warm === 700 || price === 700, `${text}: the figure must be kept as warm or as price, so the visitor is asked`);
  }
});

parked("a label that says both cold and warm does not make the figure a cold rent", () => {
  fields(["Miete (kalt/warm): 700 €", "Miete (warm/kalt): 700 €"].map((text) => [text, { rent: undefined }]));
});

test("a page that states both rents: the figures that are read today", () => {
  fields([
    ["Kaltmiete: 550 €, 700 € warm", { rent: 550, warm: 700 }],
    ["550 € kalt, 700 € warm", { warm: 700 }],
    ["550 € kalt (700 € warm)", { warm: 700 }],
    ["550 € Kaltmiete 700 € Warmmiete", { warm: 700 }],
    ["700 € warm, 550 € kalt", { rent: 550 }],
    ["700 € warm / 550 € kalt", { rent: 550 }],
    ["700 € warm (550 € kalt)", { rent: 550 }],
    ["700 € warm, Kaltmiete: 550 €", { rent: 550 }],
  ]);
});

parked("a page that states both rents keeps each one, in either order", () => {
  fields([
    "550 € kalt, 700 € warm",
    "700 € warm, 550 € kalt",
    "700 € warm / 550 € kalt",
    "550 € kalt (700 € warm)",
    "700 € warm (550 € kalt)",
    "550 € Kaltmiete 700 € Warmmiete",
    "700 € warm, Kaltmiete: 550 €",
  ].map((text) => [text, { rent: 550, warm: 700 }]));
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

parked("a figure with (warm) behind it is not the cold rent", () => {
  assert.equal(flat("Kaltmiete auf Anfrage, 700 € (warm)").rent, undefined);
});

test("in '3. Etage: 2 Zimmer' the floor is 3", () => {
  assert.equal(flat("Die Wohnung liegt in der 3. Etage: 2 Zimmer mit Bad.").floor, 3);
});

test("a labelled cold rent keeps its figure when 'warm' or 'kalt' with its own figure follows", () => {
  for (const [text, cold, total] of [
    ["Kaltmiete: 650 € (warm 800 €)", 650, 800],
    ["Kaltmiete: 650 € warm: 800 €", 650, 800],
    ["Kaltmiete 650 € Warm 800 €", 650, 800],
    ["Grundmiete 650 € warm 800 €", 650, 800],
    ["Kaltmiete: 1.180,00 EUR (warm: 1.390,00 EUR)", 1180, 1390],
    ["Warmmiete: 800 € (kalt 650 €)", 650, 800],
  ]) {
    const { rent, warm } = flat(text);
    assert.deepEqual({ rent, warm }, { rent: cold, warm: total }, text);
  }
});

test("a number after 'Etage' that belongs to other words is not the labelled floor", () => {
  for (const [text, floor] of [
    ["Etage 2 Personen WG im 4. OG", 4],
    ["In der 2.\nEtage 3 Zimmer", 2],
    ["Wohnung in der 3. \nEtage: 2 Zimmer", 3],
    ["Etage 60 m² im 4. OG", 4],
  ]) {
    assert.equal(flat(text).floor, floor, JSON.stringify(text));
  }
});

test("the labelled floor field still wins over prose", () => {
  for (const text of ["Etage: 2", "Etage\n2", "Etage: 2 von 5", "Etage: 2.", "Etage: 2. OG"]) {
    assert.equal(flat(`Schöner Blick vom 4. OG.\n${text}`).floor, 2, JSON.stringify(text));
  }
});

// Review of the fixes

const rents = (cases) => {
  for (const [text, cold, total] of cases) {
    const { rent, warm } = flat(text);
    assert.deepEqual({ rent, warm }, { rent: cold, warm: total }, JSON.stringify(text));
  }
};

test("review: 'warm' with a word before its amount does not take the labelled cold rent", () => {
  rents([
    ["Kaltmiete 690 € (warm etwa 890 €)", 690, 890],
    ["Kaltmiete 690 € warm etwa 890 €", 690, 890],
    ["Kaltmiete 690 € (warm inkl. Heizung 890 €)", 690, 890],
    ["Kaltmiete 690 € (warm auf Anfrage)", 690, undefined],
  ]);
  // "890,- €" may or may not be read; the cold rent must stay.
  assert.equal(flat("Kaltmiete 690 € (warm: 890,- €)").rent, 690);
});

test("review: 'kalt' with a word before its amount does not take the labelled warm rent", () => {
  rents([
    ["Warmmiete 890 € (kalt etwa 690 €)", 690, 890],
    ["Warmmiete 890 € kalt sind es 690 €", 690, 890],
  ]);
});

test("review: a label explained in brackets with the other word keeps its own figure", () => {
  fields([
    ["Kaltmiete: 690 €\nWarmmiete (Kaltmiete + NK): 890 €", { rent: 690, warm: 890 }],
    ["Warmmiete (Kaltmiete + NK): 890 €", { warm: 890 }],
    ["Gesamtmiete (kalt + NK): 890 €", { warm: 890 }],
    ["Kaltmiete (nicht warm): 690 €", { rent: 690 }],
  ]);
});

parked("review: the other word in the brackets of a label does not take the figure too", () => {
  fields([
    ["Warmmiete (Kaltmiete + NK): 890 €", { rent: undefined }],
    ["Gesamtmiete (kalt + NK): 890 €", { rent: undefined }],
    ["Kaltmiete (nicht warm): 690 €", { warm: undefined }],
  ]);
});

test("review: flats per floor are not the floor of this flat", () => {
  for (const [text, floor] of [
    ["Parteien je Etage: 5\nWohnung im 1. OG", 1],
    ["Wohnungen pro Etage: 2\nDie Wohnung liegt im 3. OG", 3],
    ["Anzahl Wohnungen pro Etage: 2, 3. OG", 3],
  ]) assert.equal(flat(text).floor, floor, JSON.stringify(text));
});

test("review: the headings of the levels of a maisonette do not beat the stated floor", () => {
  assert.equal(flat("Etage 1\nKüche, Bad\nEtage 2\nSchlafzimmer\nMaisonette im 3. OG").floor, 3);
});

// The reading of cold rent, warm rent and price is the one of commit dde16ef. The values below were taken by
// running it, also where a human reader would read something else. A change of a row must be decided, not slip in.
const AS_BEFORE = [
  // text, rent, warm, price
  ["Kaltmiete: 700 €", 700, undefined, undefined],
  ["Kaltmiete 700 EUR", 700, undefined, undefined],
  ["Kaltmiete: 700 Euro", 700, undefined, undefined],
  ["700 € Kaltmiete", 700, undefined, undefined],
  ["700 EUR kalt", 700, undefined, undefined],
  ["700 € kalt", 700, undefined, undefined],
  ["Kaltmiete\n700 €", 700, undefined, undefined],
  ["700 €\nKaltmiete", 700, undefined, undefined],
  ["Warmmiete: 850 €", undefined, 850, undefined],
  ["850 € Warmmiete", undefined, 850, undefined],
  ["850 € warm", undefined, 850, undefined],
  ["Warmmiete\n850 €", undefined, 850, undefined],
  ["Kaltmiete: 700 €\nWarmmiete: 850 €", 700, 850, undefined],
  ["Warmmiete: 850 €\nKaltmiete: 700 €", 700, 850, undefined],
  ["Kaltmiete: 700 €, Warmmiete: 850 €", 700, 850, undefined],
  ["Warmmiete: 850 €, Kaltmiete: 700 €", 700, 850, undefined],
  ["700 € kalt / 850 € warm", 850, 850, undefined], // known wrong, parked
  ["850 € warm / 700 € kalt", 700, 700, undefined], // known wrong, parked
  ["Kaltmiete 700 € | Warmmiete 850 €", 700, 850, undefined],
  ["Kaltmiete (zzgl. NK): 700 €", 700, undefined, undefined],
  ["Warmmiete (inkl. NK): 850 €", undefined, 850, undefined],
  ["Kaltmiete: 700 € (zzgl. NK)", 700, undefined, undefined],
  ["700 € zzgl. NK", undefined, undefined, undefined],
  ["700 € kalt zzgl. NK", 700, undefined, undefined],
  ["Kaltmiete: 700 € zzgl. 150 € NK", 700, undefined, undefined],
  ["Miete: 700 € zzgl. NK", undefined, undefined, undefined],
  ["Miete inkl. NK: 850 €", undefined, 850, undefined],
  ["Kaltmiete: 1.200 €", 1200, undefined, undefined],
  ["Kaltmiete: 1.200,50 €", 1200.5, undefined, undefined],
  ["Warmmiete: 1.450,00 EUR", undefined, 1450, undefined],
  ["Kaltmiete: 699,99 €", 699.99, undefined, undefined],
  ["Netto-Kaltmiete: 700 €", 700, undefined, undefined],
  ["Nettokaltmiete 700 €", 700, undefined, undefined],
  ["Grundmiete: 700 €", 700, undefined, undefined],
  ["Gesamtmiete: 850 €", undefined, 850, undefined],
  ["Kaltmiete auf Anfrage", undefined, undefined, undefined],
  ["Kaltmiete: auf Anfrage\nWarmmiete: 850 €", undefined, 850, undefined],
  ["Kaltmiete: 700 €\nWarmmiete: auf Anfrage", 700, undefined, undefined],
  ["Kaltmiete: 12 €/m²", undefined, undefined, undefined],
  ["12,50 € / m² kalt", undefined, undefined, undefined],
  ["Kaltmiete: 700 € (12,07 €/m²)", 700, undefined, undefined],
  ["Kaltmiete pro m²: 12,50 €/m²\nKaltmiete: 725 €", 725, undefined, undefined],
  ["700 €", undefined, undefined, 700],
  ["700 € VB", undefined, undefined, 700],
  ["Miete: 700 €", undefined, undefined, undefined],
  ["Preis: 700 €", undefined, undefined, undefined],
  ["Kaution: 2.100 €", undefined, undefined, undefined],
  ["Kaltmiete: 700 €\nKaution: 2.100 €", 700, undefined, undefined],
  ["Nebenkosten: 150 €\nKaltmiete: 700 €", 700, undefined, undefined],
  ["Kaltmiete: 700 €\nHeizkosten: 90 €\nWarmmiete: 940 €", 700, 940, undefined],
  ["Kaltmiete: ca. 700 €", 700, undefined, undefined],
  ["Kaltmiete beträgt 700 €", 700, undefined, undefined],
  ["Die Warmmiete beträgt 850 € monatlich.", undefined, 850, undefined],
  ["Cold rent: 700 €\nWarm rent: 850 €", undefined, 850, undefined], // known wrong, parked
  ["Die Kaltmiete beträgt 690 € (warm auf Anfrage).", 690, undefined, undefined],
  ["Gesamtmiete aus Kaltmiete und NK: 890 €", 890, 890, undefined], // known wrong, parked
  ["Gesamtmiete inkl. Kaltmiete 890 €", 890, 890, undefined], // known wrong, parked
  ["Warmmiete = Kaltmiete + NK = 890 €", 890, 890, undefined], // known wrong, parked
  ["Warmmiete: Kaltmiete zzgl. NK 890 €", 890, 890, undefined], // known wrong, parked
  ["Warmmiete statt Kaltmiete: 890 €", 890, 890, undefined], // known wrong, parked
  ["Waschmaschinenanschluss (kalt/warm), Kaltmiete 690 €, Nebenkosten 130 €", 690, 690, undefined], // known wrong, parked
  ["Küche mit Wasser kalt/warm. Kaltmiete 690 €, Nebenkosten 130 €", 690, 690, undefined], // known wrong, parked
  ["Anschluss kalt/warm vorhanden, Kaltmiete: 690 €", 690, 690, undefined], // known wrong, parked
  ["Wasser kalt/warm, Kaltmiete 690 €, Warmmiete 890 €", 690, 890, undefined],
  ["Miete kalt/warm: Kaltmiete 690 €, Warmmiete 890 €", 690, 890, undefined],
  ["Miete kalt/warm: 690 € pro Monat", 690, 690, undefined], // known wrong, parked
  ["Miete kalt/warm: 690 € mtl.", 690, 690, undefined], // known wrong, parked
  ["kalt/warm: 690 €. Warmwasser über Boiler.", 690, 690, undefined], // known wrong, parked
  ["kalt/warm: 690 €, 890 €", 690, 690, undefined], // known wrong, parked
  ["kalt/warm: 690 € - 890 €", 690, 690, undefined], // known wrong, parked
  ["2 Zimmer, Miete kalt/warm: 690 €", 690, 690, undefined], // known wrong, parked
  ["58 m², kalt/warm: 690 €", 690, 690, undefined], // known wrong, parked
  ["Kaltmiete / warm auf Anfrage: 690 €", 690, 690, undefined], // known wrong, parked
  ["Kaltmiete, noch nicht warm: 690 €", 690, 690, undefined], // known wrong, parked
  ["Kaltmiete, ohne Warmmiete: 690 €", 690, 690, undefined], // known wrong, parked
  ["Gesamtmiete, nicht kalt: 890 €", 890, 890, undefined], // known wrong, parked
  ["Kaltmiete auf Anfrage, 700 € warm", 700, 700, undefined], // known wrong, parked
  ["Nicht kalt, sondern warm: 700 €", 700, 700, undefined], // known wrong, parked
  ["Miete (kalt/warm): 700 €", 700, 700, undefined], // known wrong, parked
  ["Miete (warm/kalt): 700 €", 700, 700, undefined], // known wrong, parked
  ["550 € kalt, 700 € warm", 700, 700, undefined], // known wrong, parked
  ["700 € warm, 550 € kalt", 550, 550, undefined], // known wrong, parked
  ["700 € warm / 550 € kalt", 550, 550, undefined], // known wrong, parked
  ["550 € kalt (700 € warm)", 700, 700, undefined], // known wrong, parked
  ["700 € warm (550 € kalt)", 550, 550, undefined], // known wrong, parked
  ["550 € Kaltmiete 700 € Warmmiete", 700, 700, undefined], // known wrong, parked
  ["Kaltmiete: 550 €, 700 € warm", 550, 700, undefined],
  ["700 € warm, Kaltmiete: 550 €", 550, 550, undefined], // known wrong, parked
  ["Kaltmiete: 550 € Warmmiete: 700 €", 550, 700, undefined],
  ["Kaltmiete auf Anfrage, 700 € (warm)", 700, undefined, undefined], // known wrong, parked
  ["Kaltmiete: 650 € (warm 800 €)", 650, 800, undefined],
  ["Kaltmiete: 650 € warm: 800 €", 650, 800, undefined],
  ["Kaltmiete 650 € Warm 800 €", 650, 800, undefined],
  ["Grundmiete 650 € warm 800 €", 650, 800, undefined],
  ["Kaltmiete: 1.180,00 EUR (warm: 1.390,00 EUR)", 1180, 1390, undefined],
  ["Warmmiete: 800 € (kalt 650 €)", 650, 800, undefined],
  ["Kaltmiete 690 € (warm etwa 890 €)", 690, 890, undefined],
  ["Kaltmiete 690 € warm etwa 890 €", 690, 890, undefined],
  ["Kaltmiete 690 € (warm inkl. Heizung 890 €)", 690, 890, undefined],
  ["Kaltmiete 690 € (warm auf Anfrage)", 690, undefined, undefined],
  ["Kaltmiete 690 € (warm: 890,- €)", 690, undefined, undefined],
  ["Warmmiete 890 € (kalt etwa 690 €)", 690, 890, undefined],
  ["Warmmiete 890 € kalt sind es 690 €", 690, 890, undefined],
  ["Kaltmiete: 690 €\nWarmmiete (Kaltmiete + NK): 890 €", 690, 890, undefined],
  ["Warmmiete (Kaltmiete + NK): 890 €", 890, 890, undefined], // known wrong, parked
  ["Gesamtmiete (kalt + NK): 890 €", 890, 890, undefined], // known wrong, parked
  ["Kaltmiete (nicht warm): 690 €", 690, 690, undefined], // known wrong, parked
];

test("rent lines read as before", () => {
  const got = AS_BEFORE.map(([text]) => { const { rent, warm, price } = flat(text); return [text, rent, warm, price]; });
  assert.ok(AS_BEFORE.length >= 60);
  assert.deepEqual(got, AS_BEFORE);
});

test("an energy figure is found after a label of about 120 characters on one line", () => {
  assert.equal(flat("Energieverbrauch laut Energieausweis für das gesamte Wohngebäude einschließlich Warmwasser, ausgestellt durch den Verwalter im Mai: 98").energy, 98);
});
