// Round 2 of the review of the desk, on the page: who may frame it, what an answer repeats, and how it reads.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact } from "../desk.js";
import { answerHtml, companiesHtml, mount } from "../page.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = read("styles.css").replace(/\/\*[^]*?\*\//g, "");

// BH-048
test("no other site may frame the page with the visitor's key, and the bridge stays frameable", () => {
  const rules = read("_headers").split(/\n(?=\/)/).slice(1).map(rule => rule.split("\n"));
  const closed = rules.filter(([, ...lines]) => lines.some(line => line.includes("frame-ancestors 'none'"))).map(([path]) => path);
  assert.deepEqual(closed, ["/*", "/", "/index.html"]);
});

// BH-048
test("an answer repeats the checked value as text under its heading, also when it could not be read", () => {
  for (const [value, shown] of [
    ["info@degewo.de", "info@degewo.de"],
    ["https://evil.example/a?b=1&c=2", "https://evil.example/a?b=1&amp;c=2"],
    ["<img src=x onerror=a>\"'", "&lt;img src=x onerror=a&gt;&quot;&#39;"],
  ]) {
    const html = answerHtml(checkContact({ value }), value);
    assert.match(html, /<\/h2><p class="value">You checked: <bdi>/);
    assert.ok(html.includes("<bdi>" + shown + "</bdi></p>"), html);
  }
  assert.ok(!answerHtml(checkContact({ value: "" }), "  ").includes("You checked"));
});

// BH-047
test("a long value is repeated whole, because a cut one could hide the host at its end", () => {
  const value = "a".repeat(290) + "@degewo.de.evil.example";
  assert.ok(answerHtml(checkContact({ value }), value).includes("You checked: <bdi>" + value + "</bdi></p>"));
});

// BH-048
test("pressing Check repeats what was typed", () => {
  let submit;
  const elements = Object.fromEntries(["companies", "portal", "check", "value", "company", "answer"].map(id =>
    [id, { innerHTML: "", value: "", addEventListener: (type, listener) => { submit = listener; } }]));
  mount({ getElementById: id => elements[id] });
  elements.value.value = "degewo.de?@evil.example";
  submit({ preventDefault() {} });
  assert.match(elements.answer.innerHTML, /<h2>We could not read this address<\/h2><p class="value">You checked: <bdi>degewo[.]de[?]@evil[.]example<\/bdi>/);
});

// BH-051
test("a repeated value wraps at any letter instead of being cut", () => {
  assert.match(css, /[.]value bdi [{][^}]*overflow-wrap: anywhere/);
});

// BH-051
test("a company's e-mail address has body size, and only its source link is small", () => {
  const card = companiesHtml().split("<article ")[2];
  assert.match(card, /<p><a href="mailto:vermietung@gesobau[.]de">vermietung@gesobau[.]de<\/a> <a class="source"/);
  assert.match(css, /body [{][^}]*font: 17px/);
});

/** The contrast of two #rrggbb colours, as WCAG counts it. */
function contrast(one, two) {
  const light = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16) / 255)
    .map(part => part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4)
    .reduce((sum, part, at) => sum + part * [.2126, .7152, .0722][at], 0);
  const [low, high] = [light(one), light(two)].sort((a, b) => a - b);
  return (high + .05) / (low + .05);
}

// BH-051
test("the assistant's own actions are neutral, and readable on its light card in both schemes", () => {
  const primary = JSON.parse(read("agent-manifest.json")).theme.primary;
  assert.equal(primary, "#111318", "the runtime sets the manifest's colour over the style sheet's");
  const chat = [...css.matchAll(/#agent-app [{]([^}]*)[}]/g)].map(match => match[1]);
  assert.equal(chat.length, 1, "one set of colours for light and dark: the card is light in both");
  assert.match(chat[0], /--ns-primary: #111318; --ns-accent: #111318;/);
  assert.match(chat[0], /background: #ffffff/);
  assert.ok(contrast("#ffffff", primary) > 7);
});
