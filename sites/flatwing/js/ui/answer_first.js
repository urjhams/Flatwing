// The page answers first, from its own facts, and the model's words follow (task E, 26 December). The topic of a question
// is read by its words, German and English. Every figure comes from the function its tile or panel uses. The words of a
// listing and of another site are only matched here, never repeated: a reply stays in the conversation the model reads.
// The behaviour is in ../../flows/own_e.test.mjs.
import { DEMANDS, utility } from "../decide.js";
import { rentState, rentWords, sourceOf as rentSource } from "../rent_agent.js";
import { saidLine } from "../who_said.js";
import { isDown } from "./asking.js";
import { wallNames } from "./noise.js";
import { checkFlat, hardSign, listed, listedSide, ranking, unclearMonth } from "./store.js";
import { cityOf, hours, roomLine, tileWords, waitsFor } from "./views/city.js";
import { either, fair, sourceOf, valueOf, whyNoNight } from "./views/answers.js";
import { QUESTIONS, stillOpen } from "./views/owner.js";
import { span } from "../cost.js";
import { eur } from "./views/html.js";

const words = (source) => new RegExp(source, "iu");

// Is the area safe, or is the offer safe to pay? The first is read from crime words, or from "safe" said of a district, a
// street, a place to live or walk, children, or of which flat is safer, with nothing about money, papers, a signature or
// the people behind the offer in the question. "Is this flat safe?" alone stays the second.
const CRIME = words("\\bcrim(?:es?|inal\\w*)\\b|\\brobber\\w*|\\bburglar\\w*|\\bbreak-?ins?\\b|kriminal|einbr[uü]ch");
// The wider words for a crime. Some are also said of money and papers ("robbed of my deposit"), so they count only in a
// part of the question without them.
const DEEDS = words("\\brobbed\\b|\\bmugg\\w*|\\btheft\\w*|\\bthie(?:f|ves)\\b|\\bstolen\\b|\\bstealing\\b|pickpocket|\\bviolen(?:t|ce)\\b|\\bassault\\w*|überf(?:all(?:en|s)?|älle[n]?)(?!\\p{L})|einbrech|eingebroch|einbricht|verbrech|diebst(?:a|ä)hl|taschendieb|\\bdiebe[n]?\\b|gestohlen|geklaut|\\bklauen\\b|ausgeraubt|beraubt|straftat|\\bgewalt\\b");
// A theft said of a bike is the bike's question: its words are taken out before the reading for a crime.
const BIKE_THEFT = /(?:bike|bicycle|cycle|fahrrad|\brad)[- ]?(?:thefts?|diebst(?:a|ä)hl\w*)/giu;
const OF_BIKES = /\b(?:bikes?|bicycles?|e-?bikes?|fahrr[aä]d\w*|rad|räder\w*)\b/iu;
const THEFT_WORDS = /\btheft\w*|\bstolen\b|\bstealing\b|\bthie(?:f|ves)\b|diebst(?:a|ä)hl\w*|\bdiebe[n]?\b|gestohlen|geklaut|\bklauen\b/giu;
const SAFE = /\b(?:un)?safe(?:r|st|ty|ly)?\b|\bdangerous\b|\b(?:un)?sicher(?:heit|e?re?[rnms]?|ste[rnms]?)?\b|gefährlich/giu;
// Every word for a child, for the Kitas and for the area. "Kind" alone is read with the Kitas: it is also "what kind of".
const CHILD = "(?<!\\p{L})(?:kids?|child(?:ren)?|bab(?:y|ys|ies)|toddlers?|newborns?|infants?|sons?|daughters?|twins|strollers?|prams?|kinder|kindern|kleinkind\\w*|säugling(?:e|en)?|sohn(?:es)?|söhnen?|tochter|töchtern?|zwilling(?:e|en)?|kinderw[aä]gen|girls?|boys?|grand(?:child(?:ren)?|kids?|sons?|daughters?)|pre-?schoolers?|school ?child(?:ren)?|nieces?|nephews?|mädchen|jungs|buben|enkel(?:n|s|in|innen|kind\\w*|sohn|tochter)?" +
  // "Junge" is a boy only after an article or the like and where no noun follows: "junge Leute" are young, not boys.
  "|(?<=\\b(?:ein|einen|einem|mein|meine[nm]?|unser|unsere[nm]?|dein\\w*|ihre?[nm]?|der|den|dem|die|zwei|drei|kleine[nr]?|für|mit)\\s)jungen?(?=\\s*(?:$|[.?!,;]|(?:und|oder|ist|sind|hier|dort|da|gut|sicher|geeignet|in|im|zu|zur|zum|allein\\w*|nachts|abends|hat|haben|geht|kann|soll\\w*|wird|spielen)\\b)))(?!\\p{L})";
const AREA = words([
  CHILD,
  "\\b(?:area|neighbou?rhood|street|district|place|walk\\w*|night|outside|around|here|liv(?:e|es|ing)|alone|wom[ae]n|family",
  "teens?|teenagers?|jugendliche\\w*|gegend|viertel|kiez|nachbarschaft|hier|dort|nachts|wohnen|allein\\w*|kinder\\w*|familie|frau(?:en)?",
  "berlin|mitte|friedrichshain|kreuzberg|pankow|prenzlauer berg|wedding|moabit|charlottenburg|wilmersdorf|spandau|steglitz",
  "zehlendorf|tempelhof|sch[oö]neberg|neuk[oö]lln|treptow|k[oö]penick|marzahn|hellersdorf|lichtenberg|karlshorst|reinickendorf",
  // which of several is safer
  "safe(?:r|st)|sicherer|sicherste[nr]?)\\b",
  // "there", but not the "is there" that asks for a strongbox
  "(?<!\\b(?:is|are) )\\bthere\\b",
  "(?:straße|strasse|allee|damm)\\b",
].join("|"));
const MONEY = words([
  "\\b(?:pay\\w*|deposit|money|send\\w*|transfer\\w*|id|passport|documents?|offer|listing|scam|fraud|real|genuine|zahl\\w*|kaution|geld|ausweis|angebot|betrug|schick\\w*",
  "sign(?:s|ing|ed)?|contract\\w*|lease|agreement|bank\\w*|iban|wir(?:e|ing|ed)|cash|card|fees?|book(?:ing|ed)?|reserv\\w*|appl(?:y|ying|ication\\w*)",
  "schufa|salary|pay ?slips?|my (?:data|details|number)|cop(?:y|ies)|e-?mail|keys?|landlord|owner|company|agent|trust\\w*|rent (?:it|this|that)",
  "without (?:a )?(?:viewing|seeing)|ohne besichtigung|unterschr\\w*|unterschreib\\w*|unterzeichn\\w*|\\w*vertrag\\w*|konto\\w*|vorkasse|anzahlung",
  "gehalt\\w*|kopie\\w*|unterlagen|dokument\\w*|bargeld|vermieter\\w*|vertrau\\w*|meine daten)\\b",
  "überweis|gebühr|schlüssel",
].join("|"));
// To send a child somewhere is no money and no papers: only that verb is left out of the reading for money. "My kids'
// passports" and "die Fotos der Kinder" are what is sent.
const SENDS_CHILD = new RegExp(`\\b(?:send\\w*|schick\\w*)\\s+(?:(?:ich|wir)\\s+)?(?:(?:my|our|your|their|his|her|the|a|meine[n]?|unsere[n]?|die|das|den)\\s+)?${CHILD}(?!['’])|(?<!\\b(?:der|des|meiner|unserer|ihrer)\\s)${CHILD}(?=(?:\\s+(?:hier|dort|da|sicher|allein\\w*|zur|zum|in|die|den|schule|kita|raus|nach|draußen|nachts|abends|morgens|selbst|zu))*\\s+schick)(?:\\s+(?!schick)\\p{L}+)*\\s+schick\\w*`, "giu");
const money = (question) => MONEY.test(question.replace(SENDS_CHILD, " "));
// "Ich bin mir unsicher" is about the visitor's own mind, not about a place.
const UNSURE = /\b(?:bin|bist|sind|seid)\b(?:\s+(?:ich|du|wir|mir|dir|uns|noch|etwas|nicht|ganz|total|sehr|so))*\s+(?:un)?sicher\b/giu;
// A question may ask two things. A new one begins after a full stop, or after "and" or a comma where a question or a
// subject follows: "safe and quiet here" stays one, "safe and what is the deposit" is two. An article begins one only
// after "and": after a comma it may be the object of the same question ("sicher, die Kaution zu überweisen").
const OPENS = "(?:what|how|where|when|which|who|is|are|can|could|do|does|should|shall|will|would|may|must|have|i|we|wie|was|wo|wann|welche\\w*|ist|sind|muss|kann|soll\\w*|darf|ich|wir|gibt)\\b";
const PARTS = new RegExp(`[.?!;]+|(?:,\\s*|,?\\s+(?:and|but|or|also|und|aber|oder)\\s+)(?=${OPENS})|,?\\s+(?:and|but|or|und|aber|oder)\\s+(?=(?:the|any|a|an|die|der|das|den|ein\\w*)\\b)`, "iu");
// With money in the question, only a part without it can ask about the area.
const safeArea = (part) => part.search(SAFE) >= 0 && AREA.test(part) && !money(part);
const deed = (part) => {
  const asks = part.replace(/identity theft/gi, " ").replace(BIKE_THEFT, " ");
  return DEEDS.test(OF_BIKES.test(asks) ? asks.replace(THEFT_WORDS, " ") : asks);
};
function asksArea(question) {
  const asks = question.replace(UNSURE, " "), parts = asks.split(PARTS);
  return CRIME.test(asks) || parts.some((part) => !money(part) && deed(part)) || (money(asks) ? parts.some(safeArea) : safeArea(asks));
}

