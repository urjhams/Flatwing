// Page faults found by tapping the preview at 390 x 844 (2 January 2027). The two that only a browser can see
// (the floating button, the tiles under the headline) are in capsule_cases_test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addText, createState, open } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { LISTING, soon, visit, words } from "./bh_26_page.mjs";

const times = (html, part) => words(html).split(part).length - 1;

test("the box is empty when Search redraws, with sample rows and a pasted listing", async (t) => {
  const page = await visit(t);
  await page.press("samples");
  const land = page.byId("land"), seen = [];
  let html = land.innerHTML;
  Object.defineProperty(land, "innerHTML", { get: () => html, set: (next) => { seen.push(page.byId("q").value); html = next; } });
  page.byId("q").value = LISTING;
  await page.fire("submit", { target: page.byId("ask-bar"), preventDefault() {} });
  assert.ok(seen.length, "premise: the page was drawn");
  assert.deepEqual(seen.filter(Boolean), [], "a redraw carries what is in the box into the new box");
});

test("an old Nothing was sent goes when a new request starts", async (t) => {
  const page = await visit(t, { lanes: { askPeer: () => new Promise(() => {}) } });
  await page.press("open", "kreuzberg");
  const ask = async () => {
    page.byId("owner-question").value = "Is there a lift?";
    await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
  };
  await ask();
  await page.click("consent-no");
  await soon();
  assert.match(words(page.shown()), /Nothing was sent/, "premise");
  await ask();
  await page.click("consent-yes");
  await soon();
  assert.match(words(page.shown()), /Stop waiting/, "premise");
  assert.doesNotMatch(words(page.shown()) + page.byId("isle").textContent, /Nothing was sent/);
  await page.press("stop-waiting");
});

test("a question a silent agent was asked stands once, also when it is an offered one", async () => {
  const { ownerView } = await import("../js/ui/views/owner.js");
  const { viewingView } = await import("../js/ui/views/viewing.js");
  const question = "How is the cold rent worked out?";
  const state = open(createState(), "kreuzberg");
  const flat = { ...state.flats.find((f) => f.id === "kreuzberg"), silent: { by: "Lindenhof" }, sentWords: [question] };
  const html = ownerView(flat, state, { questions: () => [{ question, why: "The listing asks a lot." }], list: (entries) => viewingView(state, flat, [], entries) });
  assert.equal(times(html, question), 1);
});

test("the start screen names the flat whose listing it shows", async () => {
  const state = createState();
  const flat = state.flats.find((f) => f.id === "kreuzberg");
  assert.ok(words(startView({ ...state, flying: flat.id })).includes(flat.name));
});

test("a file's row says who read it, in the words of the flat page", async () => {
  const { whoRead } = await import("../js/ui/read_send.js");
  const { readListing } = await import("../js/listing/read/read_listing.js?real"); // not the stand-in of the tests above
  const { fileRow, secondRow } = await import("../js/ui/rows.js");
  const result = { text: "Kaltmiete: 700 €", facts: { rent: 700 }, unsure: {}, streets: [] };
  const failing = (httpStatus) => async () => { throw Object.assign(new Error("no"), { httpStatus }); };
  const onPage = async (httpStatus) => (await readListing(result.text, { model: () => ({ [Symbol.asyncIterator]: () => ({ next: failing(httpStatus) }) }) })).why;
  for (const [ask, says] of [[async () => "{}", "Read by the AI model."], [failing(500), await onPage(500)], [failing(429), await onPage(429)]]) {
    const { second, who } = await whoRead(result, ask);
    assert.equal(who, says);
    const row = fileRow(createState(), "a.pdf", result);
    assert.ok(secondRow(row, row.rows[0].id, result, second, who).rows[0].line.endsWith(says), says);
  }
  assert.equal((await whoRead({ ...result, text: "no figure" }, failing(500))).who, undefined, "nothing was sent, so nothing is said");
});

test("a flat with only a cold rent shows it on the tile, the panel and the capsule", async () => {
  const { cityPanel, figureText } = await import("../js/ui/views/city.js");
  const { capsuleView } = await import("../js/ui/views/capsule.js");
  const flat = addText(createState(), "Gartenstraße 9, 10115 Berlin\nKaltmiete: 700 €").flats.at(-1);
  const cold = "700 € cold";
  assert.equal(figureText(flat, "money"), cold);
  assert.equal(words(cityPanel(flat, "money").match(/<em[\s\S]*?<\/em>/)[0]), cold);
  assert.match(words(capsuleView(flat, null)), /700 € cold charges not known/);
});

const COLD = "700 € cold, charges not known";
const bare = () => addText(createState(), "Gartenstraße 9, 10115 Berlin\nKaltmiete: 700 €").flats.at(-1);

test("a flat with only a cold rent says so in the list and on its page", async () => {
  const { listView } = await import("../js/ui/views/list.js");
  const { flatView } = await import("../js/ui/views/flat.js");
  const flat = bare();
  const state = { ...createState(), flats: [...createState().flats, flat] };
  assert.ok(words(listView(state)).replace(/\s+/g, " ").includes("700 € cold, charges not known"));
  assert.ok(words(flatView(open(state, flat.id))).includes(COLD));
});

const two = async (first, second, extra, own = [{}, {}]) => {
  const { standView } = await import("../js/ui/views/stand.js");
  const [a, b] = createState().flats.filter((f) => f.name !== "Karlshorst");
  const flats = [{ ...a, ...own[0], facts: { ...a.facts, ...first } }, { ...b, ...own[1], facts: { ...b.facts, ...second } }];
  return { html: standView({ ...createState(), flats, ...extra }), a, b };
};

test("the sun of one flat with two cases reads in rising order", async () => {
  const { html } = await two({ sun_h: { range: [4, 8] } }, { sun_h: { value: 1 } }, { chose: true, wants: { sun: 1 } });
  assert.match(words(html), /between 4 h and 8 h/);
});

test("the table says a cold rent alone as what it is", async () => {
  const flat = bare();
  const { standView } = await import("../js/ui/views/stand.js");
  const html = standView({ ...createState(), flats: [createState().flats[0], flat], chose: true, wants: { cost: 1 }, limit: null });
  assert.ok(words(html).includes(COLD));
});

test("one flat alone within the rent limit is named, and the one over it once", async () => {
  const { html, a, b } = await two({}, {}, { limit: 1000 }, [{ rent: 900 }, { rent: 1900 }]);
  const said = words(html);
  assert.ok(said.includes(`Only ${a.name} is within your rent limit`), said);
  assert.doesNotMatch(said, /About the same/);
  assert.match(said, new RegExp(`Rent limit 1\\D?000 €\\. Over it: ${b.name}\\.`));
});

test("a plan without one room name counts spaces", async () => {
  const { capsuleView } = await import("../js/ui/views/capsule.js");
  assert.match(words(capsuleView(bare(), "rooms", { rooms: [{}, {}] })), /2 spaces/);
  assert.match(words(capsuleView(bare(), "rooms", { rooms: [{ name: "Zimmer" }] })), /1 room/);
});
