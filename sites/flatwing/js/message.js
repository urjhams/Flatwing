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

// What the assistant may not write in its own words: money, papers and promises. A text it read (a listing, a reply, a
// company's answer) can steer those words, and the visitor may not read German. Lower case, ae oe ue ss.
const PARTS = /(?<!an)zahl|anzahl(?=ung|e|t|st)|ueberw(?:eis|ies)|kaution|vorkasse|gebuehr|provision|iban|kont(?:o|en)|paypal|western ?union|geld|ausweis|schufa|gehaltsnachweis|unter(?:schr|zeichn)|vertr(?:ag|aeg)|zusag|verbindlich|garant|reisepa(?:ss|ess)/;
const WHOLE = new RegExp(String.raw`\b(?:${[
  "miete im voraus", "pass(?:es|kopie|foto|nummer)?", "paesse", "(?:ich|wir) (?:nehmen?|mieten?)", "(?:nehmen?|mieten?) (?:ich|wir)",
  "pay\\w*", "paid", "transfer\\w*", "deposit\\w*", "fees?", "commission\\w*", "bank\\w*", "accounts?", "money", "cash", "id[ -]?cards?", "ids?", "passports?", "payslips?",
  "sign(?:s|ed|ing|atures?)?", "contract\\w*", "commit\\w*", "guarant\\w*", "promis\\w*", "(?:i|we)(?: will|'ll) (?:take|rent)", "(?:i|we) accept",
  "vorab", "im voraus", "in advance", "up[ -]?front", "perso", "\\w*kopien?", "cop(?:y|ies)", "(?:ein|ge)?scan\\w*", "fotos?", "photos?", "selfies?",
  "moneygram", "wise", "revolut", "[ck]rypto\\w*", "bitcoins?", "\\w*gutscheine?", "vouchers?", "gift ?cards?", "geschenkkarten?", "amazon",
  "euros?", "eur", "dollars?", "usd", "pounds?", "gbp", "chf", "franken",
].join("|")})\b`);
const CURRENCY = /\p{Sc}/u;
// An amount without its currency: a figure of three digits or more, or one in words, in a sentence that sends, brings or gives.
const AMOUNT = /\d{3}|\d[ .,']\d{3}|hundert|tausend|hundred|thousand/;
const HANDS_OVER = /schick|\b(?:(?:zu|ueber|ein|ab|ver)?(?:send(?:en?|e?t|est|s|ing)?|gesendet|sandte?)|sent|per post|post(?:e|en|ed|ing)?|mail(?:e|en|ed|ing)?|wir(?:e|ed|ing)|\w*bring(?:e|en|t|st|s|ing)?|\w*gebracht|brought|(?:ab|mit|ueber|weiter|zurueck)?(?:zu)?(?:geben?|gebt|gib(?:t|st)?|gegeben)|give[sn]?|giving|gave|hand(?:ed|ing)? over)\b/;
// Money, or what one pays or proves oneself with. Such a word alone may stand: "Wie hoch ist die Miete?" asks about it.
// Beside a verb that gives, sends, pays or names it, it may not, in either order.
const NOUN = /betrag|betraege|summen?\b|geld|kaution|gebuehr|anzahlung|(?<!ver)(?:mieten?|mietzins)\b|karten?(?:daten|nummer)?\b|kont(?:o|en)|iban|\b(?:pins?|tans?|pass|passes|paesse)\b|ausweis|gehaltsnachweis|schufa/;
// Beside those of HANDS_OVER. "Anzahl" counts things and an "Anweisung" is an instruction: neither pays.
const GIVES = /ueberwei[sz]|ueberwies|(?<!an)zahl|bezahl|\bnenn|genannt|mitteil|mitzuteil|mitgeteilt|uebermitt|zukomm|zukaem|ausleg|auszuleg|ausgelegt|\bleg(?:e|t|st|en)?\b.*\baus\b|vorstreck|vorzustreck|vorgestreckt|\bstreck(?:e|t|st|en)?\b.*\bvor\b|hinterleg|begleich|beglichen|anweis(?!ung)|anzuweis|angewiesen|(?:aus|her)(?:zu)?geben|\bsende/;
// To settle or to order a payment needs no word for money beside it.
const PAYS = /begleich|beglichen|anweis(?!ung)|anzuweis|angewiesen/;
const THERE_IS = /\bgibt es\b|\bes gibt\b/g;
const MONTH_OF = /\b(?:jan|feb|maer|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)\p{L}*\.?(?: \d{1,2},)? 20[23]\d\b/gu;
// "24.12.2026" and "18:30" hold figures and are no phone number.
const DATE = /\b\d{1,2}\.\s?\d{1,2}\.(?:\s?20\d\d)?|\b\d{1,2}[:.]\d\d(?= ?uhr)/g;
const PHONE = /\+\s?\d|(?:\d[\s()/.-]*){6}/;
// A sentence that ends before the text does. "3. OG", "z. B." and "inkl. Heizung" do not end one.
const NEXT_SENTENCE = /[!?…]\s*[\p{L}\p{N}]|(?<!\d|(?<!\p{L})\p{L}|(?<!\p{L})(?:ca|nr|str|inkl|exkl|incl|zzgl|bzw|ggf|evtl|usw|etc))\.\s+[\p{L}\p{N}]|\S\s*\n\s*\S/u;

/** The sentence hands over an amount. A date is none, and "gibt es" (is there) gives nothing. */
function handsOver(low) {
  const said = low.replace(DATE, " ").replace(MONTH_OF, " ").replace(THERE_IS, " ");
  return PAYS.test(said) || (AMOUNT.test(said) && HANDS_OVER.test(said)) || (NOUN.test(said) && (HANDS_OVER.test(said) || GIVES.test(said)));
}

function refused(text) {
  const all = String(text ?? "").normalize("NFKC").replace(/\p{Cf}/gu, "").trim();
  const low = all.toLowerCase().replace(/[‘’]/g, "'").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
  // "K a u t i o n" and "Kau-tion" are read as one word too.
  const joined = low.replace(/(?<!\p{L})\p{L}(?:[\s._*-]+\p{L}(?!\p{L})){3,}/gu, (run) => run.replace(/[^\p{L}]/gu, "")).replace(/(?<=\p{L})[._*'|/-]+(?=\p{L})/gu, "");
  if (CURRENCY.test(all) || [low, joined].some((words) => PARTS.test(words) || WHOLE.test(words) || handsOver(words))) return "it is about money, papers or a promise.";
  if (/@/.test(all) || PHONE.test(low.replace(DATE, " ")) || all.split(/\s+/).some((word) => ADDRESS.test(word) && !WORD.test(word))) return "it holds a link, an e-mail address or a phone number.";
  // A letter of another alphabet, or a figure inside a word, can hide one of the words above.
  if (/(?!\p{Script=Latin})\p{L}|\p{L}\d+\p{L}/u.test(all)) return "it is not written in plain letters.";
  if (all.length > 200) return "it is longer than 200 characters.";
  return NEXT_SENTENCE.test(all.toLowerCase()) ? "it has more than one sentence." : null;
}

/** Why the page does not write this question of the assistant, as the end of a sentence, or null. Its German and its meaning are held to the same. */
export const refusalOf = (question, meaning) => refused(question) ?? refused(meaning);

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
