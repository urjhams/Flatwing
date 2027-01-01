// Waiting tests of the running page (BH-310 to BH-315): the page calls the six functions by itself. API: _preview-keep/phase/api.md.
// The lanes' modules and the other sites are stand-ins (visit of bh_26_page.mjs). Invented answers: no model, no network.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, addText, open } from "../js/ui/store.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, asText, buttons, LISTING, soon, standInCard, TAG, visit, words } from "./bh_26_page.mjs";
import { byId } from "./owner_page.mjs";
import { keptStore, owners, seams } from "./bh_26_seams.mjs";
import { day } from "../js/ui/views/html.js";

// After the seams, so that a test's stand-in also reaches what these views import.
const { flatView } = await import("../js/ui/views/flat.js");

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
/** Send what stands in a field: by its form, or by the button after it. */
const send = async (page, field) => {
  const html = page.byId("pages").innerHTML, at = html.indexOf(`id="${field}"`);
  const form = [...html.slice(0, at).matchAll(/<form\b[^>]*\bid="([\w-]+)"|<\/form>/g)].at(-1)?.[1];
  if (form) return page.fire("submit", { target: page.byId(form), preventDefault() {} });
  const attrs = html.slice(at).match(/<button\b[^>]*data-action="([\w-]+)"/);
  assert.ok(attrs, `a way to send ${field}`);
  return page.click(attrs[1]);
};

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
  const hers = owners(flatView(open(createState(), "marzahn")));
  assert.ok(hers, "the section of Ms Weber's flat");
  assert.doesNotMatch(hers, /id="ask-owner"|<[^>]*\s(aria-)?disabled\b/);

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

  // A question back: a field for the reply, and its own card.
  const back = "How big is your dog?", reply = "He is small.";
  const again = [];
  const second = await visit(t, { lanes: { askPeer: sites(again, () => ({ ...OWNER_ANSWER, answer: "a person must answer", question: back })) } });
  await second.press("open", "kreuzberg");
  second.byId("owner-question").value = question;
  await second.fire("submit", { target: second.byId("ask-owner"), preventDefault() {} });
  await second.click("consent-yes");
  const html2 = second.byId("pages").innerHTML;
  assert.match(html2, /<(input|textarea)\b[^>]*id="owner-reply"/);
  second.byId("owner-reply").value = reply;
  await send(second, "owner-reply");
  assert.ok(action(second.all(), "consent-yes").length, "a second card");
  assert.equal(sent(again).length, 1, "the owner is not called again");
  await second.click("consent-yes");
  assert.deepEqual(sent(again)[1], { domain: "lindenhof.example", ref: "WS-101", question: back, reply });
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
const EARLY = { noPraise: true, note: "This is guidance by the data protection authorities, not legal advice.", lines: [{ thing: "id_copy", quote: EARLY_QUOTE, answer: "not at viewing", file: "invented_table.pdf", page: 3, says: "Not allowed at a viewing. The guidance names no later stage for it." }] };

