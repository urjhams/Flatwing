// The eval of the second reader (ANSWERS-11, part D):
//   node --env-file=<.env.local> eval/reader/run.mjs          every candidate, three runs, writes docs/evidence/model-eval.md
//   node --env-file=<.env.local> eval/reader/run.mjs --list   Otari's chat models and their prices, no model call
// Keys: OTARI_API_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN. They go into the Authorization header and nowhere else.
// Without Cloudflare keys: EVAL_RELAYS='{"<model>":"http://127.0.0.1:8791/v1"}' asks a Workers AI model through a relay
// that runs here ("wrangler dev --var LISTING_MODEL:<model>" in sites/relay), as a page does: task "read a listing".
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { thisFlat, readInput } from "../../sites/flatwing/js/read_input.js";
import { listedYear } from "../../sites/flatwing/js/rent_agent.js";
import { readFlatFile } from "../../sites/flatwing/js/ui/read_file.js";
import { CANDIDATES, OPEN } from "./candidates.mjs";

/** The module of part B: prompt, lines sent, checks, merge. Until it is there, the stand-in. */
export const PART_B = new URL("../../sites/flatwing/js/listing/read/second_reader.js", import.meta.url);
export const partB = () => import(existsSync(PART_B) ? PART_B : "./stand_in.mjs");

export const FIELDS = ["rent", "service", "heat", "warm", "size", "rooms", "floor", "floors", "year", "ready", "address"];
export const RUNS = 3;
export const SLOW_MS = 6000; // after this the page keeps what the rules found
const TIMEOUT_MS = 30000, MAX_TOKENS = 1200;
export const LIMITS = { otariUsd: 1, neuronsADay: 4000, stopAt: 0.8 };
const NEURON_USD = 0.011 / 1000;

// ---------------------------------------------------------------- scoring

const number = (v) => (typeof v === "number" ? v : Number(String(v).replace(/[^\d.,]/g, "").replace(/\.(?=\d{3}(?!\d))/g, "").replace(",", ".")));
const day = (v) => String(v).replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/, (_, d, m, y) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);
const place = (v) => {
  const s = String(v).toLowerCase().replace(/str\.|strasse/g, "straße");
  const street = s.split(",")[0].replace(/\s+/g, "");
  return street + " " + (/\b1\d{4}\b/.exec(s)?.[0] ?? "");
};
export const same = (name, got, expected) => name === "address" ? place(got) === place(expected)
  : name === "ready" ? day(got) === day(expected)
  : Math.abs(number(got) - number(expected)) < 0.005;

const zero = () => ({ right: 0, missing: 0, wrong: 0 });
/** Counts { field: value } against the expected values into `into`. A value where none is expected is wrong. */
export function score(values, expected, into = zero()) {
  for (const name of FIELDS) {
    const got = values[name], want = expected[name];
    if (got === undefined || got === null || got === "") { if (want !== undefined) into.missing++; }
    else if (want !== undefined && same(name, got, want)) into.right++;
    else into.wrong++;
  }
  return into;
}
const valuesOf = (claims) => Object.fromEntries(Object.entries(claims).map(([name, c]) => [name, c?.value]));

// ---------------------------------------------------------------- the rules

/** What the page's rules read: a print from its words, a text as a pasted listing. */
export async function rulesOf(item) {
  if (item.pages) {
    const pages = item.pages.map((p) => ({ ...p, image: null, no: null, words: p.words.map(([text, ...box]) => ({ text, box, confidence: 100 })) }));
    const got = await readFlatFile(new File(["x"], "print.pdf", { type: "application/pdf" }), { readPdf: async () => ({ no: null, pages }) });
    return { text: got.text, facts: got.facts, unsure: got.unsure };
  }
  const said = readInput(thisFlat(item.text)), facts = { ...said.flat };
  const year = listedYear(item.text), a = said.place.address;
  if (year !== undefined) facts.year = year;
  if (a) facts.address = `${a.street} ${a.number ?? ""}${a.suffix ?? ""}, ${a.plz ?? ""} Berlin`;
  return { text: item.text, facts, unsure: {} };
}

export const dataOf = () => ["data", "held"].flatMap((folder) => readdirSync(new URL(folder + "/", import.meta.url)).filter((f) => f.endsWith(".json")).sort()
  .map((f) => ({ ...JSON.parse(readFileSync(new URL(folder + "/" + f, import.meta.url), "utf8")), held: folder === "held" })));

