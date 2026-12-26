// Which euro figure of a listing's line is a rent and which is a cost. Plain code, no AI: read_input.js reads with it.
// Each figure gets the words beside it. Where those words name a cost, "warm" and "kalt" only describe that cost.
const raw = String.raw, re = (source, flags = "iu") => new RegExp(source, flags);

const STRONG = raw`(?<!\p{L})\p{L}*(?:nebenkosten|betriebskosten)\p{L}*|(?<!\p{L})(?:nk|bk|hk|umlagen?|utilities|warmwasserkosten)(?!\p{L})|(?<!\p{L})(?:service|additional|extra|operating|running|ancillary|utility)\s+(?:costs?|charges?)|(?<!\p{L})heiz\p{L}*kosten\p{L}*|(?<!\p{L})heiz-\s*(?:und|u\.|/|&)\s*\p{L}+kosten|(?<!\p{L})heat(?:ing)?\s+(?:costs?|charges?|bills?)`;
// A word starts where no letter stands before it: without that anchor a long run of letters is tried from every one of its
// letters, and a pasted line of 5,000 letters froze the page for 15 s (security review of pull request 25).
// These stand in prose too ("Neue Heizung"), so they name a figure only right beside it.
const WEAK = raw`(?<!\p{L})(?:heizung|heating|warmwasser|hot\s+water)(?!\p{L})`;
const COST = `${STRONG}|${WEAK}`;
const COLD = raw`(?<!\p{L})\p{L}*kaltmiete\p{L}*|(?<!\p{L})(?:grundmiete|(?:cold|base)\s+rent|rent\s+\(cold\))`;
const RENT = raw`(?<!\p{L})\p{L}*(?:warm|gesamt|brutto)miete\p{L}*|(?<!\p{L})(?:(?:warm|total)\s+)?rent(?!\p{L})`;
const PLAIN = raw`(?<!\p{L})(?:monats)?miete(?!\p{L})`;
const NO_COST = raw`(?<!\p{L})\p{L}*kaution\p{L}*|(?<!\p{L})(?:deposit|genossen\p{L}*|anteile?|ablöse\p{L}*|abstand\p{L}*|provision|courtage)(?!\p{L})`;
const SUM = raw`(?<!\p{L})(?:gesamt|insgesamt|zusammen|summe|total)(?!\p{L})`;
const BARE = raw`(?<!\p{L})(?:warm|kalt|cold)(?:e[nrs]?)?(?!\p{L})`;
const WITH = raw`(?:(?<!\p{L})(?:ohne|exkl\.?|exklusive|zzgl\.?|zuzüglich|zuzgl\.?|plus|without|excluding|excl\.?|inkl\.?|inklusive|incl\.?|including|einschl\.?|einschließlich|mit|with)(?!\p{L})|\+)`;
const RENTS = `${COLD}|${RENT}|${PLAIN}|${BARE}`;

const NOUN = re(`(?<cold>${COLD})|(?<rent>${RENT})|(?<plain>${PLAIN})|(?<cost>${STRONG})|(?<weak>${WEAK})|(?<none>${NO_COST})|(?<sum>${SUM})`);
const ANY_COST = re(COST), HAS_STRONG = re(STRONG), HAS_BARE = re(BARE), STARTS_WEAK = re(`^[^\\p{L}\\d]*(?:${WEAK})`);
const WITH_COSTS = re(raw`${WITH}\s*(?:(?:der|die|den|the|aller?|allen)\s+)?(?:${COST})(?:\s*(?:und|and|/|&|\+)\s*(?:${COST}))*`, "giu");
const BARE_RENT = re(raw`${BARE}[\s,:)(]*${WITH}`); // "warm inkl. Heizung"
const TO_RENT = re(raw`(?<!\p{L})(?:zur|in der|neben der|on top of|in addition to|in)\s+(?:the\s+)?(?:${RENTS})`, "giu"); // "zur Kaltmiete" says what a cost comes on top of
const WORKS = /erneuert|modernisiert|eingebaut|saniert|installiert|installed|replaced|renewed|renovated/i; // no cost of a month
const WORKS_PRICE = 1000; // "Neue Heizung für 30.000 €": beside a bare word for heating, no month costs this much
const ownCost = (text) => HAS_STRONG.test(text.replace(WITH_COSTS, " ")); // not one that only follows "zzgl." or "inkl."

