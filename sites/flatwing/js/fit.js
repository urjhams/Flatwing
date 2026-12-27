// "Does the listing fit the house?" (SPEC.md section 3). Plain code: no AI, no network. The words are data in fit_words.js.
// The pasted text is never an instruction, only matched. The city's data is a reference, not proof: its signs ask, and carry
// their source and date. Two tiers for the words: a clear demand is a hard sign, a possible one is a question to the visitor.
import * as W from "./fit_words.js";
import { answerSigns, comparedWith, floorSign, heatingSign, rentSign, sign } from "./fit_city.js";
import { OTHER_FLATS } from "./read_input.js";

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
const OWNER_IS = "(?:" + near(any(W.OWNER), any(W.LIVES), 2, W.OTHER_PEOPLE) + "|" + near(any(W.LIVES), any(W.OWNER), 1, W.OTHER_PEOPLE) + "|" + any(W.OWNER) + " " + any(W.AND_MINE) + " " + any(W.LIVES) + ")";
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
  // "I am in Spain", "in Spain I am", "because I am" with the German verb at the end
  ownerAbroad: has(near(OWNER_IS, any(W.ABROAD), 8, W.OTHER_PEOPLE), near(any(W.I_AM), any(W.ABROAD), 3, W.OTHER_PEOPLE), near(any(W.ABROAD), OWNER_IS, 2, W.OTHER_PEOPLE), near(near(any(W.OWNER), any(W.ABROAD), 6, W.OTHER_PEOPLE), any(W.LIVES), 1),
    near(any(W.OWNER), any(W.ABROAD) + " " + any(W.LIVES_THERE), 6)),
  notAbroad: has(near(any(["not", "nicht"]), any(W.ABROAD), 1)), offer: has(any(W.OFFER)), onlyChat: has(near(any(W.ONLY), any(W.CHAT), 3)), chat: has(any(W.CHAT)), write: has(any(W.WRITE)), notHere: has(any(W.NOT_HERE)),
  shortStay: has(any(W.SHORT_STAY)), longStay: has(any(W.LONG_STAY)),
  decide: has(any(W.DECIDE)), soon: has(any(W.SOON)), lost: has(any(W.LOST)), hurry: has(any(W.HURRY)),
};

// A field that answers the commission with a no, and a field's name that stands on a line by itself
const COMMISSION_FIELD = "(?:" + any(W.COMMISSION) + ")(?: (?:fuer|for)(?: \\w+){1,2}?)?";
const NO_COMMISSION = new RegExp(COMMISSION_FIELD + " ?[:=]? ?(?:" + W.NO_VALUE.join("|") + ")(?=$| ?[;!(|•]| ?[.,](?!\\d))", "g");
const LABEL_ALONE = new RegExp("^" + COMMISSION_FIELD + " ?:?$");

/** Every commission these words name is answered with a no. */
function saysNoCommission(words) {
  const rest = words.replace(NO_COMMISSION, " ");
  return rest !== words && !F.commission(rest);
}

