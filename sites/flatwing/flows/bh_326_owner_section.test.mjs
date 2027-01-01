// BH-326 and BH-327: one section "Only the owner knows", and "See it" as its last step.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
// built in part 2 and holding: these cases run without the waiting list while BH-326 waits for the marks and the tiles of part 3
import { test as built } from "node:test";
import { readFileSync } from "node:fs";
import { addText, createState, open, openFit, partnerSaid } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { fitView } from "../js/ui/views/fit.js";
import { settle } from "../js/settle.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, buttons, visit, words } from "./bh_26_page.mjs";
import { byId, element, items } from "./owner_page.mjs";

const LINES = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const listSites = () => (directory.lines ??= readDirectory(LINES).lines);
const flat = (id, state = createState()) => open(state, id);
const settled = (state, id, fact, value, source, by, date = "2026-12-23") => settle(state, { flat: id, fact, value, source, by, date });
const address = () => open(addText(createState(), "Turmstraße 21, 10559 Berlin"), "added-1");
const three = [
  { question: "Is there a lift?", why: "The listing names a high floor." },
  { question: "Are dogs allowed?", why: "The listing says nothing about pets." },
  { question: "What does the heating cost?", why: "The listing names the heating." },
];
const GENUINE = { question: "Really on offer?", why: "A listing cannot show this about itself.", fact: "genuine" };
const section = (state, questions) => byId(flatView(state, questions && { questions: () => questions }), "owner-knows");
const button = (html, id) => (html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).find((b) => new RegExp(`data-id="${id}"`).test(b.slice(0, b.indexOf(">")))) ?? "";
const tag = (html) => html.slice(0, html.indexOf(">"));
const inside = (html, name) => words(element(html, new RegExp(`<${name}\\b`)));

test("BH-326 one section Only the owner knows holds its parts in his order", () => {
  listSites();
  const html = section(settled(flat("kreuzberg"), "kreuzberg", "side", "yard", "site", "Lindenhof Homes", "2026-12-30"), three);
  const order = [/<h3\b/, /id="owner-said"/, /id="offered"/, /id="ask-owner"/, /id="register-here"/, /id="viewing-check"/, /id="reply"/, /class="card-code"/, /id="see-it"/].map((part) => html.search(part));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `in order: ${order}`);
  assert.match(inside(html, "h3"), /Only the owner knows/);
  assert.doesNotMatch(tag(element(html, /<details\b[^>]*class="card-code"/)), /\sopen\b/);
  const said = items(byId(html, "owner-said"));
  assert.equal(said.length, 1);
  for (const part of ["Yard side", "Lindenhof Homes", "30 Dec"]) assert.ok(words(said[0]).includes(part), part);
  const list = words(byId(html, "viewing-check"));
  for (const q of [...three.map((o) => o.question), "Bedroom side"]) assert.ok(!list.includes(q), q);
  assert.doesNotMatch(section(flat("kreuzberg"), three), /id="owner-said"/);
  assert.doesNotMatch(section(flat("kreuzberg"), []), /id="offered"/);
  assert.doesNotMatch(section(flat("marzahn"), three), /id="ask-owner"|id="see-it"/);
  // picture 04: answered lines with a check, open ones with an empty ring, one line why
  const marks = (li, kind) => li.match(new RegExp(`<i\\b[^>]*class="mark ${kind}"`, "g"))?.length ?? 0;
  assert.equal(marks(said[0], "check"), 1);
  for (const li of items(byId(html, "offered"))) {
    assert.equal(marks(li, "ring"), 1, words(li));
    assert.equal(three.filter((o) => words(li).includes(o.why)).length, 1, words(li));
  }
  for (const li of items(byId(html, "viewing-check"))) assert.equal(marks(li, "ring"), 1, words(li));
});

