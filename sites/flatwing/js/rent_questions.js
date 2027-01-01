// What only the owner can say about the rent: the year built, whether the flat is furnished, and an exception to the 10
// percent rule. One place for the question to a site (ladder.js), the message (message.js), the reply (reply.js) and
// the words of an answer (ui/views/ladder.js). An answer is a year, "yes" or "no", or the id of an exception or "none".

/** The exceptions an owner has to say unasked (§ 556g Abs. 1a BGB), by the number they have in the message. */
const NAMED = [
  ["none", "nein", "no", "No exception"],
  ["first_use", "erste Nutzung nach dem 1. Oktober 2014", "first used after 1 Oct 2014", "First used after 1 Oct 2014"],
  ["full_modernisation", "erste Vermietung nach umfassender Modernisierung", "first letting after a comprehensive modernisation", "First letting after a comprehensive modernisation"],
  ["previous_rent", "höhere Vormiete", "a higher rent before", "The tenant before already paid more"],
  ["modernised", "Modernisierung in den letzten drei Jahren", "modernised in the last three years", "Modernised in the last three years"],
];
// A site may name one of these too. They are no part of the message, which stays short.
const OTHERS = { temporary: "Let only for temporary use", landlords_home: "Part of the landlord's own home", welfare: "Let for people in urgent need of housing", dormitory: "A room in a student or youth residence" };
const list = (at) => NAMED.map((one, i) => `${i + 1} = ${one[at]}`).join(", ");

/** For message.js: the German question, its meaning, the German way to answer, its meaning. */
export const RENT_ASK = {
  built: ["In welchem Jahr wurde das Haus gebaut?", "In which year was the house built?", "nur die Jahreszahl", "the year only"],
  furnished: ["Wird die Wohnung möbliert vermietet?", "Is the flat let furnished?", "1 = ja, 2 = nein", "1 = yes, 2 = no"],
  exception: ["Gilt für die Wohnung eine Ausnahme von der Mietpreisbremse?", "Is there an exception to the rent cap for the flat?", list(1), list(2)],
};
/** For ladder.js: the field of check_unit and the sentence the visitor reads. */
export const RENT_UNIT = {
  built: ["built", "In which year was the house built?"],
  furnished: ["furnished", "Is it let furnished?"],
  exception: ["exception", "Is there an exception to the rent cap?"],
};
/** For the ladder's panel: the title and the words for an answer. */
export const RENT_TITLES = {
  built: ["Year built", {}],
  furnished: ["Furnished?", { yes: "Furnished", no: "Not furnished" }],
  exception: ["An exception to the rent cap?", { ...Object.fromEntries(NAMED.map(([id, , , words]) => [id, words])), ...OTHERS }],
};
export const isRentFact = (fact) => Object.hasOwn(RENT_ASK, fact);

/** A year a house can have been built in, as an owner or the visitor says it: from 1850 to this year. */
export const isBuiltYear = (n, now = new Date().getFullYear()) => Number.isInteger(n) && n >= 1850 && n <= now;

/** What a site or a card said, if it is an answer that the contract allows (CONTRACTS.md, check_unit), else null. */
export function rentValue(fact, value) {
  if (fact === "built") return isBuiltYear(value) ? value : null;
  const words = RENT_TITLES[fact][1];
  return typeof value === "string" && Object.hasOwn(words, value) ? value : null;
}

const HOUSE = "(?:(?:das haus|das gebäude|es|the house|the building|it) (?:ist |wurde |was |is )?)?";
const BUILT = new RegExp(`^${HOUSE}(?:(?:das )?baujahr|(?:the )?year built|gebaut|erbaut|built)?:? ?(?:(?:ist|is|im jahr|in the year|in|von|from) )?(\\d{4})(?: (?:gebaut|erbaut|errichtet|built))?$`);
const FLAT = "(?:(?:die wohnung|sie|the flat|it) (?:ist|is|wird|is let) )?";
const FURNISHED = {
  yes: new RegExp(`^(?:1|(?:(?:ja|yes)(?:, )?)?${FLAT}(?:möbliert|furnished)(?: vermietet)?|ja|yes)$`),
  no: new RegExp(`^(?:2|(?:(?:nein|no)(?:, )?)?${FLAT}(?:unmöbliert|nicht möbliert|unfurnished|not furnished)(?: vermietet)?|nein|no)$`),
};
const NONE = /^(?:nein|no|none|keine?|(?:nein, |no, )?(?:es gibt )?(?:keine ausnahme|no exception)|(?:there is )?no exception)$/;

/** The answer in a reply, or undefined. `words` is the whole reply in small letters, without its last full stop (reply.js). */
export function rentReply(words, fact) {
  if (fact === "built") {
    const year = Number(BUILT.exec(words)?.[1]);
    return isBuiltYear(year) ? year : undefined;
  }
  if (fact === "furnished") return Object.keys(FURNISHED).find((value) => FURNISHED[value].test(words));
  if (NONE.test(words)) return "none";
  const plain = (text) => text.toLowerCase().replace(/ß/g, "ss");
  return NAMED.find(([, german, english], i) => words === String(i + 1) || (i > 0 && [german, english, english.replace(" Oct ", " October ")].some((one) => plain(one) === words)))?.[0];
}
