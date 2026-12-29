// Counts what a visitor's question costs the free relay, before any real model is asked. The flows run on the real page
// actions with the kit's runtime, as the conversation tests do, and with its scripted model: no network, no neurons.
//   node sites/flatwing/scripts/measure_calls.mjs            prints each request and the table
//   node sites/flatwing/scripts/measure_calls.mjs --write    also writes docs/agent/MODEL_BUDGET.md
// The behaviour is in ../flows/budget.test.mjs.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ADDRESS_NEURONS, CALLS_A_DAY, DAY_NEURONS, worstNeurons } from "../../relay/src/limits.js";
import relay from "../../relay/src/worker.js";
import { page } from "../agents/page_link.js";
import { recent } from "../js/ui/assistant.js";
import { turnLlm } from "../js/ui/turn.js";
import { partners } from "../js/ui/partners.js";
import { createState, routeOf } from "../js/ui/store.js";
import { loadKit, playCase } from "../tests/conversations/harness.mjs";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const ANSWER = "x".repeat(500); // an assumed answer of 500 characters
const READ = { tool: "website_get_comparison" };
const chars = (value) => JSON.stringify(value).length;

/** What the relay would reserve for a request: its own code builds what goes to the model, its own formula counts it. */
export async function reserved(body) {
  let input;
  const statement = { bind: () => statement, run: async () => ({ meta: { changes: 0 } }), first: async () => 1 };
  const env = { DB: { prepare: () => statement }, AI: { run: async (_, given) => ((input = given), new Response("data: [DONE]\n\n").body) } };
  const reply = await relay.fetch(new Request("https://relay.example/v1/chat/completions", {
    method: "POST", headers: { Origin: "http://localhost" }, body: JSON.stringify(body),
  }), env);
  if (!input) throw new Error(`The relay refused the request: ${await reply.text()}`);
  return worstNeurons(new TextEncoder().encode(JSON.stringify(input)).length, input.max_completion_tokens);
}