test("BH-326 the row of five buttons and the line Solid buttons show are gone, and the nine buttons stay", () => {
  listSites();
  for (const state of [flat("kreuzberg"), flat("marzahn"), address()]) {
    const text = words(flatView(state));
    for (const gone of ["What only the owner knows", "Solid buttons show", "Dashed ones"]) assert.ok(!text.includes(gone), gone);
    assert.equal(text.split("Only the owner knows").length, 2, "once");
  }
  for (const id of ["kreuzberg", "marzahn"]) {
    const html = flatView(flat(id));
    const part = byId(html, "owner-knows");
    for (const b of buttons(part)) assert.ok(!/class="[^"]*\bq\b/.test(b.attrs) || /data-id="genuine"/.test(b.attrs), b.text);
    for (const em of part.match(/<em\b[^>]*>[\s\S]*?<\/em>/g) ?? []) assert.ok(!["ask owner", "by message", "Frau Weber"].includes(words(em)), words(em));
    for (const b of part.match(/<b\b[^>]*>[\s\S]*?<\/b>/g) ?? []) assert.ok(!["Bedroom side", "Pets allowed?", "See it", "Heating works?"].includes(words(b)), words(b));
    const before = buttons(html.slice(0, html.indexOf(part)));
    // nine tiles (BH-084): each button holds its name and its value
    for (const name of ["Cost", "Night noise", "Sun", "Rooms", "Way", "Safety", "Groceries", "Kitas", "Park"]) {
      const found = before.find((b) => b.attrs.includes('data-action="panel"') && b.text.startsWith(`${name} `));
      assert.ok(found, name);
      assert.doesNotMatch(found.attrs, /class="[^"]*\bq\b/);
    }
    const order = [html.indexOf(part), html.indexOf("Remove this flat"), html.indexOf("Samples", html.indexOf("Remove this flat"))];
    assert.ok(part && order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `${id}: ${order}`);
  }
  const named = open(addText(createState(), "Helle Wohnung\nKarl-Marx-Allee 90\n10243 Berlin\nKaltmiete: 700 €\nAnbieter: <b>Max</b>, privat, Wohnung 12"), "added-1");
  assert.ok(section(named), "the section");
  assert.doesNotMatch(section(named), /<b>Max/);
});

built("BH-326 what is already answered is one line with who said it and the day", () => {
  listSites();
  const cases = [
    ["side", "yard", "message", "Ms Weber", "Yard side"],
    ["pets", "yes", "message", "Ms Weber", "Pets: yes"],
    ["heating", "yes", "site", "Sample Heat Company", "Heating: yes"],
    ["genuine", "yes", "site", "Sample Property Manager", "On offer"],
    ["pets", "no", "message", "Ms Weber", "Pets: no"],
  ];
  for (const [fact, value, source, by, answer] of cases) {
    const html = section(settled(flat("marzahn"), "marzahn", fact, value, source, by));
    const found = (byId(html, "owner-said").match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []);
    assert.equal(found.length, 1, answer);
    assert.match(tag(found[0]), /class="[^"]*\btile\b[^"]*\ba\b/);
    assert.doesNotMatch(tag(found[0]), /class="[^"]*\bq\b/);
    assert.match(tag(found[0]), new RegExp(`data-id="${fact}"`));
    assert.equal(inside(found[0], "b"), answer);
    for (const part of [by, "23 Dec"]) assert.ok(inside(found[0], "em").includes(part), part);
    if (value === "no") assert.match(tag(found[0]), /\brefused\b/);
    assert.ok(!button(byId(html, "viewing-check"), fact), answer);
  }
  const claim = section(settled(flat("marzahn"), "marzahn", "genuine", "yes", "message", "Ms Weber"));
  assert.ok(!byId(claim, "owner-said"));
  assert.match(tag(button(claim, "genuine")), /class="[^"]*\bq\b/);
  assert.ok(inside(button(claim, "genuine"), "em").includes("A claim, not proof"));
});

