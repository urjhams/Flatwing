// Lindenhof Homes is an invented company and these are its invented house rules.
// Each rule holds its own answer: a model only picks the rule, and code takes the answer from it (owner-answer.js).
// Code also holds the pick against the visitor's question, in English or German:
// `about`: what the question must name, every entry; `not`: what it must not name.
// `words`: every word the question may hold beside the everyday ones. One other word, and a person must answer.
// `asks`: the whole yes/no questions whose sense is the sense of the rule. Only they get the answer word before the rule.
const WGB = "(wohnungsgeberbestätigung|wohnungsgeberbestaetigung|wohnungsgeberbescheinigung)";
export const HOUSE_RULES = [
  {
    text: "A dog is allowed if you ask us before you bring the dog.", answer: "yes if", condition: "if you ask us before you bring the dog",
    about: [/\b(dog|hund)\b/i],
    words: ["dog", "hund", "allowed", "accept", "accepted", "bring", "keep", "have", "ok", "okay", "they", "erlaubt", "mitbringen", "halten", "haben"],
    asks: /^((is|are) (a|my) dog (allowed|ok|okay|accepted)|(can|may|could) (i|we) (bring|keep|have) (a|my) dog|(i|we) have a dog (do|will|would) (they|you) accept it|ist (ein|mein) hund erlaubt|(darf|kann) ich (einen|meinen) hund (halten|mitbringen|haben))$/,
  },
  // One cat: a question that names a cat twice asks for a second one.
  {
    text: "One cat is allowed.", answer: "yes",
    about: [/\b(cat|katze)\b/i], not: /\b(cat|katze)\b.*\b(cat|katze)\b/i,
    words: ["cat", "katze", "one", "allowed", "accept", "accepted", "bring", "keep", "have", "ok", "okay", "they", "erlaubt", "mitbringen", "halten", "haben"],
    asks: /^((is|are) (a|my|one) cat (allowed|ok|okay|accepted)|(can|may|could) (i|we) (bring|keep|have) (a|my|one) cat|(i|we) have a cat (do|will|would) (they|you) accept it|ist (eine|meine) katze erlaubt|(darf|kann) ich (eine|meine) katze (halten|mitbringen|haben))$/,
  },
  {
    text: "Smoking is not allowed in the stairwell.", answer: "no",
    about: [/\b(smoke|smoking|rauchen)\b/i, /\b(stairwell|staircase|treppenhaus)\b/i],
    words: ["smoking", "smoke", "rauchen", "stairwell", "staircase", "treppenhaus", "allowed", "ok", "okay", "erlaubt", "forbidden", "verboten"],
    asks: /^(is smoking allowed in the (stairwell|staircase)|(may|can) (i|we) smoke in the (stairwell|staircase)|ist rauchen im treppenhaus erlaubt|(darf|kann) (ich|man) im treppenhaus rauchen)$/,
  },
  // The owner signs it and hands it over on the day of moving in: only these two are asked with "yes".
  {
    text: "You get the signed Wohnungsgeberbestätigung on the day you move in.", answer: "yes",
    about: [new RegExp(WGB, "i")],
    words: ["wohnungsgeberbestätigung", "wohnungsgeberbestaetigung", "wohnungsgeberbescheinigung", "sign", "signs", "signed", "get", "owner", "landlord", "lindenhof", "vermieter", "unterschreibt", "bekomme"],
    asks: new RegExp(`^((will|does|would) (the owner|the landlord|lindenhof) sign the ${WGB}|will you sign the ${WGB}|(do|will) i get the (signed )?${WGB}|unterschreibt der vermieter die ${WGB}|bekomme ich die ${WGB})$`),
  },
  // It gives no amount and no answer word: the amount is the listing's claim.
  {
    text: "We set the cold rent of a flat from its size and its condition. Heating and service charges are not part of it.",
    about: [/cold rent|net rent|basic rent|kaltmiete|nettomiete|grundmiete/i, /work(ed|s)? out|calculat|comput|determin|\bset\b|made up|consist|includ|part of|berechn|errechn|zusammen|festgelegt|festgesetzt|enth[aä]lt|inbegriffen|besteht|ergibt/i],
    words: ["cold", "net", "basic", "rent", "kaltmiete", "nettomiete", "grundmiete", "worked", "works", "work", "out", "calculated", "computed", "determined", "set", "made", "up", "consist", "consists", "included", "include", "includes", "part", "heating", "service", "charges",
      "berechnet", "errechnet", "sich", "zusammen", "setzt", "festgelegt", "festgesetzt", "enthalten", "enthält", "inbegriffen", "besteht", "ergibt", "heizung", "nebenkosten", "aus"],
  },
  // The answer word of this rule comes from Spree Heat's answer; without one, a person must answer.
  // Spree Heat says the kind of heating and whether it runs, so the question must ask for one of the two.
  {
    text: "Spree Heat answers every question about the heating.", answer: "a person must answer", onward: true,
    about: [/\b(heating|heizung)\b/i, /kind|type|sort of|\bart\b|\btyp\b|(what|which|welche|was für eine)\s+(heating|heizung)|work|run|funktion|läuft|geht|broken|kaputt/i],
    not: /rent|miete|cost|kosten|price|preis|pay|zahl|bill|rechnung|charge|water|wasser|€|eur/i,
    words: ["heating", "heizung", "kind", "type", "sort", "art", "typ", "have", "hat", "work", "works", "working", "run", "runs", "running", "funktioniert", "läuft", "geht", "isn", "t", "broken", "kaputt"],
    asks: /^(does the heating (work|run)|is the heating (working|running)|(funktioniert|läuft|geht) die heizung)$/,
  },
  { text: "A person of our team answers every question that no other rule covers.", answer: "a person must answer", fallback: true },
];
