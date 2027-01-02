// Lindenhof Homes is an invented company and these are its invented house rules.
// Each rule holds its own answer: a model only picks the rule, and code takes the answer from it (owner-answer.js).
// Code also holds the pick against the visitor's question. `about`: what the question must name, in English or German,
// every entry; `not`: what it must not name. `words`: what a yes/no question may hold beside everyday words for the
// answer word to stand before the rule. A question with any other word gets the rule's sentence alone.
export const HOUSE_RULES = [
  {
    text: "A dog is allowed if you ask us before you bring the dog.", answer: "yes if", condition: "if you ask us before you bring the dog",
    about: [/\b(dogs?|hunde?n?|hündin|puppy|welpen?)\b/i],
    words: ["dog", "hund", "allowed", "accept", "accepted", "bring", "keep", "have", "ok", "okay", "erlaubt", "mitbringen", "halten", "akzeptiert"],
  },
  {
    text: "One cat is allowed.", answer: "yes",
    about: [/\b(cats?|katzen?|kater|kitten)\b/i],
    words: ["cat", "katze", "allowed", "accept", "accepted", "bring", "keep", "have", "ok", "okay", "erlaubt", "mitbringen", "halten", "akzeptiert"],
  },
  {
    text: "Smoking is not allowed in the stairwell.", answer: "no",
    about: [/smok|rauch/i, /stairwell|staircase|stairs|treppenhaus/i],
    words: ["smoking", "smoke", "rauchen", "stairwell", "staircase", "stairs", "treppenhaus", "allowed", "ok", "okay", "erlaubt"],
  },
  {
    text: "You get the signed Wohnungsgeberbestätigung on the day you move in.", answer: "yes",
    about: [/wohnungsgeberbest[aä]tigung|wohnungsgeberbescheinigung/i],
    words: ["wohnungsgeberbestätigung", "wohnungsgeberbestaetigung", "wohnungsgeberbescheinigung", "sign", "signs", "signed", "get", "give", "unterschreibt", "unterschreiben", "unterschrieben", "bekomme", "bekommen"],
  },
  // It gives no amount and no answer word: the amount is the listing's claim.
  {
    text: "We set the cold rent of a flat from its size and its condition. Heating and service charges are not part of it.",
    about: [/cold rent|net rent|basic rent|kaltmiete|nettomiete|grundmiete/i, /work(ed|s)? out|calculat|comput|determin|\bset\b|made up|consist|includ|part of|berechn|errechn|zusammen|festgelegt|festgesetzt|enth[aä]lt|inbegriffen|besteht|ergibt/i],
  },
  // The answer word of this rule comes from Spree Heat's answer; without one, a person must answer.
  // Spree Heat says the kind of heating and whether it runs, so the question must ask for one of the two.
  {
    text: "Spree Heat answers every question about the heating.", answer: "a person must answer", onward: true,
    about: [/\b(heating|heizung|heater|radiators?|heizkörper)\b/i, /kind|type|sort of|\bart\b|\btyp\b|(what|which|welche|was für eine)\s+(heating|heizung)|work|run|funktion|läuft|geht|broken|kaputt|defekt|fault|\bgas|district|fernwärme|\boil\b|\böl|electric|heat pump|wärmepumpe/i],
    not: /rent|miete|cost|kosten|price|preis|pay|zahl|bill|rechnung|charge|water|wasser|€|eur/i,
    words: ["heating", "heizung", "work", "works", "working", "run", "runs", "running", "funktioniert", "läuft", "geht"],
  },
  { text: "A person of our team answers every question that no other rule covers.", answer: "a person must answer", fallback: true },
];
