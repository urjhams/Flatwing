// What a visitor sees of the kit's widget: no readings for developers. The words on the real page are measured in Chrome by
// sites/flatwing/scripts/check_two_way.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../public/page.css", import.meta.url), "utf8");

test("the badge, the Developer button and the list of actions show only with ?dev=1, and an error badge is not in that rule", () => {
  const rule = css.split("\n").find((line) => line.startsWith('#agent-app:not([data-dev="true"])'));
  assert.ok(rule, "there is no such rule");
  assert.match(rule, /display: none !important/);
  for (const part of [".ns-devtoggle", ".ns-action-status", ".ns-llmbadge:is(.pending, .real)"]) assert.ok(rule.includes(part), part);
  assert.doesNotMatch(rule, /\.error|\.mock/);
});
