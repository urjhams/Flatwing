// The one small source line of an answer or a figure (js/who_said.js), as HTML. Its mark is drawn by styles/page.css from data-who.
import { WHO, whoSaid } from "../../who_said.js";
import { esc } from "./html.js";

/** The mark and the words of a kind, such as "The city of Berlin:". */
export const whoTag = (kind) => `<span class="who" data-who="${esc(kind)}">${WHO[kind]}:</span>`;
/** What stands inside a source line. says: words in the place of the source's own, as text. */
export function whoWords(from, says) {
  const said = whoSaid(from, says);
  return `${whoTag(said.kind)} ${esc(said.says)}`;
}
/** The whole line. after: HTML behind it, such as a link. */
export const whoLine = (from, says, after = "") => `<p class="src">${whoWords(from, says)}${after}</p>`;
export const whoSmall = (from, says) => `<small class="src">${whoWords(from, says)}</small>`;
