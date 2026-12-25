// The word groups that fit.js reads a listing with (SPEC.md section 3 "Does the listing fit the house?"). Data only.
// Written the way fit.js folds a text: lower case, ae oe ue ss, straight apostrophes, "n't" as " not".
// An entry is a word or a small pattern. fit.js adds the word borders.

// Asking for money
export const PAY = ["(?:be|ein|an)?zahl(?:e|en|t|bar)", "(?:ge|be|einge|ange)zahlt", "(?:einzu|anzu)zahlen", "ueberweiss?(?:e|en|t)", "ueberwiesen", "hinterleg\\w*", "pay", "pays", "paying", "payable", "paid", "prepay", "transfer", "transferred", "wire", "paypal", "must deposit", "please deposit", "settl(?:e|ing) (?:the|your|my|one|first)"];
export const PAYMENT = ["payments?", "prepayment", "(?:be|an|voraus|teil)?zahlung(?:en)?", "(?:zahlungs|geld)eingang", "ueberweisung(?:en)?", "vorkasse"];
export const GIVE = ["send", "sends", "sende[nt]?", "schick(?:e|en|t)?", "need", "needs", "brauche?n?", "benoetigen?", "ask", "asks", "ask for", "bitten?(?= (?:wir |ich |sie )?um)", "verlang(?:e|en|t)", "forder(?:e|n|t)", "take", "takes", "want", "wants", "require", "requires", "nehmen?", "leave", "collect", "expect", "erwarten?", "haette", "moechten?", "bring", "bringen", "leisten?"];
export const DUE = ["noetig", "notwendig", "erforderlich", "faellig", "due", "needed", "required", "necessary", "muss", "must", "has to", "have to", "muessen", "to be paid", "zu zahlen"];
export const ARRIVED = ["received", "arrived", "cleared", "eingegangen", "erhalten", "eintrifft", "da ist", "da sind", "(?:meinem|unserem|dem|my|our|the) (?:konto|account)", "habe", "have"];
export const DEPOSIT = ["(?:miet)?kaution", "anzahlung", "vorauszahlung", "vorkasse", "pfand", "geld", "bargeld", "money", "deposit", "down payment", "prepayment", "geldbetrag", "geldsumme", "an advance", "(?:small|certain) (?:sum|amount)"];
export const RENT = ["(?:monats|kalt|warm)?mieten?", "monthly rent", "rent", "month'?s", "first month", "months"];
export const FEE = ["(?:service|bearbeitungs|aufwands|reservierungs|besichtigungs|termin|verwaltungs)?(?:gebuehr|pauschale|entgelt)", "(?:un)?kostenbeitrag", "fees?", "charge", "contribution"];
export const COST = ["kostet", "kosten", "costs?", "charge", "charged", "berechnen?", "verlangen?", "nehmen?", "erheben", "faellt", "applies", "kostenpflichtig", "take", "ask", "fee of"];
export const FREE = ["kostenlos\\w*", "kostenfrei\\w*", "gebuehrenfrei", "gratis", "free", "provisionsfrei"];
// A price of the flat, not of a viewing; and a viewing that is only the occasion
export const FLAT_PRICE = ["warm", "kalt", "(?:a|per|pro|im) (?:month|monat)"];
export const OCCASION = ["on", "at", "during", "after", "bei", "beim", "nach"];
export const PER_HEAD = ["per person", "pro person", "each", "per viewing", "pro termin"];
export const REFUND = ["back", "zurueck\\w*", "return\\w*", "refund\\w*", "erstatt\\w*"];

// A copy of the ID
export const ID = ["(?:personal)?ausweis(?:es|e)?", "(?:reise)?pass(?:es)?", "passports?", "persos?", "identity card", "id card", "(?:your|the|an|of|my) ids?", "driving licen[cs]e"];
export const COPY = ["kopien?", "cop(?:y|ies)", "scans?", "fotos?", "photos?", "photographs?", "pictures?", "pics?", "bild(?:er)?", "(?:vorder|rueck)seite", "(?:front|back|both sides)"];
export const ID_COPY = ["(?:personal)?ausweis-?(?:kopien?|scan|foto)", "(?:reise)?pass-?(?:kopie|scan|foto)", "(?:passport|id) (?:cop(?:y|ies)|scan|photo)", "(?:ausweis|pass|passport|id) (?:als|as an?) (?:foto|kopie|scan|bild|photo|copy|picture)"];
export const SEND = ["send", "sends", "senden?", "schick(?:e|en|t)?", "e-?mail", "mail", "mailen", "upload", "hochladen", "whatsapp"];
export const BRING = ["bring", "bringen", "bringt", "mitbringen", "mitzubringen", "mitnehmen", "bereithalten", "bereit", "ready", "vorzeigen", "vorlegen", "vorzulegen"];

