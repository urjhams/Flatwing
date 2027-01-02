// The month from a listing's own lines: cold rent, service charges and heating, added by code. No part is guessed.
import { costsIn, thisFlat } from "./read_input.js";

export const ADDED = "added from the listing you pasted (not checked)";
export const UNCLEAR = "The listing does not say clearly whether heating is in the service charges.";
export const UNSORTED = "The listing does not say clearly what a month costs in all.";
export const GROSS_UNCLEAR = "The listing does not say clearly whether the heating is in its rent with service charges.";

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

// "Kaltmiete: 700 €, Nebenkosten warm 250 €": the rent at the start of a line is a clause of its own.
const RENT_FIRST = /^[^\S\n]*(?:(?:netto-?\s?)?(?:kalt|grund|warm|gesamt)miete:?\s*\d[\d.,]*\s*(?:€|euro?)|(?:cold|base|warm) rent:?\s*(?:€\s*\d[\d.,]*\d|\d[\d.,]*\s*(?:€|euros?))|\d[\d.,]*\s*(?:€|euro?)\s*(?:kalt|kaltmiete|cold))\s*,/gim;

/** Whether the listing says that heating is in its service charges: "inside", "apart", "unclear", or undefined where it says nothing. */
export function heatingIn(text = "") {
  const lines = thisFlat(text).replace(RENT_FIRST, (rent) => `${rent}\n`).split(CLAUSES).map(tokensOf).filter((t) => wordsOf(t).length || t.includes("#"));
  const worded = lines.filter((t) => wordsOf(t).length);
  const said = new Set(worded.map((t, i) => {
    const says = clauseSays(t, wordsOf(worded[i - 1] ?? [])), next = worded[i + 1]?.find((word) => !PUNCTUATION.has(word));
    return says === "inside" && (isNot(next) || MAYBE.has(next) || TAKES_BACK.has(next)) ? "unclear" : says;
  }));
  // Beside "included", any other word about heating leaves it open.
  if (said.has("unclear") || (said.has("inside") && (said.has("apart") || said.has("other")))) return "unclear";
  return said.has("inside") ? "inside" : said.has("apart") ? "apart" : undefined;
}

const NAMES = { service: "Service charges", heat: "Heating", other: "Other cost" };
const nameOf = ({ kind, tone }) => NAMES[kind] + (tone && kind !== "heat" ? ` (${tone})` : "");
const plus = (list) => list.reduce((sum, { value }) => sum + value, 0);

/** All that the listing names for a month: every cost figure, the cold rents, and whether one sum may be made of them. */
function namedIn({ rent, service, heat }, text) {
  const { costs, colds, rent: read } = costsIn(text), left = [...costs], same = (a, b) => Math.round(a) === Math.round(b);
  // Each of the reader's two figures is one of the costs. What is left over then has no place in a sum.
  for (const [kind, value] of [["service", service], ["heat", heat]]) {
    if (value === undefined) continue;
    const at = left.findIndex((c) => same(c.value, value) && c.kind === kind);
    if (at >= 0) left.splice(at, 1);
    else if (!left.some((c) => same(c.value, value))) costs.push({ value, kind, plain: true }); // else it was read as something else: no sum
  }
  const rents = rent === read && colds.length ? colds : [rent]; // a rent that the visitor corrected is the only one
  const sorted = !left.length && rents.length < 2 && same(rents[0], rent), how = heatingIn(text);
  return { costs, rents, sorted, how, clear: sorted && costs.every((c) => c.plain && !c.vague), inside: how === "inside" && sorted && Boolean(service) };
}

/**
 * The least a month can cost by the listing's own figures: the cold rent plus every cost figure, or plus the service
 * charges alone where heating is in them by an exact shape. No month below it is ever shown.
 */
export function leastOf(fields, text = "") {
  const { costs, rents, inside } = namedIn(fields, text);
  if (!fields.rent) return Math.max(0, ...costs.map((c) => c.value));
  return inside ? fields.rent + fields.service : Math.max(...rents) + plus(costs);
}
/**
 * The listing's service charges, to stand where the average would: its only other cost, in clear words, with nothing
 * that puts the heating in it or leaves that open. Else undefined, and no month is worked out.
 */
