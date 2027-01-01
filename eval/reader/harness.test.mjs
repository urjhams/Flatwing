// The harness of the eval with stand-in models: its counts, the choice rule, the spend stop, and mine.mjs. No network.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mine } from "./mine.mjs";
import { choose, dataOf, evaluate, otariPicks, report, rulesOf, score, spender } from "./run.mjs";
import * as module from "./stand_in.mjs";

const file = () => pathToFileURL(join(mkdtempSync(join(tmpdir(), "eval-")), "spend.json"));
const model = (name, extra = {}) => ({ name, model: name, provider: "workers", neuronsPerM: [1000, 1000], ...extra });
const ITEM = { id: "x", text: "Kaltmiete: 900 €\nWohnfläche: 50 m²\nZimmer: 2\ndie alte Miete war niedriger", expected: { rent: 900, size: 50, rooms: 2, year: 1990 } };
const answers = (claims) => async () => ({ content: JSON.stringify(claims), input: 100, output: 50 });

test("the data: 15 listings, 5 of them apart, 5 prints with words, the kinds as asked", () => {
  const data = dataOf();
  assert.equal(data.length, 15);
  assert.equal(data.filter((d) => d.held).length, 5);
  assert.equal(data.filter((d) => d.pages).length, 5);
  const kinds = data.reduce((n, d) => ({ ...n, [d.kind]: (n[d.kind] ?? 0) + 1 }), {});
  assert.deepEqual(kinds, { print: 5, pasted: 4, sheet: 3, private: 3 });
});

test("a print's text is what the readers make of its words", async () => {
  for (const item of dataOf().filter((d) => d.pages && !d.held)) assert.equal((await rulesOf(item)).text, item.text, item.id);
});

test("counts: right, missing, wrong; a value where none is expected is wrong", () => {
  assert.deepEqual(score({ rent: "900 €", size: 60, heat: 10, ready: "01.03.2027", address: "Wienerstr. 1, X, 10999 Berlin" },
    { rent: 900, size: 50, rooms: 2, ready: "2027-03-01", address: "Wienerstraße 1, 10999 Berlin" }), { right: 3, missing: 1, wrong: 2 });
});

test("before and after the checks, quotes not verbatim, the page, and a failed call", async () => {
  const claims = { rent: { value: 700, quote: "Kaltmiete: 900 €" }, year: { value: 1990, quote: "built 1990" } };
  const [rules, row] = await evaluate({ data: [ITEM], candidates: [model("m")], module, ask: answers(claims), spend: spender(file()) });
  assert.deepEqual(rules.page, { right: 9, missing: 3, wrong: 0 });
  assert.deepEqual(row.raw, { right: 3, missing: 6, wrong: 3 });
  assert.deepEqual(row.checked, { right: 0, missing: 12, wrong: 0 });
  assert.deepEqual([row.quotes, row.calls, row.failed], [3, 3, 0]);
  assert.deepEqual(row.page, rules.page);
  const [, failed] = await evaluate({ data: [ITEM], candidates: [model("m")], module, ask: async () => { throw new Error("down"); }, spend: spender(file()) });
  assert.deepEqual([failed.calls, failed.failed], [3, 3]);
});

test("an answer after 6 seconds is not on the page", async () => {
  let t = 0;
  const [rules, row] = await evaluate({ data: [ITEM], candidates: [model("m")], module, ask: answers({ year: { value: 1990, quote: "1990" } }), spend: spender(file()), now: () => (t += 7000) });
  assert.deepEqual(row.page, rules.page);
});

test("429 stops the provider at once: no retry, and the next candidate of it is not asked", async () => {
  let calls = 0;
  const ask = async () => { calls++; throw Object.assign(new Error(), { status: 429 }); };
  const [, a, b] = await evaluate({ data: [ITEM], candidates: [model("a"), model("b")], module, ask, spend: spender(file()) });
  assert.equal(calls, 1);
  assert.deepEqual([a.complete, b.complete], [false, false]);
});

