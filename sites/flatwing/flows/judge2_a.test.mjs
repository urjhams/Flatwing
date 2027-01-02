// The second judge's report of 26 December, part A: what stands in the pasted listing is used.
import assert from "node:assert/strict";
import { test } from "node:test";
import { bedroomSide, quoteOf, quotesOf, readInput, sentencesOf } from "../js/read_input.js";
import { checkFlat, createState, listedSide, NOT_AN_ADDRESS, openAsk, openFit, openPanel, placeAt, found, learned, open } from "../js/ui/store.js";
import { takePlan } from "../js/ui/plan.js";
import { flatView, NO_ADDRESS_FOUND } from "../js/ui/views/flat.js";
import { fitView } from "../js/ui/views/fit.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { rentPanel } from "../js/ui/views/rent.js";
import { listedYear, NO_HOUSE, rentOf, rentState } from "../js/rent_agent.js";
import { LIMIT, soon, visit, words } from "./remembered_page.mjs";
import { addText, seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { noMessage } from "./viewing.mjs";

const HOUSE = { id: "f172", label: "Frankfurter Allee 172, 10365 Lichtenberg", district: "Lichtenberg", at: [396000, 5819000], lonLat: [13.48, 52.51] };
const add = (text) => addText(createState(), text);
const own = (state) => state.flats.find((f) => !f.sample);
const text = (html) => words(html);
const COSTS = "Kaltmiete: 890 €\nWohnfläche: 58 m²";

// BH-017
test("the address of the flat is read in every shape of a listing", LIMIT, () => {
  const company = "Anbieter: HOWOGE Wohnungsbaugesellschaft mbH";
  for (const [listing, query] of [
    [`3 Zimmer\n${company}\nAdresse: Frankfurter Allee 172, 10365 Berlin\n${COSTS}`, "Frankfurter Allee 172, 10365"],
    [`3 Zimmer\n${company}\nFrankfurter Allee 172, 10365 Berlin\n${COSTS}`, "Frankfurter Allee 172, 10365"],
    [`${company}, Frankfurter Allee 172, 10365 Berlin, 890 € kalt`, "Frankfurter Allee 172, 10365"],
    [`Die Wohnung in der Frankfurter Allee 172, 10365 Berlin ist frei. 890 € kalt.`, "Frankfurter Allee 172, 10365"],
    [`${COSTS}\nLage: Leipziger Straße 47, Berlin\nKontakt: info@vermieter.example`, "Leipziger Straße 47"],
    [`Vermieter: Sample GmbH\nKontakt: a@b.example\nObjekt: Oranienstraße 25, 10999 Berlin\n${COSTS}`, "Oranienstraße 25, 10999"],
    [`Sample Wohnen AG\nHauptstr. 3, 80331 München\nAdresse: Karl-Marx-Allee 90, 10243 Berlin\n${COSTS}`, "Karl-Marx-Allee 90, 10243"],
    [`${COSTS}\nAdresse:\nKarl-Marx-Allee 90\n10243 Berlin\nAnbieter: Sample GmbH`, "Karl-Marx-Allee 90, 10243"],
    [`Schöne Wohnung, Oranienstraße 25, 10999 Berlin, 58 m², 890 € kalt\nSample GmbH\nMusterstraße 1, 10115 Berlin\nTelefon 030 0000`, "Oranienstraße 25, 10999"],
  ]) assert.equal(own(add(listing))?.query, query, listing);
});

test("a company's own address above its telephone is not the flat's", LIMIT, () => {
  const state = add(`${COSTS}\nAnbieter\nSample Immobilien GmbH\nMusterstraße 9, 10827 Berlin\nTelefon 030 0000`);
  assert.equal(own(state).query, undefined);
});

// BH-017
test("two Berlin addresses that nothing decides are asked about, never picked", LIMIT, () => {
  for (const listing of [
    `Frankfurter Allee 172, 10365 Berlin\nOranienstraße 25, 10999 Berlin\n${COSTS}`,
    `Frei: Frankfurter Allee 172, 10365 Berlin. Auch: Oranienstraße 25, 10999 Berlin.`,
    `Adresse: Frankfurter Allee 172, 10365 Berlin\nAdresse: Oranienstraße 25, 10999 Berlin\n${COSTS}`,
  ]) {
    const state = add(listing), flat = own(state), page = flatView(state);
    assert.equal(flat.query, undefined, listing);
    assert.match(text(page), /This listing names 2 Berlin addresses\. Which one is the flat\?/, listing);
    assert.match(page, /data-action="place" data-id="Oranienstraße 25, 10999"/);
    const chosen = own(placeAt(state, flat.id, "Oranienstraße 25, 10999"));
    assert.deepEqual([chosen.query, chosen.looking, chosen.which], ["Oranienstraße 25, 10999", true, undefined]);
  }
});

test("a listing without an address says so at the top and takes one in a field", LIMIT, () => {
  for (const listing of [`2 Zimmer\n${COSTS}`, `Ruhige Lage in 10999 Berlin\n${COSTS}`, `Wohnung nahe Alex, 58 m², 890 € kalt`]) {
    const state = add(listing), flat = own(state), page = flatView(state);
    assert.ok(text(page).includes(NO_ADDRESS_FOUND), listing);
    assert.ok(page.indexOf('id="place"') < page.indexOf("What the city knows"), listing);
    assert.equal(own(placeAt(state, flat.id, "Frankfurter Allee 172")).query, "Frankfurter Allee 172");
    assert.equal(placeAt(state, flat.id, "somewhere nice").notice, NOT_AN_ADDRESS);
    assert.match(placeAt(state, flat.id, "Marienplatz 1, 80331 München").notice, /only know Berlin|Berlin only/);
  }
  assert.ok(!flatView(add(`Adresse: Oranienstraße 25, 10999 Berlin\n${COSTS}`)).includes('id="place"'));
});

test("on the running page the typed address is sent by the button under the field", LIMIT, async (t) => {
  const page = await visit(t);
  await seeing(() => page.type("2 Zimmer\n" + COSTS));
  page.get("place").value = "Karl-Marx-Allee 90";
  await page.press("place");
  await soon();
  assert.equal(page.own()[0].name, "Karl-Marx-Allee 90");
  assert.ok(!page.html().includes('id="place"'));
});

test("the year built in the listing reaches the rent check, and the owner is not asked for it", LIMIT, () => {
  for (const said of ["Baujahr 1905", "Baujahr: 1905", "Bj. 1905", "built in 1905", "year built 1905", "Altbau von 1905"]) {
    for (const listing of [`Adresse: Frankfurter Allee 172, 10365 Berlin\n${COSTS}\n${said}`, `Frankfurter Allee 172, 10365 Berlin, 58 m², 890 € kalt, ${said}, Haustiere nach Absprache`]) {
      assert.equal(listedYear(listing), 1905, listing);
      const place = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
      const state = openPanel(learned(found(add(listing), "added-1", [HOUSE]), "added-1", { place, ages: { value: null, source: "x", reason: "none" } }, false), "rent");
      const panel = rentPanel(state, own(state));
      assert.match(text(panel), /the listing says 1905 \(not checked\)/, listing);
      assert.doesNotMatch(panel, /data-id="built"|year built is not known/i, listing);
    }
  }
  for (const not of ["Built in 2019", "Heizung: Baujahr 2010", "Einbauküche, Baujahr 2019", "The kitchen was built in 2004"]) assert.equal(listedYear(not), undefined, not);
});

test("the bedroom's side in the listing is read, said as the listing's word and left open to confirm", LIMIT, () => {
  for (const [said, side] of [["Schlafzimmer zum Hof", "yard"], ["Schlafzimmer zur Straße", "street"], ["bedroom faces the courtyard", "yard"], ["bedroom to the street", "street"], ["ruhiges Schlafzimmer zum Innenhof", "yard"]]) {
    assert.equal(bedroomSide(said), side, said);
    const state = add(`Adresse: Frankfurter Allee 172, 10365 Berlin\n${COSTS}\n${said}`);
    const page = flatView(state);
    assert.ok(text(page).includes(`The listing says the bedroom faces the ${side}.`), said);
    assert.ok(!page.includes("So where is the bedroom?"), said);
  }
  for (const not of ["Wohnzimmer zum Hof, Schlafzimmer groß", "Schlafzimmer nicht zum Hof", "Schlafzimmer zum Hof. Zweites Schlafzimmer zur Straße"]) assert.equal(bedroomSide(not), undefined, not);
});

waiting("the listing's side sets the night figure of that wall, and the owner can still be asked (BH-274)", LIMIT, () => {
  const listing = `Adresse: Frankfurter Allee 172, 10365 Berlin\n${COSTS}\nSchlafzimmer zum Hof`;
  const noise = { value: { walls: [], street: { db_night: 62 }, yard: { db_night: 44 } }, source: "City of Berlin noise map", date: "2022" };
  const state = learned(found(add(listing), "added-1", [HOUSE]), "added-1", { noise }, false), flat = own(state);
  assert.deepEqual(flat.got.side, listedSide(flat));
  assert.equal(flat.got.side.value, "yard");
  assert.ok(text(flatView(state).match(/<section id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "").includes("Bedroom side (the listing says yard side, not checked)"));
  const panel = ladderView(openAsk(state, { fact: "side" }), flat);
  assert.match(text(panel), /“Schlafzimmer zum Hof”/);
  noMessage(panel);
});

test("a floor plan that shows the bedroom's window replaces what the listing says about its side", LIMIT, () => {
  const noise = { value: { walls: [], street: { db_night: 62 }, yard: { db_night: 44 } }, source: "City of Berlin noise map", date: "2022" };
  const listed = learned(found(add(`Adresse: Frankfurter Allee 172, 10365 Berlin\n${COSTS}\nSchlafzimmer zum Hof`), "added-1", [HOUSE]), "added-1", { noise }, false);
  const plan = { street: "N", sleep: "a", w: 10, d: 10, rooms: [{ id: "a", name: "Schlafen", sides: ["N"], at: [0, 0] }] };
  assert.deepEqual([own(takePlan(listed, "added-1", plan)).got.side.value, own(takePlan(listed, "added-1", plan)).got.side.source], ["street", "plan"]);
});

const PETS = "Haustiere nach Absprache.";
test("the pets card quotes the sentence that speaks of pets, however the listing is laid out", LIMIT, () => {
  const long = "2-Zimmer-Wohnung, Oranienstraße 25, 10999 Berlin. Wohnfläche 58 m², 3. OG, Kaltmiete 890 €, Nebenkosten 120 €, Heizkosten 80 €, Warmmiete 1.090 €. Kaution 2.670 €. Baujahr 1905. Schlafzimmer zum Hof. " + PETS;
  for (const listing of [long, long.replaceAll(". ", ".\n"), "Oranienstraße 25, 10999 Berlin\n890 € kalt\n" + PETS]) {
    const state = openAsk(add(listing), { fact: "pets" }), page = text(ladderView(state, own(state)));
    assert.ok(page.includes(`“${PETS}”`), listing);
    assert.ok(!page.includes("“2-Zimmer"), listing);
  }
  assert.deepEqual(quotesOf("Haustiere:\nnach Absprache", /haustier/i), ["Haustiere: nach Absprache"]);
});

test("a very long sentence is cut at word borders around the deciding word, with the cut shown", LIMIT, () => {
  const filler = "helle Räume und viel Platz ".repeat(20);
  const cut = quoteOf(filler + "Haustiere erlaubt " + filler, /haustier/i);
  assert.ok(cut.startsWith("... ") && cut.endsWith(" ...") && cut.includes("Haustiere erlaubt") && cut.length < 260, cut);
  assert.equal(quoteOf("Kurz.", /x/), "Kurz.");
  assert.deepEqual(sentencesOf("Im 3. OG, ca. 58 m². Frei."), ["Im 3. OG, ca. 58 m².", "Frei."]);
});

test("money, commission, short stay and heating quote their own sentence in a one-line and a many-line listing", LIMIT, () => {
  for (const sentence of ["Bitte zahlen Sie 300 € Kaution vor der Besichtigung.", "Die Provision beträgt zwei Monatsmieten.", "Die Wohnung hat eine Gasetagenheizung."]) {
    const lines = ["Schöne Wohnung am Park.", "Oranienstraße 25, 10999 Berlin.", sentence, "Kaltmiete 890 €, Wohnfläche 58 m².", "Frei ab Mai."];
    for (const listing of [lines.join(" "), lines.join("\n")]) {
      let state = add(listing);
      const heat = { value: { main: "Fernwärme" }, source: "Berlin heat plan", date: "2025" };
      state = learned(found(state, "added-1", [HOUSE]), "added-1", { heat }, false);
      const { signs, ask } = checkFlat(own(state));
      const quotes = [...signs, ...ask].map((s) => s.quote);
      assert.ok(quotes.includes(sentence), `${listing} -> ${quotes.join(" | ")}`);
    }
  }
});

// BH-036
test("without an address no card states a rent range for this address", LIMIT, () => {
  for (const listing of [`2 Zimmer\n${COSTS}`, "Anbieter: HOWOGE\nWohnung, 58 m², 890 € kalt", `10999 Berlin\n${COSTS}\nBaujahr 1905`]) {
    const state = openPanel(add(listing), "rent"), flat = own(state);
    assert.equal(rentOf(flat).kind, "address", listing);
    assert.equal(rentState(flat), "needs the address");
    const panel = text(rentPanel(state, flat)), offer = text(fitView(openFit(state)));
    for (const page of [panel, offer]) {
      assert.ok(page.includes(NO_HOUSE), listing);
      assert.doesNotMatch(page, /€ a month above|official range is/, listing);
    }
  }
});

test("facts on one line are read as the same facts on separate lines", LIMIT, () => {
  for (const facts of [
    ["3 Zimmer", "72 m²", "3. OG", "890 € kalt", "1.050 € warm", "Baujahr 1905", "Schlafzimmer zum Hof", "Haustiere nach Absprache"],
    ["58 m²", "1.050 € warm", "890 € kalt", "2 Zimmer"],
    ["890 € kalt", "1.050 € warm", "Etage 3", "58 m²"],
  ]) {
    const address = "Oranienstraße 25, 10999 Berlin", one = [address, ...facts].join(", "), many = [address, ...facts].join("\n");
    const a = readInput(one), b = readInput(many);
    assert.deepEqual(a.flat, b.flat, one);
    assert.deepEqual(a.place.address, b.place.address, one);
    assert.deepEqual([a.flat.rent, a.flat.warm], [890, 1050], one);
    assert.equal(listedYear(one), listedYear(many), one);
    assert.equal(bedroomSide(one), bedroomSide(many), one);
    assert.equal(own(add(one)).query, own(add(many)).query, one);
  }
});
