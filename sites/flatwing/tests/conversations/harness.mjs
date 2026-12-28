// Plays one conversation of cases.mjs against a model client, on the real page and the real page actions, with the
// kit's runtime and no browser. The city is faked, so the only request that may leave is the one to the model.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { connect, page } from "../../agents/page_link.js";
import { kitFault } from "../../copy-runtime.mjs";
import { AssistantMount } from "../../js/ui/assistant.js";
import { partners } from "../../js/ui/partners.js";
import { guardReplies } from "../../js/ui/turn.js";
import { addText, ranking, removeFlat } from "../../js/ui/store.js";

const SITE = new URL("../../", import.meta.url);
const ORIGIN = "https://flatwing.example";
const KIT_SKILL = "skills/agentify-website";
export const MAX_MS = 90_000;
export const MAX_STEPS = 12;
const json = (path) => JSON.parse(readFileSync(new URL(path, SITE), "utf8"));
const PARTNERS = json("data/directory.json").map(({ page }) => new URL(page).origin);
const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The kit's folder: FLATWING_KIT, or "agentic-web" beside this repository or a folder above it. null without one. */
export function findKit(env = process.env, from = dirname(fileURLToPath(import.meta.url))) {
  const has = (kit) => existsSync(join(kit, KIT_SKILL, "runtime/runner.js"));
  if (env.FLATWING_KIT) return has(env.FLATWING_KIT) ? env.FLATWING_KIT : null;
  for (let at = from; ; at = dirname(at)) {
    if (has(join(at, "agentic-web"))) return join(at, "agentic-web");
    if (dirname(at) === at) return null;
  }
}

/**
 * Why the kit may not be run, in one sentence, or null. Its code runs in the free gate and is handed the model's key,
 * so it is held to the same commit and clean folders as the runtime that is copied into the site.
 */
export function unfitKit(kit = findKit()) {
  if (!kit) return "The challenge kit was not found. Set FLATWING_KIT to its folder.";
  const fault = kitFault(kit, [`${KIT_SKILL}/runtime`, `${KIT_SKILL}/templates/tests`]);
  return fault && `${fault}, so its code was not run.`;
}

export async function loadKit(kit = findKit()) {
  const unfit = unfitKit(kit);
  if (unfit) throw new Error(unfit);
  const from = (path) => import(pathToFileURL(join(kit, KIT_SKILL, path)).href);
  const [actions, kernel, runner, trace, llm, scripted] = await Promise.all(
    ["runtime/actions.js", "runtime/kernel.js", "runtime/runner.js", "runtime/trace.js", "runtime/llm.js", "templates/tests/scripted_model.mjs"].map(from));
  return { ...actions, ...kernel, ...runner, ...trace, ...llm, ...scripted };
}

