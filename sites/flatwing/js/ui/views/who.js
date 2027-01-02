// The one small source line of an answer or a figure (js/who_said.js), as HTML. Its mark is drawn by styles/page.css from data-who.
import { saidLine, WHO, whoSaid } from "../../who_said.js";
import { esc, linked, PART_LEFT_OUT } from "./html.js";

/** The page's own sentence among the lines of another site's answer, as text. */
export const LEFT_OUT = saidLine({ source: "page" }, PART_LEFT_OUT);

/** The mark and the words of a kind, such as "The city of Berlin:". */
export const whoTag = (kind) => `<span class="who" data-who="${esc(kind)}">${WHO[kind]}:</span>`;
/** What stands inside a source line. says: words in the place of the source's own, as text. */
export function whoWords(from, says) {
  const said = whoSaid(from, says);
  return `${whoTag(said.kind)} ${linked(said.says)}`;
}
/** The whole line. after: HTML behind it, such as a link. */
export const whoLine = (from, says, after = "") => `<p class="src">${whoWords(from, says)}${after}</p>`;
export const whoSmall = (from, says) => `<small class="src">${whoWords(from, says)}</small>`;
