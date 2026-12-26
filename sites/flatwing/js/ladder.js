// The ladder for an unknown fact (SPEC section 3): look it up, then ask the owner's site, and the
// message and the reply are always offered. Pure code: the partner is passed in as context.ask, and
// nothing is sent before the visitor has seen the sentence and context.consent is true.
import { isDate } from "./directory.js";
import { OTHER_FLATS } from "./read_input.js";
import { isRentFact, RENT_UNIT, rentValue } from "./rent_questions.js";

/** BH-016: what every way of asking says without a network. */
export const NEEDS_CONNECTION = "Asking needs a connection. Nothing was sent.";

/** What the page says about a company that a listing names and data/directory.json does not. */
export const NOT_LISTED = "This company is not on our checked list, so Flatwing does not ask it.";

/** What the page says when data/directory.json could not be read: then nobody is known to be on the list or off it. */
export const NOT_LOADED = "The list of checked sites could not be loaded, so nothing was asked.";

export const LABELS = {
  site: "from the company's own site",
  card: "by the person who runs this listing",
  message: "by message, not checked",
  trial: "trial card, not a real owner", // "Try it as the owner": the visitor answered it himself
  unchecked: "address from the listing, not checked",
};

// A clear answer to a fact with no question of its own: yes or no, a number, or a date with or without a time.
const MONTHS = "januar|january|februar|february|märz|march|april|mai|may|juni|june|juli|july|august|september|oktober|october|november|dezember|december";
const TIME = "(?:T|,? )(?:(?:um|at) \\d{1,2}(?:[.:]\\d{2})?(?: ?(?:uhr|am|pm))?|\\d{1,2}(?:[.:]\\d{2}(?: ?(?:uhr|am|pm))?| ?(?:uhr|am|pm)))";
const DATE = `(?:(?:am|on) )?(?:\\p{L}{2,10}\\.?,? )?(?:(?:am|on|den|the) )?\\d{1,4}(?:[-.:]\\d{1,2})?(?:[-.]\\d{0,4})?(?: (?:${MONTHS})(?: \\d{4})?)?(?:${TIME})?`;
const CLEAR = new RegExp(`^(?:(?:(?:cat|dogs|small pets): (?:yes|no)(?:\\. |$))+|yes|ja|(?:no|nein)(?:, (?:leider nicht|unfortunately not|sorry))?|${DATE})$`, "iu");
export const isClear = (value) => CLEAR.test(String(value).normalize("NFC").replace(/(?<![.!])[.!]+$/, ""));

// What a site's check_unit can tell (docs/agent/CONTRACTS.md): its field and the sentence the visitor reads.
const UNIT = {
  genuine: ["known", "Is it really on offer?"],
  side: ["bedroom", "Does the bedroom face the street or the yard?"],
  floor: ["floor", "Which floor is it on?"],
  pets: ["pets", "Are pets allowed?"],
  viewings: ["viewings", "When can it be viewed?"],
  ...RENT_UNIT,
};

// An address in a listing: with http or www, or a bare name with a common ending. Not the part of an email.
// In a link, what stands before "@" is not the host: a browser opens what comes after it.
const ENDINGS = "de|com|net|org|info|eu|io|berlin|example|online|shop|site|website|xyz|biz|app|immo|homes|estate|apartments|rentals|live|store|club|link|click|co|me|at|ch|uk|ru";
const HOSTS = new RegExp(
  "(?<![@\\p{L}\\d.-])(?:https?:\\/\\/(?:[^\\s\\/\\\\?#]*@)?(?:www\\.)?([\\p{L}\\d.-]+)|www\\.([\\p{L}\\d.-]+)|" +
    `((?:[\\p{L}\\d-]+\\.)+(?:${ENDINGS}))(?![\\p{L}\\d@-]))`,
  "giu",
);

// A missing space after a full stop ("Lage.Shop im Haus") is a typing slip, not an address: a word that can open
// a sentence, and the sentence goes on. Domain names ignore case, so every other dot stays part of an address:
// "Wohnung.De", "Wohnung.Shop/7", "auf Wohnung.Shop" at the end, and all that follows a name that is one already.
const OPENERS = "At|App|Apartments|Berlin|Click|Club|Co|Estate|Homes|Immo|Info|Link|Live|Me|Net|Online|Rentals|Shop|Site|Store|Website";
const ANY_CASE = ENDINGS.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
const SLIP = new RegExp(`(?<!(?:\\/\\/|[wW]{3}\\.)\\S*)(?<!\\.(?:${ANY_CASE}))\\.(?=(?:${OPENERS})[,:]?[^\\S\\n]+[\\p{L}\\d])`, "gu");