/** Lindenhof's site as it answers about pets; the visitor presses "Send it". */
const COMPANY = { confirm: "send", partner: ({ refs }) => refs.map((ref) => ({ ref, known: true, pets: "one cat is fine, ask us before you bring a dog", as_of: "2026-12-22" })) };
const LOUD = "How loud is it at night in the Kreuzberg flat?";
export const FLOWS = [
  { id: "question", title: "One question about a flat, the first of a visit", turns: [LOUD], steps: [READ, { text: ANSWER }] },
  { id: "fifth", title: "The fifth question in a row", turns: Array(5).fill(LOUD), steps: Array(5).fill([READ, { text: ANSWER }]).flat() },
  {
    id: "company", title: "A question to a company in words only the model understands, with the card and \"Send it\"",
    turns: ["Could the company of the Kreuzberg flat tell me if a second cat would be fine?"],
    steps: [READ, { tool: "website_ask_owner", arguments: { flat: "kreuzberg", fact: "pets" } }, { text: ANSWER }], ...COMPANY,
  },
  {
    // The guide hands over to rent_checker, which checks, asks the company for the year and explains the new result.
    id: "rent", title: "One rent check with a missing year, in words only the model understands, with the card and \"Send it\"",
    turns: ["My neighbour pays much less than the Kreuzberg flat asks. Can you find out what is missing to compare it?"],
    steps: [
      READ, { tool: "rent_checker", arguments: { request: "kreuzberg: the visitor asks what is missing to compare the rent." } },
      { tool: "website_rent_check", arguments: { flat: "kreuzberg" } }, { tool: "website_rent_ask", arguments: { flat: "kreuzberg", what: "built" } }, { text: ANSWER }, { text: ANSWER },
    ],
    confirm: "send", partner: ({ refs }) => refs.map((ref) => ({ ref, known: true, built: 1895, as_of: "2026-12-22" })),
  },
  {
    // It is not about a flat, so the guide hands it to other_sites without reading the ranking first.
    id: "register", title: "A question to the registration guide through the assistant, with the card and \"Send it\"",
    turns: ["I am from India and work here. What do I need to register my address after moving in?"],
    steps: [
      { tool: "other_sites", arguments: { request: "Registering an address, non-EU citizen, employee" } },
      { tool: "website_ask_registration_guide", arguments: { group: "non_eu", activity: "employee" } }, { text: ANSWER }, { text: ANSWER },
    ],
    confirm: "send",
    // A stand-in for the guide's answer: its own words are not known here.
    register: { ok: true, applies: true, deadline: { text: "Sample deadline." }, documents: Array(4).fill({ en: "Sample document" }), sources: [{ title: "Sample law page", url: "https://law.example/anmeldung" }] },
  },
];
// A question about the flat that is open: the page's facts go with it, so the scripted model answers at once. That a real
// model does so is not measured. BEFORE.open is what it cost when the model read the ranking first.
export const OPEN_FLOW = { id: "open", title: "One question about the open flat, answered from the page's facts", open: "kreuzberg", turns: ["Is this flat quiet enough for a light sleeper, and is the rent okay?"], steps: [{ text: ANSWER }] };
// What one call would send if rent_checker itself listed GUTHMANN's MCP server: the runtime offers all of its tools, 37
// with about 59,000 characters (tools/list, read once on 25 December 2026).
export const SERVER = { tools: 37, characters: 59_000 };
export async function withServer(request) {
  const each = Math.ceil(SERVER.characters / SERVER.tools), empty = { type: "function", function: { name: "t", description: "" } };
  const tools = Array.from({ length: SERVER.tools }, () => ({ ...empty, function: { name: "t", description: "x".repeat(each - chars(empty) - 1) } }));
  const total = request.total + chars(tools);
  const refused = await reserved({ model: MODEL, messages: [{ role: "user", content: "x".repeat(request.total) }], tools }).then(() => null, (error) => error.message);
  return { total, neurons: worstNeurons(total, 700), refused };
}
/** Questions the page's own code answers: no request at all. */
export const BY_CODE = ["Ask its company whether my cat is allowed", "Which flat is first?", "Show the ranking", "Why is Kreuzberg first?", "A short commute does not matter to me", "Does the Karlshorst listing fit its house?", "Is the rent of Kreuzberg fair?"];

/** Play one flow. Returns the requests of each turn: their parts in characters, and the neurons the relay reserves. */
export async function play(flow) {
  const kit = await loadKit();
  const model = new kit.ScriptedModel(flow.steps);
  const turns = flow.turns.map(() => []);
  // The page's facts go with each question, as on the page (js/ui/turn.js).
  const counted = {
    async chat(request) {
      const [system, ...rest] = request.messages;
      // The turns before this one, then the visitor's question and what its tools returned.
      const at = rest.findLastIndex((m) => m.role === "user"), turn = rest.slice(0, at).filter((m) => m.role === "user").length;
      // The page hands the kit only the last messages (assistant.js); the harness hands it all of them.
      const earlier = recent(rest.slice(0, at));
      const messages = [system, ...earlier, ...rest.slice(at)], { tools } = request;
      turns[turn].push({
        system: system.content.length, tools: chars(tools), history: earlier.length ? chars(earlier) : 0, turn: chars(rest.slice(at)), total: chars({ messages, tools }),
        neurons: await reserved({ model: MODEL, messages, tools, stream: true, tool_choice: "auto" }),
      });
      return model.chat(request);
    },
  };
  const facts = turnLlm(counted);
  const llm = {
    chat(request) {
      page.inTurn = true; // as during a turn of the page
      if (flow.open) page.update({ ...page.get(), at: flow.open });
      return facts.chat(request);
    },
  };
  const real = partners.register;
  if (flow.register) partners.register = async () => structuredClone(flow.register);
  const run = await playCase({ id: flow.id, kind: "other", start: { samples: ["kreuzberg", "karlshorst", "marzahn"], pasted: [] }, confirm: "agree", checks: [], ...flow }, llm, { kit, maxMs: 20_000 }).finally(() => (partners.register = real));
  if (run.status !== "done") throw new Error(`${flow.id}: ${run.error}`);
  return turns;
}

