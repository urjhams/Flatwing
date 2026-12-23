// "Does the listing fit the house?" (SPEC.md section 3). Plain code: no AI, no network. The words are data in fit_words.js.
// The pasted text is never an instruction, only matched. The city's data is a reference, not proof: its signs ask, and carry
// their source and date. Two tiers for the words: a clear demand is a hard sign, a possible one is a question to the visitor.
import * as W from "./fit_words.js";

const FAR_BELOW = 0.7; // of the rent per m2 that others nearby ask
// Patterns, all built from the word groups by these helpers
const any = (...groups) => "\\b(?:" + groups.flat().join("|") + ")(?!\\w)";
/** a, at most n words, b. None of the words between may start with one of the group "not". */
const near = (a, b, n = 5, not = []) => a + "(?:" + (not.length ? " (?!" + any(not) + ")" : " ") + "\\S+){0," + n + "}? " + b;
const has = (...patterns) => { const re = new RegExp(patterns.join("|")); return (words) => re.test(words); };

const AMOUNT = "(?:€ ?\\d[\\d.,]*|\\b\\d[\\d.,]* ?(?:€|eur\\b|euros?\\b))";
const ZERO = "(?:^|[^\\d.,])0(?:,00)? ?(?:€|eur)|(?:€|eur) ?0(?![\\d.,])";
const MONEY = "(?:" + any(W.DEPOSIT, W.RENT, W.FEE, W.PAYMENT) + "|" + AMOUNT + ")";
const ID_COPY = "(?:" + near(any(W.COPY), any(W.ID), 3) + "|" + any(W.ID_COPY) + ")";
const THING = "(?:" + MONEY + "|" + any(W.ID, W.KEY, W.COMMISSION) + ")"; // what a warning speaks about
const SEE_FLAT = "(?:" + any(W.VIEWING) + "|" + near(any(W.SEE), any(W.HOME), 3) + "|" + near(any(W.HOME), any(W.SEE_LAST), 4) + ")";
const MEETING = "(?:" + SEE_FLAT + "|" + any(W.MEET) + ")";
const BEFORE_VIEWING = near(any(W.BEFORE), "(?:" + MEETING + "|" + any(W.SEE, W.SEE_LAST, W.COME) + ")(?! (?:to|for|zur|zum) (?:\\w+ )?" + any(W.LATER) + ")", 6, W.LATER);
const SITE = any(W.BOOKING);
const VIA_SITE = any(W.VIA) + " " + SITE;
const COSTS = "(?:" + any(W.COST, W.FEE, W.PAY, W.PER_HEAD) + ")";

