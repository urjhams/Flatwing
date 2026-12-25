// The actions of the agent rent_checker (flatwing.hocon). Every one returns "say": sentences that code wrote, the only
// place where the agent may take a figure from (js/rent_agent.js guardFigures holds that). They go the ways of the
// buttons in the panel "Is the rent in the official range?": nothing is sent before the visitor pressed "Send it".
import { exceptions } from "../js/rent.js";
import { districtOf, nearSays, rentMissing, rentOf, rentSays, sourceOf } from "../js/rent_agent.js";
import { isRentFact } from "../js/rent_questions.js";
import { write_message } from "../js/message.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";
import { addressOnly, messageNumber, open, openPanel } from "../js/ui/store.js";
import { page, takeApproval } from "./page_link.js";

const no = (reason) => ({ ok: false, reason });
const NO_FLAT = "There is no such flat on the page. Read the flats with get_comparison.";
const NO_WHAT = "The rent check asks about built, furnished or exception.";
const flatOf = (id) => page.get().flats.find((f) => f.id === id);

/** What the agent repeats. The page shows its own result card under the answer (js/ui/assistant.js Answers). */
function told(id, first = []) {
  const say = [...first, ...rentSays(flatOf(id))];
  page.told?.(id, say);
  return say;
}

/** The line about what an answer changed, if a step since the state `was` made one. An older line is not told again. */
const newsSince = (was, id) => (page.get().history.length > was.history.length ? flatOf(id)?.rent_news : undefined);

/** The figures of a check in euros a month, without their rows: those stand in the panel. */
function figuresOf({ check }) {
  if (!check?.ok) return undefined;
  const { asked, range, distance, ten_percent: ten } = check, month = (figure) => figure.eur_month;
  return {
    asked: month(asked), range: { low: month(range.low), middle: [month(range.middle.from), month(range.middle.to)], high: month(range.high) }, stands: distance.position,
    above_top: distance.over_high, ten_percent_rule: { low: month(ten.low), high: month(ten.high), above: ten.over }, rows: check.rows, settled: check.settled,
  };
}

function rentCheck({ flat }) {
  if (!flatOf(flat)) return no(NO_FLAT);
  const state = rentOf(flatOf(flat));
  return {
    ok: true, flat, say: told(flat), result: figuresOf(state), missing: rentMissing(flatOf(flat)),
    exceptions: exceptions().map(({ id, says, paragraph, owner_must_say }) => ({ id, says, paragraph, ...(owner_must_say && { owner_must_say }) })),
    sources: [sourceOf(), MIETSPIEGEL.sources[0]],
  };
}

async function rentAsk({ flat: id, what }) {
  const flat = flatOf(id);
  if (!flat) return no(NO_FLAT);
  if (!isRentFact(what)) return no(NO_WHAT);
  const was = page.get(), agreed = takeApproval("rent_ask", { flat: id, what });
  if (!agreed) await page.askOne?.(id, what); // the page's own panel, with its consent card or the message
  const { answers, companies, notes } = agreed ? await page.send(what, id, agreed) : { answers: [], companies: [], notes: [] };
  const [answer] = answers, now = flatOf(id);
  const sent = agreed ? "" : "Nothing was sent to anybody. Where a company can be asked, the page shows a consent card and only the visitor can send it.";
  const none = agreed && !answer ? ["No answer came, so nothing changed."] : [];
  const message = !answer && !companies.length && !addressOnly(now) ? { name: now.name, ...write_message({ ref: messageNumber(now) }, what) } : null;
  if (agreed && message) page.wrote?.([message]);
  const first = answer ? [newsSince(was, id) ?? `${answer.by} answered: ${answer.value}.`] : none;
  return {
    ok: true, flat: id, ...(sent && { sent }), ...(answer && { answer: { value: answer.value, company: answer.by, label: answer.label, date: answer.date } }),
    ...(companies.length && { not_theirs: companies.map((c) => c.name) }), ...(notes.length && { notes }), ...(message && { message: { german: message.german, meaning: message.meaning } }), say: told(id, first),
  };
}

async function askingRents({ flat: id }) {
  const flat = flatOf(id);
  if (!flat) return no(NO_FLAT);
  if (!districtOf(flat)) return no("The district of this flat is not known.");
  if (!takeApproval("rent_asking_rents", { flat: id })) {
    page.update(openPanel(open(page.get(), id), "rent"));
    page.rent.press("rent-near");
    return { ok: true, flat: id, sent: "Nothing was sent. The page shows the consent card.", say: told(id) };
  }
  const rents = await page.rent.near(id);
  return { ok: true, flat: id, say: told(id, nearSays(rents, districtOf(flat), flat.size)) };
}

function rentNote({ flat: id, what, value, who }) {
  if (!flatOf(id)) return no(NO_FLAT);
  if (!isRentFact(what)) return no(NO_WHAT);
  const was = page.get(), done = page.rent.note(id, what, value, who);
  if (!done.ok) return no(done.reason);
  const news = newsSince(was, id);
  return { ok: true, flat: id, say: told(id, news ? [news] : []) };
}

const FLAT = { type: "string" };
const WHAT = { type: "string", enum: ["built", "furnished", "exception"] };
const WHO = { type: "string", enum: ["visitor", "owner"], description: "Who said it. owner: only when the visitor pasted or quoted the owner's reply. Never guess." };
const input = (required, optional) => ({ type: "object", additionalProperties: false, required: Object.keys(required), properties: { ...required, ...optional } });

const ACTIONS = [
  ["rent_check", "read", "Compare a flat's cold rent with the official range. Returns say, what is missing and who knows it, exceptions, sources.", input({ flat: FLAT }), rentCheck],
  ["rent_ask", "irreversible", "Ask the owner one open point, after the visitor agrees. Returns the answer and the new check, or a German message.", input({ flat: FLAT, what: WHAT }), rentAsk],
  ["rent_asking_rents", "irreversible", "Asking rents in the flat's district from GUTHMANN, a public source, after the visitor agrees.", input({ flat: FLAT }), askingRents],
  ["rent_note", "irreversible", "Take in what the visitor knows or the owner wrote, word for word, and check again.", input({ flat: FLAT, what: WHAT, value: { type: "string", description: "The visitor's or the owner's own words." } }, { who: WHO }), rentNote],
];

export function registerRentActions(actions) {
  for (const [name, effect, description, inputSchema, run] of ACTIONS) actions.register({ name, effect, description, inputSchema, execute: async (args = {}) => (page ? run(args) : no("The page is not open yet.")) });
}
