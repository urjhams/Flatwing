// What one question of the visitor may ask for (D-029): at most one consent card, none after a no, none for pets where
// no pet was named, none for a fact the page knows. It holds only while a turn of the assistant runs (js/ui/turn.js):
// buttons of the page and outside agents are not counted. The behaviour is in ../../flows/consent_loop.test.mjs.
import { flatLines, topicsOf } from "./answer_first.js";
import { floorOf, listed, listedSide } from "./store.js";
import { rentMissing, rentOf } from "../rent_agent.js";

// The tools whose card asks or records something. After a card the model is not offered them again in that turn.
const ASKING = /^website_(?:ask_|rent_ask|rent_note|note_reply|check_landlord_contact|get_landlord_facts)/;

// Animals that topicsOf does not know by name.
const PETS = /(?<!\p{L})(?:kittens?|pupp(?:y|ies)|rabbits?|bunn(?:y|ies)|hamsters?|guinea pigs?|chinchillas?|ferrets?|mouse|mice|rats?|parrots?|budgies?|birds?|fish|aquarium|tortoises?|turtles?|snakes?|lizards?|geckos?|reptiles?|animals?|kater|kätzchen|hündin(?:nen)?|welpen?|kaninchen|hasen?|meerschweinchen|frettchen|wellensittiche?|papagei(?:en)?|vogel|vögel|fische?|schildkröten?|schlangen?|reptil(?:ien)?|tiere?)(?!\p{L})/iu;
// Dogs and cats named by their breed, in English and German, and German words that end in -hund or -katze.
const BREEDS = /(?<!\p{L})(?:\p{L}+(?:hunde?n?|katzen?)|(?:golden |labrador )?retrievers?|labradors?|\p{L}*doodles?|\p{L}*terriers?|\p{L}*spaniels?|\p{L}*pudeln?|\p{L}*dackel[ns]?|\p{L}*pinschern?|\p{L}*schnauzern?|(?:french |english )?bulldogs?|bulldoggen?|poodles?|dachshunds?|shepherds?|husk(?:y|ies)|beagles?|pugs?|mops|möpse|chihuahuas?|collies?|corgis?|rottweilers?|dob(?:er|erm)ans?|dobermänner|dalmatians?|dalmatiner|boxers?|greyhounds?|whippets?|windhunde?|mastiffs?|doggen?|pit ?bulls?|spitz|malinois|huskys|havanese|havaneser|maltese|malteser|akitas?|samoyeds?|tomcats?|maine coons?|ragdolls?|sphynx|shorthairs?)(?!\p{L})/iu;
const namesPet = (text) => topicsOf(text).includes("pets") || PETS.test(text) || BREEDS.test(text);
// The visitor's own words that ask to ask the owner or company: then what only a listing says may be asked for. A
// request is one sentence that names the owner's side and holds a verb of asking or checking, in any order; or such a
// verb aimed at "them"; or a bare "ask" or "can you ask". What the owner asks or writes is no request.
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const OWNERS = "(?:owner|landlord|agent)(?:['’]?s)?|landlady|compan(?:y|ies)|office|vermieter(?:in)?[ns]?|eigentümer(?:in)?[ns]?|(?:haus)?verwaltung|makler(?:in)?[ns]?|firma";
// Not the nouns: "eine Frage an die Firma", "welche Fragen".
const NOUN = "(?<!(?:eine|die|der|meine|deine|eure|ihre|keine|welche|andere|offene|offenen|zur|in) )";
const VERBS = [
  "ask(?:ing)?|writ(?:e|ing)|get(?:ting)? in touch|reach(?:ing)? out|[ei]nquir(?:e|ing)",
  "(?:contact(?:ing)?|messag(?:e|ing))(?= (?:the|my|this|that|them|him|her)\\b)",
  "find(?:ing)? out(?=[^.!?]*\\bfrom\\b)",
  "(?:(?:double[- ]?)?check|confirm|verify|clarify)(?:ing)?(?=[^.!?]*\\bwith\\b)",
  NOUN + "(?:nach|an)?frag(?:e|en|st|t)?",
  "(?:an)?schreib(?:e|en|st|t)?|(?:nach|an)zu(?:fragen|schreiben|haken)|erkundig(?:e|en|st|t)?|(?:ab)?klär(?:e|en|st|t)?|kontaktier(?:e|en|st|t)?|(?:nach)?haken?",
  // "Ich will vom Vermieter wissen", not "was wissen wir über ihn".
  "(?<=(?:möchte|will|würde|wüsste|wollen|möchten)(?!\\p{L})[^.!?]*)wissen",
  // "Email the company", not "their email" or "the company's email address".
  "(?<!(?<!\\p{L})(?:the|a|an|their|by|per|die|eine|der) )(?<!['’]s )e-?mail(?:ing|e|en|st|t)?(?!\\s+(?:address|adresse|of|from|is)(?!\\p{L}))",
  "send(?:ing)?(?=[^.!?]*\\b(?:question|message|e-?mail|note)\\b)",
  "schick(?:e|en|st|t)?(?=[^.!?]*(?:frage|nachricht|mail))",
].join("|");
const whole = (source) => new RegExp("(?<!\\p{L})(?:" + source + ")(?!\\p{L})", "iu");
const VERB = "(?:ask|write to|e-?mail|contact|message|confirm with|check with)";
// What leads into a plain order: "please also", "can you just", "I'd like you to".
const LEAD = "(?:please|(?:can|could|will|would) you|i (?:want|need) you to|i(?:['’]d| would) like you to)(?:\\s+(?:please|also|just|kindly|then|now|quickly|go ahead and))*";
const FILLER = "(?:doch|mal|bitte|einfach|kurz) ";
// Where a plain order starts: the sentence, after any short words. "OK, then just", "Go ahead and".
const START = "^\\W*(?:(?:yes|ok(?:ay)?|so|and|then|just|now|please|kindly|go ahead(?: and)?|go on|ja|bitte|dann)\\b[\\s,.!]*)*";
const ORDER = "(?:" + START + "|\\b" + LEAD + "\\s+)";
// These need no name: the verb is aimed at "them", or the sentence is a plain order or "can you".
const UNNAMED = [
  "\\b" + VERB + "\\s+(?:them|him|her|whether|if)\\b",
  START + VERB + "\\b(?!\\s+you)",
  // "Can you double check that with them?": the thing to check stands before "with them".
  ORDER + "(?:double[- ]?)?(?:check|confirm|verify|clarify)(?:\\s+(?!(?:if|whether)\\b)\\p{L}+){0,4}?\\s+with (?:them|him|her)\\b",
  // "Then find out, please": nothing but the order, so no "find out how far it is".
  ORDER + "find out(?:\\s+(?:that|this|it|for me|please|now|then|too))*\\s*(?=[,.!?]|$)",
  START + "frag(?:t)?(?:\\s+(?:einfach|doch|mal|bitte|kurz|nach|dann))*\\s*(?=[,.!?]|$)",
  "\\b" + LEAD + "\\s+" + VERB + "\\b(?!\\s+(?:you|me\\b))",
  "\\bfind(?:ing)? out from (?:them|him|her)\\b",
  "\\b(?:get|have) (?:them|him|her) (?:to )?(?:confirm|check|verify|clarify)\\b",
  "\\bsend (?:them|him|her) (?:an? )?(?:question|message|e-?mail|note)\\b",
  "\\b(?:nachhaken|nachzuhaken)\\b",
  // "Fragst du für mich nach", "hakst du nach": the "nach" that ends the clause.
  "\\b(?:fragst du|fragt ihr|hakst du|hakt ihr|haken sie)\\b(?! mich)[^.!?]*?\\bnach(?=\\s*(?:[,.?!]|$))",
  // "Kannst du sie fragen": "them" before the verb.
  "\\b(?:kannst du|könnt ihr|können sie|könntest du|würdest du)\\b[^.!?]*\\b(?:sie|ihn|ihm|ihnen)\\b[^.!?]*(?<!\\p{L})(?:nach|an)?(?:fragen|schreiben)\\b",
  "\\bfrag(?:e|t|en)? (?:" + FILLER + ")*(?:sie|ihn|bitte|doch|mal|die|den|nach|bei)\\b",
  "\\bfragt? (?:" + FILLER + ")*(?:das|der)\\b", // not after "Frage", which is the question itself
  "\\b(?:nachfragen|anschreiben|kontaktiere?n?|erkundigen?)\\b",
].map((source) => new RegExp(source, "iu"));
// The owner is the one who asks or writes: "will the landlord ask me", "was schreibt der Vermieter".
const theirs = (owner) => [
  "\\b(?<!\\b(?:please|kindly|you|to) )(?:did|does|do|will|would|is|are|has|have|can|could|might|may|should) (?:the |my |this |that )?(?:" + owner + ") (?:\\p{L}+ )?(?:ask|writ|contact|messag|check|confirm|verify|send|e-?mail)",
  "(?<!\\p{L})(?:hat|will|wird|möchte) (?:der|die) (?:" + owner + ")(?!\\p{L})",
  "(?<!\\p{L})(?:fragt|schreibt|schickt|klärt) der (?:vermieter|eigentümer|makler)",
  "(?<!\\p{L})(?:der (?:vermieter|eigentümer|makler)|die (?:vermieterin|eigentümerin|firma|(?:haus)?verwaltung)) (?:\\p{L}+ )?(?:fragt|schreibt|schickt)(?!\\p{L})",
  "(?<!\\p{L})(?:was|warum|wie\\p{L}*) (?:fragt|schreibt|schickt|klärt) (?:der|die)(?!\\p{L})",
].map((source) => new RegExp(source, "iu"));
// Before those words in the same clause: a no, or the visitor wondering about asking, or whether it was done.
const NOT_ASKED = /\b(?:not|never|don['’]?t|without|(?:should|shall|can|may|could|must) i|do i (?:need|have) to|should we|(?:did|have|has) (?:you|we|i|they)|nicht|kein\w*|ohne|soll(?:te)? ich|sollten wir|darf ich|kann ich|muss ich|hast du|habt ihr|haben sie)\b/i;
// Where a new clause begins: "I don't trust it, so please ask them" asks them.
const CLAUSE = /;|,\s*(?=(?:so|but|and|can|could|will|would|please|kindly|ask|aber|also|bitte|deshalb|daher|kannst|können|frag\p{L}*)(?!\p{L}))/iu;
function asksToAsk(question, state) {
  // A company's name, as the page knows it or as the listing's "Anbieter:" line gives it, and its first word.
  const names = state.flats.flatMap((flat) => flat.company?.name ?? /^Anbieter:\s*([^,\n]+)/imu.exec(flat.text ?? "")?.[1].trim() ?? []);
  const owners = [OWNERS, ...[...names, ...names.map((name) => name.split(" ")[0]).filter((first) => first.length > 3)].map(literal)].join("|");
  // "Get the owner to confirm", "have the landlord check".
  const through = "(?:get|have) (?:(?:the|my|this|that) )?(?:" + owners + ") (?:to )?(?:confirm|check|verify|clarify)";
  const owner = whole(owners), verb = whole(VERBS + "|" + through), own = theirs(owners);
  // "Why don't you ask them?" asks to ask: the "not" of it is no no.
  const said = question
    .replace(/\bwhy (?:don['’]?t (?:you|we)|not)(?: just)?\b/gi, "please")
    .replace(/\b(?:warum|wieso) (fragst du|fragt ihr|fragen sie)\b([^.!?]*?)\s+nicht\b/gi, "bitte $1$2")
    .replace(/\b(?:warum|wieso) nicht\b/gi, "bitte");
  return said.split(/(?<=[.!?:])\s+/).some((sentence) => sentence.split(CLAUSE).some((clause) => {
    const named = owner.test(sentence) ? verb.exec(clause) : null;
    const found = named ?? UNNAMED.map((one) => one.exec(clause)).find(Boolean);
    if (!found || own.some((one) => one.test(clause))) return false;
    // A no counts up to the verb, or up to the owner's name where that comes after it in the clause.
    const last = owner.exec(clause);
    const upTo = named && last && last.index > found.index ? last.index : found.index;
    return !NOT_ASKED.test(clause.slice(0, upTo));
  }));
}
const OPEN = /\b(?:still open|open (?:questions?|points?)|everything (?:that is )?open|noch offen|offene[nr]? fragen?)\b/i;
const BARE_YES = /^\W*(?:yes|yeah|ok(?:ay)?|sure|please do|do it|ja|gerne?|mach das)\b/i;
// A short go-ahead and nothing else.
const GO_AHEAD = /^\W*(?:(?:please|bitte)\b[\s,.!]*)?(?:go ahead|go on|send (?:it|that)|do so|please|los|schick(?: es| sie)?(?: ab)?)(?:[\s,]+(?:please|bitte))?\W*$/i;

let turn = null; // { question, before, card, refused }

export function beginTurn(question, history = []) {
  turn = { question, before: String(history.findLast((one) => one.role === "user")?.content ?? ""), card: null, steps: new Set(), refused: false };
}
export const endTurn = () => void (turn = null);
export const refused = () => Boolean(turn?.refused);
export const refuse = () => void (turn && (turn.refused = true));

/**
 * Take the one card of this question; false where it is gone. `site` names a source that needs two cards, one to find
 * its tools and one to call one (`phase`): both count as one, and each is shown once. The card of a note of the
 * visitor's own words is a card like the others.
 */
export function claimCard({ site, phase } = {}) {
  if (!turn) return true;
  const step = phase === "discover" ? "discover" : "call";
  if (turn.refused || (turn.card && (turn.card !== site || turn.steps.has(step)))) return false;
  turn.card = site ?? true;
  if (site) turn.steps.add(step);
  return true;
}
/** No card was shown after all. */
export const releaseCard = () => void (turn && (turn.card = null));

/** The request without the tools that would show another card. Another source's tools go once its call card is shown. */
export function withoutAsking(request) {
  if (!turn?.card && !turn?.refused) return request;
  const spent = turn.refused || turn.card === true || turn.steps.has("call");
  const asks = (name) => ASKING.test(name) || (spent && name?.startsWith("mcp_"));
  return { ...request, tools: request.tools?.filter((tool) => !asks(tool.function?.name)) };
}

function known(flat, fact) {
  if (flat.got?.[fact]) return true;
  if (fact === "side") return Boolean(listedSide(flat));
  if (fact === "floor") return floorOf(flat) !== null;
  // The page's own reading of the listing: a plain yes or no. "By arrangement" or an unclear line is no known fact.
  if (fact === "pets") return /^The listing says (?:yes|no) to pets/.test(flatLines(flat, "pets")[0] ?? "");
  if (fact === "built") return rentOf(flat).kind === "ok" && !rentMissing(flat).some((one) => one.what === "year built");
  return false;
}

/** For one question to all flats where some know the fact already: the ids of the others, which alone are asked. */
export function onlyUnknown(action, { fact } = {}, state) {
  if (!turn || action !== "ask_all" || asksToAsk(turn.question, state)) return null;
  const flats = listed(state), unknown = flats.filter((flat) => !known(flat, fact));
  return unknown.length === flats.length ? null : unknown.map((flat) => flat.id);
}

/** Why this question of the model is not put to the visitor, or null. */
export function needless(action, { flat: id, fact, what } = {}, state) {
  if (!turn || !["ask_owner", "ask_all", "rent_ask"].includes(action)) return null;
  const asked = fact ?? what, { question, before } = turn;
  const asks = asksToAsk(question, state);
  const followsUp = (asks || BARE_YES.test(question) || GO_AHEAD.test(question)) && (namesPet(before) || OPEN.test(before));
  if (asked === "pets" && !namesPet(question) && !OPEN.test(question) && !followsUp) {
    return "The visitor did not ask about pets, and children are not pets. Answer what was asked.";
  }
  if (asks) return null;
  const flats = action === "ask_all" ? listed(state) : state.flats.filter((flat) => flat.id === id);
  return flats.length && flats.every((flat) => known(flat, asked)) ? "The page knows this already. Do not ask for it: answer from what is known." : null;
}
