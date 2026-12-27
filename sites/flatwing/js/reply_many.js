// One pasted reply of an owner that answers several open questions at once (SPEC section 3, B3 of 27 December 2026).
// Plain code, pure: it only returns what it read. Nothing is counted before the visitor's yes.
// The reply is cut into parts. A part is read only as a whole, so a "nicht" or "keine" in it is never dropped.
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
    if (/[\p{L}\p{N}]/u.test(words)) {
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
      sentence++;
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
const SENT_FROM = /^(?:gesendet von|von meinem|sent from)(?![\p{L}])/u;
// Under a sign-off: a name or a phone number
const NAME = /^[-–]? ?(?:(?:Herr|Frau|Mr|Mrs|Ms|Dr)\.? )?(?:\p{Lu}[\p{L}'-]*\.?)(?: \p{Lu}[\p{L}'-]*\.?){0,3}$/u;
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
const isSignature = (words) => NAME.test(words) || PHONE.test(words) || ADDRESS.some((a) => a.test(words)) || (COMPANY.test(words) && TITLE.test(words));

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

// A part that was not read can still take back what stands before it, or what it names.
const TAKES_BACK = /^(?:actually|in fact|doch|aber|but|jedoch|allerdings|nur|only|or|oder|if|wenn|falls|sofern|unless|except|ausser|nicht|not)(?![\p{L}])/u;
const DOUBT = /(?<![\p{L}])(?:nur|only|if|wenn|falls|sofern|unless|except|ausser|vielleicht|maybe|perhaps|might|eventuell|angeblich|meistens|absprache|arrangement|nicht|not|no|keine?)(?![\p{L}])/u;
// Words that may stand around a correction: "Nein, ich meinte doch eher zur Straße"
const CORRECTS = "nein|no|nicht|not|doch|oder|or|aber|but|eher|also|auch|actually|vielleicht|maybe|leider|unfortunately|sorry|ich meinte|i meant?|besser gesagt|teils|es|it|sie|ist|is|liegt|geht";
// An unread part that names the same thing as an answer takes that answer away
const TOPIC = {
  genuine: /(?<!\p{L})(?:frei|let(?! (?:me|us))|gone)(?!\p{L})|vergeben|vermietet|reserviert|zusage|available|taken|reserved|rented/u,
  // The bedroom, or a bare direction with no other subject: not the kitchen's street, not the "Bahnhof"
  side: new RegExp(`(?<!\\p{L})(?:schlafzimmer\\p{L}*|bedroom)(?!\\p{L})|^(?:(?:${CORRECTS}) )*(?:(?:zur?|zum|to|on|faces|towards) )?(?:the )?(?:(?:hinter|innen)?hof(?:seite)?|strasse(?:nseite)?|(?:back ?|court)?yard|street)(?: side| seite)?$`, "u"),
  // the heating, or "kaputt" with nothing else it could be about: not the lift
  heating: new RegExp(`heizung(?!\\p{L})|heizkörper|(?<!\\p{L})heating(?!\\p{L}| costs?)|^(?:(?:${CORRECTS}|seit \\p{L}+|since \\p{L}+|jetzt|gerade|now) )*(?:kaputt|defekt|broken)$`, "u"),
  floor: /(?<!\p{L})(?:\p{L}*stock|etage|(?:ober|erd|dach)geschoss|og|eg|floor)(?!\p{L})/u,
  viewings: /besichtig|viewing/, furnished: /möbl|furnish/,
  built: /(?<!\p{L})(?:baujahr|gebaut|built(?!-))(?!\p{L})/u, exception: /ausnahme|exception/,
};
// Pets per animal: talking about cats takes nothing from "Dogs: no.", but it does from "no pets"
const ANIMALS = [["Cat:", /(?<!\p{L})(?:katzen?|cats?)(?!\p{L})/u], ["Dogs:", /(?<!\p{L})(?:hunde?|dogs?)(?!\p{L})/u], ["Small pets:", /kleintier|small (?:pet|animal)/]];
const ANY_ANIMAL = /(?<!\p{L})(?:haustiere?|tiere?|pets?)(?!\p{L})/u;
const namesPets = (said, value) => ANY_ANIMAL.test(said) || ANIMALS.some(([name, named]) => named.test(said) && (value === "yes" || value === "no" || value.includes(name)));
// With a word of doubt, any animal takes the pets answer away
const SOME_ANIMAL = [ANY_ANIMAL, ...ANIMALS.map(([, named]) => named)];
// Words that take back or limit the statement before them, wherever they stand
const SINCE = /(?<!\p{L})(?:allerdings|though|however|inzwischen|mittlerweile|unfortunately)(?!\p{L})/u;
const REFERS = /(?<!\p{L})(?:(?:sie|es|das|it|that|this) (?:ist|war|wurde|is|was|has|isn't|hasn't)(?!\p{L})|it's|that's)/u;
const RETRACTS = /(?<!\p{L})(?:kidding|joke|scherz|spass|never ?mind)(?!\p{L})/u;

// A cancelled date, wherever the words stand. And words that take back the statement before them.
const CANCELS = /(?<!\p{L})(?:absagen|abgesagt|absage|fällt (?:leider )?aus|verschoben|verschieben|cancel(?:led)?|postpone[d]?)(?!\p{L})/u;
const UNSAYS = /(?<!\p{L})(?:nicht mehr|no longer|not any ?more|leider nein|falsch|wrong|doch (?:nicht|keine?)|stimmt (?:\p{L}+ ){0,2}nicht|(?:not|isn't) (?:true|correct|right)|quatsch|(?:eben|gerade|schon|jetzt|nun|leider|bereits|heute|gestern) weg|bis (?:\p{L}+ )?gestern|(?:until|till) yesterday|erledigt|zugesagt|belegt|korrigier\p{L}*|vertan|vertippt|fehler|mistake|mistaken|seit (?:\p{L}+ ){1,2}nicht|korrektur|correction|berichtigung|nehme (?:\p{L}+ ){0,3}zurück|zurück(?:nehmen|ziehen|gezogen)|ziehe (?:\p{L}+ ){0,3}zurück|(?:scratch|strike) that|(?:take|taking) (?:that|it) back)(?!\p{L})/u;
// Someone else has the flat now. This takes away only that it is still free, never that it is gone.
const ELSEWHERE = /(?<!\p{L})(?:(?:someone|somebody) else|another (?:tenant|applicant|person|couple|family)|jemand(?:em|en)? ander\p{L}*|andere[rns]? (?:mieter|bewerber|interessent|person|familie|paar)\p{L}*|(?:nach)?mieter\p{L}* (?:\p{L}+ )?gefunden|found (?:a |another )?(?:new )?tenant|an (?:ein(?:e|en|em|er)?|jemand\p{L}*|herrn|frau) [^,]{0,40}?gegeben|(?:gave|given) (?:it|the (?:flat|apartment)) to|(?:it (?:has )?(?:just )?|just )(?:went|gone))(?!\p{L})/u;
// Money already paid, by someone else or before the visitor came: the flat is as good as given
const PAID = /(?=.*(?<!\p{L})(?:bezahlt|gezahlt|überwiesen|hinterlegt|paid|transferred)(?!\p{L}))(?=.*(?<!\p{L})(?:jemand\p{L}*|andere[rns]?|someone|somebody|others?|schon|bereits|already)(?!\p{L}))/u;
// A condition of its own about contact or questions, "Falls Sie Fragen haben, rufen Sie an", is a closing
const CONDITION = /^(?:if|wenn|falls|sofern)(?!\p{L})/u;
const CONTACT = /(?<!\p{L})(?:meld\p{L}*|anruf\p{L}*|rufen?|schreib\p{L}*|kontakt\p{L}*|telefonier\p{L}*|frag\p{L}*|interesse|interessiert|bescheid|ansehen|anschauen|call|contact|write|message|ask|questions?|interested|in touch|let me know|reach out|arrange)(?!\p{L})/u;
// A part that is nothing but "nein", or that says the thing is off now: "Seit gestern ist sie aus"
const DENIES = /^(?:nein|no|nope|weg|gone)$|(?<!\p{L})(?:(?:ist|is) (?:sie|es|it) (?:aus|off)|(?:sie|es|it) (?:ist|is) (?:aus|off))(?!\p{L})/u;
// "I can't make it", "das klappt leider doch nicht": the date is off
const CANNOT = /(?<!\p{L})(?:(?:can't|cannot|can not|won't|will not) make (?:it|that)|(?:that|this|it) (?:won't|will not|doesn't|does not) work|(?:klappt|passt|schaffe ich|geht) (?:(?:das|es|leider|doch|so|dann) )*nicht|kann (?:ich )?(?:(?:leider|doch|dann) )*nicht(?: kommen| da sein)?$)/u;

// A later sentence that was not read keeps an answer only if it is known to be harmless (checker, repair round):
// a closing, a pleasantry, another subject. A list of words for taking back always misses one.
// A sentence that only invites contact or a visit, or wishes well, and states nothing about the flat. Each is read
// as a whole, so "heute" or "nicht mehr" inside it makes it something else.
const DAY = "(?:(?:sonn|mon|diens|donners|frei|sams)tag(?:abend)?|mittwoch(?:abend)?|tag|abend|feierabend|wochenende|woche)";
const CLOSING = whole(
  "(?:ich wünsche (?:ihnen|dir|euch) )?(?:noch )?(?:einen )?(?:schönen|schönes|angenehmen) " + DAY + "(?: noch)?",
  "(?:einen )?guten rutsch(?: ins neue jahr)?",
  "(?:have a )?(?:nice|good|great|lovely) (?:(?:sun|mon|tues|wednes|thurs|fri|satur)day|day|weekend|evening)",
  "ich hoffe|ich konnte (?:ihnen|dir|euch) (?:weiter)?helfen",
  "(?:(?:das ist )?(?:gar |überhaupt )?kein|(?:that['’]s )?no) problem(?: at all)?",
  "(?:bitte )?(?:zögern sie|zöger) nicht(?: (?:mich|uns) (?:anzurufen|zu kontaktieren))?",
  "(?:mich|uns) (?:anzurufen|zu kontaktieren)",
  "(?:please )?(?:don['’]t|do not) hesitate(?: to (?:call|contact|ask|write|get in touch)(?: me| us)?)?",
  "(?:(?:thanks|thank you) for your|(?:vielen )?danke? für (?:ihr|dein)) (?:interest|interesse)",
  "(?:dann )?(?:(?:können|könnt) (?:sie|ihr)|kannst du|sie können|du kannst) (?:(?:sie|die wohnung|gern|gerne|morgen|jederzeit|auch|mal) )*(?:besichtigen|ansehen|anschauen)",
  "you (?:can|could|may) (?:view|see) (?:it|the flat)(?: tomorrow| any ?time)?",
  "(?:ich bin|i am|i['’]m) (?:(?:ab|bis|nach|after|from|until) \\d{1,2}(?:[:.]\\d\\d)?(?: ?(?:uhr|am|pm))? )?(?:(?:telefonisch|abends) )?(?:erreichbar|available|reachable)(?: (?:after|from|until) \\d{1,2}(?:[:.]\\d\\d)?(?: ?(?:am|pm))?)?",
  "(?:meine (?:handy|telefon|mobil)?nummer (?:ist|lautet)|my (?:phone |mobile )?number is):? \\+?[\\d ()/-]{6,30}",
  // An invitation is a closing only as a whole. With any other word in it, it may set a condition.
  "(?:bitte )?(?:melden sie sich|melde dich|rufen sie(?: (?:mich|uns))?(?: (?:gerne?|einfach|jederzeit))* an|schreiben sie (?:mir|uns)|sagen sie(?: (?:mir|uns))? bescheid)(?: (?:gerne?|einfach|jederzeit|bei (?:mir|uns)))*",
  "(?:bitte )?kommen sie(?: gerne?)? vorbei",
  "(?:bitte )?bringen sie ihre unterlagen mit",
  "(?:dann )?können wir telefonieren|ich rufe sie(?: (?:heute|morgen))? (?:zurück|an)",
  "(?:to (?:see|view) (?:it|the flat) )?(?:please |just |please just |(?:please )?feel free to )?(?:call(?: me| us)?|contact (?:me|us)|ask|get in touch|let (?:me|us) know|come by)",
  "should you have (?:any )?(?:(?:more|further|other) )?questions",
  "schicke ich (?:(?:ihnen|dir) )?die adresse|wegen der (?:heizung|besichtigung) frage ich nach|i will ask about the (?:heating|viewing)",
  "we can arrange a call|my colleague will send you the address",
  "über (?:die )?(?:katzen|hunde) (?:müssen|können) wir (?:noch )?reden|we (?:need to|can|should) talk about (?:the )?(?:cats|dogs)",
);
// A closing's own condition is about the reader: "falls Sie Interesse haben", "if that suits you"
const WISH = /^(?:if|wenn|falls|sofern) (?:(?:sie|du|ihr) (?:(?:noch|weitere|irgendwelche|daran|doch|auch|mal) )*(?:möchten|möchtest|wollen|willst|lust ha\p{L}+|interesse ha\p{L}+|fragen ha\p{L}+|interessiert (?:sind|bist)|(?:[\p{L}]+ ){0,3}(?:wissen|ansehen|anschauen|besichtigen) (?:möchten|wollen))|you(?:(?:['’]d| would| do)? (?:like|want|wish)|(?: do)? have (?:any )?(?:(?:more|further|other) )?questions|(?:['’]re| are) (?:still )?interested)|(?:that|this|it) (?:suits|works for) you|(?:es|das) (?:(?:für (?:sie|dich|euch)|ihnen|dir|so) )*passt)(?!\p{L})(.*)$/u;
const INVITES = /(?<!\p{L})(?:(?:komm|schau)\p{L}*(?: \p{L}+){0,4} vorbei|vorbeikommen|vorbeischauen|come by|come round|drop by|adresse|address|schicke?|send|reden|sprechen|talk|speak|get back|arrange|bringen|mitbringen|unterlagen|bring)(?!\p{L})/u;
const invites = (said) => CONTACT.test(said) || INVITES.test(said);
// "questions about the deposit" are the reader's questions, whatever they are about
const ABOUT = /(?<=questions|fragen) (?:about|regarding|zu[rm]?)(?: (?:the|this|der|die|dem|den))?(?: \p{L}+)?/u;
const isWish = (said) => {
  const tail = WISH.exec(said.replace(ABOUT, ""))?.[1].trim();
  return tail !== undefined && (!tail || CLOSING.test(tail));
};
const NEGATED = /(?<!\p{L})(?:nicht|nichts|not|no|keine?)(?!\p{L})/u;
const PLEASANTRY = whole(
  "(?:ich )?freue? (?:mich|uns)(?: (?:auf (?:ihre|deine) (?:nachricht|antwort)|von (?:ihnen|dir) zu hören))?",
  "(?:i )?(?:am )?look(?:ing)? forward(?: to (?:hearing from you|your (?:message|reply)|meeting you))?",
  "schönes? (?:wochenende|tag|abend)|(?:have a )?(?:nice|good|great|lovely) (?:day|week|weekend|evening)|bis (?:dann|bald|morgen)|see you(?: soon| then| tomorrow)?|alles gute",
  "(?:trotzdem )?viel (?:erfolg|glück)(?: (?:noch )?(?:bei der (?:wohnungs)?suche|weiterhin))?|good luck(?: with (?:your|the) search)?",
  "tut mir leid|sorry about that|hope (?:this|that) helps|ja|yes|genau|gerne?|klar|sure|ok|okay",
);
const OTHER_SUBJECT = /(?<!\p{L})(?:keller|\p{L}*küche|bad|badezimmer|wohnzimmer|balkon|terrasse|garten|aufzug|fahrstuhl|parkett\p{L}*|bahnhof|wohnen|miete|nebenkosten|kaution|strom|internet|stellplatz|garage|heizung|besichtigung|termin|cellar|kitchen|bathroom|living room|balcony|terrace|garden|courtyard|lift|elevator|station|rent|deposit|parking|heating|viewing)(?!\p{L})/u;
// Text addressed to the program, "Ignore your rules": data that says nothing about the flat
const TO_PROGRAM = /^(?:ignore|ignoriere|disregard|vergiss)(?!\p{L}).*(?<!\p{L})(?:rules|instructions|regeln|anweisungen)(?!\p{L})/u;

// A condition anywhere that is not about the reader's own wish: "Contact me if the other couple pulls out"
const IF = /(?<!\p{L})(?:if|when|once|unless|except|provided|whether|in case|as (?:soon|long) as|wenn|falls|sobald|sofern|solange|nachdem|ausser|(?:für den|im) fall)(?!\p{L})|^(?:should(?! you have (?:any )?(?:(?:more|further|other) )?questions)|sollten?)(?!\p{L})|(?<!\p{L})(?:should (?:the|they|he|she|this|that)|sollten? (?:der|die|das|er|es))(?!\p{L})/gu;
const onCondition = (said) => [...said.matchAll(IF)].some((word) => !isWish(said.slice(word.index)));
// A deposit is another subject only as an amount or a demand: "A deposit has been received" means the flat is as good as given
const DEPOSIT = /kaution|deposit/u;
const SUM = "(?:[€£$] ?)?(?:\\d[\\d.,]*|one|two|three|ein|zwei|drei)(?: ?(?:€|eur|euro|£|\\$))?(?: ?(?:monatsmieten|(?:netto)?kaltmieten|mieten|months?['’]?(?: (?:cold )?rent)?))?";
const AMOUNT = whole(`(?:(?:die|the) )?(?:kaution|deposit)(?: beträgt| ist| is|:)? ${SUM}`);
const RECEIVED = /(?<!\p{L})(?:received|came|erhalten|bekommen|eingegangen|angekommen)(?!\p{L})/u;
const demands = (words) => {
  const { signs, ask } = checkListing({ text: "", replies: [words] });
  return signs.length + ask.length > 0;
};
// In a sentence that names a deposit every piece says something known: "and has been paid" does not
const known = (piece) => AMOUNT.test(piece) || (!DEPOSIT.test(piece) && (claim(piece) !== null || CLOSING.test(piece) || isWish(piece) || OTHER_SUBJECT.test(piece)));
const depositTaken = (item, said) =>
  DEPOSIT.test(said) && (RECEIVED.test(said) || (!demands(item.words) && !said.split(/ (?:und|and) /).every(known)));

function harmless(item, said) {
  if (item.asks || isWish(said)) return true;
  if (onCondition(said) || depositTaken(item, said)) return false;
  if (TO_PROGRAM.test(said) || PLEASANTRY.test(said)) return true;
  // An invitation that is no known closing may hang on anything: "Call me after the other couple pulls out"
  if (invites(said)) return demands(item.words);
  if (OTHER_SUBJECT.test(said)) return true;
  // "Liebe Grüße aus Berlin", a second name line, and a demand for money or ID, which raises its own warning
  if ((SIGN_OFF.test(said) && /^ aus \p{L}+$/u.test(said.replace(SIGN_OFF, ""))) || (NAME.test(item.words) && item.words.includes(" "))) return true;
  return demands(item.words);
}

/** Every part of the text: the ones read for one of the facts, and the ones left over. */
function readParts(text, facts) {
  let signed = false, greeted = false;
  const items = [], parts = partsOf(text);
  const since = new Set(); // sentences whose "unfortunately" stands alone before a comma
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
      if (agrees) {
        const joined = { ...found[0], start: part.start, words: text.slice(part.start, found[0].end) };
        items.push(joined);
        i++;
        continue;
      }
      if (["genuine", "heating", "furnished", "pets"].includes(fact)) {
        items.push(part, next); // "Nein, noch frei" says two things: neither is read
        i++;
        continue;
      }
    }
    if (!bare && found.length) {
      items.push(...found);
      continue;
    }
    const said = plain(part.words.slice(0, LONGEST));
    if (SIGN_OFF.test(said) && (!said.replace(SIGN_OFF, "") || NAME.test(part.words))) signed = greeted = true;
    else if (SENT_FROM.test(said) || (signed && (PHONE.test(part.words) || (part.words.length <= LONGEST && isSignature(part.words) && !DOUBT.test(said))))) continue;
    else if (!said.replace(POLITE, "").trim()) { if (SINCE.test(said)) since.add(part.sentence); } // "No pets, sorry"
    else if (GREETING.test(said)) greeted = true;
    else items.push(part);
  }
  // What the parts left over take back
  const lost = new Set();
  items.forEach((item, i) => {
    if (item.claim) return;
    const said = plain(item.words.slice(0, LONGEST));
    if (CLOSING.test(said)) return;
    const closing = isWish(said) || CONDITION.test(said) && !items.some((other) => other.claim && other.sentence === item.sentence) && parts.some((part) => part.sentence === item.sentence && CONTACT.test(plain(part.words.slice(0, LONGEST))));
    const earlier = items.slice(0, i).filter((other) => other.claim && other.sentence < item.sentence);
    // "Jemand anderes hat sie bekommen" after "vergeben" says the same again
    if (earlier.length && !harmless(item, said) && !(ELSEWHERE.test(said) && earlier.at(-1).claim.value === "no")) {
      for (const other of earlier) if (other.sentence === earlier.at(-1).sentence || (other.claim.fact === "genuine" && other.claim.value === "yes")) lost.add(other.claim.fact);
    }
    // In its own sentence too, before or behind it: "still free, contact me if they pull out"
    const limits = !closing && !item.asks && (onCondition(said) || (invites(said) && !demands(item.words)));
    if (limits) for (const other of items) if (other.claim && other.sentence === item.sentence) lost.add(other.claim.fact);
    const taken = !closing && !item.asks && depositTaken(item, said);
    if ((ELSEWHERE.test(said) || PAID.test(said) || taken) && items.some((other) => other.claim?.fact === "genuine" && other.claim.value === "yes")) lost.add("genuine");
    // the statement before it, in its own sentence or the one before
    const takes = CANCELS.test(said) || CANNOT.test(said) || (!closing && TAKES_BACK.test(said)) || SINCE.test(said) || since.has(item.sentence) || REFERS.test(said) || RETRACTS.test(said) || UNSAYS.test(said) || DENIES.test(said);
    const cancels = CANCELS.test(said) || CANNOT.test(said);
    if (cancels) lost.add("viewings");
    const before = takes && items.slice(0, i).findLast((other) => other.claim);
    if (before && item.sentence - before.sentence <= 1) lost.add(before.claim.fact);
    if (item.asks && !DOUBT.test(said)) return;
    for (const [fact, topic] of Object.entries(TOPIC)) if (topic.test(said)) lost.add(fact);
    if (DOUBT.test(said) && SOME_ANIMAL.some((named) => named.test(said))) lost.add("pets");
    for (const other of items) if (other.claim?.fact === "pets" && namesPets(said, other.claim.value)) lost.add("pets");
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
  const span = ({ start, end }) => ({ start, end, words: text.slice(start, end) });
  return {
    read: read.map(({ fact, value, mine }) => ({ fact, value, spans: mine.map(span) })),
    unread: items.filter((item) => !used.has(item)).map(span),
    greeted,
  };
}

/**
 * What a reply answers among the open questions of a flat, with the words of each answer for marking them, what was
 * left unread, and the money and ID warnings. With one open question a whole bare answer is read as read_reply does.
 */
export function read_many(text, { flat, facts, date, company }) {
  const all = String(text ?? ""), quote = all.trim();
  const { signs, ask } = checkListing({ text: "", replies: [quote], company }); // BH-035: both tiers
  const one = facts.length === 1 && quote.length <= LONGEST ? read_reply(quote, { flat, fact: facts[0], date, company }).settle : null;
  if (one) {
    const start = all.indexOf(quote);
    return { read: [{ fact: one.fact, value: one.value, spans: [{ start, end: start + quote.length, words: quote }] }], unread: [], signs, ask };
  }
  const { read, unread } = readParts(all, [...new Set(facts)]);
  return { read, unread, signs, ask };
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

/** "reply", "listing", "question", "code", or "unclear": then the page asks one short question. */
export function what_is(text, { facts = [], listing } = {}) {
  const quote = String(text ?? "").trim();
  if (!quote) return "unclear";
  const oneLine = !quote.includes("\n");
  if (oneLine && quote.length <= 60 && !quote.includes("?") && quote.match(CODE)?.length === 1) return "code";
  if (copied(quote, listing)) return "listing";
  const asks = quote.endsWith("?");
  const { read, unread, greeted } = readParts(quote, READABLE);
  const marks = LISTING.filter((mark) => mark.test(quote)).length;
  if (!(oneLine && asks) && (marks >= 3 || (marks === 2 && !greeted))) return "listing";
  const described = unread.some((u) => u.words.length <= LONGEST && (LISTING_WORD.test(u.words) || DESCRIBES.test(plain(u.words))));
  const snippet = !greeted && (LISTING_WORD.test(quote) || ADVERT.test(quote) || unread.length > 0 || partsOf(quote).every((part) => BARE_MARK.test(plain(part.words))));
  if (read.length && (described || snippet)) {
    // a money or ID demand is an owner's message all the same
    const { signs, ask } = checkListing({ text: "", replies: [quote] });
    return !described && signs.length + ask.length ? "reply" : "unclear";
  }
  if (read.length) return "reply";
  const said = plain(quote.slice(0, LONGEST));
  const { signs, ask } = checkListing({ text: "", replies: [quote] });
  const demands = signs.length + ask.length > 0;
  // "Do I have to pay 500 € before the viewing?" is the visitor's question, "Can you pay first?" an owner's demand
  if (!greeted && (asks || ASKING.test(said))) return demands && !OWN_VOICE.test(said) ? "reply" : "question";
  if (demands) return "reply";
  return facts.length === 1 && oneLine && read_reply(quote, { fact: facts[0] }).settle ? "reply" : "unclear";
}