const F = {
  viewing: has(MEETING), seeFlat: has(SEE_FLAT), before: has(BEFORE_VIEWING), startsBefore: has("^" + any(W.BEFORE)),
  purpose: has("^" + any(W.TO) + "(?: \\S+){0,4}? " + MEETING), forViewing: has(near(any(W.TO), MEETING, 4, W.LATER)),
  pay: has(any(W.PAY)), money: has(MONEY), paper: has(any(W.PAPERS)), verb: has(any(W.PAY, W.GIVE, W.SEND, W.DIRECT)),
  demand: has(any(W.PAY), near(any(W.GIVE), MONEY, 6), near(MONEY, any(W.GIVE, W.DUE), 6)),
  arrived: has(near(MONEY, any(W.ARRIVED), 6), near(any(W.ARRIVED), MONEY, 5)),
  afterMoney: has(near(any(W.AGAINST), MONEY, 2, [...W.VIEWING, ...W.LATER])),
  without: has(near(any(W.WITHOUT), "(?:" + MONEY + "|" + ID_COPY + ")", 3, W.VIEWING)),
  deposit: has(any(W.DEPOSIT), AMOUNT), rentOrDeposit: has(any(W.RENT, W.DEPOSIT, W.FLAT_PRICE)), monthly: has(any(["monatlich\\w*", "monthly", "werktag", "working day"])),
  idCopy: has(ID_COPY, near(any(W.SEND), any(W.ID), 4)), bring: has(any(W.BRING)),
  fee: has(any(W.FEE)), amount: has(AMOUNT), free: has(any(W.FREE), ZERO), perHead: has(any(W.PER_HEAD)),
  feeName: has("\\bbesichtigungs(?:gebuehr|entgelt|pauschale)", "\\bviewing (?:fee|charge)"),
  feeLink: has(near(any(W.FOR), SEE_FLAT, 3), "(?<!" + any(W.OCCASION) + "(?: the| der| dem)? )" + near(SEE_FLAT, any(W.COST), 3)), feePrice: has(near(COSTS, AMOUNT, 3, W.VIEWING), near(AMOUNT, COSTS, 3, W.VIEWING)),
  feeDirect: has(SEE_FLAT + "(?: (?!" + any(W.PAY) + ")\\S+){0,2}?(?::| is| are|(?: nur)? gegen) " + AMOUNT),
  key: has(any(W.KEY)), carrier: has(any(W.CARRIER)), inPerson: has(any(W.IN_PERSON)), goingBack: has(any(W.GOING_BACK)),
  otherPost: has(near(any(W.CONTRACT), any(W.CARRIER), 5, W.KEY), near(any(W.KEY), any(W.CONTRACT) + "(?: \\S+){0,4} " + any(W.CARRIER), 5)),
  keyAndContract: has(near(any(W.KEY), any(W.CONTRACT), 2, W.CARRIER)),
  site: has(SITE), sitePay: has(near("(?:" + any(W.PAY, W.PAYMENT) + "|" + MONEY + ")", VIA_SITE, 7), near(SITE, any(W.PAY, W.PAYMENT), 3)),
  transfer: has(any(W.TRANSFER)), there: has(any(W.THERE)), bill: has(any(W.PAY, W.PAYMENT, W.BILL, W.DEPOSIT)), past: has(any(W.PAST)),
  first: has(any(W.FIRST)), inAdvance: has(any(W.IN_ADVANCE)), then: has(any(W.THEN)), later: has(any(W.LATER), near(any(W.BEFORE, W.AT), any(W.KEY), 5)),
  atLater: has(near(any(W.AT), any(W.LATER), 3, W.BEFORE)), beforeLater: has(near(any(W.BEFORE), any(W.LATER), 3), near(any(W.BEFORE, W.AT), any(W.KEY), 5)), signed: has(near(any(W.AFTER), any(W.SIGNED), 5)),
  seen: has(near(any(["nach", "after"]), any(W.VIEWING, W.MEET), 2, [...W.PAYMENT, ...W.DEPOSIT, ...W.LATER]), near(any(W.AFTER), any(W.HAS_SEEN), 6), "\\b(?:you|sie) (?:saw|haben .*(?:gesehen|besichtigt))\\b"), refund: has(any(W.REFUND)),
  tells: has(any(W.TELLS, W.DUE), "^(?:(?:and|und|just|now|simply|einfach) )*" + any(W.PAY, W.SEND)), may: has(any(W.MAY)),
  direct: has(any(W.DIRECT), "^(?:so|but|aber|sondern|deshalb)\\b", "^(?:und )?\\w+en sie\\b"),
  no: has(any(W.NEGATION), ZERO), asking: has(any(W.PAY, W.GIVE, W.SEND)), warning: has(any(W.WARNING)),
  others: has(any(W.OTHERS) + ".*" + any(W.OTHERS_ASK) + ".*" + THING, any(W.OTHERS) + ".*" + THING + ".*" + any(W.OTHERS_ASK)), otherPays: has(any(W.OTHER_PAYS)),
  commission: has(any(W.COMMISSION)), commissionDue: has(any(W.COMMISSION_DUE), AMOUNT), listPlace: has(near(AMOUNT, any(W.THE_LIST), 9)),
  abroad: has(any(W.ABROAD)), notAbroad: has(any(W.NOT_ABROAD)), lives: has(any(W.LIVES)), owner: has(any(W.OWNER)), chat: has(any(W.CHAT)), write: has(any(W.WRITE)), notHere: has(any(W.NOT_HERE)),
  decide: has(any(W.DECIDE)), soon: has(any(W.SOON)), lost: has(any(W.LOST)), hurry: has(any(W.HURRY)),
};

