// The month from a listing's own lines: cold rent, service charges and heating, added by code. No part is guessed.
import { thisFlat } from "./read_input.js";

export const ADDED = "added from the listing you pasted (not checked)";
export const UNCLEAR = "The listing does not say clearly whether heating is in the service charges.";

// A heating figure is left out only for an exact shape of INCLUDE. It is added for an exact shape of EXCLUDE, or where
// nothing ties it to the service charges. Everything else is unclear. So a phrase nobody listed cannot lower a month.
// H stands for a word for heating, svc for a word for the service charges.
/** The whole clause is one of these, plus its figure: heating is in the service charges. */
const INCLUDE = ["svc inkl H", "svc inklusive H", "svc incl H", "svc including H", "warme svc", "svc warm", "davon H", "of which H", "svc davon H", "svc of which H", "H in den svc enthalten"];
/** One of these stands in the clause: heating comes on top of the service charges. */
const EXCLUDE = [
  "zzgl H", "zuzüglich H", "zuzgl H", "exkl H", "exklusive H", "excl H", "ohne H", "nicht inkl H", "nicht inklusive H", "nicht enthalten H", "nicht in den svc enthalten H",
  "plus H", "+ H", "extra H", "separat H", "bis auf H", "inkl H nein", "inklusive H nein", "incl H nein", "excluding H", "not including H", "without H",
  "H extra", "H separat", "H kommt hinzu", "H nicht enthalten", "H nicht in den svc enthalten", "H nicht in svc enthalten",
];

// The words of one clause, each as one token: svc, heatcost and heat (both H), # (a figure with its unit).
const CLAUSES = /\n|[;|•]|(?<!\b(?:inkl|inklusiv|incl|exkl|excl|zzgl|zuzgl|einschl|ca|mtl|ggf|evtl|bzw|z|b|approx))[.!](?=\s+\p{L}|\s*$)/iu;
const AS_TOKENS = [
  [/betriebskosten \(warm\)/g, " heatcost "], // the reader takes this line for the heating (read_input.js)
  [/(?<!\p{L})(?:(?:neben|betriebs)kosten\p{L}*|nk|(?:service|additional|extra|operating|running|ancillary|utility)\s+(?:costs?|charges?)|utilities)(?!\p{L})/gu, " svc "],
  [/(?<!\p{L})(?:heiz(?:ungs)?kosten(?:vorauszahlung|pauschale|anteil|abschlag)?|heiz-\s*(?:und|u\.|\/|&)\s*\p{L}+kosten|heat(?:ing)?\s+(?:costs?|charges?|bills?))(?!\p{L})/gu, " heatcost "],
  [/(?<!\p{L})(?:heizung|heat(?:ing)?)(?!\p{L}|\s+pump)/gu, " heat "],
  [/(?:(?<!\p{L})(?:ca|circa|approx)\.?\s*)?(?:(?:€|eur)\s*)?\d[\d.,]*[-–]*(?:\s*(?:€|euros?|eur)(?!\p{L}))?(?:\s*(?:\/|pro|per|a)\s*(?:monat|month)|\s*mtl\.?|\s*monatlich|\s*monthly)?/gu, " # "],
];
// A sign nobody listed ("?", "✗") is a token of its own, so no shape is read past it.
const tokensOf = (clause) => AS_TOKENS.reduce((text, [from, to]) => text.replace(from, to), clause.toLowerCase().replaceAll("’", "'")).match(/[\p{L}']+|[^\s\p{L}'.*\-–]/gu) ?? [];

const set = (words) => new Set(words.split(" "));
const NOT = set("nicht not no kein keine keinen keiner nein never cannot"), isNot = (word) => NOT.has(word) || Boolean(word?.endsWith("n't"));
const MAYBE = set("? ggf gegebenenfalls evtl eventuell vielleicht möglicherweise vermutlich wahrscheinlich teilweise teils unklar oder or partly partially possibly maybe perhaps probably may might");
// Words that say "in" or "not in". One of them beside a heating word ties it to something.
const IN = set("inkl inklusive inklusiv incl inclusive including includes include included einschl einschließlich einschliesslich enthalten enthält beinhalten beinhaltet inbegriffen umfassen umfasst cover covers contain contains davon darin which");
const OUT = set("zzgl zuzüglich zuzgl exkl exklusive excl exclusive excluding exclude excludes excluded ohne without plus except außer ausser bis extra zusätzlich hinzu dazu separat separate separately gesondert additionally additional top");
const isTie = (word) => IN.has(word) || OUT.has(word) || isNot(word) || MAYBE.has(word);
// At the start of the next line, one of these takes back what a shape said.
const TAKES_BACK = set("außer ausser bis ohne except but aber jedoch allerdings nur only anteilig");