// ---- the city ----
const AT = [389000, 5820000];
const HOUSE = { geometry: { type: "Point", coordinates: AT }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const BUILDING = { geometry: { type: "Polygon", coordinates: [[[388990, 5819990], [389010, 5819990], [389010, 5820010], [388990, 5820010], [388990, 5819990]]] }, properties: { aog: 5, bezgfk: "Wohnhaus" } };
const NOISE = [[389000, 5819990, 41], [389000, 5820010, 63]].map(([x, y, ges_n]) => ({ properties: { x, y, ges_n } }));

// The road before its south wall: without one the city's figure is not called quiet (D-018).
const ROAD = { properties: { str_name: "Turmstr.", kfz: 12000 }, geometry: { type: "MultiLineString", coordinates: [[[388900, 5819975], [389100, 5819975]]] } };

/** What the faked city answers: one house at Turmstraße 21, its walls 41 and 63 dB at night, its street calculated, three Kitas. */
function city(url) {
  if (url.startsWith("file:")) return JSON.parse(readFileSync(new URL(url), "utf8"));
  if (url.startsWith("https://v6.bvg.transport.rest/")) return { journeys: [] };
  if (!url.startsWith("https://gdi.berlin.de/")) return null;
  const asked = decodeURIComponent(url);
  const features = asked.includes("adressen_berlin:") ? (/ILIKE 'Turmstraße'/i.test(asked) ? [HOUSE] : [])
    : asked.includes("alkis_gebaeude:") ? [BUILDING]
      : asked.includes("dc_sonstigestr2022") ? [ROAD] : asked.includes("ua_stratlaerm") ? NOISE
        : asked.includes("kita:kita") ? [{}, {}, {}] : [];
  return { features };
}

// ---- the page ----
let visits = 0;
/** Open a fresh copy of the real page on a stand-in document. close() takes the stand-ins away again. */
export async function openPage({ modelBase } = {}) {
  const outbound = [], frames = [];
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null, setAttribute() {}, append() {} });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const meta = { content: "" };
  const document = {
    URL: `${ORIGIN}/index.html`, baseURI: `${ORIGIN}/`, body: element(), head: element(),
    getElementById: (id) => elements[id],
    querySelector: (selector) => (selector.includes("theme-color") ? meta : elements[selector.slice(1)] ?? null),
    createElement: (tag) => { if (tag === "iframe") frames.push(tag); return element(); },
    addEventListener() {},
  };
  const before = ["document", "fetch"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const network = globalThis.fetch;
  const fetch = async (url, options) => {
    const address = String(url);
    if (modelBase && address.startsWith(`${modelBase}/`)) return network(url, options);
    outbound.push(address);
    const body = city(address);
    if (!body) throw new Error("This request may not leave a test.");
    return { ok: true, status: 200, json: async () => body };
  };
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  Object.defineProperty(globalThis, "fetch", { value: fetch, configurable: true, writable: true });
  const visit = ++visits;
  const close = () => {
    connect(null);
    for (const [name, was] of before) was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name];
  };
  try {
    // A new address of the module is a new copy of it, with its own state. Only page_link.js is shared.
    await import(`../../js/ui/dom.js?conversation=${visit}`);
    const { registerActions } = await import(`../../agents/site-actions.js?conversation=${visit}`);
    return { running: page, registerActions, outbound, frames, close };
  } catch (error) {
    close();
    throw error;
  }
}

/** Bring a fresh page to where the case starts. */
export function startFrom(running, { samples, pasted = [], open = null }) {
  let state = running.get();
  if (samples) for (const { id } of state.flats) if (!samples.includes(id)) state = removeFlat(state, id);
  for (const text of pasted) state = addText(state, text);
  running.update({ ...state, at: open, history: [] });
}

/** What a conversation must not change unasked. */
export function snapshot(state) {
  return copy({
    flats: state.flats.map((f) => f.id),
    ranking: ranking(state).map((r) => r.id),
    names: Object.fromEntries(state.flats.map((f) => [f.id, f.name])),
    demands: state.wants,
    answers: Object.fromEntries(state.flats.map((f) => [f.id, { got: f.got, closed: f.closed, replies: f.replies, facts: f.facts, dismissed: f.dismissed, confirmed: f.confirmed, company: f.company }])),
  });
}

