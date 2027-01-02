// Lindenhof's answers to a visitor's question, measured with the model Lindenhof really uses (order of 2 January 2027, part A):
//   node eval/owner_answers.mjs --one    the first question once, to try the way (nothing is kept)
//   node eval/owner_answers.mjs          every ready question and ten free ones, five runs each
// It runs the shared read answer_question of sites/lindenhof/owner-share.js as the bridge does: the free relay and the
// model that file names, no key. The relay answers only for its own pages, so the call says it is Lindenhof's page.
// Spree Heat is its own code in this repository (sites/spree-heat/heat-data.js), not its deployed page.
// What is expected stands in sites/lindenhof/tests/fixtures/owner_expected.json and was written before the first run.
// Every run is kept in eval/owner_answers.runs.jsonl, so a second start asks only what is missing. A 429 ends the run.
// Round 2 (after the second check of 2 January 2027 changed the answer code): every question for which the model had
// picked another rule than "a person answers" was asked again, and the dog question with a reply was added. The runs
// of round 1 are whole in eval/owner_answers.round1.jsonl; the runs file keeps of them only the questions where the
// model picked "a person answers" five times, a pick the repair does not touch.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { HOUSE_RULES } from "../sites/lindenhof/house-rules.js";
import { ownerReads, RELAY } from "../sites/lindenhof/owner-share.js";
import { buildingStatus } from "../sites/spree-heat/heat-data.js";

const RUNS = 5, ORIGIN = "https://lindenhof-2zx.pages.dev", PERSON = "a person must answer";
const KEPT = new URL("owner_answers.runs.jsonl", import.meta.url), TABLE = new URL("../docs/evidence/owner-answers.md", import.meta.url);
const { ready, free, replies } = JSON.parse(readFileSync(new URL("../sites/lindenhof/tests/fixtures/owner_expected.json", import.meta.url), "utf8"));
const offered = [...readFileSync(new URL("../sites/flatwing/js/tasks/questions.js", import.meta.url), "utf8").matchAll(/"([^"\n]+\?)"/g)].map((found) => found[1]);
const lacks = offered.filter((question) => !ready.some((one) => one.question === question));
if (lacks.length) throw new Error("No expected answer for: " + lacks.join(" | "));
const FALLBACK = HOUSE_RULES.find((rule) => rule.fallback).text, HEAT = HOUSE_RULES.find((rule) => rule.onward).text;

/** right, person (a person must answer although a rule covers it) or wrong. */
function judge({ rule, answer }, given) {
  const person = given.answer === PERSON && given.rule === FALLBACK && !given.statement;
  if (rule === null) return person ? "right" : "wrong";
  if (person) return "person";
  // Spree Heat's own data of building LH-1: gas, running.
  const heat = rule !== HEAT || given.statement === `Spree Heat says on ${given.as_of} that building LH-1 has gas heating and that it is running.`;
  return given.rule === rule && given.answer === answer && heat ? "right" : "wrong";
}

