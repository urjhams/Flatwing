// Where the samples step aside (D-014) and a flat has only an address (D-015): what is said about the listed flats.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect } from "../agents/page_link.js";
import { addText, createState, found, open } from "../js/ui/store.js";

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js") ? { url: "data:text/javascript,export const boot = () => {};", shortCircuit: true } : next(specifier, context)),
});
const { AssistantMount } = await import("../js/ui/assistant.js");

const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const addressFlat = () => found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]);

// BH-026
test("the assistant's confirmation of Ask all names the listed flats only", (t) => {
  t.after(() => connect(null));
  const names = (state) => (connect({ get: () => state }), AssistantMount.reviewDetails("ask_all", { fact: "pets" }).Flats);
  assert.equal(names(createState()), "Kreuzberg, Karlshorst, Marzahn");
  assert.equal(names(addressFlat()), "Oranienstraße 25");
  assert.equal(names(open(addressFlat(), "samples")), "Kreuzberg, Karlshorst, Marzahn, Oranienstraße 25");
});