// A room for bikes, or where to leave one: no figure of the city says it, and it is no wish about bike theft.
const BIKE_ROOM = words("(?:bike|bicycle) (?:room|storage|cellar|shed|parking|rack|store)|\\b(?:stor(?:e|age)|keep|park|lock|leave|put|room|place|space|somewhere)\\b[^.?!]{0,25}?\\b(?:bikes?|bicycles?)\\b|fahrrad(?:keller|raum|abstell|stellpl|st[aä]nd)|radkeller|(?:abstell|unterstell|park|lager)\\w*[^.?!]{0,30}?(?:fahrr[aä]d|\\brad\\b)|(?:fahrr[aä]d\\w*|\\brad)\\b[^.?!]{0,30}?(?:abstell|unterstell|parken|lagern)|wohin mit (?:dem|meinem) (?:fahr)?rad");

// Whether the bedroom looks on to the street: answered from the bedroom side, whether or not the question says loud.
const FACES_STREET = words("\\bfac(?:e|es|ed|ing)\\b[^.?!]{0,30}\\b(?:street|road)\\b|\\b(?:schlafzimmer|fenster)\\b[^.?!]{0,30}\\b(?:zur|an der)\\b[^.?!]{0,20}stra(?:ß|ss)e");
const NIGHT_WORDS = words("\\b(?:quiet(?:er|est)?|loud(?:er|est)?|nois(?:y|ier|iest)|noise|sleep\\w*|window|fenster|laut\\w*|leise|ruhig\\w*|lärm)\\b|schlafen|am ruhigsten");

const TOPICS = {
  night: { test: (question) => NIGHT_WORDS.test(question) || FACES_STREET.test(question) },
  // "should I rent", "to rent", "rent it" are about taking a flat, not about its rent
  rent: words("(?<!\\b(?:to|i|we|you|should|would|could|can|shall|must|not|gonna)\\s)\\brent\\b(?!\\s+(?:it|this|that|one|them|here|there)\\b)|\\b(?:fair|expensive|overpriced|overpaying|price|miete|mietpreis|mietspiegel|teuer)\\b"),
  cost: words("\\b(?:costs?|cheap\\w*|a month|per month|monthly|all in|kostet|kosten|monatlich|warmmiete|günstig\\w*|billig\\w*)\\b"),
  commute: words("\\b(?:commute|alexanderplatz|fahrzeit|city centre|city center|zentrum|(?:way|get|commute) (?:in)?to (?:work|town|the (?:office|cent(?:re|er)|city|town))|wie lange brauch\\w*|zur arbeit)\\b"),
  sun: words("\\b(?:sun(?!days?\\b)\\w*|sonn(?!tags?\\b|abends?\\b|en(?:allee|burg|damm|str(?!ahl)|platz|weg))\\w*|bright\\w*|hell|light(?! sleep))\\b"),
  pets: words("\\b(?:cats?|dogs?|pets?|katzen?|hunde?|haustiere?)\\b"),
  viewings: words("\\bviewings\\b|when (?:can|is) [^?]{0,200}\\b(?:view|viewing)\\b|besichtigungstermin"),
  heating: words("\\b(?:heating|heated|heizung|beheizt)\\b"),
  open: words("still (?:not|don['’]?t) know|do i not (?:yet )?know|open questions?|\\bmissing\\b|what should i ask|was fehlt|noch (?:offen|unklar|nicht)|offene[n]? fragen"),
  verdict: words("would you (?:take|rent|choose)|(?:should|shall) (?:i|we) (?:take|rent)|würdest du|soll(?:te)? ich[^?]{0,200}(?:nehmen|mieten)"),
  worry: words("\\b(?:worry|worried|concerns?|suspicious|sorgen|verdächtig)\\b"),
  // What the tiles show. "Kind" is a child only where it is not "what kind of".
  kitas: words(CHILD + "|\\b(?:kita\\w*|kindertagesst[aä]tte\\w*|kinderbetreuung\\w*|krippen\\w*|krippe|tagesm(?:u|ü)tter|day\\s?care|nursery|creche|childcare|family|families|familien?)\\b|kinderg[aä]rt|(?<!\\b(?:what|which|some|any|a|that|this)\\s)\\bkind(?:es)?\\b(?!\\s+of)"),
  school: words("\\b(?:schools?|schulen?|schulweg)\\b|grundschule"),
  shops: words("\\b(?:grocer\\w*|supermarkets?|shops?|shopping|food stores?|laden)\\b|\\bsuperm(?:arkt|ärkt)|\\beinkauf|\\blebensmittel|\\bläden"),
  // a park, not the verb ("park my bike", "can I park") and not a car park. After "a" or "the" it is the noun; elsewhere
  // it is the verb only where something that is parked follows it.
  park: words("(?<=\\b(?:a|an|any|the|nearest|closest)\\s)parks?\\b|(?<!\\b(?:to|i|we|you|car|can|could|should|would|will|do)\\s)\\bparks?\\b(?!\\s+(?:(?:it|them)\\b|(?:my|our|your|their|his|her|a|an|the)\\s+(?:[\\w-]+\\s+){0,2}?(?:cars?|bikes?|bicycles?|e-?bikes?|scooters?|mopeds?|motorbikes?|motorcycles?|vans?|campers?|vehicles?|trailers?|strollers?|prams?|buggy)\\b))|\\bgreen (?:space|area)s?\\b|grünfläche|grünanlage"),
  safety: { test: asksArea },
  bike: words("\\b(?:bikes?|bicycles?|cycling|cyclists?|rad|räder|radkeller)\\b|fahrr[aä]d"),
  lift: words("\\blifts?\\b|\\belevators?\\b|aufzug|fahrstuhl"),
  cellar: words("\\bcellars?\\b|\\bbasement|\\bkeller(?:raum|abteil)?\\b"),
  // "bar" alone is also German for cash
  bars: words("\\bbars\\b|\\b(?:a|any|the|eine|die) bar\\b(?!\\s+(?:zahl|bezahl))|\\bpubs?\\b|night ?life|kneipen?|nachtleben"),
};
export const topicsOf = (question) => Object.keys(TOPICS).filter((topic) => TOPICS[topic].test(question));

