// Review round 3 of pull request 15: the findings about outside data, the register's late answer and the listing check.
import test from "node:test";
import assert from "node:assert/strict";
import { commute } from "../js/berlin.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";

const LIMIT = { timeout: 5000 };

// ---- 1: what the transit service says never becomes markup ----
const HOSTILE = ['red" onmouseover="x', "url(javascript:1)", "#fff;background:url(//x)", '"><meta http-equiv="refresh" content="0;url=//x">'];
const MARKUP = '<img src=x onerror="x">';
const START = "2027-01-12T08:30:00+01:00", END = "2027-01-12T08:50:00+01:00";
const stopAt = (name, latitude, arrival, departure) => ({ stop: { name, location: { latitude, longitude: 13.41 } }, plannedArrival: arrival, plannedDeparture: departure });
const service = (color, product = "subway") => async (url) => (String(url).includes("journeys")
  ? { journeys: [{ legs: [{ line: { name: "U5", product, color: { bg: color } }, plannedDeparture: START, plannedArrival: END, stopovers: [stopAt("Home stop", 52.517, null, START), stopAt("Alexanderplatz", 52.521, END, null)] }] }] }
  : []);
const colourFrom = async (color, product) => (await commute([13.45, 52.51], "900100003", START, service(color, product))).places.legs[0][1];

test("a line's colour from the service is taken only as a plain hex colour, else by its kind", LIMIT, async () => {
  for (const good of ["#0a4c9e", "#FFF"]) assert.equal(await colourFrom(good), good);
  for (const bad of [...HOSTILE, "#ffff", "#0a4c9e ", "red", ["#fff"], 7, undefined]) assert.equal(await colourFrom(bad), "#0a4c9e", String(bad));
  for (const product of ["ferry", "constructor", "__proto__"]) assert.equal(await colourFrom("red", product), "#0a5fd0", product);
});

/** A typed address whose city figures carry these words, as a hostile service would give them. */
const added = (colour, { name = MARKUP, id = "added-1", db = 40, stopName = name } = {}) => ({
  id, name: "Oranienstraße 25", facts: {}, info: {}, open: [],
  address: { label: "Oranienstraße 25, 10999 Berlin", at: [392000, 5818000] },
  city: {
    noise: { value: { quiet: db, loud: db }, source: "City", date: "2022" },
    commute: {
      value: { minutes: 20, lines: [name] }, source: "VBB", date: "2026-12-25",
      places: { legs: [[name, colour, [["A", 0, 0, 0], ["B", 9, 1, 1]]]], stops: { value: [{ name: stopName, metres: 90, lines: [[name, "subway"], ["M1", "constructor"]] }], source: "VBB", date: "2026-12-25" } },
    },
  },
});
/** Every tag of the page's own, with its attributes: a value that broke out of its quotes would show as a new one. */
const attributes = (html) => [...html.matchAll(/<[a-z][\w-]*((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>/gi)].flatMap(([, list]) => [...list.matchAll(/([\w-]+)(?:="[^"]*")?/g)].map(([, n]) => n));

test("a hostile colour, stop name or line name stays text in the trip panel, also without the check at the source", LIMIT, () => {
  for (const colour of HOSTILE) {
    const flat = added(colour);
    const html = cityPanel(flat, "work") + cityView(flat, "work");
    assert.doesNotMatch(html, /<img|<meta/i, colour);
    assert.ok(html.includes("&#60;img src=x"), "the name is shown as text");
    for (const name of attributes(html)) assert.doesNotMatch(name, /^(on|http-equiv|content)/i, colour);
  }
});

test("every value in an attribute of the city's panels is escaped, figures and ids too", LIMIT, () => {
  const flat = added("#fff", { id: 'a" data-x="1', db: '4" data-y="1' });
  for (const html of [cityPanel(flat, "night"), cityPanel(flat, "work")]) {
    for (const name of attributes(html)) assert.doesNotMatch(name, /^data-[xy]$/);
    assert.doesNotMatch(html, /data-[xy]="1"/);
  }
});
