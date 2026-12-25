// Fix round 3 of the review of pull request 20: what is read to decide at 17 px, the name of the wall behind, the true
// reason in the list, and more words that the assistant may not write. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers"; // the stage below puts its own clock in place of the global one
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";

const LIMIT = { timeout: 20_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

/** A flat with this address and nothing else, open, with these figures of the city. */
function put(state, address, city) {
  const next = addText(state, address + ", 10243 Berlin"), { id } = next.flats.at(-1);
  return open(learned(found(next, id, [{ id, label: address + ", 10243 Berlin", at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]), id, city, false), id);
}
const night = (value) => ({ value, source: "Sample map", date: "2022" });
const list = (state, ...wants) => listView({ ...state, at: "list", wants: Object.fromEntries(Object.keys(state.wants).map((k) => [k, wants.includes(k) ? 1 : 0])) });

/* 1. What a person reads to decide */

const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styleOf = (selector) => [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim() === selector).map(([, , body]) => body).join(";");

// BH-003
test("the night hints, the figures in the room and the line about quiet nights are 17 px; only a source line is smaller", LIMIT, () => {
  for (const selector of [".hints p", ".pan .room p", ".compared"]) {
    const sizes = [...styleOf(selector).matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
    assert.deepEqual(sizes, [17], selector);
  }
  assert.match(styleOf(".src"), /font-size:14px!important/);
  const far = { yard: { db: 38, faces: "S", calculated: false, road: null }, street: { db: 38, faces: "N", calculated: false, road: null }, points: 2 };
  const html = list(put(createState(), "Oranienstraße 25", { noise: night(far) }), "quiet");
  assert.match(html, /<p class="compared">Quiet nights could not be compared for Oranienstraße 25:/);
});
