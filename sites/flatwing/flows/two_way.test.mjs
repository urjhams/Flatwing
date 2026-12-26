// The other direction: the Technical details of a consent dialog say that other sites can ask Flatwing. The same line on the
// real page in Chrome: scripts/check_two_way.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerActions } from "../bridge/bridge-actions.js";

class Element {
  constructor(tag) { Object.assign(this, { tag, children: [], textContent: "" }); }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute() {}
  addEventListener() {}
  showModal() {}
  close() {}
  words() { return this.textContent + this.children.map((one) => one.words()).join(""); }
  all() { return this.children.flatMap((one) => [one, ...one.all()]); }
}

test("the Technical details name the two reads that other sites can ask for, with a link to how", { timeout: 5000 }, async (t) => {
  const { AssistantMount } = await import("../js/ui/assistant.js");
  const before = globalThis.document, body = new Element("body");
  t.after(() => { globalThis.document = before; });
  globalThis.document = { body, createElement: (tag) => new Element(tag) };
  AssistantMount.openDialog({ title: "T", sentence: "S", details: {}, exact: "", sent: "", confirm: "Yes", decline: "No" }, () => {});
  const details = body.all().find((one) => one.tag === "details"), link = details.all().find((one) => one.tag === "a");
  const shared = [];
  registerActions({ register: ({ name }) => shared.push(name) });
  assert.ok(details.words().includes(`Other sites can ask Flatwing too, for ${shared.join(" and ")}.`));
  assert.equal(link.href, "https://github.com/urjhams/Flatwing/blob/main/docs/TOOLS.md");
  assert.equal(link.rel, "noopener noreferrer"); // the one link for builders of both fixes (words_true.test.mjs)
  assert.ok(existsSync(new URL("../../../docs/TOOLS.md", import.meta.url)));
});