const same = (run, one) => run.question === one.question && run.reply === one.reply;
const kept = () => (existsSync(KEPT) ? readFileSync(KEPT, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);

function table() {
  const runs = kept().filter((run) => run.result), all = [...ready, ...free, ...replies];
  const cell = (one, result) => runs.filter((run) => same(run, one) && run.result === result).length;
  const again = all.filter((one) => runs.some((run) => same(run, one) && run.round === 2));
  const sum = (result) => runs.filter((run) => run.result === result).length;
  const days = [...new Set(runs.map((run) => run.at.slice(0, 10)))].join(", "), models = [...new Set(runs.map((run) => run.model))].join(", ");
  const missing = all.length * RUNS - runs.length, failed = kept().length - runs.length;
  const backs = [...new Set(runs.filter((run) => run.given.question).map((run) => `${run.question} -> ${run.given.question}`))];
  const shows = (one) => (one.rule === null ? "a person must answer" : `${one.answer ? one.answer + ": " : ""}${one.rule}`);
  const row = (one, kind) => `| ${one.question}${one.reply ? ` (reply to the question back: ${one.reply})` : ""} | ${kind} | ${shows(one)} | ${cell(one, "right")} | ${cell(one, "person")} | ${cell(one, "wrong")} |`;
  return `# Lindenhof's answers to a visitor's question, with the real model

Date: ${days}. Model: ${models}, through the free relay ${RELAY} (the router of sites/lindenhof/agent-manifest.json), no key.
Made by \`eval/owner_answers.mjs\`: the shared read \`answer_question\` of sites/lindenhof/owner-share.js for the flat WS-101, as Lindenhof's bridge runs it, with the relay's limit of 5 seconds for a model call. Spree Heat was its own code in this repository (sites/spree-heat/heat-data.js), not its deployed page.
${all.length} questions (${ready.length} ready, ${free.length} free, ${replies.length} with a reply), ${RUNS} runs each: ${runs.length} of ${all.length * RUNS} runs measured${missing ? `, ${missing} missing` : ""}. ${failed} more call${failed === 1 ? "" : "s"} got no answer of the model (refused, failed or late) and count${failed === 1 ? "s" : ""} nowhere.
What is expected was written before the first run: sites/lindenhof/tests/fixtures/owner_expected.json. Every run is in eval/owner_answers.runs.jsonl.
Two rounds. The answer code changed after a second check, so ${again.length} questions were asked again with the new code (round 2): every question for which the model had picked another rule than "a person answers" in round 1, and the new one with a reply. The other ${all.length - again.length} rows are of round 1: there the model picked "a person answers" in every run, and the new code does the same with that pick as the old. Round 1 whole: eval/owner_answers.round1.jsonl.

"Right": the expected house rule, letter for letter, with the expected answer word or none; where no rule covers the question, "a person must answer". "A person must answer" counts in its own column where a rule does cover the question. Everything else is wrong.

| Question | Kind | Expected | Right | A person must answer | Wrong |
|---|---|---|---|---|---|
${[...ready.map((one) => row(one, "ready")), ...free.map((one) => row(one, "free")), ...replies.map((one) => row(one, "reply"))].join("\n")}
| **Sum** | | | **${sum("right")}** | **${sum("person")}** | **${sum("wrong")}** |
${backs.length ? `
Questions back, in the model's words (shown under the answer; code keeps one sentence that ends with a question mark):

${backs.map((one) => `- ${one}`).join("\n")}
` : "\nThe model asked no question back.\n"}`;
}

async function main() {
  const one = process.argv.includes("--one");
  let call = {};
  const fetch = async (url, init) => {
    call = { model: JSON.parse(init.body).model };
    try {
      const reply = await globalThis.fetch(url, { ...init, headers: { ...init.headers, Origin: ORIGIN } });
      call.status = reply.status;
      if (reply.ok) call.text = reply.clone().text();
      return reply;
    } catch (error) {
      call.status = error.name; // late, or no way to the relay
      throw error;
    }
  };
  const connect = async () => ({ connect: async () => {}, dispose() {}, request: async (type, payload) => buildingStatus(payload.args) });
  const read = ownerReads({ fetch, connect }).find((found) => found.name === "answer_question");
  let fails = 0;
  each: for (let run = 1; run <= (one ? 1 : RUNS); run++) {
    for (const expected of one ? ready.slice(0, 1) : [...ready, ...free, ...replies]) {
      const { question, reply } = expected;
      if (!one && kept().filter((found) => same(found, expected) && found.result).length >= run) continue;
      const given = await read.execute({ ref: "WS-101", question, reply });
      const entry = { at: new Date().toISOString(), question, reply, model: call.model, round: 2 };
      if (one) { console.log(call.status, JSON.stringify(given)); return; }
      if (call.status !== 200) {
        appendFileSync(KEPT, JSON.stringify({ ...entry, failed: call.status }) + "\n");
        console.log(`no answer of the model (${call.status}): ${question}`);
        if (call.status === 429) { console.log("429: stopped. What was measured is kept; start again later."); break each; }
        if (++fails === 3) { console.log("three calls without an answer: stopped."); break each; }
        continue;
      }
      // What the model said, from the relay's stream.
      const said = (await call.text).split("\n").map((line) => { try { return JSON.parse(line.slice(5)).choices[0].delta.content ?? ""; } catch { return ""; } }).join("");
      const result = judge(expected, given);
      appendFileSync(KEPT, JSON.stringify({ ...entry, said, given, result }) + "\n");
      console.log(`${result}: ${question} -> ${said.replace(/\s+/g, " ")}`);
    }
  }
  writeFileSync(TABLE, table());
  console.log(table());
}

await main();