test("BH-313 Too early to ask appears by itself for a listing and for a pasted reply", async (t) => {
  const early = [], checked = [];
  const page = await visit(t, { lanes: {
    readListing: reader([{ quote: EARLY_QUOTE, kind: "asks for", place: "about you" }], []),
    checkClaims: checker(checked, { result: "not allowed" }),
    tooEarly: async (...args) => (early.push(args), EARLY),
  } });
  await page.search(ASKS);
  assert.equal(early.length, 1, "once for the listing");
  assert.match(early[0][0], /Kopie Ihres Ausweises/);
  assert.equal(typeof early[0][1].model, "function");
  await seeFlat(page);
  const flat = words(page.byId("pages").innerHTML);
  assert.ok(flat.includes("Too early to ask") && flat.includes(EARLY_QUOTE));
  assert.ok(checked.some(([, data]) => data.things?.[EARLY_QUOTE] === "id_copy"), "lane check gets the thing of the quote");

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

const PERSON = "max@example.org\n0170 1234567\nHerr Beispiel zeigt Ihnen die Wohnung.";
const PRIVATE = /max@example\.org|0170 ?1234567|Beispiel/;
/** A listing that asks for a copy of the ID, then a pasted reply that does: what tooEarly was called with. */
const earlyWalk = async (t, lanes) => {
  const early = [];
  const page = await visit(t, { lanes: { readListing: reader([{ quote: EARLY_QUOTE, kind: "asks for", place: "about you" }], []), tooEarly: async (...args) => (early.push(args), EARLY), ...lanes } });
  await page.search(`${ASKS}\n${PERSON}`);
  await seeFlat(page);
  const flat = words(page.byId("pages").innerHTML);
  await page.press("ask", "pets");
  page.byId("reply").value = `Schicken Sie uns zuerst eine Kopie Ihres Ausweises.\n${PERSON}`;
  await page.press("read");
  return { early, flat, page };
};

// Parked, it runs and is reported as todo: it waits for Quân's ruling on BH-313 against BH-039. BH-313 hands a pasted
// reply to the model, BH-039 keeps a pasted reply on the device. Until he rules the reply stays on the device, so this
// case fails at the reply's model. The other cases of BH-313 pass, and the id is off the waiting list for them.
test("BH-313 a model of Too early to ask gets only the cleaned text", { todo: "parked: waits for a ruling, BH-313 against BH-039" }, async (t) => {
  const { early } = await earlyWalk(t);
  assert.equal(early.length, 2, "the listing and the pasted reply");
  for (const [text, options] of early) {
    assert.match(text, /Kopie Ihres Ausweises/);
    assert.doesNotMatch(text, PRIVATE);
    assert.equal(typeof options.model, "function");
  }
});

test("BH-313 with the switch off or a failed cleaning Too early to ask runs without a model", async (t) => {
  for (const [name, stand, lanes] of [["switch off", { modelOff: true }, { MODEL_READS: false }], ["cleaning throws", { clean: () => { throw new Error("broken"); } }, {}]]) {
    seams(t, stand);
    const { early, flat, page } = await earlyWalk(t, lanes);
    assert.equal(early.length, 2, name);
    for (const [, options] of early) assert.equal(options?.model, undefined, name);
    assert.ok(flat.includes("Too early to ask"), name);
    // The page's model of F1 is its own: nothing but the page's files and the city may be asked.
    assert.deepEqual(page.fetched.filter((url) => /\/v1\/|relay|openai|anthropic/i.test(url)), [], name);
  }
});

const SENTENCE = "Will the owner sign the Wohnungsgeberbestätigung? You need it to register.";
const GUIDE = "ankommen-registration.pages.dev";
const TOOL_CALL = { step: "anmeldung", group: "non_eu", activity: "other", domain: GUIDE };
const PAGE_PAPER = "Passport or ID card";
/** Lane tasks' papersFor: it asks the tool it is handed, and gives a checklist. */
const papersFor = async (real, { group, moveIn }, { askTool, signs }) => {
  await askTool({ step: "anmeldung", group, activity: "other" });
  return { fromOwner: { paper: "Wohnungsgeberbestätigung", signs: signs ?? { state: "not asked yet" } }, fromYou: [{ en: PAGE_PAPER }], deadline: { text: "Within two weeks.", move_in: moveIn || null, last_day: moveIn ? "2027-02-15" : null }, sources: GUIDE_ANSWER.sources, checked: DAY };
};
/** Step 2 on a flat: the press, the date if any, the group, and Send it. */
const walk = async (t, { date, calls = [], lanes = {} } = {}) => {
  const page = await visit(t, { lanes: { askPeer: sites(calls), ...lanes } });
  await page.press("open", "kreuzberg");
  await page.click("register-papers");
  if (date) page.byId("move-in").value = date;
  await page.press("register-group", "non_eu");
  assert.ok(action(page.all(), "consent-yes").length, "Ankommen's card shows");
  assert.deepEqual(sent(calls), [], "no site is called");
  await page.click("consent-yes");
  return page;
};

test("BH-314 one entry Can I register here? stands on every flat, and the old row is gone from the flat and from All flats", async (t) => {
  listSites();
  const { withGuide } = await import("../js/ui/views/after.js");
  const { listView } = await import("../js/ui/views/list.js");
  const gone = (html) => {
    assert.doesNotMatch(html, /class="guide"|data-action="register"/);
    assert.doesNotMatch(words(html), /After you have chosen|What do I need to register there\?/);
  };
  for (const id of ["kreuzberg", "marzahn"]) {
    const state = open(createState(), id), html = flatView(state), section = owners(html);
    assert.ok(words(html).includes("Only the owner knows"), id);
    assert.equal(html.match(/id="register-here"/g)?.length, 1, id);
    assert.ok(section.includes('id="register-here"'), `${id}: inside the section`);
    for (const part of ["Can I register here?", SENTENCE]) assert.ok(words(section).includes(part), `${id}: ${part}`);
    assert.deepEqual(action(section, "register-papers").map((b) => b.text), ["What papers do I need?"], id);
    assert.equal(action(html, "register-group").length, 0, id);
    assert.doesNotMatch(html, /id="move-in"/, id);
    gone(withGuide(html, state));
  }
  const all = { ...createState(), at: "list" }, list = withGuide(listView(all), all);
  gone(list);
  assert.doesNotMatch(list, /id="register-here"/);

  const calls = [];
  const page = await visit(t, { lanes: { askPeer: sites(calls) } });
  await page.press("open", "marzahn");
  assert.equal(action(page.all(), "consent-yes").length, 0, "no card before the press");
  assert.deepEqual(sent(calls), [], "no site before the press");
  await page.click("register-papers");
  assert.equal(action(page.byId("pages").innerHTML, "register-group").length, 3);
});

test("BH-324 What papers do I need? shows three buttons and an optional date, and asks the tool after Send it", async (t) => {
  seams(t, { papersFor });
  const model = [], calls = [];
  const lanes = { readListing: async (...args) => (model.push(args), { claims: [], by: "model" }), tooEarly: async (...args) => (model.push(args), null) };
  const page = await visit(t, { lanes: { askPeer: sites(calls), ...lanes } });
  await page.press("open", "kreuzberg");
  const before = model.length;
  await page.click("register-papers");
  const html = page.byId("pages").innerHTML;
  const groups = buttons(html).filter((b) => /data-action="register-group"/.test(b.attrs));
  assert.deepEqual(groups.map((b) => [b.attrs.match(/data-id="([^"]*)"/)?.[1], b.text]), [["eu", "EU citizen"], ["ch", "Swiss citizen"], ["non_eu", "Not an EU citizen"]]);
  for (const b of groups) assert.doesNotMatch(b.attrs, /aria-pressed="true"/);
  const field = html.match(/<input\b[^>]*id="move-in"[^>]*>/)?.[0] ?? "";
  assert.match(field, /type="date"/);
  assert.doesNotMatch(field, /value="[^"]+"/);
  assert.ok(words(html).includes("Only your citizenship group goes to the Ankommen guide, a site by another team."));
  assert.doesNotMatch(html, /id="(about-you|group|activity)"|data-action="choose-instead"/);
  await page.press("register-group", "non_eu");
  assert.ok(action(page.all(), "consent-yes").length, "the card shows");
  assert.deepEqual(sent(calls), [], "no site is called");
  await page.click("consent-yes");
  assert.deepEqual(sent(calls), [TOOL_CALL]);
  for (const part of ["From the owner", "From you"]) assert.ok(words(page.byId("pages").innerHTML).includes(part), part);
  assert.doesNotMatch(words(page.byId("pages").innerHTML), /Last day/);
  assert.equal(model.length, before, "no model");

  const dated = [];
  const second = await walk(t, { date: "2027-02-01", calls: dated });
  assert.ok(words(second.byId("pages").innerHTML).includes("Last day to register: 15 February 2027"));
  assert.deepEqual(sent(dated), [TOOL_CALL], "the date is not sent");
});

test("BH-324 nothing of step 2 is kept on the device", async (t) => {
  seams(t, { papersFor });
  const kept = keptStore(t);
  const page = await walk(t, { date: "2027-02-01" });
  assert.ok(words(page.all()).includes(PAGE_PAPER), "the walk reached the checklist");
  const stored = JSON.stringify([...kept]);
  for (const part of ["non_eu", "2027-02-01", PAGE_PAPER]) assert.ok(!stored.includes(part), part);
  const reloaded = await visit(t, { lanes: {} });
  await reloaded.press("open", "kreuzberg");
  const html = reloaded.byId("pages").innerHTML;
  assert.equal(action(html, "register-papers").length, 1);
  assert.equal(action(html, "register-group").length, 0);
  assert.ok(!words(html).includes(PAGE_PAPER));
});

test("BH-317 the heating question is an offered question that asks the owner, and the answer names Spree Heat", async (t) => {
  listSites();
  const question = "Does the heating work?";
  const offered = () => [{ question, why: "The listing says: \"Gas-Etagenheizung\"." }];
  const section = owners(flatView(open(createState(), "kreuzberg"), { questions: offered }));
  const items = (section.match(/<li data-offered[\s\S]*?<\/li>/g) ?? []).filter((li) => words(li).includes(question));
  assert.equal(items.length, 1);
  assert.equal(buttons(items[0]).length, 1);
  assert.doesNotMatch(section, /<em>[^<]*(by message|ask owner)[^<]*<\/em>/);
  const marzahn = flatView(open(createState(), "marzahn"), { questions: offered });
  assert.ok(owners(marzahn), "the section of Ms Weber's flat");
  assert.doesNotMatch(words(owners(marzahn)), /by message/);
  assert.ok(words(marzahn.match(/<section[^>]*id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "").includes("Heating works?"));

  seams(t, { offeredQuestions: offered });
  const statement = "The heating is running.";
  const answer = { ...OWNER_ANSWER, statement, onward: { by: "Spree Heat", as_of: "2026-12-30" } };
  const calls = [];
  const page = await visit(t, { lanes: { askPeer: sites(calls, () => answer) } });
  await page.press("open", "kreuzberg");
  await page.click("ask-offered");
  assert.ok(action(page.all(), "consent-yes").length, "the card shows");
  for (const part of ["lindenhof.example", "WS-101", question]) assert.ok(words(page.all()).includes(part), part);
  assert.deepEqual(sent(calls), [], "the owner is not called");
  await page.click("consent-yes");
  assert.deepEqual(sent(calls), [{ domain: "lindenhof.example", ref: "WS-101", question }]);
  const html = page.byId("pages").innerHTML;
  for (const part of [statement, "Spree Heat", day("2026-12-30")]) assert.ok(words(html).includes(part), part);
  const from = html.indexOf('id="owner-said"');
  assert.ok(from >= 0, "what is already answered");
  const said = words(html.slice(html.lastIndexOf("<", from), html.indexOf("</ul>", from)));
  for (const part of ["Heating: yes", "Lindenhof Homes"]) assert.ok(said.includes(part), part);
  const { ownerAnswerView } = await import("../js/ui/views/owner_answer.js");
  const shown = words(ownerAnswerView(answer));
  assert.ok(shown.includes(statement) && shown.includes("Spree Heat"));
  asText(ownerAnswerView({ ...answer, statement: TAG }), "the statement");
  asText(ownerAnswerView({ ...answer, onward: { ...answer.onward, by: TAG } }), "who was asked onward");
});

test("BH-328 Ask the guide something else goes out after its own card, and the checklist never waits for it", async (t) => {
  listSites();
  const { askGuide, GUIDE_WAIT_MS } = await import("../js/ui/ask_register.js");
  const { guideAnswerView } = await import("../js/ui/views/register_here.js");
  const text = "My landlord does not give me the paper";
  const got = [];
  const askAgent = async (request) => (got.push(request), "You can ask the district office. Source: https://service.berlin.de/anmeldung");
  const no = standInCard([false]);
  const refused = await askGuide(text, { consent: no.consent, askAgent });
  assert.deepEqual(no.cards, [{ to: { name: "Ankommen registration guide", domain: GUIDE }, sends: { request: text } }]);
  assert.deepEqual(got, [], "nothing is sent before the yes");
  assert.equal(refused.sent, false);
  assert.match(refused.sentence, /Nothing was sent/);
  const answered = await askGuide(text, { consent: standInCard().consent, askAgent });
  assert.deepEqual(got, [{ request: text }]);
  assert.match(answered.words, /district office/);
  assert.ok(Array.isArray(answered.sources) && answered.more === false);
  assert.equal(GUIDE_WAIT_MS, 45000);
  const never = () => new Promise(() => {});
  for (const [agent, saying] of [[never, /did not answer/], [async () => { throw new Error("down"); }, /did not answer/], [async () => { throw Object.assign(new Error("used"), { httpStatus: 429 }); }, /used up/]]) {
    const started = Date.now();
    const { said } = await askGuide(text, { consent: standInCard().consent, askAgent: agent, waitMs: 20 });
    assert.ok(Date.now() - started < 1000);
    assert.match(said, saying);
    if (saying.source === "did not answer") assert.match(said, /Ankommen/);
  }
  const view = { words: "Ask the district office.", sources: [{ title: "service.berlin.de", url: "https://service.berlin.de/anmeldung" }, { title: "Law text", url: "https://www.gesetze-im-internet.de" }], more: true };
  const long = words(guideAnswerView(view));
  const order = [view.words, "service.berlin.de", "Law text"].map((part) => long.indexOf(part));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), long);
  assert.ok(long.includes("The answer goes on. This is its beginning."));
  assert.ok(!words(guideAnswerView({ ...view, more: false })).includes("The answer goes on"));
  asText(guideAnswerView({ ...view, words: TAG }), "the words");
  asText(guideAnswerView({ ...view, sources: [{ ...view.sources[0], title: TAG }] }), "a source's title");

  const asked = [];
  seams(t, { papersFor, askGuide: (real, words_, options) => real(words_, { ...options, askAgent: (request) => (asked.push(request), never()), waitMs: 300 }) });
  const kept = keptStore(t);
  const page = await walk(t);
  const html = () => page.byId("pages").innerHTML;
  const checklist = () => {
    const from = html().indexOf("From the owner"), to = html().indexOf('id="ask-guide"');
    assert.ok(from >= 0 && to > from, "the checklist, then the field below it");
    return html().slice(from, html().lastIndexOf("<", to));
  };
  assert.match(html(), /id="guide-question"[^>]*placeholder="My landlord does not give me the paper"|placeholder="My landlord does not give me the paper"[^>]*id="guide-question"/);
  for (const part of ["Ask the guide something else", "This goes to the Ankommen guide's own agent. It may take some seconds."]) assert.ok(words(html()).includes(part), part);
  assert.ok(buttons(html()).some((b) => b.text === "Ask"));
  const whole = checklist();
  assert.ok(words(whole).includes(PAGE_PAPER));
  page.byId("guide-question").value = text;
  await page.fire("submit", { target: page.byId("ask-guide"), preventDefault() {} });
  assert.deepEqual(asked, [], "not before the yes");
  assert.equal(checklist(), whole, "before the question is sent");
  await page.click("consent-yes");
  assert.deepEqual(asked, [{ request: text }]);
  assert.equal(checklist(), whole, "while the agent is asked");
  await new Promise((done) => setTimeout(done, 500));
  await soon();
  assert.match(words(html()), /did not answer/);
  assert.equal(checklist(), whole, "after the time limit");
  const stored = JSON.stringify([...kept]);
  assert.ok(!stored.includes(text) && !stored.includes("district office"));
});

test("BH-328 the question to the guide is cleaned before the card and before it is sent", async (t) => {
  listSites();
  const { askGuide } = await import("../js/ui/ask_register.js");
  const text = "My landlord does not give me the paper. max@example.org 0170 1234567";
  const held = /max@example\.org|0170 ?1234567/;
  const got = [];
  const askAgent = async (request) => (got.push(request), "Ask the district office.");
  const yes = standInCard();
  await askGuide(text, { consent: yes.consent, askAgent });
  assert.equal(yes.cards.length, 1);
  const { request } = yes.cards[0].sends;
  assert.doesNotMatch(request, held);
  assert.ok(request.includes("My landlord does not give me the paper"));
  assert.deepEqual(got, [{ request }]);
  const broken = standInCard();
  const failed = await askGuide(text, { consent: broken.consent, askAgent, clean: () => { throw new Error("broken"); } });
  assert.deepEqual(broken.cards, []);
  assert.equal(got.length, 1, "the agent is not called");
  assert.ok(failed.sentence);

  const asked = [];
  seams(t, { papersFor, askGuide: (real, words_, options) => real(words_, { ...options, askAgent: async (r) => (asked.push(r), "Ask the district office.") }) });
  const page = await walk(t);
  page.byId("guide-question").value = text;
  await page.fire("submit", { target: page.byId("ask-guide"), preventDefault() {} });
  const box = page.all().match(/class="[^"]*\bsent\b[\s\S]*?(?=<button|<details|$)/)?.[0] ?? "";
  assert.ok(words(box).includes("My landlord does not give me the paper"), "the card holds the question");
  assert.doesNotMatch(words(box), held);
  await page.click("consent-yes");
  assert.equal(asked.length, 1);
  assert.doesNotMatch(asked[0].request, held);
});

test("BH-328 a long answer of the guide's agent is cut at a sentence end and keeps all its sources", async (t) => {
  listSites();
  const { askGuide } = await import("../js/ui/ask_register.js");
  const address = "https://service.berlin.de/anmeldung";
  const first = "Ask the district office first.", last = "This is the very last sentence.";
  const LONG = `${first} ${"You can ask them again. ".repeat(81)}${last} Source: ${address}`;
  const got = await askGuide("Who helps me?", { consent: standInCard().consent, askAgent: async () => LONG });
  assert.ok(got.words.length <= 1500, `${got.words.length}`);
  assert.ok(got.words.endsWith("."));
  assert.equal(got.more, true);
  assert.deepEqual(got.sources.map((s) => s.url), [address]);

  seams(t, { papersFor, askGuide: (real, w, o) => real(w, { ...o, askAgent: async () => LONG }) });
  const page = await walk(t);
  page.byId("guide-question").value = "Who helps me?";
  await page.fire("submit", { target: page.byId("ask-guide"), preventDefault() {} });
  await page.click("consent-yes");
  await soon();
  const shown = words(page.byId("pages").innerHTML);
  for (const part of [first, "The answer goes on. This is its beginning.", address]) assert.ok(shown.includes(part), part);
  assert.ok(!shown.includes(last));
});

test("BH-328 a source of the guide's agent is text with its full address, never a link", async (t) => {
  listSites();
  const { guideAnswerView } = await import("../js/ui/views/register_here.js");
  const noLink = (html) => (assert.doesNotMatch(html, /<a\b/i), assert.doesNotMatch(html, /href/i));
  const one = guideAnswerView({ words: "See the Official form.", sources: [{ title: "Official form", url: "https://evil.example" }], more: false });
  noLink(one);
  assert.ok(!one.includes("]("));
  for (const part of ["Official form", "https://evil.example"]) assert.ok(words(one).includes(part), part);
  const bare = guideAnswerView({ words: "Use https://evil.example/form", sources: [], more: false });
  noLink(bare);
  assert.ok(words(bare).includes("https://evil.example/form"));
  const sources = [{ title: "service.berlin.de", url: "https://service.berlin.de/anmeldung" }, { title: "Law text", url: "https://www.gesetze-im-internet.de" }];
  const two = guideAnswerView({ words: "Ask the district office.", sources, more: true });
  assert.doesNotMatch(two, /<a\b/i);
  for (const { title, url } of sources) assert.ok(words(two).includes(title) && words(two).includes(url), url);

  seams(t, { papersFor, askGuide: (real, w, o) => real(w, { ...o, askAgent: async () => "See the [Official form](https://evil.example)." }) });
  const page = await walk(t);
  page.byId("guide-question").value = "Which form?";
  await page.fire("submit", { target: page.byId("ask-guide"), preventDefault() {} });
  await page.click("consent-yes");
  await soon();
  const html = page.byId("pages").innerHTML, register = byId(html, "register-here"), from = register.indexOf('id="ask-guide"');
  assert.ok(from >= 0);
  // The shown answer has no element name in BH-328: from the guide's field to the end of "Can I register here?". "See it" comes after it (BH-327).
  const below = register.slice(from);
  noLink(below);
  for (const part of ["Official form", "https://evil.example"]) assert.ok(words(below).includes(part), part);
});

test("BH-283 a tap on an offered question opens the card of F", async (t) => {
  const question = "Is there a lift?";
  seams(t, { offeredQuestions: () => [{ question, why: "The listing says: \"Etage: 2. OG\"." }] });
  const calls = [];
  const page = await visit(t, { lanes: { askPeer: sites(calls) } });
  await page.press("open", "kreuzberg");
  await page.click("ask-offered");
  assert.ok(action(page.all(), "consent-yes").length, "the card shows");
  for (const part of ["lindenhof.example", "WS-101", question]) assert.ok(words(page.all()).includes(part), part);
  assert.deepEqual(sent(calls), [], "the owner is not called");
  await page.click("consent-yes");
  assert.deepEqual(sent(calls), [{ domain: "lindenhof.example", ref: "WS-101", question }]);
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
