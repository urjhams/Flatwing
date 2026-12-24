// Follow-ups to the reviews of the product page: a confirmation that cannot be built is refused, the consent line of
// the question to all flats counts every flat whose number is sent, and unknown paths get a page of their own.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { createState } from "../js/ui/store.js";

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