// The key
export const KEY = ["\\w*schluessel", "schluesseluebergabe", "keys?"];
export const CARRIER = ["(?:per|mit|mit der|durch|by|via|in the|in an?) (?:post|mail|paket|parcel|package|einschreiben|express|versand)", "(?:kurier|paket|paeckchen)\\w*", "couriers?", "dhl", "ups", "dpd", "gls", "hermes", "tnt", "fedex", "ship", "shipped", "(?:mail|post) (?:you|them|the keys?|your keys?)"];
export const IN_PERSON = ["persoenlich\\w*", "in person", "uebergabe", "wohnungsuebergabe", "handover", "handed over", "hand over", "abholen", "pick up"];
export const GOING_BACK = ["auszug", "mietende", "zurueck\\w*", "return\\w*", "back", "mov(?:e|ing) out", "move-out", "end of the tenancy"];

// Booking and money transfer sites
export const BOOKING = ["booking\\.? ?com", "airbnb", "tripadvisor", "agoda", "vrbo", "expedia", "fewo-direkt"];
export const TRANSFER = ["western union", "moneygram", "bitcoins?", "crypto\\w*", "krypto\\w*", "gift ?cards?", "paysafe\\w*"];
export const VIA = ["ueber", "via", "through", "per", "on", "with", "by", "to", "mit", "bei", "auf", "an", "from"];
export const THERE = ["they", "them", "there(?! (?:is|are))", "dort", "dorthin", "denen", "an die", "(?:the|die|der) plattform", "the platform", "the site"];
export const BILL = ["invoice", "rechnung"];

// The viewing
export const VIEWING = ["\\w*besichtig\\w*", "viewings?", "\\w*fuehrung", "\\w*rundgang", "tours?(?: of)?", "anschauen der wohnung", "(?:show|showing) you around", "look around", "come to see"];
export const SEE = ["zeige[nt]?", "view", "viewed", "visit", "visited", "see", "saw", "seen", "seeing", "inspect", "show", "showing", "look at"];
export const HOME = ["flat", "apartment", "place", "property", "rooms?", "studio", "wohnung", "zimmer", "raeume"];
export const SEE_LAST = ["an(?:zu)?sehen", "sehen", "gesehen", "angesehen", "an(?:zu)?schauen", "zeigen?", "inspizieren", "seen", "viewed", "visited", "tuer", "door"];
export const MEET = ["(?:besichtigungs)?termine?", "appointments?", "slot", "meet", "treffen?", "visit", "seeing", "showing", "address", "adresse"];
export const BEFORE = ["vor(?! (?:ort|\\d|dem haus))", "bevor", "ehe", "before", "prior to", "ahead of", "in advance of"];
export const FOR = ["for", "towards?", "fuer", "per", "pro", "each", "jeden?"];
export const TO = ["to", "um", "for", "fuer"];
export const FIRST = ["erst(?! (?:nach|nachdem|ab|bei|wenn|am|im|fuer|spaeter|zum|mit|after|once|when|moeglich))", "first(?! (?:rent|months?|page|name|and|one|instal\\w*|come|floor|of))", "zuerst", "vorab", "vorher", "zunaechst", "upfront", "up front", "beforehand", "reserv\\w*", "hold", "freihalten", "freizuhalten", "sichern", "secure"];
export const IN_ADVANCE = ["im voraus", "in advance"];
export const AFTER = ["nach", "nachdem", "after", "upon", "once", "when", "sobald", "wenn", "as soon as"];
export const HAS_SEEN = ["seen", "viewed", "visited", "met", "gesehen", "angesehen", "besichtigt", "getroffen"];
export const AGAINST = ["nach", "after", "upon", "gegen", "against"];
export const AT = ["at", "on", "upon", "after", "when", "once", "bei", "beim", "nach", "zum", "zu", "mit", "sobald", "wenn", "with"];
export const THEN = ["then", "dann", "danach", "anschliessend", "afterwards", "that way"];
export const LATER = ["einzug\\w*", "einziehen", "mietbeginn\\w*", "mietverhaeltnis\\w*", "\\w*vertrag\\w*", "unterschr\\w*", "unterzeichn\\w*", "sign", "signed", "signing", "lease", "contract", "tenancy", "move", "moving", "move-in", "handover", "\\w*uebergabe\\w*", "monatlich", "monthly", "zusage"];
export const SIGNED = ["signed", "signing", "sign", "unterschr\\w*", "unterzeichn\\w*", "vertragsabschluss"];

