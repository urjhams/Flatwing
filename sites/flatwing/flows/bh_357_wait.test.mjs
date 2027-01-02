// BH-357, BH-358, BH-360, BH-361, BH-363 and BH-364: waiting for an owner's agent, the folded sheet, the copied
// listing and the start page (D-124, D-125).
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { capsuleView } from "../js/ui/views/capsule.js";
import { startView } from "../js/ui/views/start.js";
import { putInBox } from "../js/ui/rows.js";
import { directory, readDirectory } from "../js/directory.js";
import { action, LISTING, soon, standInCard, visit, words } from "./bh_26_page.mjs";
import { element } from "./owner_page.mjs";

const listSites = () => (directory.lines ??= readDirectory(JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"))).lines);
const of = (state, id) => state.flats.find((f) => f.id === id);
const withFlat = (id, more) => {
  const state = open(createState(), id);
  return { ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, ...more } : f)) };
};

test("BH-357 a line of steps shows who is asked now, and Stop waiting stands while the page waits", async () => {
  const { waitingView } = await import("../js/ui/views/waiting.js");
  const steps = (html) => [...html.matchAll(/<li\b[^>]*data-step="([^"]*)"[^>]*>([\s\S]*?)<\/li>/g)].map(([, state, inside]) => [words(inside), state]);
  const asking = waitingView({ by: "Lindenhof", state: "asking", steps: ["Flatwing", "Lindenhof", "City data"] });
  assert.match(asking, /<ol\b[^>]*class="steps"/);
  assert.deepEqual(steps(asking), [["Flatwing", "done"], ["Lindenhof", "now"], ["City data", "next"]]);
  assert.deepEqual(action(asking, "stop-waiting").map((b) => b.text), ["Stop waiting"]);
  assert.doesNotMatch(asking, /Spree Heat/);
  const answered = waitingView({ by: "Lindenhof", state: "answered", steps: ["Flatwing", "Lindenhof", ["Spree Heat", "City data"]] });
  assert.deepEqual(steps(answered).map(([name]) => name), ["Flatwing", "Lindenhof", "Spree Heat", "City data"]);
  const frame = element(answered, /<li\b[^>]*class="frame"/);
  assert.ok(words(frame).includes("Spree Heat") && words(frame).includes("City data") && !words(frame).includes("Lindenhof"), "one frame");
  const silent = waitingView({ by: "Lindenhof", state: "silent", steps: ["Flatwing", "Lindenhof"] });
  assert.deepEqual(steps(silent), [["Flatwing", "done"], ["Lindenhof", "silent"]]);
  for (const html of [answered, silent]) assert.equal(action(html, "stop-waiting").length, 0);
});

test("BH-358 Stop waiting ends the wait, and a late answer is dropped", async (t) => {
  listSites();
  const { askOwner, replyOwner } = await import("../js/ui/ask_owner.js");
  const { clearUp } = await import("../js/ui/clear_up.js");
  const claim = { quote: "Erbaut: 1925", kind: "year built", place: "flat", result: "differs", source: "Umweltatlas Berlin", date: "2015-12-31" };
  const differs = withFlat("kreuzberg", { claims: [claim] });
  const flat = of(differs, "kreuzberg");
  const deps = { evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data: "No house of 1925.", source: c.source, date: c.date }), whichFits: () => "not known" };
  const late = () => new Promise((done) => setTimeout(() => done({ ref: "WS-101", known: true, answer: "yes", rule: "A rule.", by: "Lindenhof Homes", as_of: "2026-12-31" }), 40));
  for (const call of [
    (more) => askOwner(flat, "Is there a lift?", more),
    (more) => replyOwner(flat, "I have a dog.", "It is small.", more),
    (more) => clearUp(differs, "kreuzberg", claim.quote, { ...deps, ...more }),
  ]) {
    const stop = new AbortController();
    const result = await call({ consent: standInCard().consent, ask: () => (setTimeout(() => stop.abort(), 5), late()), signal: stop.signal });
    if (result.flats) assert.deepEqual(result, differs, "the state is unchanged");
    else assert.deepEqual(result, { stopped: true });
  }
  let answer;
  const page = await visit(t, { lanes: { askPeer: () => new Promise((done) => (answer = done)) } });
  await page.press("open", "kreuzberg");
  page.byId("owner-question").value = "Is there a lift?";
  await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
  await page.click("consent-yes");
  await page.click("stop-waiting");
  const shown = () => words(page.byId("pages").innerHTML);
  const stopped = shown();
  assert.doesNotMatch(page.byId("pages").innerHTML, /data-action="stop-waiting"|class="no-agent"/);
  assert.doesNotMatch(stopped, /Nothing was sent|did not answer/);
  answer({ ref: "WS-101", known: true, answer: "yes", rule: "There is a lift in this house.", by: "Lindenhof Homes", as_of: "2026-12-31" });
  await soon();
  assert.equal(shown(), stopped, "the late answer changes nothing");
});

