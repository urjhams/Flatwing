// While something works: one short line, "Asking <whom> <why>", where the answer will stand. The assistant's actions and the
// page's own buttons take their words from here. Whom is named as in js/who_said.js. The behaviour is in ../../flows/who_said.test.mjs.
import { lineOf } from "../directory.js";
import { demoOf, WHO } from "../who_said.js";
import { districtOf } from "../rent_agent.js";
import { esc } from "./views/html.js";

const lower = (words) => words[0].toLowerCase() + words.slice(1);
export const modelOf = (free) => lower(free ? WHO.free : WHO.own);
export const CITY = lower(WHO.city);
const NEARBY = "GUTHMANN, a public source";

/** The line of a button's work, in the panel where its answer will stand: a polite status, never a mark alone. */
export const askingLine = (words) => `<p class="asking" role="status">${esc(words)}</p>`;

/** A site by its name, as the directory knows it: "Lindenhof Homes (demo company)", "the landlords desk (unofficial)". */
export function siteName(name) {
  if (name === "GUTHMANN") return NEARBY;
  const kind = lineOf((line) => line.name === name)?.kind;
  if (kind === "desk") return "the landlords desk (unofficial)";
  if (kind === "guide") return `the ${name}`;
  if (kind === "answers") return "the answers site";
  return demoOf(name) ? `${name} (${demoOf(name)})` : name;
}
const and = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
export const aboutRefs = (refs = []) => (!refs.length ? "" : refs.length > 2 ? ` about ${refs.length} flats` : ` about ${and(refs)}`);
/** After the visitor's yes. cards: { name, refs } of each site that is asked now. */
export const askingSites = (cards) => `Asking ${and([...new Set(cards.map((card) => siteName(card.name)))])}${aboutRefs([...new Set(cards.flatMap((card) => card.refs ?? []))])}, after your yes`;
export const ASKING_CARD = "Asking the answers site for this answer card, after your yes";
export const ASKING_GUIDE = "Asking the Ankommen registration guide what you need to register, after your yes";
export const ASKING_DESK = "Asking the landlords desk (unofficial) whose address this is, after your yes";
export const askingNear = (flat) => `Asking ${NEARBY}, for asking rents${districtOf(flat) ? ` in ${districtOf(flat)}` : ""}, after your yes`;
export const LOOKING_UP = `Asking ${CITY} for this address`;
export const READING_AGAIN = `Asking ${CITY} for its figures of this address again`;

// What a panel of a tile waits for: [whom, for what].
const FIGURES = {
  night: [CITY, "the night noise"], sun: [CITY, "the houses that can take the sun"], work: ["the VBB timetable, a public source,", "the way to Alexanderplatz"],
  food: ["OpenStreetMap, a public source,", "the shops nearby"], kids: [CITY, "Kitas and the school"], safety: [CITY, "the police figures of this area"],
  green: [CITY, "the parks nearby"], rent: [CITY, "the location class and the building ages"],
};
export const sourceOfPanel = (panel) => FIGURES[panel]?.[0] ?? CITY;
/** The line in the panel of a tile while its figure is on its way. */
export const askingFigure = (panel) => { const [whom, what] = FIGURES[panel] ?? [CITY, "this figure"]; return `Asking ${whom} for ${what}`; };

