// The candidates of the eval (ANSWERS-11, part D). "rules only" is always the first row. usdPerM: price of a million
// tokens [in, out]. Workers AI bills neurons (0.011 USD per 1,000); Otari's prices are read from its /models list.
import { readFileSync } from "node:fs";
import { INPUT_RATE, OUTPUT_RATE } from "../../sites/relay/src/limits.js";

// today's model: the one the relay answers for
const RELAY = /^const MODEL = '([^']+)'/m.exec(readFileSync(new URL("../../sites/relay/src/worker.js", import.meta.url), "utf8"))[1];

export const CANDIDATES = [
  { name: "Gemma 4 (today's)", provider: "workers", model: RELAY, neuronsPerM: [INPUT_RATE, OUTPUT_RATE] },
  // Neuron rates as on Cloudflare's pricing page, written from memory: check them before the first run.
  { name: "Llama 4 Scout (vision)", provider: "workers", model: "@cf/meta/llama-4-scout-17b-16e-instruct", neuronsPerM: [24545, 77273] },
  { name: "Qwen 3.8 flash", provider: "otari", model: "alibaba/qwen3.8-flash" },
];
// Open-weight families an Otari model id is matched against, for the up to two more candidates.
// ponytail: a name test, as the list is not known to say "open weights"; pin ids here if it picks a wrong one.
export const OPEN = /(llama|mistral(?!-(?:large|medium))|ministral|gemma|gpt-oss|deepseek|glm|phi-|qwen[-\d.]*-\d+(?:\.\d+)?b(?![a-z]))/i;
