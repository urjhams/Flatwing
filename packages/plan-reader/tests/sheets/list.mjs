// The reading lanes' own test sheets and PDFs, as data. Every flat, street, firm and person here is invented.
// A flat is its outer size in metres, cut in two again and again: split "x" puts the parts side by side, "y" one above
// the other, "at" is the clear width of the first part, "door" is where the door starts along the new inner wall (a list
// where the wall has more than one door, or none).

const room = (names, more = {}) => ({ names: [names].flat().filter(Boolean), ...more });
const x = (at, door, a, b) => ({ split: "x", at, door, a, b });
const y = (at, door, a, b) => ({ split: "y", at, door, a, b });
const window = (side, from, len = 1.2) => ({ side, from, len, kind: "window" });
const front = (side, from) => ({ side, from, len: 1, kind: "door" });

/** The rooms (clear area) and inner walls of a flat, in metres from the outer top left corner. */
export function cut({ W, D, T, t, tree }) {
  const rooms = [], walls = [];
  const go = (node, [x0, y0, x1, y1]) => {
    if (!node.split) return void rooms.push({ ...node, box: [x0, y0, x1, y1] });
    const across = node.split === "x", edge = (across ? x0 : y0) + node.at;
    const wall = across ? [edge, y0, edge + t, y1] : [x0, edge, x1, edge + t];
    const start = across ? y0 : x0;
    walls.push({ box: wall, outer: false, gaps: [node.door].flat().map((d) => ({ from: start + d, len: 0.9, kind: "door" })) });
    go(node.a, across ? [x0, y0, edge, y1] : [x0, y0, x1, edge]);
    go(node.b, across ? [edge + t, y0, x1, y1] : [x0, edge + t, x1, y1]);
  };
  go(tree, [T, T, W - T, D - T]);
  return { rooms, walls };
}

export const areaOf = ([x0, y0, x1, y1]) => +((x1 - x0) * (y1 - y0)).toFixed(2);

/** Adds what a reader should find. The areas come from the geometry, the printed size from the areas. */
function sheet({ level, rooms, floor, street, mustRead, sizeShown = true, ...s }) {
  const cutUp = cut(s.plan), indoor = cutUp.rooms.reduce((sum, r) => sum + areaOf(r.box), 0);
  // part of a balcony counts into the listed size
  const b = s.plan.balcony, size = b?.counted ? +(indoor + 0.4 * b.len * b.depth).toFixed(1) : Math.round(indoor);
  const facts = { ...(street && { address: street }), ...(floor !== undefined && { floor }), ...(sizeShown && { size }), ...(rooms && { rooms }) };
  return {
    lang: "de", table: false, map: false, compass: null, bar: false, thin: false, photo: false, coloured: false, ...s,
    balcony: s.plan.balcony ?? false,
    expected: { level, facts, rooms: cutUp.rooms.map((r) => ({ names: r.names, m2: areaOf(r.box) })), mustRead },
  };
}

const HOUSE = [[0, 0], [1, 0], [1, 0.45], [0.55, 0.45], [0.55, 1], [0, 1]];
// a long house: a flat with windows at the front, the back and one end takes its whole depth
const LONG = [[0, 0.2], [1, 0.2], [1, 0.62], [0, 0.62]];

const everything = sheet({
  id: "s1-everything", size: [1600, 1200], ppm: 80, origin: [60, 150], level: "c", floor: 4, rooms: 2,
  street: "Nirgendwogasse 12, 10999 Berlin", mustRead: ["floor", "size", "rooms"],
  plan: {
    W: 9, D: 7.4, T: 0.3, t: 0.15,
    tree: y(4, 3.5, x(4.6, 2.4, room("Wohnen"), room("Schlafen")), x(3.2, 1.6, room("Küche"), x(2.7, 1.6, room("Flur"), room("Bad")))),
    outer: [window("top", 1.6, 1.8), window("top", 6.2), window("bottom", 1.2), window("left", 5.2, 1), front("bottom", 4.4)],
  },
  // heavy table lines, as thick as a thin wall: today's reader can take the cells for rooms
  roomSizes: true, table: true, tableLine: 8, map: { at: [1010, 760, 280, 220], outline: LONG, part: [0.03, 0.22, 0.4, 0.6] },
  compass: { deg: 0, at: [1440, 860] }, bar: { at: [60, 820], steps: 5 }, tableAt: [900, 150, 640],
});

