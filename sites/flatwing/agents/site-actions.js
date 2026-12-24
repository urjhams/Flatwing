// The page's actions for agents (SPEC section 4). They use the same functions as the buttons, on the state of
// the open page. A refusal is { ok: false, reason } and changes no
// answer. It changes nothing at all, except that a reply with a warning is kept and marked.
import { askAll } from "../js/ask_all.js";
import { DEMANDS } from "../js/decide.js";
import { write_message } from "../js/message.js";
import { read_reply } from "../js/reply.js";
import { addText, checkFlat, messageNumber, open, openPanel, openQuestions, ranking, replied, setWeight } from "../js/ui/store.js";
import { ADDRESS_FACTS } from "./address_facts.js";
import { page } from "./page_link.js";

// An agent's name for a property, and the page's name for its tile.
const PANELS = { night: "night", sun: "sun", rooms: "rooms", trip: "work", groceries: "food", kitas: "kids", safety: "safety", parks: "green", cost: "money" };
// These two have no panel on the page. Only the 3D draws them, and it has a house for the samples only.
const MAP_ONLY = ["parks", "cost"];
const FACTS = ["genuine", "side", "pets", "heating", "floor", "viewings"];

const no = (reason, more) => ({ ok: false, reason, ...more });
const NO_FLAT = "There is no such flat on the page. Read the flats with get_comparison.";
const NO_FACT = `This page can ask about: ${FACTS.join(", ")}.`;
const flatOf = (id) => page.get().flats.find((f) => f.id === id);
const messageFor = (flat, question) => write_message({ ref: messageNumber(flat) }, question);

// The version changes whenever the page's state does.
let seen = null, version = 0;

function comparison() {
  const state = page.get();
  if (state !== seen) [seen, version] = [state, version + 1];
  const sources = new Map();
  for (const flat of state.flats) {
    for (const { source, date } of Object.values(flat.facts)) if (source) sources.set(source, { source, date: date ?? null });
  }
  return {
    ok: true,
    demands: state.wants,
    ranking: ranking(state).map((r) => {
      const { id, name, facts } = flatOf(r.id);
      return { id, name, out: Boolean(r.out), monthly_eur: facts.monthly_eur?.value ?? null };
    }),
    questions: openQuestions(state),
    sources: [...sources.values()],
    version,
  };
}

function showOnMap({ flat, property }) {
  if (!flatOf(flat)) return no(NO_FLAT);
  if (!Object.hasOwn(PANELS, property)) return no(`This page can show: ${Object.keys(PANELS).join(", ")}.`);
  if (MAP_ONLY.includes(property) && !flatOf(flat).sample) return no("Parks and costs are only drawn for the sample flats, in the 3D map.");
  page.update(openPanel(open(page.get(), flat), PANELS[property]));
  return { ok: true, flat, property };
}

async function addListing({ text }) {
  if (typeof text !== "string" || !text.trim()) return no("Give an address or the text of a listing.");
  const before = page.get();
  const next = addText(before, text);
  page.update(next);
  if (next.history.length === before.history.length) return no(next.notice);
  const { id } = next.flats.at(-1);
  // The page asks the city's register by itself. Wait for it, a little longer than its own time limit.
  for (const end = Date.now() + 16_000; flatOf(id)?.looking && !flatOf(id).matches && Date.now() < end;) await new Promise((done) => setTimeout(done, 20));
  const flat = flatOf(id);
  if (!flat) return no(page.get().notice ?? "The flat is not on the page any more.");
  if (flat.matches) return no("That address exists more than once. The visitor chooses one on the page.", { matches: flat.matches.map((m) => m.label) });
  return { ...comparison(), added: id };
}

function setDemand({ demand, weight }) {
  if (!Object.hasOwn(DEMANDS, demand)) return no(`This page can weigh: ${Object.keys(DEMANDS).join(", ")}.`);
  if (weight !== 0 && weight !== 1) return no("The weight is 1 when it matters and 0 when it does not.");
  page.update(setWeight(page.get(), demand, weight));
  return comparison();
}

// The page shows the question as its buttons do, with a consent card where a company can be asked. The agent
// gets what the page already has: askAll without a partner reaches nobody.
async function ask(flats, fact, show) {
  await show?.();
  const { answers, messages } = await askAll(flats, fact);
  return {
    ok: true,
    sent: "Nothing was sent to anybody. Where a company can be asked, the page shows a consent card and only the visitor can send it.",
    answers,
    messages: messages.map((id) => ({ flat: id, ...messageFor(flatOf(id), fact) })),
  };
}