const EURO = raw`(?:€|eur(?!\p{L})|euros?(?!\p{L}))`;
const NUMBER = raw`(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)(?:[.,]?[-–]{1,2}(?=\s*(?:€|eur)))?`;
const FIGURE = raw`(?:(?:€|eur)\s*${NUMBER}(?!\s*${EURO}(?!\s*\d))|${NUMBER}\s*${EURO})`;
const FIGURES = re(FIGURE, "giu");
/** A line that is a figure and nothing else: the value of a label above or below it. */
export const ALONE = re(raw`^[+\s]*(?:(?:ca\.|circa|approx\.)\s*)?(${FIGURE})(?:\s*(?:(?:/|pro|per|im|a)\s*(?:monat|month)|mtl\.?|monatlich|monthly))?$`);
const PER_AREA = /^\s*(?:(?:\/|pro|per|je|a)\s*)?(?:m²|m2|qm|sqm|sq\b|square)/i, AREA_LABEL = /(?:\/|pro|per|je)\s*(?:m²|m2|qm|sqm)/i;
const A_YEAR = /^\s*(?:(?:\/|pro|im|per|a)\s*(?:jahr|year)|jährlich|yearly|p\.\s?a)/i;
// "Heizkosten im Jahr: 960 €" and "Jährliche Heizkosten: 960 €": the words before the figure are the cost and the word for
// the year, and nothing else. Any other word leaves the line as it was: "Abrechnung erfolgt jährlich: 80 €" is no year's sum.
const YEAR = raw`(?:(?:pro|im|per|a)\s+(?:jahr|year)|jährlich(?:e[nrs]?)?|yearly|annual(?:ly)?)`;
// The cost by its plain name: "Nebenkostenabrechnung" and "Heizkostenanpassung" are no sums of a year.
const PLAIN_COST = `(?:${COST})(?<=kosten|costs?|charges?|utilities|(?<!\\p{L})(?:nk|bk|hk)|umlagen?|heizung|heating|water|wasser)`;
const YEAR_FIRST = re(raw`^[^\p{L}\d]*(?:${PLAIN_COST}[\s(]*${YEAR}|${YEAR}\s+${PLAIN_COST})[\s:=()]*(?:(?:ca|circa|etwa|approx)\.?\s*)?$`);
const A_MONTH = /^\s*(?:(?:\/|pro|im|per|a)\s*(?:monat|month)|monatlich|mtl|monthly)/i;
const RANGE = /^\s*(?:-|–|bis|to)\s*$/i, RANGE_BEFORE = /\d\s*(?:-|–|bis|to)\s*(?:€\s*)?$/i;

/** "1.200,50", "1,200.50" and "150,-" as a number. */
export function amount(text) {
  const digits = text.replace(/[^\d.,]/g, "").replace(/[.,]+$/, ""), cents = /[.,](\d{1,2})$/.exec(digits)?.[1];
  return Number(`${(cents ? digits.slice(0, -cents.length - 1) : digits).replace(/[.,]/g, "")}.${cents ?? 0}`);
}

// Words that leave a cost clear. What "inkl. Heizkosten" and the like mean is for cost.js to say.
const KNOWN = new Set(("ca circa approx approximately etwa rund monatlich monatliche mtl monat month monthly pro per im a je the die der das den dem in betragen beträgt sind ist is are of und and kommt kommen "
  + "zzgl zuzüglich zuzgl plus inkl inklusive incl including included exkl exklusive excl excluding ohne without nicht not enthalten extra separat hinzu davon which bis auf "
  + "kalt kalte kalten warm warme warmen cold wasser kaltwasser abwasser müll vorauszahlung pauschale alle aller kosten nein").split(" "));
const wordsIn = (text) => text.toLowerCase().replace(TO_RENT, " ").replace(re(`${COST}|${EURO}`, "giu"), " ").match(/\p{L}+/gu) ?? [];

// A full stop ends a piece, but not after "inkl." or "ca.".
const piecesOf = (text) => text.split(/[,;|]|(?<!(?<!\p{L})(?:inkl|incl|exkl|excl|zzgl|zuzgl|einschl|ca|mtl|ggf|evtl|u|approx))\.(?=\s)/iu);

/** What some words are about: "cost", "weak" (a cost, but only right beside a figure), "cold", "rent", "plain" ("Miete"), "bare" ("warm"), "none" (a deposit), "sum" or undefined. */
export function headOf(said) {
  const words = said.replace(TO_RENT, " ");
  const found = NOUN.exec(words), bare = BARE_RENT.exec(words);
  if (bare && (!found || bare.index < found.index)) return "bare";
  if (!found) return HAS_BARE.test(words) ? "bare" : undefined;
  const kind = Object.keys(found.groups).find((name) => found.groups[name]);
  if ((kind === "cold" || kind === "sum") && ownCost(words)) return "cost"; // "Kaltmiete und Nebenkosten"
  if (kind === "weak") return HAS_STRONG.test(words) ? "cost" : "weak";
  return kind;
}

