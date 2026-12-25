// D-016: a flat is added from a plus at the end of the flat tabs and from a row on All flats; both open the form in the
// sheet. And the grey box an iPhone drew behind a closed tab: the tab's markup and rules that WebKit can paint.
// Safari itself is not run here: these tests hold the markup and the rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createState, open } from "../js/ui/store.js";
import { tabs } from "../js/ui/views/flat.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, body]) => [s.trim(), body]);
const declared = (selector) => rules.filter(([s]) => s.split(",").includes(selector)).map(([, body]) => body).join(";");
const LIMIT = { timeout: 5000 };

// No behavior in BEHAVIORS.md fits the look of a tab ("nothing overlaps or cuts off").
test("a tab's name stands in its own span, which takes the ellipsis: the button has no overflow and no clip", () => {
  const html = tabs(open(createState(), "marzahn"));
  assert.match(html, /<button data-action="open" data-id="marzahn" aria-current="true"><i>\d<\/i><span>Marzahn<\/span><\/button>/);
  const span = declared(".tabs button span");
  for (const needed of [/min-width:0/, /overflow:hidden/, /text-overflow:ellipsis/, /white-space:nowrap/]) assert.match(span, needed);
  const onButton = rules.filter(([s]) => s.split(",").some((one) => /^(\.night )?\.tabs (button|\.all|\.prev|\.next)(\[[^\]]*\])*(:[\w-]+)?$/.test(one)));
  assert.ok(onButton.length > 3, "premise: rules of the tab buttons are read");
  for (const [selector, body] of onButton) assert.doesNotMatch(body, /overflow|(^|;)(-webkit-)?clip/, selector);
});

test("a tab's background is opaque by day and by night, the look of --fill over the sheet", () => {
  assert.match(declared(".tabs button"), /background:var\(--tab\)/);
  assert.doesNotMatch(declared(".tabs button"), /var\(--fill\)/);
  const over = (top, alpha, below) => top.map((c, i) => Math.round(alpha * c + (1 - alpha) * below[i]));
  const hex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  assert.match(declared(".tabs"), new RegExp(`--tab:${hex(over([112, 116, 130], 0.14, [243, 245, 248]))}`));
  assert.match(declared(".night .tabs"), new RegExp(`--tab:${hex(over([255, 255, 255], 0.13, [17, 25, 56]))}`));
});
