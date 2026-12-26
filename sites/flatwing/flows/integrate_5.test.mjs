// The fifth integration (2026-12-25): the fix rounds of the pull requests 21, 22 and 23 and the answers site, merged into the
// design branch. Each test holds a place where a fix and the design branch met and one of them did not know the other.
//   js/peer.js                 a reply is reduced to the fields the page uses, and the rent check uses three more
//   js/rent_agent.js           a year that only the listing says is never "known", also after the city was read again
//   js/ui/views/rent.js        the listing's year has its source line, as every other answer
//   js/ui/views/{html,after}.js  "Part of this answer ..." is the page's own sentence, not the other site's
//   js/ui/remember.js, js/keep.js  forgetting reaches what the tour put aside, and "who said it" comes back after a reload
//   scripts/deploy/site.sh     the landlords desk can be staged and deployed as the other sites are
// The city, the sites and the document are stand-ins: no browser, no network, no model.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { directory } from "../js/directory.js";
import { FORGET, read, write } from "../js/keep.js";
import { LABELS } from "../js/ladder.js";
import { askPeer } from "../js/peer.js";
import { RENT_UNIT } from "../js/rent_questions.js";
import { rentReread } from "../js/rent_agent.js";
import { blockAges } from "../js/rent_sources.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { createState } from "../js/ui/store.js";
import { deskAnswer } from "../js/ui/views/fit.js";
import { GONE } from "../js/ui/views/keep.js";
import { registerPanel } from "../js/ui/views/after.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";
import { saidLine } from "../js/who_said.js";
import { registerHooks } from "node:module";
import { CATALOG, DIRECTORY, MANIFEST } from "./peer_stand_in.mjs";
import { El, flatOf, KARL, LIMIT, soon, stand, today, until, visit, words } from "./remembered_page.mjs";

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js")
    ? { url: "data:text/javascript,export const sameOriginAsset = (base, path) => new URL(path, base + '/').href; export class ActionBridgeClient { constructor() { return globalThis.__bridge; } }", shortCircuit: true } : next(specifier, context)),
});

// ---- a reply is reduced, and nothing the rent check asks for is lost ----
const RENT = { built: 1912, furnished: "no", exception: "modernised" };
/** What askPeer() gives for this reply of the first site of this kind. */
function through(t, kind, args, reply) {
  stand(t, {
    fetch: async () => Response.json(MANIFEST),
    __bridge: { connect: async () => {}, dispose() {}, request: async (type) => structuredClone(type === "catalog" ? CATALOG : reply) },
  });
  return askPeer({ ...DIRECTORY.find((line) => line.kind === kind), agent: true }, "check_unit", args);
}
// BH-073
test("the year built, the furniture and an exception come through the reduced reply of a company and of an answer card", LIMIT, async (t) => {
  assert.deepEqual(Object.values(RENT_UNIT).map(([field]) => field).sort(), Object.keys(RENT).sort(), "premise: these three");
  const unit = { ref: "WS-101", known: true, as_of: "2026-12-22", ...RENT };
  assert.deepEqual(await through(t, "landlord", { refs: ["WS-101"] }, { units: [{ ...unit, internal: "x" }] }), { units: [unit] });
  const card = { ref: "WS-103", known: true, by: "card", as_of: "2026-12-25", trial: true, answers: { heat: "no", ...RENT } };
  assert.deepEqual(await through(t, "answers", { code: "FW-7K2M", ref: "WS-103" }, { ...card, answers: { ...card.answers, other: "x" } }), card);
});