test("the spend stop: at 80 percent of the day's neurons and of the dollar no call is made", async () => {
  const path = file();
  writeFileSync(path, JSON.stringify({ otariUsd: 0.8, neurons: { "2027-01-01": 3199 } }));
  const spend = spender(path, "2027-01-01");
  assert.equal(spend.fits(model("w"), 1000, 1200), false);
  assert.equal(spend.fits({ provider: "otari", usdPerM: [0.1, 0.4] }, 10, 10), false);
  assert.equal(spender(path, "2027-01-02").fits(model("w"), 1000, 1200), true);
  let calls = 0;
  const [, row] = await evaluate({ data: [ITEM], candidates: [model("w")], module, ask: async () => { calls++; }, spend });
  assert.equal(calls, 0);
  assert.match(row.note, /80%/);
});

const row = (name, right, { wrong = 0, ms = 1000, usd = 1, complete = true } = {}) =>
  ({ name, model: name, complete, page: { right, missing: 0, wrong: 0 }, held: { right: 0, missing: 0, wrong: 0 }, raw: { right, missing: 0, wrong }, checked: { right, missing: 0, wrong }, times: [ms], usd, calls: 1, failed: 0, quotes: 0, note: "" });

test("the choice rule: no wrong value, then most right, then 6 seconds, then the price", () => {
  const rules = row("rules only", 5);
  const pick = (...models) => choose([rules, ...models]).winner?.name;
  assert.equal(pick(row("wrong", 20, { wrong: 1 }), row("ok", 10)), "ok");
  assert.equal(pick(row("half", 20, { complete: false }), row("ok", 10)), "ok");
  assert.equal(pick(row("more", 11, { usd: 9, ms: 9000 }), row("less", 10)), "more");
  assert.equal(pick(row("slow", 10, { ms: 7000, usd: 0.1 }), row("quick", 10)), "quick");
  assert.equal(pick(row("dear", 10, { usd: 2 }), row("cheap", 10)), "cheap");
  assert.equal(pick(row("no better", 5)), undefined);
  assert.match(choose([rules, row("no better", 5)]).why, /Rules only is as good/);
  assert.match(report([{ ...rules, raw: null, checked: null, calls: 0, times: [] }], { date: "d", commit: "c", items: 1 }), /Choice rule/);
});

test("Otari's list: the named model gets its price, two open chat models of two families that fit it are added", () => {
  const price = (input, output) => ({ pricing: { input_price_per_million: input, output_price_per_million: output } });
  const got = otariPicks([{ id: "alibaba/qwen3.8-flash", type: "chat", ...price(0.1, 0.4) }, { id: "x/llama-a", ...price(0.1, 0.1) }, { id: "x/llama-b", ...price(0.2, 0.2) },
    { id: "x/gpt-oss-20b", ...price(0.3, 0.3) }, { id: "x/mistral-7b", ...price(50, 50) }, { id: "x/gemma-embed", type: "embedding", ...price(0, 0) }, { id: "x/deepseek-y" }],
  [{ name: "q", provider: "otari", model: "alibaba/qwen3.8-flash" }]);
  assert.deepEqual(got.map((c) => c.model), ["alibaba/qwen3.8-flash", "x/llama-a", "x/gpt-oss-20b"]);
  assert.deepEqual(got[0].usdPerM, [0.1, 0.4]);
});

test("mine.mjs on the invented print: field names, values, who and seconds, and nothing of the visitor or the file", async () => {
  const printed = [], sent = [];
  const ask = async (_, messages) => { sent.push(messages.at(-1).content); return { content: '{"rent":{"value":1000,"quote":"Kaltmiete: 1.000 €"}}', input: 10, output: 10 }; };
  const pdf = fileURLToPath(new URL("../../packages/plan-reader/tests/print/portal_print_2.pdf", import.meta.url));
  await mine([pdf, "/nowhere/Erika.pdf"], { module, candidate: model("m"), ask, spend: spender(file()), print: (line) => printed.push(line) });
  assert.equal(sent.length, 1);
  assert.match(printed[0], /^file 1: \d+\.\d s$/);
  assert.ok(printed.includes("  rent: 1000 (both)"), printed.join("\n"));
  assert.equal(printed.at(-1), "file 2: could not be read");
  assert.doesNotMatch(printed.join("\n"), /Erika|Potsdam|pdf/);
});
