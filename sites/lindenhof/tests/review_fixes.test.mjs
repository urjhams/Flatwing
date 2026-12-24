// Review findings on Lindenhof: the site's own check fails, and text size in the assistant.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as nextTurn } from "node:timers/promises";
import { UNITS } from "../unit-data.js";

const SENTENCE = "The viewing could not be checked, so nothing was booked.";
const SLOT = "Saturday 9 January 11:00";
const args = { ref: "WS-101", slot: SLOT };

const result = { textContent: "" };
const form = { elements: { ref: { value: "WS-101" }, slot: { value: SLOT } }, addEventListener(type, fn) { this[type] = fn; } };
let opened = 0;
globalThis.document = {
  URL: "https://lindenhof.example/index.html",
  body: { append() {} },
  activeElement: {},
  querySelector: selector => ({ "#booking": form, "#booking-result": result })[selector],
  createElement: () => ({ append() {}, setAttribute() {}, addEventListener() {}, showModal() { opened++; } }),
};
globalThis.confirm = () => true;
const { bookViewing } = await import("../page.js");
const { AssistantMount } = await import("../site.js");

/** The site's own check fails, as with a broken flat list. */
function broken(t) {
  t.mock.method(console, "error", () => {});
  t.mock.method(UNITS, "get", () => { throw new Error("broken list"); });
  result.textContent = "";
}

test("a failing check books nothing and tells the visitor so", t => {
  broken(t);
  assert.deepEqual(bookViewing(args), { ok: false, reason: SENTENCE });
  assert.equal(result.textContent, "");
  form.submit({ preventDefault() {} });
  assert.equal(result.textContent, SENTENCE);
});

test("a failing check opens no dialog for the assistant's booking", async t => {
  broken(t);
  let refusal;
  AssistantMount.review([{ action: "book_viewing", origin: "https://lindenhof.example", effect: "irreversible", arguments: args }])
    .catch(error => { refusal = error.message; });
  await nextTurn();
  assert.equal(opened, 0);
  assert.equal(refusal, SENTENCE);
});

test("the runtime's action status line is at least 14 px", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /#agent-app \.ns-action-status\s*\{\s*font-size:\s*14px !important;/);
  for (const px of [10, 11, 12, 13]) {
    for (const space of ["", " "]) assert.ok(css.includes(`[style*="font-size:${space}${px}px"]`), `${px}px, "${space}"`);
  }
});