// ---------------------------------------------------------------- money

/** The running sum, kept in a file. `fits` is asked before a call with its worst case, `add` takes what it cost. */
export function spender(file = new URL("spend.json", import.meta.url), today = new Date().toISOString().slice(0, 10)) {
  const sum = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { otariUsd: 0, neurons: {} };
  const cost = (c, input, output) => (input * c[0] + output * c[1]) / 1e6;
  return {
    sum,
    fits: (c, input, output) => c.provider === "otari"
      ? sum.otariUsd + cost(c.usdPerM, input, output) <= LIMITS.otariUsd * LIMITS.stopAt
      : (sum.neurons[today] ?? 0) + cost(c.neuronsPerM, input, output) <= LIMITS.neuronsADay * LIMITS.stopAt,
    /** Returns the cost in dollars. */
    add(c, input, output) {
      let usd;
      if (c.provider === "otari") sum.otariUsd += usd = cost(c.usdPerM, input, output);
      else { const n = cost(c.neuronsPerM, input, output); sum.neurons[today] = (sum.neurons[today] ?? 0) + n; usd = n * NEURON_USD; }
      writeFileSync(file, JSON.stringify(sum) + "\n");
      return usd;
    },
  };
}

// ---------------------------------------------------------------- the calls

const env = process.env;
const otariBase = () => `https://${env.OTARI_API_KEY.startsWith("otk_v1_eu_") ? "eu." : ""}api.otari.ai/api/v1`;
const RELAYS = JSON.parse(env.EVAL_RELAYS ?? "{}");
export const hasKey = (provider, model) => provider === "otari" ? !!env.OTARI_API_KEY : !!(RELAYS[model] || (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN));
const endpoint = (provider) => provider === "otari" ? [otariBase(), env.OTARI_API_KEY]
  : [`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`, env.CLOUDFLARE_API_TOKEN];
const NO_THINKING = { chat_template_kwargs: { enable_thinking: false }, enable_thinking: false };

/** One chat call: { content, input, output, thought, plain }, or throws with .status. Nothing of a failed answer is kept. */
export async function call(c, messages) {
  if (RELAYS[c.model]) return viaRelay(RELAYS[c.model], c, messages);
  const [base, key] = endpoint(c.provider);
  const post = (extra) => fetch(base + "/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({ model: c.model, messages, temperature: 0, max_tokens: MAX_TOKENS, ...extra }),
  });
  let res = await post(c.plain ? {} : NO_THINKING);
  // a model that refuses the switch for thinking is asked once without it, and from then on only so
  if (res.status === 400 && !c.plain) { c.plain = true; res = await post({}); }
  if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { status: res.status });
  const body = await res.json(), message = body.choices?.[0]?.message ?? {};
  return { content: message.content ?? "", input: body.usage?.prompt_tokens, output: body.usage?.completion_tokens, thought: !!(message.reasoning_content || message.reasoning) };
}

/** The same call as a page makes it. The relay cuts an answer at 700 tokens and gives a model 5 seconds. */
async function viaRelay(base, c, [system, user]) {
  const res = await fetch(base + "/read-listing", {
    method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify({ system: system.content, lines: user.content.split("\n") }),
  });
  if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { status: res.status });
  const body = await res.json();
  if (body.model !== c.model) throw new Error("the fallback answered"); // this model failed or took over 5 seconds
  return { content: body.content, input: body.usage?.prompt_tokens, output: body.usage?.completion_tokens, thought: false };
}

