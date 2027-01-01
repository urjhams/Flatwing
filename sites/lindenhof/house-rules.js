// Lindenhof Homes is an invented company and these are its invented house rules.
// Each rule holds its own answer: a model only picks the rule, and code takes the answer from it (owner-answer.js).
export const HOUSE_RULES = [
  { text: "A dog is allowed if you ask us before you bring the dog.", answer: "yes if", condition: "if you ask us before you bring the dog" },
  { text: "One cat is allowed.", answer: "yes" },
  { text: "Smoking is not allowed in the stairwell.", answer: "no" },
  { text: "You get the signed Wohnungsgeberbestätigung on the day you move in.", answer: "yes" },
  // The answer word of this rule comes from Spree Heat's answer; without one, a person must answer.
  { text: "Spree Heat answers every question about the heating.", answer: "a person must answer", onward: true },
  { text: "A person of our team answers every question that no other rule covers.", answer: "a person must answer", fallback: true },
];
