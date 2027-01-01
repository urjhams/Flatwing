// What the page holds for one invented flat, as lane check gets it. Used by the tests of lane check.
export const REGISTER = "Berlin city register of buildings (ALKIS, field aog)";
export const house = (floors) => ({ value: { floors }, source: REGISTER, date: "2026-12-22" });

// A stand-in for the table of lane tasks: invented rows, only what the five cases need.
const ROWS = {
  id_copy: { answer: "not at viewing", file: "invented_table.pdf", page: 12 },
  proof_of_income: { answer: "not yet", from: "chosen", file: "invented_table.pdf", page: 9 },
  contact: { answer: "allowed", from: "viewing", file: "invented_table.pdf", page: 7 },
  religion: { answer: "not allowed", file: "invented_table.pdf", page: 5 },
};
export const mayAsk = (stage, thing) => (stage === "viewing" && ROWS[thing]) || { answer: "not covered", from: "not covered" };

/** A claim as lane read hands it on. */
export const claim = (quote, kind, place = "flat") => ({ quote, kind, place });

export const data = (more) => ({ city: {}, plan: null, wishes: {}, things: {}, mayAsk, ...more });
