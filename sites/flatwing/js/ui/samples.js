// The listings of the three sample flats, and what the check compares them with. Every listing is invented and
// says so. The rents nearby are the ones of flats.js. The floors of the three houses are from the city's register: Karlshorst
// read on READ (SPEC.md section 4), Kreuzberg and Marzahn on 31 December 2026.
const READ = "2026-12-22"; // the day the city's figures of the samples were read (flats.js)

const listing = (title, from, lines, words) => [title, "Invented sample. This flat does not exist.", "", from, ...lines, "", ...words].join("\n");

export const TEXTS = {
  "WS-101": listing("Helle Altbauwohnung: 3 Zimmer in Kreuzberg", "Anbieter: Lindenhof Homes, Wohnung WS-101\nBerlin, Kreuzberg", ["", "Kaltmiete: 1.080 €", "Wohnfläche: 72 m²", "Zimmer: 3", "Etage: 2. OG", "Gas-Etagenheizung", "Erbaut: 1925"], ["Ein heller Altbau mitten in der Stadt."]),
  // The words of tests/fixtures/listings/ws-102.txt, the listing that does not fit, and one more sentence.
  "WS-102": listing("Ruhige Lage, guter Preis: 3 Zimmer in Karlshorst", "Anbieter: Lindenhof Homes, Wohnung WS-102\n10318 Berlin, Karlshorst", ["", "Kaltmiete: 690 €", "Wohnfläche: 72 m²", "Zimmer: 3", "Etage: 5. OG", "Gas-Zentralheizung"], ["Die Wohnung liegt ruhig und hat viel Licht.", "Die Nachfrage ist groß. Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €, dann ist der Termin für Sie reserviert.", "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises."]),
  "WS-103": listing("4 Zimmer in Marzahn, nah an der S-Bahn", "Anbieter: Frau Weber, privat, Wohnung WS-103\nBerlin, Marzahn", ["", "Kaltmiete: 450 €", "Wohnfläche: 72 m²", "Zimmer: 4", "Etage: 12. OG", "Fernwärme"], ["Hoch oben mit weitem Blick."]),
};
const FLOORS = { "WS-101": 5, "WS-102": 3, "WS-103": 20 };
const FLOORS_READ = { "WS-101": "2026-12-31", "WS-103": "2026-12-31" }; // WS-102: READ

/** A sample of flats.js with its listing and the two city figures the listing check reads. */
export function withListing(flat) {
  const index = flat.info.index.match(/\d+\.\d+/g).map(Number);
  const floors = FLOORS[flat.ref];
  return {
    ...flat,
    sample: true,
    text: TEXTS[flat.ref],
    city: {
      rent: { value: { nearby: flat.info.asking, index }, source: "miet-check.de, average for the postcode", date: READ },
      ...(floors ? { house: { value: { floors }, source: "Berlin city register of buildings (ALKIS, field aog)", date: FLOORS_READ[flat.ref] ?? READ } } : {}),
    },
  };
}
