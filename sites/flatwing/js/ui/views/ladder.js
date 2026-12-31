// The ladder of one dashed button: what was looked up, the owner's site behind a consent card, and always
// the message and a place for the reply (BH-009 to BH-015). The behaviour is in ../../../flows/ladder.test.mjs.
import { addressOf, lineOf } from "../../directory.js";
import { answerOf, LABELS, NOT_LISTED, NOT_LOADED } from "../../ladder.js";
import { write_message } from "../../message.js";
import { waiting } from "../heard.js";
import { quotesOf, thisFlat } from "../../read_input.js";
import { cardNumber, checkFlat, messageNumber, noData, showsRefusal } from "../store.js";
import { day, esc } from "./html.js";
import { icon } from "./icons.js";
import { RENT_TITLES } from "../../rent_questions.js";
import { rentBack } from "./rent.js";
import { ASKING_CARD, askingLine, askingSites } from "../asking.js";
import { whoLine } from "./who.js";
import { noDataAnswer, QUESTIONS } from "./owner.js";
import { ownerAnswerView } from "./owner_answer.js";
import { askRow, signRow, verdict } from "./signs.js";

const src = (text) => `<p class="src">${esc(text)}</p>`;

/**
 * The site behind a consent card, from our own directory line: nothing of the site is read before "Send it".
 * "" for a line that is not there.
 */
export function aboutSite(line) {
  if (!line?.page) return "";
  const { host } = new URL(addressOf(line));
  return `${line.demo ? "Demo company, not a real landlord. " : ""}Site: ${line.domain}${host === line.domain ? "" : `, asked at ${host}`}. On our checked list: ${line.source}, checked by ${line.checked_by}, ${day(line.date)}.`;
}

function consent(flat, { consent: { sentence }, owner }) {
  return `<p><b>Ask ${esc(owner.name)}?</b></p><p class="sent out">${esc(sentence)}</p>
${src(aboutSite(owner))}
${src(`Only the flat number ${flat.ref} is sent. Nothing is sent before you agree.`)}
<button class="big a" data-action="send">Send it</button><button class="big q" data-action="decline">Do not send</button>`;
}

const answerSite = () => lineOf((line) => line.kind === "answers");

function cardConsent(flat, code) {
  return `<p><b>Open the answer card?</b></p><p class="sent out">${esc(code)}, listing ${esc(cardNumber(flat))}</p>
${src(aboutSite(answerSite()))}
${src("Only this code and the listing number are sent to Flatwing's answers site. Nothing is sent before you agree.")}
<button class="big a" data-action="card-send">Send it</button><button class="big q" data-action="card-decline">Do not send</button>`;
}

// Another way to ask, under a line the visitor opens: one main action is shown at a time.
const fold = (title, open, body) => `<details${open ? " open" : ""}><summary class="lnk">${title}</summary>${body}</details>`;

// Where an owner gets such a code: the answer card site. Only the visitor's press opens it.
const noWebsite = (site = answerSite()) => (site?.page ? `<p class="src">An owner without a website can <a href="${esc(new URL(site.page).origin)}" target="_blank" rel="noopener">make an answer card</a>.</p>` : "");

/** A card belongs to a listing number, so only a flat that has one can take a code (BH-029). */
function codeBox(flat, { code, sending, said, told }) {
  if (sending === "card") return askingLine(ASKING_CARD);
  if (code && cardNumber(flat)) return cardConsent(flat, code);
  // What the page says about a code, or a number that was just typed, is followed by the field for it.
  const open = flat.numberTyped || (!told && /\bcode\b|\bcard\b|answers site/i.test(said ?? "")); // told: what a trial card did
  if (!cardNumber(flat)) return fold("A code from the chat? First type the listing number", open || Boolean(code), `${code ? `<p class="say" role="status">The number of the listing is needed for the card ${esc(code)}.</p>` : ""}<input id="adno" autocomplete="off" aria-label="Listing number">
<button class="big q" data-action="adno">Use this number</button>`) + noWebsite();
  return fold("A code from the chat? (FW-XXXX)", open, `<input id="code" autocomplete="off" autocapitalize="characters" aria-label="A code from the chat? (FW-XXXX)">
<button class="big q" data-action="code">Open the card</button>`) + noWebsite();
}

// The lines of a listing that speak about a question. They are shown as the listing's words, never counted as an answer.
const ABOUT = {
  side: /schlafzimmer|schlafraum|hofseite|zum (?:innen)?hof|zur stra(?:ß|ss)e|stra(?:ß|ss)enseite|bedroom|courtyard|\byard\b/i,
  pets: /haustier|tierhaltung|\bkatzen?\b|\bhunde?\b|\bpets?\b|\bcats?\b|\bdogs?\b/i,
  viewings: /besichtig|viewing/i,
  heating: /heizung|fernwärme|\bheating\b/i,
  built: /baujahr|\bbj\.|erbaut|gebaut|\bbuilt\b|altbau (?:von|aus)/i,
  furnished: /möbliert|\bfurnished\b/i,
};

