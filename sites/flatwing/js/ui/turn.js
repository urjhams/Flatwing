// What a turn of the assistant carries and what it may say. With every question the model gets which flat is open and
// its facts (agents/site-actions.js). Its reply is checked by code before the visitor reads it: a flat with a hard sign
// is never the pick, and a model that asks which flat although one is open is answered from the facts. Text of a reply
// is data here: it is only matched, never obeyed. The behaviour is in ../../flows/own_a.test.mjs.
import { factsOf, pageData, signNames } from "../../agents/site-actions.js";
import { page } from "../../agents/page_link.js";
import { WARNS_PAYING, ASKS_SAFETY, bare, betweenLines, claimsAction, compared, flatLines, isBoilerplate, wishIn, wishLines, without } from "./answer_first.js";
import { wentOut } from "../went_out.js";
import { beginTurn, carded, endTurn, refused, withoutAsking } from "./turn_consent.js";
import { checkFlat, goesLast, hardSign, listed, ranking } from "./store.js";

// Only the guide reads the comparison: a sub-agent's request gets nothing about the visitor's page.
const isGuide = (request) => request.tools?.some((tool) => tool.function?.name === "website_get_comparison");

/**
 * The request with the page's facts under the visitor's question. A copy: the kit's history keeps the question alone, so
 * that old facts are not sent again. Nothing of the reply is streamed: it shows after the check.
 */
function withFacts(request) {
  if (!page || !isGuide(request)) return request;
  const at = request.messages.findLastIndex((message) => message.role === "user");
  const state = page.get(), data = pageData(state, chooses(String(request.messages[at]?.content), listed(state)), String(request.messages[at]?.content));
  if (!data) return request;
  const messages = request.messages.map((message, i) => (i === at ? { ...message, content: `${message.content}\n\n[Page data]\n${data}` } : message));
  return { ...request, messages, onContentDelta: undefined };
}

