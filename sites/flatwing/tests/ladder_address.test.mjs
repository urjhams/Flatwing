// Slice CF-16: a site address needs more than a dot between two words. A missing space after a full stop is
// an honest typing slip and gets no "address from the listing, not checked" label. A real address still does.
import test from "node:test";
import assert from "node:assert/strict";
import { climb, LABELS } from "../js/ladder.js";

const unchecked = async (listing) => (await climb({ id: "karlshorst", ref: "WS-102", facts: {} }, "pets", { listing })).unchecked;

const HONEST = [
  // German
  "2 Zimmer, frei ab 1.3.Shop im Haus.",
  "Ruhige Lage.Shop im Haus.",
  "Schöner Altbau.Club und Bars um die Ecke.",
  "Keller vorhanden.Store für Fahrräder im Hof.",
  "Besichtigung am Samstag.Link folgt per Nachricht.",
  "Wohnen wie im Park.Live Musik gibt es nebenan.",
  "Bewerbung nur schriftlich.Online Formular folgt.",
  "Frisch renoviert.App für die Haustür inklusive.",
  // English
  "Please write.At the weekend I am away.",
  "Quiet flat near the park.At night it is calm.",
  "Available now.Click below to write.",
  "Contact me.Me and my wife live here.",
  "Nice flat.Store room in the cellar.",
  "Close to the station.Live the city life.",
  "Two rooms in an old house.Apartments next door are quiet.",
  "We let it ourselves.Rentals by agencies are not wanted.",
  "Write to us.Info on request.",
  "Big garden.Club house for all tenants.",
];

// BH-038
test("a missing space after a full stop does not make an address", async () => {
  assert.ok(HONEST.length >= 12);
  const labelled = [];
  for (const listing of HONEST) {
    const got = await unchecked(listing);
    if (got) labelled.push(`${listing} -> ${got.domain}`);
  }
  assert.deepEqual(labelled, []);
});

const REAL = [
  // with and without www, with a path
  ["Mehr unter www.wohnung-mieten.shop", "wohnung-mieten.shop"],
  ["Details: www.andere.de/angebot/7", "andere.de"],
  ["Siehe http://www.andere.example/ws/101.", "andere.example"],
  ["Siehe https://andere.example/7", "andere.example"],
  ["Details: andere.de/angebot/7", "andere.de"],
  ["Infos: wohnung-mieten.shop", "wohnung-mieten.shop"],
  ["Mehr auf meine-wohnung.app.", "meine-wohnung.app"],
  ["Mehr auf wohnung.de", "wohnung.de"],
  // the three inputs of finding 16
  ["siehe wohnung-berlin.shop/ws101", "wohnung-berlin.shop"],
  ["siehe wohnung.online", "wohnung.online"],
  ["https://lindenhof.example@evil.example/x", "evil.example"],
];

// BH-038
test("a real address in a listing still gets the label", async () => {
  for (const [listing, domain] of REAL) {
    assert.deepEqual(await unchecked(listing), { domain, label: LABELS.unchecked }, listing);
  }
});
