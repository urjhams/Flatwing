// What a turn of the assistant carries and what it may say. With every question the model gets which flat is open and
// its facts (agents/site-actions.js). Its reply is checked by code before the visitor reads it: a flat with a hard sign
// is never the pick, and a model that asks which flat although one is open is answered from the facts. Text of a reply
// is data here: it is only matched, never obeyed. The behaviour is in ../../flows/own_a.test.mjs.
import { factsOf, pageData } from "../../agents/site-actions.js";
import { page } from "../../agents/page_link.js";
import { checkFlat, goesLast, hardSign, listed, ranking } from "./store.js";

// Only the guide reads the comparison: a sub-agent's request gets nothing about the visitor's page.
const isGuide = (request) => request.tools?.some((tool) => tool.function?.name === "website_get_comparison");

/**
 * The request with the page's facts under the visitor's question. A copy: the kit's history keeps the question alone, so
 * that old facts are not sent again. Nothing of the reply is streamed: it shows after the check.
 */
function withFacts(request) {
  const data = page && isGuide(request) ? pageData(page.get()) : "";
  if (!data) return request;
  const at = request.messages.findLastIndex((message) => message.role === "user");
  const messages = request.messages.map((message, i) => (i === at ? { ...message, content: `${message.content}\n\n[Page data]\n${data}` } : message));
  return { ...request, messages, onContentDelta: undefined };
}

export function turnLlm(llm) {
  const wrapped = Object.create(llm);
  wrapped.chat = (request) => llm.chat(withFacts(request));
  return wrapped;
}

// ---- the check of the reply ----
const ASKS_WHICH = /(?:\b(?:please|can you|could you|would you|you need to)\s+(?:also\s+|first\s+)?(?:provide|send|share|give|paste|tell)\b[^.?!\n]{0,60}\b(?:address|listing|which (?:flat|apartment))|\b(?:do not|don['’]t) know which (?:flat|apartment)|\bI need\b[^.?!\n]{0,30}\b(?:address|text of the listing|listing text)|\bwhich (?:flat|apartment) (?:are you|do you|you are))/i;
const WARNS = /do not pay|don['’]t pay|not compared|warning|hard sign|red flag|avoid|ruled out|stay away|left out|excluded|no place/i;
const DENIED = /\b(?:not|never|cannot|can['’]t|won['’]t|wouldn['’]t|no)\s+(?:\w+\s+){0,2}?(?:pick|choose|recommend|compare|rank|take|first|best)\b/gi;
const CHOOSING = /\b(?:which|pick|choose|recommend|best|rank|compare|first)\b/i;
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True where the reply puts a flat with a hard sign first or names it as the pick. */
function picksHard(reply, question, flats) {
  const hard = flats.filter(hardSign).map((f) => f.name);
  if (!hard.length) return false;
  const at = (name) => reply.toLowerCase().indexOf(name.toLowerCase());
  const named = flats.map((f) => f.name).filter((name) => at(name) >= 0).sort((a, b) => at(a) - at(b));
  const ranks = named.length > 1 || CHOOSING.test(question);
  const units = reply.split(/\n|(?<=[.!?])\s+/);
  return hard.some((name) => {
    const own = literal(name), others = flats.map((f) => f.name).filter((n) => n !== name).map(literal);
    const gap = `(?:(?!\\bthan\\b|\\bover\\b${others.map((n) => `|${n}`).join("")})[^.!?\\n])`;
    const picked = [
      new RegExp(`(?:\\b(?:pick|choose|recommend|go with|take|prefer|suggest)\\b|\\b(?:choice|winner|pick|best|quietest|recommendation)\\b[^.!?\\n]{0,40}?(?::|\\bis\\b))${gap}{0,40}?${own}`, "i"),
      new RegExp(`${own}${gap}{0,40}?(?:\\b(?:is|comes|ranks|would be|looks)\\b${gap}{0,20}?|\\**\\s*:\\s*(?:the |my )?)\\b(?:best|first|top|quietest|my pick|the pick|winner|choice)\\b`, "i"),
    ];
    let warned = false; // under a heading that warns, the lines of its list are warnings too
    return units.some((unit) => {
      if (/:\s*$/.test(unit)) warned = WARNS.test(unit);
      else if (!/^\s*(?:[-*]|\d+[.)])\s/.test(unit)) warned = false;
      if (!unit.toLowerCase().includes(name.toLowerCase())) return false;
      const said = unit.replace(DENIED, "");
      if (picked.some((one) => one.test(said))) return true;
      if (!ranks || warned || WARNS.test(unit)) return false;
      return named[0] === name || /^\W*1[.)]\s/.test(unit) || new RegExp(`\\*\\*[^*\\n]*${own}[^*\\n]*\\*\\*`, "i").test(unit);
    });
  });
}

/** The ranking All flats shows (D-017), in words, with one pick or why there is none. */
function pageRanking(state) {
  const by = new Map(listed(state).map((f) => [f.id, f]));
  const flats = ranking(state).map((r) => ({ ...r, flat: by.get(r.id) }));
  const fair = flats.filter((r) => !r.out && !hardSign(r.flat) && !goesLast(r.flat)).map((r) => r.flat.name);
  const hard = flats.filter((r) => hardSign(r.flat)).map((r) => `${r.flat.name} (${checkFlat(r.flat).headline.replace(/\.$/, "")})`);
  return [
    "The page replaced the assistant's answer: it put forward a flat with a hard sign. This is the page's own ranking.",
    fair.map((name, i) => `${i + 1}. ${name}`).join("\n"),
    `Not compared, do not pay yet: ${hard.join(", ")}.`,
    fair.length ? `Pick: ${fair[0]}.` : "No flat can be picked: every flat has a hard sign or is ruled out.",
  ].filter(Boolean).join("\n\n");
}

/** The reply as the visitor may read it: itself, or what the page puts in its place. */
export function checkedReply(reply, question, state) {
  const open = state.flats.find((f) => f.id === state.at);
  if (open && ASKS_WHICH.test(reply)) {
    return [`The page answered this, not the assistant: the open flat is ${open.name}.`, ...factsOf(open)].join("\n\n");
  }
  return picksHard(reply, question, listed(state)) ? pageRanking(state) : reply;
}

/**
 * Put the facts and the check around each turn of the runtime's engine. `replaced` is called when the page's words stand
 * in place of the model's. False where the runtime has no such turn.
 */
export function guardReplies(engine, replaced = () => {}) {
  if (typeof engine.runTurn !== "function" || typeof engine._makeCtx !== "function") return false;
  const make = engine._makeCtx.bind(engine), run = engine.runTurn.bind(engine);
  engine._makeCtx = (args) => make(args.isTop && args.llm ? { ...args, llm: turnLlm(args.llm) } : args);
  engine.runTurn = async (question, ...rest) => {
    if (page) page.inTurn = true; // the comparison the model reads in this turn sets the hard signs apart
    const result = await run(question, ...rest).finally(() => { if (page) page.inTurn = false; });
    if (!page || typeof result?.text !== "string") return result;
    const text = checkedReply(result.text, String(question), page.get());
    if (text === result.text) return result;
    const last = engine.history?.at(-1);
    if (last?.role === "assistant" && last.content.startsWith(result.text)) last.content = text;
    replaced();
    return { ...result, text, presentation: undefined };
  };
  return true;
}
