// What an owner may ask for, by stage (F4). The rows: docs/agent/CONTRACTS.md, "What an owner may ask for, by stage".
// "G" is the guidance of the data protection authorities (January 2026), "An" its annex. Guidance, not legal advice.
export const STAGES = ["viewing", "wants the flat", "chosen"];

// No row, because the files name them without deciding: statement of assets, the owner's own look into the debtor register, the owner's own credit query, the move-in date.
export const ROWS = [
  { thing: "name", class: "stage", from: "viewing", file: "G", page: 3 },
  { thing: "contact", class: "stage", from: "viewing", condition: "one contact is enough; more are voluntary", file: "An", page: 2, also: [{ file: "G", page: 3 }] },
  { thing: "id_shown", class: "stage", from: "viewing", condition: "only when you view the flat alone; the owner may note that the check was done", file: "G", page: 3 },
  { thing: "wbs_held", class: "stage", from: "viewing", condition: "only for subsidised flats", file: "G", page: 3, also: [{ file: "An", page: 2 }] },
  { thing: "wbs_copy", class: "stage", from: "wants the flat", condition: "only for subsidised flats", file: "G", page: 3, also: [{ file: "An", page: 2 }] },
  { thing: "household_size", class: "stage", from: "wants the flat", file: "G", page: 4, also: [{ file: "An", page: 2 }] },
  { thing: "open_insolvency", class: "stage", from: "wants the flat", file: "G", page: 4, also: [{ file: "An", page: 2 }] },
  { thing: "eviction_order", class: "stage", from: "wants the flat", condition: "only for rent arrears, in the last 5 years", file: "G", page: 5, also: [{ file: "An", page: 2 }] },
  { thing: "employer_and_occupation", class: "stage", from: "wants the flat", file: "G", page: 6, also: [{ file: "An", page: 2 }] },
  { thing: "net_income", class: "stage", from: "wants the flat", condition: "not when a public body pays the whole rent directly; saying that it is at least a given amount is enough", file: "G", page: 6, also: [{ file: "G", page: 7 }, { file: "An", page: 2 }] },
  { thing: "pets", class: "stage", from: "wants the flat", condition: "only pets that need consent, not small animals kept in closed containers", file: "G", page: 7, also: [{ file: "An", page: 2 }] },
  { thing: "self_disclosure_form", class: "stage", from: "wants the flat", condition: "only the questions the guidance allows at that stage", file: "An", page: 2, also: [{ file: "An", page: 1 }, { file: "G", page: 3 }] },
  { thing: "proof_of_income", class: "stage", from: "chosen", condition: "with the parts that are not needed blacked out", file: "G", page: 8, also: [{ file: "An", page: 3 }] },
  { thing: "proof_of_creditworthiness", class: "stage", from: "chosen", condition: "only a proof made for renting, with only the data needed for it", file: "G", page: 8, also: [{ file: "An", page: 3 }] },
  { thing: "earlier_breaches_and_arrears", class: "stage", from: "chosen", condition: "limited to serious breaches and arrears that justify ending a tenancy", file: "G", page: 7, also: [{ file: "G", page: 8 }, { file: "An", page: 3 }] },
  { thing: "proof_of_public_payment", class: "stage", from: "chosen", condition: "only when a public body pays the whole rent directly to the owner", file: "G", page: 9, also: [{ file: "An", page: 3 }] },
  { thing: "religion", class: "not allowed", file: "G", page: 5 },
  { thing: "ethnic_origin", class: "not allowed", file: "G", page: 5 },
  { thing: "nationality", class: "not allowed", file: "G", page: 5 },
  { thing: "criminal_record", class: "not allowed", file: "G", page: 5 },
  { thing: "criminal_investigations", class: "not allowed", file: "G", page: 6 },
  { thing: "pregnancy", class: "not allowed", file: "G", page: 6 },
  { thing: "family_plans", class: "not allowed", file: "G", page: 6 },
  { thing: "party_membership", class: "not allowed", file: "G", page: 6 },
  { thing: "tenants_association_membership", class: "not allowed", file: "G", page: 6 },
  { thing: "length_of_employment", class: "not allowed", file: "G", page: 6 },
  { thing: "reasons_for_monthly_costs", class: "not allowed", file: "G", page: 6 },
  { thing: "marital_status", class: "not allowed", file: "G", page: 3 },
  { thing: "household_other_data", class: "not allowed", condition: "unless that person signs the contract", file: "G", page: 4 },
  { thing: "previous_landlord_contact", class: "not allowed", file: "G", page: 7 },
  { thing: "no_rent_debt_certificate", class: "not allowed", file: "G", page: 8 },
  { thing: "art_15_self_disclosure", class: "not allowed", file: "G", page: 8 },
  { thing: "credit_query_consent", class: "not allowed", file: "G", page: 9 },
  { thing: "id_copy", class: "not at viewing", file: "G", page: 3 },
  { thing: "smoking", class: "not covered" },
];

export const THINGS = ROWS.map((row) => row.thing);

export function mayAsk(stage, thing, rows = ROWS) {
  const row = rows.find((r) => r.thing === thing);
  if (!row || row.class === "not covered") return { answer: "not covered" };
  const { from, condition, file, page } = row;
  let answer = row.class;
  if (answer === "stage") answer = STAGES.indexOf(stage) >= STAGES.indexOf(from) ? "allowed" : "not yet";
  return { answer, ...(answer === "not yet" && { from }), ...(condition && { condition }), file, page };
}
