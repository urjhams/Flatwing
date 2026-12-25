// The month from a listing's own lines: cold rent, service charges and heating, added by code. No part is guessed.
import { thisFlat } from "./read_input.js";

export const ADDED = "added from the listing you pasted (not checked)";
export const UNCLEAR = "The listing does not say clearly whether heating is in the service charges.";

// The words of one clause, each as one token: svc (service charges), heatcost and heat, # (a figure with its unit).
const CLAUSES = /\n|[;|•]|(?<!\b(?:inkl|inklusiv|incl|exkl|excl|zzgl|zuzgl|einschl|ca|mtl|ggf|evtl|bzw|z|b|approx))[.!](?=\s+\p{L}|\s*$)/iu;
const AS_TOKENS = [
  [/betriebskosten \(warm\)/g, " heatcost "], // the reader takes this line for the heating (read_input.js)
  [/(?<!\p{L})(?:(?:neben|betriebs)kosten\p{L}*|nk|(?:service|additional|extra|operating|running|ancillary|utility)\s+(?:costs?|charges?)|utilities)(?!\p{L})/gu, " svc "],
  [/(?<!\p{L})(?:heiz(?:ungs)?kosten(?:vorauszahlung|pauschale|anteil|abschlag)?|heiz-\s*(?:und|u\.|\/|&)\s*\p{L}+kosten|heat(?:ing)?\s+(?:costs?|charges?|bills?))(?!\p{L})/gu, " heatcost "],
  [/(?<!\p{L})(?:heizung|heat(?:ing)?)(?!\p{L}|\s+pump)/gu, " heat "],
  [/(?:(?:€|eur)\s*)?\d[\d.,]*(?:\s*(?:€|euros?|eur)(?!\p{L}))?(?:\s*(?:\/|pro|per|a)\s*(?:monat|month)|\s*mtl\.?|\s*monatlich|\s*monthly)?/gu, " # "],
];
const tokensOf = (clause) => AS_TOKENS.reduce((text, [from, to]) => text.replace(from, to), clause.toLowerCase().replaceAll("’", "'")).match(/[\p{L}']+|[#,:()?+]/gu) ?? [];

const set = (words) => new Set(words.split(" "));
// Words that say "in" or "not in" of what stands after them, and of what stands before them.
const IN_AFTER = set("inkl inklusive inklusiv incl inclusive including includes include included einschl einschließlich einschliesslich enthalten enthält beinhalten beinhaltet inbegriffen umfassen umfasst cover covers contain contains davon darin which");
const OUT_AFTER = set("zzgl zuzüglich zuzgl exkl exklusive excl exclusive excluding exclude excludes ohne without plus except außer + extra zusätzlich hinzu separat");
const IN_BEFORE = set("inkl inklusive inklusiv incl inclusive included enthalten inbegriffen");
const OUT_BEFORE = set("exkl excl excluded extra hinzu dazu separat separate separately gesondert zusätzlich additionally additional top");
const NOT = set("nicht not no kein keine keinen keiner nein never cannot"), isNot = (word) => NOT.has(word) || Boolean(word?.endsWith("n't"));
const MAYBE = set("? ggf gegebenenfalls evtl eventuell vielleicht möglicherweise vermutlich wahrscheinlich teilweise teils unklar oder or partly partially possibly maybe perhaps probably may might");
const BETWEEN = set("ist sind is are be will wird werden kommt kommen come comes noch bereits schon already also auch in im on den der die das the von of your alle all jeweils charged billed paid do does svc");
const isHeat = (word) => word === "heat" || word === "heatcost", isRent = (word) => /miete$|^(?:rent|kalt|warm|cold)$/.test(word ?? "");
const flipped = (says) => (says === "inside" ? "apart" : "unclear"); // "not without heating" is no clear yes

/** What the words behind a mention of heating say of it: "Heizkosten (90 €) sind nicht in den Nebenkosten enthalten". */
function behind(t, i) {
  let at = i + 1, no = false, svc = false, comma = false;
  while (t[at] === ":" || t[at] === "(") at++;
  if (t[at] === "#") at++;
  for (; at < t.length; at++) {
    const word = t[at], next = t[at + 1];
    const says = IN_BEFORE.has(word) ? "inside" : OUT_BEFORE.has(word) ? "apart" : undefined;
    if (says) {
      const yesNo = next === ":" ? t[at + 2] : next;
      // "Heizkosten inkl. Warmwasser", ", extra Strom", ", nicht enthalten: Strom": it speaks of what comes next
      const governs = /^\p{L}/u.test(next ?? "") && !isNot(next) && !["ja", "yes", "in", "im"].includes(next) && (comma || /^(?:ink|inc|exk|exc)l$/.test(word));
      if (governs || (next === ":" && !["ja", "yes"].includes(yesNo) && !isNot(yesNo))) return undefined;
      return { says: no !== isNot(yesNo) ? flipped(says) : says, svc, comma };
    }
    if (isNot(word)) no = true;
    else if (word === "svc" && ["in", "im", "of", "den", "the", "your"].includes(t[at - 1])) svc = true;
    else if (word === ",") { if (comma) return undefined; comma = true; } else if (!["(", ")", ":"].includes(word) && (word === "svc" || !BETWEEN.has(word))) return undefined;
  }
  return undefined;
}

/** What the words before a mention say of it: "nicht inkl. Wasser und Heizkosten". */
function before(t, i) {
  let no = false, comma = false, svc = false;
  const start = t[i - 1] === "#" && IN_AFTER.has(t[i - 2]) ? i - 2 : i - 1; // "davon 90 € Heizkosten"
  for (let at = start; at >= 0 && i - at <= 12; at--) {
    const word = t[at];
    if (word === "#" || word === ")") return undefined; // a figure or a bracket ends what the word speaks of
    const joins = ["mit", "with"].includes(word) && at >= i - 2 && !comma;
    const says = IN_AFTER.has(word) || joins ? "inside" : OUT_AFTER.has(word) ? "apart" : undefined;
    // "Strom extra, Heizkosten": the word speaks of what stands before the comma
    if (says && !(comma && (OUT_BEFORE.has(word) || (IN_BEFORE.has(word) && !/^in[kc]l$|^inklusive$|^inclusive$/.test(word))))) {
      if (says === "inside" && svc && !t.slice(at, i).some((w) => ["in", "im"].includes(w))) return { says: "rent", at }; // "inkl. Nebenkosten und Heizkosten" is said of a rent
      for (let back = at - 1; back >= 0 && at - back <= 4 && (isNot(t[back]) || t[back] === "yet" || BETWEEN.has(t[back])); back--) if (isNot(t[back])) no = !no;
      if (isNot(t[i + 1])) no = !no; // "enthalten die Heizkosten nicht"
      return { says: no ? flipped(says) : says, at, joins, comma, svc };
    }
    if (isNot(word)) no = true;
    if (word === ",") comma = true;
    if (word === "svc") svc = true;
  }
  return undefined;
}

/** What one clause says of the heating: "inside", "apart", "unclear", or undefined. `above`: the words of the clause before it. */
function clauseSays(t, above) {
  const said = [];
  t.forEach((word, i) => {
    if (!isHeat(word)) return;
    const own = t[i - 1] === "#" || t[i + 1] === "#" || (/[:(]/.test(t[i + 1] ?? "") && t[i + 2] === "#"); // it has a figure of its own
    const after = behind(t, i);
    let front = before(t, i);
    // "Nebenkosten 120 € inkl. Wasser, Heizkosten 90 €" is a list of two lines
    if (front?.says === "inside" && front.comma && own) front = t.slice(t.lastIndexOf("svc", front.at) + 1, front.at).includes("#") ? undefined : { ...front, says: "unclear" };
    if (after && front && !front.comma && front.says !== after.says && !(front.says === "rent")) return void said.push("unclear");
    const { says, at = i, joins, svc } = after ?? front ?? {};
    if (!says) return void (!own && t.includes("svc") && t.some((w) => IN_BEFORE.has(w) && !front) && said.push("unclear"));
    const lead = t.slice(0, at), of = lead.findLastIndex((w) => w === "svc" || isRent(w));
    if (says !== "inside") {
      if (says !== "rent" && (word === "heatcost" || of >= 0 || t.includes("svc") || !lead.some((w) => /^\p{L}/u.test(w) && !BETWEEN.has(w) && !isNot(w)))) said.push(says);
      return;
    }
    // Included in what? In the service charges, or in a rent
    if (svc || lead[of] === "svc" || (of < 0 && t.slice(i).includes("svc"))) return void said.push("inside");
    if (joins) return;
    if (of >= 0) return void (/kalt|cold|grund/.test(lead[of]) && said.push("unclear"));
    if (above.includes("svc") && !lead.some((w) => /^\p{L}/u.test(w) && !BETWEEN.has(w))) return void said.push("inside");
    if (word === "heatcost" && !above.some(isRent)) said.push("unclear");
  });
  // "Nebenkosten (warm)", "warme Nebenkosten"
  const warm = t.some((w, i) => w === "svc" && (/^warmen?$/.test(t[i - 1] ?? "") || (t[i + 1] === "warm" && t[i + 2] !== "#") || (t[i + 1] === "(" && t[i + 2] === "warm" && t[i + 3] === ")")));
  if (warm) said.push(t.some(isNot) ? "unclear" : "inside");
  const how = one(said);
  return how === "inside" && t.some((w) => MAYBE.has(w)) ? "unclear" : how;
}
/** One word for several: two different ones contradict each other. */
const one = (said) => (new Set(said).size > 1 ? "unclear" : said[0]);

/** Whether the listing says that heating is in its service charges: "inside", "apart", "unclear", or undefined where it says nothing. */
export function heatingIn(text = "") {
  let above = [];
  const said = thisFlat(text).split(CLAUSES).flatMap((clause) => {
    const t = tokensOf(clause), says = clauseSays(t, above);
    if (t.some((word) => /^\p{L}/u.test(word))) above = t;
    return says ?? [];
  });
  return one(said);
}

/**
 * The sum of the figures the listing reader took (and the visitor's corrections), or undefined.
 * { total, parts: [[name, euros]] }, with `inside` where a heating figure stands in the listing that the service charges
 * hold already. Where the listing is unclear there is no total: { range: [low, high], parts, unclear }.
 */
export function sumOf({ rent, service, heat }, text = "") {
  if (!rent || !service) return undefined;
  const how = heatingIn(text), low = Math.round(rent + service);
  if (how === "inside") return { total: low, parts: [["Cold rent", rent], ["Service charges with heating", service]], ...(heat && { inside: heat }) };
  if (!heat) return undefined;
  const high = Math.round(rent + service + heat), parts = [["Cold rent", rent], ["Service charges", service], ["Heating", heat]];
  return how === "unclear" ? { range: [low, high], parts, unclear: UNCLEAR } : { total: high, parts };
}

/** Two sums as people read them: "820 to 910 €". */
export const span = ([low, high]) => `${Math.round(low).toLocaleString("en-US")} to ${Math.round(high).toLocaleString("en-US")} €`;
