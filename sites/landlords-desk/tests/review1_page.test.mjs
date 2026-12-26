// Round 1 of the review of the desk, on the page: nothing typed leaves it, and nothing is cut or turned into markup.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact } from "../desk.js";
import { answerHtml, mount } from "../page.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

/** The page's elements as far as mount uses them, with every listener it adds. */
function fakePage() {
  const listeners = [];
  const listen = id => (type, listener) => listeners.push({ id, type, listener });
  const elements = Object.fromEntries(["companies", "portal", "check", "value", "company", "answer"].map(id =>
    [id, { id, innerHTML: "", value: "", addEventListener: listen(id) }]));
  const page = { getElementById: id => elements[id], addEventListener: listen("document") };
  const fire = (id, type) => listeners.filter(each => each.id === id && each.type === type)
    .forEach(each => each.listener({ preventDefault() {}, target: elements[id] }));
  return { page, elements, listeners, fire };
}

// BH-047
test("a long paste reaches the check whole, so its first 300 characters are never answered for", () => {
  const value = "a".repeat(290) + "@degewo.de.evil.example";
  assert.equal(value.length, 313);
  assert.equal(checkContact({ value: value.slice(0, 300) }).answer, "official", "the cut value would pass");
  assert.doesNotMatch(read("index.html"), /maxlength/);
  const { page, elements, fire } = fakePage();
  mount(page);
  elements.value.value = value;
  elements.company.value = "any";
  fire("check", "submit");
  assert.equal(elements.answer.innerHTML, answerHtml(checkContact({ company: "any", value }), value));
  assert.match(elements.answer.innerHTML, /<h2>We could not read this address<\/h2>/);
});

// BH-048
test("typing and pressing Check send nothing and load nothing", t => {
  const calls = [];
  const spy = way => function (...args) { calls.push([way, ...args]); };
  const stubbed = [...["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "Image"].map(name => [globalThis, name, spy(name)]),
    [globalThis, "navigator", { sendBeacon: spy("sendBeacon") }]];
  for (const [owner, name, value] of stubbed) {
    const before = Object.getOwnPropertyDescriptor(owner, name);
    Object.defineProperty(owner, name, { configurable: true, writable: true, value });
    t.after(() => before ? Object.defineProperty(owner, name, before) : delete owner[name]);
  }
  const { page, elements, listeners, fire } = fakePage();
  mount(page);
  elements.value.value = "https://evil.example/pixel.png?from=me";
  elements.company.value = "any";
  for (const { id, type } of [...listeners]) fire(id, type);
  for (const type of ["input", "keydown", "keyup", "change", "blur", "submit"]) fire("value", type);
  fire("check", "submit");
  assert.match(elements.answer.innerHTML, /<h2>Ask the company before you reply<\/h2>/);
  assert.deepEqual(calls, []);
  const shown = Object.values(elements).map(each => each.innerHTML).join("");
  assert.doesNotMatch(shown, /<(img|iframe|script|link|video|audio|source|object|embed)\b/i);
  assert.doesNotMatch(read("page.js"), /\.src\s*=|fetch\(|sendBeacon|localStorage|sessionStorage|document\.cookie/);
});

// BH-048
test("the page may connect only to itself, the relay and the key providers", () => {
  const allowed = "connect-src 'self' https://relay.dimi-missing-moon.workers.dev https://api.otari.ai https://eu.api.otari.ai https://generativelanguage.googleapis.com https://api.groq.com https://openrouter.ai https://api.openai.com https://api.anthropic.com";
  const headers = read("_headers");
  for (const path of ["/", "/index.html"]) {
    const rule = headers.split("\n" + path + "\n")[1]?.split("\n")[0] ?? "";
    assert.equal(rule.split(";").map(part => part.trim()).find(part => part.startsWith("connect-src")), allowed, path);
    assert.equal(rule.split("connect-src").length, 2, path + " names connect-src once");
  }
});

// BH-048
test("markup in any field of an answer is shown as text", () => {
  const bad = name => `<img src=x onerror=${name}>"'`;
  const shown = answerHtml({
    answer: bad("kind"), host: bad("host"), sentence: bad("sentence"),
    sources: [{ company: bad("source"), url: bad("sourceurl") }],
    contact_pages: [{ company: bad("contact"), url: bad("contacturl") }],
  });
  assert.doesNotMatch(shown, /<img|onerror=[a-z]+>/);
  for (const name of ["kind", "host", "sentence", "source", "sourceurl", "contact", "contacturl"]) assert.ok(shown.includes("onerror=" + name + "&gt;"), name);
});
