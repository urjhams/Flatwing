// What the answer panel shows of a question to another site's agent (js/ui/turn.js guardPartners): who asked whom, the
// exact question, the answer and when it came. The page writes it, never the model. All of it is written as text.
import { day } from "./html.js";

const GERMAN = /(?<!\p{L})(?:der|das|und|ist|sind|nicht|ich|sie|wir|ein|eine|einen|einem|es|gibt|auch|wenn|oder|mit|für|auf|zu|bitte|haben|hat|leider|ja|nein|kein|keine|kann|können|wie|wo|welche[rs]?|muss|bei|ob)(?!\p{L})/giu;
const ENGLISH = /(?<!\p{L})(?:the|is|are|a|an|of|to|and|not|do|does|you|it|there|i|we|can|how|which|with|for|on|at|no|yes)(?!\p{L})/giu;
/** True for a German sentence: more of German's small words than of English ones. A street's name alone decides nothing. */
export const isGerman = (text) => (text.match(GERMAN)?.length ?? 0) > (text.match(ENGLISH)?.length ?? 0);

const line = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
const quote = (className, text, said = text) => Object.assign(line("p", className, text), isGerman(said) && { lang: "de" });
const when = (at) => {
  const date = new Date(at);
  return `${day(new Date(date - date.getTimezoneOffset() * 60_000))}, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

/**
 * The block of one exchange: { name, host, question, words, at }, or with `line` where nothing came back. With no
 * question nothing was asked, and the one line stands alone.
 */
export function exchangeBlock({ name, host, question, words, more, at, line: none }) {
  const block = line("div", "ai-exchange", "");
  if (question) block.append(line("b", "", `Flatwing's assistant asked ${name} (${host})`), quote("asked", `“${question}”`, question));
  if (none) block.append(line("p", "", none));
  else {
    // Each line of the answer is its own element, so that a list reads as one.
    const answer = Object.assign(line("div", "answer", ""), isGerman(words) && { lang: "de" });
    answer.append(...words.split("\n").map((one) => line("p", "", one)));
    block.append(line("b", "", `${name} answered, ${when(at)}`), answer, ...(more ? [line("p", "", `The answer goes on at ${name}.`)] : []),
      line("p", "src", "That site's own words, not checked by this page."));
  }
  return block;
}