built("BH-326 Really on offer? opens the page's own check, with the card of F in it", () => {
  listSites();
  const warned = flat("karlshorst");
  const offered = (state, list) => items(byId(section(state, list), "offered"));
  const first = offered(warned, [GENUINE, ...three.slice(0, 2)])[0] ?? "";
  const tile = button(first, "genuine");
  assert.match(tag(tile), /data-action="offer"/);
  for (const name of ["tile", "q", "bad"]) assert.match(tag(tile), new RegExp(`class="[^"]*\\b${name}\\b`), name);
  assert.equal(inside(tile, "b"), "Really on offer?");
  assert.equal(inside(tile, "em"), "Doesn't fit. 3 odd things");
  assert.match(words(/aria-label="([^"]*)"/.exec(tag(tile))[1]), /Don't pay and don't send your ID/);

  const panel = fitView(openFit(warned));
  const signs = panel.search(/class="stop"/), fit = panel.search(/class="fit"/), exact = panel.search(/class="exact"/);
  assert.ok(signs >= 0 && fit > signs && exact > fit, `${[signs, fit, exact]}`);
  assert.match(words(panel.slice(fit).match(/<li\b[\s\S]*?<\/li>/)?.[0] ?? ""), /floors/);
  assert.deepEqual([action(panel, "consent-yes"), action(panel, "consent-no")].map((found) => found.map((b) => b.text)), [["Send it"], ["Do not send"]]);
  assert.ok(!buttons(panel).some((b) => b.text === "Ask the owner"));

  const marzahn = flat("marzahn");
  const entry = items(byId(section(marzahn, [GENUINE]), "viewing-check")).find((li) => words(li).includes("Really on offer?")) ?? "";
  assert.match(tag(button(entry, "genuine")), /data-action="offer"/);
  assert.doesNotMatch(fitView(openFit(marzahn)), /data-action="consent-yes"/);

  const last = offered(flat("kreuzberg"), [...three.slice(0, 2), GENUINE]).at(-1) ?? "";
  assert.ok(button(last, "genuine"));
  assert.doesNotMatch(tag(button(last, "genuine")), /\bbad\b/);
  assert.equal(inside(button(last, "genuine"), "em"), GENUINE.why);
});

built("BH-326 a flat with only an address keeps its five buttons and has no line under them", async (t) => {
  listSites();
  const html = flatView(address());
  assert.equal(buttons(byId(html, "owner-knows")).filter((b) => b.text.endsWith("needs the listing")).length, 5);
  assert.doesNotMatch(html, /id="offered"|id="ask-owner"|id="see-it"/);
  const owner = byId(html, "owner-knows");
  assert.match(owner, /id="register-here"/);
  const entry = byId(owner, "register-here");
  for (const part of ["Will the owner sign the Wohnungsgeberbestätigung? You need it to register.", "not asked yet"]) assert.ok(words(entry).includes(part), part);
  assert.equal(action(entry, "register-papers").length, 1);
  assert.equal(action(entry, "register-owner").length, 0);
  assert.doesNotMatch(words(html), /Solid buttons show|Dashed ones need the owner/);
  // The stand-in register answers with the house, so the address is taken (lead's ruling, pull request 99).
  const page = await visit(t, { features: [{ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } }] });
  await page.addListing("Turmstraße 21, 10559 Berlin");
  await page.press("open", "added-1");
  await page.press("ask", "pets");
  for (const part of ["I have no data on this for this flat.", "Add the listing text"]) assert.ok(words(page.byId("pages").innerHTML).includes(part), part);
});

test("BH-327 See it is the last step and opens the owner's own window", async (t) => {
  listSites();
  const html = section(flat("kreuzberg"), three);
  const link = element(html, /<a\b[^>]*id="see-it"/);
  assert.equal(words(link), "See it");
  const href = `${new URL(LINES.find((l) => l.kind === "landlord").page).origin}/?flat=WS-101`;
  assert.equal(href, "https://lindenhof-2zx.pages.dev/?flat=WS-101");
  for (const attr of [`href="${href}"`, 'target="_blank"', 'rel="noopener"']) assert.ok(tag(link).includes(attr), attr);
  const after = html.slice(html.indexOf(link) + link.length);
  assert.ok(words(after).includes("Lindenhof Homes' own window") && words(after).includes("Flatwing does not see what you type there."));
  assert.doesNotMatch(after, /<(a|button|input|textarea|details|section|ol|ul)\b/, "only its line follows");

  const page = await visit(t, { lanes: {} });
  const before = page.fetched.length;
  await page.press("open", "kreuzberg");
  assert.match(page.byId("pages").innerHTML, /id="see-it"/);
  const anchor = { dataset: {}, id: "see-it", href, closest: (s) => (s === "a" || s === "#see-it" ? anchor : null) };
  await page.fire("click", { target: anchor });
  assert.ok(!page.fetched.slice(before).some((url) => url.includes("lindenhof")), "no request, shown or clicked");

  const gone = flat("karlshorst", partnerSaid(createState(), "genuine", [], [{ flat: "karlshorst", name: "Lindenhof Homes", onList: true, knows: false, date: "2026-12-22" }]));
  for (const state of [gone, flat("marzahn"), address()]) assert.doesNotMatch(flatView(state), /id="see-it"/);
  const marzahn = flatView(flat("marzahn"));
  assert.ok(words(byId(marzahn, "viewing-check")).includes("When can I see it?"));
  assert.ok(!items(marzahn).some((li) => words(li) === "See it"));
});