export const COME = ["come", "kommen", "vorbeikommen", "look"];

// Who asks, and how
export const TELLS = ["please", "pls", "bitte", "kindly", "you", "your", "sie", "ihnen", "ihre?n?", "du", "dir", "we", "wir", "i", "ich", "me", "mir", "uns", "us"];
export const DIRECT = ["please", "pls", "bitte", "kindly", "ich", "wir", "i", "we", "me", "mir", "my"];
export const MAY = ["can", "could", "may", "koennen", "koennten", "duerfen", "moechten sie", "you want"];
export const PAST = ["last year", "frueher", "used to", "until last", "bisher"];
// Who may open a clause after "and" or "or"; other openers of a clause; line ends and starts of a wrapped sentence
export const SPEAKS = ["bitte", "please", "then", "dann", "now", "i", "we", "you", "they", "ich", "wir", "sie", "send", "pay", "transfer", "bring", "call", "write", "message", "(?:send|schick|bring|ruf|schreib|zahl|ueberweis|meld|verlang|forder|informier)(?:e|en|t)"];
export const OPENS_CLAUSE = ["so", "but", "aber", "because", "weil", "since", "if", "falls", "wenn", "when", "whether", "ob", "how", "wie", "until", "unless", "otherwise", "sonst", "damit", "sobald", "as soon as", "once", "that", "dass"];
export const LINE_OPEN = ["der", "die", "das", "dem", "den", "ihrer", "vor", "the", "a", "an", "your", "to", "of", "for", "before", "niemals", "never", "transfer", "pay", "send", "sie"];
export const LINE_GOES_ON = ["and", "und", "or", "oder", "so", "then", "dann", "to", "before", "ahead", "prior", "vor", "of", "for", "bevor"];
// Papers and talk, not money, not a key: taken out before the clause is read
export const PAPER_TALK = ["pay ?slips?", "pay attention", "pay a visit", "rent payments?", "(?:dhl )?parcel locker", "(?:dhl-?)?packstation", "zur schluesseluebergabe", "(?:ersatz|briefkasten)schluessel", "(?:spare|replacement) keys?", "(?:questions?|notes?|information|info|hinweise?|fragen|details|proof|evidence|confirmation|nachweise?|bestaetigung|history)(?: \\S+)? (?:zu|zur|zum|ueber|der|about|on|of|for|regarding) (?:(?:the|your|der|die|ihre|den) )?\\w+"];
export const PAPERS = ["\\w*formular", "form", "unterlagen", "documents", "\\w*selbstauskunft", "\\w*nachricht", "message", "application", "bewerbung", "schufa\\w*", "papers", "wbs", "name", "names"];
export const CONTRACT = ["(?:miet)?vertrag", "contract", "lease"];

