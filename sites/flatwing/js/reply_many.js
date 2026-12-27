// One pasted reply of an owner that answers several open questions at once (SPEC section 3, B3 of 27 December 2026).
// Plain code, pure: it only returns what it read. Nothing is counted before the visitor's yes.
// The reply is cut into parts. A part is read only as a whole, so a "nicht" or "keine" in it is never dropped.
// Every part that was not read is returned, and then the reading is not sure.
// No line vanishes: the lines under a sign-off and the name after a greeting come back in "signature". The page
// shows them as not counted. A line that is more than a name, an address or a phone number is not read instead.
import { checkListing } from "./fit.js";
import { answer, petsReply, read_reply } from "./reply.js";

const READABLE = ["genuine", "side", "pets", "heating", "floor", "viewings", "furnished", "built", "exception"];
const LONGEST = 200; // no statement is longer, and a pattern never runs over a whole page

const plain = (words) => words.normalize("NFC").toLowerCase().replace(/ß/g, "ss").replace(/\s+/g, " ").trim();
const whole = (...patterns) => new RegExp(`^(?:${patterns.join("|")})$`, "u");

// ------------------------------------------------------------------ the parts of a text
// A dot after these, or after a day or a floor number, ends no sentence.
const SHORT = /(?:^|[^\p{L}])(?:\p{L}|tel|nr|\p{L}*str|ca|inkl|zzgl|bzw|ggf|evtl|mr|mrs|ms|dr)$/iu;
const MONTH = "januar|january|februar|february|märz|march|april|mai|may|juni|june|juli|july|august|september|oktober|october|november|dezember|december";
// The commas of a written date end no part: "Samstag, den 9. Januar, um 11 Uhr"
const WEEKDAY_LAST = /(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;
const DAY_NEXT = new RegExp(`^\\s*(?:(?:den|the|am|on) )?\\d{1,2}(?:\\.| (?:${MONTH}))`, "i");
const DATE_LAST = new RegExp(`(?:\\d\\.?|${MONTH})$`, "i");
const TIME_NEXT = /^\s*(?:um|at) \d/i;
const NUMBER_GOES_ON = /^\s*(?:,\s*(?:um|at) \d|og\b|obergeschoss|stock|etage|januar|februar|märz|april|mai\b|juni|juli|august|september|oktober|november|dezember|january|february|march|may\b|june|july|october|december|um\b|at\b|\d)/i;

/** [{ start, end, words, sentence, asks }] with places in the text as pasted. */
function partsOf(text) {
  const parts = [];
  let from = 0, sentence = 0, first = 0;
  const cut = (to) => {
    const raw = text.slice(from, to), words = raw.trim();
    // a symbol alone can say no: "❌" behind "noch frei"
    if (/[\p{L}\p{N}\p{So}\p{Extended_Pictographic}×⊘]/u.test(words)) {
      const start = from + raw.indexOf(words);
      parts.push({ start, end: start + words.length, words, sentence, asks: false });
    }
  };
  for (const mark of text.matchAll(/[\n.!?;,]|[^\S\n](?=(?:aber|but|jedoch) )/g)) {
    const at = mark.index, sign = mark[0];
    if (sign === "." || sign === ",") {
      const next = text.slice(at + 1, at + 16);
      if (/^[\p{L}\p{N}]/u.test(next)) continue; // "12.01", "1,5"
      const before = text.slice(Math.max(0, at - 8), at);
      if (sign === "." && (SHORT.test(before) || (/\d$/.test(before) && NUMBER_GOES_ON.test(next)))) continue;
    }
    if (sign === ",") {
      const before = text.slice(Math.max(0, at - 12), at), next = text.slice(at + 1, at + 24);
      if ((WEEKDAY_LAST.test(before) && DAY_NEXT.test(next)) || (DATE_LAST.test(before) && TIME_NEXT.test(next))) continue;
    }
    cut(at);
    from = at + 1;
    if (/[\n.!?;]/.test(sign)) {
      if (sign === "?") for (let i = first; i < parts.length; i++) parts[i].asks = true;
      // ".\n" and a blank line end one sentence, not two or three
      if (parts.length > first) sentence++;
      first = parts.length;
    }
  }
  cut(text.length);
  return parts;
}

// ------------------------------------------------------------------ greetings and signatures
const GREETING = whole(
  "(?:hallo|hi|hey|hello|moin|guten (?:tag|morgen|abend)|dear|liebe[rs]?|sehr geehrte[rs]?)(?: there)?(?: (?:(?:herr|frau|mr|mrs|ms)\\.? )?(?!(?:no|not|nein|nicht|keine?)\\b)\\p{L}[\\p{L}.'-]*){0,2}",
  "(?:(?:vielen|herzlichen) )?danke?(?: (?:für|fuer) (?:ihre|deine|die) (?:nachricht|anfrage))?",
  "(?:thank you|thanks)(?: (?:very much|a lot))?(?: for (?:your (?:message|enquiry|inquiry)|asking|writing))?",
);
const SIGN_OFF = /^(?:(?:mit )?(?:viele[n]?|liebe[n]?|beste[n]?|freundliche[n]?|herzliche[n]?) (?:grüsse[n]?|gruss)|gruss|grüsse|(?:(?:kind|best|warm) )?regards|best|lg|vg|mfg|cheers|(?:yours )?sincerely)(?![\p{L}])/u;
const DEVICE = "(?:(?:samsung|android) )?(?:iphone|ipad|handy|smartphone|phone|galaxy|tablet|mobile|android|huawei|xiaomi|pixel)";
const SENT_FROM = whole(`(?:gesendet von|sent from) (?:meinem|my) ${DEVICE}`, `von meinem ${DEVICE} gesendet`);
// "Hallo Frau Kaya": what follows the greeting word is a name, so written with a capital
const HELLO = /^(?:hallo|hi|hey|hello|moin|guten (?:tag|morgen|abend)|dear|liebe[rs]?|sehr geehrte[rs]?)(?: there)?(?![\p{L}])/iu;
const NAMES = /^(?: (?:(?:Herr|Frau|Mr|Mrs|Ms)\.? )?\p{Lu}[\p{L}.'-]*){0,2}$/u;
// Under a sign-off: a name or a phone number
const NAME = /^[-–]? ?(?:(?:Herr|Frau|Mr|Mrs|Ms|Dr)\.? )?(?:\p{Lu}[\p{L}'-]*\.?)(?: \p{Lu}[\p{L}'-]*\.?){0,2}$/u;
const PHONE = /^(?:(?:tel|telefon|mobil|phone|handy)\.?:? ?)?\+?[\d ()/-]{6,30}$/i;

// Under a sign-off too: the address, the postcode, the company, the mail or web address of the sender
const STREET = "(?:\\p{L}*(?:straße|strasse|str\\.?|weg|platz|allee|gasse|damm|ufer|ring|chaussee)|Straße|Str\\.?|Weg|Platz|Allee|Damm|Ufer|Ring|Street|Road|Avenue|Lane|Square|Drive|Way|Court|Close)";
const WORD = "[\\p{Lu}\\d][\\p{L}\\d.'&-]*";
const COMPANY = /GmbH|mbH|& ?(?:Partner|Co)(?!\p{L})|Immobilien|Hausverwaltung|(?<!\p{L})(?:AG|KG|UG|Ltd|LLP|Estates|Lettings|Realty|Properties|Real Estate)(?!\p{L})/u;
const TITLE = new RegExp(`^(?:${WORD}|&|\\+)(?: (?:${WORD}|&|\\+|und|and|mbH|e\\.K\\.))*$`, "u");
const ADDRESS = [
  new RegExp(`^(?:\\p{Lu}[\\p{L}.'-]* (?:(?:der|des) )?){0,4}${STREET} \\d{1,4} ?[a-z]?$`, "u"), // "Hauptstraße 5"
  new RegExp(`^\\d{1,4}[a-z]?,? (?:\\p{Lu}[\\p{L}'-]* ){0,3}${STREET}$`, "u"), // "12 High Street"
  /^(?:D-)?\d{5} \p{Lu}[\p{L} .-]*$/u, // "10115 Berlin"
  /^(?:\p{Lu}[\p{L}-]* )*[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/u, // "London SW1A 1AA"
  /^(?:(?:e-?mail|web|fax|mail):? ?)?(?:\S+@\S+\.\p{L}{2,}|(?:https?:\/\/|www\.)\S+)$/iu,
];

// ------------------------------------------------------------------ what one part says
const FLAT_DE = "(?:(?:die wohnung|sie|die) ist )?(?:(?:aktuell|derzeit) )?", FLAT_EN = "(?:(?:(?:the flat|it) is|it['’]s) )?";
const YES = "(?:(?:ja|yes) )?"; // "Ja die Wohnung ist noch frei", without its comma
const ROOM_DE = "(?:(?:(?:das |mein |unser )?schlafzimmer|es)(?: (?:liegt|geht|ist))? )?";
const ROOM_EN = "(?:(?:(?:the )?bedroom|it) )?(?:(?:is )?on|faces|is facing) the ";
const FLOOR_DE = "(?:(?:die wohnung|sie) (?:liegt|ist) )?(?:im )?", FLOOR_EN = "(?:(?:(?:the flat|it) is|it['’]s) )?(?:on the )?";
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];
const SAYS = {
  genuine: {
    yes: whole(`${YES}${FLAT_DE}noch (?:frei|verfügbar|zu haben)`, `${YES}${FLAT_EN}still (?:free|available)`),
    no: whole(
      `${FLAT_DE}(?:(?:schon|bereits) )?vergeben`, `${FLAT_DE}(?:schon|bereits) (?:weg|vermietet)`, "(?:die wohnung|sie) wurde (?:(?:schon|bereits) )?(?:vergeben|vermietet)",
      `${FLAT_DE}nicht mehr (?:frei|verfügbar|zu haben)`, `${FLAT_EN}(?:already )?taken`, "(?:(?:the flat is|it is|it['’]s) )(?:already )?gone",
      "it['’]s (?:already )?been (?:taken|let|rented)", `${FLAT_EN}(?:no longer|not any ?more) (?:free|available)`,
      "(?:the flat|it) has (?:already )?been (?:taken|let|rented)",
    ),
  },
  side: {
    yard: whole(`${ROOM_DE}zum (?:innen|hinter)?hof`, `${ROOM_EN}(?:back ?yard|yard|courtyard)(?: side)?`),
    street: whole(`${ROOM_DE}zur strasse`, `${ROOM_EN}street(?: side)?`),
  },
  heating: {
    yes: whole("die heizung (?:läuft|funktioniert|geht)", "the heating (?:is (?:running|working|on)|works|runs)"),
    no: whole("die heizung (?:(?:läuft|funktioniert|geht) nicht|ist (?:kaputt|defekt))", "the heating (?:(?:is not|isn't|does not|doesn't) (?:running|working|on|work|run)|is broken)"),
  },
};
const FLOOR = whole(`${FLOOR_DE}(\\d{1,2})\\. ?(?:stock|og|obergeschoss|etage)`, `${FLOOR_EN}(\\d{1,2})(?:st|nd|rd|th) floor`, `${FLOOR_EN}(${ORDINALS.join("|")}) floor`);
const GROUND = whole(`${FLOOR_DE}(?:erdgeschoss|eg)`, `${FLOOR_EN}ground floor`);
const VIEWING = /^(?:(?:die )?besichtigung(?:stermin)?|(?:the )?viewing)(?: ist| is)?:? /i;
const BITTE = /(?<![\p{L}])bitte /gu;
// "We don't allow pets", "Pets aren't allowed": said in the words reply.js knows
const WE_REFUSE = /(?<![\p{L}])we (?:don['’]t|do not) allow (?:any )?(pets|cats|dogs)$/u;
const ARE_NOT = /(?<![\p{L}])(pets|cats|dogs) aren['’]t(?= )/u;
// "Katzen gerne" is a yes: reply.js takes "gerne" for politeness only, so it is said in the word it knows.
const GLADLY = /(?<![\p{L}])(katzen?|hunde?|kleintiere|haustiere|tiere|cats?|dogs?|pets?)(?: (?:ist|sind))?(?: sehr)? gerne?(?: gesehen)?$/u;
const POLITE = /(?<![\p{L}])(?:leider|unfortunately|sorry|aber|but|jedoch|auch|natürlich|of course)(?![\p{L}])/gu;
const BARE = /^(?:ja|yes|nein|no)$/;
// "Leider ist die Wohnung vergeben": behind "leider" German puts the verb first. Without it that is a question.
const INVERTED = /^(ist|wurde) (die wohnung|sie|die heizung)(?= )/;

/** { fact, value, said } of one part that is read as a whole, or null. */
function claim(words) {
  if (words.length > LONGEST) return null;
  const said = plain(words);
  const pets = said.replace(BITTE, "").replace(GLADLY, "$1 erlaubt").replace(WE_REFUSE, "no $1").replace(ARE_NOT, "$1 are not");
  // "No pets, sorry" alone holds no animal: petsReply reads only parts that name one
  const animal = petsReply(pets);
  if (animal) return { fact: "pets", value: animal, said: pets };
  let rest = said.replace(POLITE, "").replace(/\s+/g, " ").trim();
  if (said.startsWith("leider ")) rest = rest.replace(INVERTED, "$2 $1");
  for (const [fact, values] of Object.entries(SAYS)) {
    const value = Object.keys(values).find((v) => values[v].test(rest));
    if (value) return { fact, value };
  }
  const floor = FLOOR.exec(rest)?.slice(1).find(Boolean);
  if (floor) return { fact: "floor", value: ORDINALS.includes(floor) ? ORDINALS.indexOf(floor) + 1 : Number(floor) };
  if (GROUND.test(rest)) return { fact: "floor", value: 0 };
  if (VIEWING.test(words)) {
    const value = answer(words.replace(VIEWING, ""), "viewings");
    if (value !== undefined) return { fact: "viewings", value };
  }
  for (const [fact, named] of [["furnished", /möbliert|furnished/], ["built", /baujahr|built|gebaut/], ["exception", /ausnahme|exception|neubau|modernis|vormiete|previous rent|first use|erstbezug/]]) {
    const value = named.test(rest) ? answer(rest, fact) : undefined;
    if (value !== undefined) return { fact, value };
  }
  return null;
}

/** A part, or the two or more statements that "und" joins, but only if every one of them is read. */
function claimsOf(part) {
  const one = claim(part.words);
  if (one) return [{ ...part, claim: one }];
  if (part.words.length > LONGEST) return [];
  const pieces = [];
  let from = 0;
  for (const and of [...part.words.matchAll(/ (?:und|and) /g), { index: part.words.length, 0: "" }]) {
    const words = part.words.slice(from, and.index);
    pieces.push({ ...part, words, start: part.start + from, end: part.start + and.index, claim: claim(words) });
    from = and.index + and[0].length;
  }
  return pieces.length > 1 && pieces.every((p) => p.claim) ? pieces : [];
}

// A part that was not read makes the reading not sure. It takes an answer away only when it is one of the
// withdrawals below: no list says which other sentences are harmless (ruling of the lead, B3).
// In the answer's own sentence: "Katzen gerne, aber nur nach Absprache"
const LIMITS = /^(?:(?:aber|but|jedoch|doch) )?(?:nur|only|nicht|not|or|oder)(?![\p{L}])/u;
const DOUBT = /(?<![\p{L}])(?:nur|only|if|wenn|falls|sofern|unless|except|ausser|vielleicht|maybe|perhaps|might|eventuell|angeblich|meistens|absprache|arrangement|nicht|not|no|keine?)(?![\p{L}])/u;
// Words that may stand around a correction: "Nein, ich meinte doch eher zur Straße"
const CORRECTS = "nein|no|nicht|not|doch|oder|or|aber|but|eher|also|auch|actually|vielleicht|maybe|leider|unfortunately|sorry|ich meinte|i meant?|besser gesagt|teils|es|it|sie|ist|is|liegt|geht";
// An unread part that names the same thing as an answer takes that answer away
const TOPIC = {
  genuine: /vergeben|vermietet|reserviert|taken|reserved|rented/u,
  // The bedroom, or a bare direction with no other subject: not the kitchen's street, not the "Bahnhof"
  side: new RegExp(`(?<!\\p{L})(?:schlafzimmer\\p{L}*|bedroom)(?!\\p{L})|^(?:(?:${CORRECTS}) )*(?:(?:zur?|zum|to|on|faces|towards) )?(?:the )?(?:(?:hinter|innen)?hof(?:seite)?|strasse(?:nseite)?|(?:back ?|court)?yard|street)(?: side| seite)?$`, "u"),
  // the heating, or "kaputt" with nothing else it could be about: not the lift
  heating: new RegExp(`heizung(?!\\p{L})|heizkörper|(?<!\\p{L})heating(?!\\p{L}| costs?)|^(?:(?:${CORRECTS}|seit \\p{L}+|since \\p{L}+|jetzt|gerade|now) )*(?:kaputt|defekt|broken)$`, "u"),
};
// Pets per animal: talking about cats takes nothing from "Dogs: no.", but it does from "no pets"
const ANIMALS = [["Cat:", /(?<!\p{L})(?:katzen?|cats?)(?!\p{L})/u], ["Dogs:", /(?<!\p{L})(?:hunde?|dogs?)(?!\p{L})/u], ["Small pets:", /kleintier|small (?:pet|animal)/]];
const ANY_ANIMAL = /(?<!\p{L})(?:haustiere?|tiere?|pets?)(?!\p{L})/u;
const namesPets = (said, value) => ANY_ANIMAL.test(said) || ANIMALS.some(([name, named]) => named.test(said) && (value === "yes" || value === "no" || value.includes(name)));
// With a word of doubt, any animal takes the pets answer away
const SOME_ANIMAL = [ANY_ANIMAL, ...ANIMALS.map(([, named]) => named)];
// Words that take back the statement before them
const SINCE = /(?<!\p{L})(?:allerdings|though|however|inzwischen|mittlerweile|unfortunately)(?!\p{L})/u;
const REFERS = /(?<!\p{L})(?:(?:sie|es|das) war|(?:it|that|this) (?:was|has been))(?!\p{L})/u;
const RETRACTS = /(?<!\p{L})(?:kidding|joke|scherz|spass|never ?mind)(?!\p{L})/u;

// A cancelled date, wherever the words stand. And words that take back the statement before them.
const CANCELS = /(?<!\p{L})(?:absagen|abgesagt|absage|fällt (?:leider )?aus|verschoben|verschieben|cancel(?:led)?|postpone[d]?)(?!\p{L})/u;
const UNSAYS = /(?<!\p{L})(?:nicht mehr|no longer|not any ?more|leider nein|falsch|wrong|doch (?:nicht|keine?)|stimmt (?:\p{L}+ ){0,2}nicht|(?:not|isn't) (?:true|correct|right)|quatsch|(?:eben|gerade|schon|jetzt|nun|leider|bereits|heute|gestern) weg|bis (?:\p{L}+ )?gestern|(?:until|till) yesterday|erledigt|zugesagt|belegt|korrigier\p{L}*|vertan|vertippt|fehler|mistake|mistaken|seit (?:\p{L}+ ){1,2}nicht|korrektur|correction|berichtigung|nehme (?:\p{L}+ ){0,3}zurück|zurück(?:nehmen|ziehen|gezogen)|ziehe (?:\p{L}+ ){0,3}zurück|(?:scratch|strike) that|(?:take|taking) (?:that|it) back)(?!\p{L})/u;
// Someone else has the flat now. This takes away only that it is still free, never that it is gone.
const ELSEWHERE = /(?<!\p{L})(?:(?:someone|somebody) else|another (?:tenant|applicant|person|couple|family)|jemand(?:em|en)? ander\p{L}*|andere[rns]? (?:mieter|bewerber|interessent|person|familie|paar)\p{L}*|(?:nach)?mieter\p{L}* (?:\p{L}+ )?gefunden|found (?:a |another )?(?:new )?tenant|an (?:ein(?:e|en|em|er)?|jemand\p{L}*|herrn|frau) [^,]{0,40}?gegeben|(?:gave|given) (?:it|the (?:flat|apartment)) to|(?:it (?:has )?(?:just )?|just )(?:went|gone))(?!\p{L})/u;
// Money already paid, by someone else or before the visitor came: the flat is as good as given
const PAID = /(?=.*(?<!\p{L})(?:bezahlt|gezahlt|überwiesen|hinterlegt|paid|transferred)(?!\p{L}))(?=.*(?<!\p{L})(?:jemand\p{L}*|andere[rns]?|someone|somebody|others?|schon|bereits|already)(?!\p{L}))/u;
// A deposit that arrived: the flat is as good as given. A demand for one raises its own warning instead.
const DEPOSIT = /kaution|deposit/u;
const RECEIVED = /(?<!\p{L})(?:received|came|paid|erhalten|bekommen|eingegangen|angekommen|bezahlt|gezahlt|überwiesen|hinterlegt)(?!\p{L})/u;
const demands = (words) => {
  const { signs, ask } = checkListing({ text: "", replies: [words] });
  return signs.length + ask.length > 0;
};
// A part that is nothing but "nein", or that says the thing is off now: "Seit gestern ist sie aus"
const DENIES = /^(?:nein|no|nope|weg|gone)$|(?<!\p{L})(?:(?:ist|is) (?:sie|es|it) (?:aus|off)|(?:sie|es|it) (?:ist|is) (?:aus|off)|(?:sie|die wohnung) ist weg)(?!\p{L})/u;
// "I can't make it", "das klappt leider doch nicht": the date is off
const CANNOT = /(?<!\p{L})(?:(?:can't|cannot|can not|won't|will not) make (?:it|that)|(?:that|this|it) (?:won't|will not|doesn't|does not) work|(?:klappt|passt|schaffe ich|geht) (?:(?:das|es|leider|doch|so|dann) )*nicht|kann (?:ich )?(?:(?:leider|doch|dann) )*nicht(?: kommen| da sein)?$)/u;

/** The name a greeting calls, "" when it names nobody, or null when the words are no greeting. */
const greetingName = (words, said) => {
  if (!GREETING.test(said)) return null;
  const hello = HELLO.exec(words);
  if (!hello) return "";
  const after = words.slice(hello[0].length), name = after.trim();
  return NAMES.test(after) && (!name || isSigned(name)) ? name : null;
};
const tellsDeposit = (said) => DEPOSIT.test(said) && RECEIVED.test(said);
// "LG Nein": what stands behind a sign-off is also read on its own, for the words that count only as a whole
const unsigned = (said) => said.replace(SIGN_OFF, "").replace(/^[^\p{L}\p{N}]+/u, "");
// A known word that takes something back is never a signature or the name on a sign-off line
const takesBack = (said) =>
  [said, unsigned(said)].some(
    (words) =>
      tellsDeposit(words) ||
      [CANCELS, CANNOT, RETRACTS, REFERS, SINCE, PAID, UNSAYS, DENIES, ELSEWHERE, ...Object.values(TOPIC), ...SOME_ANIMAL].some((known) => known.test(words)),
  );
// Words of an answer, a withdrawal, money, a paper or a date. A line that holds one is more than a name.
// "frei" and "free" are left out: they stand in names ("Frei Hausverwaltung"), and "noch frei" has "noch".
const KNOWN = new RegExp(
  `(?<!\\p{L})(?:ja|yes|nein|no|noch|still|verfügbar|available|unavailable|vergeben|vermietet|verkauft|ausverkauft|reserviert|reserved|storniert|taken|rented|let|agreed|sold|closed|over|vorbei|schluss|weg|gone|spät|late|leider|sorry|` +
    "erlaubt|allowed|verboten|möbliert|furnished|heizung|heating|stock|etage|og|floor|erdgeschoss|baujahr|besichtigung|viewing|" +
    "kaution|deposit|miete|rent|geld|money|pay|zahlen|zahlung|payment|überweisen|überweisung|transfer|provision|commission|ausweis\\p{L}*|passport|schufa|western union|iban|bank|euro|eur|zuerst|first|vorab|" +
    "heute|morgen|gestern|today|tomorrow|yesterday|woche|week|uhr|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday|" +
    `${MONTH})(?!\\p{L})`,
  "u",
);
// A line of a signature is a plain name of at most three capitalised words, a phone number or an address
const isCompany = (words) => COMPANY.test(words) && TITLE.test(words) && !/\d/.test(words) && words.match(/(?<![\p{L}.'-])\p{Lu}[\p{L}.'-]*/gu).length <= 3;
const isSigned = (words) => {
  if (words.length > LONGEST || !(PHONE.test(words) || ADDRESS.some((a) => a.test(words)) || NAME.test(words) || isCompany(words))) return false;
  const said = plain(words);
  return !KNOWN.test(said) && !DOUBT.test(said) && !claim(words) && !takesBack(said) && !demands(words);
};
const isName = (words) => NAME.test(words) && !ADDRESS.some((a) => a.test(words)) && !(COMPANY.test(words) && TITLE.test(words));

/** Every part of the text: the ones read for one of the facts, and the ones left over. */
function readParts(text, facts) {
  let greeted = false;
  const items = [], parts = partsOf(text);
  const since = new Set(); // sentences whose "unfortunately" stands alone before a comma
  const polite = []; // "No pets, sorry": such words belong to the part next to them
  let begun = false; // anything but a greeting stood before
  let sign = null; // the sign-off and what follows it: { parts, lines, names, street }
  const signature = []; // the names a greeting calls, and at the end the lines under the sign-off
  const tail = (part, words) => ({ start: part.end - words.length, end: part.end });
  // A sign-off stands outside only at the very end: with anything else behind it, it was not read
  const unsign = () => {
    for (const line of sign?.parts ?? []) items.push({ ...line, signed: true });
    sign = null;
  };
  for (let i = 0; i < parts.length; i++) {
    let part = parts[i];
    // "Ja, noch frei": the yes belongs to the statement behind its comma, if both say the same
    const next = parts[i + 1];
    const bare = BARE.test(plain(part.words)) && next?.sentence === part.sentence ? plain(part.words) : null;
    const found = part.asks ? [] : claimsOf(bare ? next : part);
    if (bare && found.length === 1) {
      const { fact, value } = found[0].claim;
      const yes = bare === "ja" || bare === "yes";
      const agrees = fact === "pets" ? petsReply(`${bare}, ${found[0].claim.said}`) !== undefined : ["genuine", "heating", "furnished"].includes(fact) && value === (yes ? "yes" : "no");
      if (agrees || ["genuine", "heating", "furnished", "pets"].includes(fact)) {
        unsign();
        begun = true;
        // "Nein, noch frei" says two things: neither is read
        items.push(...(agrees ? [{ ...found[0], start: part.start, words: text.slice(part.start, found[0].end) }] : [part, next]));
        i++;
        continue;
      }
    }
    if (!bare && found.length) {
      unsign();
      begun = true;
      items.push(...found);
      continue;
    }
    const said = plain(part.words.slice(0, LONGEST));
    const signOff = SIGN_OFF.exec(said);
    const rest = signOff && said.slice(signOff[0].length);
    // what stands behind the sign-off on its own line: "LG Anna", "Viele Grüße aus Berlin"
    let after = "";
    if (rest && part.words.length <= LONGEST) {
      let at = 0;
      while (plain(part.words.slice(0, at)).length < signOff[0].length) at++;
      after = part.words.slice(at).replace(/^[\s:–—-]+/, "");
      if (/^wishes$/i.test(after)) after = "";
    }
    const town = /^aus (?=\p{L}+$)/u.exec(after);
    if (part.words.length <= LONGEST && (SENT_FROM.test(said) || (signOff && (!after || isSigned(after.slice(town?.[0].length ?? 0)))))) {
      sign ??= { parts: [], lines: [], names: 0, street: false };
      // "LG Anna" is the one name already. "aus Berlin" and "Best Wishes" name nobody
      if (after && !town) sign.names = 1;
      if (after) sign.lines.push(tail(part, after));
      sign.parts.push(part);
      begun = greeted = true;
    } else if (sign && isSigned(part.words) && (!isName(part.words) || sign.names < 1 || sign.street)) {
      // one name, and a town under its street: a second bare line may say anything
      if (isName(part.words)) {
        sign.names++;
        sign.street = false;
      } else sign.street = ADDRESS.some((a) => a.test(part.words));
      sign.parts.push(part);
      sign.lines.push(part);
    } else if (!said.replace(POLITE, "").trim()) {
      if (SINCE.test(said)) since.add(part.sentence);
      polite.push(part);
    } else {
      const name = !begun && part.words.length <= LONGEST ? greetingName(part.words, said) : null;
      if (name !== null) {
        greeted = true;
        if (name) signature.push(tail(part, name));
        continue;
      }
      unsign();
      begun = true;
      items.push(part);
    }
  }
  for (const line of sign?.lines ?? []) signature.push(line);
  // What the parts left over take back. A long paste has many parts, so each is looked at once: what stood
  // before is kept in running values and never searched for again.
  const lost = new Set();
  const stillFree = items.some((item) => item.claim?.fact === "genuine" && item.claim.value === "yes");
  const petValues = new Set(items.filter((item) => item.claim?.fact === "pets").map((item) => item.claim.value));
  let before = null; // the last answer so far
  let previous = null; // the last answer of an earlier sentence than that one
  let between = 0; // the lines of a sign-off since that answer, in later sentences
  items.forEach((item) => {
    if (item.claim) {
      if (before && before.sentence < item.sentence) previous = before;
      before = item;
      between = 0;
      return;
    }
    const said = unsigned(plain(item.words.slice(0, LONGEST)));
    const earlier = before?.sentence < item.sentence ? before : previous;
    const deposit = tellsDeposit(said) && !demands(item.words);
    if (stillFree && (ELSEWHERE.test(said) || PAID.test(said) || deposit)) lost.add("genuine");
    // "Jemand anderes hat sie bekommen" after "vergeben" says the same again
    const again = ELSEWHERE.test(said) && earlier?.claim.value === "no";
    const cancels = CANCELS.test(said) || CANNOT.test(said);
    if (cancels) lost.add("viewings");
    // the statement before it, in its own sentence or the one before
    const takes = cancels || SINCE.test(said) || since.has(item.sentence) || REFERS.test(said) || RETRACTS.test(said) || UNSAYS.test(said) || DENIES.test(said) || (LIMITS.test(said) && before?.sentence === item.sentence);
    // the lines of a sign-off between the two are no sentences of their own: "Viele Grüße" before "Scherz"
    if (takes && before && item.sentence - before.sentence - between <= 1) lost.add(before.claim.fact);
    if (item.signed && item.sentence > before?.sentence) between++;
    if (again || (item.asks && !DOUBT.test(said))) return;
    for (const [fact, topic] of Object.entries(TOPIC)) if (topic.test(said)) lost.add(fact);
    if (DOUBT.test(said) && SOME_ANIMAL.some((named) => named.test(said))) lost.add("pets");
    for (const value of petValues) if (namesPets(said, value)) lost.add("pets");
  });
  // One question, one value: two that differ answer nothing
  const read = [];
  for (const fact of facts) {
    const mine = items.filter((item) => item.claim?.fact === fact);
    if (!mine.length || lost.has(fact)) continue;
    const values = [...new Set(mine.map((item) => item.claim.value))];
    const value = fact === "pets" ? petsReply(mine.map((item) => item.claim.said).join(", ")) : values.length === 1 ? values[0] : undefined;
    if (value !== undefined) read.push({ fact, value, mine });
  }
  read.sort((a, b) => a.mine[0].start - b.mine[0].start);
  const used = new Set(read.flatMap((r) => r.mine));
  // A "sorry" goes with the part of its sentence; alone it is one more part that was not read
  const last = new Map(); // sentence -> its last part that starts before the word
  const inOrder = items.slice();
  let next = 0;
  for (const word of polite) {
    for (; next < inOrder.length && inOrder[next].start < word.start; next++) last.set(inOrder[next].sentence, inOrder[next]);
    const host = last.get(word.sentence) ?? (inOrder[next]?.sentence === word.sentence ? inOrder[next] : undefined);
    if (!host) {
      const alone = { ...word };
      items.push(alone);
      last.set(word.sentence, alone);
    } else if (host.start < word.start) host.end = Math.max(host.end, word.end);
    else host.start = word.start;
  }
  items.sort((a, b) => a.start - b.start);
  const span = ({ start, end }) => ({ start, end, words: text.slice(start, end) });
  const unread = items.filter((item) => !used.has(item)).map(span);
  return {
    read: read.map(({ fact, value, mine }) => ({ fact, value, spans: mine.map(span) })),
    unread,
    signature: signature.map(span),
    sure: read.length > 0 && !unread.length,
    greeted,
  };
}

/**
 * What a reply answers among the open questions of a flat, with the words of each answer for marking them, what was
 * left unread, the signature lines that are not counted, and the money and ID warnings. With one open question a whole bare answer is read as read_reply does.
 */
export function read_many(text, { flat, facts, date, company }) {
  const all = String(text ?? ""), quote = all.trim();
  const { signs, ask } = checkListing({ text: "", replies: [quote], company }); // BH-035: both tiers
  const one = facts.length === 1 && quote.length <= LONGEST ? read_reply(quote, { flat, fact: facts[0], date, company }).settle : null;
  if (one) {
    const start = all.indexOf(quote);
    return { read: [{ fact: one.fact, value: one.value, spans: [{ start, end: start + quote.length, words: quote }] }], unread: [], signature: [], sure: true, signs, ask };
  }
  const { read, unread, signature, sure } = readParts(all, [...new Set(facts)]);
  return { read, unread, signature, sure, signs, ask };
}

// ------------------------------------------------------------------ what a pasted text is
const CODE = /(?<![\w-])FW-[A-Z0-9]{4}(?![\w-])/gi;
// What a listing names. A reply rarely names two of these, and never three.
const LISTING = [
  /\d ?(?:m²|m2\b|qm\b|sqm\b)|wohnfläche|size:/i,
  /\d[- ](?:zimmer|rooms?\b)|zimmer:|rooms:/i,
  /kaltmiete|warmmiete|cold rent|warm rent|\d ?(?:€|eur\b|euro\b) ?(?:kalt|warm)/i,
  /zur miete|for rent|to let|nachmieter|kleinanzeige|^(?:etage|floor|objekt|baujahr|kaution|nebenkosten)\s*:/im,
];
// A short listing names few marks. With one of these words and no greeting it is never taken for a reply.
const LISTING_WORD = /(?:wohnung|flat) in(?!\p{L})|apartment|zur miete|for rent|to let|m²|(?<!\p{L})(?:m2|qm|sqm|zimmer|rooms|warm|kalt)(?!\p{L})/iu;
// "Helle Wohnung", "Nice flat": a part that describes a flat, not a sentence about it
const DESCRIBES = /^(?:(?!(?:die|der|das|the|meine|my|unsere|our|eine?|a) )\p{L}+ ){1,3}(?:\p{L}*wohnung|apartment|flat|altbau)$/u;
// Advert words. With one of them and no greeting nothing is clearly a reply.
const ADVERT = /(?<!\p{L})(?:\p{L}*gelegen|lage|ab sofort|nichtraucher)(?!\p{L})/iu;
// A bare descriptor, as a list in an advert has it. Only such fragments and no greeting is not clearly a reply.
const BARE_MARK = whole("(?:un|teil|voll)?möbliert", "(?:un)?furnished", "(?:im )?(?:erdgeschoss|eg)", "\\d{1,2}\\. ?(?:og|obergeschoss|stock|etage)", "(?:keine|no) (?:haustiere|pets)");
const ASKING = /^(?:how|what|when|where|which|who|why|is|are|can|could|does|do|will|would|should|tell|show|wie|was|wann|wo|welche[rs]?|wer|warum|ist|sind|kann|darf|läuft|liegt|gibt|muss|zeig|zeige|sag)(?![\p{L}])/u;
const OWN_VOICE = /(?<![\p{L}])(?:i|my|ich|mein[e]?)(?![\p{L}])/u;

/** The text stands, line by line and sentence by sentence, in the listing. */
function copied(text, listing) {
  const page = plain(listing ?? "");
  if (!page || plain(text).length < 12) return false;
  return partsOf(text).every((part) => page.includes(plain(part.words)));
}

/** "reply" only when the reading is sure; "listing", "question", "code", or "unclear": then the page asks one short question. */
export function what_is(text, { facts = [], listing } = {}) {
  const quote = String(text ?? "").trim();
  if (!quote) return "unclear";
  const oneLine = !quote.includes("\n");
  // a card code, unless a demand stands beside it: then the page must not just open the card
  if (oneLine && quote.length <= 60 && !quote.includes("?") && quote.match(CODE)?.length === 1 && !demands(quote)) return "code";
  if (copied(quote, listing)) return "listing";
  const asks = quote.endsWith("?");
  const { read, unread, sure, greeted } = readParts(quote, facts.length ? [...new Set(facts)] : READABLE);
  const marks = LISTING.filter((mark) => mark.test(quote)).length;
  if (!(oneLine && asks) && (marks >= 3 || (marks === 2 && !greeted))) return "listing";
  const described = unread.some((u) => u.words.length <= LONGEST && (LISTING_WORD.test(u.words) || DESCRIBES.test(plain(u.words))));
  const snippet = !greeted && (LISTING_WORD.test(quote) || ADVERT.test(quote) || unread.length > 0 || partsOf(quote).every((part) => BARE_MARK.test(plain(part.words))));
  // something was read: a reply only when the whole text is accounted for, and no advert
  if (read.length) return sure && !described && !snippet ? "reply" : "unclear";
  const said = plain(quote.slice(0, LONGEST));
  // "Do I have to pay 500 € before the viewing?" is the visitor's question, "Can you pay first?" may be an owner's demand
  if (!greeted && (asks || ASKING.test(said))) return demands(quote) && !OWN_VOICE.test(said) ? "unclear" : "question";
  return facts.length === 1 && oneLine && read_reply(quote, { fact: facts[0] }).settle ? "reply" : "unclear";
}
