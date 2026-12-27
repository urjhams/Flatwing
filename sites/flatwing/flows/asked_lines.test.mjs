// Order of 27 December 2026, item A2 (D-030), handed to the lane of A3: on All flats a plain question that compares
// nothing still gets what the tiles show, one line for each flat. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { createState, open } from "../js/ui/store.js";
import { checkedReply } from "../js/ui/turn.js";

const LIMIT = { timeout: 8000 };
const said = (question, reply = "I do not know.") => {
  const state = open(createState(), "list");
  connect({ get: () => state });
  return checkedReply(reply, question, state, { visit: {} });
};
const rows = (text) => text.split("\n").filter((line) => line.startsWith("This page: "));

// BH-076
test("a plain question about Kitas near the flats gets each flat's own figure under the model's words", LIMIT, () => {
  const text = said("Are there Kitas nearby?");
  assert.ok(text.startsWith("I do not know."), text);
  assert.ok(rows(text).length >= 1, text);
  for (const line of rows(text)) assert.match(line, /^This page: [^:]+: Kitas: \d+ Kitas? within 500 m/, text);
  assert.doesNotMatch(text, /Karlshorst: Kitas/, "a flat with a hard sign gets no figure");
});

// BH-076
test("a comparing question about Kitas and a park keeps the park lines", LIMIT, () => {
  const text = said("Which flat has Kitas and a park nearby?");
  assert.match(text, /For Kitas nearby/, text);
  assert.match(text, /Nearest park: /, text);
});
