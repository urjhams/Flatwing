// An owner's agent's answer (BH-284), and next to it the way to answer as that owner yourself (BH-273, dom.js openTrial).
import { day, esc } from "./html.js";

const TRIAL = `<button type="button" class="lnk" data-action="trial">Answer as the owner yourself</button>`;
const VERDICT = { yes: "Yes.", no: "No.", "a person must answer": "A person must answer." };

export function ownerAnswerView(answer) {
  if (!answer) return TRIAL;
  if (answer.known === false) return `<p class="say">Lindenhof does not know this flat</p>${TRIAL}`;
  const verdict = answer.answer === "yes if" ? `Yes, if ${answer.condition}` : VERDICT[answer.answer] ?? answer.answer ?? "";
  const back = answer.question ? `<p>${esc(answer.question)}</p><input id="owner-reply" autocomplete="off" aria-label="Your reply"><button type="button" class="big q" data-action="owner-reply">Send the reply</button>` : "";
  const onward = answer.onward ? `<p class="src">The owner asked onward: ${esc(answer.onward.by)}, ${day(answer.onward.as_of)}</p>` : "";
  // No answer word: the rule's sentence is the answer ("How ...?" gets no "Yes.").
  return `${verdict ? `<p><b>${esc(verdict)}</b></p>` : ""}${answer.statement ? `<p>${esc(answer.statement)}</p>` : ""}${onward}${answer.rule ? `<p><q>${esc(answer.rule)}</q></p>` : ""}<p class="src">${[answer.by, answer.as_of && day(answer.as_of)].filter(Boolean).map(esc).join(", ")}</p>${back}${TRIAL}`;
}
