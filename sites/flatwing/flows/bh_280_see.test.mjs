// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { registerActions } from "../agents/site-actions.js";
import { action, LISTING, soon, visit, words } from "./bh_26_page.mjs";

const see = (html) => action(html, "see-flat").filter((b) => b.text === "See this flat");
const current = (html, id) => new RegExp(`data-id="${id}" aria-current="true"`).test(html);
const later = async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  t.mock.timers.tick(60_000);
  await soon();
  t.mock.timers.reset();
};

test("BH-280 after Search the page offers See this flat and opens the flat only on that press", async (t) => {
  const { putInBox, search, seeFlat } = await import("../js/ui/rows.js");
  const flown = await search(putInBox(createState(), LISTING), {});
  await later(t);
  assert.equal(flown.at, null);
  assert.equal(see(startView(flown)).length, 1);
  assert.equal(seeFlat(flown, flown.flying).at, "added-1");
});

test("BH-280 after + Add the page stays on the other flat until See this flat is pressed", async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.press("add-flat");
  await page.addListing(LISTING);
  await later(t);
  assert.ok(current(page.shown(), "marzahn"), "the open flat stays open");
  assert.ok(!current(page.shown(), "added-1"));
  assert.equal(see(page.shown()).length, 1);
  await page.press("see-flat", "added-1");
  assert.ok(current(page.shown(), "added-1"), words(page.shown()).slice(0, 80));
});

test("BH-280 after the assistant's add_listing the page stays until See this flat is pressed", async (t) => {
  const page = await visit(t);
  const tools = {};
  registerActions({ register: (tool) => (tools[tool.name] = tool) });
  await page.press("open", "marzahn");
  await tools.add_listing.execute({ text: LISTING });
  await soon();
  await later(t);
  assert.ok(current(page.shown(), "marzahn"));
  assert.ok(!current(page.shown(), "added-1"));
  assert.equal(see(page.shown()).length, 1);
  await page.press("see-flat", "added-1");
  assert.ok(current(page.shown(), "added-1"));
});

test("BH-280 while a flat waits for See this flat, that button is the one amber action: Search is quiet", async (t) => {
  const { putInBox, search } = await import("../js/ui/rows.js");
  const flown = await search(putInBox(createState(), LISTING), {});
  await later(t);
  const html = startView(flown);
  assert.match(html, /<button class="go q" id="go"/);
  assert.doesNotMatch(startView(createState()), /<button class="go q" id="go"/);
});