// The topics whose figure or word only the tiles and their panels hold.
const TILE_TOPICS = ["kitas", "school", "shops", "park", "safety", "bike", "lift", "cellar", "bars"];

const ASKS_PARAGRAPH = words("safe|sicher|on offer|genuine|real\\b|scam|fraud|suspicious|betrug|angebot|worr|sorgen|concern|(?:should|shall|would) (?:i|we|you) (?:take|rent|pay)|would you (?:take|rent)|nehmen|good deal|\\bpay\\b|deposit|kaution");
/** The questions under which the safety paragraph of the instructions belongs on every answer. The area's safety is another question. */
export const ASKS_SAFETY = { test: (question) => ASKS_PARAGRAPH.test(asksArea(question) && !money(question) ? question.replace(SAFE, "") : question) };

// Each day the page works the sun out for: the words that ask for it, and its date.
const DAYS = {
  december: [/winter|december|dezember/i, "21 December"],
  june: [/summer|sommer|june|juni/i, "21 June"],
  march: [/march|märz|spring|frühling/i, "21 March"],
};
/** The days of the sun that were asked, the panel's keys. A question that names none gets March. */
const daysOf = (question) => {
  const asked = Object.keys(DAYS).filter((day) => DAYS[day][0].test(question));
  return asked.length ? asked : ["march"];
};

// A source in plain words: no data layer and no address of a service.
const from = ({ source, date } = {}) => (source ? ` (${source.split(", layer")[0].replace(/,? https?:\/\/[^\s,)]+/g, "")}${date ? `, ${date}` : ""})` : "");

function night(flat) {
  const city = cityOf(flat), value = city.noise?.value, bedroom = flat.facts.night_db?.value;
  const given = flat.got?.side ?? listedSide(flat);
  if (bedroom !== undefined) {
    const room = roomLine("Bedroom", bedroom).replace(/<[^>]*>/g, "").replace("Bedroom. ", ""), { good, bad } = DEMANDS.quiet.parts[0], score = utility(DEMANDS.quiet.parts[0], bedroom);
    const where = score >= 2 / 3 ? "near the best end" : score <= 1 / 3 ? "near the worst end" : "in the middle";
    const side = given ? `, ${given.value} side (${saidLine(given)})` : "";
    return [`Night noise at the bedroom wall: ${bedroom} dB outside${side}${from(flat.facts.night_db.source ? flat.facts.night_db : city.noise)}. ${room.replace(/\.$/, "")} (this page's estimate). On this page's scale for Quiet nights: ${good} dB or less is best, ${bad} dB or more is worst, so ${bedroom} dB is ${where}.`];
  }
  if (!value) return [`Night noise: no figure. ${waitsFor(flat, "noise") ? "The city is still being asked." : `Reason: ${city.noise?.reason ?? "the city has none"}.`}`];
  // The words of the night tile. A wall that has no figure is never called anything. Where the tile says what is known near
  // the house instead, its label holds those words, and each hint has its own sentence with its own source.
  const tile = tileWords(flat, "night"), hinted = Boolean(city.hints?.length) && tile.value === city.hints.map((h) => h.text).join(", ");
  const figure = hinted ? tile.label : /^\d/.test(tile.value) ? `${tile.value} ${tile.label}` : `${tile.value}, ${tile.label}`;
  const side = given ? `${given.value} (${saidLine(given)})` : "not known";
  return [[`Night noise: ${figure}${from(city.noise)}.`, `Which side the bedroom is on: ${side}.`, ...(hinted ? nearby(city.hints) : [])].join(" ")];
}

/** What is known near the house: bars, pubs and cobblestones from OpenStreetMap, tram tracks from the city's road data. */
function nearby(hints) {
  const osm = hints.filter((h) => /OpenStreetMap/.test(h.source)), road = hints.filter((h) => !osm.includes(h));
  const say = (who, list) => (list.length ? [`${who} shows ${list.map((h) => h.text).join(", ")} (${list[0].date}).`] : []);
  return [...say("OpenStreetMap", osm), ...say("The city's road data", road)];
}

function rent(flat) {
  const told = rentWords(flat);
  if (!told) return [`Rent check: ${rentState(flat)}${flat.rent ? `. The asked cold rent is ${eur(flat.rent)}` : ""}.`];
  return [`${told.standing} ${told.range.replace(/\.$/, "")} (our calculation from ${rentSource()}). A reason to ask, never a verdict.`];
}

function cost(flat) {
  // An unclear month comes first: the range alone, without its reason, would look like a checked figure.
  const money = cityOf(flat).money, unclear = unclearMonth(flat);
  if (unclear) return [`Monthly cost: ${span(unclear.range)} a month. ${unclear.unclear}`];
  if (!money) return [`Monthly cost: no figure. ${flat.text ? "The listing leaves it open" : "There is no listing text"}.`];
  return [`Monthly cost: ${Array.isArray(money.value) ? `${span(money.value)} a month` : `${eur(money.value)} a month, all in`}${from(money)}.`];
}

function commute(flat) {
  const figure = cityOf(flat).commute;
  if (figure?.value) return [`Way to the centre: ${figure.value.minutes} min to Alexanderplatz${from(figure)}.`];
  if (waitsFor(flat, "commute")) return ["Way to the centre: it is still being looked up."];
  if (isDown(figure)) return ["Way to the centre: no figure. The timetable service did not answer. Press Try again on the tile."];
  return [`Way to the centre: no figure. Reason: ${figure?.reason ?? "the page has none"}.`];
}

function sun(flat, question) {
  const figure = cityOf(flat).sun, v = figure?.value;
  if (!v) return [`Sun: no figure. ${flat.asking || waitsFor(flat, "sun") ? "It is still being worked out." : `Reason: ${figure?.reason ?? "the page has none"}.`}`];
  const given = flat.got?.side ?? listedSide(flat), names = wallNames(flat);
  const sides = given ? [given.value] : ["street", "yard"];
  const asked = daysOf(question), march = !v.dates && asked.some((day) => day !== "march") ? "For this sample flat only 21 March is worked out. " : "";
  const of = (side, day) => (v.dates ? hours(v.dates[day][side]) : v[side] == null ? "" : `${v[side]} h`) || "no free wall";
  const floor = !v.dates ? "for the middle floor" : v.floor === null ? "from the lowest to the highest floor" : v.floor === 0 ? "for the ground floor" : `for floor ${v.floor}`;
  return (v.dates ? asked : ["march"]).map((day) => `${march}Sun on ${DAYS[day][1]}: ${sides.map((side) => `${names[side].toLowerCase()}${given ? " (the bedroom's side)" : ""} ${of(side, day)}`).join(", ")}, ${floor}${from(figure)}.`);
}

