// The message the visitor sends to an owner (SPEC sections 3 and 4): German text and its meaning.
// Only the flat number and the question go in (BH-031), and never an address of any site (BH-037).
import { RENT_ASK } from "./rent_questions.js";

const YES_NO = ["1 = ja, 2 = nein", "1 = yes, 2 = no"];
// fact: German question, its meaning, German way to answer, its meaning
const ASK = {
  genuine: ["Ist die Wohnung noch frei?", "Is the flat still free?", "1 = ja, noch frei, 2 = vergeben", "1 = yes, still free, 2 = taken"],
  side: ["Liegt das Schlafzimmer zum Hof oder zur Straße?", "Is the bedroom on the yard or on the street?", "1 = zum Hof, 2 = zur Straße", "1 = on the yard, 2 = on the street"],
  night: ["Wie laut ist es nachts im Schlafzimmer, und liegt das Schlafzimmer zum Hof oder zur Straße?", "How loud is it in the bedroom at night, and is the bedroom on the yard or on the street?", "1 = zum Hof, 2 = zur Straße, und dazu ein Satz, was man nachts hört", "1 = on the yard, 2 = on the street, and one sentence about what you hear at night"],
  pets: ["Sind Haustiere erlaubt?", "Are pets allowed?", ...YES_NO],
  heating: ["Läuft die Heizung im Haus im Moment?", "Is the heating in the house running at the moment?", ...YES_NO],
  floor: ["In welchem Stock liegt die Wohnung?", "Which floor is the flat on?", "nur die Zahl, 0 = Erdgeschoss", "the number only, 0 = ground floor"],
  viewings: ["Wann kann ich die Wohnung besichtigen?", "When can I see the flat?", "nur Datum und Uhrzeit", "date and time only"],
  ...RENT_ASK,
};

// A question that starts with a question word ("Wie hoch", "Ab wann", "How") cannot be answered with yes or no
const OPEN = /^(?:(?:und|and|ab|bis|seit|in|auf|an|um|mit|von|für|zu|from|since|until|by|at|on)\s+)*(?:wie|wieviel|wann|wo|woher|wohin|womit|wofür|woran|welche[mnrs]?|wer|wem|wen|was(?! (?:the|it|there|this)\b)|warum|wieso|weshalb|how|when|what|where|which|who|why)(?!\p{L})/iu;
export const isYesNo = (question) => !OPEN.test(String(question).trim());
const SHORT = ["kurz in ein oder zwei Sätzen", "briefly, in one or two sentences"];

// Ordinary words with a dot inside that lost their space: "3.OG", "inkl.Heizung"
const WORD = /^\(?(?:\d{1,2}\.(?:OG|UG|DG|Stock|Stockwerk|Etage|Geschoss|Obergeschoss|Untergeschoss|Dachgeschoss)|(?:inkl|exkl|incl|zzgl|bzw|ggf|evtl)\.\p{Lu}\p{Ll}+)\)?[?!.,;:]*$/u;

// A dot between a name and an ending of two letters or more ("t.me", "a@b.de"), a scheme, "www." or
// an IP address. ponytail: the whole word goes, so "Küche.Danke" without a space goes too.
const ADDRESS = /:\/\/|www\.|[\p{L}\p{N}-]\.\p{L}{2}|(\d{1,3}\.){3}\d/iu;

/** The words of a text without any that is an address. Full-width letters and dots count as plain ones. */
const clean = (text) =>
  String(text ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .replace(/。/g, ".")
    .split(/\s+/)
    .filter((word) => WORD.test(word) || !ADDRESS.test(word))
    .join(" ")
    .trim();

/** `meaning`: the English meaning of words that the assistant wrote. */
export function write_message(flat, question, meaning) {
  const ref = clean(flat?.ref);
  const own = clean(question);
  // The visitor's own words go in as typed: nothing here can translate them.
  const [de, en, reply, means] = Object.hasOwn(ASK, question) ? ASK[question] : own ? [own, clean(meaning) || `Your own question: "${own}"`, ...(isYesNo(own) ? YES_NO : SHORT)] : ASK.genuine;
  return {
    german: `Guten Tag, ich habe eine Frage zur Wohnung${ref && ` ${ref}`}: ${de} Bitte antworten Sie so: ${reply}. Viele Grüße`,
    meaning: `Hello, I have a question about ${ref ? `flat ${ref}` : "the flat"}: ${en} Please answer like this: ${means}. Kind regards`,
  };
}