// ---- a year that only the listing says ----
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const agesOf = (...spans) => ({ value: blockAges(spans.map(([from, to, houses]) => ({ from, to, houses }))), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" });
const LISTED = "Kaltmiete: 900 €\nWohnfläche: 60 m²\nBaujahr: 2020";
const rented = (text, ages) => ({ id: "added-1", name: "Karl-Marx-Allee 90", address: { district: "Friedrichshain" }, text, rent: 900, size: 60, got: {}, facts: {}, open: [], city: { place: PLACE, ...(ages && { ages }) } });
const OLD = agesOf([1951, 1960, 16]), MORE = agesOf([1951, 1960, 16], [2003, 2015, 4]);

// BH-058
test("after the city is read again the listing's year is still not checked, never known", LIMIT, () => {
  for (const [before, after] of [[undefined, OLD], [OLD, undefined], [OLD, MORE]]) {
    const line = rentReread(rented(LISTED, before), rented(LISTED, after));
    assert.doesNotMatch(line, /now known|The year built changed/, line);
    assert.match(line, /^About the year built, the listing says 2020 \(not checked\)\./);
  }
  assert.match(rentReread(rented("", OLD), rented("", MORE)), /^The year built changed from 1951 to 1960 to /, "without a year in the listing the block's years are named as before");
});

// BH-058
test("the sentence about the listing's year has its source line under it, on the panel and on the assistant's card", LIMIT, () => {
  const listing = "(not checked). An owner: the listing you pasted, not checked", city = "The city of Berlin: Gebäudealter der Wohngebäude, as of 2015";
  const both = (flat) => [rentPanel({ panel: "rent" }, flat), rentCard(flat)].map((html) => words(html).replaceAll("&nbsp;", " "));
  for (const said of both(rented("Baujahr: 1955", OLD))) assert.ok(said.includes(`the listing says 1955 ${listing}`) && !said.includes(city), said);
  for (const said of both(rented(LISTED, OLD))) assert.ok(said.includes(`So the range is for both. An owner: the listing you pasted, not checked ${city}`), said);
  for (const said of both(rented("", OLD))) assert.ok(!said.includes("the listing says"), said);
  for (const html of [rentPanel({ panel: "rent" }, rented(LISTED, OLD)), rentCard(rented(LISTED, OLD))]) assert.match(html, /So the range is for both\.<\/p><p class="src">[^]*?An owner:[^]*?<\/p><p class="src">[^]*?The city of Berlin:/, "each on a line of its own");
  const none = rented("Baujahr: 2025");
  for (const said of both(none)) assert.ok(said.includes(`the listing says 2025 ${listing}`), said);
});

// ---- who says that something is left out ----
// BH-021
test("the page says itself that part of an answer is left out, so nobody reads it as the other site's words", LIMIT, () => {
  const OWN = "This page: Part of this answer was too long and is left out.";
  const guide = { ok: true, deadline: { text: "14 days" }, documents: [], sources: [{ title: "Law", url: "https://law.example/a" }] };
  const panel = (reply) => words(registerPanel({ after: { group: "eu", activity: "student", reply } }));
  assert.ok(panel({ ...guide, shortened: true }).includes(OWN), panel({ ...guide, shortened: true }));
  assert.ok(!panel(guide).includes("too long"));
  const desk = { answer: "official", sentence: "It is.", sources: [], contact_pages: [] };
  assert.equal(deskAnswer({ ...desk, shortened: true }).lines.at(-1), OWN);
  assert.ok(!deskAnswer(desk).lines.join(" ").includes("too long"));
});

// ---- forgetting, and what the design branch added to the page ----
// BH-064
test("Forget everything in another tab, while the tour plays here: the flats the tour put aside are gone, and no answer stays", LIMIT, async (t) => {
  Object.assign(El.prototype, { prepend(...nodes) { this.children.unshift(...nodes); }, contains(node) { return node === this; } }); // the tour's bar uses them
  const page = await visit(t);
  await page.add(KARL);
  await page.press("keep-yes");
  const { answers } = AssistantMount, one = answers.begin("A question");
  answers.finish(one);
  one.his = true; // the visitor scrolled in it
  await page.press("home");
  await page.press("tour");
  const bar = () => globalThis.document.body.children.find((node) => node.id === "tour");
  await until(() => bar() && !bar().hidden, "the tour");
  page.on.device.clear(); // the other tab took the entry away first (js/keep.js forgetAll)
  for (const listener of page.heard.storage) listener({ key: FORGET, newValue: "1" });
  await soon();
  assert.equal(bar()?.hidden ?? true, true, "the tour has stopped");
  assert.deepEqual([page.own(), page.state().notice, page.state().at], [[], GONE, null]);
  assert.deepEqual([answers.asked, answers.running], [[], null]);
  await page.press("list");
  assert.ok(!page.shown().includes(KARL), page.shown());
  assert.equal(page.kept(), "");
});

// BH-062
test("every answer says after a reload who gave it, word for word as before", LIMIT, (t) => {
  directory.lines = DIRECTORY;
  t.after(() => (directory.lines = null));
  const date = today(), said = {
    pets: { value: "yes", source: "site", by: "Lindenhof Homes", label: LABELS.site, date, unit: true }, side: { value: "yard", source: "card", by: "Hausverwaltung", label: LABELS.card, date },
    genuine: { value: "yes", source: "message", by: "answer card", label: LABELS.message, date }, heating: { value: "no", source: "trial", by: LABELS.trial, label: LABELS.trial, date },
    built: { value: 1912, source: "visitor", by: "you", date }, furnished: { value: "yes", source: "message", label: LABELS.message, date }, floor: { value: 3, source: "listing", date },
  };
  const flat = flatOf("added-1", KARL, { got: said, text: "Wohnung", rent_news: "x", answer: "y" });
  const entry = read(write({ ...createState(), flats: [flat], next: 2, at: "added-1", tour: { flats: [flat] }, asked: ["z"] }, { remember: date, today: date }));
  for (const [fact, got] of Object.entries(said)) assert.equal(saidLine(entry.flats[0].got[fact]), saidLine(got), fact);
  assert.deepEqual(["rent_news", "answer"].filter((name) => name in entry.flats[0]).concat(["tour", "asked"].filter((name) => name in entry)), [], "nothing without a shape is kept");
});

// ---- the landlords desk in the deploy script ----
test("the deploy script stages the landlords desk with its data and the kit's runtime, without tests, tools or its README", { timeout: 20_000 }, (t) => {
  // In a copy, with a stand-in for the kit: the script writes the runtime beside the site.
  const repo = fileURLToPath(new URL("../../../", import.meta.url)), copy = mkdtempSync(join(tmpdir(), "desk-"));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const path of ["scripts/deploy/site.sh", "sites/landlords-desk"]) cpSync(join(repo, path), join(copy, path), { recursive: true });
  rmSync(join(copy, "sites/landlords-desk/runtime"), { recursive: true, force: true }); // left there by a local run
  mkdirSync(join(copy, "sites/landlords-desk/.claude"), { recursive: true }); // a coding tool leaves such a folder in a site
  writeFileSync(join(copy, "sites/landlords-desk/.claude/notes.json"), "{}");
  mkdirSync(join(copy, "kit/skills/agentify-website/runtime"), { recursive: true });
  writeFileSync(join(copy, "kit/skills/agentify-website/runtime/index.js"), "");
  const run = spawnSync("sh", [join(copy, "scripts/deploy/site.sh"), "landlords-desk", "--stage-only"], { encoding: "utf8", timeout: 15_000, env: { ...process.env, TMPDIR: copy, KIT: join(copy, "kit") } });
  assert.equal(run.status, 0, run.stderr);
  const files = readdirSync(run.stdout.trim().split("\n").at(-1));
  for (const name of ["index.html", "agent-manifest.json", "_headers", "bridge", "data", "runtime", ".well-known"]) assert.ok(files.includes(name), name);
  for (const name of ["tests", "package.json", "copy-runtime.mjs", "README.md", ".gitignore", ".claude"]) assert.ok(!files.includes(name), name);
  const copies = readFileSync(join(repo, "scripts/deploy/site.sh"), "utf8").match(/rsync -a.*/g);
  assert.ok(copies.length >= 2 && copies.every((line) => line.includes("--exclude .claude")), "every staged site leaves that folder out");
  assert.match(readFileSync(join(repo, "scripts/deploy/site.sh"), "utf8"), /pages deploy "\$out" --project-name "\$site"/, "the project has the name of the site");
});