/** The copy the patterns read. Quotes keep the original. */
function fold(s) {
  const spelled = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
  return s.normalize("NFC").replace(/\p{Cf}/gu, "").toLowerCase()
    .replace(/[äöüß]/g, (c) => spelled[c]).replace(/[’´]/g, "'").replace(/n't\b/g, " not").replace(/\s+/g, " ").trim();
}

const LONGEST = 500; // a longer "sentence" is cut there, so no pattern ever reads a whole page
const ITEM = /^(?:[-•*]|\d{1,2}[.)] )/;
const ABBREVIATION = /(?:^|[^\p{L}\d])(?:\d{1,2}|[a-z]|ca|inkl|incl|zzgl|bzw|ggf|evtl|mtl|max|min|str|tel|nr|approx|usw|dr)\.$/iu;
const LINE_OPEN = new RegExp("(?:,|" + any(W.LINE_OPEN) + ")$");
const LINE_GOES_ON = new RegExp("^" + any(W.LINE_GOES_ON));
const ONLY_BEFORE = new RegExp("^" + BEFORE_VIEWING + "\\W*$");
const CLAUSE_END = new RegExp("[,;](?= |$)|[()]| [-–—] |:(?= )(?! (?:none|no|kein\\w*|free|zwei|drei|two|three|€|\\d))| (?=" + any(W.OPENS_CLAUSE, "(?:und|and|oder|or) " + any(W.SPEAKS)) + ")");
const TALK = new RegExp(any(W.PAPER_TALK), "g");
const CALM = new RegExp(any(W.CALMING), "g");

/** The text as sentences, each an exact piece of it. A line ends a sentence unless it was only wrapped. */
function read(text) {
  const blocks = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const words = fold(line);
    const last = blocks.at(-1);
    const small = /^[a-zäöü]/.test(line.trim());
    const wrapped = words && last?.words && !/[.!?:]$/.test(last.words) && !ITEM.test(words)
      && (LINE_OPEN.test(last.words) || (ONLY_BEFORE.test(words) && F.demand(last.words)) || (small && (LINE_GOES_ON.test(words) || last.words.length > 60)));
    if (wrapped) Object.assign(last, { end: at + line.length, words });
    else blocks.push({ start: at, end: at + line.length, words });
    at += line.length + 1;
  }
  const sentences = [];
  for (const block of blocks.filter((b) => b.words)) {
    let start = block.start;
    for (const m of text.slice(block.start, block.end).matchAll(/[^.!?]*(?:[.!?]+(?=\s|$)|[.!?]|$)\s*/g)) {
      const end = block.start + m.index + m[0].length;
      const goesOn = end < block.end && (!/[.!?]\s+$/.test(m[0]) || ABBREVIATION.test(m[0].trimEnd()));
      while (start < end && (!goesOn || end - start > LONGEST)) {
        const space = text.lastIndexOf(" ", start + LONGEST);
        const stop = end - start <= LONGEST ? end : space > start ? space : start + LONGEST;
        const words = fold(text.slice(start, stop));
        if (words) sentences.push(understand({ start, end: stop, words, block, clauses: clausesOf(words) }, sentences.at(-1)));
        start = stop;
      }
    }
  }
  return sentences;
}

/** The clauses of a sentence. "Before we meet" or "to book a viewing" belongs to the clause it depends on. */
function clausesOf(words) {
  const clauses = [];
  let open = "";
  for (const piece of words.replace(TALK, "paper").split(CLAUSE_END).map((p) => p.trim()).filter((p) => /\w/.test(p))) {
    const depends = (F.startsBefore(piece) && F.before(piece)) || (F.purpose(piece) && !clauses.length);
    if (depends && !F.verb(piece.replace(/\b(?:we|i|wir|ich)\b/g, ""))) {
      if (clauses.length) clauses.push(clauses.pop() + " " + piece);
      else open += piece + " ";
    } else {
      clauses.push(open + piece);
      open = "";
    }
  }
  return (open ? [...clauses, open.trim()] : clauses).map((c) => ({ words: c }));
}

/** BH-043: which clauses are a warning about others or take themselves back. A warning also covers what follows it. */
function understand(s, last) {
  const calm = (words) => words.replace(CALM, " ");
  s.warns = F.warning(calm(s.words)) || F.others(s.words);
  const item = ITEM.test(s.words);
  const under = last?.covers === "warning" && (item || last.block === s.block || (last.warns && !/[.?]$/.test(last.words)));
  const listed = last?.covers === "no" && item;
  s.covers = s.warns || under ? "warning" : listed || (s.words.endsWith(":") && F.no(s.words)) ? "no" : "";
  let runsOn = false; // "never pay a deposit, a fee or ..." goes on until someone speaks again
  for (const c of s.clauses) {
    const direct = F.direct(c.words);
    if (direct) runsOn = false;
    c.warned = s.warns || F.otherPays(c.words) || (under && !direct);
    c.unsure = under && direct; // nobody can tell who asks: a question at most
    c.negated = F.no(calm(c.words)) || runsOn || (listed && !direct);
    runsOn = c.negated && (runsOn || F.asking(c.words));
  }
  return s;
}

