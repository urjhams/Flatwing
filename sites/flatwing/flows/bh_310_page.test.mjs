// Waiting tests of the running page (BH-310 to BH-315): the page calls the six functions by itself. API: _preview-keep/phase/api.md.
// The lanes' modules and the other sites are stand-ins (visit of bh_26_page.mjs). Invented answers: no model, no network.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, addText, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, buttons, LISTING, visit, words } from "./bh_26_page.mjs";

const DAY = "2026-12-31";
const RULE = "Ask us before you bring a dog.";
const OWNER_ANSWER = { ref: "WS-101", known: true, answer: "yes", rule: RULE, by: "Lindenhof Homes", as_of: DAY };
const PAPER = "Passport or ID card";
const GUIDE_ANSWER = { ok: true, applies: true, deadline: { text: "Within 14 days." }, documents: [{ en: PAPER }], sources: [{ title: "service.berlin.de", url: "https://service.berlin.de/anmeldung" }], checked: DAY };
const CLAIM = { quote: "Wohnfläche: 60 m²", kind: "size", place: "flat" };
const DIFFERS = { result: "differs", source: "an invented plan source", date: null };

/** The reader that gives these claims one by one, and writes down what it was called with. */
const reader = (claims, calls) => async (text, options) => {
  calls.push([text, options]);
  for (const claim of claims) options.onClaim?.(claim);
  return { claims, by: "model" };
};
const checker = (calls, more = DIFFERS) => async (claims, data) => (calls.push([claims, data]), claims.map((claim) => ({ ...claim, ...more })));
/** The other sites: every call is written down with the domain of the directory's line. */
const sites = (calls, answer = (line) => (line.kind === "guide" ? GUIDE_ANSWER : OWNER_ANSWER)) => async (line, name, args) => (calls.push({ ...args, domain: line.domain }), answer(line));
/** The calls that carry a question, a claim or the visitor's choices: what a consent card stands in front of. */
const sent = (calls) => calls.filter((c) => "question" in c || "claim" in c || "group" in c);
/** The directory's lines, for a view that is called without the running page. */
const listSites = () => (directory.lines ??= readDirectory(JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"))).lines);
const seeFlat = (page) => page.click("see-flat");

test("BH-310 Read the listing starts by itself at Search, and the page calls lane read, lane check and lane world", async (t) => {
  const read = [], checked = [], stops = [];
  const page = await visit(t, { lanes: { readListing: reader([CLAIM], read), checkClaims: checker(checked), createClaimStops: () => ({ add: (claim) => stops.push(claim), tap() {}, tick() {}, camera: () => null, labels: () => [] }) } });
  await page.search(LISTING);
  assert.equal(read.length, 1, "once, with no further press");
  assert.equal(read[0][0].trim(), LISTING);
  assert.equal(typeof read[0][1].onClaim, "function");
  const given = checked.find(([claims]) => claims.some((c) => c.quote === CLAIM.quote));
  assert.ok(given, "the claim is checked");
  assert.ok(given[1].wishes, "with the wishes");
  assert.equal(typeof given[1].mayAsk, "function", "and mayAsk");
  assert.ok(stops.some((c) => c.quote === CLAIM.quote), "the claim goes to the claim stops");
  const shows = () => [CLAIM.quote, DIFFERS.result, DIFFERS.source].forEach((part) => assert.ok(words(page.all()).includes(part), part));
  shows();
  await seeFlat(page);
  assert.ok(words(page.byId("pages").innerHTML).includes(CLAIM.quote), "on the flat's page");
  shows();
  assert.equal(action(page.all(), "read-listing").length, 0, "no button starts a reading");
});

test("BH-311 a flat whose owner has an agent has the field Ask the owner, and the question goes out after Send it", async (t) => {
  listSites();
  const form = (id) => flatView(open(createState(), id)).match(/<form[^>]*id="ask-owner"[\s\S]*?<\/form>/)?.[0];
  const html = form("kreuzberg");
  assert.ok(html, "the form of WS-101");
  assert.match(html, /id="owner-question"/);
  assert.match(words(html) + html, /Ask the owner/);
  assert.ok(buttons(html).some((b) => b.text === "Ask"));
  assert.equal(form("marzahn"), undefined, "none for the flat of Ms Weber");

  const calls = [];
  const page = await visit(t, { lanes: { askPeer: sites(calls) } });
  await page.press("open", "kreuzberg");
  const question = "I have a dog, do they accept it?";
  page.byId("owner-question").value = question;
  await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
  assert.deepEqual(sent(calls), [], "nothing is sent before the yes");
  assert.deepEqual(["consent-yes", "consent-no"].map((name) => action(page.all(), name).length > 0), [true, true], "the card shows");
  await page.click("consent-yes");
  assert.deepEqual(sent(calls), [{ domain: "lindenhof.example", ref: "WS-101", question }]);
  assert.ok(words(page.all()).includes(RULE), "the answer's rule");
});

test("BH-312 Clear this up calls lane check's evidence and whichFits, and the owner only after Send it", async (t) => {
  const calls = [], asked = [], fits = [];
  const claim = { quote: "Gas-Etagenheizung", kind: "heating", place: "building" };
  const data = "The city's register has district heating for this building.";
  const evidenceOf = (c) => ({ quote: c.quote, kind: c.kind, data, source: c.source, date: c.date });
  const statement = { ref: "WS-101", known: true, statement: "The house has district heating.", kind: "heating", by: "Lindenhof Homes", as_of: DAY };
  const page = await visit(t, { lanes: {
    readListing: reader([claim], []),
    checkClaims: checker([]),
    evidence: (c) => (asked.push(c), evidenceOf(c)),
    whichFits: (...args) => (fits.push(args), "the owner"),
    askPeer: sites(calls, () => statement),
  } });
  await page.press("samples");
  await page.search();
  await seeFlat(page);
  assert.equal(action(page.byId("pages").innerHTML, "clear-up").length, 1, "one button at the claim");
  await page.click("clear-up");
  assert.ok(asked.some((c) => c.quote === claim.quote), "evidence gets the claim");
  assert.ok(action(page.all(), "consent-yes").length, "the card shows");
  assert.deepEqual(sent(calls), [], "the owner is not called");
  await page.click("consent-yes");
  const [got, ...rest] = sent(calls);
  assert.equal(rest.length, 0);
  const { domain, ...request } = got;
  assert.equal(domain, "lindenhof.example");
  assert.deepEqual(request, { ref: "WS-101", claim: evidenceOf({ ...claim, ...DIFFERS }) });
  assert.ok(fits.length, "whichFits is called");
  assert.match(page.all(), /data-statements/);
});

const ASKS = `${LISTING}\nBitte schicken Sie eine Kopie Ihres Ausweises.`;
const EARLY_QUOTE = "Bitte schicken Sie eine Kopie Ihres Ausweises";
const EARLY = { noPraise: true, note: "This is guidance by the data protection authorities, not legal advice.", lines: [{ thing: "id copy", quote: EARLY_QUOTE, answer: "not yet", from: "chosen", file: "invented_table.pdf", page: 3, says: "Not yet." }] };

test("BH-313 Too early to ask appears by itself for a listing and for a pasted reply", async (t) => {
  const early = [], checked = [];
  const page = await visit(t, { lanes: {
    readListing: reader([{ quote: EARLY_QUOTE, kind: "asks for", place: "about you" }], []),
    checkClaims: checker(checked, { result: "too early" }),
    tooEarly: async (...args) => (early.push(args), EARLY),
  } });
  await page.search(ASKS);
  assert.equal(early.length, 1, "once for the listing");
  assert.match(early[0][0], /Kopie Ihres Ausweises/);
  assert.equal(typeof early[0][1].model, "function");
  await seeFlat(page);
  const flat = words(page.byId("pages").innerHTML);
  assert.ok(flat.includes("Too early to ask") && flat.includes(EARLY_QUOTE));
  assert.ok(checked.some(([, data]) => data.things?.[EARLY_QUOTE] === "id copy"), "lane check gets the thing of the quote");

  await page.press("ask", "pets");
  page.byId("reply").value = "Guten Tag, schicken Sie uns bitte zuerst eine Kopie Ihres Ausweises.";
  await page.press("read");
  assert.equal(early.length, 2, "once for the pasted reply, with no other press");
  assert.match(early[1][0], /zuerst eine Kopie/);
});

test("BH-313 a listing that asks for nothing shows no Too early to ask and no place for it", async (t) => {
  const early = [];
  const page = await visit(t, { lanes: { readListing: reader([CLAIM], []), tooEarly: async (...args) => (early.push(args), null) } });
  await page.search(LISTING);
  assert.equal(early.length, 1);
  await seeFlat(page);
  assert.doesNotMatch(page.all(), /Too early to ask|data-early/);
});

test("BH-314 the button Can I register here? asks through canRegister after two yeses", async (t) => {
  listSites();
  const view = (id) => flatView(open(createState(), id));
  const html = view("kreuzberg");
  assert.deepEqual(action(html, "register-here").map((b) => b.text), ["Can I register here?"]);
  assert.match(html, /id="group"/);
  assert.match(html, /id="activity"/);
  assert.equal(action(view("marzahn"), "register-here").length, 0, "none for a flat whose owner has no agent");

  const calls = [], registered = [];
  const page = await visit(t, { lanes: {
    askPeer: sites(calls),
    // As BH-227: the owner first, then Ankommen, each through the function it is handed.
    canRegister: async (input, { askOwner, askGuide }) => {
      registered.push(input);
      const owner = await askOwner({ ref: input.ref, question: "Do you sign the Wohnungsgeberbestätigung?" });
      return { owner, guide: await askGuide({ group: input.group, activity: input.activity }) };
    },
  } });
  await page.press("open", "kreuzberg");
  page.byId("group").value = "non_eu";
  page.byId("activity").value = "student";
  await page.click("register-here");
  assert.ok(action(page.all(), "consent-yes").length, "the first card shows");
  assert.deepEqual(sent(calls), [], "no site is called");
  await page.click("consent-yes");
  await page.click("consent-yes");
  assert.deepEqual(registered, [{ ref: "WS-101", group: "non_eu", activity: "student" }]);
  assert.ok(words(page.all()).includes(RULE), "the owner's rule");
  assert.ok(words(page.all()).includes(PAPER), "Ankommen's paper");
});

test("BH-315 the button Is this rent normal? calls rentMarks and asks no site", async (t) => {
  const button = (state) => action(flatView(state), "rent-normal").map((b) => b.text);
  assert.deepEqual(button(open(createState(), "kreuzberg")), ["Is this rent normal?"]);
  const added = addText(createState(), "Helle Wohnung\nKarl-Marx-Allee 90\n10243 Berlin\nWohnfläche: 60 m²\nZimmer: 2");
  assert.deepEqual(button(open(added, "added-1")), [], "none without an asked rent");

  const marked = [];
  const marks = { bar: { eur_month: 1080 }, marks: [{ name: "official range", known: true, from: 700, to: 900, source: "invented official table", date: "2026-05-01", position: "above" }, { name: "GUTHMANN asking rents", known: false, why: "GUTHMANN was not asked." }] };
  const page = await visit(t, { lanes: { rentMarks: (...args) => (marked.push(args), marks) } });
  await page.press("open", "kreuzberg");
  const before = page.fetched.length;
  await page.click("rent-normal");
  assert.equal(marked.length, 1);
  assert.equal(typeof marked[0][0], "object");
  assert.ok(marked[0][0], "the rent check's result");
  assert.equal(marked[0][1], null, "no asking rents without the yes");
  assert.match(page.all(), /data-bar/);
  assert.match(words(page.all()), /not known/i);
  assert.equal(page.fetched.length, before, "the press asks no site");
});
