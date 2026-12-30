// Lane "L-folds", part "folds" (D-040): "with the rows closed, a panel shows at most 50 words". Here: the closed row
// (fold) and the counter. Holding each panel to 50 is the panel lanes' work.
// RED until js/ui/views/fold.js and flows/words.mjs exist.
//   fold(title, html)  the closed details row: <details><summary>title</summary>html</details>
//   countWords(html)   the words a visitor sees in a panel's HTML with every row closed: each run without white space that
//                      holds a letter or a digit. Summaries, buttons and titles count. Nothing in svg, in an element with
//                      class "vh" or aria-hidden="true", in any attribute, or behind a closed row.
import test from "node:test";
import assert from "node:assert/strict";
import { fold } from "../js/ui/views/fold.js";
import { countWords } from "./words.mjs";

test("fold is a closed details row with the title as its summary and the whole content after it", () => {
  const row = fold("Details and source", '<p>One law.</p><button data-action="x">Ask</button>');
  assert.match(row, /^<details\b[^>]*>\s*<summary\b[^>]*>(?:\s*<[^>]+>)*\s*Details and source\s*(?:<[^>]+>\s*)*<\/summary>/);
  assert.doesNotMatch(row.match(/^<details\b[^>]*>/)[0], /\sopen\b/);
  assert.ok(row.includes('<p>One law.</p><button data-action="x">Ask</button>'), "nothing of the content is changed");
  assert.match(row, /<\/details>$/);
});

test("words are runs with a letter or a digit: figures count, lone signs do not", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("<p>walk 6 min, U8, 4 stops</p>"), 6);
  assert.equal(countWords("<p>About 1,318 € - 2.4× Berlin · ?</p>"), 4, "About 1,318 2.4× Berlin");
  assert.equal(countWords("<p>6&nbsp;min &amp; more &lt; &#8364;</p>"), 3, "an entity is a sign or a space, never a word");
});

test("titles, buttons, table cells and source words count; block elements never glue two words", () => {
  assert.equal(countWords('<div class="pan"><header><b>Night noise</b><button class="x" aria-label="Close"><svg><path d="M6 6"/></svg></button></header></div>'), 2);
  assert.equal(countWords("<p>one</p><p>two</p><button>Yes</button><button>No</button>"), 4);
  assert.equal(countWords("<table><tr><th>21 June</th><td>3 h</td></tr></table>"), 4);
  assert.equal(countWords('<b>39</b><small> dB</small> <small class="src">City of Berlin, 2022</small>'), 6);
});

test("svg, attributes, .vh and aria-hidden are not counted", () => {
  assert.equal(countWords('<svg viewBox="0 0 1 1"><title>a picture</title><text>12 dB</text></svg>'), 0);
  assert.equal(countWords('<button aria-label="Listen to the yard" data-id="yard" title="Listen now"></button>'), 0);
  assert.equal(countWords('<span class="vh">only for a screen reader</span><i aria-hidden="true">1</i> <b>seen</b>'), 1);
  assert.equal(countWords('<div class="a vh"><p>unseen <b>words</b></p><div>more</div></div><p>seen</p>'), 1, "the whole subtree");
  assert.equal(countWords('<p class="vhx">seen</p><input id="y" placeholder="Year">'), 1, "a class that only starts alike is seen");
});

test("a closed row counts its summary and nothing behind it, also a row in a row", () => {
  assert.equal(countWords("<p>one</p>" + fold("How we got this", "<p>many words that nobody sees now</p>") + "<p>two</p>"), 6);
  assert.equal(countWords("<details class=\"d\"><summary><b>The law</b></summary><details><summary>inner title</summary>x y</details>z</details>"), 2);
  assert.equal(countWords("<details open><summary>Rows are closed</summary><p>hidden here</p></details>"), 3, "counted as if closed");
  assert.equal(countWords("<details><summary>A</summary>b</details> c <details><summary>D</summary>e</details>"), 3);
});