/** What was looked up (SPEC section 3, step 1). */
function lookedUp(flat, fact) {
  // Whether the flat is on offer is the thing in question: its own listing cannot tell.
  if (fact === "genuine") return "<p>A listing cannot show this about itself. The city's data does not answer it.</p>";
  if (!flat.text) return "<p>There is no listing text for this flat, and the city's data does not answer this.</p>";
  const lines = ABOUT[fact] ? quotesOf(thisFlat(flat.text), ABOUT[fact]) : [];
  return lines.length
    ? `<p>The listing says:</p>${lines.map((l) => `<p>“${esc(l)}”</p>`).join("")}${whoLine({ source: flat.sample ? "The sample listing, invented" : "The listing you pasted", date: "not checked" })}${src("Flatwing does not count this as an answer. The city's data does not answer it.")}`
    : "<p>Flatwing found no line about this in the listing text. The city's data does not answer it.</p>";
}

/** What was said in the replies to this question (data-reply: the one just read, which the page brings into view), with the signs and questions their words raise now (BH-041). */
function replied(flat, fact, heard) {
  const mine = (flat.replies ?? []).filter((r) => r.fact === fact);
  if (!mine.length) return "";
  const { signs, ask } = checkFlat(flat);
  const theirs = (s) => s.from === "reply" && mine.some((r) => r.words.includes(s.quote));
  const quotes = mine.filter((r) => r.clear).map((r) => `<p${heard === "quote" && r === mine.at(-1) ? " data-reply" : ""}>The owner wrote: “${esc(r.words)}”</p>${whoLine({ source: "message", label: LABELS.message, date: r.date })}`).join("");
  const rows = signs.filter(theirs).map(signRow(flat)).join("") + ask.filter(theirs).map(askRow).join("");
  return quotes + (rows ? `<div class="fit">${rows}</div>` : "");
}

const floors = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), n ? `Floor ${n}` : "Ground floor"]);
const YES_NO = [["is-yes", "Yes"], ["is-no", "No"]]; // not "yes" and "no": those answer "I read: ... Right?"
const CHOICES = {
  genuine: [["is-yes", "Still free"], ["is-no", "Taken"]], side: [["yard", "Bedroom on the yard"], ["street", "Bedroom on the street"]],
  pets: [["is-yes", "Pets are fine"], ["is-no", "No pets"], ["Cat: yes. Dogs: no.", "Cat yes, dogs no"], ["Cat: no. Dogs: yes.", "Cat no, dogs yes"]],
  heating: YES_NO, furnished: YES_NO, floor: floors,
};
const pick = (id, words, kind = "q") => `<button class="big ${kind}" data-action="heard" data-id="${esc(id)}">${esc(words)}</button>`;

/** A read value in a few words, as the question to the visitor names it. */
function readAs(fact, value) {
  if (fact === "pets") return /:/.test(value) ? value.replace(/:/g, "").replace(/\.$/, "").replace(/\./g, ",").toLowerCase() : `pets ${value}`;
  if (fact === "side") return `bedroom on the ${value}`;
  if (fact === "floor") return value ? `floor ${value}` : "ground floor";
  if (fact === "built") return `built in ${value}`;
  if (fact === "exception") return RENT_TITLES.exception[1][value].toLowerCase();
  return `${fact === "genuine" ? "still free" : fact} ${value}`;
}

/** The reply as the owner wrote it, all of it, the words of the value marked: a "not" anywhere in it can be seen. */
const quoted = (reply, words) => reply.split(words).map(esc).join(`<mark>${esc(words)}</mark>`);