// ---- the assistant ----
// What each action does, and for whom or with whom. An action that needs a yes only prepares its question here.
const ACTIONS = {
  get_comparison: "Reading your flats on this page, to compare them", show_on_map: "Opening the figure on this page, so you can see it",
  add_listing: LOOKING_UP, set_demand: "Ranking your flats on this page again, by what matters to you",
  ask_owner: "Looking on this page for whom to ask about this flat", ask_all: "Looking on this page for whom to ask about your flats",
  check_listing: `Checking the listing on this page against the data of ${CITY}`, write_message: "Writing the message to the owner on this page, for you to send",
  note_reply: "Reading the owner's reply on this page, to see what it answers", address_facts: `Asking ${CITY} for the figures of this address`,
  check_unit: "Asking another site about the flat", book_viewing: "Asking another site for a viewing",
  ask_registration_guide: "Preparing your question to the registration guide on this page", check_landlord_contact: "Preparing your question to the landlords desk on this page",
  get_landlord_facts: "Preparing your question to the landlords desk on this page",
  rent_check: "Working out the rent check on this page", rent_ask: "Preparing your question to the owner on this page",
  rent_asking_rents: "Preparing your question to GUTHMANN, a public source, on this page", rent_note: "Working out the rent check on this page again",
};
// The agents of flatwing.hocon: each is the same model with another task.
const AGENTS = {
  rent_checker: "to check the rent", listing_reader: "to read the text", other_sites: "which site can answer", market_rents: "for market figures of the district",
};
const asksModel = (free, why) => `Asking ${modelOf(free)} ${why}`;
export const FIRST = (free) => asksModel(free, "what you mean");

/**
 * The page's words for a status line of the kit (runtime/turn-status.js), which names actions and agents by their
 * internal names.
 *
 * :param type: The kit's event: "tool.started", "agent.started", "turn.started" and so on.
 * :param free: The free model answers, not one of the visitor's own key.
 */
export function statusLine(words, type, free) {
  const found = /^(?:Running|Asking|Contacting|Checking) (.+)…$|^(.+) is (?:still )?working…$/.exec(words);
  const name = (found?.[1] ?? found?.[2] ?? "").toLowerCase().replace(/^website /, "").replaceAll(" ", "_");
  if (/^tool\.(?:started|progress)$/.test(type) && Object.hasOwn(ACTIONS, name)) return ACTIONS[name];
  if (/\.(?:started|progress)$/.test(type) && Object.hasOwn(AGENTS, name)) return asksModel(free, AGENTS[name]);
  if (type.startsWith("turn.") || type === "agent.started") return FIRST(free);
  return /\.(?:completed|failed)$/.test(type) ? asksModel(free, "to write the answer") : asksModel(free, "what to do next");
}

/** What an action without a card waits for. */
const YES = {
  ask_owner: "to open the question to the owner on this page", ask_all: "to open the question to the owners on this page", rent_ask: "to open the question to the owner on this page",
  note_reply: "to note the owner's reply on this page", rent_note: "to use this in the rent check on this page",
};
/** While a card or a dialog waits. names: the sites it would ask. */
export const waiting = (names, action) => `Waiting for your yes ${names.length ? `to ask ${and(names.map(siteName))}` : YES[action] ?? "to go on with this on another site"}`;

const AFTER = { ask_registration_guide: () => ASKING_GUIDE, check_landlord_contact: () => ASKING_DESK, get_landlord_facts: () => "Asking the landlords desk (unofficial) what the company says, after your yes" };
/** After "Send it" in the assistant's dialog. */
export const askingAfter = (action, cards, flat) => AFTER[action]?.() ?? (action === "rent_asking_rents" ? askingNear(flat ?? {}) : askingSites(cards));

// ---- nobody answered ----
export const noModel = (free, late) => `${free ? (late ? "The free assistant" : WHO.free) : WHO.own} did not answer${late ? " in time" : ""}. Your question is still here.`;
/** A server or a connection that took too long. */
export const tooLate = ({ httpStatus, error }) => httpStatus === 504 || httpStatus === 408 || /tim(?:ed?)[ -]?out|took too long|deadline/i.test(String(error ?? ""));
const DOWN = /could not be read|did not answer|could not be reached/;
/** A source did not answer, which is not the same as having no figure for this place. */
export const isDown = (figure) => Boolean(figure && figure.value == null && DOWN.test(figure.reason ?? ""));
/** Who did not answer, and that the rest is there where it is. others: the other figures of the flat. */
export function notAnswered(whom, others) {
  const rest = others.filter(Boolean).some(isDown) ? "Other figures are missing too." : "The other figures are complete.";
  return `${whom[0].toUpperCase()}${whom.slice(1)} did not answer. ${rest}`;
}