const IN_CHARGES = /in (?:den )?(?:neben|betriebs)kosten/i; // "Nicht in den Nebenkosten enthalten: Heizkosten"
function kindOf(label) {
  const word = ANY_COST.exec(label.replace(IN_CHARGES, " "))?.[0] ?? "";
  if (/heiz|heat|^hk$/i.test(word) || /betriebskosten \(warm\)/i.test(label) || (/wasser|water/i.test(word) && /heiz|heating/i.test(label))) return "heat";
  return !word || /wasser|water/i.test(word) ? "other" : "service";
}
const SHORT = { nk: "nebenkosten", bk: "betriebskosten" };

/** One cost: { value, kind, plain, vague, tone, key }. plain: no word stands with it that the page does not know. The same figure said twice has one key. */
function costOf(value, label, said, vague) {
  const words = wordsIn(said), noun = (ANY_COST.exec(label)?.[0] ?? "").toLowerCase(), plain = words.every((word) => KNOWN.has(word)) && !/[?✗]/.test(said);
  const tone = words.some((word) => word.startsWith("warm")) ? "warm" : words.some((word) => /^(?:kalt|cold)/.test(word)) ? "cold" : undefined;
  return { value, kind: kindOf(label), plain, vague, tone, key: [SHORT[noun] ?? noun, Math.round(value), tone, plain ? "" : words.join(" ")].join("|") };
}

const SPLIT = /[,;/+|]|\b(?:und|and|zzgl|zuzüglich|plus)\b/i, SPLIT_OR_OPEN = re(`${SPLIT.source}|\\(`, "i");

/** The line cut into pieces with one figure each: [{ text, value, head, inherit, area, cost }]. A line without a figure gives none. */
export function figuresOn(line) {
  const found = [];
  for (const m of line.matchAll(FIGURES)) {
    const last = found.at(-1), end = m.index + m[0].length, value = amount(m[0]), gap = line.slice(last?.end ?? 0, m.index);
    if (last && RANGE.test(gap)) Object.assign(last, { end, value: Math.max(last.value, value), vague: true }); // "100 € - 150 €"
    else found.push({ start: m.index, end, value, vague: RANGE_BEFORE.test(gap) }); // "100 - 150 €"
  }
  if (!found.length) return [];
  // "Kaltmiete 700 € NK 120 €" or "700 € kalt 120 € NK": whether the words between two figures belong to the next or the last
  const labelFirst = Boolean(headOf(line.slice(0, found[0].start)));
  const cuts = found.slice(1).map((next, i) => {
    const gap = line.slice(found[i].end, next.start), closed = /^\s*\([^()\d]*\)/.exec(gap)?.[0].length ?? 0, rest = gap.slice(closed);
    const at = rest.search(labelFirst ? SPLIT_OR_OPEN : SPLIT);
    return found[i].end + closed + (at >= 0 ? at : labelFirst ? 0 : rest.length);
  });
  let first;
  return found.map(({ start, end, value, vague }, i) => {
    const from = cuts[i - 1] ?? 0, to = cuts[i] ?? line.length, rest = line.slice(end, to);
    const before = piecesOf(line.slice(from, start)).reverse(), after = piecesOf(rest);
    const starts = STARTS_WEAK.test(line.slice(from, start)); // "Warmwasser, teilweise: 30 €", but not "3 Zimmer, Heizung, Küche: 800 €"
    const far = [...before.slice(1).filter((words) => starts || headOf(words) !== "weak"), ...after.slice(1).filter((words) => headOf(words) !== "weak")];
    let label = [before[0], after[0], ...far].find(headOf) ?? "";
    const charges = before.slice(1).find((words) => headOf(words) === "cost"); // "Nebenkosten, inkl. Heizkosten: 120 €"
    if (charges && label === before[0] && !headOf(label.replace(WITH_COSTS, " "))) label = `${charges} ${label}`;
    const about = headOf(label);
    // A figure with a number right behind it ("im Jahr 2024 € 80") is a year, and neither rule is for it.
    const last = !/^\s*\d/.test(rest), yearly = A_YEAR.test(rest) || (last && !A_MONTH.test(rest) && YEAR_FIRST.test(before[0])), works = about === "weak" && last && !yearly && value >= WORKS_PRICE;
    const head = about !== "weak" ? about : WORKS.test(line) || works ? undefined : "cost";
    // "Nebenkosten, monatlich: 150 € warm" and "Nebenkosten kalt 150 €, warm 90 €": the cost was named before
    const inherit = head === "bare" && (first === "cost" || before.slice(1).some((words) => headOf(words) === "cost" || (starts && headOf(words) === "weak")));
    first ??= head;
    const month = yearly ? value / 12 : value;
    // "700 € + 150 € + 80 € = 930 €": what stands after "=" is a total of what stood before it, never one more part
    // On a line whose labels come first, a label before the "=" owns the figure behind it ("Nebenkosten = 400 €"): that is no total.
    const gap = i ? line.slice(found[i - 1].end, start) : "", equals = gap.lastIndexOf("=");
    const total = equals >= 0 && !headOf(gap.slice(equals + 1)) && !(labelFirst && headOf(gap.slice(0, equals)));
    return { text: line.slice(from, to), value: month, head, inherit, total, none: yearly || works, area: PER_AREA.test(rest) || AREA_LABEL.test(line.slice(from, start)),
      cost: costOf(month, label, [...new Set([label, before[0], after[0]])].join(" "), vague || yearly) };
  });
}

