// BH-375: one date style everywhere on the page, short with the year: "31 Dec 2026". Never a long month, never a day and
// a month without the year, never a date in figures. A sweep over what the three samples show: the flat, each of its
// panels, "Really on offer?", every answered or asked owner question, and All flats.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createState, open, openAsk, openPanel } from "../js/ui/store.js";
import { day } from "../js/ui/views/html.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const MONTH = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const OTHER = [
  new RegExp(`\\b\\d{1,2}\\.? (?:January|February|March|April|June|July|August|September|October|November|December)\\b`, "g"), // a long month
  new RegExp(`\\b\\d{1,2} (?:${MONTH})\\b(?! \\d{4})`, "g"), // no year
  new RegExp(`\\b(?:${MONTH})[a-z]* \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b`, "g"), // the month first
  /\b\d{4}-\d{2}-\d{2}\b/g, /\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, // in figures
];
const ids = (html, action) => [...new Set([...html.matchAll(new RegExp(`data-action="${action}" data-id="([^"]+)"`, "g"))].map((m) => m[1]))];

test("BH-375 every date on the pages of the three samples is short with the year", () => {
  assert.equal(day("2026-12-31"), "31 Dec 2026");
  assert.equal(day("2025-09-01"), "1 Sep 2025");
  const state = createState(), seen = [];
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const flat = open(state, id), html = flatView(flat);
    const pages = [["flat", html], ["offer", fitView(openPanel(flat, "offer"))],
      ...[...ids(html, "panel"), "rent"].map((panel) => [panel, flatView(openPanel(flat, panel))]),
      ...ids(html, "ask").map((fact) => [`ask ${fact}`, flatView(openAsk(flat, { fact }))])];
    for (const [name, page] of pages) seen.push([`${id}, ${name}`, words(page)]);
  }
  seen.push(["All flats", words(listView(state))]);
  assert.ok(seen.length > 20 && seen.some(([, text]) => /\d{1,2} (?:Jan|Sep|Dec) \d{4}/.test(text)), "the sweep sees dates");
  // The three days the sun is worked out for are days of every year, not dates: they keep their words.
  const dates = (text) => text.replace(/\b21 (?:March|June|December)\b(?! \d{4})/g, "");
  const wrong = seen.flatMap(([where, text]) => OTHER.flatMap((style) => (dates(text).match(style) ?? []).map((found) => `${where}: ${found}`)));
  assert.deepEqual([...new Set(wrong)], []);
});
