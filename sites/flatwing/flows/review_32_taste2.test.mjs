// Pull request 32, taste review, second finding: when the page knows nothing about the topic of the panel it opens, it
// tells no card of its own above the panel. The panel says it. No browser, no network, no model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { KARL, LISTING, visit } from "./remembered_page.mjs";
import { flatLines } from "../js/ui/answer_first.js";

const LIMIT = { timeout: 20_000 };
const flat = (text, got = {}) => ({ name: "A flat", facts: {}, open: [], text, got });
const CAT = "Can I bring my cat?";

// BH-026
test("for the opened panel a line that only says nothing was read or known is no line of the page", () => {
  assert.deepEqual(flatLines(flat("Wohnung"), CAT, "pets"), []);
  assert.deepEqual(flatLines(flat(""), CAT, "pets"), []);
  assert.deepEqual(flatLines(flat("Wohnung"), "Is the heating on?", "heating"), []);
  assert.deepEqual(flatLines(flat("Wohnung"), "When can I view it?", "viewings"), []);
});

test("for the opened panel a real value stays a line of the page", () => {
  assert.deepEqual(flatLines(flat("Keine Haustiere."), CAT, "pets"), ["The listing says no to pets. That is its word, not checked."]);
  assert.deepEqual(flatLines(flat("Haustiere erlaubt."), CAT, "pets"), ["The listing says yes to pets. That is its word, not checked."]);
  const owner = { pets: { value: "yes", source: "owner", date: "2026-12-26" } };
  assert.match(flatLines(flat("Wohnung", owner), CAT, "pets").join(), /^Pets: yes \(/);
});

// BH-026
test("a question about the cat on a flat whose listing says nothing of pets opens the panel and no card above it", LIMIT, async (t) => {
  const page = await visit(t);
  await page.addListed(KARL, LISTING);
  await page.type(CAT);
  assert.deepEqual(page.get("ai-answer").children.map((one) => one.innerHTML), []);
  assert.match(page.html(), /Pets allowed\?/);
  assert.match(page.html(), /found no line about this/);
});

// BH-026
test("a question about the cat on a flat whose listing answers it keeps the page's card", LIMIT, async (t) => {
  const page = await visit(t);
  await page.addListed(KARL, `${LISTING}\nKeine Haustiere.`);
  await page.type(CAT);
  const [said] = page.get("ai-answer").children;
  assert.match(said.innerHTML, /<b>This page:<\/b> The listing says no to pets\./);
});