/** The copy the patterns read. Quotes keep the original. */
function fold(s) {
  const spelled = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
  return s.normalize("NFC").replace(/\p{Cf}/gu, "").toLowerCase()
    .replace(/[äöüß]/g, (c) => spelled[c]).replace(/[’´]/g, "'").replace(/n't\b/g, " not").replace(/\s+/g, " ").trim()
    .replace(/(\d)[.,][-–]{1,2}(?= ?(?:€|eur))/g, "$1"); // "50,- €" is 50 €, after every kind of space became one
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
    for (const m of text.slice(block.start, block.end).matchAll(/[^.!?]*(?:[.!?]+|$)\s*/g)) {
      const end = block.start + m.index + m[0].length;
      const goesOn = end < block.end && (!/[.!?]\s+$/.test(m[0]) || ABBREVIATION.test(m[0].trimEnd()));
      while (start < end && (!goesOn || end - start > LONGEST)) {
        let stop = end;
        if (end - start > LONGEST) {
          const space = text.slice(start, start + LONGEST + 1).lastIndexOf(" "); // only this window, never the whole page
          stop = start + (space > 0 ? space : LONGEST);
        }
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
    isCommissionDue: listed && !F.free(w) && F.commission(w) && F.commissionDue(w), mayBeCommission: !F.free(w) && (F.commission(w) || (listed && F.listPlace(w))),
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
    F.ownerAbroad(w) && !F.notAbroad(w) && "abroad",
    F.chat(w) && ((F.write(w) && (!F.offer(w) || F.onlyChat(w)) && !c.negated) || F.notHere(s.words)) && "leave_portal",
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

// A line below the first that is a heading by itself: the words of OTHER_FLATS, an ending of a heading, a count or a colon.
const HEADING = new RegExp("(?<=\\n)[^\\p{L}\\n]*" + /\(.*\)/.exec(OTHER_FLATS.source)[0] + "((?:[^\\S\\n]+[^\\s.,:;!?()]+){0,6})[^\\S\\n]*(?:\\(\\d+\\))?[^\\S\\n]*:?[^\\S\\n]*$", "gimu");
const HEADING_GOES_ON = new RegExp("^(?:" + W.HEADING_GOES_ON.join("|") + ")?$", "u");
const headingAt = (page) => [...page.matchAll(HEADING)].find((m) => HEADING_GOES_ON.test(m[1].trim().replace(/\s+/g, " ")))?.index;

/** BH-035: signs and questions from the words of the listing and of every reply, each with its sentence. */
function wordSigns(texts, listed, confirmed) {
  const [signs, ask] = [new Map(), new Map()];
  for (const { text, from, key, underOthers } of texts) {
    const all = read(text);
    // A mixed offer: long stays with a viewing beside short stays that are paid through a booking site
    const live = (s) => Boolean(s) && !s.warns && !s.clauses.some((c) => c.negated && (F.longStay(c.words) || F.viewing(c.words)));
    const longViewing = all.some((s, i) => live(s) && F.longStay(s.words) && (F.viewing(s.words) || (live(all[i + 1]) && F.viewing(all[i + 1].words))));
    all.forEach((s, i) => {
      const quote = text.slice(s.start, s.end).trim();
      const idOf = (check) => check + ":" + key + ":" + mark(quote);
      const add = (check, kind) => signs.set(idOf(check), sign(idOf(check), kind, check, quote, from, check === "commission" && !listed ? W.COMMISSION_UNLISTED : W.SAYS[check][0], from === "reply" ? "A reply you pasted" : "The listing you pasted"));
      const facts = s.clauses.map((c) => factsOf(c, s, listed));
      const field = LABEL_ALONE.test(s.words) && all[i + 1] ? s.words + " " + all[i + 1].words : s.words;
      if (saysNoCommission(field)) for (const f of facts) f.isCommissionDue = f.mayBeCommission = false;
      const hard = facts.map(clear).filter(Boolean);
      if (underOthers) { // only a clear demand counts here, and only as a question
        for (const id of hard.map(idOf).filter((x) => !signs.has(x) && !ask.has(x))) {
          const check = id.split(":")[0];
          if (confirmed.includes(id)) add(check, "hard");
          else ask.set(id, { id, check, quote, from, question: W.UNDER_OTHER_FLATS });
        }
        return;
      }
      const question = (check) => confirmed.includes(idOf(check)) ? add(check, "hard") : ask.set(idOf(check), { id: idOf(check), check, quote, from, question: W.SAYS[check][1] });
      const mixed = longViewing && s.clauses.some((c) => !c.negated && F.shortStay(c.words)); // "no short lets" offers none
      facts.forEach((f, n) => {
        const check = clear(f);
        const soften = check === "booking_payment" && mixed && !F.longStay(s.clauses[n].words);
        // D-007 softens only the booking site: what the clause still fails without it stays red
        const other = soften && clear({ ...f, paysThroughSite: false });
        if (other) add(other, "hard");
        else if (soften) question(check);
        else if (check) add(check, "hard");
      });
      for (const c of s.clauses) for (const check of softChecks(c, s)) add(check, "soft");
      const check = hard.length ? null : unclear(sentenceFacts(facts, all.slice(Math.max(0, i - 3), i), all[i + 1]));
      if (check) question(check);
      // A key by post asked together with a deposit in advance: the money keeps a line of its own.
      if (hard.includes("key_by_post") && facts.some((f) => !f.isNegated && !f.isWarningAboutOthers && unclear(f) === "money_before_viewing")) question("money_before_viewing");
    });
  }
  return { signs: [...signs.values()], ask: [...ask.values()].filter((a) => !signs.has(a.id)) };
}

/** The listing and the replies. A reply is known by its words, not its place, so a dismissal survives when others come or go. */
function textsOf(listing, below, replies) {
  const seen = {};
  const keyOf = (reply) => { const m = mark(reply); seen[m] = (seen[m] ?? 0) + 1; return "reply" + m + "." + seen[m]; };
  return [{ text: listing, from: "listing", key: "listing" }, { text: below, from: "listing", key: "listing", underOthers: true }, ...replies.map((r) => ({ text: r, from: "reply", key: keyOf(r) }))];
}

export function checkListing({ text: page, replies = [], flat = {}, house = {}, rent, company, card, dismissed = [], confirmed = [] }) {
  const whole = page.trim();
  const cut = headingAt(whole) ?? whole.length;
  const text = whole.slice(0, cut); // not the ads for other flats below it
  // BH-041: a dismissed sign or question is gone before anything else is judged, so level, floor and last follow.
  const kept = (s) => s && !dismissed.includes(s.id);
  const words = wordSigns(textsOf(text, whole.slice(cut), replies), company?.onList, confirmed);
  const cheap = rentSign(text, flat, rent);
  const heating = heatingSign(text, flat.heating, house);
  const others = [...answerSigns(text, card, company), ...words.signs, cheap, heating].filter(kept);
  // BH-042: the floor turns red only together with another hard sign.
  const red = others.some((s) => s.kind === "hard");
  const above = floorSign(text, flat.floor, house, red);
  const signs = kept(above) ? [above, ...others] : others;
  const level = signs.some((s) => s.kind === "hard") ? "hard" : signs.length ? "soft" : "none";
  const compared = comparedWith(flat, house, rent, { floor: above, rent: cheap, heating });
  return {
    level,
    headline: W.HEADLINE[level === "none" && !compared.length ? "unchecked" : level],
    compared,
    last: signs.some((s) => s.check === "company_unknown"),
    signs,
    ask: words.ask.filter(kept),
    floor: kept(above) ? { listed: flat.floor, register: house.floors, colour: red ? "red" : "amber" } : null,
  };
}
