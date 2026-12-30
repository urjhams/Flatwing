// Slice PG-02: the start screen (reference 01_open), the page skeleton and a flat that was just added.
//
//   startView(state)   js/ui/views/start.js, the inside of main#land
//   flatView(state)    js/ui/views/flat.js, the inside of #pages for the flat in state.at
//   state.at           the id of the flat that is open, null on the start screen (a new field of store.js)
//   index.html         the skeleton of prototype/page.src.html; the note about the samples stands in it,
//                      outside everything that a view replaces
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createState, addText, found, setWeight, ranking } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { tileWords } from "../js/ui/views/city.js";

const SITE = new URL("../", import.meta.url);
const EM_DASH = String.fromCharCode(8212);
const RENTS = { kreuzberg: ["Kreuzberg", "1,080 €"], karlshorst: ["Karlshorst", "690 €"], marzahn: ["Marzahn", "450 €"] };

const words = (html) => html
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/g, " ")
  .replace(/&#0*39;|&#x27;|&apos;/gi, "'")
  .replace(/&euro;/g, "€")
  .replace(/\s+/g, " ")
  .trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({ attrs, text: words(inside) }));
const names = (attrs, id) => new RegExp(`\\bdata-[a-z-]+="${id}"`).test(attrs);
const page = () => {
  const file = new URL("index.html", SITE);
  assert.ok(existsSync(file), "sites/flatwing/index.html is there");
  return readFileSync(file, "utf8");
};

// BH-001
test("the start screen has the box and the three samples at once, before any city data", (t) => {
  const fetched = t.mock.method(globalThis, "fetch", async () => { throw new Error("the start screen needs no data"); });
  assert.equal(createState().at, null, "no flat is open at the start");
  const html = startView(createState());
  assert.equal(typeof html, "string", "at once, not a promise");
  assert.match(words(html), /One of these windows is yours\./);

  const [form] = html.match(/<form\b[\s\S]*?<\/form>/) || [""];
  const [input] = form.match(/<textarea\b[^>]*>/) || [""];
  assert.match(input, /placeholder="e\.g\. Karl-Marx-Allee 90"/);
  const id = input.match(/\bid="([^"]+)"/)?.[1];
  assert.ok(/aria-label="[^"]+"/.test(input) || (id && html.includes(`for="${id}"`)), "the box has a name");
  assert.ok(buttons(form).length >= 1, "the box has a button");

  for (const [flat, [name, rent]] of Object.entries(RENTS)) {
    const sample = buttons(html).find((b) => names(b.attrs, flat));
    assert.ok(sample, `a button for ${name}`);
    assert.match(sample.attrs, /\bdata-action="[^"]+"/);
    assert.ok(sample.text.includes(name) && sample.text.includes(rent), `"${sample.text}" says ${name} and ${rent}`);
    assert.doesNotMatch(sample.attrs, /\bdisabled\b/);
  }
  assert.ok(!html.includes(EM_DASH), "no em dash");
  assert.equal(fetched.mock.callCount(), 0);
});

test("the start screen says why a link gave no flat", () => {
  const html = startView(addText(createState(), "https://example.com/flat/7"));
  assert.ok(words(html).includes("I can't open this site. Copy the page and paste it here."));
});

// BH-001
test("index.html is the prototype's skeleton and takes nothing from another host", () => {
  const html = page();
  assert.match(html, /<html[^>]*\blang="en"/);
  assert.match(html, /<meta[^>]*charset="utf-8"/i);
  assert.match(html, /<meta[^>]*name="viewport"[^>]*width=device-width[^>]*viewport-fit=cover/);
  assert.match(html, /<meta[^>]*name="theme-color"[^>]*content="#[0-9a-f]{6}"/i);
  for (const id of ["sky", "c", "top", "isle", "land", "sheet", "pages"]) assert.match(html, new RegExp(`\\bid="${id}"`), `#${id}`);
  assert.match(html, /<[^>]*\bid="isle"[^>]*aria-live="polite"/);
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)/);
  assert.doesNotMatch(html, /<(script|link|img)\b[^>]*\b(src|href)="(https?:)?\/\//i);
  assert.ok(!html.includes(EM_DASH), "no em dash");

  const styles = html.match(/<link[^>]*rel="stylesheet"[^>]*href="(?:\.?\/)?(styles\/page\.css)"/)?.[1];
  assert.ok(styles && existsSync(new URL(styles, SITE)), "styles/page.css is linked and there");
  const script = html.match(/<script[^>]*type="module"[^>]*src="(?:\.?\/)?(js\/ui\/[^"]+)"/)?.[1];
  assert.ok(script && existsSync(new URL(script, SITE)), "a module under js/ui/ is loaded and there");
});

// The builder, 27 December: no pill over the page. The start screen says it at its "Sample" labels, a flat at its end.
test("the note that the samples are invented can be reached from every screen", () => {
  const state = createState();
  for (const html of [startView(state), flatView({ ...state, at: "marzahn" })]) {
    assert.match(words(html), /(sample|listing)[^.]*\binvented\b/i);
    assert.match(words(html), /\breal\b/i, "and says what is real");
  }
});

// BH-004
// D-012: a bare address stays on the start screen until the register has answered; its flat is in the state already.
test("a bare address that was just added waits on the start screen, and its flat's questions say looking it up", () => {
  const state = addText(createState(), "Turmstr. 21, 10559 Berlin");
  const flat = state.flats.at(-1);
  assert.equal(state.at, null, "the start screen stays until the register has answered");
  assert.equal(state.waiting, flat.id);

  const html = flatView({ ...state, at: flat.id });
  assert.match(words(html), /Turmstr\. 21/);
  // Since the order of 27 December 2026 (D-040) the buttons of the row carry names; each question's answer says it.
  const asked = ["night", "sun", "work", "food", "kids", "safety", "green"];
  const now = state.flats.at(-1);
  const looking = asked.filter((id) => tileWords(now, id).value === "looking it up");
  assert.ok(looking.length >= 3, `the facts from the city are being looked up, for ${looking.length} questions`);
  for (const id of looking) assert.ok(buttons(html).some((b) => b.attrs.includes(`data-id="${id}"`)), id);
  assert.match(words(flatView({ ...state, at: flat.id, panel: "night" })), /asking|looking/i, "an opened question says that it is asked");
  assert.ok(!html.includes(EM_DASH), "no em dash");
});

// BH-004
test("while a flat is looked up, the rest stays usable", () => {
  const state = addText(createState(), "Turmstr. 21, 10559 Berlin");
  const html = flatView({ ...state, at: "added-1" });
  for (const sample of Object.keys(RENTS)) {
    const tab = buttons(html).find((b) => names(b.attrs, sample));
    assert.ok(tab, `a tab leads to ${sample}`);
    assert.doesNotMatch(tab.attrs, /\bdisabled\b/);
  }
  assert.ok(!words(flatView({ ...state, at: "marzahn" })).includes("looking it up"), "a sample has its figures");

  const weighted = setWeight(state, "bike", 3);
  assert.equal(ranking(weighted).length, 4, "the ranking works");
  const done = found(weighted, "added-1", [{ id: "a1", label: "Turmstraße 21, 10559 Mitte", district: "Mitte", area: "011001", at: [390000, 5820000], lonLat: [13.34, 52.52] }]);
  assert.equal(done.at, "added-1", "the answer of the register opens the flat the visitor waits for");
});
