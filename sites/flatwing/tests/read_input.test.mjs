import test from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";
import { toMetres } from "../js/berlin.js";

test("a Google Maps link gives the pin, not the camera", () => {
  const r = readInput("https://www.google.com/maps/place/Sch%C3%B6nhauser+Allee+100,+10439+Berlin/@52.5600,13.4000,15z/data=!3m1!4b1!4m6!3m5!1s0x47a8:0x1!8m2!3d52.5542104!4d13.414226!16s");
  assert.equal(r.kind, "map");
  assert.equal(r.level, "building");
  assert.deepEqual(r.place.coords, [52.5542104, 13.414226]);
  assert.deepEqual(r.place.address, { street: "Schönhauser Allee", number: 100, suffix: null, plz: "10439" });
});

test("other map links", () => {
  assert.deepEqual(readInput("https://maps.google.com/?q=52.5542,13.4142").place.coords, [52.5542, 13.4142]);
  assert.deepEqual(readInput("https://www.google.de/maps/search/?api=1&query=52.5542%2C13.4142").place.coords, [52.5542, 13.4142]);
  assert.equal(readInput("https://maps.apple.com/?address=Turmstra%C3%9Fe%2021,%2010559%20Berlin&ll=52.5268,13.3487").place.address.number, 21);
  assert.deepEqual(readInput("https://www.openstreetmap.org/?mlat=52.5268&mlon=13.3487#map=18/52.5268/13.3487").place.coords, [52.5268, 13.3487]);
  assert.equal(readInput("https://maps.app.goo.gl/AbCdEf123").place.short, true);
  const camera = readInput("https://www.google.com/maps/@52.5268,13.3487,17z");
  assert.equal(camera.level, "area");
  assert.equal(readInput("https://maps.google.com/?q=48.1374,11.5755").level, "none");
});

test("listing links give only what the address itself says", () => {
  const scout = readInput("https://www.immobilienscout24.de/expose/123456789#/");
  assert.deepEqual([scout.kind, scout.portal, scout.ref, scout.level], ["listing", "ImmoScout24", "123456789", "none"]);
  const wg = readInput("https://www.wg-gesucht.de/wohnungen-in-Berlin-Prenzlauer-Berg.12345678.html");
  assert.deepEqual([wg.portal, wg.place.district, wg.level], ["WG-Gesucht", "Prenzlauer Berg", "area"]);
  assert.equal(readInput("https://www.wg-gesucht.de/wohnungen-in-Berlin.14362394.html").level, "none");
});

test("a copied listing", () => {
  const r = readInput("Ruhige Altbauwohnung\n10439 Berlin, Prenzlauer Berg\n3 Zimmer, 78,5 m², 2. OG\nKaltmiete: 1.150,00 €\nNebenkosten 240 €\nGas-Etagenheizung, 134 kWh/(m²·a)");
  assert.deepEqual(r.flat, { rent: 1150, service: 240, size: 78.5, rooms: 3, floor: 2, energy: 134, heating: "own gas boiler", says: "quiet" });
  assert.deepEqual([r.place.plz, r.place.district, r.level], ["10439", "Prenzlauer Berg", "area"]);
});

test("an address on its own line inside a listing", () => {
  const r = readInput("2-Zimmer-Wohnung\nAdresse: Turmstr. 21, 10559 Berlin\n54 m², 690 € kalt");
  assert.deepEqual([r.place.address.street, r.place.address.number, r.level, r.flat.rent, r.flat.rooms], ["Turmstraße", 21, "building", 690, 2]);
});

test("a message shared from a phone: text and link together", () => {
  const r = readInput("Schau mal: 3-Zimmer in Friedrichshain https://www.immobilienscout24.de/expose/987654321");
  assert.deepEqual([r.kind, r.ref, r.place.district, r.flat.rooms], ["listing", "987654321", "Friedrichshain", 3]);
});

test("nothing useful is said plainly", () => {
  assert.equal(readInput("   ").kind, "empty");
  assert.equal(readInput("hello").level, "none");
});

test("degrees to the city's metres, checked against the register", () => {
  const [x, y] = toMetres(52.55421036, 13.41422598);
  assert.ok(Math.hypot(x - 392488.811, y - 5823863.307) < 0.02);
});

// A person selects everything on the page and pastes it. The menu, the ads and other flats come along.
const wholePage = `ImmoPortal Suchen Mieten Kaufen Umzug Anmelden
Hallo, hier findest du deine neue Wohnung ab 499 €
Helle 3-Zimmer-Wohnung mit Balkon
Musterstraße 15, 10318 Berlin Karlshorst
690 € Kaltmiete
3 Zimmer
72 m² Wohnfläche
Etage 5 von 5
Nebenkosten 140 €
Warmmiete 910 €
Heizungsart Fernwärme
Ähnliche Objekte
Schöne Altbauwohnung Kantstraße 100, 10627 Berlin 1.450 € Kaltmiete 88 m² 3. OG
2-Zimmer Residenzstraße 12, 13409 Berlin 780 € Kaltmiete 54 m²`;

test("a whole pasted page gives the floor of this flat, never of a flat beside it", () => {
  const r = readInput(wholePage);
  assert.equal(r.flat.floor, 5);
  assert.equal(r.flat.floors, 5);
  assert.equal(r.place.address.street, "Musterstraße");
  assert.equal(r.flat.rent, 690);
});

test("without a floor of its own, the floor of a similar flat is not borrowed", () => {
  assert.equal(readInput(wholePage.replace("Etage 5 von 5\n", "")).flat.floor, undefined);
});

test("a line about the floor is not an address", () => {
  const r = readInput(wholePage.replace("Musterstraße 15, 10318 Berlin Karlshorst", "10318 Berlin Karlshorst"));
  assert.equal(r.place.address, undefined);
  assert.equal(r.level, "area");
});

test("floors in the ways portals write them", () => {
  const floor = (line) => { const { floor, floors } = readInput(`${line}\n72 m²`).flat; return [floor, floors]; };
  assert.deepEqual(floor("Etage: 2 von 5"), [2, 5]);
  assert.deepEqual(floor("Etage 0 von 4"), [0, 4]);
  assert.deepEqual(floor("Etage\n3"), [3, undefined]);
  assert.deepEqual(floor("5. Etage"), [5, undefined]);
  assert.deepEqual(floor("im 2. Obergeschoss"), [2, undefined]);
  assert.deepEqual(floor("Etagenwohnung, 3 Zimmer"), [undefined, undefined]);
  assert.deepEqual(floor("5-geschossiges Haus"), [undefined, 5]);
});