export function ownService(fields, text = "") {
  const { costs, sorted, how } = namedIn(fields, text), [one] = costs;
  return sorted && costs.length === 1 && one.kind === "service" && one.plain && !one.vague && (how === undefined || how === "apart") ? fields.service : undefined;
}
/** Whether a month is one the listing's own figures allow. Cents do not count. */
export const possible = (month, fields, text) => Math.round(month) >= Math.floor(leastOf(fields, text));

/** The panel's line for a warm rent that is not used, or nothing. */
export function notUsed({ rent, refused, service, heat }) {
  if (refused === undefined) return "";
  // The listing's total is its cold rent with its service charges, and a heating figure stands beside them: it may be in them or not.
  if (rent && service && heat && Math.abs(rent + service - refused) <= 1) return `The listing's warm rent (${Math.round(refused).toLocaleString("en-US")} €) is its cold rent with its service charges. It does not say clearly whether its heating figure (${Math.round(heat).toLocaleString("en-US")} €) is in them, so both sums stand here.`;
  const than = !rent ? "the costs it names" : refused < rent ? "its cold rent" : "its cold rent and the costs it names";
  return `The listing's warm rent (${Math.round(refused).toLocaleString("en-US")} €) is lower than ${than}: not used.`;
}

/**
 * The sum of the figures the listing reader took (and the visitor's corrections), or undefined.
 * { total, parts: [[name, euros]] } only where there is one cold rent, one figure for the service charges and at most
 * one for the heating, each in clear words; `inside` is a heating figure that the service charges hold already. Two or
 * more costs in any other listing: { range: [low, high], parts, unclear }, and high holds every cost figure.
 */
export function sumOf(fields, text = "") {
  const { rent, service, heat } = fields;
  // A rent that its label calls "with service charges", and a heating figure beside it: with and without that figure.
  if (fields.gross !== undefined && heat) return { range: [Math.round(fields.gross), Math.round(fields.gross + heat)], parts: [["Rent with service charges", fields.gross], ["Heating", heat]], unclear: GROSS_UNCLEAR };
  if (!rent) return undefined;
  const { costs, rents, sorted, how, clear, inside } = namedIn(fields, text);
  if (costs.some((c) => c.vague)) return undefined; // "100 to 150 €" is no figure to add
  if (inside && clear) return { total: Math.round(rent + service), parts: [["Cold rent", rent], ["Service charges with heating", service]], ...(heat && { inside: heat }) };
  if (costs.length < 2) return undefined;
  const parts = [...rents.map((value) => ["Cold rent", value]), ...costs.map((c) => [sorted ? NAMES[c.kind] : nameOf(c), c.value])];
  if (clear && service && heat && how !== "unclear") return { total: Math.round(rent + service + heat), parts: [["Cold rent", rent], ["Service charges", service], ["Heating", heat]] };
  const low = sorted && service && heat ? service : Math.max(...costs.map((c) => c.value));
  return { range: [Math.round(Math.min(...rents) + low), Math.round(Math.max(...rents) + plus(costs))], parts, unclear: sorted && how === "unclear" ? UNCLEAR : UNSORTED };
}

// A rent that its own label calls "with service charges" and no more ("Miete inkl. NK: 850 €") holds no heating.
const GROSS_LABEL = /(?<!\p{L})(?:Miete|rent)\s*,?\s*\(?(?:inkl\.?|inklusive|incl\.?|including|einschl\.?|einschließlich)\s+(?:der |aller |the |all )?(?:NK|Nebenkosten|Betriebskosten|service charges|utilities)(?!\p{L})/iu;
const EUROS = /(?:€\s*)?(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{1,2}))?\s*(?:€|EUR\b|Euro\b)|€\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/giu;
const eurosOn = (line) => [...line.matchAll(EUROS)].map((m) => Number(`${(m[1] ?? m[3]).replace(/[.,\s]/g, "")}.${m[2] ?? m[4] ?? "0"}`));
/**
 * Whether the figure the reader took as the warm rent stands on a line that says only "rent with service charges"
 * (no word of heating or of warm). With a heating figure beside it the page shows both sums (sumOf), never one.
 */
export function grossOnly(text = "", value) {
  if (value === undefined) return false;
  return text.split("\n").some((line) => GROSS_LABEL.test(line) && !/heiz|heat|warm/iu.test(line) && eurosOn(line).some((n) => Math.round(n) === Math.round(value)));
}

/** Two sums as people read them: "820 to 910 €". */
export const span = ([low, high]) => `${Math.round(low).toLocaleString("en-US")} to ${Math.round(high).toLocaleString("en-US")} €`;