// What the listing says of pets. A yes or a no only where a sentence about pets is, as a whole, a plain one: anything
// else around the words leaves it unclear, so that a refusal is never read as an allowance. An animal that is named
// alone ("Katzen erlaubt") says nothing of pets as such.
const ABOUT_PETS = /haustier|tierhaltung|kleintier|katze|\bhunde?\b|\btiere?\b|\bpets?\b|\bcats?\b|\bdogs?\b|\banimals?\b|vierbeiner/i;
const PETS = "(?:haustiere?|haustierhaltung|pets?)", IS = "(?: (?:sind|ist|are|is))?", GLAD = "(?:erlaubt|willkommen|gestattet|allowed|permitted|welcome)";
const WANTED = "(?:erlaubt|willkommen|gestattet|erwünscht|möglich|gesehen|allowed|permitted|welcome)", NOT = "(?:nicht|not)(?: gerne?)?";
const whole = (...patterns) => new RegExp(`^(?:${patterns.join("|")})$`);
const SAYS_YES = whole(`(?:(?:ja|yes), )?${PETS}${IS}(?: herzlich| gerne?)? ${GLAD}`, `${PETS}(?: ${GLAD})?: ?(?:ja|yes|${GLAD})`);
const SAYS_NO = whole(
  `(?:(?:sind|ist) )?(?:keine|no) ${PETS}(?: ${GLAD}| erwünscht| möglich| please| are allowed)?`,
  `${PETS}${IS}(?: ${NOT} ${WANTED}| verboten)`,
  `${PETS}(?: ${GLAD})?: ?(?:nein|no|keine|${NOT} ${WANTED})`,
);
const BY_ASKING = /absprache|vereinbarung|anfrage|arrangement|agreement|on request/;
const TAKEN_BACK = /^(?:aber|jedoch|allerdings|außer|nur|nein|nicht|but|except|however|only|no$|not)\b/;
// A label with its value on the next line ("Haustiere:", "Nein") is one line.
const VALUE_LINE = /^(?:ja|yes|nein|no|keine|nicht\b.*|not\b.*|nach (?:absprache|vereinbarung)|auf anfrage)\W*$/;