const askOwner = ({ flat, fact }) => (!flatOf(flat) ? no(NO_FLAT) : !FACTS.includes(fact) ? no(NO_FACT) : ask([flatOf(flat)], fact, page.askOne && (() => page.askOne(flat, fact))));
const askEvery = ({ fact }) => (FACTS.includes(fact) ? ask(page.get().flats, fact, page.askEvery && (() => page.askEvery(fact))) : no(NO_FACT));

function checkListingOf({ flat }) {
  const target = flatOf(flat);
  if (!target) return no(NO_FLAT);
  const result = checkFlat(target);
  if (!result) return no("There is no listing text for this flat. Paste the whole listing first.");
  // The listing of a sample was not pasted by the visitor.
  const signs = result.signs.map((s) => (target.sample ? { ...s, source: s.source?.replace("The listing you pasted", "The sample listing, invented") } : s));
  return { ok: true, flat, ...result, signs };
}

function writeMessage({ flat, question }) {
  if (!flatOf(flat)) return no(NO_FLAT);
  if (typeof question !== "string" || !question.trim()) return no("Say what to ask.");
  return { ok: true, ...messageFor(flatOf(flat), question) };
}

function noteReply({ flat, fact, reply }) {
  if (!flatOf(flat)) return no(NO_FLAT);
  if (typeof fact !== "string" || typeof reply !== "string") return no("Give the question that was asked and the reply.");
  const { company, got } = flatOf(flat);
  const date = new Date().toISOString().slice(0, 10);
  const read = read_reply(reply, { flat, fact, date, company });
  const { quote, signs, ask: toAsk } = read;
  if (!read.settle) {
    // Kept as a pasted reply is, so that what it asks for is marked on the page (BH-035).
    const marked = signs.length || toAsk.length;
    if (marked) page.update(replied(page.get(), flat, fact, read, date));
    return no(marked ? "This reply does not clearly answer the question. It is kept, and its line is marked on the page." : read.why, { quote, signs, ask: toAsk });
  }
  page.update(replied(page.get(), flat, fact, read, date));
  if (flatOf(flat).got?.[fact] === got?.[fact]) return no("This question already has an answer that counts more. The reply is kept beside it.", { quote, signs, ask: toAsk });
  return { ...comparison(), flat, fact, value: read.settle.value, quote, signs, ask: toAsk };
}

const text = (description) => ({ type: "string", description });
const FLAT = text("From get_comparison.");
const FACT = { type: "string", enum: FACTS };
const input = (properties = {}) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const ACTIONS = [
  ["get_comparison", "read", "Read the demands, the ranking with why each flat stands there, the open questions and the sources. Changes nothing.", input(), comparison],
  ["show_on_map", "read", "Show one property of one flat on the page.",
    input({ flat: FLAT, property: { type: "string", enum: Object.keys(PANELS) } }), showOnMap],
  ["add_listing", "write", "Add a flat from a Berlin address or a pasted listing. Opens no listing site.",
    input({ text: text("The address or the whole listing.") }), addListing],
  ["set_demand", "write", "Set a demand: it matters (1) or not (0). Returns the new ranking.",
    input({ demand: { type: "string", enum: Object.keys(DEMANDS) }, weight: { type: "integer", minimum: 0, maximum: 1 } }), setDemand],
  ["ask_owner", "irreversible", "Ask about one fact of one flat. Returns what is known, or a German message to send. A company is asked only after the visitor agrees.",
    input({ flat: FLAT, fact: FACT }), askOwner],
  ["check_listing", "read", "Check a flat's listing against house and city: warning signs, what was compared, sources.",
    input({ flat: FLAT }), checkListingOf],
  ["write_message", "read", "German message to a flat's owner, with its English meaning. Sends nothing.",
    input({ flat: FLAT, question: text(`${FACTS.join(", ")}, or own words in German.`) }), writeMessage],
  ["ask_all", "irreversible", "Like ask_owner, for all flats.",
    input({ fact: FACT }), askEvery],
  ["note_reply", "irreversible", "Take in an owner's reply. The visitor confirms it first. Only a clear answer changes the ranking.",
    input({ flat: FLAT, fact: text(`What was asked: ${FACTS.join(", ")}.`), reply: text("The reply, word for word.") }), noteReply],
];

export function registerActions(actions) {
  for (const [name, effect, description, inputSchema, run] of ACTIONS) {
    const execute = async (args = {}) => (page ? run(args) : no("The page is not open yet."));
    actions.register({ name, effect, description, inputSchema, execute });
  }
  actions.register(ADDRESS_FACTS);
}