const ON_TOP = set("zzgl zuzüglich zuzgl plus");
const PUNCTUATION = set("( ) : ,"), FIGURE_WORDS = set("# mtl monatlich");
const isRent = (word) => /miete$|^(?:rent|kalt|warm|cold)$/.test(word);
const wordsOf = (t) => t.filter((word) => !PUNCTUATION.has(word) && !FIGURE_WORDS.has(word));
const INCLUDED = new Set(INCLUDE);
const EXCLUDED = new RegExp(`(?<= )(?:${[...EXCLUDE].sort((a, b) => b.length - a.length).map((shape) => shape.replace("+", "\\+").replace(/^H/, "H(?: #)?").replace(/(?<= )H/, "(?:# )?H")).join("|")})(?= )`, "g");

/** The clause is exactly a shape of INCLUDE. "davon" speaks of the line above, which must then be the service charges alone. */
function isIncluded(t, above) {
  const shape = wordsOf(t).join(" ").replace(/\bheat(?:cost)?\b/g, "H"), of = /^(?:davon|of which) /.test(shape);
  if (!INCLUDED.has(shape) || (of && above.join(" ") !== "svc")) return false;
  return t.filter((word) => word === "#").length <= (/davon|of which/.test(shape) ? 2 : 1);
}

/** What one clause says of the heating: "inside", "apart", "unclear", "other" (it names heating and ties it to nothing), or undefined. */
function clauseSays(t, above) {
  const line = ` ${t.filter((word) => !["(", ")", ":", "die", "der", "the", "sind", "ist", "werden", "wird", "is", "are"].includes(word)).join(" ").replace(/\bheat(?:cost)?\b/g, "H")} `;
  const warm = / warme[n]? svc | svc warm (?!#|water |wasser )/.test(line);
  if (isIncluded(t, above)) return "inside";
  if (!line.includes(" H ") && !warm) return undefined;
  if (warm || t.some((word) => MAYBE.has(word))) return "unclear";
  let apart = false;
  const rest = line.replace(EXCLUDED, (shape, at) => {
    const last = line.slice(0, at).trim().split(" ").at(-1);
    if (isNot(last) || (/^H/.test(shape) && IN.has(last))) return shape; // "nicht ohne Heizkosten", "inkl. Heizkosten extra"
    apart = true;
    return "~";
  }).trim().split(" ");
  if (apart && rest.some((word) => word === "nein" || word === "no")) return "unclear";
  if (!rest.includes("H")) return "apart";
  if (rest.includes("svc")) { // only a plain list is left: every part with its own figure
    const bare = rest.filter((word) => !["(", ")", ":"].includes(word));
    const listed = bare.every((word, i) => (word === "svc" || word === "H" ? bare[i - 1] === "#" || bare[i + 1] === "#" : ["#", "~", ",", "+", "und", "and"].includes(word) || isRent(word) || FIGURE_WORDS.has(word)
      || (ON_TOP.has(word) && bare[i + 1] === "svc" && bare.some(isRent)))); // "700 € kalt zzgl. 120 € NK und 80 € Heizkosten"
    return listed ? (apart ? "apart" : undefined) : "unclear";
  }
  if (rest.some(isRent)) return apart ? "apart" : "other"; // said of a rent, not of the service charges
  if (rest.some((word) => word !== "+" && isTie(word))) return "unclear";
  return apart ? "apart" : wordsOf(t).every((word) => word === "heat" || word === "heatcost" || word === "+") ? undefined : "other";
}

/** Whether the listing says that heating is in its service charges: "inside", "apart", "unclear", or undefined where it says nothing. */
export function heatingIn(text = "") {
  const lines = thisFlat(text).split(CLAUSES).map(tokensOf).filter((t) => wordsOf(t).length || t.includes("#"));
  const worded = lines.filter((t) => wordsOf(t).length);
  const said = new Set(worded.map((t, i) => {
    const says = clauseSays(t, wordsOf(worded[i - 1] ?? [])), next = worded[i + 1]?.find((word) => !PUNCTUATION.has(word));
    return says === "inside" && (isNot(next) || MAYBE.has(next) || TAKES_BACK.has(next)) ? "unclear" : says;
  }));
  // Beside "included", any other word about heating leaves it open.
  if (said.has("unclear") || (said.has("inside") && (said.has("apart") || said.has("other")))) return "unclear";
  return said.has("inside") ? "inside" : said.has("apart") ? "apart" : undefined;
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