export async function measure() {
  const flows = [];
  for (const flow of FLOWS) flows.push({ ...flow, played: await play(flow) });
  const byCode = BY_CODE.map((line) => ({ line, route: routeOf(createState(), line) }));
  const open = await play(OPEN_FLOW);
  return { flows, open, byCode, server: await withServer(flows.find(({ id }) => id === "rent").played[0][2]) };
}

// ---- one exchange with a partner's network ----
// The two networks: lindenhof_homes and registration_desk.
// The partner's own two calls, [characters, neurons reserved] of each: the kit's runtime built them from the network files
// that the partners published, copy of 27 December 2026, and reserved() counted them. The second call of the guide holds
// its reply to get_requirements, assumed at 4,000 to 7,000 characters.
const PARTNERS = [
  { name: "Lindenhof Homes", calls: [[[7643, 95]], [[8188, 100]]] },
  { name: "Ankommen registration guide", calls: [[[6784, 87]], [[11141, 127], [14141, 154]]] },
];

/**
 * Our own calls of one exchange, on the real page with stand-ins for both sites: [{ total, neurons }]. Four where the
 * guide hands over; three with `byPage`, where it answers alone and the page hands over (js/ui/turn.js).
 */
export async function exchange({ byPage = false } = {}) {
  // Loaded here: it stands in for the document and the runtime of this process.
  const { call, LINDENHOF, visit } = await import("../flows/a2a_stand_in.mjs");
  const question = "Is there a bike room in the building?", undo = [];
  try {
    const asks = byPage ? [ANSWER] : [call("other_sites", { request: question }), ANSWER], count = byPage ? 3 : 4;
    const shown = await visit({ after: (restore) => undo.push(restore) }, { asks, sites: [call(LINDENHOF.tool, { request: question }), ANSWER], words: ANSWER });
    await shown.press("open", "kreuzberg");
    await shown.ask(question);
    await shown.answerCard("allow");
    const ours = shown.modelCalls.filter((one) => one.who === "guide" || one.who === "sites");
    if (ours.length !== count) throw new Error(`the exchange took ${ours.length} calls of ours, not ${count}`);
    return await Promise.all(ours.map(async ({ who, body }) => ({ who, total: chars({ messages: body.messages, tools: body.tools }), neurons: await reserved(body) })));
  } finally {
    for (const restore of undo) restore();
  }
}

// The live test of 28 December 2026 on the public site: what the responses of the real model themselves reported.
const LIVE = { calls: 13, neurons: 223.42 };

/** The path the page starts itself: three calls of ours, and two of the partner's where one is asked. */
const byPageSection = (ours) => {
  const [front, sites, again] = ours;
  const rows = PARTNERS.map(({ name, calls }) => {
    const span = (part) => [...new Set([0, -1].map((at) => sum(calls.map((one) => one.at(at)[part]))))];
    const both = (part) => span(part).map((figure) => n(figure + sum(ours.map((r) => r[part === 0 ? "total" : "neurons"])))).join(" to ");
    return `| ${name}, started by the page | ${both(0)} | ${both(1)} |`;
  });
  return `### Where the page hands over itself

The guide answers without other_sites and the page has no source for the question: the page starts other_sites itself (\`js/ui/turn.js\`). The guide is not asked again, so an exchange takes 5 model calls. This is one trigger for any question with a question mark that the page has no line and no topic for: other_sites decides, so also a greeting or a question about the assistant itself now costs one more call, a short one, and shows no card. Where other_sites calls no partner, the question takes 2: the guide (${front.neurons} reserved) and other_sites (${sites.neurons} reserved).

| Our call | Characters | Neurons reserved |
|---|---|---|
| The guide answers alone | ${n(front.total)} | ${front.neurons} |
| other_sites calls the partner | ${n(sites.total)} | ${sites.neurons} |
| other_sites reads the quote | ${n(again.total)} | ${again.neurons} |

| With | Characters, all 5 calls | Neurons reserved, all 5 calls |
|---|---|---|
${rows.join("\n")}

`;
};

