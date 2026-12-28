// The floor plan order, part 1: "The sheet prints address, floor, size and rooms, and the page reads none of it."
// and "There is no fixed layout for these sheets in Germany. Read by words and strokes, never by position on the page."
//
// The interface these tests ask for, in sheet/facts.js:
//   readFacts(words) -> { facts, names, notRead, candidates }
//     words:   [{ text, box: [x0, y0, x1, y1], confidence }], as ocr() gives them (sheet/shapes.js), in any order.
//     facts:   { address?, floor?, size?, rooms? }, each { value, reading: "read", join, sure: false, box }: join says
//              how it was joined, "label" or "line". One reading is never sure. A fact that was not read is absent.
//     names:   [{ name, box }], the printed names of rooms and outside spaces, for the lanes that find rooms.
//     notRead: { address?, floor?, size?, rooms? }, a short reason for each of the four that is absent.
// Not read is acceptable, wrong is not. Confidence is never proof: the words here come at a high confidence.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { SHEETS } from "./sheets/list.mjs";
import { draw } from "./sheets/draw.mjs";
import { HARD_WORDS } from "./sheets/hard_words.mjs";

const KEYS = ["address", "floor", "size", "rooms"];
const EM_DASH = String.fromCharCode(8212);
const FILE = new URL("../sheet/facts.js", import.meta.url);
// Until the file is there the page reads nothing: the tests below then say what is not read.
const readFacts = existsSync(FILE) ? (await import(FILE)).readFacts : () => ({ facts: {}, names: [], notRead: {} });

const values = (words) => Object.fromEntries(Object.entries(readFacts(words).facts).filter(([, f]) => f.reading === "read").map(([k, f]) => [k, f.value]));
const names = (words) => readFacts(words).names.map((n) => n.name).sort();
const said = (words) => words.map((w) => w.text).join(" ");

// ---------------------------------------------------------------- words made by hand

/** One printed line as word boxes, the way ocr() gives them. */
function line(text, x = 100, y = 100, h = 16) {
  let at = x;
  return text.split(" ").map((t) => {
    const box = [Math.round(at), y, Math.round(at + t.length * h * 0.55), y + h];
    at = box[2] + h * 0.3;
    return { text: t, box, confidence: 91 };
  });
}
/** A table: a label in the left cell and its value in the right one, one row under the other. */
const table = (rows, x = 100, y = 200) => rows.flatMap(([label, value], i) => [...line(label, x, y + i * 46), ...(value ? line(value, x + 220, y + i * 46) : [])]);
const lines = (...texts) => texts.flatMap((t, i) => line(t, 100, 100 + i * 46));

/** Each wording gives this value for this fact, read. */
function reads(key, value, ...wordings) {
  for (const words of wordings) assert.equal(values(words)[key], value, `${key} from "${said(words)}"`);
}
/** No wording gives a wrong value for this fact. `right` lists values that would be true, so reading them is allowed. */
function never(key, wordings, ...right) {
  for (const words of wordings) {
    const got = values(words)[key];
    assert.ok(got === undefined || right.includes(got), `${key} = ${got} from "${said(words)}"`);
  }
}
/** Absent, and says why. */
function refused(key, ...wordings) {
  for (const words of wordings) {
    const { facts, notRead } = readFacts(words);
    assert.equal(facts[key], undefined, `${key} from "${said(words)}"`);
    assert.ok(typeof notRead[key] === "string" && notRead[key].trim(), `no reason for ${key} from "${said(words)}"`);
    assert.ok(!notRead[key].includes(EM_DASH), "no em dash in a text a person may read");
  }
}

// ---------------------------------------------------------------- the drawn sheets

