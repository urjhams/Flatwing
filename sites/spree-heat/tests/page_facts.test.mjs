// What the page a person reads says, checked against the data the assistant answers from.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUILDINGS } from "../heat-data.js";

const file = name => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const words = html => html.replace(/<!--[^]*?-->|<(script|style)\b[^]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const day = iso => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

test("the page says that the company is invented and the values are samples, with no em dash", () => {
  const text = words(file("index.html"));
  assert.ok(text.includes("Spree Heat and its buildings are invented for a demo."));
  assert.match(text, /sample values/i);
  assert.ok(!text.includes(String.fromCharCode(8212)) && !file("index.html").includes("&mdash;"), "no em dash");
});

test("the page lists each building of the data with its heating and its state", () => {
  const cards = [...file("index.html").matchAll(/<article class="building">[^]*?<\/article>/g)].map(match => words(match[0]).trim());
  const expected = [...BUILDINGS].map(([code, { kind, heating, since }]) =>
    `Building ${code} Heating: ${kind} Now: ${heating === "fault" ? `fault since ${day(since)}` : heating}`);
  assert.deepEqual(cards, expected);
});

test("the seed data has a building that is fine and one with a dated fault", () => {
  const states = [...BUILDINGS.values()];
  assert.ok(states.some(building => building.heating === "running" && building.since === null));
  assert.ok(states.some(building => building.heating === "fault" && /^\d{4}-\d{2}-\d{2}$/.test(building.since)));
});

test("the provider notice and the chat checkbox label are at least 17 px", () => {
  const css = file("styles.css");
  for (const selector of [".assistant .assistant-note", "#agent-app .ns-w-toggle"]) {
    const rules = [...css.matchAll(/^([^{}\n]+)\{([^}]*)\}/gm)].filter(rule => rule[1].trim() === selector);
    const sizes = rules.flatMap(rule => [...rule[2].matchAll(/font-size:\s*(\d+)px/g)].map(size => Number(size[1])));
    assert.ok(sizes.length && sizes.every(size => size >= 17), `${selector}: ${sizes}`);
  }
});

test("the runtime's small print is at least 14 px", () => {
  const css = file("styles.css");
  assert.match(css, /#agent-app \.ns-action-status\s*\{\s*font-size:\s*14px !important;/);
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
