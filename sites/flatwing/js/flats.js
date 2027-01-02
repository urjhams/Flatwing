// Sample flats. The listing text, the rent, the size and the reference are invented. Every other value
// was read on 2026-12-22 from the sources in SOURCES, for real buildings that the page names only by
// district. PIN is a real address with public facts only and no invented listing. The rooms of the samples
// (ui/plan.js) and the side their bedroom faces are sample data too.
import { settle } from "./settle.js";
import { nearestShop } from "./ui/sample_places.js";

const on = (date, source) => ({ source, date });
/** For a source that gives no date of its own. */
const undated = (source) => ({ source, date: null, reason: "date not known" });
const police = on("2025", "Police Berlin 2025, per 100,000 residents");
export const SOURCES = {
  street_robbery: police, break_ins: police, bike_theft: police,
  asking: undated("miet-check.de, average for the postcode"), parking: undated("City of Berlin, parking zones"),
  night: on("2022", "Berlin noise map 2022, calculated for each wall, night"), sun: undated("Our own calculation from the city of Berlin's building model, middle floor, clear sky, 21 March"),
  heat: undated("Berlin heat plan, share of the block's use"), age: undated("Berlin building age map"), protect: undated("City of Berlin, protected areas"), summer: on("2022", "Berlin climate map 2022"),
  commute_min: on("2026-12-22", "VBB timetable to Alexanderplatz Tue 8:30"), supermarket_m: undated("OpenStreetMap"), kitas_500m: undated("Berlin Kita register"), school_m: on("2026/27", "Berlin school catchment 2026/27"),
  index: on("2026", "Berlin rent index 2026, for this age, area and size"), rent: undated("The listing, an invented sample"),
  monthly_eur: on("2024 and 2025", "Invented sample rent plus Berlin's average service charges 2024 and the national average heating cost 2025"),
  genuine: undated("Property manager"), side: undated("Property manager"), heating: undated("Heat supplier"),
};
export const BERLIN = { street_robbery: 74, break_ins: 272, bike_theft: 580 };
// The safety panel's other kinds, from data/baked/crime.json (2025): Berlin's rates, the number of police areas, and
// for each sample its area's rates and in how many areas each rate is higher.
export const BERLIN_MORE = { assault: 1277, drugs: 294, arson: 30, damage: 1145 };
export const AREAS = 143;
export const BERLIN_ALL = 3174; // Kieztaten, what the Safety figure is held against (D-038)
const police2025 = (total, [assault, drugs, arson, damage], [street_robbery, a, d, break_ins, f, g, bike_theft]) =>
  ({ total, rates: { assault, drugs, arson, damage }, higher: { street_robbery, assault: a, drugs: d, break_ins, arson: f, damage: g, bike_theft } });

/** Berlin average 2024, cold service charges, € per m² and month. National average 2025, heating, € per m² and year. */
const SERVICE = 1.93;
const HEATING = { gas: 16.5, district: 18.5 };
export const monthly = (rent, size, heat, service = size * SERVICE) => Math.round(rent + service + (size * HEATING[heat]) / 12);

const sourced = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, ...SOURCES[key] }]));

const flat = (id, name, listing, v, shop = nearestShop(id)) => ({
  id, name, ...listing,
  info: { asking: v.asking, parking: v.parking, night: v.night, sun: v.sun, heat: v.heat, age: v.age, protect: v.protect, summer: v.summer, index: v.index, line: v.line, shop: shop.name, school: v.schoolName, police: v.police },
  facts: sourced({
    commute_min: v.commute, supermarket_m: shop.metres, kitas_500m: v.kitas, school_m: v.school,
    street_robbery: v.rob, break_ins: v.brk, bike_theft: v.bike,
    ...(listing.rent ? { monthly_eur: monthly(listing.rent, listing.size, v.source) } : {}),
  }),
  open: [
    ...(listing.rent ? [] : [{ id: "rent", owner: "you", options: [{ id: "low", says: "the rent is low", sets: { monthly_eur: 650 } }, { id: "high", says: "the rent is high", sets: { monthly_eur: 1600 } }] }]),
    { id: "genuine", owner: "manager", options: [{ id: "yes", says: "", sets: { genuine: true } }, { id: "no", says: "the manager does not know this listing", sets: { genuine: false } }] },
    { id: "side", owner: "manager", options: [{ id: "yard", says: "the bedroom faces the quiet side", sets: { night_db: v.night[0], sun_h: v.sun[0] } }, { id: "street", says: "the bedroom faces the street", sets: { night_db: v.night[1], sun_h: v.sun[1] } }] },
    { id: "heating", owner: "supplier", options: [{ id: "yes", says: "", sets: { heating: true } }, { id: "no", says: "the building is not being heated", sets: { heating: false } }] },
  ],
});

// Sample data: every sample's bedroom is on the yard, as its plan shows (ui/plan.js). It counts as the answer of a
// plan, so another street side or the visitor's own picture takes it back.
// The night figure and the sun of that side are still the city's and our own, so each keeps its source and date.
const withSources = (f) => ({ ...f, facts: { ...f.facts, night_db: SOURCES.night, sun_h: SOURCES.sun } });
const bedroomOnYard = (f) => settle({ flats: [withSources(f)] }, { flat: f.id, fact: "side", value: "yard", source: "plan", by: "sample data", date: "2026-12-24" }).flats[0];

export const FLATS = [
  flat("kreuzberg", "Kreuzberg", { ref: "WS-101", claim: "Bright old building, right in the centre", rent: 1080, size: 72 }, { asking: 17.35, parking: "3 € an hour, Mo to Sa", night: [39, 60], sun: [0.4, 6.8], source: "gas", heat: "76% gas, 14% district, 10% oil", age: "before 1900", protect: "yes, Luisenstadt", summer: "poor", index: "6.24 to 11.65 €", commute: 13, line: "U8", kitas: 19, school: 516, schoolName: "Hunsrück", rob: 464, brk: 237, bike: 1149, police: police2025(7639, [3505, 2113, 67, 1732], [0, 2, 1, 79, 6, 11, 7]) }),
  flat("karlshorst", "Karlshorst", { ref: "WS-102", claim: "Good area, quiet, great price", rent: 690, size: 72 }, { asking: 16.39, parking: "free", night: [36, 61], sun: [0.2, 8.9], source: "gas", heat: "100% gas", age: "1921 to 1930", protect: "no", summer: "below average", index: "6.37 to 11.93 €", commute: 23, line: "S3, S9", kitas: 5, school: 175, schoolName: "Richard-Wagner", rob: 38, brk: 313, bike: 425, police: police2025(1494, [503, 50, 25, 800], [83, 131, 123, 39, 74, 104, 69]) }),
  flat("marzahn", "Marzahn", { ref: "WS-103", claim: "High floor, next to the S-Bahn", rent: 450, size: 72 }, { asking: 11.58, parking: "free", night: [37, 58], sun: [1.3, 7.5], source: "district", heat: "100% district heating", age: "1981 to 1990", protect: "no", summer: "below average", index: "5.20 to 6.36 €", commute: 28, line: "S7", kitas: 1, school: 781, schoolName: "Peter-Pan", rob: 55, brk: 299, bike: 182, police: police2025(3333, [1290, 113, 36, 1085], [56, 51, 71, 46, 51, 62, 122]) }),
].map(bedroomOnYard);
