// The month from a listing's own lines: cold rent, service charges and heating, added by code. No part is guessed.
export const ADDED = "added from the listing you pasted (not checked)";
/** Service charges that hold the heating already. "zzgl. Heizkosten" (plus heating) is none of these. */
const HEAT_INSIDE = /\b(?:Nebenkosten|Betriebskosten|NK|service charges|additional costs|utilities)\b[^\n;|•]*\b(?:inkl|inklusive|incl|including|einschl(?:ießlich)?)\b[\s.:]*(?:the\s+)?(?:Heiz|heating)|\bHeizkosten\b[^\n;|•]*\bin den (?:Neben|Betriebs)kosten enthalten/iu;

/** { total, parts: [[name, euros]] } from the figures the listing reader took (and the visitor's corrections), or undefined. */
export function sumOf({ rent, service, heat }, text = "") {
  const inside = HEAT_INSIDE.test(text);
  if (!rent || !service || !(heat || inside)) return undefined;
  const parts = [["Cold rent", rent], [inside ? "Service charges with heating" : "Service charges", service], ...(inside ? [] : [["Heating", heat]])];
  return { total: Math.round(parts.reduce((all, [, euros]) => all + euros, 0)), parts };
}
