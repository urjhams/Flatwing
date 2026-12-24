// The booking form: the visitor submits it, and confirms or declines in the browser's own window.
import test from "node:test";
import assert from "node:assert/strict";

/** Loads page.js against a stand-in document, and returns what a visitor can do and see. */
async function open(confirmed) {
  const result = { textContent: "" };
  const form = { elements: { ref: { value: "" }, slot: { value: "" } }, addEventListener(type, fn) { this[type] = fn; } };
  const asked = [];
  globalThis.document = { querySelector: selector => ({ "#booking": form, "#booking-result": result })[selector] };
  globalThis.confirm = question => (asked.push(question), confirmed);
  await import(`../page.js?confirm=${confirmed}`);
  const submit = (ref, slot) => {
    form.elements.ref.value = ref;
    form.elements.slot.value = slot;
    let prevented = false;
    form.submit({ preventDefault: () => { prevented = true; } });
    assert.ok(prevented, "the page does not reload");
  };
  return { submit, asked, shown: () => result.textContent };
}
const SLOT = "Saturday 9 January 11:00";

test("a declined booking books nothing and shows nothing", async () => {
  const page = await open(false);
  page.submit("WS-101", SLOT);
  assert.equal(page.asked.length, 1);
  assert.ok(page.asked[0].includes(`WS-101, ${SLOT}`), "the question names the flat and the time");
  assert.equal(page.shown(), "");
});

test("a confirmed booking is shown as a demo, and a refused one shows the reason", async () => {
  const page = await open(true);
  page.submit("WS-101", SLOT);
  assert.equal(page.shown(), `Demo viewing booked: WS-101, ${SLOT}. Nobody was told.`);
  page.submit("WS-102", SLOT);
  assert.equal(page.shown(), "Lindenhof Homes does not manage WS-102.");
});
