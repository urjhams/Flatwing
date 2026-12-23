// One question for all flats, on the list screen (BH-026, BH-031): the box, one consent card for each partner,
// the answers as they come and a message for every other flat. The behaviour is in ../../../flows/ask_all.test.mjs.
import { write_message } from "../../message.js";
import { messageNumber } from "../store.js";
import { day, esc } from "./html.js";
import { QUESTIONS } from "./owner.js";

// A whole question, from its first word to its last: a single word such as "dog" or "viewing" in another question means nothing.
const whole = (...forms) => new RegExp(`^(?:${forms.join("|")})[ .?!]*$`, "i");
const WE = "(?:i|we)", FLAT = "(?:it|the flat|this flat)", PET = "(?:pets?|cats?|dogs?)";
const WHERE = "(?:(?:on|to|towards) )?(?:the )?(?:street|yard)(?: side)?";

/** The questions the page offers: [fact, the button, the visitor's own words that mean it, the question that is asked]. */
export const FIXED = [
  ["pets", "Pets allowed?", whole(`(?:can|may) ${WE} (?:bring|have|keep) (?:(?:my|our|a|an) )?${PET}`, `(?:are )?${PET} (?:allowed|welcome|ok|okay)(?: (?:here|there|in ${FLAT}))?`, "sind (?:haustiere|katzen|hunde) erlaubt", "darf ich (?:(?:meinen?|eine[n]?) )?(?:haustiere?|katzen?|hunde?) (?:mitbringen|halten|haben)"), "Are pets allowed?"],
  ["side", "Bedroom side?", whole(`(?:is|does) the bedroom (?:face |facing )?${WHERE}(?: or ${WHERE})?`, "which side (?:does the bedroom face|is the bedroom on)", "bedroom side"), "Does the bedroom face the street or the yard?"],
  ["floor", "Which floor?", whole(`(?:on )?(?:which|what) floor(?: is ${FLAT}(?: on)?)?`), "Which floor is it on?"],
  ["viewings", "When to see it?", whole(`(?:when )?(?:can|could|may) ${WE} (?:see|view|visit) ${FLAT}`, "when can it be viewed", "when (?:is|are) (?:the )?viewings?", "when to see it"), "When can it be viewed?"],
  ["genuine", "Still on offer?", whole(`(?:is ${FLAT} )?(?:still|really) (?:free|available|on offer)`), "Is it really on offer?"],
];

/** The offered question that the typed words are: one question only, so that nothing asked is left out unsaid. */
export function meant(typed) {
  const sentences = typed.split(/(?<=[.?!])\s+/);
  const asked = sentences.filter((s) => s.endsWith("?"));
  const question = asked.length === 1 ? asked[0] : sentences.length === 1 ? sentences[0] : null;
  return question ? FIXED.find(([, , means]) => means.test(question)) : undefined;
}

const words = (fact, value) => QUESTIONS.find(([id]) => id === fact)?.[3][value] ?? (fact === "floor" ? `Floor ${value}` : value);

function card({ domain, name, sentence }, sending) {
  const buttons = sending === domain ? `<p role="status">Asking ${esc(name)}...</p>`
    : `<button class="big" data-action="all-send" data-id="${esc(domain)}">Send it</button><button class="big q" data-action="all-decline" data-id="${esc(domain)}">Do not send</button>`;
  return `<p><b>Ask ${esc(name)}?</b></p><p class="sent out">${esc(sentence)}</p>${buttons}`;
}

function result(state) {
  const { fact, fixed, cards, notes, sending } = state.all;
  const got = (flat) => (fixed ? flat.got?.[fact] : undefined);
  const answers = state.flats.filter(got).map((flat) => {
    const { value, label, by, date, note } = got(flat);
    return `<p><b>${esc(flat.name)}: ${esc(words(fact, value))}</b></p><p class="src">${esc([label, by, day(date)].filter(Boolean).join(", "))}</p>${note ? `<p>${esc(note)}</p>` : ""}`;
  });
  // Every flat with no answer and no card waiting gets the message.
  const messages = state.flats.filter((flat) => !got(flat) && !cards.some((c) => c.refs.includes(flat.ref))).map((flat) => {
    const { german, meaning } = write_message({ ref: messageNumber(flat) }, fact);
    return `<span class="lab">Message for ${esc(flat.name)}</span><p class="sent out">${esc(german)}</p><p class="src">${esc(meaning)}</p><button class="big q" data-action="all-copy" data-id="${flat.id}">Copy the message</button>`;
  });
  const waiting = cards.length ? `<p class="src">Only the flat numbers and the question are sent. Your budget, your other flats and which one is first stay here.</p>` : "";
  return `${notes.map((n) => `<p class="say" role="status">${esc(n)}</p>`).join("")}${waiting}${cards.map((c) => card(c, sending)).join("")}${answers.join("")}${messages.join("")}`;
}

export const allView = (state) => `<div class="lead"><h2>One question for all flats</h2></div>
<input id="all" type="text" maxlength="200" placeholder="Type one, such as: is there a lift?" aria-label="Your yes or no question for all flats">
<button class="pill" data-action="all">Ask all flats</button>
<div class="chips" role="group" aria-label="Questions for all flats">${FIXED.map(([id, label]) => `<button class="pill" data-action="all" data-id="${id}">${label}</button>`).join("")}</div>
${state.all ? `<div class="pan">${result(state)}</div>` : ""}`;