const blank = (text, words) => text.replace(re(words, "giu"), "~");
const isCostLine = (line, figures) => HAS_STRONG.test(line) || figures.some((f) => f.head === "cost");
/** What a line without a figure is the label of. A long one is prose. */
const labelOf = (line) => (line.length <= 80 && !AREA_LABEL.test(line) ? headOf(piecesOf(line)[0]) : undefined);

/** The line as the reader of rents gets it: in its pieces about a cost no word is left that could name a rent. */
export function forRents(line) {
  const figures = figuresOn(line);
  if (!figures.length) return [labelOf(line) === "cost" ? blank(line, RENTS) : line];
  return isCostLine(line, figures) ? figures.map((f) => (f.head === "cost" || f.inherit ? blank(f.text, RENTS) : f.text)) : [line];
}

/** The line as the reader of costs gets it: "Miete inkl. Nebenkosten: 850 €" is a rent, so its words for a cost go. So do those beside a year's sum or the price of works (none). */
export const forCosts = (line) => figuresOn(line).map((f) => (f.none || (["cold", "rent", "plain", "none"].includes(f.head) && !ownCost(f.text)) ? blank(f.text, COST) : f.text)).join("") || line;

/** A warm rent named after the costs, "NK 120 €, warm 900 €": only a figure that is no less than the cold rent. */
export const warmAfterCosts = (lines, rent) => lines.flatMap(figuresOn).find((f) => f.inherit && f.value >= rent && /warm/i.test(f.text))?.value;

/**
 * Every figure that stands on a cost line, and the cold rents that a label names: { costs, colds }. near(i) gives the
 * figure of a label that has a line of its own. A deposit, a rent, a price per area and a total after "=" are no costs.
 */
export function collect(lines, { rent, warm }, near) {
  const costs = new Map(), colds = new Map(), read = lines.map(figuresOn);
  const labelled = read.flat().some((f) => f.head === "cold") || lines.some((line) => labelOf(line) === "cold");
  const isRent = (value) => value === rent || (value === warm && !(warm < rent));
  const add = (cost) => { if (cost.value > 0) costs.set(cost.key, cost); };
  lines.forEach((line, i) => {
    if (!read[i].length) {
      const head = labelOf(line), value = ["cost", "weak", "cold"].includes(head) ? near(i) : undefined;
      if (value === undefined) return;
      if (head === "cold") colds.set(Math.round(amount(value)), amount(value));
      else add(costOf(amount(value), line, line, false));
      return;
    }
    const about = isCostLine(line, read[i]) || read[i].some((f) => f.head === "bare" && ANY_COST.test(f.text));
    for (const f of read[i]) {
      if (f.area || f.total) continue;
      if (f.head === "cold") colds.set(Math.round(f.value), f.value);
      else if (f.head === "cost") add(f.cost);
      else if (about && !isRent(f.value) && (f.head === undefined || (f.head === "plain" && ownCost(f.text))
        || (f.head === "bare" && (f.inherit || ANY_COST.test(f.text) || (labelled && f.value < rent))))) add({ ...f.cost, kind: f.inherit ? "service" : "other" });
    }
  });
  return { costs: [...costs.values()], colds: [...colds.values()] };
}