const exchangeSection = (ours, byPage) => {
  const [front, sites, again, last] = ours, mine = sum(ours.map((r) => r.neurons)), own = sum(ours.map((r) => r.total));
  const rows = PARTNERS.map(({ name, calls }) => {
    const span = (part) => [...new Set([0, -1].map((at) => sum(calls.map((one) => one.at(at)[part]))))];
    const both = (part, more) => span(part).map((figure) => n(figure + more)).join(" to ");
    return `| ${name} | ${both(0, own)} | ${both(1, mine)} |`;
  });
  return `## One exchange with a partner's network (Lindenhof Homes, Ankommen registration guide)

A free question that the fixed reads cannot answer takes 6 model calls: the guide, the agent other_sites, two of the partner's agent in the visitor's browser, other_sites again and the guide again. Our four are measured here with a scripted model; theirs are from the partners' published network files (copy of 27 December 2026).

| Our call | Characters | Neurons reserved |
|---|---|---|
| The guide hands over | ${n(front.total)} | ${front.neurons} |
| other_sites calls the partner | ${n(sites.total)} | ${sites.neurons} |
| other_sites reads the quote | ${n(again.total)} | ${again.neurons} |
| The guide answers | ${n(last.total)} | ${last.neurons} |

| With | Characters, all 6 calls | Neurons reserved, all 6 calls |
|---|---|---|
${rows.join("\n")}

One connection has ${n(LIMITS.connection.neurons)} neurons and ${LIMITS.connection.calls} calls a day, so the free amount carries an exchange.

${byPageSection(byPage)}Measured on 28 December 2026 with the real free model on the public site: ${LIVE.calls} model calls, ${n(LIVE.neurons)} neurons, about ${Math.round(LIVE.neurons / LIVE.calls)} neurons a call. The figures are taken from the usage numbers in the model's responses, not from the relay's own count, which was not read. No partner was asked in that test.

The second test, measured live, 28 December 2026, 13:40, from the responses' own usage figures; the relay's own count was not read:

| Question | Model calls and neurons |
|---|---|
| An exchange with Lindenhof Homes | 4 model calls, 51 neurons |
| An exchange with the registration guide | 6 model calls, 115 neurons |
| A tile-fact question | 1 call, 17 to 18 neurons |
| A free question with no partner | 2 calls, 26 to 31 neurons |
| The whole walk of seven questions | 289 neurons in 18 calls |

**Third test, measured live, 28 December 2026, 22:19:** the registration question took 8 model calls and 134 neurons, because other_sites asked back twice for a fact. That rule is gone since: with a scripted model the same case takes 6 calls (the guide, other_sites, two of the partner's agent, other_sites, the guide). Not measured live since.

**Fourth test, measured live, 29 December 2026, real free model**, from the responses' own usage figures:

| Question | Model calls and neurons |
|---|---|
| Registration with the visitor's facts | 6 calls, 112 neurons |
| Registration without them | 4 calls, 52 neurons |
| The landlord's site | 5 calls, 70 neurons |
| A question that is not handed over | 3 calls, 35 neurons |
| A page-fact question | 1 call, 17 neurons |
| The family question | 7 calls, 124 neurons |

The relay's day carried 26 calls and about 410 neurons of this walk; its own count was not read. The walk before stopped at its 23rd accepted call of the day (429).

**The partner's quote is at most 1,500 characters** (600 until the fourth walk), and other_sites reads exactly what the visitor reads. With the registration guide's answer of that walk, the request in which it reads the quote grows from 3,596 to 3,878 bytes (computed from the measured request; the quote itself from 702 to 984 bytes). A longer answer adds at most 900 characters to each request that holds it. The bound of 8,000 characters before the text is read stays.

`;
};

