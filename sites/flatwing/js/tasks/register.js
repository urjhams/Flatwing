// F5, "Can I register here?": two halves that work without each other. No model reads or words anything here.
import { bareWords } from "../peer.js";

// ---- half 1, the owner ----
export const REGISTER_ASKS = "Will the owner sign the Wohnungsgeberbestätigung?";
export const REGISTER_STEP_1 = `${REGISTER_ASKS} You need it to register.`;
export const OWNER_UNKNOWN = "The owner named in the listing does not know this flat.";

/** The request of step 1 as an owner's agent gets it: the flat's reference and the fixed question, nothing else. */
export const signsRequest = (ref) => ({ ref, question: REGISTER_ASKS });

const STATES = { yes: "signs it", "yes if": "signs it", no: "does not" };
/** What step 1 knows. `source` is an owner agent's answer, { silent: true, by }, a read pasted reply { reply, date }, or nothing. */
export function signsState(source) {
  if (!source) return { state: "not asked yet" };
  const from = (state, by, as_of, condition) => ({ state, ...(condition && { condition }), ...(by && { by }), ...(as_of && { as_of }) });
  if ("reply" in source) return STATES[source.reply] ? from(STATES[source.reply], "from the owner's reply", source.date) : { state: "not asked yet" };
  if (source.known === false) return { state: "does not know this flat" };
  // A person must answer, and an owner's agent that did not answer.
  return from(STATES[source.answer] ?? "not known", source.by, source.as_of, source.answer === "yes if" && source.condition);
}

// ---- half 2, the Ankommen guide's tool ----
export const GROUPS = [{ value: "eu", label: "EU citizen" }, { value: "ch", label: "Swiss citizen" }, { value: "non_eu", label: "Not an EU citizen" }];
export const ACTIVITY_SENT = "other";
export const NO_ANSWER = "The Ankommen guide did not answer.";

/** What the guide's tool gets: the group and "other". It throws for a group that is not one of the three. */
export function toolRequest(group) {
  if (!GROUPS.some((one) => one.value === group)) throw new Error("not a citizenship group");
  return { group, activity: ACTIVITY_SENT };
}

const SPAN = /([\p{L}\d]+)[\s-]+(days?|weeks?|months?|years?|tage?n?|wochen?|monate?n?|jahre?n?)(?![\p{L}])/giu;
const TWO_WEEKS = /^(?:(?:two|2|zwei)[\s-]+(?:weeks?|wochen?)|14[\s-]+(?:days?|tage?n?))$/i;
/** The move-in day plus 14 days, only when the deadline's words hold exactly one span of time and it is two weeks. */
function lastDay(text, moveIn) {
  const spans = String(text).match(SPAN) ?? [], [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(moveIn ?? "") ?? [];
  if (spans.length !== 1 || !TWO_WEEKS.test(spans[0]) || !y) return null;
  const day = new Date(Date.UTC(+y, m - 1, +d + 14));
  return Number.isNaN(day.getTime()) ? null : day.toISOString().slice(0, 10);
}

/**
 * The checklist of step 2. `askTool` gets exactly { group, activity: "other" }. `waitMs` counts from this call, which the
 * page makes only after the yes on Ankommen's card. Every paper is an entry of the tool's answer, unchanged.
 */
export async function papersFor({ group } = {}, { askTool, signs = { state: "not asked yet" }, moveIn, waitMs = 10_000 } = {}) {
  const request = toolRequest(group);
  const none = { fromOwner: { paper: null, signs }, fromYou: [], deadline: null, sources: [], checked: null };
  let timer, answer;
  try {
    answer = await Promise.race([askTool(request), new Promise((_, reject) => { timer = setTimeout(reject, waitMs); })]);
  } catch {
    // Said below.
  } finally {
    clearTimeout(timer);
  }
  if (!answer?.ok) return { ...none, said: NO_ANSWER };
  const sources = Array.isArray(answer.sources) ? answer.sources : [], checked = answer.checked ?? null;
  if (answer.applies === false) return { ...none, applies: false, why_not: answer.why_not, sources, checked };
  const papers = Array.isArray(answer.documents) ? answer.documents : [];
  const paper = papers.find((one) => /wohnungsgeberbest/i.test(`${one?.en} ${one?.de}`)) ?? null;
  const text = answer.deadline?.text;
  return {
    fromOwner: { paper, signs }, fromYou: papers.filter((one) => one !== paper),
    deadline: text ? { text, move_in: moveIn ?? null, last_day: lastDay(text, moveIn) } : null, sources, checked,
  };
}

// ---- "Ask the guide something else" ----
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/g, PHONE = /\+?\d[\d ()/.-]{5,}\d/g;
// ponytail: the page hands in clean and hasContact of js/listing/read/clean.js (lane read). These two stand in until
// then: email addresses and runs of seven or more digits go, a date among them.
const cleanContact = (text) => text.replace(EMAIL, "").replace(PHONE, "").replace(/[ \t]+/g, " ").trim();
const holdsContact = (text) => new RegExp(`${EMAIL.source}|${PHONE.source}`).test(text);

/** { request } with the cleaned question and nothing else, or { sentence } when nothing may be sent. */
export function guideAsk(text, { clean = cleanContact, hasContact = holdsContact } = {}) {
  const asked = String(text ?? "").trim();
  if (!asked) return { sentence: "Write your question first. Nothing was sent." };
  if (asked.length > 300) return { sentence: "The question is longer than 300 characters. Nothing was sent." };
  let request;
  try {
    request = String(clean(asked)).trim();
  } catch {
    return { sentence: "The question could not be cleaned of contact details. Nothing was sent." };
  }
  if (hasContact(request)) return { sentence: "The question still holds an email address or a phone number. Nothing was sent." };
  return request ? { request } : { sentence: "Nothing of the question was left after the cleaning. Nothing was sent." };
}

const MOST = 1500;
/** The guide's answer for the page: plain text, whole up to 1,500 characters, and every https source of the whole answer. */
export function guideAnswer(answer) {
  const text = String(answer ?? ""), sources = [];
  const add = (url, title) => { if (!sources.some((source) => source.url === url)) sources.push({ title, url }); };
  for (const [, title, url] of text.matchAll(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)) add(url, title);
  for (const [found] of text.matchAll(/https:\/\/[^\s)\]<>"']+/g)) {
    const url = found.replace(/[.,;:!?]+$/, "");
    add(url, url.split("/")[2]);
  }
  // Lines are kept, so that a list of papers stays a list. Bullets and the signs of italics go.
  const whole = bareWords(text).replace(/^[ \t]*[*-][ \t]+/gm, "- ").replaceAll("*", "").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (whole.length <= MOST) return { words: whole, sources, more: false };
  const head = whole.slice(0, MOST), ends = [...head.matchAll(/[.!?](?=\s)|\n/g)].at(-1);
  return { words: (ends ? head.slice(0, ends.index + 1) : head).trimEnd(), sources, more: true };
}