// "No" and warnings
export const NEGATION = ["nicht", "nichts", "nie", "niemals", "niemand", "kein\\w*", "weder", "ohne", "entfaellt", "no", "not", "never", "nothing", "nobody", "neither", "nor", "none", "cannot", "dont", "without", "refuse", "prohibited", "forbidden", "verboten", "untersagt", "lehnen .*ab", "weisen .*zurueck"];
export const WITHOUT = ["ohne", "without", "unless", "until"];
// A "no" or a "fraud" that takes nothing back
export const CALMING = ["(?:do not|dont) (?:worry|forget|hesitate)", "(?:no|keine?) (?:worries|sorge|problem)", "(?:not|no|nicht) (?:later than|spaeter als|only|nur)", "nicht erstattet", "not refundable", "without delay", "ohne verzoegerung", "no\\.? ?\\d+", "(?:kein|no|not a) (?:scam|fraud|betrug)", "(?:wegen|because of|due to|to avoid|against) (?:\\w+ )?(?:scam|fraud|betrug|betrueg)\\w*(?=.*\\b(?:please|bitte|we|wir|i|ich)\\b)"];
export const WARNING = ["vorsicht", "\\w*warn(?:ung|en|t|zeichen|signale?|ing)?", "red flags?", "illegal", "unzulaessig", "\\w*betrug\\w*", "\\w*betrueg\\w*", "unserioes\\w*", "misstrau\\w*", "fake\\w*", "gefaelscht\\w*", "kriminell\\w*", "angeblich\\w*", "geben sich .*aus", "solche personen", "careful", "suspicious", "beware", "be aware", "scam\\w*", "fraud\\w*", "pretend\\w* to be", "posing as", "safety tips?", "in unserem namen", "in our name", "(?:if|falls|wenn|sollten) (?:you|sie) .*(?:asked|aufgefordert|gebeten)", "(?:nicht|not) (?:in unserem auftrag|befugt)"];
export const OTHERS = ["someone(?! else)", "somebody(?! else)", "anyone", "anybody", "jemand(?! ander)", "unbekannte", "fremde", "dritte", "strangers", "criminals", "some(?: people| landlords| owners| tenants)?", "an owner", "a landlord", "an advertiser", "wer(?!.* (?:schickt|sendet|zahlt|ueberweist)\\b.* (?:darf|bekommt|erhaelt)\\b)"];
export const OTHERS_ASK = ["asks?", "asking", "wants?", "verlang\\w*", "\\w*forder\\w*", "bitte[nt]", "schick\\w*", "demands?", "pay", "paid", "anbietet"];
export const OTHER_PAYS = ["(?:by|from|vom|von) (?:your |the |dem |ihrem )?(?:landlord|owner|employer|vermieter|eigentuemer|arbeitgeber)", "(?:landlord|owner|employer|vermieter|eigentuemer|arbeitgeber) (?:pays|covers|zahlt|traegt|uebernimmt)", "(?:zahlt|traegt|uebernimmt) (?:der|die|ihr) (?:vermieter|verkaeufer|eigentuemer|arbeitgeber)"];

// A commission
// "kurzfristig" alone also means "soon" ("zahlen Sie kurzfristig"), so it counts only as the adjective of a stay
// A stay that is short, not a notice that is short. "Short-term viewings", "available short term", "zur kurzfristigen
// Anmietung" and "kurzfristige Anmietung möglich" mean soon. A noun of a stay or "also available" makes it a stay.
export const SHORT_STAY = [
  "(?<!(?:available|free) (?:in the )?)short(?:er)?[- ](?:term(?! (?:availability|available|viewings?|mov(?:e|ing)|start))\\w*|stays?|lets?)",
  "short(?:er)?[- ](?:stays?|lets?|term(?=[- ](?:rentals?|lets?|leases?|stays?|tenan\\w*|guests?|accommodation|bookings?|basis|contracts?)))",
  "also available (?:in the )?short[- ]term",
  "kurzaufenthalt\\w*", "kurzzeit\\w*",
  "kurzfristige[nrms]? (?:(?!(?<=zur kurzfristigen )an(?:ver)?miet|(?:neu|wieder|nach)(?:ver)?miet|an(?:ver)?miet\\w* (?:\\S+ ){0,4}moeglich)\\w*miet(?:e|en|ung|verhaeltnis\\w*)|aufenthalt\\w*|buchung\\w*)",
];
export const LONG_STAY = ["long(?:er)?[- ](?:term\\w*|stays?|lets?)", "langzeit\\w*", "langfristig(?:e[nrms]?)? (?:\\w*miet\\w*|aufenthalt\\w*)"];
export const COMMISSION = ["\\w*provision", "(?:vermittlungs|makler)gebuehr", "courtage", "commission", "(?:agency|finder'?s) fee"];
export const COMMISSION_DUE = ["betraegt", "faellig", "\\w*zahl\\w*", "verlang\\w*", "berechne\\w*", "(?:monats|kalt)mieten?", "month'?s", "pay", "paid", "due", "charge", "\\d+\\S*"];
export const THE_LIST = ["list", "liste", "warteliste"];
// What a commission field holds when none is asked: "Provision: Nein", "Courtage: entfällt", "Commission: 0"
export const NO_VALUE = ["nein", "no", "none", "keine", "entfaellt", "provisionsfrei", "0(?:,00)?(?: ?(?:€|eur|euro|%))?", "nicht erforderlich", "n/a", "[-–—](?=$| ?\\.(?!\\d))"];