function listedPets(flat) {
  if (!flat.text) return "There is no listing text, so nothing about pets was read.";
  const lines = [];
  for (const raw of flat.text.normalize("NFC").toLowerCase().split("\n")) {
    const line = raw.replace(/^[\s*•·>✓✔-]+/, "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    const last = lines.at(-1);
    if (last && ABOUT_PETS.test(last) && (last.endsWith(":") || VALUE_LINE.test(line))) lines[lines.length - 1] = `${last.replace(/[:?]$/, "")}: ${line}`;
    else lines.push(line);
  }
  const sentences = lines.flatMap((line) => line.split(/[.;!|]+/)).map((s) => s.trim()).filter(Boolean);
  const read = sentences.flatMap((sentence, i) => {
    if (!ABOUT_PETS.test(sentence)) return [];
    if (BY_ASKING.test(sentence)) return ["open"];
    const plain = sentence.replace(/^(?:(?:leider|sorry|unfortunately|bitte)\b,? ?)+/, "").replace(/ leider\b|, sorry$/g, "");
    if (SAYS_NO.test(plain)) return ["no"];
    return SAYS_YES.test(plain) && !TAKEN_BACK.test(sentences[i + 1] ?? "") ? ["yes"] : ["unclear"];
  });
  if (!read.length) return "The page read nothing about pets in the listing.";
  const [first] = read, one = read.every((r) => r === first) ? first : "unclear";
  if (read.includes("open") && !read.includes("yes") && !read.includes("no")) return "The listing leaves pets open: by arrangement. That is a question to ask, not a yes.";
  if (one === "yes" || one === "no") return `The listing says ${one} to pets. That is its word, not checked.`;
  return "The listing does not say clearly whether pets are allowed. That is a question to ask.";
}

/** What somebody has answered about an owner's question, or nothing. A site's own words stay in the page's panel. */
function answered(flat, fact) {
  const got = flat.got?.[fact];
  if (!got || got.source === "listing") return "";
  const [, question, , says] = QUESTIONS.find(([id]) => id === fact);
  // Only a value of the question's own list: a site's free words such as "constructor" must not reach what every object has.
  const known = typeof got.value === "string" && Object.hasOwn(says, got.value) ? says[got.value] : null;
  return `${known ?? `"${question}" has an answer, on its button`} (${saidLine(got)}).`;
}
// opened: the topic whose panel the page opens for this question. There the button says how to ask, and the panel says
// that nothing is known: the page's line for it then stands only for a value, an answer or the listing's own words.
const ownerQuestion = (fact) => (flat, _question, opened) => {
  const [, question] = QUESTIONS.find(([id]) => id === fact);
  const known = answered(flat, fact) || (fact === "pets" ? listedPets(flat) : "The page has no answer to this yet.");
  if (opened !== fact) return [known, `To ask: press "${question}" under What only the owner knows. Nothing is sent before you agree.`];
  return answered(flat, fact) || (fact === "pets" && !/nothing about pets/.test(known)) ? [known] : [];
};

/** The figures that did not load, each with its tile's words. */
const notLoaded = (flat) => [["noise", "night", "Night noise"], ["sun", "sun", "Sun"], ["commute", "work", "To Alex"]].flatMap(([key, id, name]) => {
  if (flat.sample || cityOf(flat)[key]?.value != null) return [];
  const { value, label } = tileWords(flat, id);
  return [`${name}: ${value}, ${label}.`];
});
const openLines = (flat) => [`Still open on this flat's screen: ${stillOpen(flat).join(", ") || "none"}.`, ...notLoaded(flat)];

/** What weighs most by the page's ranking rules: the rent above the range, a street that is not calculated, the night. */
const weighs = (flat) => [...(rentWords(flat) ? rent(flat) : []), ...night(flat)];

// ---- what the tiles show ----
/** A tile's figure that is not there: still on its way, or why there is none. */
const noFigure = (flat, key, name, figure) => [`${name}: no figure. ${waitsFor(flat, key) ? "It is still being looked up." : `Reason: ${figure?.reason ?? "the page has none"}.`}`];
/** One line from a city figure, the same one the tile shows, with its source and date. */
const cityLine = (key, name, say) => (flat) => {
  const figure = cityOf(flat)[key], text = figure?.value == null ? "" : say(figure.value);
  return text ? [`${name}: ${text}${from(figure)}.`] : noFigure(flat, key, name, figure);
};
const nearest = ([first]) => first && `${first.name}, ${first.metres} m in a straight line`;
const kitas = cityLine("kitas", "Kitas", (n) => `${n} ${n === 1 ? "Kita" : "Kitas"} within 500 m`);
const school = cityLine("school", "Primary school of this address", ({ name, metres }) => `${name}, ${metres} m`);
const shops = cityLine("shops", "Nearest shop", nearest);
const park = cityLine("parks", "Nearest park", nearest);

const police = (flat) => ` (Berlin police, ${cityOf(flat).crime.area.date})`;
/** What the Safety tile shows, in words. The one place that says which police figure it is. */
const safetyFigure = (flat) => {
  const { value, label } = tileWords(flat, "safety");
  return `street robbery at ${value} ${label}`.replaceAll("&#39;", "'"); // the tile's words are HTML
};
function safety(flat) {
  const area = cityOf(flat).crime?.area;
  return flat.facts.street_robbery?.value == null ? noFigure(flat, "crime", "Safety", area) : [`Safety: ${safetyFigure(flat)}${police(flat)}.`];
}

// What only a listing can name. Its words are matched here, never repeated, and a mention is no yes: "Kein Aufzug".
const ROOMS = {
  bike: ["a bike room", /fahrrad(?:keller|raum|abstell|stellpl|st[aä]nd)|abstellraum für (?:fahr)?räder|(?:bike|bicycle) (?:room|storage|cellar|shed|parking|rack)/i],
  lift: ["a lift", /aufzug|fahrstuhl|\blift\b|elevator/i],
  cellar: ["a cellar", /(?<!fahrrad|rad)keller|cellar|basement/i],
};
const room = (id) => (flat) => {
  const [what, named] = ROOMS[id];
  return [named.test(flat.text ?? "") ? `The listing mentions ${what}. Read what it says there: this page has not checked it.`
    : `No source here says whether there is ${what}: ask the owner, or look at the viewing.`];
};
/** What OpenStreetMap has of bars, pubs and clubs near the door: the night tile's hint, with its date. */
function bars(flat) {
  const found = (cityOf(flat).hints ?? []).filter((h) => /\b(?:bar|pub|club)s?\b/i.test(h.text) && /OpenStreetMap/.test(h.source));
  return found.length ? nearby(found) : ["No source here says whether there are bars or pubs near the door: look in the evening."];
}
const count = (n) => n.toLocaleString("en-US");
const THEFT = /theft|stolen|steal|thie(?:f|ves)|diebst(?:a|ä)hl|gestohlen|geklaut|klauen/i;
/** The police figure for bike theft against Berlin's, and the bike room, which no city figure knows. */
function bike(flat, question) {
  const { crime } = cityOf(flat), mine = flat.facts.bike_theft?.value;
  const years = crime?.berlin?.value?.years, all = years?.[Math.max(...Object.keys(years))]?.["Fahrraddiebstahl"];
  const theft = mine == null ? noFigure(flat, "crime", "Bike theft", crime?.area)
    : [`Bike theft: ${count(mine)} per 100,000 residents in this police area${all ? `, in all of Berlin ${count(all)}` : ""}${police(flat)}.`];
  return THEFT.test(question) ? theft : [...theft, ...room("bike")(flat)];
}

const BY_TOPIC = {
  night, rent, cost, commute, sun, pets: ownerQuestion("pets"), viewings: ownerQuestion("viewings"), heating: ownerQuestion("heating"), open: openLines,
  kitas, school, shops, park, safety, bike, lift: room("lift"), cellar: room("cellar"), bars,
};

// The topics a flat with a hard sign is still answered on: none of them is a figure that could win.
const NO_FIGURE = ["pets", "viewings", "heating", "open"];

// A question about the flat as a whole ("would this place work for us"): the named topics alone would leave out what
// else such a question needs.
const BROAD = words("\\b(?:is|would|will|could|might|does)\\b[^.?!]{0,30}?\\b(?:work|suit|fit|right|good|ok(?:ay)?)\\b[^.?!]{0,20}?\\bfor (?:us|me|(?:a|my|our) family)\\b|\\b(?:would|will|does) (?:this|that|it|the)(?: (?:place|flat|apartment|home))? (?:work|suit|fit)\\b|\\bpasst\\b[^.?!]{0,40}?\\b(?:uns|mich)\\b|\\b(?:wäre|ist) (?:das|es|die wohnung) (?:was|etwas|richtig|geeignet|gut) für (?:uns|mich)\\b");
/** What else the page knows that such a question needs: the night and the bedroom side, the cost, the way. */
function needs(flat) {
  const city = cityOf(flat), side = flat.got?.side ?? listedSide(flat);
  return [
    // The night's figure without the words about the tile; where there is none, the side that is known.
    ["night", flat.facts.night_db?.value !== undefined || city.noise?.value ? () => night(flat)[0].replace(/the tile says "([^"]*)"/, "$1") : side && (() => `Bedroom side: ${side.value} (${saidLine(side)}).`)],
    ["cost", (city.money || unclearMonth(flat)) && (() => cost(flat)[0])],
    ["commute", city.commute?.value && (() => commute(flat)[0])],
  ];
}

/**
 * The page's lines about the one open flat, for the topics of the question. A flat with a hard sign gets no figure: its
 * warning stands first already (js/ui/turn.js).
 */
export function flatLines(flat, question, opened) {
  const asked = topicsOf(question);
  const topics = hardSign(flat) ? asked.filter((t) => NO_FIGURE.includes(t)) : asked;
  const judged = asked.includes("verdict") || asked.includes("worry");
  const broad = !hardSign(flat) && !judged && topics.length > 0 && BROAD.test(question);
  // For a broad question each topic is one line, and what else it needs fills up to three.
  const of = (topic) => BY_TOPIC[topic]?.(flat, question, opened) ?? [];
  const lines = broad ? topics.map((topic) => of(topic).join(" ")).filter(Boolean) : topics.flatMap(of);
  if (broad) for (const [topic, say] of needs(flat)) if (say && lines.length < 3 && !asked.includes(topic)) lines.push(say());
  if (!hardSign(flat) && judged) {
    lines.unshift(asked.includes("verdict") ? "It gives no verdict. What weighs most by its own rules:" : "What weighs most by its own rules:");
    lines.push(...weighs(flat));
  }
  return threeReasons([...new Set(lines)]);
}

/** The lines of the asked topics that hold a tile's figure, for the model (agents/site-actions.js). */
export const figureLines = (flat, question) => (hardSign(flat) ? [] : topicsOf(question)
  .filter((topic) => ["commute", "sun", "cost", ...TILE_TOPICS].includes(topic)).flatMap((topic) => BY_TOPIC[topic](flat, question)));

// ---- a choice between flats ----
const WISHES = { quiet: ["night"], commute: ["commute"], sun: ["sun"], cost: ["cost", "rent"], pets: ["pets"], child: ["kitas"], groceries: ["shops"], late: ["safety"], bike: ["bike"] };
// The topic whose line says why a flat is not compared, where it is not named as the wish is.
const WISH_TOPIC = { child: "kitas", groceries: "shops", late: "safety" };
// "The fairest rent" asks how each rent stands to the official range, not which sum is the lowest.
const FAIR_RENT = words("\\bfair(?:er|est|e[mnrs]?|ste[mnrs]?)?\\b|\\bover(?:priced|paying)\\b|mietspiegel");
/** The one wish the question names, or nothing: with two wishes in it the page's whole ranking answers, not one of them. */
export const wishIn = (question) => {
  const atHome = BIKE_ROOM.test(question) && !THEFT.test(question);
  const asked = topicsOf(question).filter((topic) => (topic !== "rent" || !FAIR_RENT.test(question)) && (topic !== "bike" || !atHome));
  const named = Object.keys(WISHES).filter((wish) => WISHES[wish].some((topic) => asked.includes(topic)));
  return named.length === 1 ? named[0] : undefined;
};
const FIGURE = {
  quiet: (v) => `${v} dB at the bedroom wall`, commute: (v) => `${v} min to Alexanderplatz`,
  sun: (v) => `${v} h of sun in the bedroom on 21 March`, cost: (v) => `${eur(v)} a month, all in`,
  child: (v) => `${v} ${v === 1 ? "Kita" : "Kitas"} within 500 m`, groceries: (_, flat) => `${cityOf(flat).shops.value[0].metres} m to the nearest shop`,
  late: (_, flat) => safetyFigure(flat), bike: (v) => `${count(v)} bike thefts per 100,000 residents`,
};
// Where the line must stand in the order of the tile's figure: the ranking scores every near shop alike, and "Small child"
// weighs the school too.
const TILE_ORDER = { child: (a, b) => b.facts.kitas_500m.value - a.facts.kitas_500m.value, groceries: (a, b) => cityOf(a).shops.value[0].metres - cityOf(b).shops.value[0].metres };
// A tile's figure has the tile's own source and date; any other has that of the ranking's fact.
const TILE_SOURCE = {
  cost: (f) => from(cityOf(f).money), child: (f) => from(cityOf(f).kitas), groceries: (f) => from(cityOf(f).shops), late: police, bike: police,
};

/** The flats without a hard sign in the ranking's order for one wish, and those among them with a figure of their own for it. */
export function compared(state, wish) {
  const wished = { ...state, wants: { [wish]: 1 } }, { good } = fair(wished), [{ fact }] = DEMANDS[wish].parts;
  const noNight = new Set(wish === "quiet" ? ranking(wished).filter((r) => r.noNight).map((r) => r.id) : []);
  return { good, fact, known: good.filter((f) => valueOf(f, fact) !== undefined && !noNight.has(f.id)) };
}

/** A sentence that is said of several flats stands once, behind their names. */
function together(flats, say) {
  const said = new Map();
  for (const f of flats) said.set(say(f), [...(said.get(say(f)) ?? []), f.name]);
  return [...said].map(([words, names]) => `${names.join(", ")}: ${words}`);
}

/** The pick by one wish: one line, then one short line for each flat it leaves out. */
export function wishLines(state, wish) {
  if (wish === "pets") {
    const { good } = fair(state);
    return good.length ? ["For pets, by what this page has read:", ...together(good, (f) => answered(f, "pets") || listedPets(f))] : [];
  }
  const { good, fact, known } = compared(state, wish);
  if (TILE_ORDER[wish]) known.sort(TILE_ORDER[wish]);
  if (!good.length) return [];
  const out = good.filter((f) => !known.includes(f));
  const name = { quiet: "quiet nights", commute: "a short commute", sun: "sun in the room", cost: "low monthly cost", child: "Kitas nearby", groceries: "groceries nearby", late: "the area's safety", bike: "your bike" }[wish];
  const source = TILE_SOURCE[wish] ?? ((f) => from(sourceOf(f, fact))), sources = [...new Set(known.map(source).filter(Boolean))];
  // One source stands once, behind the figures. Where they differ, each flat has its line with its own.
  const first = !known.length ? [`For ${name} this page can pick no flat yet.`]
    : sources.length > 1 ? [`For ${name} by this page's figures:`, ...known.map((f) => `${f.name}: ${FIGURE[wish](valueOf(f, fact), f)}${source(f)}.`)]
      : [`For ${name} by this page's figures: ${known.map((f) => `${f.name} ${FIGURE[wish](valueOf(f, fact), f)}`).join(", ")}${sources[0] ?? ""}.`];
  // Why another flat is not compared: the words of its own line, without the line's title. "Sun on 21 March" says what the hours are: it stays.
  if (wish !== "quiet") return [...first, ...together(out, (f) => BY_TOPIC[WISH_TOPIC[wish] ?? wish](f, "")[0].replace(/^(?!Sun on )[^:]*: /, ""))];
  // For quiet nights the figure of each side, or why there is none, as the page's own answer to "Which flat is the
  // quietest?" words it (views/answers.js).
  const half = out.filter((f) => f.address || cityOf(f).noise?.value), sides = half.filter((f) => either(f, fact)), bare = out.filter((f) => !half.includes(f));
  const each = half.map((f) => `${f.name}: ${sides.includes(f) ? `${either(f, fact).join(" or ")} dB at night, the bedroom side is open` : whyNoNight(f)}.`);
  // The source of the sides' figures once, and not again where the first line has it.
  const more = [...new Set(sides.map((f) => from(cityOf(f).noise)))].filter((one) => one && !(sources.length === 1 && one === sources[0]));
  return [...first, ...each, ...(bare.length ? [`No figure to compare for ${bare.map((f) => f.name).join(", ")}.`] : []), ...(more.length ? [`Source: ${more.map((one) => one.slice(2, -1)).join("; ")}.`] : [])];
}

/** For a question about what is open or odd across the flats. */
export function betweenLines(state, question) {
  const asked = topicsOf(question), good = listed(state).filter((f) => !hardSign(f));
  if (asked.includes("open")) return good.map((f) => `${f.name}: still open: ${stillOpen(f).join(", ") || "none"}.`);
  if (asked.includes("worry")) {
    const clean = good.filter((f) => checkFlat(f)?.signs.length === 0).map((f) => f.name);
    return clean.length ? [`No sign was found for ${clean.join(", ")}. That proves nothing.`] : [];
  }
  if (asked.includes("rent") && FAIR_RENT.test(question)) {
    const told = (f) => rentWords(f)?.standing ?? `rent check: ${rentState(f)}.`;
    return [...together(good, told), ...(good.some(rentWords) ? [`Source: our calculation from ${rentSource()}. A reason to ask, never a verdict.`] : [])];
  }
  // Each flat gets the tiles' lines of the asked topics that no single wish compares already.
  const wish = wishIn(question), atHome = Boolean(wish) && BIKE_ROOM.test(question);
  const lines = askedLines(state, question, [...(WISHES[wish] ?? []), ...(atHome ? ["bike"] : [])]);
  // Beside another wish, what is known of a bike room is still said.
  return atHome ? [...lines, ...together(good, (f) => room("bike")(f)[0])] : lines;
}

/** At most three lines with figures: the reasons of an answer (D-037). */
export const threeReasons = (lines) => {
  let figures = 0;
  return lines.filter((line) => !/\d/.test(line) || ++figures <= 3);
};

/**
 * For each flat without a hard sign its name and the tiles' lines of the asked topics, three topics at most. Where that
 * would be more than three lines of figures, one line stands for each topic instead, with every flat in it.
 */
export function askedLines(state, question, skip = []) {
  const tiles = topicsOf(question).filter((topic) => TILE_TOPICS.includes(topic) && !skip.includes(topic)).slice(0, 3);
  if (!tiles.length) return [];
  const flats = listed(state).filter((f) => !hardSign(f));
  const say = (f, topics) => `${f.name}: ${topics.flatMap((topic) => BY_TOPIC[topic](f, question)).join(" ")}`;
  return flats.length * tiles.length <= 3 ? flats.map((f) => say(f, tiles)) : tiles.map((topic) => flats.map((f) => say(f, [topic])).join(" "));
}

// ---- the page's own short answer, where the model gave none (D-037) ----
const YES_NO = /^\W*(?:(?:and|und)\s+)?(?:is|are|can|could|does|do|will|would|has|have|gibt|ist|sind|kann|wird|hat|haben)\b/i;
const ASKS_LOUD = /loud|nois|\blaut|lärm/i;
const PRESENT = ["kitas", "school", "shops", "park", "bars"];
// A yes or a no only for a plain "is there": asked the other way round (far, hard, none, a free place), it would mislead.
const PLAIN_THERE = /^\W*(?:(?:and|und)\s+)?(?:is there|are there|gibt es|gibt['’]s)\b/i;
const OTHER_WAY = /\b(?:no|not|none|far|too|hard|difficult|trouble|kein\w*|nicht|weit|schwer)\b|n['’]t\b/i;
const A_PLACE = /\b(?:free|vacanc\w*|waiting|trouble|hard|difficult|schwer|frei\w*|plätze)\b|\b(?:kita|day ?care|nursery|school)[ -]?(?:place|spot)s?\b|kita-?platz|schulplatz/i;
const BY_DAY = /\b(?:during the day|in the day(?:time)?|daytime|by day|all day|in the (?:morning|afternoon)s?)\b|tagsüber|\b(?:am|bei) tag\b/i;
const AT_NIGHT = /night|nacht|sleep|schlaf/i;
const NEXT = {
  night: "Next: ask which side the bedroom faces, and listen at the viewing.", kitas: "Next: ask the Kitas whether they have a place.",
  school: "Next: ask the school whether this address belongs to it.", bars: "Next: walk past in the evening.", shops: "Next: walk to the shop at the viewing.",
  park: "Next: walk to the park at the viewing.", safety: "Next: walk the street in the evening.", room: "Next: ask the owner, or look at the viewing.",
};
const LOOK = "Next: see the flat and ask the owner what is still open.";

/** Yes, no or it depends for the night, or that the page cannot say. */
function nightSays(flat, question) {
  const bedroom = flat.facts.night_db?.value, sides = either(flat, "night_db");
  if (bedroom === undefined) return sides ? `It depends on which side the bedroom faces: ${sides.join(" or ")} dB outside at night.` : "It cannot say how loud it is at night at this flat.";
  const score = utility(DEMANDS.quiet.parts[0], bedroom);
  if (score > 1 / 3 && score < 2 / 3) return "It depends on how lightly you sleep.";
  const quiet = score >= 2 / 3, loud = ASKS_LOUD.test(question);
  return `${quiet !== loud ? "Yes" : "No"}, by this page's scale the night at the bedroom wall is ${quiet ? "quiet" : "loud"}.`;
}

/** Which way the bedroom faces, for a question about the street. */
function facing(flat) {
  const given = flat.got?.side ?? listedSide(flat);
  if (!given) return "It depends on which side the bedroom faces, and the page does not know it yet.";
  return `${given.value === "street" ? "Yes" : "No"}, the bedroom faces the ${given.value} (${saidLine(given)}).`;
}

// A limit of distance or closeness in the question: in metres, NaN where the page has nothing to compare it with (minutes,
// "next door", "directly"), or nothing.
const LIMIT = /(\d+(?:[.,]\d+)?)\s*(km|m|met(?:er|re)s?|min(?:ute[ns]?|utes|s)?)\b|\bnext door\b|\bdirectly\b|\bright (?:next|by|outside)\b|\bnebenan\b|\bdirekt\b/i;
function limitOf(question) {
  const found = LIMIT.exec(question);
  if (!found) return undefined;
  const [, number, unit = ""] = found;
  return !number || /^min/i.test(unit) ? NaN : Number(number.replace(",", ".")) * (/^km$/i.test(unit) ? 1000 : 1);
}

/** nearSays() with a limit: the figure is compared with it, or there is no yes. */
function withinSays(value, topic, limit) {
  if (topic === "kitas") {
    if (value == null) return "";
    if (limit >= 500 && value) return "Yes, there are Kitas nearby.";
    if (limit <= 500 && !value) return "No, the city's register shows no Kita within 500 m.";
    return "It does not know whether there is a Kita that close: it has only the count within 500 m.";
  }
  if (topic === "bars") return "It does not know whether there is a bar or pub that close.";
  const first = topic === "school" ? value : value?.[0], what = topic === "park" ? "park" : topic === "school" ? "primary school of this address" : "shop";
  if (!first) return "";
  const far = `the ${topic === "school" ? "" : "nearest "}${what} is ${first.metres} m away in a straight line.`;
  return Number.isNaN(limit) ? `It depends on how close you need it: ${far}` : `${first.metres <= limit ? "Yes" : "No"}, ${far}`;
}

/** Yes or no for one thing a tile shows near the house, or nothing where there is no figure. */
function nearSays(flat, topic, limit) {
  const value = cityOf(flat)[topic === "park" ? "parks" : topic]?.value;
  if (limit !== undefined) return withinSays(value, topic, limit);
  if (topic === "kitas") return value == null ? "" : value ? "Yes, there are Kitas nearby." : "No, the city's register shows no Kita within 500 m.";
  if (topic === "school") return value ? "Yes, this address has a primary school." : "";
  if (topic === "bars") return (cityOf(flat).hints ?? []).some((h) => /\b(?:bar|pub|club)s?\b/i.test(h.text)) ? "Yes, there are bars or pubs nearby." : "";
  const [first] = value ?? [], what = topic === "park" ? "park" : "shop";
  return !first ? "" : first.metres <= 1000 ? `Yes, there is a ${what} nearby.` : `It depends on how far you want to go to a ${what}.`;
}

// Which way the rent question asks: whether it is too high, or whether it is fair.
const ASKS_HIGH = /too (?:high|much)|expensive|overpriced|overpaying|\babove\b|teuer|zu hoch/i;
const ASKS_FAIR = /\bfair(?:ly)?\b|reasonable|\bok(?:ay)?\b|\binside\b|\bwithin\b|in (?:the )?range|angemessen/i;
/** Yes or no for the rent against the official range, read by the question's direction. */
function rentDirect(flat, question) {
  const high = ASKS_HIGH.test(question);
  if (high === ASKS_FAIR.test(question)) return "";
  const where = rentWords(flat)?.check.distance.position;
  if (!where) return `It does not know whether the rent is ${high ? "too high" : "fair"}.`;
  if (!["inside", "above", "below"].includes(where)) return "It depends on what is still unknown about the flat.";
  return `${high === (where === "above") ? "Yes" : "No"}, it is ${where} the official range.`;
}

const EACH = "It depends on which flat you mean.";
const named = (flats) => flats.map((f) => f.name).join(" and ");
const THING = { kitas: "Kitas", school: "a school", shops: "a shop", park: "a park", bars: "bars or pubs" };

/** The first sentence for a yes or no question about all flats, from the figures the tiles show, or nothing. */
export function eachSays(state, question) {
  const good = listed(state).filter((f) => !hardSign(f));
  if (!good.length || !YES_NO.test(question) || /\bwhich\b|\bwelche/i.test(question)) return "";
  const asked = topicsOf(question), [topic] = asked, other = OTHER_WAY.test(question);
  // The rent and the warnings are on the page under other words than a topic's.
  if (!asked.length) return ASKS_SAFETY.test(question) || ASKS_FAIR.test(question) || ASKS_HIGH.test(question) ? EACH : "No source here says that about your flats.";
  if (asked.length > 1 || other) return EACH;
  if (topic === "pets") {
    const value = (f) => (f.got?.pets && f.got.pets.source !== "listing" ? f.got.pets.value : /says (yes|no) to pets/.exec(listedPets(f))?.[1]);
    const yes = good.filter((f) => value(f) === "yes");
    if (yes.length) return `Yes, by what this page has read: ${named(yes)}.`;
    return good.every((f) => value(f) === "no") ? "No, by what this page has read none of them allows pets." : "No source here says that one of them allows pets.";
  }
  if (Object.hasOwn(ROOMS, topic) && (topic !== "bike" || BIKE_ROOM.test(question))) {
    const [what, mention] = ROOMS[topic], found = good.filter((f) => mention.test(f.text ?? ""));
    return found.length ? `No source here says for certain: the listing of ${named(found)} mentions ${what}, unchecked.` : `No source here says whether one of them has ${what}.`;
  }
  if (topic === "rent") {
    const says = good.map((f) => rentDirect(f, question)), yes = good.filter((_, i) => says[i].startsWith("Yes"));
    if (yes.length) return `Yes, for ${named(yes)}.`;
    return says.every((s) => s.startsWith("No")) ? "No, not for any of them." : EACH;
  }
  if (!PRESENT.includes(topic)) return EACH;
  if (A_PLACE.test(question)) return "It does not know whether there is a free place near one of them.";
  if (!/\b(?:any|is there|are there|gibt|has|have)\b/i.test(question)) return EACH;
  const says = good.map((f) => nearSays(f, topic, limitOf(question))), yes = good.filter((_, i) => says[i].startsWith("Yes"));
  if (yes.length) return `Yes, near ${named(yes)}.`;
  if (says.every((s) => s.startsWith("No"))) return "No, not near any of them.";
  return says.every((s) => !s) ? `No source here says whether there are ${THING[topic]} near them.` : EACH;
}

/** The direct answer, at most three reasons and one next step. lines: flatLines() of this flat and question. */
export function shortAnswer(flat, question, lines) {
  // Bars asked together with the night are part of the night's question.
  const asked = topicsOf(question).filter((t, _, all) => t !== "bars" || !all.includes("night")), [topic] = asked, three = (list) => list.slice(0, 3);
  const unknown = lines.find((line) => line.startsWith("No source here says"));
  if (unknown) return [`${unknown.split(":")[0]}.`, ...three(lines.filter((line) => line !== unknown)), NEXT.room];
  let first = "";
  if (asked.includes("night") && BY_DAY.test(question) && !AT_NIGHT.test(question)) first = "It does not know how loud it is in the day: it has only night figures.";
  else if (FACES_STREET.test(question)) first = facing(flat);
  else if (asked.length > 1 && asked.some((one) => [...PRESENT, "safety", "night"].includes(one))) first = "It depends on what matters most to you.";
  else if (YES_NO.test(question)) {
    if (topic === "night") first = nightSays(flat, question);
    else if (PRESENT.includes(topic)) {
      const limit = limitOf(question);
      const plain = (PLAIN_THERE.test(question) || limit !== undefined) && !OTHER_WAY.test(question) && !A_PLACE.test(question);
      if (plain) first = nearSays(flat, topic, limit);
      else if ((topic === "kitas" || topic === "school") && A_PLACE.test(question)) first = `It does not know whether ${topic === "kitas" ? "a Kita here" : "the school"} has a free place.`;
      else first = "It depends on how far you want to walk.";
    }
    else if (topic === "safety") first = "It depends on what you mean by safe.";
    else if (topic === "rent") first = rentDirect(flat, question);
  }
  const next = NEXT[topic] ?? LOOK;
  return first ? [first, ...three(lines), next] : [lines[0], ...three(lines.slice(1)), next];
}

// ---- what of the model's words stands ----
// D-027: all of them but a claim of an action and the repeated paragraph about signs. A sentence that the page's line makes
// wrong stays, under the line that says the AI model wrote it.
/** A sentence that warns against paying, transferring or sending an ID or documents. */
export const WARNS_PAYING = /\b(?:do not|don['’]t|never|nicht|nie|kein\w*)\b[^.!?\n]{0,60}\b(?:pay\w*|transfer\w*|send\w*|wire\w*|money|deposit|id|passport|documents?|bank\w*|iban|card details|kontodaten|überweis\w*|zahl\w*|geld|kaution|ausweis)\b/i;

const CLAIM = /\b(?:i|we)(?:\s+have|['’]ve)?\s+(?:already\s+|just\s+|now\s+)?(?:sent|contacted|asked|messaged|e-?mailed|booked|reached out|scheduled|forwarded|(?:written|wrote) to|arranged (?:a|the|your) (?:viewing|visit|appointment|meeting|call))\b|\b(?:message|request|question|e-?mail)\b[^.!?\n]{0,30}\b(?:(?:has been|was) (?:sent|delivered|forwarded)\b|is (?:sent|delivered|forwarded)\b(?! (?:only )?(?:after|once|when|if)\b))|\b(?:owner|landlord|company|agent)\b[^.!?\n]{0,20}\b(?:has been|was) (?:contacted|asked|informed|notified|messaged)\b|\bich habe\b[^.!?\n]{0,60}\b(?:geschickt|gesendet|gefragt|angefragt|kontaktiert|angeschrieben|gebucht|geschrieben|vereinbart)\b/i;
/** The words as they are read, without the marks that draw them bold, as code or as a link: "I have **sent** it" is "I have sent it". */
// Only the tags that draw words go whole. Of any other angle brackets the words between them stay.
export const bare = (words) => words.replace(/\]\([^)\n]{0,500}\)|<\/?(?:a|b|br|code|del|em|i|mark|s|span|strong|u)(?:\s[^>\n]{0,500})?\/?>|[*_~`[\]\\<>]/gi, "");
/** True for a sentence that says somebody was written to, asked or booked. */
export const claimsAction = (sentence) => CLAIM.test(bare(sentence));

// The warning about paying and sending an ID is no part of this list: code never takes it away (security review of fa1b431).
const PARAGRAPH = /^\W*(?:no signs? (?:was|were) found|that proves nothing|i cannot say whether (?:a|the|this) flat is safe|is the flat really on offer)\b[^.!?]{0,20}[.!?]?\W*$/i;
export const isBoilerplate = (sentence) => PARAGRAPH.test(bare(sentence));

/** The reply without the sentences that `drop` takes, line by line. */
export function without(reply, drop) {
  const blocks = reply.split(/\n\s*\n/).map((block) => block.split("\n").flatMap((line) => {
    // The point after "Mr." or "Dr." ends no sentence.
    const parts = line.split(/(?<=[.!?])(?<!(?<!\p{L})(?:mr|mrs|ms|dr|hr|fr|prof)\.)\s+/iu), left = parts.filter((s) => !drop(s));
    if (left.length === parts.length) return [line];
    // "2. I have asked the owner." without its sentence is not left as a bare "2."
    return left.length && !/^\s*(?:[-*+•>#]+|\d+[.)])\s*$/.test(left.join(" ")) ? [left.join(" ")] : [];
  }).join("\n"));
  return blocks.filter((block) => block.trim()).join("\n\n");
}
