// What one question of the visitor may ask for (D-029): at most one consent card, none after a no, none for pets where
// no pet was named, none for a fact the page knows. It holds only while a turn of the assistant runs (js/ui/turn.js):
// buttons of the page and outside agents are not counted. The behaviour is in ../../flows/consent_loop.test.mjs.
import { flatLines, topicsOf } from "./answer_first.js";
import { floorOf, listed, listedSide } from "./store.js";
import { rentMissing, rentOf } from "../rent_agent.js";

// The tools whose card asks or records something. After a card the model is not offered them again in that turn.
const ASKING = /^website_(?:ask_|rent_ask|rent_note|note_reply|check_landlord_contact|get_landlord_facts)/;

const PETS = /\b(?:kitten|pupp(?:y|ies)|rabbits?|hamsters?|guinea pigs?|parrots?|birds?|welpen?|kaninchen|vogel|vögel)\b/i;
const namesPet = (text) => topicsOf(text).includes("pets") || PETS.test(text);
// The visitor's own words that ask to ask: then what only a listing says may be asked for.
const SAYS_ASK = /\b(?:ask|write to|contact|confirm with|check with|nachfragen|anschreiben|kontaktiere?n?|erkundigen?)\b|\bfrag(?:e|t|en)? (?:sie|ihn|bitte|mal|die|den|nach|bei)\b/i;
const OPEN = /\b(?:still open|open (?:questions?|points?)|everything (?:that is )?open|noch offen|offene[nr]? fragen?)\b/i;
const BARE_YES = /^\W*(?:yes|yeah|ok(?:ay)?|sure|please do|do it|ja|gerne?|mach das)\b/i;

let turn = null; // { question, before, card, refused }

export function beginTurn(question, history = []) {
  turn = { question, before: String(history.findLast((one) => one.role === "user")?.content ?? ""), card: null, refused: false };
}
export const endTurn = () => void (turn = null);
export const refused = () => Boolean(turn?.refused);
export const refuse = () => void (turn && (turn.refused = true));

/**
 * Take the one card of this question; false where it is gone. `site` names a source that needs two cards (to find its
 * tools and to call one): both count as one. A note of the visitor's own words sends nothing, so it uses no card up.
 */
export function claimCard({ site, note } = {}) {
  if (!turn) return true;
  if (turn.refused) return false;
  if (turn.card) return Boolean(site) && turn.card === site;
  if (!note) turn.card = site ?? true;
  return true;
}
/** No card was shown after all. */
export const releaseCard = () => void (turn && (turn.card = null));

/** The request without the tools that would show another card. */
export function withoutAsking(request) {
  if (!turn?.card && !turn?.refused) return request;
  return { ...request, tools: request.tools?.filter((tool) => !ASKING.test(tool.function?.name)) };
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

/** Why this question of the model is not put to the visitor, or null. */
export function needless(action, { flat: id, fact, what } = {}, state) {
  if (!turn || !["ask_owner", "ask_all", "rent_ask"].includes(action)) return null;
  const asked = fact ?? what, { question, before } = turn;
  const followsUp = (SAYS_ASK.test(question) || BARE_YES.test(question)) && (namesPet(before) || OPEN.test(before));
  if (asked === "pets" && !namesPet(question) && !OPEN.test(question) && !followsUp) {
    return "The visitor did not ask about pets, and children are not pets. Answer what was asked.";
  }
  if (SAYS_ASK.test(question)) return null;
  const flats = action === "ask_all" ? listed(state) : state.flats.filter((flat) => flat.id === id);
  return flats.length && flats.every((flat) => known(flat, asked)) ? "The page knows this already. Do not ask for it: answer from what is known." : null;
}
