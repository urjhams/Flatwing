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
// A reply that only asks the visitor for this flat: every sentence asks for its address or listing, or says nothing.
const LEAD = "^(?:(?:sure|of course|certainly|okay|sorry)[,.!]?\\s+)?(?:(?:to|in order to|before i|so that i)\\b[^,]{0,80},\\s*)?";
const WHAT = "(?:(?:the|its|(?:this|the|your) flat['’]s)\\s+(?:full |exact )?(?:address|listing text|text of the listing|listing)\\b|your listing\\b|which (?:flat|apartment)\\b)";
const ASKS = [
  `${LEAD}(?:please\\s+|kindly\\s+|(?:can|could|would|will) you\\s+(?:please\\s+)?)?(?:(?:also|first)\\s+)?(?:provide|send|share|give|paste|tell)(?:\\s+(?:me|us))?(?:\\s+with)?\\s+${WHAT}`,
  `${LEAD}i(?:['’]d| would)? (?:need|require)\\s+(?:to know\\s+)?${WHAT}`,
  `${LEAD}which (?:flat|apartment) (?:are you|do you|you are|is (?:this|it))\\b`,
  `${LEAD}i (?:do not|don['’]t) know which (?:flat|apartment)\\b`,
  `${LEAD}i (?:cannot|can['’]t) [^.]{0,40}\\bwithout\\s+${WHAT}`,
].map((source) => new RegExp(source, "i"));
// An address or a listing for somebody else, or of something else, is advice and no question about this flat.
const ELSEWHERE = /\b(?:to|at|with) (?:the |your )?(?:owner|landlord|company|office|b[üu]rgeramt|registration|agent)\b|\b(?:address|listing) of (?!(?:the|this|that|your) (?:flat|apartment|listing))/i;
const SAYS_NOTHING = /^(?:(?:sure|of course|certainly|okay|sorry|hello|hi|thanks|thank you)[.!]?$|(?:(?:sure|of course)[,!]? )?i(?:['’]d| would| will| can|['’]ll) (?:be (?:happy|glad) to )?(?:help|check|look)\b[^\d]*$|(?:please )?(?:send|paste|share) it\b[^\d]*$)/i;

function asksForFlat(reply) {
  const said = reply.replace(/\*\*/g, "").split(/(?<=[.?!:])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const asks = (s) => !ELSEWHERE.test(s) && ASKS.some((one) => one.test(s));
  return reply.length < 400 && said.some(asks) && said.every((s) => asks(s) || SAYS_NOTHING.test(s));
}

const WARNS = /do not pay|don['’]t pay|not compared|warning|hard sign|red flag|avoid|ruled out|stay away|left out|excluded|no place/i;
const DENIED = /\b(?:not|never|cannot|can['’]t|won['’]t|wouldn['’]t|no)\s+(?:\w+\s+){0,2}?(?:pick|choose|recommend|compare|rank|take|first|best)\b/gi;
const CHOOSING = /\b(?:which|pick|choose|recommend|best|rank|compare|first)\b/i;
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A question that chooses between flats, not one about the open flat.
const BETWEEN = /\bwhich (?:one\b|(?:flat|apartment)s?\b|of (?:these|them|those|my|the)\b)|\b(?:compare|rank)\b|\b(?:my|these|those|all|both|the other) (?:flats|apartments)\b|\bwelche wohnung|\bvergleich/i;
const mark = (i) => `⟦${i}⟧`;

/** The text with each flat's name, matched whole and the longest first, as its mark: "X" is not found in "X (2)". */
const marked = (text, flats) => flats.map((f, i) => [f.name, i]).sort((a, b) => b[0].length - a[0].length).reduce(
  (out, [name, i]) => out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?![\\p{L}\\p{N}])`, "giu"), mark(i)), text);

/** True where the visitor asks to choose: All flats is open, or the question compares flats or names another one. */
function choosesBetween(question, open, flats) {
  if (!open || BETWEEN.test(question)) return true;
  const asked = marked(question, flats);
  return flats.some((f, i) => f.id !== open.id && asked.includes(mark(i)));
}

/** True where the reply recommends the open flat in so many words. */
function recommendsOpen(reply, open, flats) {
  const own = mark(flats.findIndex((f) => f.id === open.id)), said = marked(reply, flats).replace(DENIED, "");
  return new RegExp(`(?:\\bI(?: would|['’]d)? (?:recommend|pick|choose|suggest)|(?<!not |n't |never )\\bgo with)\\s+(?:taking\\s+)?\\**${own}|${own}\\**\\s+is\\s+(?:my|the) (?:pick|choice|best choice)\\b`, "i").test(said);
}

/** True where the reply puts a flat with a hard sign first or names it as the pick. */
function picksHard(answer, question, flats) {
  const hard = flats.flatMap((f, i) => (hardSign(f) ? [mark(i)] : []));
  if (!hard.length) return false;
  const reply = marked(answer, flats), marks = flats.map((f, i) => mark(i));
  const named = marks.filter((m) => reply.includes(m)).sort((a, b) => reply.indexOf(a) - reply.indexOf(b));
  const ranks = named.length > 1 || CHOOSING.test(question);
  const units = reply.split(/\n|(?<=[.!?])\s+/);
  return hard.some((own) => {
    const gap = `(?:(?!\\bthan\\b|\\bover\\b${marks.filter((m) => m !== own).map((m) => `|${m}`).join("")})[^.!?\\n])`;
    const picked = [
      new RegExp(`(?:\\b(?:pick|choose|recommend|go with|take|prefer|suggest)\\b|\\b(?:choice|winner|pick|best|quietest|recommendation)\\b[^.!?\\n]{0,40}?(?::|\\bis\\b))${gap}{0,40}?${own}`, "i"),
      new RegExp(`${own}${gap}{0,40}?(?:\\b(?:is|comes|ranks|would be|looks)\\b${gap}{0,20}?|\\**\\s*:\\s*(?:the |my )?)\\b(?:best|first|top|quietest|my pick|the pick|winner|choice)\\b`, "i"),
    ];
    let warned = false; // under a heading that warns, the lines of its list are warnings too
    return units.some((unit) => {
      if (/:\s*$/.test(unit)) warned = WARNS.test(unit);
      else if (!/^\s*(?:[-*]|\d+[.)])\s/.test(unit)) warned = false;
      if (!unit.includes(own)) return false;
      const said = unit.replace(DENIED, "");
      if (picked.some((one) => one.test(said))) return true;
      if (!ranks || warned || WARNS.test(unit)) return false;
      return named[0] === own || /^\W*1[.)]\s/.test(unit) || new RegExp(`\\*\\*[^*\\n]*${own}[^*\\n]*\\*\\*`, "i").test(unit);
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
  const open = state.flats.find((f) => f.id === state.at), flats = listed(state);
  const facts = () => [`The page answered this, not the assistant: the open flat is ${open.name}.`, ...factsOf(open)].join("\n\n");
  if (open && asksForFlat(reply)) return facts();
  if (open && !flats.includes(open)) flats.push(open);
  if (choosesBetween(question, open, flats)) return picksHard(reply, question, listed(state)) ? pageRanking(state) : reply;
  // About the one open flat no ranking stands in: only a recommendation of it, against its hard sign, gives way to its facts.
  return hardSign(open) && recommendsOpen(reply, open, flats) ? facts() : reply;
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