/** What waits for the visitor's word about a pasted reply (ui/heard.js). */
function heardView(state, flat, fact) {
  const heard = waiting(state, flat.id, fact);
  if (!heard) return "";
  const note = `${heard.replaced ? "<p>This reply replaces the one you pasted before for this question.</p>" : ""}${heard.restored ? "<p>Not read yet: this reply still waits for your word.</p>" : ""}`;
  // A long reply stands in a box that scrolls (tabindex: also with the keyboard).
  const long = heard.reply.length > 300 ? ' whole" tabindex="0' : "";
  // The box cuts a long reply off: the line above it says that it scrolls (taste review of ddd1f6c).
  const scrolls = long ? "<p>The reply is long. Scroll inside the box to read all of it.</p>" : "";
  if (heard.value !== null) {
    const asked = fact === "viewings" || !(fact in CHOICES || ["built", "exception"].includes(fact)) ? `I read these words as the answer. Right?` : `I read: ${readAs(fact, heard.value)}. Right?`;
    return `<div class="heard" data-reply>${note}<p role="status"><b>${esc(asked)}</b></p>${scrolls}<p class="src${long}">From the reply: “${quoted(heard.reply, heard.words)}”</p>${pick("yes", "Yes", "a")}${pick("no", "No")}</div>`;
  }
  const values = fact === "exception" ? Object.entries(RENT_TITLES.exception[1]) : CHOICES[fact];
  const choice = fact === "built" ? `<input id="heard-year" inputmode="numeric" aria-label="Year the house was built"><button class="big q" data-action="heard-year">Use this year</button>`
    : values ? values.map(([id, words]) => pick(id, words)).join("") : pick("words", "Keep these words as the answer");
  const whose = heard.own ? "the AI model with your own key" : "the free AI model";
  if (heard.offer) {
    return `<div class="heard" data-reply>${note}<p role="status">Flatwing could not read this reply itself.</p>${scrolls}<p class="src${long}">The reply: “${esc(heard.reply)}”</p>
<button class="big q" data-action="heard-model">Send these words to ${whose}</button>
<p>Or tap what the reply says. No model is used, and nothing counts before your tap.</p>${choice}</div>`;
  }
  return `<div class="heard">${note}${heard.asking ? `<p role="status">Asking ${whose} to read these words.</p>` : ""}<p>Tap what the reply says, or leave it open. Nothing counts before that.</p>${choice}</div>`;
}

export function ladderView(state, flat) {
  const card = state.card;
  if (state.panel !== "ask" || card?.flat !== flat.id) return "";
  const { fact } = card;
  const rent = RENT_TITLES[fact];
  const [, title, , words] = QUESTIONS.find(([id]) => id === fact) ?? (rent ? [fact, rent[0], null, rent[1]] : [fact, "Which floor?", null, {}]); // no button: an agent asked
  const header = `<div class="pan"><header><b>${title}</b><button class="x" data-action="shut" aria-label="Close">${icon("no")}</button></header>`;
  // D-015: without an owner and a listing there is nothing to send and nothing to copy.
  if (noData(flat, fact)) return `${header}${noDataAnswer(fact)}${rentBack(flat, fact)}</div>`;
  const got = answerOf(flat, fact); // the listing's word is shown as its own lines
  // A claim or a kept quote leaves the question open: only then is the owner's site still worth asking.
  const settled = got && (flat.closed?.[fact] || got.source === "site" || got.source === "card");
  const answer = got
    ? `<p><b>${esc(words[got.value] ?? got.value)}</b></p>${whoLine(got)}${got.note ? `<p>${esc(got.note)}</p>` : ""}`
    : lookedUp(flat, fact);
  // Next to the owner's answer, under what the answer changed (BH-273).
  const asOwner = got?.source === "site" || got?.source === "card" ? ownerAnswerView() : "";
  // A listing can name a site or a company that is not in the directory. Neither is opened.
  const { domain, label } = card.unchecked ?? {};
  const unlisted = card.unlisted ? NOT_LISTED : "";
  const unchecked = domain ? `<p>${esc(domain)}: ${esc(label)}. Flatwing does not ask it or open it. ${unlisted}</p>` : unlisted && `<p>${unlisted}</p>`;
  // A code on a listing without a number waits for the number: nothing of the card can be sent yet.
  const code = cardNumber(flat) ? card.code : undefined;
  const site = code || card.sending === "card" ? "" : card.sending ? askingLine(askingSites([{ name: card.owner.name, refs: [flat.ref] }])) : card.consent && !settled && !card.declined ? consent(flat, card) : "";
  const { german, meaning } = write_message({ ref: messageNumber(flat) }, fact);
  // The message is the main step when no site or card is waiting to be asked and no answer is in yet.
  const first = !site && !code && !card.sending && !settled;
  // While "Right?" waits, its "Yes" is the one amber button.
  const right = (waiting(state, flat.id, fact)?.value ?? null) !== null;
  const message = `<p class="sent out">${esc(german)}</p>${src(meaning)}
<button class="big ${first && !right ? "a" : "q"}" data-action="copy">Copy the message</button>`;
  const reply = `<textarea id="reply" rows="3" aria-label="Paste the reply here"></textarea>
<button class="big" data-action="read">Read it</button>`;
  return `${header}
${showsRefusal(state, flat) ? verdict(checkFlat(flat)) : ""}${answer}${rentBack(flat, fact)}${asOwner}${replied(flat, fact, card.heard)}${unchecked}${card.unloaded ? `<p role="status">${NOT_LOADED}</p>` : ""}${card.said ? `<p class="say" role="status"${card.heard === "sentence" ? " data-reply" : ""}>${esc(card.said)}</p>` : ""}${heardView(state, flat, fact)}${site}
${first ? `<span class="lab">Ask the owner with this message</span>${message}` : ""}
${codeBox(flat, card)}
${first ? "" : fold("Ask the owner with this message", false, message)}
${fold("Paste the reply here", flat.replies?.some((r) => r.fact === fact), reply)}</div>`;
}
