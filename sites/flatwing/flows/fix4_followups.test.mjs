// Follow-ups to the reviews of the product page: a confirmation that cannot be built is refused, the consent line of
// the question to all flats counts every flat whose number is sent, and unknown paths get a page of their own.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "../agents/page_link.js";
import { askAll } from "../js/ask_all.js";
import { cardSaid, createState, onAll, open } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { READERS } from "./reader_files.mjs";

const realTimeout = setTimeout;
/** An answer that never comes fails the test instead of hanging it. */
async function within(promise, ms = 1000) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, fail) => (timer = realTimeout(() => fail(new Error("no answer within " + ms + " ms")), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js") ? { url: "data:text/javascript,export const boot = () => {};", shortCircuit: true } : next(specifier, context)),
});
const { AssistantMount } = await import("../js/ui/assistant.js");

// BH-014
test("BH-014: when the details of a confirmation cannot be built, nothing is confirmed, no dialog opens and one sentence says so", async (t) => {
  const appended = [];
  const classes = [];
  const status = { textContent: "", classList: { add: (name) => classes.push(name) } };
  const document = {
    URL: "https://flatwing.example/",
    activeElement: {},
    body: { append: (node) => appended.push(node) },
    createElement: () => ({ append() {}, setAttribute() {}, addEventListener() {}, showModal() {} }),
    querySelector: (selector) => (selector === "#isle" ? status : null),
  };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  connect({ get: () => createState() });
  t.after(() => connect(null));
  t.mock.method(AssistantMount, "reviewDetails", () => { throw new Error("broken"); });
  t.mock.method(console, "error", () => {});
  const item = { action: "ask_owner", origin: "https://flatwing.example", effect: "irreversible", arguments: { flat: "marzahn", fact: "pets" } };
  const said = "This could not be checked, so nothing was sent.";
  await assert.rejects(within(AssistantMount.review([item])), { message: said });
  assert.deepEqual(appended, [], "no dialog");
  assert.equal(status.textContent, said);
  assert.deepEqual(classes, ["on"], "the status line is shown");
});

// ---- the question to all flats ----
const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const rows = (html) => Object.fromEntries([...html.matchAll(/<section class="lane[^"]*" data-flat="([^"]+)">([\s\S]*?)<\/section>/g)].map((m) => [m[1], words(m[2])]));
const claim = (state, flat) => cardSaid(state, flat, { known: true, answers: { offer: "yes" }, as_of: "2026-12-20" }, "2026-12-20").state;

// BH-026
test("BH-026: a flat that holds only a claim and whose number is sent is counted and shown as still to be asked", async () => {
  for (const claimed of [["karlshorst"], ["kreuzberg", "karlshorst"]]) {
    const state = claimed.reduce(claim, createState());
    const listings = Object.fromEntries(state.flats.map((f) => [f.id, f.text]));
    const { cards } = await askAll(state.flats, "genuine", { owners: OWNERS, listings, demands: state.wants });
    assert.deepEqual(cards.map((c) => c.refs), [["WS-101", "WS-102"]], "both numbers are sent");
    const html = allView(onAll(open(state, "list"), { fact: "genuine", fixed: true, cards, notes: [], sending: null }));
    assert.ok(words(html).includes("If you agree, 2 flats are asked at Lindenhof Homes."), words(html));
    assert.match(rows(html).kreuzberg, /Lindenhof Homes has an agent$/);
    assert.match(rows(html).karlshorst, /Lindenhof Homes has an agent$/);
  }
});

// ---- unknown paths ----
const SITE = fileURLToPath(new URL("..", import.meta.url));

test("the page for an unknown path runs no script, loads no file and links to the start, also from a nested path", () => {
  const html = readFileSync(join(SITE, "404.html"), "utf8");
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /This page does not exist\./);
  const href = html.match(/<a href="([^"]*)">/)?.[1];
  assert.equal(new URL(href, "https://flatwing.example/a/b").pathname, "/", "from a nested unknown path the link still leads to the start");
  assert.equal(new URL(href, "https://flatwing.example/a/b").origin, "https://flatwing.example", "and stays on this site");
  assert.doesNotMatch(html, /<script|<link|<img|<iframe|\ssrc=|url\(|@import|https?:|\son\w+=/i);
  assert.ok(!html.includes(String.fromCharCode(8212)), "no em dash");
});

test("the deploy check stops a folder without 404.html, with one sentence", (t) => {
  const root = mkdtempSync(join(tmpdir(), "flatwing-fix4-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ["data/directory.json", "agent-manifest.json", "_headers", "404.html"]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(SITE, file), join(root, file));
  }
  for (const file of ["runtime/index.js", "js/vendor/three.module.js", "js/vendor/three.core.js", "plan-reader/ui/plan_step.js", "plan-reader/ui/plan_step.css", "plan-reader/sheet/read_sheet.js", "plan-reader/sheet/ocr.js", "plan-reader/pdf/read_pdf.js", ...READERS.map((r) => r.to)]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  const check = () => spawnSync(process.execPath, [join(SITE, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 20_000 });
  assert.equal(check().status, 0, check().stderr);
  rmSync(join(root, "404.html"));
  const stopped = check();
  assert.equal(stopped.status, 1);
  assert.match(stopped.stderr.trim(), /^[^\n]*404\.html[^\n]*\.$/);
});