// A company's name does not make it the owner where the listing says that the flat is not the company's: it says
// that it is private, it denies the name, or it names the company for the house next door (BH-010).
const PRIVATE = /(?<!\p{L})(?:(?:von|sondern) privat|privat (?:von|vermietet)|vermietet privat|privatvermieter(?:in)?|privatanbieter(?:in)?|anbieter: privat|private landlord)(?!\p{L})/iu;
const NOT_THEIRS = "(?<!\\p{L})(?:(?:nicht|kein\\p{L}*|not)(?:[^\\S\\n]+\\p{L}+){0,3}[^\\S\\n]+|(?:Nachbarhaus|Nachbargebäude|(?:building|house) next door)(?!\\p{L})[^.!?\\n]*?)";
function names(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(NOT_THEIRS + escaped, "giu"), " ").toLowerCase().includes(name.toLowerCase());
}

// Where this flat's part of a pasted page ends: at a heading over other offers. A line that starts with its words
// is one, unless it is a sentence (it ends with one full stop) or a menu (two "|" or more). In the middle of a
// line it needs a colon or the end of the line. The provider's own "other ads" can stand above this flat's owner.
const HEAD = /\(.*\)/.exec(OTHER_FLATS.source)[0] + "(?!\\s+(?:des|dieses|desselben) (?:Anbieters|Vermieters))";
const MORE = "(?:[^\\S\\n]+[^\\s.,:;!?()|/]+){0,6}";
const COUNT = "[^\\S\\n]*(?:\\(\\d+\\))?[^\\S\\n]*";
const LINE = `^[^\\p{L}\\n]*${HEAD}(?![^\\n|]*\\|[^\\n|]*\\|)(?![^\\n]*(?<!\\.)\\.[^\\S\\n]*$)`;
const OTHERS = new RegExp(`${LINE}|${HEAD}(?:${MORE}${COUNT}:(?!\\S)|${COUNT}$)`, "gimu");