test("BH-360 for a year the block's houses stand as small houses, and the ones that fit are green", async () => {
  listSites();
  const { clearUp } = await import("../js/ui/clear_up.js");
  const counts = [{ from: null, to: 1900, houses: 40 }, { from: 1901, to: 1910, houses: 6 }, { from: 1951, to: 1960, houses: 4 }];
  const ages = { value: { built: counts.map(({ from, to }) => ({ from, to })), counts, houses: 50, predominant: counts[0] }, source: "Umweltatlas Berlin", date: "2015-12-31" };
  const view = async (claim, statement, fits) => {
    const state = withFlat("kreuzberg", { claims: [claim] });
    const dated = { ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, city: { ...f.city, ages } } : f)) };
    const done = await clearUp(dated, "kreuzberg", claim.quote, {
      consent: standInCard().consent,
      ask: async () => ({ ref: "WS-101", known: true, statement, kind: claim.kind, by: "Lindenhof Homes", as_of: "2026-12-31" }),
      evidenceFor: (c) => ({ quote: c.quote, kind: c.kind, data: "The city's count.", source: c.source, date: c.date }),
      whichFits: () => fits,
    });
    return /<section[^>]*data-statements[\s\S]*?<\/section>/.exec(flatView(done))?.[0] ?? "";
  };
  const year = { quote: "Erbaut: 1925", kind: "year built", place: "flat", result: "differs", source: ages.source, date: ages.date };
  const houses = (html) => [(html.match(/<i\b[^>]*class="house[ "]/g) ?? []).length, (html.match(/<i\b[^>]*class="house fits"/g) ?? []).length];
  const owner = await view(year, "The house was built in 1895.", "the owner");
  assert.deepEqual(houses(owner), [50, 40]);
  for (const part of ["50", "Umweltatlas Berlin", "2015"]) assert.ok(words(owner).includes(part), part);
  assert.doesNotMatch(owner, /trusted/i);
  assert.deepEqual(houses(await view(year, "The house was built in 1930.", "neither")), [50, 0]);
  assert.deepEqual(houses(await view({ ...year, quote: "Gas-Etagenheizung", kind: "heating" }, "District heating.", "the owner")), [0, 0]);
});

test("BH-361 the capsule says who is asked, and that the answer is there", () => {
  const state = createState();
  const said = (id, wait) => {
    const html = capsuleView(of(state, id), "money", undefined, undefined, wait);
    return ["b", "small"].map((tag) => words(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(html)?.[1] ?? ""));
  };
  assert.deepEqual(said("kreuzberg", { by: "Lindenhof", state: "asking" }), ["Asking Lindenhof", "You can look around"]);
  assert.deepEqual(said("kreuzberg", { by: "Lindenhof", state: "answered" }), ["Lindenhof answered", "Tap to read"]);
  assert.match(said("kreuzberg")[0], /1,318 €/);
  assert.deepEqual(said("karlshorst", { by: "Lindenhof", state: "asking" }), ["Don't pay.", "Don't send your ID."]);
});

test("BH-363 the check for a copied listing runs when a flat opens, once for each flat", async (t) => {
  const page = await visit(t, { lanes: {} });
  const numbered = `${LISTING}\nObjekt-Nr.: 12345678`;
  for (const text of [numbered, `${numbered.replace("Allee 90", "Allee 92").replace("12345678", "12345679")}\nCode: FW-7K2M`]) {
    await page.fire("paste", { target: page.byId("q"), clipboardData: { getData: () => text }, preventDefault() {} });
  }
  await page.search();
  await page.click("see-flat");
  const shown = () => page.byId("pages").innerHTML;
  const ids = [...new Set([...shown().matchAll(/data-action="open" data-id="(added-\d+)"/g)].map((m) => m[1]))];
  assert.equal(ids.length, 2, "premise: two flats");
  const at = (id) => new RegExp(`data-id="${id}" aria-current="true"`).test(shown());
  const [first, second] = at(ids[0]) ? ids : [ids[1], ids[0]];
  assert.ok(at(first), "premise: Search opened a flat");
  assert.doesNotMatch(shown(), /FW-7K2M/, "premise: the flat that opened has no code");
  const sent = page.fetched.length;
  await page.press("open", second);
  assert.match(words(shown()), /FW-7K2M/, "the card shows at the second flat");
  assert.match(shown(), /data-action="card-send"/);
  assert.equal(page.fetched.slice(sent).filter((url) => /answers/.test(url)).length, 0, "nothing before Send it");
  await page.click("card-decline");
  await page.press("open", first);
  assert.doesNotMatch(shown(), /data-action="card-send"/, "no code, no card");
  await page.press("open", second);
  assert.doesNotMatch(shown(), /data-action="card-send"/, "asked once");
});

test("BH-364 Try three samples is hidden while rows stand in the box", () => {
  const empty = createState();
  const samples = (state) => action(startView(state), "samples").length;
  const boxed = putInBox(empty, LISTING);
  assert.equal(samples(empty), 1);
  assert.equal(samples(boxed), 0);
  assert.doesNotMatch(words(startView(boxed)), /No listing at hand/);
  assert.equal(samples({ ...boxed, rows: [] }), 1);
});