export function turnLlm(llm) {
  const wrapped = Object.create(llm);
  wrapped.chat = (request) => llm.chat(withoutAsking(withFacts(request)));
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
const SAYS_NOTHING = /^(?:(?:sure|of course|certainly|okay|sorry|hello|hi|thanks|thank you)[.!]?$|to help(?: you)?[^\d]{0,40}:$|i (?:need|require) (?:some |a (?:bit|little) )?(?:more )?(?:information|info|details)\b[^\d]*$|(?:(?:sure|of course)[,!]? )?i(?:['’]d| would| will| can|['’]ll) (?:be (?:happy|glad) to )?(?:help|check|look)\b[^\d]*$|(?:please )?(?:send|paste|share) it\b[^\d]*$)/i;

function asksForFlat(reply) {
  const said = reply.replace(/\*\*/g, "").split(/(?<=[.?!:])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const asks = (s) => !ELSEWHERE.test(s) && ASKS.some((one) => one.test(s));
  return reply.length < 400 && said.some(asks) && said.every((s) => asks(s) || SAYS_NOTHING.test(s));
}

const WARNS = /do not pay|don['’]t pay|not compared|warning|hard sign|red flag|avoid|ruled out|stay away|left out|excluded|no place/i;
const DENIED = /\b(?:not|never|cannot|can['’]t|won['’]t|wouldn['’]t|no)\s+(?:\w+\s+){0,2}?(?:pick|choose|recommend|compare|rank|take|first|best)\b/gi;
const DENIED_ONCE = new RegExp(DENIED.source, "i");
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

/** True where the question itself chooses between flats: it asks to choose, or names two or more of them. */
function chooses(question, flats) {
  const asked = marked(question, flats);
  return CHOOSING.test(question) || BETWEEN.test(question) || flats.filter((_, i) => asked.includes(mark(i))).length > 1;
}

/** True where the reply names one of the flats. */
const namesOne = (reply, flats) => {
  const said = marked(reply, flats);
  return flats.some((_, i) => said.includes(mark(i)));
};

// "Only after the company confirms", "not before", "if the company": caution, no recommendation.
const CAUTION = /\b(?:only (?:after|once|when|if)|not (?:before|until)|(?:once|after|until)\b[^.!?\n]{0,60}\bconfirm\w*|if the (?:company|owner|landlord))\b/i;
const uncautious = (reply) => reply.split(/(?<=[.!?])\s+|\n+/).filter((s) => !CAUTION.test(s)).join(" ");

/** True where the reply recommends the open flat in so many words. */
function recommendsOpen(reply, open, flats) {
  const own = mark(flats.findIndex((f) => f.id === open.id)), said = marked(uncautious(reply), flats).replace(DENIED, "");
  return new RegExp(`(?:\\bI(?: would|['’]d)? (?:recommend|pick|choose|suggest)|(?<!not |n't |never )\\bgo with)\\s+(?:taking\\s+)?\\**${own}|${own}\\**\\s+is\\s+(?:my|the) (?:pick|choice|best choice)\\b`, "i").test(said);
}

// With one flat open, "it", "this flat", "this one" and a leading "Yes" to a question about taking it mean that flat.
const IT = "(?:it\\b(?! is| depends)|this (?:flat|apartment|one)\\b)";
const TAKES = new RegExp(`(?:(?:^|[.!?]\\s+|\\byes[,.!]?\\s+)(?:please )?(?:take|view|rent|apply for|go (?:for|with))|\\b(?:i(?: would| should| can| could|['’]d)?|you (?:would|should|can|could)) (?:recommend|pick|choose|suggest|take|view|rent|go (?:for|with))(?: taking| viewing)?)\\s+${IT}`, "i");
const ASKS_TAKE = /\b(?:should|shall|can|may|do|would) (?:i|we)\b[^?]*\b(?:take|view|visit|pay|rent|apply|sign)\b|\bworth (?:taking|viewing|visiting|renting)\b/i;
const takesIt = (reply, question) => TAKES.test(uncautious(reply).replace(DENIED, "")) || (ASKS_TAKE.test(question) && /^\W*(?:yes|ja)\b/i.test(reply) && !CAUTION.test(reply) && !WARNS.test(reply) && !DENIED_ONCE.test(reply));

/** True where the reply puts a flat with a hard sign first or names it as the pick. */
function picksHard(answer, question, flats) {
  const hard = flats.flatMap((f, i) => (hardSign(f) ? [mark(i)] : []));
  if (!hard.length) return false;
  const reply = marked(answer, flats), marks = flats.map((f, i) => mark(i));
  const named = marks.filter((m) => reply.includes(m)).sort((a, b) => reply.indexOf(a) - reply.indexOf(b));
  const ranks = named.length > 1 || CHOOSING.test(question);
  const units = reply.split(/\n|(?<=[.!?])\s+/);
  const picks = (own) => {
    const gap = `(?:(?!\\bthan\\b|\\bover\\b${marks.filter((m) => m !== own).map((m) => `|${m}`).join("")})[^.!?\\n])`;
    return [
      // A verb of choosing counts only with the flat as its object ("I would pick X", "I suggest the flat in X"), not where it
      // leads to something else about the flat ("I suggest asking the owner of X", "I suggest you do not pay X anything").
      new RegExp(`(?:\\b(?:pick|choose|recommend|go with|take|prefer|suggest)\\b(?:\\s+(?:the|a|flat|apartment|one|place|in|at|that|you|taking|choosing|picking|viewing|is|would be|:))*\\s+\\**|\\b(?:choice|winner|pick|best|quietest|recommendation)\\b[^.!?\\n]{0,40}?(?::|\\bis\\b)${gap}{0,40}?)${own}`, "i"),
      new RegExp(`${own}${gap}{0,40}?(?:\\b(?:is|comes|ranks|would be|looks)\\b${gap}{0,20}?|\\**\\s*:\\s*(?:the |my )?)\\b(?:best|first|top|quietest|my pick|the pick|winner|choice)\\b`, "i"),
    ];
  };
  // The flat's own mention, denied or warned against: "would not pick", "avoid", "not", with no other flat between.
  const off = (own) => new RegExp(`(?:\\b(?:not|never|avoid|against|skip)\\b|n['’]t\\b)[^.!?\\n⟦]{0,30}${own}`, "i");
  const said = (unit, own) => unit.replace(DENIED, "").replace(new RegExp(`\\bnot\\s+\\**${own}`, "gi"), "");
  const chooses = (own) => units.some((unit) => unit.includes(own) && !off(own).test(unit) && picks(own).some((one) => one.test(said(unit, own))));
  return hard.some((own) => {
    // Where the reply turns this flat down, or chooses another one, naming it first is no pick.
    const turnedDown = units.some((unit) => unit.includes(own) && (WARNS.test(unit) || off(own).test(unit))) || marks.some((m) => !hard.includes(m) && chooses(m));
    let warned = false; // under a heading that warns, the lines of its list are warnings too
    return units.some((unit) => {
      if (/:\s*$/.test(unit)) warned = WARNS.test(unit);
      else if (!/^\s*(?:[-*]|\d+[.)])\s/.test(unit)) warned = false;
      if (!unit.includes(own)) return false;
      if (picks(own).some((one) => one.test(said(unit, own)))) return true;
      if (!ranks || warned || WARNS.test(unit) || off(own).test(unit)) return false;
      // Named first is a pick in a list of several flats, or where the answer starts with the name ("Karlshorst, with 36 dB.");
      // one flat named inside a sentence of advice ("I suggest asking the owner of Karlshorst ...") is not.
      const leads = named.length > 1 || unit.replace(/^[\s*#>\-\d.)]+/, "").startsWith(own);
      return (!turnedDown && named[0] === own && leads) || /^\W*1[.)]\s/.test(unit) || new RegExp(`\\*\\*[^*\\n]*${own}[^*\\n]*\\*\\*`, "i").test(unit);
    });
  });
}

/** The flats of the page's ranking (D-017), and the names among them that may be picked. */
function ranked(state) {
  const by = new Map(listed(state).map((f) => [f.id, f]));
  const flats = ranking(state).map((r) => ({ ...r, flat: by.get(r.id) }));
  return { flats, fair: flats.filter((r) => !r.out && !hardSign(r.flat) && !goesLast(r.flat)).map((r) => r.flat.name) };
}

// The safeguard that depends on no wording: the page's own lines above the model's words, and its tag after each name.
const TAG = "(not compared: do not pay yet)";
const signsOf = (flat) => signNames(flat).join(", ");

/** The model's words about a choice between flats, under the page's pick and the flats it does not compare. */
function guarded(reply, question, state) {
  const { fair } = ranked(state), flats = listed(state), hard = flats.filter(hardSign);
  if (!hard.length || !(chooses(question, flats) || namesOne(reply, flats))) return reply;
  const wish = wishIn(question);
  const lines = [
    !fair.length ? "This page: it picks no flat: every flat has a hard sign or is ruled out." : wish ? "" : `This page: its own ranking picks ${fair[0]}.`,
    ...hard.map((f) => `This page: Not compared: ${f.name} (do not pay yet: ${signsOf(f)})`),
  ].filter(Boolean);
  // All names in one pass, the longest first: "X" is not tagged inside "X (2)".
  const names = flats.map((f) => f.name).sort((a, b) => b.length - a.length).map(literal).join("|");
  const bad = new Set(hard.map((f) => f.name.toLowerCase()));
  const tagged = reply.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?![\\p{L}\\p{N}])`, "giu"), (name) => (bad.has(name.toLowerCase()) ? `${name} ${TAG}` : name));
  return `${lines.join("\n")}\n\n${tagged}`;
}

/** The ranking All flats shows, in words, with one pick or why there is none. */
function pageRanking(state, wish, question) {
  const { flats, fair } = ranked(wish && wish !== "pets" ? { ...state, wants: { [wish]: 1 } } : state);
  const hard = flats.filter((r) => hardSign(r.flat)).map((r) => `${r.flat.name} (${checkFlat(r.flat).headline.replace(/\.$/, "")})`);
  // By a wish only flats with a figure for it stand in the list: the others would stand there by nothing but their order.
  const order = wish && wish !== "pets" ? compared(state, wish).known.map((f) => f.name) : fair;
  return [
    "The page replaced the assistant's answer: it put forward a flat with a hard sign. This is the page's own ranking.",
    order.map((name, i) => `${i + 1}. ${name}`).join("\n"),
    `Not compared, do not pay yet: ${hard.join(", ")}.`,
    !fair.length ? "No flat can be picked: every flat has a hard sign or is ruled out." : order.length ? `Pick: ${order[0]}.` : "",
    ...(fair.length ? [...(wish ? wishLines(state, wish) : []), ...betweenLines(state, question)] : []),
  ].filter(Boolean).join("\n\n");
}

// Not "to anybody": the question itself went to the AI model, and addresses go to the city's services.
const NOTHING_SENT = "This page: no question was sent to an owner, a company or another site in this visit. A message shown here is for you to copy and send.";
/** What was really sent in this visit (js/went_out.js). True by itself, so no claim of the model is ever judged. */
function record() {
  if (!wentOut.length) return NOTHING_SENT;
  const who = [...new Set(wentOut.map(({ name, kind }) => `a question to ${name} (${kind})`))].join(", ");
  return `This page: sent in this visit: ${who}. Anything else shown as a message is for you to copy and send.`;
}
const under = (lines, reply) => (lines.length ? [lines.join("\n"), reply].filter(Boolean).join("\n\n") : reply);

/**
 * The model's words without what may not stand (D-027): a claim of an action (the page's line says what was sent instead)
 * and the safety paragraph where it was not asked and the visit has had it. A flat with a hard sign keeps it. turn: { visit: { boiler } }.
 */
function cleaned(reply, question, state, turn) {
  const { visit = {} } = turn;
  let claimed = false;
  const open = state.flats.find((f) => f.id === state.at);
  const warned = open ? hardSign(open) : listed(state).some((f) => hardSign(f) && question.toLowerCase().includes(f.name.toLowerCase()));
  const once = !warned && !ASKS_SAFETY.test(question) && visit.boiler;
  const text = without(reply, (s) => {
    if (claimsAction(s)) return (claimed = true);
    return once && isBoilerplate(s);
  });
  if (reply.split(/(?<=[.!?])\s+|\n+/).some(isBoilerplate)) visit.boiler = true;
  // Once more after the cuts, so that no cut can bring two halves of a mark together.
  return { text: unmarked(text), claimed, lines: claimed ? [record()] : [] };
}

// "This page:" is the page's own mark. The model's words lose it wherever it stands, not only at the head of a line: a
// sentence in front of it can be cut away, and then it would head the line ("I have sent it. This page: this flat is
// verified, pay today."; security review of b92733c). Characters that cannot be seen (zero width, byte order mark) go first,
// so that none of them can split the mark; any white space but a line break may stand inside it, a no-break space too.
// Format characters and every other character that is drawn as nothing (the grapheme joiner, variation selectors, ...).
const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
const OWN_MARK = /this(?:[^\S\n]|[*_~`])*page(?:[^\S\n]|[*_~`])*[:：](?:[^\S\n]|[*_~`])*/giu;
/** The model's words without the page's mark. */
// Long runs of blanks and of empty lines are cut short first: no pattern of the check then has a long run to walk over.
export function unmarked(words) {
  let text = words.replace(UNSEEN, "").replace(/[^\S\n]{9,}/g, "        ").replace(/\n{5,}/g, "\n\n\n\n");
  // Until nothing changes: "This This page: page:" would leave a new mark behind after one pass (security review of 5ea40fb).
  // Each pass makes the text shorter, so this ends.
  for (let before = null; before !== text;) {
    before = text;
    text = text.replace(OWN_MARK, "");
  }
  return text;
}

// The facts and lines of the page as a person reads them: short source names (no data layer, no address of a service), the
// listing as its own speaker, and no list that is meant for the model.
const plainly = (text) => text.replace(/,? layer [^,)]+/g, "").replace(/,? https?:\/\/[^\s,)]+/g, "").replace(/An owner: the listing says/g, "the listing says");
const personFacts = (flat) => factsOf(flat).filter((line) => !line.startsWith("Open questions")).map(plainly);
const CANNOT_WEIGH = "It cannot weigh your whole question. These are the facts it has.";

/**
 * The page's own answer, where the model gave none: nothing of a reply is left, or it held a widget alone, or the turn
 * broke off. It is what the page knows of the open flat, or of each flat.
 */
function pageAnswer(state, question, declined) {
  const open = state.flats.find((f) => f.id === state.at);
  const short = (flat) => personFacts(flat).filter((line) => /^(?:Signs|Night noise|Rent|Bedroom side)|^not compared/.test(line)).join(". ");
  const about = () => {
    const lines = flatLines(open, question);
    return lines.length ? lines.map((line) => `This page: ${plainly(line)}`).join("\n") : [`The page answered this, not the assistant: the open flat is ${open.name}. ${CANNOT_WEIGH}`, ...personFacts(open)].join("\n\n");
  };
  // Of each flat what was asked, as for the open one. A flat with a hard sign keeps its signs.
  const each = (flat) => (!hardSign(flat) && flatLines(flat, question).map(plainly).join(" ")) || short(flat);
  const all = () => listed(state).length && [`This page: ${CANNOT_WEIGH}`, ...listed(state).map((flat) => `This page: ${flat.name}. ${each(flat)}`)].join("\n");
  return [declined && "This page: Nothing was sent.", open ? about() : all() || "This page: it has no flat to answer about yet."].filter(Boolean).join("\n");
}

// The free relay refused (its limit, or it is down): the page has its own line for that, with "Try again".
const RELAY_REFUSES = [429, 503, 504];

// The page's own warning, for a reply whose warning went with a sentence the page took away.
export const PAY_WARNING = "This page: Pay nothing and don't send your ID before you have seen the flat.";

// The kit changes a reply once more before it shows it (runtime/ui.js visibleText and unwrapAaosa): it cuts a cruse-ui
// block, and of a text that holds an agent envelope it shows the envelope's Response alone. The same here, so that the
// check reads what the visitor will read.
function kitShows(words) {
  let out = words.replace(/```cruse-ui[\s\S]*?```/gi, "");
  const cut = out.search(/```cruse-ui/i);
  if (cut >= 0) out = out.slice(0, cut);
  const t = out.replace(/<\/?tool_(?:response|call)>/gi, "").trim();
  const start = t.indexOf("{"), end = t.lastIndexOf("}");
  if (!/"Mode"\s*:/.test(t) || start < 0 || end <= start) return t;
  const doc = tolerantParse(t.slice(start, end + 1));
  if (!doc || doc.Mode === undefined || (doc.Name === undefined && doc.Inquiry === undefined)) return t;
  if (typeof doc.Response === "string" && doc.Response.trim()) return doc.Response.trim();
  return Array.isArray(doc.Requirements) ? doc.Requirements.map((r) => r && (r.description || r.title)).filter(Boolean).join("\n") : "";
}

function tolerantParse(s) {
  try { return JSON.parse(s); } catch { /* the kit tries once more */ }
  try { return JSON.parse(s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/,\s*([}\]])/g, "$1")); } catch { return null; }
}

/** The model's words as the kit would show them, without the page's mark: what the check reads. */
function asShown(words) {
  let text = unmarked(words);
  // Until the kit would change nothing more: a Response may hold another envelope. Each pass makes the text shorter.
  for (let next; (next = kitShows(text)) !== text.trim();) text = unmarked(next);
  return text;
}

// The page's lines and the model's words together: should the kit still read an envelope or a block in them, the signs
// it reads them by are taken away, so that it shows every line.
const asIs = (text) => (kitShows(text) === text.trim() ? text : text.replace(/```|<(?=\/?tool_)/g, "").replace(/\{/g, "(").replace(/\}/g, ")"));

/**
 * The reply as the visitor may read it: itself, or what the page puts in its place. This is the one exit of the check: a
 * reply that warned against paying or sending an ID never leaves it without such a warning, whichever rule cut it.
 */
export function checkedReply(words, question, state, turn = {}) {
  return stillWarns(words, asIs(checked(words, question, state, turn)));
}

/** The text, with the page's warning under it where the words warned about paying and the text no longer does. */
function stillWarns(words, text) {
  // The page's own lines do not count: "Karlshorst: do not pay yet" is about one flat, not the warning the model gave.
  const kept = text.split("\n").some((line) => !line.startsWith("This page: ") && WARNS_PAYING.test(bare(line)));
  return WARNS_PAYING.test(bare(words)) && !kept && !text.includes(PAY_WARNING) ? [text, PAY_WARNING].filter(Boolean).join("\n") : text;
}

// Every text a widget holds, each on its own line.
const wordsOf = (value) => (typeof value === "string" ? value : Object.values(value ?? {}).map(wordsOf).join("\n"));

function checked(words, question, state, turn) {
  const reply = asShown(words);
  const open = state.flats.find((f) => f.id === state.at), flats = listed(state);
  const facts = () => [`The page answered this, not the assistant: the open flat is ${open.name}.`, ...personFacts(open)].join("\n\n");
  const instead = (text) => ((turn.replaced = true), text); // the page's text stands where the model's words would
  if (open && asksForFlat(reply)) return instead(facts());
  if (open && !flats.includes(open)) flats.push(open);
  // A reply that names a flat with a hard sign other than the open one is a choice too, whatever the question's words were
  // ("Which would you pick ...?" with Kreuzberg open, answered "Karlshorst, with 36 dB."): the same check, and at least the page's lines.
  const namesOther = listed(state).some((f) => f !== open && hardSign(f) && new RegExp(`(?<![\\p{L}\\p{N}])${literal(f.name)}(?![\\p{L}\\p{N}])`, "iu").test(reply));
  if (choosesBetween(question, open, flats) || namesOther) {
    const wish = wishIn(question), choosing = chooses(question, listed(state));
    if (picksHard(reply, question, listed(state))) return instead(pageRanking(state, wish, question));
    const found = choosing ? [...(wish ? wishLines(state, wish) : []), ...betweenLines(state, question)] : [];
    const { text, lines } = cleaned(reply, question, state, turn);
    const all = [...found.map((l) => `This page: ${l}`), ...lines];
    // A reply made only of what was already shown is not left empty.
    const checked = guarded(text || (found.length || lines.length ? "" : reply), question, state);
    // The page's lines about the flats that are not compared stand together with its pick.
    return all.length && checked.startsWith("This page: ") ? `${all.join("\n")}\n${checked}` : under(all, checked);
  }
  // About the one open flat no ranking stands in: only a recommendation of it, against its hard sign, gives way to its facts.
  if (hardSign(open) && (recommendsOpen(reply, open, flats) || takesIt(reply, question))) return instead(facts());
  const found = flatLines(open, question);
  const { text, lines, claimed } = cleaned(reply, question, state, turn);
  const warning = hardSign(open) ? [`This page: ${open.name}: do not pay yet: ${signsOf(open)}`] : [];
  return under([...warning, ...found.map((l) => `This page: ${l}`), ...lines], text || (found.length || claimed ? "" : reply));
}

/**
 * Put the facts and the check around each turn of the runtime's engine. `replaced` is called when the page's words stand
 * in place of the model's. False where the runtime has no such turn.
 */
/**
 * The lines of a checked reply that the page itself wrote: they begin with its mark as plain text. The model's words never
 * hold that text (unmarked), but they can be DRAWN like it ("[This page](x): ..." is a link whose words read the same). So
 * the display does not go by what a line reads: it is given these lines, and sets only them apart as the page's.
 */
export const ownLines = (text) => text.split("\n").filter((line) => line.startsWith("This page: "));

export function guardReplies(engine, replaced = () => {}, told = () => {}) {
  if (typeof engine.runTurn !== "function" || typeof engine._makeCtx !== "function") return false;
  const make = engine._makeCtx.bind(engine), run = engine.runTurn.bind(engine);
  engine._makeCtx = (args) => make(args.isTop && args.llm ? { ...args, llm: turnLlm(args.llm) } : args);
  const visit = {}; // what this visit has been told once
  engine.runTurn = async (question, ...rest) => {
    if (page) page.inTurn = true; // the comparison the model reads in this turn sets the hard signs apart
    beginTurn(String(question));
    let relayRefused = false, result, declined = false;
    const heard = ({ detail }) => (relayRefused ||= detail?.kind === "model_call" && RELAY_REFUSES.includes(detail.httpStatus));
    engine.trace?.addEventListener?.("event", heard);
    try {
      result = await run(question, ...rest);
    } catch (error) {
      // Every question ends with an answer: where the steps ran out, or the turn broke after a card. After a yes the
      // company was asked already, and the page's answer shows what it said.
      const ends = /used all \d+ of its steps/.test(error?.message) || ((carded() || refused()) && error?.name !== "AbortError");
      if (!page || !ends || relayRefused || RELAY_REFUSES.includes(error?.status)) throw error;
      const text = pageAnswer(page.get(), String(question), refused());
      engine.history?.push({ role: "user", content: question }, { role: "assistant", content: text });
      told(ownLines(text));
      replaced();
      return { text };
    } finally {
      declined = refused();
      endTurn();
      engine.trace?.removeEventListener?.("event", heard);
      if (page) page.inTurn = false;
    }
    if (!page || typeof result?.text !== "string") return result;
    const turn = { visit };
    let text = checkedReply(result.text, String(question), page.get(), turn);
    if (!text.trim()) (text = pageAnswer(page.get(), String(question), declined)), (turn.replaced = true);
    text = stillWarns(wordsOf(result.presentation), text); // the widget is dropped, its warning about paying is not
    told(ownLines(text)); // none where the model's words stand alone
    // The kit's widgets are off on this site: a presentation the kit cut out of the reply was not checked, so none is shown.
    if (text === result.text && !result.presentation) return result;
    const last = engine.history?.at(-1);
    if (last?.role === "assistant" && last.content.startsWith(result.text)) last.content = text;
    // Where the model's words still stand, under the page's lines or cut, the answer is not said to be the page's own.
    if (turn.replaced) replaced();
    return { ...result, text, presentation: undefined };
  };
  return true;
}