/** What one clause says. The two decisions below read only these facts. */
function factsOf({ words: w, warned, unsure, negated }, s, listed) {
  const f = { isWarningAboutOthers: warned, isUnsure: unsure || s.words.endsWith("?"), isNegated: negated };
  if (warned) return f;
  const ties = F.before(w) || (F.forViewing(w) && !F.later(w));
  const paid = F.afterMoney(w) && F.viewing(w) && !F.later(w); // "viewings only after payment"
  const key = F.key(w) && F.carrier(w);
  return Object.assign(f, {
    asksToPay: F.demand(w) && F.tells(w) && !F.may(w) && (F.pay(w) || !F.paper(w)),
    mayAskToPay: F.demand(w) || F.transfer(w) || F.arrived(w) || F.afterMoney(w) || (F.before(w) && F.money(w)),
    namesMoney: F.money(w), namesDeposit: F.deposit(w), namesId: F.idCopy(w), namesViewing: F.viewing(w), namesAmount: F.amount(w),
    asksForId: F.idCopy(w) && !F.bring(w) && F.tells(w),
    tiesToViewingBefore: ties && !F.atLater(w), opensViewing: paid,
    refusesViewingWithout: F.without(w) && F.viewing(w) && F.no(w.replace(/\b(?:ohne|without)\b/g, "")),
    isFeeForViewing: !F.free(w) && !F.rentOrDeposit(w) && F.amount(w) && (F.feeName(w) || F.feeDirect(w) || (F.feeLink(w) && F.feePrice(w)) || (paid && F.fee(w))),
    mayBeFee: !F.free(w) && F.viewing(w) && (F.fee(w) || F.feeName(w)), perHead: F.perHead(w),
    namesKey: F.key(w), namesCarrier: F.carrier(w), namesKeyByCarrier: key && (!F.otherPost(w) || F.keyAndContract(w)),
    isHandedOver: F.inPerson(w) || F.goingBack(w), brings: F.bring(w),
    namesBookingSite: F.site(w), namesTransferSite: F.transfer(w), paysThroughSite: F.sitePay(w) && !F.past(w), pointsToSite: F.there(w), namesBill: F.bill(w),
    saysFirst: F.first(w) || (F.inAdvance(w) && F.deposit(w)), isAboutLater: F.later(w), isDueLater: F.atLater(w) || F.beforeLater(w) || F.monthly(w),
    isCommissionDue: listed && !F.free(w) && F.commission(w) && F.commissionDue(w), mayBeCommission: listed && !F.free(w) && (F.commission(w) || F.listPlace(w)),
    afterSeen: F.seen(s.words) && !F.refund(s.words), afterSigned: F.signed(s.words),
  });
}

/** SPEC section 3, "Red only for clear cases": the check that one clause clearly fails. In doubt null. */
function clear(f) {
  if (f.isWarningAboutOthers || f.isUnsure) return null; // SPEC "a sentence that says no, never or warns is not a sign"
  if (f.refusesViewingWithout) return f.namesId ? "id_before_viewing" : "money_before_viewing"; // "no viewing without a deposit"
  if (f.isNegated) return null; // the same SPEC line, for the clause's own "no"
  // SPEC table, second row, in its parts
  if (f.isFeeForViewing) return "viewing_fee";
  if (f.namesKeyByCarrier && !f.isHandedOver && !f.afterSeen && !f.afterSigned) return "key_by_post";
  if (f.paysThroughSite && !f.afterSeen) return "booking_payment";
  if (f.asksForId && f.tiesToViewingBefore) return "id_before_viewing";
  if (f.namesMoney && ((f.asksToPay && f.tiesToViewingBefore) || f.opensViewing)) return "money_before_viewing";
  return f.isCommissionDue ? "commission" : null; // SPEC table "a third party asks for a commission"
}

