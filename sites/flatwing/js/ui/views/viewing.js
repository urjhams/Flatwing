// "Check at the viewing": the open questions of one flat, with nothing to send (BH-275). A question is open from the
// moment the flat shows it, until a source has answered it. (state, flat) -> HTML.
import { stillOpen as putOpen, wayOf } from "../remember.js";
import { addressOnly, stillAsked } from "../store.js";
import { esc } from "./html.js";
import { openOn, RING } from "./owner.js";

// Where the page has a line on what to look at for a question, it stands in the same entry (BH-025).
const THERE = {
  genuine: "Whether this flat is really on offer.",
  heating: "Whether the house is heated.",
  side: "Which side the bedroom faces.",
  rent: "What the rent is.",
};

/** `first`: what the page says before the questions, as entries of the same list (the win of All flats). */
// `entries`: the open questions as the flat's page orders them (openQuestions of owner.js).
export function viewingView(state, flat, first = [], entries) {
  if (flat.company?.knows === false) return ""; // nothing to ask of a flat its company does not know
  const listed = entries ?? openOn(flat).filter(([fact]) => fact !== "viewings").map(([fact, question]) => ({ fact, question })); // "See it" is no question of this list
  const open = new Map(listed.map((one) => [one.fact ?? one.question, one]));
  for (const one of putOpen(state)) if (one.flat === flat.id && !open.has(one.fact)) open.set(one.fact, { question: wayOf(one.fact) });
  // The visitor's own question for all flats, as he typed it.
  const { typed, fixed, fact } = state.all ?? {};
  if (typed && !fixed && !addressOnly(flat) && !flat.got?.[fact]) open.set(fact, { question: fact });
  if (stillAsked(flat).some((q) => q.id === "rent")) open.set("rent", { question: "What is the rent?" });
  if (!open.size && !first.length) return "";
  const entry = ([id, { question, why, html }]) => `<li data-fact="${esc(id)}">${first.length ? "" : RING}${html ?? `${esc(question)}${why ? `<p class="src">${esc(why)}</p>` : ""}`}${Object.hasOwn(THERE, id) && !html ? `<p class="src">${THERE[id]}</p>` : ""}</li>`;
  const tag = first.length ? "div" : "section"; // on All flats it stands inside a card, not as a part of the screen
  return `<${tag} id="viewing-check"><h3>Check at the viewing</h3><ul>${first.map((words) => `<li>${words}</li>`).join("")}${[...open].map(entry).join("")}</ul></${tag}>`;
}