// ---- the day ----
const CALLS = Number(/^const PER_DAY = (\d+);/m.exec(readFileSync(new URL("../../relay/src/limits.js", import.meta.url), "utf8"))[1]); // not exported there
// The share of one connection until 26 December 2026, for the table of options.
const SHARE_BEFORE = 900;
export const LIMITS = { connection: { calls: CALLS, neurons: ADDRESS_NEURONS }, everybody: { calls: CALLS_A_DAY, neurons: DAY_NEURONS } };
// The one real measurement: 18 calls, 837 neurons (REPORT.md, 24 December 2026), when a first request was 9,798 characters.
const BILLED = 46, BILLED_AT = 9798;
const VISITORS = 3, QUESTIONS = 25, CHECK = 1; // the official check makes one real model request

/** The questions that fit into a limit. A call must fit with its whole reservation, and then counts with what it used. */
export function questionsIn({ calls, neurons }, { perQuestion, used, reserve }) {
  const fit = neurons < reserve ? 0 : Math.floor((neurons - reserve) / used) + 1;
  return Math.floor(Math.min(calls, fit) / perQuestion);
}

/** What a number of visitors needs, each with the official check once and 25 questions. */
export function needs(visitors, { perQuestion, used, reserve }) {
  const calls = visitors * (QUESTIONS * perQuestion + CHECK);
  return { calls, neurons: (calls - 1) * used + reserve };
}

// ---- the report ----
/** The same flows at 9d9f5f7, before the page asked less: [characters, neurons reserved] of each request. */
const BEFORE = { question: [[7478, 93], [10719, 123]], fifth: [[9914, 115], [13155, 145]], company: [[7510, 93], [10751, 123], [11647, 131]], open: [[6488, 84], [9695, 113]] };
const n = (figure) => Math.round(figure).toLocaleString("en-US");
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** What one question about the open flat costs, now and before. */
export const openSection = (open, now = open.at(-1)[0]) => `## A question about the open flat

| | Model requests | Characters, all requests | Neurons reserved |
|---|---|---|---|
| Now: the page's facts go with the question | ${open.at(-1).length} | ${n(sum(open.at(-1).map((r) => r.total)))} | ${sum(open.at(-1).map((r) => r.neurons))} |
| At 9dd5a9e: the model read the comparison first | ${BEFORE.open.length} | ${n(sum(BEFORE.open.map(([c]) => c)))} | ${sum(BEFORE.open.map(([, r]) => r))} |

The number of requests is that of a scripted model: now it answers from the facts, before it had to call get_comparison. What a real model does was not measured, as that needs the relay. The question and the facts are ${n(now.turn)} characters. A reply that still asks which flat is answered by the page's own code, with no further request.

`;

