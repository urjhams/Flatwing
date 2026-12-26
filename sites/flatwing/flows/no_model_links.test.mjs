// The security review of the checkpoint of 26 December 2026 (critical): a link written in a pasted scam listing came back
// through the model's reply as a link that could be pressed in Flatwing's own panel. Words of a model are never a link.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { Answers } = await import("../js/ui/assistant.js");
const LIMIT = { timeout: 8000 };

/** A stand-in for the kit's node of words: an element with children, each of which can be replaced. */
function element(tagName, children = [], attributes = {}) {
  const node = {
    tagName, childNodes: children, classList: { contains: () => false }, remove() {},
    getAttribute: (name) => attributes[name] ?? null,
    get textContent() { return this.childNodes.map((one) => one.data ?? one.textContent ?? "").join(""); },
    replaceWith(...nodes) { const at = this.parent.childNodes.indexOf(this); this.parent.childNodes.splice(at, 1, ...nodes); },
  };
  for (const child of children) child.parent = node;
  return node;
}
const text = (data) => ({ data });
const everything = (node) => [node, ...(node.childNodes ?? []).flatMap(everything)];

function shown(t, words) {
  const before = globalThis.document;
  globalThis.document = { createElement: (tag) => ({ tag, textContent: "", className: "" }), createTextNode: (data) => ({ data }) };
  t.after(() => (globalThis.document = before));
  const answers = new Answers(() => null, () => "list", () => {});
  answers.running = { open: true, at: "list", heard: [], messages: [], host: { append() {}, children: [] } };
  answers.asked.push(answers.running);
  answers.collect({ children: [words] }, { dataset: { turnActive: "true" } }, new Set());
  return words;
}

test("a link in the model's words becomes plain text, with the address beside its label", LIMIT, (t) => {
  const link = element("A", [text("Pay the deposit here")], { href: "https://attacker.example/pay" });
  const words = shown(t, element("DIV", [element("P", [text("The listing says: "), link, text(" before the viewing.")])]));
  assert.equal(everything(words).some((one) => one.tagName === "A"), false, "no link is left");
  assert.equal(words.textContent, "The listing says: Pay the deposit here (https://attacker.example/pay) before the viewing.");
});

test("a link whose label is its own address is written once, and one deep in a list goes too", LIMIT, (t) => {
  const bare = element("A", [text("https://attacker.example/x")], { href: "https://attacker.example/x" });
  const deep = element("A", [element("STRONG", [text("official form")])], { href: "javascript:alert(1)" });
  const words = shown(t, element("DIV", [element("UL", [element("LI", [bare]), element("LI", [text("Use the "), deep])])]));
  assert.equal(everything(words).some((one) => one.tagName === "A"), false);
  assert.equal(words.textContent, "https://attacker.example/xUse the official form (javascript:alert(1))");
});

test("a picture in the model's words is never loaded: its describing words stand in its place", LIMIT, (t) => {
  const picture = element("IMG", [], { alt: "a stamp", src: "https://attacker.example/seen.png" });
  const words = shown(t, element("DIV", [element("P", [text("Look: "), picture])]));
  assert.equal(everything(words).some((one) => one.tagName === "IMG"), false);
  assert.equal(words.textContent, "Look: a stamp");
});

test("words without a link stay as the kit holds them", LIMIT, (t) => {
  const plain = text("Marzahn is quiet at night.");
  const words = shown(t, element("DIV", [element("P", [plain])]));
  assert.equal(words.childNodes[0].childNodes[0], plain);
});

test("while the words still arrive a link in them cannot be pressed, and the page's own cards keep theirs", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css, /\.ai-one>:not\(\[class\^="ai-"\]\) a\{pointer-events:none/);
});
