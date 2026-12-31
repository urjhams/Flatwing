// No message to an owner: the question stands under "Check at the viewing" (BH-010, BH-274, BH-275).
import assert from "node:assert/strict";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export function noMessage(html) {
  assert.doesNotMatch(html, /data-action="(all-)?copy"|Copy the message|Guten Tag/, "no German message and no copy button");
}

/** `about`: what the question under the title says. */
export function atViewing(html, about) {
  noMessage(html);
  const said = words(html), at = said.indexOf("Check at the viewing");
  assert.ok(at >= 0, `a list "Check at the viewing": ${said}`);
  assert.match(said.slice(at), about);
}