// Soft signs: ABROAD, PORTAL, PRESSURE
export const ABROAD = ["im ausland", "abroad", "overseas", "offshore", "(?:nicht|not) in (?:deutschland|germany|berlin)", "(?:in|nach|to) (?:the |den |der |die )?(?:england|uk|united kingdom|grossbritannien|london|schottland|scotland|irland|ireland|spanien|spain|italien|italy|frankreich|france|portugal|griechenland|greece|norwegen|norway|schweden|sweden|daenemark|denmark|finnland|finland|schweiz|switzerland|oesterreich|austria|polen|poland|niederlanden?|netherlands|tuerkei|turkey|kanada|canada|usa|australien|australia|dubai|china|(?:west |south )?(?:west|sued)?(?:afrika|africa)|asien|asia)"];
export const LIVES = ["bin", "sind", "ist", "befinde\\w*", "arbeite", "lebe", "leben", "wohne", "gezogen", "am", "i'm", "are", "is", "work", "working", "live", "moved", "will be", "took"];
export const I_AM = ["i'm", "we're"]; // only close to the country: "We're back in Berlin after two years in Spain" is no sign
export const AND_MINE = ["(?:and|und) (?:my|our|meine?|unsere?) \\S+"]; // "I and my students are in Greece"
export const LIVES_THERE = ["(?:and|und) (?:live|lebe|leben|wohne|wohnen) (?:there|dort|da)"];
// Between the owner and "abroad" these make it someone else who is abroad: "we offer video viewings for clients who are abroad"
// ("I am an engineer who works in Norway" and "working with people in Africa" are still about the owner)
export const OTHER_PEOPLE = ["(?<!\\b(?:i am|i'm) (?:an?|the) (?:\\S+ ){1,2})who", "whose", "clients?", "customers?", "(?:sub)?tenants?", "students", "guests?", "applicants?", "(?<!\\bwith (?:(?:my|our) )?)people", "anyone", "everyone", "kunden", "mieter\\w*", "studenten", "studentinnen", "studierende\\w*", "gaeste\\w*", "interessent\\w*", "bewerber\\w*"];
export const OWNER = ["ich", "wir", "i", "i'm", "i've", "we", "we're", "we've", "me", "owner", "landlord", "eigentuemer\\w*", "vermieter\\w*"];
export const CHAT = ["whatsapp", "telegram", "private? e-?mail(?:-\\w+)*", "\\S+@\\S+", "email"];
export const WRITE = ["schreib\\w*", "kontaktier\\w*", "meld\\w*", "antworten?", "nur", "\\w*portal", "write", "message", "text", "contact", "only", "continue"];
// WhatsApp offered beside the portal, not instead of it
export const OFFER = ["feel free", "(?:can|may|could) also", "(?:koennen|koennt|kannst|gerne?) (?:\\S+ ){0,3}auch", "alternativ\\w*"];
export const ONLY = ["(?<!\\bnicht )nur", "(?<!\\bnot )only", "ausschliesslich", "exclusively"]; // "also only by WhatsApp" is no offer beside it
export const NOT_HERE = ["(?:nicht|not|rarely|never|selten|leave|off|than|ausserhalb|dont) (?:\\S+ ){0,6}(?:hier|here|(?:this |the )?portals?|\\w*scout\\w*|this site)", "portal verlassen", "nur noch", "nur auf", "only on"];
export const DECIDE = ["entscheiden", "zusagen", "decide"];
export const SOON = ["heute", "sofort", "bis morgen", "today", "now", "immediately", "tonight", "(?:by|until) tomorrow", "(?:innerhalb|within) (?:\\S+ ){0,4}(?:stunden?|hours?)"];
export const LOST = ["gone", "wohnung weg", "geht die wohnung an", "jemand anderen", "someone else", "next person", "bekommt die wohnung"];
export const HURRY = ["hurry", "act (?:now|fast)", "schnell entscheiden", "sonst ist (?:sie|es|die wohnung) weg"];

