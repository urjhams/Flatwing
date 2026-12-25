// Round 1 of the review of the desk, on the look: one amber action, nothing under 14 px, names not cut.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selectors: selector.split(",").map(each => each.trim()), body }));
const bodyOf = selector => rules.filter(rule => rule.selectors.includes(selector)).map(rule => rule.body).join(";");

// BH-051
test("only Check is amber, and the flat search links are neutral", () => {
  const amber = rules.filter(rule => rule.body.includes("var(--amber)")).flatMap(rule => rule.selectors);
  assert.deepEqual(amber, ["#check button"]);
  assert.match(bodyOf(".button"), /background: var\(--fill\)/);
});

// BH-051
test("the assistant panel's small print is 14 px and its agent name wraps", () => {
  for (const part of [".ns-devtoggle", ".ns-agents h3", ".ns-status", ".ns-llmbadge", ".ns-anode .ns-aname", ".ns-breadcrumb", ".ns-settings"]) {
    assert.match(bodyOf("#agent-app " + part), /font-size: 14px/, part);
  }
  assert.match(bodyOf("#agent-app button"), /font-size: 14px/);
  assert.match(bodyOf("#agent-app input"), /font-size: 16px/);
  assert.match(bodyOf("#agent-app .ns-anode .ns-aname"), /white-space: normal; overflow: visible; text-overflow: clip/);
  assert.doesNotMatch(rules.map(rule => rule.body).join(";"), /font-size: (?:[0-9]|1[0-3])px/);
});

// BH-051
test("the kit's badge, whose text has an em dash, does not show", () => {
  assert.match(bodyOf("#agent-app .ns-llmbadge"), /display: none/);
});