/** SPEC section 3, "a question for the rest": the check a sentence might fail. It reads the facts of the clauses not taken back. */
function unclear(f) {
  if (f.namesId && !f.brings && !f.isAboutLater && !f.afterSeen) return "id_before_viewing"; // no viewing need be named
  if ((f.namesKey || f.keyBefore) && f.namesCarrier && !f.isHandedOver && !f.afterSeen) return "key_by_post";
  if ((f.namesBookingSite || (f.siteBefore && f.pointsToSite)) && f.namesBill) return "booking_payment"; // "you pay there"
  if (f.mayBeFee || (f.namesAmount && f.perHead && f.namesViewing)) return "viewing_fee";
  // Money near a viewing or a "first". Due at the contract, the move or the keys is ordinary.
  if (f.mayAskToPay && !f.isDueLater && !f.afterSeen && (f.namesViewing || f.saysFirst || f.viewingNext)) return "money_before_viewing";
  if (f.namesTransferSite && f.namesMoney) return "booking_payment";
  return f.mayBeCommission ? "commission" : null;
}

/** SPEC table: abroad, off the portal, pressed for time. Soft, and dropped when unclear. */
function softChecks(c, s) {
  if (s.covers === "warning") return [];
  const w = c.words;
  return [
    F.abroad(w) && F.lives(w) && F.owner(w) && !F.notAbroad(w) && "abroad",
    F.chat(w) && ((F.write(w) && !c.negated) || F.notHere(s.words)) && "leave_portal",
    (F.hurry(s.words) || (F.decide(w) && F.soon(w) && !c.negated) || (F.lost(s.words) && F.soon(s.words))) && "pressure",
  ].filter(Boolean);
}

/** The facts of a sentence: those of its live clauses together, and what the sentences around it add. */
function sentenceFacts(facts, before, next) {
  const all = {};
  for (const f of facts.filter((x) => !x.isWarningAboutOthers && !x.isNegated)) for (const k in f) all[k] ||= f[k];
  all.namesViewing = facts.some((f) => f.namesViewing);
  all.siteBefore = before.some((s) => !s.warns && F.site(s.words));
  all.keyBefore = Boolean(before.at(-1)) && F.key(before.at(-1).words) && all.pointsToSite;
  all.viewingNext = Boolean(next) && F.then(next.words) && F.viewing(next.words) && !F.later(next.words);
  return all;
}

/** A short stable mark of a sentence, so that a dismissal hits this sentence and no other. */
function mark(sentence) {
  let h = 0;
  for (const c of sentence) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0;
  return h.toString(16);
}

const sign = (id, kind, check, quote, from, says, source) => ({ id, kind, check, quote, from, says, source });

/** A sign that rests on a city figure also carries the date of that figure. */
function citySign(check, kind, quote, says, source, date) {
  return { ...sign(check, kind, check, quote, "listing", says, source), date: date ?? null };
}

/** BH-035: signs and questions from the words of the listing and of every reply, each with its sentence. */
function wordSigns(texts, listed, confirmed) {
  const [signs, ask] = [new Map(), new Map()];
  for (const { text, from, key } of texts) {
    const all = read(text);
    all.forEach((s, i) => {
      const quote = text.slice(s.start, s.end).trim();
      const idOf = (check) => check + ":" + key + ":" + mark(quote);
      const add = (check, kind) => signs.set(idOf(check), sign(idOf(check), kind, check, quote, from, W.SAYS[check][0], from === "reply" ? "A reply you pasted" : "The listing you pasted"));
      const facts = s.clauses.map((c) => factsOf(c, s, listed));
      const hard = facts.map(clear).filter(Boolean);
      for (const check of hard) add(check, "hard");
      for (const c of s.clauses) for (const check of softChecks(c, s)) add(check, "soft");
      const check = hard.length ? null : unclear(sentenceFacts(facts, all.slice(Math.max(0, i - 3), i), all[i + 1]));
      if (check && confirmed.includes(idOf(check))) add(check, "hard");
      else if (check) ask.set(idOf(check), { id: idOf(check), check, quote, from, question: W.SAYS[check][1] });
    });
  }
  return { signs: [...signs.values()], ask: [...ask.values()] };
}

/** The whole line or lines of the listing around the first match, or undefined. */
function lineWith(text, pattern) {
  const m = pattern.exec(text);
  if (!m) return undefined;
  const end = text.indexOf("\n", m.index + m[0].length);
  return text.slice(text.lastIndexOf("\n", m.index) + 1, end < 0 ? text.length : end).trim();
}

