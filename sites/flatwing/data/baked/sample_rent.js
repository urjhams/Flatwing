// What the city says about the houses of the three samples, for the rent check. Read once on 25 December 2026 from
// gdi.berlin.de (Datenlizenz Deutschland Zero 2.0), at the points of js/world/houses.js, which are known to 10 m only:
//   place   every address within 45 m has this location class and this part of the city (wohnlagenadr2026)
//   counts  the houses of the street block by the years they were built, as of 2015 (ua_gebaeudealter)
export const SAMPLE_RENT = {
  kreuzberg: { place: { wohnlage: "einfach", part: "West" }, counts: [{ from: null, to: 1900, houses: 40 }, { from: 1901, to: 1910, houses: 6 }, { from: 1951, to: 1960, houses: 4 }] },
  karlshorst: { place: { wohnlage: "gut", part: "Ost" }, counts: [{ from: 1901, to: 1910, houses: 1 }, { from: 1911, to: 1920, houses: 4 }, { from: 1921, to: 1930, houses: 8 }, { from: 1931, to: 1940, houses: 4 }, { from: 1951, to: 1960, houses: 2 }, { from: 1991, to: 2000, houses: 4 }, { from: 2001, to: 2010, houses: 2 }] },
  marzahn: { place: { wohnlage: "einfach", part: "Ost" }, counts: [{ from: 1981, to: 1990, houses: 33 }] },
};
