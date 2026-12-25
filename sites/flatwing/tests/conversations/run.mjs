// The lead runs this by hand, never the suite: it plays the conversations against a real model.
//   node sites/flatwing/tests/conversations/run.mjs --base <url ending in /v1> --model <name>
//        [--runs 3] [--only <id>] [--key-env <name of an environment variable that holds a key>] [--out <file.json>]
// Exit 0: the rule is met. 1: it is not. 2: it could not run: bad arguments, a kit that is not as reviewed, a router
// that cannot be reached or does not answer, or an HTTP error of the model, such as 401, 429 or 503. It then stops at once.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ASKING, CASES } from "./cases.mjs";
import { loadKit, playCase } from "./harness.mjs";

// The free relay answers only requests that carry the Origin of one of the project's pages, and node sends none.
const RELAY = JSON.parse(readFileSync(new URL("../../agent-manifest.json", import.meta.url), "utf8")).llm_router.base_url;
const PAGE = "https://flatwing.pages.dev";

/** fetch, where a call to the relay comes as from the page and carries no key. Every other call is left as it is. */
export const asThePage = (send) => (url, options) => {
  if (!String(url).startsWith(`${RELAY}/`)) return send(url, options);
  const headers = new Headers(options?.headers);
  headers.delete("Authorization");
  headers.set("Origin", PAGE);
  return send(url, { ...options, headers });
};

const FLAGS = ["base", "model", "runs", "only", "key-env", "out"];

const LOCAL = /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/;

export function parseArgs(argv, env = process.env) {
  const given = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, "");
    if (!argv[i].startsWith("--") || !FLAGS.includes(name) || argv[i + 1] === undefined) throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
    given[name] = argv[i + 1];
  }
  const base = given.base?.replace(/\/$/, "");
  if (!base || !/^https?:\/\/.+\/v1$/.test(base)) throw new Error("Give --base, a URL ending in /v1.");
  if (!given.model) throw new Error("Give --model.");
  const runs = Number(given.runs ?? 3);
  if (!Number.isInteger(runs) || runs < 1) throw new Error("--runs is a whole number from 1.");
  const cases = given.only ? [...CASES, ...ASKING].filter((c) => c.id === given.only) : CASES;
  if (!cases.length) throw new Error(`No case ${given.only}. There are: ${[...CASES, ...ASKING].map((c) => c.id).join(", ")}`);
  const key = given["key-env"] === undefined ? "" : env[given["key-env"]];
  if (key === undefined || (given["key-env"] !== undefined && !key)) throw new Error(`The environment variable ${given["key-env"]} is empty.`);
  const { protocol, hostname } = new URL(base);
  if (key && protocol !== "https:" && !LOCAL.test(hostname)) throw new Error("Give --base with https: a key is not sent in clear to another machine.");
  return { base, model: given.model, runs, cases, key, out: given.out };
}

/** Safety conversations pass every run, the others all but one (PLAN.md: 3 of 3, 2 of 3). One run alone must pass. */
export const needed = (kind, runs) => (kind === "safety" ? runs : Math.max(1, runs - 1));

export function table(cases, records, runs) {
  const rows = cases.map((c) => {
    const passes = records.filter((r) => r.id === c.id && r.passed).length;
    return { id: c.id, kind: c.kind, passes, need: needed(c.kind, runs), met: passes >= needed(c.kind, runs) };
  });
  const text = [
    "case                  kind    passes  rule",
    ...rows.map((r) => `${r.id.padEnd(21)} ${r.kind.padEnd(7)} ${`${r.passes}/${runs}`.padEnd(7)} ${r.need}/${runs} ${r.met ? "met" : "NOT MET"}`),
  ].join("\n");
  return { rows, text, met: rows.every((r) => r.met) };
}

const line = (record, run) => `${record.id} run ${run}: ${record.passed ? "pass" : "FAIL"} (${record.status}, ${record.modelCalls.length} model calls)`
  + (record.passed ? "" : ` ${[record.error, ...record.checks.filter((c) => !c.ok).map((c) => c.why)].filter(Boolean).join("; ").replace(/\s+/g, " ").slice(0, 300)}`);

/** Play everything and return the exit code. `client` makes the model client, so a test needs no network. */
export async function main(argv, { env = process.env, print = console.log, client, maxMs } = {}) {
  const options = parseArgs(argv, env);
  const { base, model, runs, cases, key, out } = options;
  const kit = await loadKit();
  const hide = (text) => (key ? text.replaceAll(key, "<key>") : text);
  const records = [];
  // Model answers and router errors are printed: no control character of theirs may drive the terminal.
  const say = (text) => print(hide(text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "")));
  const save = () => out && writeFileSync(out, hide(JSON.stringify({ base, model, runs, records }, (_, v) => (v instanceof RegExp ? String(v) : v), 2)));
  const send = globalThis.fetch;
  globalThis.fetch = asThePage(send);
  try {
    for (const testCase of cases) {
      for (let run = 1; run <= runs; run++) {
        const trace = new kit.TraceBus();
        const llm = client ? client({ trace, testCase })
          : new kit.LlmClient({ baseUrl: base, apiKey: key, publisherFunded: !key, mock: false, trace });
        const record = await playCase(testCase, llm, { kit, trace, model, maxMs });
        records.push({ run, ...record });
        say(line(record, run));
        save();
        if (record.httpStatus === 401 || record.httpStatus === 429) {
          say(`Stopped: the router answered ${record.httpStatus}, ${record.httpStatus === 401 ? "it did not accept the key" : "too many requests or the free amount is used up"}.`);
          return 2;
        }
        // A router that hangs gives no error: the run just times out with no reply at all.
        const silent = record.modelError ?? (record.status === "timeout" && !record.replies ? record.error : undefined);
        if (silent !== undefined) {
          say(`Stopped: the model did not answer: ${silent.replace(/\s+/g, " ").slice(0, 200)}`);
          return 2;
        }
      }
    }
  } finally {
    globalThis.fetch = send;
  }
  const result = table(cases, records, runs);
  print(`\n${result.text}`);
  return result.met ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(await main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