const PROVIDER = "^[^\\p{L}\\n]*(?:(?:anbieter|vermieter|provider|landlord):|(?:vermietung durch|managed by|let by)(?=\\s))[^\\S\\n]*";
/** A line of its own that names this company as the provider. It holds whatever the other lines say (BH-009). */
function provides(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${PROVIDER}${escaped}(?!\\p{L})`, "imu").test(text);
}

// A provider that is a company by its name. "Vermieter: Frau Weber" is a person, and the page says nothing about her.
const FIRM = /(?<!\p{L})(?:gmbh|mbh|ag|kg|ohg|ug|gbr|se|eg|e\.\s?g\.|ltd|inc|homes|living|apartments|properties|immobilien|wohnen|\p{L}*(?:verwaltung|gesellschaft|genossenschaft|wohnungsbau|wohnbau|makler))(?!\p{L})/iu;
/** The company that a line of its own names as the provider, whether it is listed or not. */
const providerNamed = (text) => [...text.matchAll(new RegExp(`${PROVIDER}([^\\n]{2,80})`, "gimu"))].map((m) => m[1].trim()).find((name) => FIRM.test(name));

/** The page down to the first such heading that has something above it. */
function thisPart(listing) {
  const cut = [...listing.matchAll(OTHERS)].find((m) => /[\p{L}\d]/u.test(listing.slice(0, m.index)));
  return cut ? listing.slice(0, cut.index) : listing;
}

const labelled = (answer) => (LABELS[answer.source] ? { ...answer, label: LABELS[answer.source] } : answer);

/** The partner's reply, or a failure once the time limit is over (BH-013). */
function within(ms, reply) {
  let timer;
  const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("no answer in time")), ms)));
  return Promise.race([reply, late]).finally(() => clearTimeout(timer));
}

/**
 * A company's answer is text from outside and reaches the page and the assistant: text only, at most 300 characters,
 * no control characters. The floor is a number by the contract of check_unit.
 */
function heard(field, value) {
  if (field === "floor" && Number.isInteger(value)) return value;
  if (field === "bedroom") return value === "street" || value === "yard" ? value : null; // the contract's two words
  if (isRentFact(field)) return rentValue(field, value);
  if (typeof value !== "string") return null;
  return value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 300) || null;
}

/** The answer a flat holds that somebody gave. What its listing says is shown, but it answers nobody's question. */
export const answerOf = (flat, fact) => (flat.got?.[fact]?.source === "listing" ? undefined : flat.got?.[fact]);

/** One answer with its owner and date, or what is left to do. Never throws because of a partner. */
export async function climb(flat, fact, { owners: given = [], listing = "", open = {}, published = {}, consent = false, ask, limit = 10_000, today = new Date().toISOString().slice(0, 10) } = {}) {
  const lines = given ?? []; // null: the list was not read
  const owners = lines.filter((o) => (o.kind ?? "landlord") === "landlord"); // the directory also lists sites that let no flat
  const text = thisPart(listing); // a company or a link under "other listings" is not about this flat
  const hosts = [...text.replace(SLIP, ". ").matchAll(HOSTS)].map((m) => (m[1] ?? m[2] ?? m[3]).toLowerCase().replace(/\.+$/, ""));
  const on = (host, o) => host === o.domain || host.endsWith(`.${o.domain}`);
  // The owner is one on our list that the listing names. Its address comes from the list, never from the listing.
  const owner =
    owners.find((o) => provides(text, o.name)) ??
    (PRIVATE.test(text) ? undefined : owners.find((o) => names(text, o.name) || hosts.some((h) => on(h, o))));
  const stranger = hosts.find((h) => !lines.some((o) => on(h, o)));
  const unlisted = !given || owner || PRIVATE.test(text) ? undefined : providerNamed(text);

  const result = {
    steps: ["lookup"],
    offers: ["message", "reply"],
    answer: null,
    consent: null,
    unchecked: stranger ? { domain: stranger, label: LABELS.unchecked } : unlisted ? { name: unlisted } : null,
  };
  // Only this says "not on our checked list" (NOT_LISTED). No consent card can also mean an answer is in, or no flat number.
  if (unlisted) result.unlisted = true; // only a company that the listing names, never a link alone

  // What settle() stored counts if it settled its question. About a fact with no question it counts if a site or a
  // card said it, or if it came by message and is clear.
  const got = answerOf(flat, fact);
  const counts = ["site", "card"].includes(got?.source) || (["message", "trial"].includes(got?.source) && isClear(got.value));
  const stored = got && (flat.closed?.[fact] || (counts && !flat.open?.some((q) => q.id === fact)));
  const read = flat.facts?.[fact];
  const data = open[fact];
  // Nothing said for all of a company's flats can tell that this one is on offer.
  const shown = fact === "genuine" ? null : published[owner?.domain]?.[fact];
  if (stored) result.answer = got;
  else if (read?.value != null) result.answer = labelled(read);
  else if (data?.value != null) result.answer = { value: data.value, source: "open", by: data.source, date: data.date };
  else if (shown?.value != null) result.answer = labelled({ value: shown.value, source: "site", by: owner.name, date: shown.date, note: `${owner.name} says this on its site, not about this flat number.` });
  if (!given && !result.answer && UNIT[fact]) result.unloaded = true; // NOT_LOADED
  if (result.answer || !owner?.agent || !UNIT[fact] || !flat.ref) return result;

  const [field, question] = UNIT[fact];
  const sentence = `Flat ${flat.ref}: ${question}`;
  if (!consent) return { ...result, consent: { domain: owner.domain, sentence } };

  if (globalThis.navigator?.onLine === false) return { ...result, noAnswer: NEEDS_CONNECTION };

  result.steps.push("site");
  try {
    const unit = (await within(limit, ask({ domain: owner.domain, refs: [flat.ref], sentence }))).find((u) => u.ref === flat.ref);
    const date = isDate(unit?.as_of) ? unit.as_of.slice(0, 10) : today;
    // SPEC section 3: a listed company that does not know the flat is a hard sign (answerSigns in fit_city.js).
    if (unit?.known === false) result.company = { name: owner.name, onList: true, knows: false, date };
    const value = fact === "genuine" ? { true: "yes", false: "no" }[unit?.known] : unit?.known ? heard(field, unit[field]) : null;
    if (value != null) result.answer = labelled({ value, source: "site", by: owner.name, date, unit: true });
  } catch (error) {
    // `says` is our own sentence (peer.js), never the other site's. The message is still offered.
    result.noAnswer = error?.says ?? `${owner.name} did not answer. Nothing changed.`;
  }
  return result;
}