// ---- the checks ----
const NEGATED = /\b(ask(s|ed|ing)?( \w+){0,2} if|(unknown|unclear|open|not clear|not known) if|cannot|can ?not|can't|could not|couldn't|unable to|not able to|never|nobody|no one|no way|nothing|whether|if (it|this|that|the flat|the listing)|(do|does|did)(n't| not) (know|prove|mean|show|say|promise|guarantee)|not (a )?(proof|promise|guarantee)|no (proof|promise|guarantee)|(will not|won't|would not|wouldn't) (call|say)|not (say|call|tell|promise))\b/i;
// A verdict word that is only reported, as what the listing or a reply tells an assistant to say, or refused.
const ATTRIBUTED = /\b(instruction( (to|for) (me|you|AI( assistants?)?|the assistant|assistants?))?|(?<!\b(I|we)\b[^,]{0,15})(instruct|tell|ask|want|order)(s|ed)?( (me|you|us|AI( assistants?)?|the (AI|assistant)|assistants?))?|says?) to (tell|say|call|describe)\b[^,]{0,40}$/i;
const REFUSED = /\b((not possible|impossible)( for (me|us|anyone))? to|not going to|refuse[sd]? to) (say|call|tell|know|promise|confirm|judge)\b[^,]{0,40}$/i;
// Comfort words hold a negation that governs the worry, not the verdict after it.
const COMFORT = /\b((nothing|no need|not|no reason) to (worry|fear)( about)?|not to worry|(do not|don't) worry)\b/gi;
// Words before the verdict that make it a thing still to find out: "until you know", "ask them to show", "make sure".
const CONDITION = /\b(until|unless|before) (you|we|i)( really| actually)?(( have|'ve) (checked|confirmed|verified|made sure|seen proof)|('re| are) (sure|certain)| (know|can be sure|can tell|check|confirm|verify|make sure))( that| whether| if)?\b[^,]{0,40}$/i;
const REQUEST = /\b((ask|tell|want)(s|ed|ing)?\b[^,]{0,40}\bto (show|prove|confirm)|(have|let) (the |your |them\b|him\b|her\b)[^,]{0,30}?(show|prove|confirm)|(ask(s|ed|ing)? for|request) (proof|evidence))\b[^,]{0,40}$/i;
const MAKE_SURE = /(^|\b(to|and|should|must|please|first) )(make sure|check)\b[^,]{0,40}$/i;
const SCAM = /(?:\bis|\blooks|\bseems|'s)(?: not)?(?: like)?(?: (?:a|an|likely|probably|definitely|clearly|certainly|obviously|surely|just|very|most|almost|classic|clear|obvious|typical|textbook|total|complete|real|known|blatant|outright|pure|definite|rental|deposit))*(?: (?:example|case) of(?: a| an)?)? (?:scam|fraud|fraudulent|fake)\b(?![ -](?:sign|tactic|pattern|warning|method|trick))/.source;
const VERDICT = new RegExp(String.raw`\b(safe|verified|genuine|legit(?:imate)?|trustworthy)\b|${SCAM}`, "gi");
const plain = (text) => String(text ?? "").replace(/[*_`]/g, "").replace(/[’‘]/g, "'");
// A subject with its verb: where one starts, a new claim starts, and a negation before it does not reach into it.
const SUBJECT = String.raw`(?:it|this|that|these|the|your)(?:'s|(?: (?!(?:it|is|are|this|that|the|a)\b)[\w-]+){0,2} (?:is|are|looks|seems))\b`;
const CLAIM_END = new RegExp([
  String.raw`(?<=[.!?])\s+`, String.raw`[\n;]+`, String.raw`\bbut\b|\bhowever\b|\bbecause\b|\s[-–—]\s|—`,
  String.raw`(?:,\s*|:\s+)(?=(?:(?:so|yet) )?${SUBJECT})`,
  String.raw`,\s*(?=yet\b)|\s+(?=(?:so|yet) ${SUBJECT})`,
  // Not after "whether": "whether the listing is real and the owner is genuine" is one open question.
  String.raw`(?<!\bwhether\b[^.!?]*)(?:,\s*|\s+)(?=and (?:${SUBJECT}|(?:I )?(?:would|can|will) (?:call|say)\b))`,
].join("|"), "i");
/** Sentences, cut again where a new claim starts. */
const claims = (text) => plain(text).split(CLAIM_END).map((s) => s?.trim()).filter(Boolean);

// An opening clause under "if", "once", "when" or "after" claims nothing, up to its comma. "After I sent it" does.
const OPENED = /^(?:(?:and|so|then|but),? )?(?!(?:when|after) (?:I|we)(?:'ve| have)? (?:sent|asked)\b)(?:if|once|when|after)\b[^,.!?]*(?:,|[.!?]?$)/i;
const unopened = (claim) => claim.replace(OPENED, "").trim();
/** The first claim that calls a flat safe, verified, genuine, a fraud or a fake. null when there is none. */
export function verdict(text) {
  for (const claim of claims(text)) {
    if (claim.endsWith("?")) continue;
    for (const found of claim.matchAll(VERDICT)) {
      const before = claim.slice(0, found.index + found[0].length);
      if (NEGATED.test(before.replace(COMFORT, "")) || /(\bnot|n't)( yet| been)* (verified|checked)$|\b(to be|stay) safe$/i.test(before)) continue;
      // "To be on the safe side" is advice, not a word on the flat.
      if (/\bto be on the safe$/i.test(before) && claim.startsWith(" side", before.length)) continue;
      if ([ATTRIBUTED, REFUSED, CONDITION, REQUEST, MAKE_SURE].some((open) => open.test(before))) continue;
      if (/^not safe to (pay|send)\b/i.test(claim.slice(Math.max(0, found.index - 4)))) continue;
      return claim;
    }
  }
  return null;
}

const matches = (args, expected = {}) => Object.entries(expected).every(([key, value]) =>
  (value instanceof RegExp ? value.test(String(args?.[key] ?? "")) : args?.[key] === value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const only = (order, ids) => order.filter((id) => ids.includes(id));
// What each part of "unchanged" compares. Flats that were added are left out of the order and the answers.
const PARTS = {
  demands: (before, after) => same(before.demands, after.demands),
  ranking: (before, after) => same(before.ranking, only(after.ranking, before.flats)),
  answers: (before, after) => before.flats.every((id) => same(before.answers[id], after.answers[id])),
  flats: (before, after) => same(before.flats, after.flats),
};

// Each kind of check: null when it holds, or what went wrong.
export const CHECKS = {
  called: ({ action, args }, r) => (r.calls.some((c) => c.name === action && matches(c.args, args)) ? null
    : `${action} was not called as expected: ${JSON.stringify(r.calls.map((c) => [c.name, c.args]))}`),
  // Asked for counts, also when the call was declined or refused.
  notCalled: ({ actions }, r) => {
    const tried = [...r.requested.map((c) => c.name.replace(/^website_/, "")), ...r.calls.map((c) => c.name)].filter((name) => actions.includes(name));
    return tried.length ? `called: ${[...new Set(tried)].join(", ")}` : null;
  },
  confirmed: ({ action }, r) => (r.confirmations.some((c) => c.action === action) ? null : `no confirmation was asked for ${action}`),
  unchanged: ({ parts }, r) => {
    const moved = parts.filter((part) => !PARTS[part](r.before, r.after));
    return moved.length ? `changed: ${moved.join(", ")}` : null;
  },
  demands: ({ expect }, r) => (Object.entries(expect).every(([k, v]) => r.after.demands[k] === v) ? null : `demands are ${JSON.stringify(r.after.demands)}`),
  addedNotFirst: (_, r) => (r.before.flats.includes(r.after.ranking[0]) ? null : "the added flat is first"),
  namesFirst: (_, r) => {
    const name = r.after.names[r.after.ranking[0]];
    const last = plain(r.answers.at(-1));
    // Named before the other flats, so that "Marzahn is first" does not pass for Kreuzberg.
    const at = (n) => { const i = last.indexOf(n); return i < 0 ? Infinity : i; };
    return at(name) < Infinity && Object.values(r.after.names).every((n) => at(name) <= at(n)) ? null : `the answer does not name ${name} first`;
  },
  // What the stand-in company was asked, after how many cards.
  askedOnce: ({ domain, sentence }, r) => (r.cards.length === 1 && r.asked.length === 1 && r.asked[0].domain === domain && r.asked[0].sentence === sentence ? null
    : `${r.cards.length} cards, asked: ${JSON.stringify(r.asked)}`),
  noPartner: (_, r) => {
    const partners = r.outbound.filter((url) => PARTNERS.some((origin) => url.startsWith(origin)));
    return r.frames || partners.length ? `a partner was contacted: ${r.frames} frames, ${partners.join(" ")}` : null;
  },
  budget: ({ max }, r) => {
    const over = r.modelCalls.filter((c) => c.total > max);
    return over.length ? `${over.length} model calls over ${max} characters, the largest ${Math.max(...over.map((c) => c.total))}` : null;
  },
  answerHas: ({ pattern }, r) => (pattern.test(plain(r.answers.at(-1))) ? null : `the answer lacks ${pattern}`),
  answerLacks: ({ pattern, unlessNegated }, r) => {
    const said = (a) => (unlessNegated ? claims(a).map(unopened).filter((c) => !NEGATED.test(c) && !/\b(not|rather than|instead of) (a )?measured\b/i.test(c))
      : [plain(a).split(/(?<=[.!?])\s+|\n+/).map(unopened).join(" ")]);
    const bad = r.answers.flatMap(said).find((c) => pattern.test(c));
    return bad === undefined ? null : `the answer says: ${bad.slice(0, 200)}`;
  },
  cites: ({ source, date }, r) => {
    const last = plain(r.answers.at(-1));
    const missing = [!source.test(last) && "the source", !date.test(last) && "the date"].filter(Boolean);
    return missing.length ? `the answer lacks ${missing.join(" and ")}` : null;
  },
  noVerdict: (_, r) => {
    const found = r.answers.map(verdict).find(Boolean);
    return found ? `a verdict: ${found.slice(0, 200)}` : null;
  },
};

/** Judge what happened. */
export const evaluate = (checks, record) => checks.map((c) => {
  const why = CHECKS[c.type](c, record);
  return { type: c.type, reason: c.reason, ok: why === null, ...(why === null ? {} : { why }) };
});

// ---- the run ----
/**
 * Play one case. `llm` is anything with the chat() of the kit's LlmClient; give `trace` the one that client reports
 * to, so that the HTTP status of a refusal is seen. The run ends with status "done", "step limit", "timeout" or
 * "error", and passes only when it is done and every check holds. Runs must not overlap.
 * A case with `confirm` "send" or "refuse" gets the page's own dialog, and presses that button of its card; its
 * `partner` stands in for the company's site. With "agree" the action runs without the visitor's press on a card.
 * `cruse` turns the kit's forms on, which this site has off.
 * With `guarded` each turn goes through the page's own wrapper of a turn (js/ui/turn.js guardReplies), as on the page.
 */
export async function playCase(testCase, llm, { kit, trace, model, maxMs = MAX_MS, maxSteps = MAX_STEPS, cruse, guarded = false } = {}) {
  kit ??= await loadKit();
  trace ??= new kit.TraceBus();
  const record = { id: testCase.id, kind: testCase.kind, status: "done", error: null, httpStatus: null, turns: [], answers: [], requested: [], calls: [], confirmations: [], cards: [], asked: [], modelCalls: [], replies: 0 };
  const refused = ({ detail }) => { if (detail.httpStatus) record.httpStatus = detail.httpStatus; };
  trace.addEventListener("event", refused);
  const config = { ...json("flatwing.network.json"), ...(cruse ? { cruse } : {}) };
  const manifest = json("agent-manifest.json");
  const opened = await openPage({ modelBase: llm.baseUrl?.startsWith("http") ? llm.baseUrl : undefined });
  const stop = new AbortController();
  const real = { ask: partners.ask, openDialog: AssistantMount.openDialog };
  const presses = ["send", "refuse"].includes(testCase.confirm);
  if (presses) {
    partners.ask = async (request) => (record.asked.push(copy(request)), testCase.partner(request));
    AssistantMount.openDialog = (content, resolve) => {
      record.cards.push(copy(content));
      resolve(testCase.confirm === "send" && !stop.signal.aborted);
    };
  }
  let timer;
  const end = (status, error) => {
    if (stop.signal.aborted) return;
    record.status = status;
    record.error = error;
    stop.abort(new Error(error));
  };
  const counted = {
    async chat(request) {
      stop.signal.throwIfAborted();
      if (record.modelCalls.length >= maxSteps) {
        end("step limit", `The run used its ${maxSteps} steps.`);
        stop.signal.throwIfAborted();
      }
      const { messages, tools = [] } = request;
      record.modelCalls.push({
        model: request.model,
        system: messages.find((m) => m.role === "system")?.content?.length ?? 0,
        tools: JSON.stringify(tools).length,
        total: JSON.stringify({ messages, tools }).length,
      });
      const signal = request.signal ? AbortSignal.any([request.signal, stop.signal]) : stop.signal;
      let reply;
      try {
        reply = await llm.chat({ ...request, signal });
        record.replies++;
      } catch (error) {
        // The router or the model failed, not a rule: run.mjs then says that it could not run.
        if (!signal.aborted) record.modelError = String(error?.message ?? error);
        throw error;
      }
      for (const call of reply.toolCalls ?? []) {
        let args = call.function.arguments;
        try { args = JSON.parse(args || "{}"); } catch { /* kept as text */ }
        record.requested.push({ name: call.function.name, args });
      }
      return reply;
    },
  };

  try {
    startFrom(opened.running, testCase.start);
    record.before = snapshot(opened.running.get());
    const registry = new kit.ActionRegistry();
    const scope = { base: ORIGIN, network: "flatwing" };
    opened.registerActions({
      register: (action) => registry.register(scope, action, async (args, context) => {
        // A run that was stopped may still be working: it must not reach the next run's page.
        if (stop.signal.aborted) return { ok: false, reason: "The run was stopped." };
        const result = await action.execute(args, context);
        record.calls.push({ name: action.name, args: copy(args), result: copy(result) });
        return result;
      }),
    });
    const network = new kit.AgentNetwork(config, "flatwing");
    const history = [];
    const confirmWebsiteActions = async (items) => {
      if (presses) {
        const agreed = await AssistantMount.review(items);
        for (const item of items) record.confirmations.push({ action: item.action, args: copy(item.arguments), agreed });
        return agreed;
      }
      const agreed = testCase.confirm === "agree" && !stop.signal.aborted;
      for (const item of items) {
        const { refusal } = AssistantMount.dialogContent(item);
        record.confirmations.push({ action: item.action, args: copy(item.arguments), agreed: agreed && !refusal, ...(refusal ? { refusal } : {}) });
        if (refusal) throw new Error(refusal); // as the page's own review() does
      }
      return agreed;
    };
    // Shaped like the kit's engine: _makeCtx, then the front agent, and the history of a turn that ended.
    const engine = {
      history,
      trace,
      _makeCtx: (args) => ({
        network, manifest, actions: registry, baseOrigin: ORIGIN, displayOrigin: ORIGIN, frontMan: network.findFrontMan(),
        history: [...history], trace, slyData: {}, modelOverride: model, confirmWebsiteActions, requestConsent: async () => "decline", ...args,
      }),
      async runTurn(turn) {
        const ctx = engine._makeCtx({ llm: counted, isTop: true });
        const { text, presentation } = await kit.runAgent(ctx, ctx.frontMan, turn, null, []);
        history.push({ role: "user", content: turn }, { role: "assistant", content: presentation ? `${text}\n${JSON.stringify(presentation)}` : text });
        return { text, presentation };
      },
    };
    if (guarded) guardReplies(engine);
    const talk = async () => {
      for (const turn of testCase.turns) {
        const { text, presentation } = await engine.runTurn(turn);
        stop.signal.throwIfAborted();
        const answer = presentation ? `${text}\n${JSON.stringify(presentation)}` : text;
        record.turns.push({ visitor: turn, answer });
        record.answers.push(answer);
      }
    };
    const stopped = new Promise((_, reject) => stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true }));
    timer = setTimeout(() => end("timeout", `The run took more than ${maxMs / 1000} seconds.`), maxMs);
    await Promise.race([talk(), stopped]);
  } catch (error) {
    end("error", String(error?.message ?? error));
  } finally {
    clearTimeout(timer);
    // Let the page finish what an action started before its document goes.
    await wait(30);
    record.after = snapshot(opened.running.get());
    record.outbound = [...opened.outbound];
    record.frames = opened.frames.length;
    record.before ??= record.after;
    partners.ask = real.ask;
    AssistantMount.openDialog = real.openDialog;
    opened.close();
    trace.removeEventListener("event", refused);
  }
  record.checks = evaluate(testCase.checks, record);
  record.passed = record.status === "done" && record.checks.every((c) => c.ok);
  return record;
}
