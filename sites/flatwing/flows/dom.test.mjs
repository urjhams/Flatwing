// Slice PG-02 in the running page: what the visitor does in the box and on the buttons, and what the page then shows.
//
//   js/ui/dom.js   has no exports. It draws into index.html's elements and listens on the document.
//
// The document, the clipboard and the city's server below are stand-ins: no browser and no network.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

const CANNOT_OPEN = "I can't open this site. Copy the page and paste it here.";
const LISTING = "Schöne Wohnung\nTurmstraße 21\n10559 Berlin\nWarmmiete: 900 €";
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const TWIN = { ...HOUSE, properties: { ...HOUSE.properties, adressid: "a2", plz: "12623", ort_name: "Mahlsdorf" } };

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = () => new Promise((done) => setImmediate(done));
/** The page loads the code that reads the houses with the first address, so the last figure can come a little later than the answer. 5 s at most. */
async function allIn(page) {
  for (const end = Date.now() + 5000; /looking it up/.test(page.shown()) && Date.now() < end; ) await soon();
}

const element = () => {
  const on = new Set();
  return { innerHTML: "", textContent: "", value: "", focused: false, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c) }, focus() { this.focused = true; } };
};

let visits = 0;
/** Open the page. `features` is what the register answers, `hold` keeps the answer back until release(). */
async function visit(t, { features = [HOUSE], status = 200, hold = false, clipboard = null, more = false } = {}) {
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element(), ...(more && { more: element(), "ai-key": element() }) };
  // Drawing the start screen again gives a new, empty box.
  let start = "";
  Object.defineProperty(elements.land, "innerHTML", {
    get: () => start,
    set: (html) => {
      start = html;
      elements.q.value = "";
      elements.go.textContent = "Paste";
      if (more) (elements.more.open = false), (elements["ai-key"].value = ""); // a redraw takes them too
    },
  });
  const meta = { content: "" };
  const listeners = {};
  const document = {
    body: { className: "night land" },
    getElementById: (id) => elements[id],
    querySelector: () => meta,
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const navigator = { clipboard: { readText: async () => { if (clipboard === null) throw new Error("not allowed"); return clipboard; } } };
  const asked = [];
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    asked.push(url);
    if (hold) await held;
    return { ok: status === 200, status, json: async () => ({ features }) };
  };

  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?visit=${++visits}`);

  const event = (more) => ({ prevented: false, preventDefault() { this.prevented = true; }, ...more });
  const page = {
    ...elements,
    elements,
    body: document.body,
    meta,
    asked,
    /** The register answers. The page is waited for, 2 s at most: a loaded machine needs more than one turn. */
    release: async () => {
      release();
      for (const end = Date.now() + 2000; /Asking the city of Berlin for this address/.test(page.shown()) && Date.now() < end; ) await soon();
      await soon();
    },
    shown: () => words(elements.land.innerHTML + elements.pages.innerHTML),
    async submit() {
      await seeing(async () => { await listeners.submit(event({})); await soon(); });
    },
    /** Search alone: without "See this flat", which submit() presses on the last listing. */
    async search() {
      await listeners.submit(event({}));
      await soon();
    },
    async add(text) {
      elements.q.value = text;
      await page.submit();
    },
    paste(text) {
      const paste = event({ target: Object.assign(elements.q, { id: "q" }), clipboardData: { getData: () => text } });
      listeners.paste(paste);
      if (!paste.prevented) elements.q.value += text.replace(/\n/g, ""); // what the browser does by itself
      return paste;
    },
    type(text) {
      elements.q.value = text;
      listeners.input({ target: Object.assign(elements.q, { id: "q" }) });
    },
    /** Press a button that is on the page now. */
    async press(match) {
      const all = [...(elements.land.innerHTML + elements.pages.innerHTML + '<button data-action="home" aria-label="Start again"></button>'
        // the samples' own buttons stand last, for when the start page has no tiles
        + '<button data-action="open" data-id="kreuzberg"></button><button data-action="open" data-id="karlshorst"></button><button data-action="open" data-id="marzahn"></button>').matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      const found = all.find(([, attrs, inside]) => match.test(`${attrs} ${words(inside)}`));
      assert.ok(found, `a button ${match} is on the page`);
      const dataset = Object.fromEntries([...found[1].matchAll(/data-(action|id)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
      listeners.click({ target: { closest: () => ({ dataset }) } });
      await soon();
    },
  };
  return page;
}

// BH-001
waiting("opening the page shows the drop area and Search and asks nobody (BH-260)", async (t) => {
  const page = await visit(t);
  assert.match(page.shown(), /Drop in the flats you saved\./);
  assert.match(page.land.innerHTML, /Drop PDFs here, or paste a link, the text or an address/);
  assert.match(page.shown(), /Search/);
  assert.equal(page.pages.innerHTML, "", "no flat is open");
  assert.match(page.body.className, /\bland\b/);
  assert.equal(page.asked.length, 0);
});

test("a sample opens its flat, a tab leads to another and the home button leads back", async (t) => {
  const page = await visit(t);
  await page.press(/data-id="marzahn"/);
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Marzahn<\/span><\/button>/);
  assert.match(page.body.className, /\bwork\b/);
  assert.doesNotMatch(page.body.className, /\bland\b/);
  const barByDay = page.meta.content;

  await page.press(/data-id="karlshorst"/);
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Karlshorst<\/span><\/button>/);

  await page.press(/data-action="home"/);
  assert.equal(page.pages.innerHTML, "");
  assert.match(page.body.className, /\bland\b/);
  assert.notEqual(page.meta.content, barByDay, "the browser's bar follows the screen");
});

// BH-004
// D-012: a bare address waits on the start screen until the register answers.
test("an added address waits on the start screen until the register answers, and then opens with the city's answer", async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("Turmstr. 21, 10559 Berlin");
  assert.equal(page.pages.innerHTML, "", "the start screen stays until there is a flat to show");
  assert.match(page.shown(), /Asking the city of Berlin for this address/);
  assert.ok(page.asked.length >= 1, "the city's register is asked");

  await page.release();
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Turmstr\. 21<\/span><\/button>/);
  await allIn(page);
  assert.doesNotMatch(page.shown(), /looking it up/);
});

// BH-004
test("going back while the city answers keeps what is being typed on the start screen", async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("Turmstr. 21, 10559 Berlin");
  await page.press(/data-action="home"/);
  page.type("Sonnenallee 1");

  await page.release();
  assert.equal(page.q.value, "Sonnenallee 1");
  assert.equal(page.pages.innerHTML, "", "the visitor is still on the start screen");
});

// BH-004, BH-016
// D-012: no flat is added before the register has answered.
test("a city that cannot answer is named on the start screen, no flat is added, and a sample stays usable", async (t) => {
  const page = await visit(t, { status: 503 });
  await page.add("Turmstr. 21, 10559 Berlin");
  assert.match(page.isle.textContent, /needs a connection/);
  assert.equal(page.pages.innerHTML, "", "no flat was added, the start screen says why");
  await page.press(/data-id="marzahn"/);
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Marzahn<\/span><\/button>/);
});

// BH-017
test("an address that exists twice is asked about, and one press settles it", async (t) => {
  const page = await visit(t, { features: [HOUSE, TWIN] });
  await page.add("Turmstr. 21");
  assert.match(page.shown(), /Which one do you mean\?/);
  await page.press(/Mahlsdorf/);
  await allIn(page);
  assert.doesNotMatch(page.shown(), /Which one do you mean\?|looking it up/);
});

// BH-017
test("an address that does not exist gives the reason on the start screen", async (t) => {
  const page = await visit(t, { features: [] });
  await page.add("Nirgendweg 999");
  assert.match(page.shown(), /register does not know this address/);
  assert.match(page.isle.textContent, /register does not know this address/, "and it is announced");
  assert.equal(page.pages.innerHTML, "");
});

test("a pin in a map link is looked up too", async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("https://www.google.com/maps/@52.5262,13.3425,17z");
  assert.match(page.shown(), /Asking the city of Berlin for this address/);
  assert.ok(page.asked.length >= 1);
  await page.release();
  await allIn(page);
  assert.doesNotMatch(page.pages.innerHTML, /looking it up/);
  assert.match(page.pages.innerHTML, /Turmstraße 21/, "the flat opens once the register has answered");
});

waiting("a link to a portal is never opened, and its row says what to do (BH-269)", async (t) => {
  for (const host of ["www.immobilienscout24.de", "www.kleinanzeigen.de"]) {
    const page = await visit(t);
    await page.add(["https:/", host, "made-up-by-hand"].join("/"));
    const says = "It does not let me in. Print that page as a PDF and add it here.";
    assert.ok(page.shown().includes(says), `${host}: ${page.shown()}`);
    assert.equal(page.asked.length, 0, "nothing is fetched");
  }
});

test("an owner's link is asked about on a card first, and Do not send sends nothing", async (t) => {
  const { directory } = await import("../js/directory.js");
  directory.lines = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
  t.after(() => (directory.lines = null));
  const page = await visit(t);
  await page.add("https://lindenhof-2zx.pages.dev/?flat=WS-101");
  assert.match(page.shown(), /Ask Lindenhof Homes\?/);
  await page.press(/data-action="row-decline"/);
  assert.match(page.shown(), /Nothing was sent\./);
  assert.doesNotMatch(page.shown(), /Ask Lindenhof Homes\?/);
  assert.equal(page.pages.innerHTML, "", "no flat is open");
  assert.ok(!page.asked.some((url) => String(url).includes("lindenhof")), "the link is not fetched");
});

test("a listing pasted into the box keeps its lines, so the address is found", async (t) => {
  const page = await visit(t);
  assert.ok(page.paste(LISTING).prevented);
  assert.equal(page.q.value, "", "it is a row, and the field takes another (BH-266)");
  assert.equal(page.land.innerHTML.match(/data-row=/g)?.length, 1);
  await page.submit();
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Turmstraße 21<\/span><\/button>/);
});

test("when the browser keeps the clipboard shut, the box is ready for the visitor", async (t) => {
  const page = await visit(t);
  await page.submit();
  assert.equal(page.q.value, "");
  assert.ok(page.q.focused);
});

test("what the visitor changed after pasting is what gets added", async (t) => {
  const page = await visit(t);
  page.paste(LISTING);
  await page.press(/data-action="remove-row"/); // what was pasted is a row: it is changed by taking it away
  page.type("Sonnenallee 1");
  await page.submit();
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Sonnenallee 1<\/span><\/button>/);
});

test("pasting next to what is already typed is left to the browser", async (t) => {
  const page = await visit(t);
  page.type("Turmstr. 21, ");
  assert.ok(!page.paste("10559 Berlin").prevented);
  assert.equal(page.q.value, "Turmstr. 21, 10559 Berlin");
});

const OTHER_LISTING = LISTING.replace("Turmstraße 21", "Turmstraße 23");

test("Search with two rows opens the first flat, lists the other and empties the box (BH-266, BH-271)", async (t) => {
  const page = await visit(t);
  page.paste(LISTING);
  page.paste(OTHER_LISTING);
  assert.equal(page.land.innerHTML.match(/data-action="remove-row"/g).length, 2, "two rows");
  await page.search();
  assert.equal(page.pages.innerHTML, "", "Search opens no flat page (BH-280)");
  await page.press(/data-action="see-flat"/);
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Turmstraße 21<\/span>/);
  assert.match(page.pages.innerHTML, /<span>Turmstraße 23<\/span>/);
  await page.press(/data-action="home"/);
  assert.doesNotMatch(page.land.innerHTML, /data-action="remove-row"/);
});

test("Start over on All flats stays there, with Undo (BH-276)", async (t) => {
  const page = await visit(t);
  await page.add("Turmstr. 21, 10559 Berlin");
  await allIn(page);
  await page.press(/data-action="list"/);
  await page.press(/data-action="restart"/);
  assert.match(page.body.className, /\bwork\b/);
  assert.match(page.pages.innerHTML, /data-action="undo"/);
});

test("a question typed beside two rows goes to the assistant, not to Search (BH-270)", async (t) => {
  const page = await visit(t);
  page.paste(LISTING);
  page.paste(OTHER_LISTING);
  await page.add("Which one has more light in winter?");
  assert.equal(page.pages.innerHTML, "", "no flat was opened");
  assert.equal(page.land.innerHTML.match(/data-action="remove-row"/g).length, 2, "the rows stay");
  assert.equal(page.q.value, "Which one has more light in winter?", "it waits under the line about the free model");
});

test("More stays open with the typed key when the start page is drawn again (BH-265)", async (t) => {
  const page = await visit(t, { more: true });
  page.elements.more.open = true;
  page.elements["ai-key"].value = "sk-typed";
  page.paste(LISTING);
  assert.equal(page.elements.more.open, true);
  assert.equal(page.elements["ai-key"].value, "sk-typed");
});