/** BH-034: a floor above the house, one level allowed for the attic. Soft until another hard sign joins it. */
function floorSign(text, listed, { floors: register, floors_date }, red) {
  if (listed === undefined || register === undefined || listed <= register + 1) return null;
  const n = "(?<!\\d)" + listed;
  const stated = new RegExp(n + "(?:\\.\\s*(?:OG|Obergeschoss|Stock|Etage)|(?:st|nd|rd|th) floor)|\\b(?:Etage|Floor)\\s*:?\\s*" + listed + "(?!\\d)", "i");
  const quote = lineWith(text, stated);
  if (!quote) return null;
  const says = "The listing says floor " + listed + ", the city counts " + register + " floors for the house. Floors are sometimes added. Ask when.";
  return citySign("floor", red ? "hard" : "soft", quote, says, "Berlin city register of buildings (ALKIS, field aog)", floors_date);
}

/** BH-036: an honest cheap flat gets a soft sign, and hears when it is still inside the rent index. */
function rentSign(text, flat, rent) {
  if (!flat.rent || !flat.size || !rent?.nearby) return null;
  const perMetre = flat.rent / flat.size;
  if (perMetre >= rent.nearby * FAR_BELOW) return null;
  // The line of the listing that holds this figure, written the German or the English way.
  const holds = (line) => (line.match(/\d[\d.,]*/g) || []).some((n) => +n.replace(/\.(?=\d{3})/g, "").replace(",", ".") === flat.rent);
  const lines = text.split("\n").map((l) => l.trim()).filter(holds);
  const quote = lines.find((l) => /kalt|cold|rent|miete/i.test(l)) ?? lines[0];
  if (!quote) return null;
  let says = "Far below what others nearby ask per m2.";
  const [low, high] = rent.index ?? [];
  let source = "Rents asked nearby";
  if (perMetre <= high) {
    says += perMetre < low ? " It is also under the rent index range." : " It is still inside the rent index.";
    source += " and the Berlin rent index (" + (rent.index_date ?? "date not known") + ")";
  }
  says += " See the flat first.";
  return citySign("rent_low", "soft", quote, says, source, rent.nearby_date);
}

/** SPEC table: the kind of heating differs. The city's figure is for the block, so it stays soft. */
function heatingSign(text, listed, { heating: block, heating_date }) {
  const own = W.FUEL[listed];
  const quote = own && block && own !== block && lineWith(text, /Gas-?etagenheizung|Fernwärme/i);
  if (!quote) return null;
  const says = "The listing names " + W.HEAT_NAME[own] + ", the city has " + (W.HEAT_NAME[block] ?? block) + " for the block. Ask which it is.";
  return citySign("heating", "soft", quote, says, "Berlin heat plan (waermeplanung), a figure for the block", heating_date);
}

/** SPEC table: the answers site knows the code from another listing; a listed company does not know the flat. */
function answerSigns(text, card, company) {
  const signs = [];
  const lineOf = (words) => lineWith(text, words) ?? "";
  if (card?.otherListing) {
    signs.push(sign("other_listing", "hard", "other_listing", lineOf(/\bFW-\w+|\bcode\b/i), "card", "This code belongs to another listing. The text may be copied.", "The answers site"));
  }
  if (company?.onList && company.knows === false) {
    signs.push(sign("company_unknown", "hard", "company_unknown", lineOf(new RegExp(company.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")), "company", company.name + " does not know this flat.", "The agent of " + company.name));
  }
  return signs;
}

export function checkListing({ text, replies = [], flat = {}, house = {}, rent, company, card, dismissed = [], confirmed = [] }) {
  const texts = [{ text, from: "listing", key: "listing" }, ...replies.map((r, i) => ({ text: r, from: "reply", key: "reply" + i }))];
  // BH-041: a dismissed sign or question is gone before anything else is judged, so level, floor and last follow.
  const kept = (s) => s && !dismissed.includes(s.id);
  const words = wordSigns(texts, company?.onList, confirmed);
  const others = [...answerSigns(text, card, company), ...words.signs, rentSign(text, flat, rent), heatingSign(text, flat.heating, house)].filter(kept);
  // BH-042: the floor turns red only together with another hard sign.
  const red = others.some((s) => s.kind === "hard");
  const above = floorSign(text, flat.floor, house, red);
  const signs = kept(above) ? [above, ...others] : others;
  const level = signs.some((s) => s.kind === "hard") ? "hard" : signs.length ? "soft" : "none";
  return {
    level,
    headline: W.HEADLINE[level],
    last: signs.some((s) => s.check === "company_unknown"),
    signs,
    ask: words.ask.filter(kept),
    floor: kept(above) ? { listed: flat.floor, register: house.floors, colour: red ? "red" : "amber" } : null,
  };
}