export function report({ flows, open, byCode, server, partner, partnerByPage }, { date, commit }) {
  const [now] = open?.at(-1) ?? [];
  const last = Object.fromEntries(flows.map(({ id, played }) => [id, played.at(-1)]));
  const perQuestion = last.fifth.length, reserve = Math.max(...last.fifth.map((r) => r.neurons));
  const measured = { perQuestion, used: BILLED, reserve };
  const scaled = { ...measured, used: Math.ceil((BILLED * last.question[0].total) / BILLED_AT) };
  const { connection, everybody } = LIMITS;
  const one = needs(1, measured), three = needs(VISITORS, measured), lean = needs(1, scaled);
  const fits = one.calls <= connection.calls && one.neurons <= connection.neurons, before = { ...connection, neurons: SHARE_BEFORE };
  const day = (limit, call) => questionsIn(limit, call);
  const rows = flows.flatMap(({ id, title }) => [
    ...last[id].map((r, i) => `| ${i ? "" : title} | ${i + 1} of ${last[id].length} | ${n(r.system)} | ${n(r.tools)} | ${n(r.history)} | ${n(r.turn)} | **${n(r.total)}** | ${r.neurons} | ${BEFORE[id] ? n(BEFORE[id][i][0]) : ""} | ${BEFORE[id]?.[i][1] ?? ""} |`),
    `| | together | | | | | **${n(sum(last[id].map((r) => r.total)))}** | **${sum(last[id].map((r) => r.neurons))}** | ${BEFORE[id] ? n(sum(BEFORE[id].map(([c]) => c))) : ""} | ${BEFORE[id] ? sum(BEFORE[id].map(([, r]) => r)) : ""} |`,
  ]);
  const asked = byCode.filter(({ route }) => route === "page").map(({ line }) => `"${line}"`).join(", ");
  return `# What a question costs the free model

Measured on ${date} at commit ${commit} with \`node sites/flatwing/scripts/measure_calls.mjs --write\`, which writes this file.

**These are reserved neurons, worked out from the size of each request.** The relay reserves the worst case of a call before it makes it, and afterwards counts what the call really used. No real model was asked for this table: the page's own code ran with a scripted model, the order of its calls is assumed, and so are answers of 500 characters. In the one real measurement, on 24 December 2026, the billed neurons were about ${BILLED} a call (18 calls, 837 neurons). A first request had ${n(BILLED_AT)} characters then and has ${n(last.question[0].total)} now, so a call should cost less today. That has not been measured.

## Each flow

| Flow | Request | Guide, characters | Tools | Earlier messages | Question and tool results | In all | Neurons reserved | In all, before | Reserved, before |
|---|---|---|---|---|---|---|---|---|---|
${rows.join("\n")}
| A question to a company from its button, or in words the page knows, with the card and "Send it" | none | 0 | 0 | 0 | 0 | **0** | 0 | 0 | 0 |
| A question the page's own code answers | none | 0 | 0 | 0 | 0 | **0** | 0 | | |
| One rent check with a missing year from its tile and buttons, or in words the page knows, with the card and "Send it" | none | 0 | 0 | 0 | 0 | **0** | 0 | | |

"Before" is commit 9d9f5f7. The page's own code answers, for example: ${asked}.

The rent check through the assistant takes ${last.rent.length} calls: ${last.rent.filter((r) => r.tools > 3000).length} of the guide and ${last.rent.filter((r) => r.tools <= 3000).length} of the agent rent_checker, whose own requests are smaller. Everything it says is also in the panel, without a call.

The question to the registration guide takes ${last.register.length} calls: ${last.register.filter((r) => r.tools > 3000).length} of the guide and ${last.register.filter((r) => r.tools <= 3000).length} of the agent other_sites. The site's answer is a stand-in here. The page's own button asks the same without a call.

${now ? openSection(open, now) : ""}${partner ? exchangeSection(partner, partnerByPage) : ""}## GUTHMANN's MCP server and the free model

The kit's runtime offers a model every tool of a referenced server, whatever the reference names. This server has ${SERVER.tools} tools with about ${n(SERVER.characters)} characters. If rent_checker listed it, one call would have about ${n(server.total)} characters and reserve ${n(server.neurons)} of the ${n(connection.neurons)} neurons of one connection. The relay takes 32,000 bytes and refuses it: "${server.refused.replace(/^The relay refused the request: /, "")}"

So the server stands in an agent of its own, market_rents, under rent_checker. Without the visitor's own AI key the page declines the discovery of its tools (\`js/ui/assistant.js\`, consent), so the free model never carries them. With an own key the runtime asks the visitor before the discovery and before each call, and the page puts its own client in front of the server (\`js/mcp_guard.js\`): the model gets only the list of districts and the asking rents of the district of one of the visitor's flats, the arguments must be the page's own, and "Always allow" is not offered. So an own-key model no longer carries the ${SERVER.tools} tools. The asking rents of the rent check do not need it: the page's own code asks for one district after the consent card.

## The target: three visitors a day, each with the official check once and 25 questions

Every question is counted as ${perQuestion} calls, as in the table, and as one that needs the model. The official check makes one real model request, and tries up to twice more only when it gets no answer. A question that makes the assistant ask a company or check a listing takes 3 calls.

| | Calls | Neurons at ${BILLED} a call | Today's limit | Fits |
|---|---|---|---|---|
| One visitor, one connection | ${one.calls} | ${n(one.neurons)} | ${connection.calls} calls, ${n(connection.neurons)} neurons | ${one.calls <= connection.calls && one.neurons <= connection.neurons ? "yes" : "**no**"} |
| All three | ${three.calls} | ${n(three.neurons)} | ${everybody.calls} calls, ${n(everybody.neurons)} neurons | ${three.calls <= everybody.calls && three.neurons <= everybody.neurons ? "yes" : "**no**"} |

${fits ? `**Since 26 December 2026 one connection has ${n(connection.neurons)} neurons a day (option B below), so the target fits.** Until then it had ${n(SHARE_BEFORE)}, about ${day(before, measured)} questions.` : "**The free amount of the day is enough for the target, but the share of one connection is not.**"} At ${BILLED} neurons a call, one connection can ask ${day(connection, measured)} questions a day and all visitors together ${day(everybody, measured)}. Three visitors behind one connection, such as one home or one office, share its ${n(connection.neurons)} neurons.

The neurons include the whole reservation of the last call (${reserve}), because a call is refused when its reservation does not fit. If each of the 25 questions took 3 calls, one visitor would need ${QUESTIONS * 3 + CHECK} calls, more than the ${connection.calls} a connection may make, and three visitors ${n(VISITORS * (QUESTIONS * 3 + CHECK) * BILLED)} neurons, more than the day has.

## The options. The builder chose B on 26 December 2026

| Option | Questions for one connection a day | Three visitors with the check and 25 questions each | The price |
|---|---|---|---|
| A. Leave ${n(SHARE_BEFORE)} neurons for each connection | ${day(before, measured)} | no | none: ten connections can use their whole share |
| **B. Raise it to ${n(connection.neurons)} (chosen: \`ADDRESS_NEURONS\` in \`sites/relay/src/limits.js\`)** | ${day(connection, measured)} | ${fits ? "yes" : "no"}, with 2 calls a question | ${Math.floor(everybody.neurons / connection.neurons)} connections can use their whole share, and one more a part. After that the free day is over for everybody |
| C. Only what the page saves now, at ${n(SHARE_BEFORE)} | about ${day(before, scaled)}, an estimate | no: one visitor needs about ${n(lean.neurons)} | none |

Option C assumes that the billed neurons fall as the first request did, from ${BILLED} to about ${scaled.used} a call. One real question on the deployed page, read from the relay's count, would replace this estimate. Questions the page's own code answers come on top in every option: they cost nothing.

## What is stored, and what is not

- **Stored, public facts only:** the outlines and heights of the houses around a looked-up address, in the visitor's browser for 30 days (\`js/world/kept.js\`). "Start over" and "Forget everything on this device" delete them.
- **Stored for the tab, one date:** the day on which the relay said that its free amount is used up, so that no more questions are sent to it that day.
- **Kept while the page is open:** GUTHMANN's asking rents and its list of districts. A reload, "Start over" or "Forget everything on this device" forgets them.
- **Stored for the visitor, on his device only:** his own flats with their listing text, the city's figures and the answers, among them those the rent check counts with, his wishes, and the questions that are still open (\`js/keep.js\`). For the tab, or until he forgets them once he said yes. An answer of a trial card is kept for a day at most. Coming back, asking again and reading old figures again call no model.
- **Not stored:** no answer of a model, and nothing the visitor typed to it. The same question asked twice is two questions.
- **At the relay:** counts per day only, no text.
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const measured = await measure();
  for (const { title, played } of measured.flows) {
    console.log(`\n${title}: ${played.at(-1).length} model requests`);
    console.table(played.at(-1));
  }
  console.log("\nThe page's own code, 0 model requests:");
  console.table(measured.byCode);
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim();
  measured.partner = await exchange();
  measured.partnerByPage = await exchange({ byPage: true });
  console.log("\nOne exchange with a partner, our own calls:");
  console.table(measured.partner);
  console.table(measured.partnerByPage);
  const text = report(measured, { date: new Date().toISOString().slice(0, 10), commit });
  console.log(`\n${text}`);
  if (process.argv.includes("--write")) writeFileSync(new URL("../../../docs/agent/MODEL_BUDGET.md", import.meta.url), text);
  process.exit(0); // the page's own timers may still run
}