// What the page says. "unchecked": no sign, but no city figure to compare with either.
export const HEADLINE = {
  hard: "Don't pay and don't send your ID",
  soft: "Cheap can be real. See it first.",
  none: "Nothing contradicts the city. That is a good sign, not a promise.",
  unchecked: "Not compared with the city yet.",
};
export const FUEL = { "own gas boiler": "gas", "district heating": "district" }; // "central heating" names no fuel
export const HEAT_NAME = { gas: "gas", district: "district heating", oil: "oil", electric: "electric heating" };
// How a heading over other flats may go on after "Weitere Angebote" and the like. Upper and lower case count: a German place
// or person ends it ("in der Nähe", "des Anbieters"). Any other words make the line a remark ("... auf Anfrage", "... kosten mehr").
export const HEADING_GOES_ON = [
  "(?:in|im|aus|von|vom|des|der|dieses|dieser|für|bei|near|from|by|for) (?:\\p{Ll}+ ){0,2}\\p{Lu}\\S*(?: \\p{Lu}\\S*){0,2}", "für (?:dich|euch)",
  "nearby", "(?:near|for) you", "in (?:this|the|your) (?:area|building|street|district)", "(?:that )?you (?:may|might) (?:also )?like",
  "(?:auch )?(?:interessieren|gefallen)", "anzeigen", "ansehen", "entdecken",
  "suchten auch", "haben (?:sich )?auch (?:angesehen|angeschaut|gesucht)", "interessierten sich auch für",
];
// A clear demand below a heading such as "Weitere Angebote": nobody can tell whose line it is
export const UNDER_OTHER_FLATS = "This line stands under other offers on the page. Does it belong to your flat?";
// What a commission sign says when the visitor confirms it and no company on our list is named
export const COMMISSION_UNLISTED = "A commission is asked. Ask who it is for before you pay anything.";
// check: [what a sign says, what a question asks]. The soft ones have no question.
export const SAYS = {
  money_before_viewing: ["Money is asked before you have seen the flat. Pay nothing yet.", "Does this line ask you to pay before you have seen the flat?"],
  viewing_fee: ["A fee is asked for a viewing. Don't pay it.", "Does this line ask you to pay for a viewing?"],
  key_by_post: ["A key is to come by post. See the flat with a person first.", "Does this line say that the key is sent to you, instead of handed over?"],
  booking_payment: ["Payment is asked through a booking or money transfer site. Don't pay this way.", "Does this line ask you to pay through a booking or money transfer site?"],
  id_before_viewing: ["A copy of your ID is asked before a viewing. Don't send it.", "Does this line ask for a copy of your ID before you have seen the flat?"],
  commission: ["A commission is asked in the name of a company on our list. Ask the company itself first.", "Does this line ask you for a commission?"],
  abroad: ["The owner says they are abroad. Ask who can show you the flat."],
  leave_portal: ["You are asked to leave the portal. Stay there until you have seen the flat."],
  pressure: ["You are pressed for time. Take the time to see the flat."],
};
// What agents get, and the dialog's details, instead of the internal name of a check or a question (D-017).
export const PLAIN = {
  money_before_viewing: "money before a viewing", viewing_fee: "a fee for a viewing", key_by_post: "a key by post",
  booking_payment: "payment through a booking or money transfer site", id_before_viewing: "an ID copy before a viewing",
  commission: "a commission", abroad: "the owner is abroad", leave_portal: "a request to leave the portal", pressure: "time pressure",
  floor: "floor", rent_low: "far below the rents nearby", rent_official: "low rent", heating: "heating",
  other_listing: "a code from another listing", company_unknown: "the company does not know this flat",
  genuine: "really on offer?", side: "bedroom side", viewings: "viewing times", built: "year built", exception: "an exception to the rent cap",
};