export const SHEETS = [
  everything,
  sheet({
    id: "s2-two-languages", size: [1600, 1200], ppm: 80, origin: [820, 140], lang: "de+en", level: "b", floor: 2, rooms: 2,
    street: "Erfundene Allee 3, 10999 Berlin", mustRead: ["floor", "size", "rooms"],
    plan: {
      W: 8.4, D: 8, T: 0.3, t: 0.15,
      tree: x(4.4, 3.25, y(4.2, 0.2, room("Wohnen", { english: "Living" }), room("Schlafen", { english: "Bedroom" })),
        y(3, 0.15, room("Küche", { english: "Kitchen" }), y(2, 0.15, room("Flur", { english: "Hall" }), room("Bad", { english: "Bath" })))),
      outer: [window("left", 1.5), window("left", 5.6), window("top", 5.8), front("right", 4)],
    },
    table: true, tableAt: [60, 180, 660], bar: { at: [60, 960], steps: 5 },
  }),
  sheet({
    id: "s3-no-floor", size: [1200, 900], ppm: 80, origin: [100, 120], level: "a", rooms: 1,
    street: "Beispielzeile 7, 10999 Berlin", mustRead: ["size"],
    plan: {
      W: 7.4, D: 6, T: 0.3, t: 0.15,
      tree: x(3.8, 2.8, room("Wohnen"), y(2.4, 0.1, room("Küche"), y(1.4, 0.1, room("Flur"), room("Bad")))),
      outer: [window("top", 1.2, 1.8), window("bottom", 1.2), front("right", 3.1)],
    },
    roomSizes: true, bar: { at: [100, 720], steps: 4 },
  }),
  sheet({
    id: "s4-turned-north", size: [1600, 1200], ppm: 80, origin: [70, 160], level: "c", floor: 1, rooms: 3,
    street: "Papierweg 21, 10999 Berlin", mustRead: ["floor", "size", "rooms"],
    plan: {
      W: 11, D: 7.6, T: 0.35, t: 0.15,
      tree: y(3.9, [3.3, 4.5, 7.6], x(4.2, [], room("Wohnen"), x(3, [], room("Schlafen"), room("Kind"))), x(3, 1.4, room("Küche"), x(5.4, 1, room("Diele"), room("Bad")))),
      outer: [window("top", 1.4, 1.8), window("top", 5.4), window("top", 8.8), window("bottom", 1.4), front("bottom", 6)],
    },
    map: { at: [1150, 200, 320, 260], outline: HOUSE, part: [0.55, 0.05, 0.95, 0.4] }, compass: { deg: 135, at: [1300, 640] },
    bar: { at: [70, 900], steps: 5 },
  }),
  sheet({
    id: "s5-thin-walls", size: [1600, 1200], ppm: 80, origin: [60, 150], thin: true, level: "b", floor: 3, rooms: 2,
    street: "Musterhofstieg 5, 10999 Berlin", mustRead: ["floor", "size"],
    plan: {
      W: 8.6, D: 7, T: 0.3, t: 0.05,
      tree: x(4.8, 3.5, room(["Wohnen", "Essen"]), y(3.2, 0.1, room("Schlafen"), y(1.5, 0.1, room("Flur"), room("Bad")))),
      outer: [window("top", 1.6, 1.8), window("top", 6), window("left", 3), front("right", 3.8)],
    },
    table: true, tableAt: [880, 150, 660], map: { at: [900, 700, 280, 220], outline: HOUSE, part: [0.05, 0.05, 0.45, 0.4] },
  }),
  sheet({
    id: "s6-big-table", size: [1600, 1200], ppm: 70, origin: [80, 180], level: "b", floor: 5, rooms: 1,
    street: "Kreidekreisweg 9, 10999 Berlin", mustRead: ["floor", "size"],
    plan: {
      W: 5.4, D: 5, T: 0.3, t: 0.15,
      tree: y(2.8, 2, room("Wohnen"), x(1.8, 0.5, room("Bad"), x(1.3, 0.4, room("Flur"), room("Küche")))),
      outer: [window("top", 1.6, 1.8), front("bottom", 2.4)],
    },
    table: { bigger: true }, tableAt: [560, 150, 980], tableRow: 90,
    map: { at: [90, 640, 240, 190], outline: HOUSE, part: [0.05, 0.05, 0.45, 0.4] },
  }),
  sheet({
    id: "s7-balcony-counted", size: [1600, 1200], ppm: 80, origin: [780, 160], level: "b", floor: 0, rooms: 2,
    street: "Luftschlossring 4, 10999 Berlin", mustRead: ["size"],
    plan: {
      W: 9.2, D: 6.6, T: 0.3, t: 0.15,
      tree: x(4.6, 4.2, y(2, 2.5, room("Küche"), room("Wohnen")), y(3.4, 0.35, room("Schlafen"), x(1.6, 0.2, room("Flur"), room("Bad")))),
      outer: [{ side: "bottom", from: 1.4, len: 1.8, kind: "glass" }, window("top", 1.6), window("top", 6.2), front("bottom", 5.3)],
      balcony: { from: 0.8, len: 3.4, depth: 1.5, counted: true },
    },
    table: true, tableAt: [60, 200, 640],
  }),
  { ...everything, id: "s8-photo", size: [1800, 1500], photo: { of: everything.size, quad: [[150, 160], [1660, 110], [1725, 1345], [85, 1395]] }, expected: { ...everything.expected, mustRead: [] } },
  sheet({
    id: "s9-coloured", size: [1400, 1100], ppm: 90, origin: [90, 150], level: "b", floor: 2, rooms: 2,
    street: "Zeichenbrettgasse 2, 10999 Berlin", mustRead: ["size"],
    coloured: { wall: [150, 62, 48] },
    plan: {
      W: 9.8, D: 7.2, T: 0.3, t: 0.15,
      tree: x(5, 3.4, room("Wohnen", { furniture: [["sofa", 0.3, 3.6, 2.2, 0.9], ["table", 2.8, 1.8, 1.4, 1.4]] }),
        y(3.2, 0.05, room("Schlafen", { furniture: [["bed", 1.4, 1, 1.8, 2.1]] }), y(1.2, [0.5, 2.75], room("Flur"), x(2.4, [], room("Bad", { furniture: [["tub", 0.15, 0.95, 1.6, 0.8]] }), room("Küche", { furniture: [["table", 0.25, 0.7, 1, 1]] }))))),
      outer: [window("top", 1.6, 2), window("top", 6.4), window("left", 4.6), front("right", 3.75)],
    },
  }),
  sheet({
    id: "s10-coloured-bare", size: [1400, 1200], ppm: 90, origin: [120, 110], level: "a", mustRead: [], sizeShown: false,
    coloured: { wall: [62, 92, 128] }, dimensions: true,
    plan: {
      W: 8.55, D: 6.8, T: 0.3, t: 0.15,
      tree: x(4.7, 5.25, room(null, { furniture: [["sofa", 0.4, 2.6, 2.2, 0.9], ["table", 2.9, 1.4, 1.3, 1.3]] }),
        y(3.8, 0.2, room(null, { furniture: [["bed", 0.9, 1.1, 1.8, 2.1]] }), x(1.3, 0.6, room(null), room(null)))),
      outer: [{ side: "bottom", from: 1.3, len: 2.8, kind: "glass" }, window("top", 1.8, 1.6), window("right", 1.4, 1.4), front("bottom", 5.3)],
      balcony: { from: 0.9, len: 3.8, depth: 1.6 },
    },
  }),
];

