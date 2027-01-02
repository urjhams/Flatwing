// Part B on the real js/ui/dom.js: a file that is added is read a second time by the model, but not with a saved own key.
// Stand-ins for the reader of the file and for the relay: no network, no real model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { soon, visit } from "./bh_26_page.mjs";

const RESULT = { facts: { rent: 1000 }, unsure: {}, streets: [], plan: null, pictures: undefined, why: null, text: "Kaltmiete: 1.000 €\nBaujahr: 1962" };
globalThis.__readFlatFile = async () => RESULT;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "./read_file.js" && context.parentURL?.includes("/js/ui/dom.js")
    ? { url: "data:text/javascript,export const readFlatFile = (...a) => globalThis.__readFlatFile(...a); export const readPlanSheet = async () => ({});", shortCircuit: true } : next(specifier, context)),
});

for (const keyed of [false, true]) {
  test(keyed ? "part B: with a saved own key a file's text is not sent to the relay" : "part B: a file that is added is sent to the relay once, and its row says what the model read", async (t) => {
    const page = await visit(t);
    const { AssistantMount } = await import("../js/ui/assistant.js");
    AssistantMount.keyed = keyed;
    t.after(() => (AssistantMount.keyed = false));
    const sent = [];
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("agent-manifest.json")) return { ok: true, json: async () => ({ llm_router: { base_url: "https://relay.example/v1" } }) };
      if (String(url).endsWith("/read-listing")) sent.push(JSON.parse(init.body).lines);
      return { ok: true, status: 200, json: async () => ({ content: JSON.stringify({ year: { value: 1962, quote: "Baujahr: 1962" } }) }) };
    };
    await page.fire("change", { target: { id: "files", files: [{ name: "print.pdf" }] } });
    await soon();
    assert.deepEqual(sent, keyed ? [] : [["Kaltmiete: 1.000 €", "Baujahr: 1962"]]);
    assert.equal(/read by the AI model/.test(page.all()), !keyed, "the row");
  });
}

test("the page starts without the street register: no JSON file is in what dom.js imports at once", () => {
  const seen = new Set(), found = [];
  const walk = (url) => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    if (url.pathname.endsWith(".json")) return found.push(url.pathname);
    for (const [, specifier] of readFileSync(url, "utf8").matchAll(/^(?:import|export)\b(?:[^"';()]*?\bfrom)?\s*["'](\.[^"']+)["']/gm)) walk(new URL(specifier, url));
  };
  walk(new URL("../js/ui/dom.js", import.meta.url));
  assert.ok(seen.size > 20, "premise: the imports were followed");
  assert.deepEqual(found, []);
});