const drawn = new Map();
async function sheet(id) {
  const s = SHEETS.find((q) => q.id === id);
  if (!drawn.has(id)) {
    const { words, truth } = await draw(s);
    drawn.set(id, { words: words.map((w) => ({ ...w, confidence: 93 })), truth });
  }
  return { ...drawn.get(id), want: s.expected.facts, rooms: s.expected.rooms };
}
const within = (w, [x0, y0, x1, y1]) => { const x = (w.box[0] + w.box[2]) / 2, y = (w.box[1] + w.box[3]) / 2; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
const move = (w, dx, dy) => ({ ...w, box: [w.box[0] + dx, w.box[1] + dy, w.box[2] + dx, w.box[3] + dy] });
/** The words with one printed word read as something else. */
function misread(words, from, to) {
  assert.ok(words.some((w) => w.text === from), `the sheet prints no "${from}"`);
  return words.map((w) => (w.text === from ? { ...w, text: to } : w));
}

// BH-006
for (const s of SHEETS) {
  // a sheet that prints no fact is a guard: nothing is read today either
  test(`${Object.keys(s.expected.facts).length ? "" : "as today: "}the true words of ${s.id} give exactly the facts that are printed on it`, async () => {
    const { words, want } = await sheet(s.id);
    assert.deepEqual(values(words), want);
  });

  test(`${s.id}: every fact read says how it was joined and is not sure, has a box on its own words, and every other one has a reason`, async () => {
    const { words, want } = await sheet(s.id), { facts, notRead } = readFacts(words);
    for (const key of KEYS) {
      if (want[key] === undefined) refused(key, words);
      else {
        assert.equal(facts[key]?.reading, "read", key);
        assert.ok(["label", "line"].includes(facts[key].join), `${key}: joined by ${facts[key].join}`);
        assert.equal(facts[key].sure, false, key);
        const [x0, y0, x1, y1] = facts[key].box;
        assert.ok(words.some((w) => within(w, facts[key].box)), `${key}: no word in its box`);
        assert.ok(y1 - y0 < 90 && x1 - x0 < 700, `${key}: the box ${[x0, y0, x1, y1]} is no cut-out of one fact`);
        assert.equal(notRead[key], undefined, key);
      }
    }
    assert.equal(facts.heating, undefined, "no sheet prints heating");
  });

  test(`${s.id}: the printed room names come back as named boxes, each on its word`, async () => {
    const { words, rooms } = await sheet(s.id), got = readFacts(words).names;
    // a balcony is no room, its printed name is still a name the room lanes need
    const want = [...rooms.flatMap((r) => r.names), ...(words.some((w) => w.text === "Balkon") ? ["Balkon"] : [])];
    assert.deepEqual(got.map((n) => n.name).sort(), want.sort());
    for (const { name, box } of got) assert.ok(words.some((w) => w.text === name && within(w, box)), `${name}: its box is not on its word`);
  });
}

// ---------------------------------------------------------------- never by position

// where the table of a sheet may stand, seen from the flat
const PLACES = {
  left: (t, f) => [f[0] - 60 - t[2], f[1] - t[1]],
  right: (t, f) => [f[2] + 60 - t[0], f[1] - t[1]],
  above: (t, f) => [f[0] - t[0], f[1] - 60 - t[3]],
  below: (t, f) => [f[0] - t[0], f[3] + 60 - t[1]],
};
// BH-006
for (const s of SHEETS.filter((q) => q.table && !q.photo)) {
  test(`${s.id}: a table left, right, above or below the flat gives the same facts`, async () => {
    const { words, truth, want } = await sheet(s.id), { table: t, flat } = truth.frames;
    for (const [where, by] of Object.entries(PLACES)) {
      const [dx, dy] = by(t, flat);
      // without the heading line, so that the table alone has to say it, and nothing left of or above the page
      const moved = words.filter((w) => w.box[1] > 90).map((w) => (within(w, t) ? move(w, dx, dy) : w));
      const down = -Math.min(0, ...moved.map((w) => w.box[1])), over = -Math.min(0, ...moved.map((w) => w.box[0]));
      assert.deepEqual(values(moved.map((w) => move(w, over, down))), want, where);
    }
  });
}

test("a sheet without a table gives the same facts with its heading lines at the foot of the page", async () => {
  for (const id of ["s3-no-floor", "s4-turned-north", "s9-coloured"]) {
    const { words, want } = await sheet(id);
    assert.deepEqual(values(words.map((w) => (w.box[1] < 110 ? move(w, 300, 1010) : w))), want, id);
  }
});

test("the order of the words, the size of the picture and a box a pixel off change nothing", async () => {
  for (const s of SHEETS) {
    const { words, want } = await sheet(s.id);
    assert.deepEqual(values([...words].reverse()), want, `${s.id}, last word first`);
    for (const k of [0.6, 2.2]) assert.deepEqual(values(words.map((w) => ({ ...w, box: w.box.map((v) => Math.round(v * k)) }))), want, `${s.id} at ${k}`);
    assert.deepEqual(values(words.map((w, i) => move(w, (i % 3) - 1, ((i * 2) % 3) - 1))), want, `${s.id}, boxes a pixel off`);
  }
});

// ---------------------------------------------------------------- the words of the order: the facts

test("the address is read with and without its label, and on two unlabelled lines it is not read", () => {
  reads("address", "Nirgendwogasse 12, 10999 Berlin",
    line("Nirgendwogasse 12, 10999 Berlin"),
    table([["Adresse:", "Nirgendwogasse 12, 10999 Berlin"]]),
    table([["Address:", "Nirgendwogasse 12, 10999 Berlin"]]),
    line("Nirgendwogasse 12 · 10999 Berlin"));
  refused("address", [...line("Nirgendwogasse 12", 100, 100), ...line("10999 Berlin", 100, 122)]);
  reads("address", "Erfundene Allee 3a, 10999 Berlin", line("Erfundene Allee 3a, 10999 Berlin"));
  reads("address", "Beispielstr. 7, 10999 Berlin", line("Beispielstr. 7, 10999 Berlin"));
});

test("a street that carries a room word is an address, not a room", () => {
  const words = line("Küchenweg 4, 10999 Berlin");
  reads("address", "Küchenweg 4, 10999 Berlin", words);
  assert.deepEqual(names(words), []);
});

test("a floor is read as OG, Obergeschoss, Etage or floor, in a line and in a table row", () => {
  const titled = (text) => line(`${text} · 2 Zimmer`);
  reads("floor", 4,
    titled("4. OG"), titled("4.OG"), titled("4. Obergeschoss"), titled("4. Etage"),
    table([["Etage:", "4"]]), table([["Lage:", "4. OG"]]), table([["Geschoss:", "4. OG"]]), table([["Etage:", "4 von 5"]]),
    titled("4th floor"), table([["Floor:", "4"]]), table([["Floor:", "4. OG"]]), line("Haus 2 · 4. OG · 2 Zimmer"));
  reads("floor", 1, titled("1. OG"), titled("1st floor"));
  reads("floor", 3, titled("3rd floor"), line("Wohnung 17, 3. OG · 2 Zimmer"));
});

test("EG, Erdgeschoss and ground floor are floor 0", () => {
  reads("floor", 0, line("EG · 2 Zimmer"), line("Erdgeschoss · 2 Zimmer"), line("Ground floor · 2 Zimmer"), table([["Etage:", "EG"]]), table([["Lage:", "Erdgeschoss"]]));
});

test("DG is a floor word: it is read as DG or said to be the top floor, never made into a number", () => {
  for (const words of [line("DG"), table([["Etage:", "DG"]]), line("Dachgeschoss")]) {
    const { facts, notRead } = readFacts(words);
    if (facts.floor) assert.equal(facts.floor.value, "DG");
    else assert.match(notRead.floor ?? "", /DG|Dach|top/i, `from "${said(words)}"`);
  }
});

test("a size is read after its label, German or English, with its unit", () => {
  reads("size", 54,
    line("Wohnfläche 54 m²"), line("Wohnfläche: ca. 54 m²"), line("Wohnfläche 54,00 m²"), line("54 m² Wohnfläche"),
    table([["Wohnfläche:", "54 m²"]]), table([["Living area:", "54 m²"]]), table([["Living space:", "54 m²"]]), table([["Area:", "54 m²"]]),
    table([["Wohnfläche / Area:", "54 m²"]]));
  reads("size", 57.81, line("Wohnfläche 57,81 m²"), table([["Wohnfläche:", "57,81 m²"]]), table([["Living area:", "57.81 m²"]]));
});

test("the square metre sign as the engine gives it, m2 or m?, is still the unit", () => {
  reads("size", 54, table([["Wohnfläche:", "54 m?"]]), table([["Wohnfläche:", "54 m2"]]), table([["Wohnfläche:", "54m²"]]), table([["Wohnfläche:", "54 qm"]]));
});

test("a room count is read beside its word, German or English, half rooms too", () => {
  reads("rooms", 2, line("2 Zimmer"), table([["Zimmer:", "2"]]), table([["Anzahl Zimmer:", "2"]]), table([["Rooms:", "2"]]), line("2 rooms"), table([["Zimmer / Rooms:", "2"]]));
  reads("rooms", 1.5, line("1,5 Zimmer"), table([["Zimmer:", "1,5"]]), table([["Rooms:", "1.5"]]));
});

test("a sheet with its labels and rooms in English gives the same facts", async () => {
  const { words, want, truth } = await sheet("s1-everything");
  const english = { Adresse: "Address", Lage: "Floor", "Wohnfläche": "Area", Zimmer: "Rooms", Wohnen: "Living", Schlafen: "Bedroom", "Küche": "Kitchen", Flur: "Hall", Bad: "Bath" };
  // "4. OG" becomes "4th floor"
  const en = words.map((w) => ({ ...w, text: within(w, truth.frames.table) && w.text === "4." ? "4th" : w.text === "OG" ? "floor" : english[w.text] ?? w.text }));
  assert.deepEqual(values(en), want);
  assert.deepEqual(names(en), ["Bath", "Bedroom", "Hall", "Kitchen", "Living"]);
});

// ---------------------------------------------------------------- the words of the order: the rooms

test("every room word of the order is given back with its box, German and English", () => {
  const list = ["Wohnen", "Wohnzimmer", "Schlafen", "Schlafzimmer", "Kochen", "Küche", "Flur", "Diele", "Bad", "WC", "Abstellraum", "Balkon", "Terrasse", "Loggia",
    "Living", "Bedroom", "Kitchen", "Hall", "Bath", "Bathroom", "Storage", "Balcony", "Terrace"];
  for (const word of list) {
    const words = line(word, 300, 400), got = readFacts(words).names;
    assert.deepEqual(got.map((n) => n.name), [word], word);
    assert.ok(within(words[0], got[0].box), `${word}: its box`);
  }
});

test("Living room is one name, and a name with its English line under it is one room, not two", () => {
  assert.deepEqual(names(line("Living room", 300, 400)), ["Living room"]);
  assert.deepEqual(names([...line("Schlafen", 300, 400), ...line("/ Bedroom", 304, 428)]), ["Schlafen"]);
  assert.deepEqual(names(line("Wohnen / Living", 300, 400)), ["Wohnen"]);
});

test("two German names in one room stay two names", () => {
  assert.deepEqual(names([...line("Wohnen", 300, 400), ...line("Essen", 306, 428)]), ["Essen", "Wohnen"]);
});

// ---------------------------------------------------------------- honest inputs: nothing is read today, and nothing wrong may be

test("as today: a logo, a house, a flat number or a year is no room name and no fact", () => {
  for (const words of [
    lines("Grundriss", "Beispiel Immobilien", "Haus 2", "Wohnung 17", "Objekt: WE 17", "Stand: März 2026", "Baujahr: 1998"),
    table([["Objekt:", "WE 4"], ["Haus:", "3"], ["Wohnung:", "2"]]),
  ]) {
    assert.deepEqual(values(words), {});
    assert.deepEqual(names(words), []);
  }
});

test("as today: room areas, a balcony area and other areas are never the size", () => {
  never("size", [
    [...line("Wohnen", 300, 400), ...line("18,4 m²", 300, 428)],
    line("Wohnen 18,4 m²"),
    table([["Wohnen:", "18,4 m²"], ["Schlafen:", "14,6 m²"]]),
    table([["Balkon:", "6 m²"]]),
    table([["Nutzfläche:", "70 m²"]]),
    table([["Grundstücksfläche:", "540 m²"]]),
    table([["Kellerfläche:", "8 m²"]]),
  ]);
});

test("as today: a scale bar, dimensions, a date and room numbers are never a floor, size or count", () => {
  const bar = ["0", "1", "2", "3", "4", "5", "m"].flatMap((t, i) => line(t, 60 + i * 80, 850));
  for (const words of [bar, lines("4.70", "3.10", "3.80"), lines("Stand 4.06.2026"), [...bar, ...line("Zimmer", 224, 800)]]) assert.deepEqual(values(words), {}, said(words));
  never("rooms", [[...line("Zimmer 1", 200, 300), ...line("Zimmer 2", 600, 300)]]);
  never("rooms", [[...table([["Zimmer:", "3"]]), ...line("Zimmer 1", 600, 500), ...line("Zimmer 2", 900, 500)]], 3);
});

test("as today: the number of floors of the house and a basement are not the floor of the flat", () => {
  never("floor", [table([["Etagen:", "5"]]), line("5 Etagen"), table([["Anzahl Etagen:", "5"]]), table([["Geschosse:", "5"]]), line("1. UG")]);
});

// ---------------------------------------------------------------- joined by the words themselves

test("as today: an empty cell is never filled with the value of the next row or of another label", () => {
  never("floor", [table([["Etage:", ""], ["Zimmer:", "2"]]), table([["Lage:", ""], ["Haus:", "3"]])]);
  never("size", [table([["Wohnfläche:", ""], ["Balkon:", "6 m²"]]), [...table([["Wohnfläche:", ""]]), ...line("18,4 m²", 700, 500)]]);
  never("rooms", [table([["Zimmer:", ""], ["Lage:", "4. OG"]]), table([["Zimmer:", ""], ["Haus:", "2"]])]);
  never("address", [table([["Adresse:", "Nirgendwogasse 12"], ["Stand:", "10999"]])]);
});

test("as today: labels in one row and values under them are never crossed", () => {
  const columns = [...line("Zimmer", 100, 200), ...line("Etage", 300, 200), ...line("Wohnfläche", 500, 200),
    ...line("2", 100, 240), ...line("4", 300, 240), ...line("54 m²", 500, 240)];
  never("rooms", [columns], 2);
  never("floor", [columns], 4);
  never("size", [columns], 54);
});

test("two values that disagree give no fact, with a reason", () => {
  refused("floor", table([["Etage:", "3"], ["Lage:", "4. OG"]]), lines("3. OG", "4. OG"), line("3. OG und DG"));
  refused("size", table([["Wohnfläche:", "54 m²"], ["Wohnfläche:", "45 m²"]]), lines("Wohnfläche 54 m²", "Living area 62 m²"));
  refused("rooms", table([["Zimmer:", "2"], ["Rooms:", "3"]]), lines("2 Zimmer", "3 Zimmer"));
});

test("the same value printed twice is still that fact", () => {
  reads("floor", 4, lines("4. OG · 2 Zimmer", "4th floor · 2 Zimmer"));
  reads("size", 54, lines("Wohnfläche 54 m²", "Living area 54 m²"));
  reads("address", "Nirgendwogasse 12, 10999 Berlin", lines("Nirgendwogasse 12, 10999 Berlin", "Nirgendwogasse 12, 10999 Berlin"));
});

test("as today: the letting firm's own address is never taken for the flat's", () => {
  const flat = "Nirgendwogasse 12, 10999 Berlin", firm = "Beispiel Immobilien, Papierweg 99, 10117 Berlin";
  never("address", [[...line(flat, 60, 40, 28), ...line(firm, 900, 1150)], [...line(firm, 60, 40), ...line(flat, 900, 1150)]], flat);
});

test("the address beside its label is read, with the firm's address also on the sheet", () => {
  const flat = "Nirgendwogasse 12, 10999 Berlin";
  reads("address", flat, [...table([["Adresse:", flat]]), ...line("Beispiel Immobilien, Papierweg 99, 10117 Berlin", 900, 1150)]);
});

// ---------------------------------------------------------------- the plain checks, and the recorded misreads

test("a postcode outside Berlin's is not read, its bounds are", () => {
  reads("address", "Papierweg 21, 10115 Berlin", line("Papierweg 21, 10115 Berlin"));
  reads("address", "Papierweg 21, 14199 Berlin", line("Papierweg 21, 14199 Berlin"));
  refused("address", ...["10114", "14200", "20999", "1099", "109999", "1O999"].map((plz) => line(`Papierweg 21, ${plz} Berlin`)));
  refused("address", line("Papierweg, 10999 Berlin"), line("10999 Berlin"));
});

test("a floor must be a small whole number", () => {
  reads("floor", 12, table([["Etage:", "12"]]));
  refused("floor", table([["Etage:", "4.06"]]), table([["Etage:", "406"]]), line("44. OG"), table([["Etage:", "4,5"]]), table([["Lage:", "4.06"]]));
});

test("a size without a unit is not read", () => {
  refused("size", table([["Wohnfläche:", "54"]]), table([["Wohnfläche:", "541"]]), table([["Wohnfläche:", "7,21"]]), line("Wohnfläche 54"), table([["Wohnfläche:", "0 m²"]]));
  never("size", [table([["Wohnfläche:", "5 4 m²"]])], 54);
});

test("a room count must be a small number beside its word", () => {
  reads("rooms", 6, table([["Zimmer:", "6"]]));
  refused("rooms", table([["Zimmer:", "22"]]), table([["Zimmer:", "0"]]), table([["Zimmer:", "Z"]]), table([["Zimmer:", "2,7"]]), line("Zimmer"));
});

test("recorded misread: 4. OG read as 4.06 gives no floor, and leaves the other facts", async () => {
  for (const id of ["s1-everything", "s8-photo"]) {
    const { words, want } = await sheet(id);
    const bad = words.filter((w) => w.text !== "OG").map((w) => (w.text === "4." ? { ...w, text: "4.06", confidence: 88 } : w));
    const { floor, ...rest } = want;
    assert.deepEqual(values(bad), rest, id);
    refused("floor", bad);
  }
});

test("recorded misread: 10999 read as 20999 gives no address, and leaves the other facts", async () => {
  const { words, want } = await sheet("s8-photo"), bad = misread(words, "10999", "20999"), { address, ...rest } = want;
  assert.deepEqual(values(bad), rest);
  refused("address", bad);
});

test("as today: recorded misread: one of the two printed addresses wrong never gives the wrong one", async () => {
  const { words, want } = await sheet("s1-everything"), first = words.findIndex((w) => w.text === "10999");
  never("address", [words.map((w, i) => (i === first ? { ...w, text: "20999" } : w))], want.address);
});

test("recorded misread: m? for the square metre sign changes no fact", async () => {
  for (const s of SHEETS) {
    const { words, want } = await sheet(s.id);
    assert.deepEqual(values(words.map((w) => (w.text === "m²" ? { ...w, text: "m?", confidence: 91 } : w))), want, s.id);
  }
});

test("recorded misread: the listed size read as 7,21 without its unit gives no size", async () => {
  const { words } = await sheet("s8-photo"), n = words.find((w) => w.text === "54");
  // its own "m²" is the one just right of it
  const bad = words.filter((w) => !(w.text === "m²" && Math.abs(w.box[1] - n.box[1]) < 8 && Math.abs(w.box[0] - n.box[2]) < 30))
    .map((w) => (w === n ? { ...w, text: "7,21" } : w));
  assert.equal(bad.length, words.length - 1);
  refused("size", bad);
});

test("stray strokes read as words change nothing", async () => {
  for (const id of ["s1-everything", "s2-two-languages", "s6-big-table"]) {
    const { words, want } = await sheet(id);
    const strokes = ["-", "|", "m?", "l", "·"].map((text, i) => ({ text, box: [500 + i * 90, 990, 510 + i * 90, 1004], confidence: 86 }));
    assert.deepEqual(values([...words, ...strokes]), want, id);
  }
});

test("a high confidence does not make a fact, and no words make none", () => {
  refused("floor", table([["Etage:", "4.06"]]).map((w) => ({ ...w, confidence: 100 })));
  for (const key of KEYS) refused(key, []);
  assert.deepEqual(readFacts([]).names, []);
});

// ---------------------------------------------------------------- repair round 1

const tenth = () => sheet(SHEETS.find((q) => q.id.startsWith("s10")).id);

// BH-006
test("a floor word inside another phrase is not the flat's floor", async () => {
  const { words } = await sheet("s3-no-floor");
  for (const text of ["Fahrradkeller im EG", "Aufzug bis 5. OG", "1.-4. OG", "1. bis 4. OG", "Nicht im EG", "Gewerbe im EG, Wohnung im 3. Geschoss", "Gewerbe, EG"]) {
    refused("floor", [...words, ...line(text, 500, 1100)]);
  }
  never("floor", [table([["Fahrradkeller:", "EG"]]),
    [...line("Fahrradkeller:", 100, 100), ...line("EG", 320, 100), ...line("Wohnfläche 54 m²", 420, 100)]]);
  reads("floor", 3, line("Wohnung 17, 3. OG · 2 Zimmer"), line("3. OG links · 2 Zimmer"), line("Haus 2 · 3. OG · 2 Zimmer"));
});

test("a floor after its label wins over another mention", async () => {
  const { words, want } = await sheet("s1-everything");
  assert.deepEqual(values([...words, ...line("Fahrradkeller im EG", 500, 1150)]), want);
  reads("floor", 4, [...table([["Etage:", "4"]]), ...line("EG", 900, 900)], [...table([["Lage:", "4. OG"]]), ...line("EG", 900, 900)]);
});

test("an address with anything of a firm in its block is not the flat's", async () => {
  const { words } = await tenth();
  const block = (...texts) => texts.flatMap((t, i) => line(t, 500, 1200 + i * 22));
  const stamps = [
    ["Beispiel Immobilien", "Inh. A. Muster", "Papierweg 99", "10117 Berlin"],
    ["Muster Wohnbau", "Inh. A. Muster", "Papierweg 99", "10117 Berlin"],
    ["Papierweg 99", "10117 Berlin", "Beispiel Immobilien"],
    ["Papierweg 99, 10117 Berlin", "A. Muster", "www.beispiel.example"],
    ["Muster Real Estate", "Papierweg 99, 10117 Berlin"],
    ["Papierweg 99, 10117 Berlin", "info@beispiel.example"],
    ["Papierweg 99, 10117 Berlin", "Tel. 000"],
    ["Beispiel AG", "Papierweg 99, 10117 Berlin"],
    ["Beispiel GmbH Papierweg 99, 10117 Berlin"],
    ["Büro Papierweg 99, 10117 Berlin"],
  ];
  for (const stamp of stamps) refused("address", [...words, ...block(...stamp)]);
});

test("common Berlin forms of an address are read", () => {
  for (const [no, text] of [
    ["12A", "Nirgendwogasse 12A, 10999 Berlin"],
    ["12-14", "Nirgendwogasse 12-14, 10999 Berlin"],
    ["12/14", "Nirgendwogasse 12/14, 10999 Berlin"],
    ["12", "Nirgendwogasse 12, 10999 Berlin-Kreuzberg"],
    ["12", "Nirgendwogasse 12, 10999 Berlin, Germany"],
  ]) reads("address", `Nirgendwogasse ${no}, 10999 Berlin`, line(text), table([["Adresse:", text]]));
  refused("address", [...line("Nirgendwogasse 12", 100, 100), ...line("10999 Berlin-Kreuzberg", 100, 122)]);
});

test("Living area without a colon may be the living room's own stamp, so it is not the size alone", () => {
  refused("size", line("Living area 18,4 m²"), [...line("Living area", 300, 400), ...line("18.4 m²", 460, 400)], line("18,4 m² living area"), line("Living space 18,4 m²"));
  reads("size", 54, table([["Living area:", "54 m²"]]), line("Living area: 54 m²"), lines("Wohnfläche 54 m²", "Living area 54 m²"));
});

test("both German names of one room are kept, also with the area behind them", () => {
  for (const [text, want] of [
    ["Wohnen/Essen", ["Essen", "Wohnen"]], ["Wohnen / Kochen", ["Kochen", "Wohnen"]], ["Bad / WC", ["Bad", "WC"]],
    ["Bad 5,8 m²", ["Bad"]], ["Wohnen 18,4 m²", ["Wohnen"]], ["Wohnen/Essen ca. 24 m²", ["Essen", "Wohnen"]],
    ["Wohnen / Living 18,4 m²", ["Wohnen"]], ["Schlafen/Bedroom", ["Schlafen"]],
  ]) {
    const words = line(text, 300, 400), got = readFacts(words).names;
    assert.deepEqual(names(words), want, text);
    for (const { name, box } of got) assert.ok(words.some((w) => w.text.includes(name) && within(w, box)), `${text}: ${name} is not on its word`);
  }
});

// ---------------------------------------------------------------- repair round 2

const stack = (...texts) => texts.flatMap((t, i) => line(t, 500, 1200 + i * 22));

// BH-006
test("a firm's name in capitals or small letters still marks its address as the firm's", () => {
  for (const firm of ["BEISPIEL IMMOBILIEN", "BEISPIEL GMBH", "MUSTER HAUSVERWALTUNG", "MUSTER REAL ESTATE", "Beispiel immobilien",
    "MUSTER IMMO", "MUSTER MAKLER", "MUSTER WOHNBAU", "BÜRO MUSTER", "TELEFON 000", "WWW.BEISPIEL.EXAMPLE"]) {
    refused("address", stack(firm, "Papierweg 99", "10117 Berlin"));
  }
  // "ag" and "kg" in small letters are no company form
  reads("address", "Papierweg 99, 10117 Berlin", stack("5 kg", "Papierweg 99, 10117 Berlin"));
});

// BH-006
test("the area stamp under or beside a room name is not the flat's size by itself", () => {
  refused("size", stack("Balcony", "Area: 6 m²"), stack("Bedroom", "Area: 14.6 m²"), stack("Schlafen", "Wohnfläche: 14,6 m²"),
    stack("Living room", "Living area: 18.4 m²"), stack("Balkon", "6 m² Wohnfläche"), [...line("Balcony", 300, 400), ...line("Area: 6 m²", 390, 400)]);
  // it may still confirm a size printed elsewhere
  // "Praxis" is in no word list, and "Fläche" may head a room's stamp
  refused("size", stack("Praxis", "Fläche: 12 m²"));
  reads("size", 54, [...stack("Balcony", "Area: 54 m²"), ...table([["Wohnfläche:", "54 m²"]])]);
  // a list of rooms with their areas does not take the total under it
  reads("size", 54, table([["Balkon", "6 m²"]]).concat(line("Wohnfläche: 54 m²", 100, 222)), stack("Wohnen 18,4 m²", "Wohnfläche: 54 m²"));
});

// BH-006
test("a floor broken off a phrase on the line above is not the flat's floor", () => {
  refused("floor", stack("Fahrradkeller im", "EG · 2 Zimmer"), stack("Gewerbe", "EG"), stack("Fahrradkeller im", "EG"), stack("Aufzug bis", "5. OG"), stack("Fahrradkeller", "im", "EG"));
  reads("floor", 3, stack("Wohnung 17", "3. OG · 2 Zimmer"), stack("2 Zimmer", "3. OG · 2 Zimmer"), stack("Wohnfläche 54 m²", "3. OG · 2 Zimmer"),
    stack("Nirgendwogasse 12, 10999 Berlin", "3. OG"), stack("Haus 2 · 54 m²", "3. OG · 2 Zimmer"));
});

// ---------------------------------------------------------------- repair round 3

// BH-006
test("as today: a house, flat or unit line is never taken for the street", () => {
  const flat = "Nirgendwogasse 12, 10999 Berlin";
  for (const unit of ["Haus 2", "Wohnung 17", "WE 17", "Whg. 3", "Aufgang B 2", "Block 3", "Stand 3", "Objekt Nr. 5", "Stellplatz 4", "Gartenhaus 1", "Unit 7", "Neubau Haus 2"]) {
    never("address", [
      stack("Nirgendwogasse 12", unit, "10999 Berlin"), stack(unit, "10999 Berlin"), line(`${unit}, 10999 Berlin`),
      [...table([["Adresse:", "Nirgendwogasse 12"]]), ...line(unit, 320, 222), ...line("10999 Berlin", 320, 244)],
      table([["Adresse:", `${unit}, 10999 Berlin`]]),
    ], flat);
  }
});

// BH-006
test("an address put together from two lines without a label is asked about, not read", () => {
  const flat = "Nirgendwogasse 12, 10999 Berlin";
  for (const words of [stack("Nirgendwogasse 12", "10999 Berlin"), stack("Nirgendwogasse 12", "Haus 2", "10999 Berlin")]) {
    refused("address", words);
    const got = readFacts(words);
    assert.equal(got.notRead.address, "two lines, no label");
    assert.deepEqual(got.candidates.address, [flat]);
  }
});

// BH-006
test("two different addresses, one labelled and one in a line, give none and both candidates", () => {
  const words = [...table([["Adresse:", "Nirgendwogasse 12, 10999 Berlin"]]), ...line("Papierweg 9, 10999 Berlin", 900, 900)];
  refused("address", words);
  assert.deepEqual(readFacts(words).candidates.address.sort(), ["Nirgendwogasse 12, 10999 Berlin", "Papierweg 9, 10999 Berlin"]);
});

// BH-006
test("a floor without a label is read only in a line that names size or rooms, or in the title block", () => {
  reads("floor", 3, line("3. OG · 2 Zimmer"), line("Wohnfläche 54 m² · 3. OG"), stack("Nirgendwogasse 12, 10999 Berlin", "3. OG"));
  refused("floor", line("4. OG"), line("EG"), line("4th floor"), line("Haus 2 · 4. OG"), line("Wohnung 17, 3. OG"),
    stack("2 Zimmer", "3. OG"), stack("Nirgendwogasse 12", "10999 Berlin", "3. OG"), stack("Beispiel GmbH", "Papierweg 99, 10117 Berlin", "3. OG"));
  assert.deepEqual(readFacts(line("4. OG")).candidates.floor, [4]);
});

// BH-006
test("Wfl., Fläche, size and Zi. are labels too", () => {
  reads("size", 54, table([["Wfl.:", "54 m²"]]), line("Wfl. 54 m²"), line("Fläche: 54 m²"), line("Size: 54 m²"), line("54 m² Wfl."));
  reads("rooms", 2, table([["Zi.:", "2"]]), line("2 Zi."));
});

// BH-006
test("one room's area is never the flat's size, whatever the room is called and however far up its name stands", () => {
  for (const name of ["Bedroom 1", "Schlafen 2", "Zimmer 1", "Zimmer", "Gästezimmer", "Master bedroom", "Ankleide", "Kind 1", "Dining room", "Gäste WC", "Arbeitszimmer 2:", "Schlafen / Bedroom"]) {
    refused("size", stack(name, "Area: 14.6 m²"), stack(name, "Wohnfläche: 14,6 m²"), stack(name, "3.10 x 4.70", "Area: 14.6 m²"));
  }
  refused("size", stack("Bedroom", "3.10 x 4.70", "Area: 14.6 m²"), stack("Balkon", "50 %", "Wohnfläche: 6 m²"), stack("Zimmer 3", "Parkett", "Fenster", "Wfl. 12 m²"));
  refused("rooms", stack("Schlafen", "1 Zimmer"));
  // a count in a table is no room name, and a list of rooms with areas does not take the total
  reads("size", 54, stack("Zimmer: 2", "Wohnfläche: 54 m²"), stack("Anzahl Zimmer: 2", "Wohnfläche: 54 m²"), stack("2 Zimmer", "Wohnfläche: 54 m²"),
    [...line("Zimmer:", 500, 1200), ...line("2", 640, 1200), ...line("Wohnfläche: 54 m²", 500, 1222)],
    stack("Schlafen 2 14,6 m²", "Wohnfläche: 54 m²"), [...table([["Zimmer 1", "14 m²"]]), ...line("Wohnfläche: 54 m²", 100, 222)]);
});

// ---------------------------------------------------------------- repair round 4

// BH-006
test("an address is read only when its street part has the form of a street", () => {
  for (const unit of ["Appartement 12", "App. 12", "Wohneinheit 3", "Mieteinheit 7", "Penthouse 4", "Loft 3", "Studio 4", "Suite 5", "Townhouse 3",
    "Remise 2", "Tür 14", "Ref 12", "Zi. 3", "Wfl. 54", "Seite 2", "Plan 1", "Grundriss 3", "Exposé 4", "Platz 3", "Weg 2", "Tiefgaragenstellplatz 4", "Neuer Parkplatz 9"]) {
    refused("address", line(`${unit}, 10999 Berlin`), table([["Adresse:", `${unit}, 10999 Berlin`]]), table([["Adresse:", unit], ["", "10999 Berlin"]]),
      stack(`Adresse: ${unit}`, "10999 Berlin"), stack(unit, "10999 Berlin"));
  }
  for (const street of ["Erfundene Straße 1", "Erfundenestrasse 1", "Erfundene-Str. 1", "Nirgendwoweg 1", "Nirgendwo Allee 1", "Nirgendwoplatz 1", "Nirgendwodamm 1",
    "Nirgendwoufer 1", "Nirgendworing 1", "Nirgendwo Chaussee 1", "Nirgendwopfad 1", "Am Nirgendwo 1", "An der Nirgendwo 1", "Zur Nirgendwo 1", "Unter den Nirgendwos 1", "Straße der Erfindung 1"]) {
    const want = `${street}, 10999 Berlin`;
    reads("address", want, line(want), table([["Adresse:", want]]));
  }
  // any other form is only asked about
  assert.deepEqual(readFacts(line("Nirgendwo Tor 1, 10999 Berlin")).candidates.address, ["Nirgendwo Tor 1, 10999 Berlin"]);
});

// BH-006
test("a size stacked or beside words that are not about the flat is not the flat's size", () => {
  for (const name of ["Wohnküche", "Speisekammer", "Zi. 1", "HWR", "WZ", "SZ", "Schlafzi.", "Study", "Essdiele", "Büro", "Galerie", "Zimmer A", "Keller", "Stellplatz", "Garten", "Hobbyraum", "Wintergarten", "Atelier"]) {
    refused("size", stack(name, "Wohnfläche: 14,6 m²"), stack(name, "Area: 14.6 m²"), stack(name, "Fläche: 6 m²"), stack(name, "14,6 m² Wfl."),
      stack("Area: 14.6 m²", name), stack(name, "3.10 x 4.70", "Wohnfläche: 14,6 m²"), [...line(name, 300, 400), ...line("Area: 6 m²", 420, 400)],
      [...line(name, 100, 178), ...table([["Wohnfläche:", "14,6 m²"]])]);
  }
  reads("size", 54, table([["Lage:", "4. OG"], ["Wohnfläche:", "54 m²"]]).map((w) => ({ ...w, box: [w.box[0], w.box[1] > 220 ? w.box[1] - 24 : w.box[1], w.box[2], w.box[1] > 220 ? w.box[3] - 24 : w.box[3]] })),
    stack("Nirgendwogasse 12, 10999 Berlin", "Wohnfläche: 54 m²", "2 Zimmer"));
});

// ---------------------------------------------------------------- repair round 5

// BH-006
test("an area or a count beside a room or cellar word is not the flat's, in one line, in a table or under a heading", () => {
  refused("size",
    line("Keller · Fläche: 6 m²"), line("Fläche: 6 m² · Keller"), line("Balkon | Wohnfläche: 6 m²"), line("HWR · Size: 6 m²"),
    table([["Raum:", "Keller"], ["Fläche:", "6 m²"]]), table([["Raum:", "Schlafzimmer"], ["Fläche:", "14 m²"]]),
    table([["Bezeichnung:", "Balkon"], ["Fläche:", "6 m²"]]), table([["Raum:", "Keller"], ["Wohnfläche:", "6 m²"]]),
    table([["Fläche:", "6 m²"], ["Raum:", "Keller"]]), table([["Raum:", "Keller"], ["Nr.:", "3"], ["Fläche:", "6 m²"]]),
    lines("Keller", "Fläche: 6 m²"), lines("Zimmer 3", "Fläche: 12 m²"), lines("Keller", "Wohnfläche: 6 m²"),
    [...line("Bedroom", 100, 100), ...line("Area: 14.6 m²", 100, 140)], lines("Wohnen 18,4 m²", "Fläche: 14 m²"));
  refused("rooms", stack("Keller", "1 Zimmer"), lines("Keller", "1 Zimmer"), line("Keller · 1 Zimmer"), table([["Raum:", "Hobbyraum"], ["Zimmer:", "1"]]));
});

// BH-006
test("a labelled size is still read over or under ordinary lines and plan headings", () => {
  for (const other of ["Kaltmiete: 650 €", "Baujahr: 1998", "Heizung: Gas", "Stand: März 2026", "Maßstab 1:100", "Grundriss", "Exposé",
    "Objekt: WE 17", "Ihre neue Wohnung", "Keller: ja", "Balkon: nein"]) {
    reads("size", 54, stack("Wohnfläche: 54 m²", other), stack(other, "Wohnfläche: 54 m²"), lines(other, "Wohnfläche: 54 m²"),
      table([["Wohnfläche:", "54 m²"], ["Stand:", other]]));
  }
  // a feature and its "ja" in two cells of one row
  reads("size", 54, [...line("Keller:", 500, 1200), ...line("ja", 620, 1200), ...line("Wohnfläche: 54 m²", 500, 1222)]);
  reads("rooms", 2, stack("Grundriss", "2 Zimmer"), stack("Kaltmiete: 650 €", "2 Zimmer"));
});

// ---------------------------------------------------------------- repair round 6: two witnesses

// BH-006
test("one reading is never sure: a fact says it was read, how it was joined and from which box", () => {
  const joined = (key, words) => readFacts(words).facts[key]?.join;
  for (const [key, how, words] of [
    ["address", "label", table([["Adresse:", "Nirgendwogasse 12, 10999 Berlin"]])],
    ["address", "label", stack("Adresse: Nirgendwogasse 12", "10999 Berlin")],
    ["address", "line", line("Nirgendwogasse 12, 10999 Berlin")],
    ["floor", "label", table([["Etage:", "4"]])],
    ["floor", "line", line("4. OG · 2 Zimmer")],
    ["size", "label", table([["Wohnfläche:", "54 m²"]])],
    ["size", "label", line("54 m² Wohnfläche")],
    ["rooms", "label", table([["Zimmer:", "2"]])],
    ["rooms", "line", line("2 Zimmer")],
  ]) assert.equal(joined(key, words), how, `${key} from "${said(words)}"`);
  // printed both ways, the label is the better join, whichever stands first
  assert.equal(joined("rooms", [...line("2 Zimmer"), ...table([["Zimmer:", "2"]])]), "label");
  assert.equal(joined("floor", [...line("4. OG · 2 Zimmer"), ...table([["Etage:", "4"]])]), "label");
});

// The counterexamples one reading still gets wrong, for the assembly to refuse. Every other one is refused here.
const STILL_READ = [
  ...["Keller Nr. 4 in one cell", "Keller UG in one cell", "Keller UG beside the size", "Keller UG after the value",
    "Keller far left of the size", "Hobbyraum far left of the size", "under Balkon Süd", "under Terrasse (Süd)",
    "Wohnfläche: 12 m² under Praxis"].map((name) => `size: ${name}`),
  ...["Keller UG", "Keller Nr. 4", "Keller (Nr. 4)", "Keller im UG", "Kellerraum, UG", "Kellerraum 1 UG", "Hobbyraum im Souterrain",
    "Dachboden ca.", "Schlafzimmer links", "Zimmer links", "Bad en suite"].flatMap((name) => [`size: under ${name}`, `size: Wfl. under ${name}`]),
  ...["Im Loft 3", "Im Dachgeschoss 2", "Unter Dach 4", "Auf Ebene 3", "Am Aufzug 2", "Garagenplatz 4", "TG-Platz 4", "Carport-Platz 3",
    "Fahrradplatz 2", "Arbeitsplatz 3", "Fluchtweg 2"].flatMap((unit) => ["in one line with the town", "under an address label",
    "labelled, the town under it"].map((how) => `address: ${unit} ${how}`)),
  "address: the landlord's block",
  "rooms: a count under a cellar",
];

// BH-006
test("no counterexample of the checkers comes out sure, and only the listed ones are still read wrong", async () => {
  const { READINGS } = await import("../sheet/shapes.js");
  assert.deepEqual(READINGS, ["read", "not_read", "sure"]);
  const wrongly = [];
  for (const { name, words, key, never: wrong } of HARD_WORDS) {
    const { facts } = readFacts(words);
    for (const [k, fact] of Object.entries(facts)) assert.equal(fact.sure, false, `${name}: ${k}`);
    if (facts[key]?.value !== wrong) continue;
    wrongly.push(`${key}: ${name}`);
    assert.equal(facts[key].reading, "read", name);
    assert.ok(["label", "line"].includes(facts[key].join) && facts[key].box.length === 4, name);
  }
  assert.deepEqual(wrongly.sort(), [...STILL_READ].sort());
});

// ---------------------------------------------------------------- review of pull request 50

test("a headline or a tall stroke beside the rows does not merge them", () => {
  const rows = [["Adresse:", "Nirgendwogasse 12, 10999 Berlin"], ["Etage:", "4"], ["Wohnfläche:", "57 m²"], ["Zimmer:", "2"]]
    .flatMap(([label, value], i) => [...line(label, 100, 200 + i * 32, 20), ...line(value, 320, 200 + i * 32, 20)]);
  const want = { address: "Nirgendwogasse 12, 10999 Berlin", floor: 4, size: 57, rooms: 2 };
  for (const tall of [line("Grundriss", -260, 220, 60), line("Grundriss", -260, 250, 60), line("|", 40, 200, 200)]) {
    assert.deepEqual(values([...tall, ...rows]), want, said(tall));
  }
});

test("stacked lines that almost touch are read at once, not after minutes", { timeout: 60000 }, () => {
  const words = Array.from({ length: 36 }, (_, i) => line("12,5 m²", 500, 100 + i * 17)).flat();
  const start = performance.now();
  readFacts(words);
  assert.ok(performance.now() - start < 2000, `took ${Math.round(performance.now() - start)} ms`);
});

test("a floor above 30 and a value far across the sheet from its label are not read", () => {
  refused("floor", line("40. OG · 2 Zimmer"), [...line("Etage:", 100, 200), ...line("4", 600, 200)]);
  reads("floor", 4, [...line("Etage:", 100, 200), ...line("4", 320, 200)]);
});

// ---------------------------------------------------------------- repair round 7: every round's counterexamples

// BH-006
test("the counterexamples of every checker round are written down for the assembly", () => {
  const town = "10999 Berlin", firm = "Papierweg 99, 10117 Berlin";
  const written = (key, wrong, ...texts) => {
    for (const text of texts) assert.ok(HARD_WORDS.some((c) => c.key === key && c.never === wrong && said(c.words) === text), `not written down: ${key} ${wrong} from "${text}"`);
  };
  for (const unit of ["Im Loft 3", "Im Dachgeschoss 2", "Unter Dach 4", "Auf Ebene 3", "Am Aufzug 2", "Garagenplatz 4", "TG-Platz 4", "Carport-Platz 3",
    "Fahrradplatz 2", "Arbeitsplatz 3", "Fluchtweg 2", "Appartement 12", "App. 12", "Wohneinheit 3", "Penthouse 4", "Tür 14", "Seite 2", "Grundriss 3"]) {
    written("address", `${unit}, ${town}`, `${unit}, ${town}`);
  }
  written("address", `Papierweg 9, ${town}`, `Vermieter A. Muster Papierweg 9, ${town}`);
  written("address", firm, "Muster Wohnbau Papierweg 99 10117 Berlin", "BEISPIEL GMBH Papierweg 99 10117 Berlin", "MUSTER HAUSVERWALTUNG Papierweg 99 10117 Berlin");
  written("address", `Büro ${firm}`, `Büro ${firm}`);
  written("floor", 4, "1. bis 4. OG", "1.-4. OG");
  written("floor", 0, "Nicht im EG", "Gewerbe im EG, Wohnung im 3. Geschoss", "Fahrradkeller im EG");
  written("floor", 5, "Aufzug bis 5. OG");
  written("size", 18.4, "Living area 18,4 m²", "Living area 18.4 m²", "Living room Living area: 18.4 m²");
  written("size", 6, "Balcony Area: 6 m²", "Keller · Fläche: 6 m²", "Raum: Keller Fläche: 6 m²", "Bezeichnung: Balkon Fläche: 6 m²");
  written("size", 14, "Raum: Schlafzimmer Fläche: 14 m²", "Zimmer Wohnfläche: 14 m²");
  written("size", 14.6, "Wohnküche Wohnfläche: 14,6 m²", "HWR Wohnfläche: 14,6 m²", "Area: 14.6 m² Bedroom");
  written("size", 120, "Garten Fläche: 120 m²");
  written("size", 12, "Praxis Wohnfläche: 12 m²");
  written("rooms", 1, "Keller 1 Zimmer");
});

test("a large value or a large word stays in the row beside small text", async () => {
  const small = (...texts) => texts.flatMap((x, i) => line(x, 600, 600 + i * 46));
  reads("size", 57, [...line("Wohnfläche:", 100, 208), ...line("57 m²", 320, 200, 32), ...small("Ihre neue Wohnung", "Weitere Angaben folgen")]);
  const tiny = [0, 1, 2, 3].flatMap((i) => line("bitte beachten Sie den Hinweis", 100, 600 + i * 20, 10));
  const words = [...line("Wohnfläche:", 100, 200, 19), ...line("57 m²", 320, 201, 16), ...line("Zimmer:", 100, 260, 19), ...line("2", 320, 261, 16), ...tiny];
  reads("size", 57, words);
  reads("rooms", 2, words);
  refused("size", [...line("Balkon", 100, 192, 32), ...line("Fläche: 12 m²", 260, 200), ...small("Ihre neue Wohnung", "Weitere Angaben folgen")]);
  refused("floor", [...line("Fahrradkeller:", 60, 192, 32), ...line("EG", 420, 200), ...line("2 Zimmer", 520, 200), ...small("Ihre neue Wohnung", "Weitere Angaben folgen", "Bitte beachten")]);
});

test("a small sign neither splits nor decides a row", async () => {
  const { toLines } = await import("../sheet/lines.js");
  const word = (text, x0, y0, x1, y1) => ({ text, box: [x0, y0, x1, y1], confidence: 91 });
  const tiny = [0, 1, 2].flatMap((i) => line("bitte beachten Sie", 100, 600 + i * 20, 10));
  for (const sign of ["·", ":", "-", "|"]) {
    const rows = toLines([word("4.", 100, 200, 130, 232), word("OG", 140, 200, 180, 232), word(sign, 188, 215, 192, 218), word("Zimmer", 200, 200, 300, 232), ...tiny]);
    const printed = rows.map((r) => r.map((c) => c.text).join(" ")).filter((x) => !x.startsWith("bitte"));
    assert.deepEqual(printed, [`4. OG ${sign} Zimmer`]);
    const lead = toLines([word(sign, 80, 215, 84, 218), word("Zimmer", 100, 200, 200, 232), ...tiny]);
    assert.equal(lead.filter((r) => !r[0].text.startsWith("bitte")).length, 1, sign);
  }
});