// A printed label and its value are two items on one line.
const LABEL_X = 60, VALUE_X = 300;
const lines = (top, rows, page) => rows.flatMap(([label, value], i) => [
  { text: `${label}:`, x: LABEL_X, y: top - i * 22, ...(page && { page }) },
  { text: value, x: VALUE_X, y: top - i * 22, label, ...(page && { page }) },
]);
const line = (text, y, page) => ({ text, x: LABEL_X, y, ...(page && { page }) });

export const PDFS = [
  {
    id: "p1-listing", kind: "listing",
    expected: { address: "Papierweg 8, 10999 Berlin", rent: 1150, total: 1360, size: 64.5, floor: 3, rooms: 2, heating: "included", parking: 95, year: 2016 },
    items: [
      line("Helle Wohnung mit zwei Zimmern", 780),
      line("Papierweg 8, 10999 Berlin", 752),
      ...lines(710, [["Kaltmiete", "1.150 €"], ["Nebenkosten", "210 €"], ["Gesamtmiete", "1.360 €"], ["Heizkosten", "in Nebenkosten enthalten"], ["Garage/Stellplatz", "95 €"], ["Wohnfläche", "64,5 m²"], ["Zimmer", "2"], ["Etage", "3 von 5"], ["Baujahr", "2016"]]),
    ],
  },
  {
    id: "p2-others", kind: "others",
    expected: { address: "Erfundene Allee 17, 10999 Berlin", rent: 890, size: 52, rooms: 2 },
    others: [{ rent: 1420, size: 81.5 }, { rent: 640, size: 33 }],
    loggedIn: "Erika Beispiel",
    items: [
      line("Angemeldet als Erika Beispiel", 810),
      line("Erfundene Allee 17, 10999 Berlin", 770),
      ...lines(730, [["Kaltmiete", "890 €"], ["Wohnfläche", "52 m²"], ["Zimmer", "2"]]),
      line("Anzeige: Umzugskartons jetzt günstig mieten", 620),
      line("Ähnliche Wohnungen in der Nähe", 560),
      line("Musterhofstieg 1: 81,5 m² für 1.420 €", 530),
      line("Beispielzeile 30: 33 m² für 640 €", 505),
    ],
  },
  { id: "p3-scan", kind: "scan", sheet: everything.id, expected: everything.expected, items: [] },
];
