// F4, "Too early to ask": what a listing or a pasted reply asks for, held against the stage table.
// A model may recognise things; code gives every answer. The word list runs in every call, so nothing here needs a model.
import { ROWS, mayAsk } from "./stages.js";

const GAP = "[\\s-]+", WORD = "[^\\s-]+";
const re = (source) => new RegExp(source, "i");
// ponytail: each entry carries its own pattern. Only "ID copy" must begin a word; the two with a middle word take any one word there.
export const ASK_WORDS = [
  { words: "Ausweiskopie", thing: "id_copy", re: re("ausweiskopie") },
  { words: "Personalausweis in Kopie", thing: "id_copy", re: re(`ausweis${GAP}${WORD}${GAP}kopie`) },
  { words: "ID copy", thing: "id_copy", re: re(`\\bid${GAP}copy`) },
  { words: "Kopie des Personalausweises", thing: "id_copy", re: re(`kopie${GAP}${WORD}${GAP}(?:personal)?ausweis`) },
  { words: "Ausweis vorab", thing: "id_copy", re: re(`ausweis${GAP}vorab`) },
  { words: "Selbstauskunft", thing: "self_disclosure_form", re: re("selbstausk[uü]nft") },
  { words: "SCHUFA", thing: "proof_of_creditworthiness", re: re("schufa") },
  { words: "Gehaltsnachweis", thing: "proof_of_income", re: re("gehaltsnachweis") },
];

export const NOTE = "This is guidance by the data protection authorities, not legal advice.";
const ONCE = { "wants the flat": "you say that you want the flat", chosen: "the owner has chosen you" };
const SAYS = {
  allowed: () => "This may be asked at a viewing.",
  "not yet": ({ from }) => `Not yet. This may be asked once ${ONCE[from]}.`,
  "not allowed": () => "The guidance does not allow this.",
  "not at viewing": () => "Not allowed at a viewing. The guidance names no later stage for it.",
  "not covered": () => "This is not covered by the guidance.",
};

/** The sentence around text[at, end): from the stop or line break before it to the one after it, letter for letter. */
// ponytail: a stop inside an abbreviation ("z. B.") ends the sentence too; the quote is then shorter, still verbatim.
function sentenceAt(text, at, end) {
  const start = Math.max(...[".", "?", "!", "\n"].map((mark) => text.lastIndexOf(mark, at - 1))) + 1;
  const stop = text.slice(end).search(/[.?!\n]/);
  return text.slice(start, stop < 0 ? text.length : end + stop + 1).trim();
}

/** What the word list finds: one { thing, quote } per thing and sentence. */
function listFinds(text) {
  const finds = [];
  for (const { thing, re: pattern } of ASK_WORDS) {
    for (const match of text.matchAll(new RegExp(pattern.source, "gi"))) {
      const quote = sentenceAt(text, match.index, match.index + match[0].length);
      if (!finds.some((find) => find.thing === thing && find.quote === quote)) finds.push({ thing, quote });
    }
  }
  return finds;
}

/** null when the text asks for nothing, or { lines: [{ thing, quote, answer, from?, condition?, file?, page?, says }], note, noPraise }. */
export async function tooEarly(text, { model, rows = ROWS } = {}) {
  text = String(text ?? "");
  let asks = [];
  try {
    asks = (model && (await model(text))?.asks) || [];
  } catch {
    // The word list below does the work.
  }
  // The model only names a thing and its words. Words that do not stand in the text are dropped.
  const seen = Array.isArray(asks) ? asks.filter((ask) => typeof ask?.thing === "string" && typeof ask.quote === "string" && ask.quote.trim() && text.includes(ask.quote)) : [];
  const listed = listFinds(text);
  // What both find is one line: a sentence that already holds a line of the model gets none from the list.
  const finds = [...seen, ...listed.filter((find) => !seen.some((ask) => find.quote.includes(ask.quote)))];
  const lines = [];
  for (const { thing, quote } of finds) {
    if (lines.some((line) => line.thing === thing && line.quote === quote)) continue;
    const answer = mayAsk("viewing", thing, rows);
    const condition = answer.condition && ["allowed", "not yet"].includes(answer.answer) ? ` Condition: ${answer.condition}.` : "";
    lines.push({ thing, quote, ...answer, says: SAYS[answer.answer](answer) + condition });
  }
  if (!lines.length) return null;
  // "Not praised" never depends on a model: the list's own find counts even where its line was merged away.
  return { lines, note: NOTE, noPraise: [...lines, ...listed].some((find) => find.thing === "id_copy") };
}
