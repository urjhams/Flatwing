// What the page a person reads says, checked against the data the assistant answers from.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UNITS } from "../unit-data.js";

const file = name => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

// BH-009
test("the page gives the floor and bedroom side that the data holds", () => {
  const text = file("index.html").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const flat = UNITS.get("WS-101");
  assert.ok(text.includes(`Floor: ${flat.floor} Bedroom: to the ${flat.bedroom} `));
});

test("the provider notice and the chat checkbox label are at least 17 px", () => {
  const css = file("styles.css");
  for (const selector of [".assistant .assistant-note", "#agent-app .ns-w-toggle"]) {
    const rules = [...css.matchAll(/^([^{}\n]+)\{([^}]*)\}/gm)].filter(rule => rule[1].trim() === selector);
    const sizes = rules.flatMap(rule => [...rule[2].matchAll(/font-size:\s*(\d+)px/g)].map(size => Number(size[1])));
    assert.ok(sizes.length && sizes.every(size => size >= 17), `${selector}: ${sizes}`);
  }
});

// The runtime writes its own stylesheet after this one, with class selectors only, so a rule here
// wins by carrying the #agent-app id.
test("every button and field of the assistant is large enough to read, and no rule makes one smaller", () => {
  const css = file("styles.css").replace(/\/\*[^]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => {
    const size = body.match(/font-size:\s*(\d+)px/);
    return size ? selectors.split(",").map(selector => [selector.trim(), Number(size[1])]) : [];
  });
  for (const [control, least] of [["button", 14], ["input", 16], ["select", 16], ["textarea", 16]]) {
    assert.ok(rules.some(([selector, size]) => selector === `#agent-app ${control}` && size >= least), `no rule for ${control}`);
    const last = new RegExp(`(^|\\s)${control}(?![\\w-])[^\\s]*$`);
    for (const [selector, size] of rules) {
      if (selector.startsWith("#agent-app") && last.test(selector)) assert.ok(size >= least, `${selector}: ${size} px`);
    }
  }
});
