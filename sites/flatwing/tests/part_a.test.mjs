// Part A of the order of 2 January 2027: no wrong value on the flat page.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { buildingUntil } from "../js/read_input.js";
import { roomCount } from "../js/ui/views/city.js";
import { linked } from "../js/ui/views/html.js";
import { claimsView } from "../js/ui/views/claims.js";
import { costParts, money, moneyOf } from "../js/ui/views/panels/money.js";

test("a day the flat is free is not a house that is not ready", () => {
  const today = "2027-01-02";
  for (const text of ["Bezugsfrei ab: 01.02.2027", "Baujahr: 2021\nBezugsfrei ab: 01.02.2027", "Verfügbar ab 01.02.2027", "frei ab 01.02.2027", "available from 02/2027", "Neubau\nBezugsfrei ab: 01.02.2027", "Baujahr: 2021\nFertigstellung: 2031"])
    assert.equal(buildingUntil(text, today), undefined, text);
  for (const text of ["Fertigstellung: 09/2027", "Erstbezug: Oktober 2027", "Baujahr: 2028\nBezugsfrei ab: 01.02.2028", "Das Haus ist im Bau.\nBezugsfrei ab: 01.02.2027"])
    assert.ok(buildingUntil(text, today), text);
});

test("beside a warm rent the ring and the lines show the cold rent and the service charges", () => {
  const of = (warm) => {
    const flat = { sample: false, facts: { monthly_eur: { value: warm } }, text: `Kaltmiete: 700 €\nNebenkosten: 150 €\nWarmmiete: ${warm} €\nZimmer: 2` };
    return { parts: costParts(flat).parts, html: money(flat, moneyOf(flat)).replace(/<[^>]*>/g, " ") };
  };
  const even = of(850), apart = of(930);
  assert.deepEqual([even.parts, apart.parts], [[700, 150], [700, 150]]);
  assert.match(even.html, /Cold rent: 700 €\..*Service charges: 150 €\./);
  assert.doesNotMatch(even.html, /add up to/);
  assert.match(apart.html, /add up to 850 €\. The warm rent it gives is 930 €\./);
});

test("rooms are counted as a German listing does, or not at all", () => {
  const of = (...names) => roomCount({ rooms: names.map((name) => ({ name, m2: 10 })) });
  assert.equal(of("Bedroom", "Kitchen", "Bath", "Hall", "Living room", "Study", "Balkon", "WC", "Abstellraum"), 3);
  assert.equal(of("Bedroom", "Wohnküche"), null);
});

test("a source is named and linked, and a claim's quote does not stand with it as if it had said it", () => {
  const source = "Gebäudealter der Wohngebäude, Umweltatlas Berlin, https://gdi.berlin.de/services/wfs/ua_gebaeudealter";
  assert.equal(linked(source), '<a href="https://gdi.berlin.de/services/wfs/ua_gebaeudealter" target="_blank" rel="noopener noreferrer">Gebäudealter der Wohngebäude, Umweltatlas Berlin</a>');
  const html = claimsView({ claims: [{ quote: "Erbaut: 1925", kind: "year built", place: "building", result: "fits", source, date: "2015-12-31" }] });
  assert.match(html, /<q>Erbaut: 1925<\/q><span class="src">Checked against: <a /);
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /https:/);
});