const priceOf = (m) => {
  const p = m.pricing ?? m, per = (a, b) => p[a] !== undefined ? Number(p[a]) : p[b] !== undefined ? Number(p[b]) * 1e6 : undefined;
  const input = per("input_price_per_million", "prompt"), output = per("output_price_per_million", "completion");
  return input >= 0 && output >= 0 ? [input, output] : undefined;
};
/** From Otari's list: the named candidates get their price, and up to two open-weight chat models are added. */
export function otariPicks(models, named) {
  const chat = models.filter((m) => (m.type ?? "chat") === "chat").map((m) => ({ model: m.id, usdPerM: priceOf(m) }));
  const withPrice = named.map((c) => c.provider === "otari" ? { ...c, usdPerM: chat.find((m) => m.model === c.model)?.usdPerM } : c);
  // "fits the price": one candidate's worst case for a whole eval is at most a quarter of the dollar
  const worst = (m) => 15 * RUNS * (1500 * m.usdPerM[0] + MAX_TOKENS * m.usdPerM[1]) / 1e6;
  const open = chat.filter((m) => m.usdPerM && OPEN.test(m.model) && !named.some((c) => c.model === m.model) && worst(m) <= 0.25).sort((a, b) => worst(a) - worst(b));
  const picks = [];
  for (const m of open) if (picks.length < 2 && !picks.some((p) => p.family === OPEN.exec(m.model)[1].toLowerCase())) picks.push({ ...m, family: OPEN.exec(m.model)[1].toLowerCase(), name: m.model, provider: "otari" });
  return [...withPrice, ...picks];
}
export const otariModels = async () => {
  const res = await fetch(otariBase() + "/models", { headers: { authorization: "Bearer " + env.OTARI_API_KEY }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error("Otari /models: HTTP " + res.status);
  return (await res.json()).data;
};

// ---------------------------------------------------------------- the runs

const STOP = new Set([401, 402, 403, 429]); // no key, no credit, over the limit: that provider is done, no retry

/** Runs every candidate RUNS times over the data. `ask` is `call`, or a stand-in. */
export async function evaluate({ data, candidates, module, ask = call, spend, runs = RUNS, now = () => performance.now() }) {
  const items = [];
  for (const item of data) items.push({ ...item, rules: await rulesOf(item) });
  const rules = { name: "rules only", model: "-", complete: true, page: zero(), held: zero(), raw: null, checked: null, quotes: 0, times: [], usd: 0, calls: 0, failed: 0, note: "" };
  for (const { rules: r, expected, held } of items) for (let i = 0; i < runs; i++) { score(r.facts, expected, rules.page); if (held) score(r.facts, expected, rules.held); }
  const rows = [rules], stopped = {};
  for (const c of candidates) {
    const row = { name: c.name, model: c.model, complete: true, page: zero(), held: zero(), raw: zero(), checked: zero(), quotes: 0, times: [], usd: 0, calls: 0, failed: 0, note: "" };
    rows.push(row);
    const skip = (why) => { row.complete = false; row.note = why; };
    if (c.notRun) { skip(c.notRun); continue; }
    if (c.provider === "otari" && !c.usdPerM) { skip("no price in Otari's list, not called"); continue; }
    each: for (let run = 0; run < runs; run++) {
      for (const { rules: r, expected, held } of items) {
        if (stopped[c.provider]) { skip(stopped[c.provider]); break each; }
        const lines = module.linesToSend(r.text), messages = module.messagesOf(lines);
        const worst = JSON.stringify(messages).length; // a token holds at least one character
        if (!spend.fits(c, worst, MAX_TOKENS)) { skip("stopped at 80% of the spend limit"); break each; }
        const start = now();
        let answer, ms;
        row.calls++;
        try {
          answer = await ask(c, messages);
          ms = now() - start;
          row.times.push(ms);
          row.usd += spend.add(c, answer.input ?? worst, answer.output ?? MAX_TOKENS);
          if (answer.thought) row.note = "it was thinking although asked not to";
        } catch (error) {
          row.failed++;
          row.usd += spend.add(c, worst, 0); // it may have been billed
          if (STOP.has(error.status)) stopped[c.provider] = "stopped: HTTP " + error.status;
        }
        const claims = answer ? module.readAnswer(answer.content) : {};
        const checked = answer ? await module.checkModel(claims, r.text) : {};
        row.quotes += Object.values(claims).filter((x) => x?.quote && !r.text.includes(x.quote)).length;
        score(valuesOf(claims), expected, row.raw);
        score(valuesOf(checked), expected, row.checked);
        // what the page shows: an answer later than SLOW_MS is none; "not sure" counts as missing
        const page = await module.merge(r.facts, r.unsure, ms <= SLOW_MS ? checked : {});
        const shown = Object.fromEntries(Object.entries(page).filter(([, v]) => v.by !== "not sure").map(([name, v]) => [name, v.value]));
        score(shown, expected, row.page);
        if (held) score(shown, expected, row.held);
      }
    }
    if (c.plain && !row.note) row.note = "refused the switch for thinking";
  }
  return rows;
}

// ---------------------------------------------------------------- the choice, fixed before the first run

export const RULE = "A candidate counts only if it ran completely and gave no wrong value after the checks. Of those: the most right values on the page; then a middle answer time of at most 6 seconds; then the price. If rules only has as many right values, the model is left out.";
export const middle = (times) => { const s = [...times].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : undefined; };

export function choose([rules, ...models]) {
  const slow = (r) => (middle(r.times) > SLOW_MS ? 1 : 0);
  const best = models.filter((r) => r.complete && r.failed < r.calls && r.checked.wrong === 0)
    .sort((a, b) => b.page.right - a.page.right || slow(a) - slow(b) || a.usd / a.calls - b.usd / b.calls)[0];
  if (!best) return { winner: null, why: "No candidate ran completely with no wrong value after the checks. The model is left out." };
  if (rules.page.right >= best.page.right) return { winner: null, why: `Rules only is as good (${rules.page.right} right; the best candidate, ${best.name}, ${best.page.right}). The model is left out.` };
  return { winner: best, why: `${best.name} (${best.model}): no wrong value after the checks, ${best.page.right} right on the page against ${rules.page.right} with rules only.` };
}

const three = (s) => s ? `${s.right} / ${s.missing} / ${s.wrong}` : "-";
const seconds = (ms) => ms === undefined ? "-" : (ms / 1000).toFixed(1);
export function report(rows, { date, commit, items, how = "" }) {
  return `# The eval of the second reader

Date: ${date}. Commit: ${commit}. ${items} invented listings, ${RUNS} runs each. Made by \`eval/reader/run.mjs\`.
Cells with three figures are right / missing / wrong, summed over the runs. "Page" is what the visitor gets: rules and checked model together, answers over ${SLOW_MS / 1000} s left out, "not sure" counted as missing.

| Candidate | Model | Model alone, before checks | Model alone, after checks | Page | Page, 5 held apart | Quotes not verbatim | Middle s | Slowest s | USD per listing | Failed calls | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.map((r) => r.raw && !r.calls ? `| ${r.name} | ${r.model} | - | - | - | - | - | - | - | - | - | ${r.note} |` : `| ${r.name} | ${r.model} | ${three(r.raw)} | ${three(r.checked)} | ${three(r.page)} | ${three(r.held)} | ${r.raw ? r.quotes : "-"} | ${seconds(middle(r.times))} | ${r.times.length ? seconds(Math.max(...r.times)) : "-"} | ${r.calls ? (r.usd / r.calls).toFixed(6) : "-"} | ${r.calls ? `${r.failed} of ${r.calls}` : "-"} | ${r.note} |`).join("\n")}

${how ? how + "\n\n" : ""}## Choice rule (written before any run)

${RULE}

## Choice

${choose(rows).why}
`;
}

async function main() {
  if (process.argv.includes("--list")) {
    for (const m of await otariModels()) if ((m.type ?? "chat") === "chat") console.log(m.id, JSON.stringify(priceOf(m) ?? "no price"));
    return;
  }
  const module = await partB();
  let candidates = CANDIDATES;
  if (hasKey("otari")) candidates = otariPicks(await otariModels(), CANDIDATES);
  // a candidate that cannot be asked keeps its row
  candidates = candidates.map((c) => module.STAND_IN ? { ...c, notRun: "not run: part B's module is not there" } : hasKey(c.provider, c.model) ? c : { ...c, notRun: "not run: no key yet" });
  const data = dataOf();
  const rows = await evaluate({ data, candidates, module, spend: spender() });
  const git = (...args) => execFileSync("git", ["-C", fileURLToPath(new URL(".", import.meta.url)), ...args], { encoding: "utf8" }).trim();
  const commit = git("rev-parse", "--short", "HEAD") + (git("status", "--porcelain", "--", "../../sites", ".") ? " (with uncommitted changes)" : "");
  const how = Object.keys(RELAYS).length ? "The Workers AI models were asked through the relay's task \"read a listing\", run on this machine, as a page asks it: an answer is cut at 700 tokens, and a model that takes over 5 seconds counts as a failed call." : "";
  const text = report(rows, { date: new Date().toISOString().slice(0, 10), commit, items: data.length, how });
  console.log(text);
  if (candidates.every((c) => c.notRun)) return void console.log("No model ran: docs/evidence/model-eval.md is not written.");
  mkdirSync(new URL("../../docs/evidence/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../../docs/evidence/model-eval.md", import.meta.url), text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
