// The kit's assistant on the product page: the kit's templates/site.js with its named places filled in, and the
// visitor's key. The question box of the page (#q, #go) stays the one place to type: it hands a question to the
// kit's own chat, whose answers stand in a panel (Answers). The behaviour is in ../../flows/assistant.test.mjs.
import { approve, page } from "../../agents/page_link.js";
import { directory, lineOf } from "../directory.js";
import { PLAIN } from "../fit_words.js";
import { listed } from "./store.js";
import { FIXED } from "./views/all.js";
import { GUIDE, guideChoice } from "./views/after.js";
import { DESK, deskLine, holdsUnseen, NOT_PUBLIC, UNSEEN } from "./views/fit.js";
import { aboutSite } from "./views/ladder.js";
import { QUESTIONS } from "./views/owner.js";
import { guardMcp, MCP_CLOSED } from "../mcp_guard.js";
import { districtOf, guardTurns, heardIn } from "../rent_agent.js";
import { nearCard, RENT_DIALOGS, rentDetails } from "./rent_desk.js";
import { rentCard } from "./views/rent.js";
import { whoSaid } from "../who_said.js";
import { BUILDERS } from "./views/start.js";
import { guardPartners, guardReplies, ownAnswer } from "./turn.js";
import { exchangeBlock } from "./views/exchange.js";
import { esc } from "./views/html.js";
import { asAsked, claimCard, handingOver, heldBack, holdBack, keptBack, letBy, needless, onlyUnknown, refuse, releaseCard, turnNotes } from "./turn_consent.js";
import { askingAfter, askingSites, FIRST, noModel, statusLine, tooLate, waiting } from "./asking.js";

const SITE = new URL("../../", import.meta.url).href;
// What the kit's runtime needs inside #agent-app. The page has its own key field, so the kit's panels stay hidden.
const SLOTS = `<div data-ns-slot="header" hidden></div><div data-ns-slot="chat"></div><div data-ns-slot="agents" hidden></div><div data-ns-slot="settings" hidden></div>`;
// Where the kit's runtime/byok.js keeps the setup of this tab, and the setups saved in this browser.
const TAB = { key: "nsweb-byok-tab-key", model: "nsweb-byok-model", router: "nsweb-byok-router" };
const LOOSE_KEY = "nsweb-byok-key";
const PROFILES = "nsweb-byok-profiles-v1";

/** The key the runtime would use, read as runtime/byok.js reads it, so that the runtime is not loaded for nothing. */
function storedKey() {
  try {
    if (sessionStorage.getItem(TAB.router) !== null) return sessionStorage.getItem(TAB.key) ?? "";
    const { selectedId, profiles } = JSON.parse(localStorage.getItem(PROFILES)) ?? {};
    return sessionStorage.getItem(LOOSE_KEY) || profiles?.find((p) => p.id === selectedId)?.key || "";
  } catch {
    return ""; // a browser that keeps nothing
  }
}

// The buttons that say no on a card of the kit that waits: a partner's consent card, its window, a missing link.
const SAY_NO = '.ns-consent-actions [data-d="decline"], .ns-consent-actions [data-d="cancel"], .ns-linker-form .ghost';
const sayNo = (card) => {
  for (const button of card.querySelectorAll?.(SAY_NO) ?? []) button.click();
};

const STAYS = "Your budget, your other flats and which one is first stay here.";
// On a partner's card: what keptBack checks (turn_consent.js) and no promise beyond it. With no flat open it makes no exception.
const heldBackLine = (open) => `Other flats, @ and numbers of three digits or more${open ? " (not this flat's)" : ""} stay here.`;

const oneLine = (text) => text.replace(/\s+/g, " ").trim();
const line = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
/** The parts of a source line (js/who_said.js): whose word it is, with its mark (page.css), and what it is. */
function whoParts(from, says) {
  const said = whoSaid(from, says), who = line("span", "who", `${said.who}:`);
  who.dataset.who = said.kind;
  return [who, line("span", "", ` ${said.says}`)];
}
function whoNode(from, says) {
  const node = line("p", "src", "");
  node.append(...whoParts(from, says));
  return node;
}
/** Whose words an answer is: the model's, or the page's own code. */
const wordsOf = (one) => (one.own || one.byPage ? [{ source: "page" }, "answered by its own code, without AI."] : [{ source: one.free ? "free" : "own" }, "it wrote these words. It can be wrong."]);

// How an answer speaks about a figure, by the figure's name in get_comparison, check_listing and address_facts: the words, and
// the number with its unit where it has one.
const EUROS = /\d\s*(?:€|euros?\b|EUR)|(?:€|EUR)\s*\d/i;
const ABOUT = {
  night_noise: [/./, /\d\s*(?:dB|decibels?)\b/i], room_estimate: [/\bwindow|in the room/i, /\d\s*(?:dB|decibels?)\b/i], sun: [/\bsun/i, /\d\s*(?:h|hours?)\b/i], commute: [/./, /\d\s*min(?:ute)?s?\b/i],
  "street robbery": [/robber/i], "break-ins": [/break-?in|burglar/i], "bike theft": [/\bbikes?\b|bicycle/i], "Kitas in 500 m": [/kita|nurser|day ?care/i], school: [/school/i], shop: [/\bshops?\b|supermarket|grocer/i],
  "monthly cost": [/\bcosts?\b|a month|monthly|all in\b/i, EUROS], floor: [/\bfloors?\b/i], heating: [/heating|heated/i, /./],
  // What was answered has no number. A company's "not ours" stands under every answer that speaks of its flat.
  pets: [/\bpets?\b|\bcats?\b|\bdogs?\b/i, /./], side: [/bedroom|\byard\b|street side/i, /./], genuine: [/on offer|available/i, /./], viewings: [/viewing/i, /./], company: [/./, /./], rent_low: [/\brent\b/i, EUROS], rent_official: [/\brent\b/i, EUROS],
};
/**
 * The figures that an answer of the model repeats, as the page gave them in this turn: [{ flat, name, value, from }]. The
 * model's sentence only says which ones: no figure is taken from it. An answer that names no flat is about each of them.
 */
export function figuresIn(text, given) {
  const sentences = text.split(/(?<=[.!?])\s+|\n/);
  const repeats = ({ name }) => { const [about, number = /\d/] = ABOUT[name] ?? []; return about && sentences.some((one) => about.test(one) && number.test(one)); };
  const last = [...new Map(given.map((one) => [`${one.flat} ${one.name}`, one])).values()].filter(repeats);
  const named = last.filter(({ flat }) => text.toLowerCase().includes(flat.toLowerCase()));
  return named.length ? named : last;
}
const PLAIN_NAMES = { night_noise: "Night noise, outside", room_estimate: "Night noise, in the room", sun: "Sun", commute: "Way to the centre", floor: "Floor", heating: "Heating", company: "The company's answer", pets: "Pets", side: "Bedroom side", genuine: "On offer", viewings: "Viewings", rent_low: "Rent", rent_official: "Rent" };
// A model may copy the shape of "figure (source, date)" where it has neither. What it puts there never reaches the screen.
const MISSING = "(?:<(?:source|date)[^<>\\n]*>|\\b(?:source|date) not provided\\b)";
const IN_BRACKETS = new RegExp(`[ \\t]*\\([^()\\n]*${MISSING}[^()\\n]*\\)`, "gi"), LOOSE = new RegExp(`(?:[ \\t]*[,;])?[ \\t]*${MISSING}`, "gi");
export const noPlaceholders = (text) => text.replace(IN_BRACKETS, "").replace(LOOSE, "");
// A reply that talks about its own rules shows working notes. Only a sentence that is nothing but such talk goes: it
// starts with the phrase and ends right after it ("I must mention the warning first."). A sentence that says anything
// before or after it stays whole, a
// warning above all ("I must warn you: do not pay a deposit before you have seen the flat."), and so does one with a figure or a source.
const THING = "(?:(?:the|this|that|these|my|a)\\s+)?(?:warnings?|rules?|signs?|caveats?|limits?|instructions?|it|this|that)";
const DUTY = new RegExp(`^[\\s:]*(?:(?:But|And|So|First|Still|However)[, ]+)?I (?:must|need to|have to|am (?:required|instructed|supposed) to) (?:first |also )?(?:mention|say|note|state|point out|add|include|follow)\\s+(?:${THING}|that there is a (?:warning|rule|sign))(?:\\s+(?:first|here|too|as well))?\\s*[.!?]$`, "i");
const OPENED = /^[\s:]*(?:As instructed|As per my instructions|Per my instructions|According to my instructions)\b[,:]?\s*(?:the|a|this) (?:warnings?|rules?|signs?) (?:comes?|goes?|is|are|stands?) first[.!?]$/i;
const OWN_RULES = /^[\s:]*My (?:instructions|rules) (?:say|tell me|are|require me)(?: to)? (?:start|begin|open|lead) with (?:the|a) (?:warnings?|rules?|signs?)[.!?]$/i;
const SAYS_MORE = /\d|€|\bsource\b/i;
// Sentence by sentence and line by line: the whole of one must be the phrase, from its first word to its last.
export const noSelfTalk = (text) => text.split(/(?<=[.!?])(?=\s)|(?<=\n)/).map((one) =>
  (!SAYS_MORE.test(one) && (DUTY.test(one) || OPENED.test(one) || OWN_RULES.test(one)) ? /^\s*(:?)/.exec(one)[1] : one)).join("");
// The safety answer's labels (flatwing.hocon) are shown as small headings (page.css .ai-label).
// Not in a row of the page: split there, "This page:" would stand alone above the heading.
const LABELS = /(?<!This page:\s*)(Signs found|Compared|Still open|Next):\s*/;
function headed(node) {
  const parts = node.data.split(LABELS);
  if (parts.length === 1 || !node.replaceWith) return;
  node.replaceWith(...parts.map((words, i) => (i % 2 ? Object.assign(document.createElement("b"), { className: "ai-label", textContent: words }) : document.createTextNode(words))));
}
// Words of a model are never a link. A line of a pasted listing, or of another site's answer, can come back through the
// model as "[label](address)", which the kit draws as a link: a scam's own link in Flatwing's panel. The label stays and
// the address stands beside it as plain text, so the visitor sees where it would have led and cannot press it. A
// picture becomes its describing words and is never loaded. (The page's own cards with their sources are added after
// this and keep their links: heardBlock.)
function unlinked(node) {
  const picture = node.tagName === "IMG", words = String((picture ? node.getAttribute?.("alt") : node.textContent) ?? "");
  const to = picture ? "" : String(node.getAttribute?.("href") ?? "");
  return document.createTextNode(to && !words.includes(to) ? `${words} (${to})` : words);
}
function scrub(node) {
  if (node.tagName === "A" || node.tagName === "IMG") return void node.replaceWith?.(unlinked(node));
  if (node.childNodes?.length) return void [...node.childNodes].forEach(scrub);
  const field = typeof node.data === "string" ? "data" : "textContent", clean = noSelfTalk(noPlaceholders(node[field] ?? ""));
  if (clean !== (node[field] ?? "")) node[field] = clean; // an untouched node keeps what the kit holds on it
  if (field === "data") headed(node);
}

// The page's own lines of an answer are the ones js/ui/turn.js names for this turn (one.pageLines), never a line that only reads
// like one: the model's words can be drawn as "This page: ..." through a link or another piece of markdown, and they must
// stay with the model's words, under the line that says who wrote them.
const MARK = "This page:";
const plain = (words) => words.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();
const wordsIn = (nodes) => nodes.map((node) => node.textContent).join("");
/** One line under the page's name. */
function pageRow(words) {
  const said = line("p", "", "");
  said.append(line("b", "", MARK), line("span", "", words));
  return said;
}

/** The page's own answer to a question, line by line without the mark. None where there is no flat to speak of. */
function ownFor(question, at) {
  const state = page?.get();
  if (!state || !listed(state).length) return [];
  return ownAnswer({ ...state, at }, question).split("\n").map((said) => said.slice(MARK.length + 1));
}

/**
 * The kit's bubble in parts, in the order of the answer: [{ own, nodes }], the page's lines apart from the model's
 * words. None where no line of the page stands in it.
 */
function parts(bubble, own) {
  const found = [], raised = [], mine = new Set(own.map(plain));
  const add = (ours, node) => (found.at(-1)?.own === ours ? found.at(-1).nodes.push(node) : found.push({ own: ours, nodes: [node] }));
  for (const block of [...(bubble.childNodes ?? [])]) {
    const rows = [{ nodes: [] }]; // a break starts a row
    for (const node of block.tagName === "P" ? [...block.childNodes] : []) {
      if (node.tagName === "BR") rows.push({ br: node, nodes: [] });
      else rows.at(-1).nodes.push(node);
    }
    for (const row of rows) row.own = mine.has(plain(wordsIn(row.nodes)));
    if (!rows.some((row) => row.own)) {
      add(false, block);
      continue;
    }
    for (let i = 0, end; i < rows.length; i = end) {
      end = i + 1;
      while (end < rows.length && rows[end].own === rows[i].own) end += 1;
      const run = rows.slice(i, end);
      // A line of the page that was added under the model's own paragraph is a warning put back: it goes to the top.
      if (rows[i].own) for (const { nodes } of run) (i ? raised.push(pageRow(wordsIn(nodes).slice(MARK.length))) : add(true, pageRow(wordsIn(nodes).slice(MARK.length))));
      else {
        const words = line("p", "", "");
        words.append(...run.flatMap(({ br, nodes }, n) => (n ? [br, ...nodes] : nodes)));
        add(false, words);
      }
    }
  }
  if (raised.length) found.unshift({ own: true, nodes: raised });
  return found.some((part) => part.own) ? found : [];
}

/**
 * Set the page's lines of a mixed answer apart as the page's, where they stand: after the model's direct answer. The line
 * that says who wrote the other words stands above the first of them. The first node of the answer, or nothing.
 */
function setApart(bubble, own, who) {
  const found = parts(bubble, own);
  if (!found.length) return null;
  const last = found.at(-1), models = found.filter((part) => !part.own);
  const nodes = found.map((part) => {
    if (part === last && !part.own) return bubble;
    const node = line("div", part.own ? "ai-page" : bubble.className, "");
    node.append(...part.nodes);
    return node;
  });
  if (!last.own) bubble.replaceChildren(...last.nodes);
  if (models.length) {
    const below = models.length === 1 && !last.own;
    nodes.splice(found.indexOf(models[0]), 0, whoNode(who, `it wrote the words ${below ? "below" : "that are not marked as this page's"}. It can be wrong.`));
  }
  bubble.before(...nodes.filter((node) => node !== bubble));
  if (last.own) bubble.remove();
  return nodes[0];
}

/** The card of those figures, each with its own source. */
function figuresBlock(figures) {
  const block = line("div", "ai-figures", "");
  block.append(line("span", "lab", "The figures, from where they come"), ...figures.map(({ flat, name, value, from }) => {
    const row = line("p", "", `${flat}. ${PLAIN_NAMES[name] ?? name[0].toUpperCase() + name.slice(1)}: `);
    row.append(line("b", "", value), whoNode(from));
    return row;
  }));
  return block;
}

/**
 * A message to an owner as the page's own panels show it (views/all.js): the German text, its meaning and a copy button.
 *
 * :param quoted: The answer above holds the German text already, so it is not written a second time.
 * :param model: Whose words an own question is: "free" or "own".
 */
function messageBlock({ name, german, meaning, written, refused, fixed }, quoted, model) {
  const block = line("div", "ai-message", ""), done = line("p", "src", "");
  if (refused) {
    block.append(line("span", "lab", `Message for ${name}`), line("p", "", `The assistant wanted to ask something in its own words. This page did not write it: ${refused}`), line("p", "src", "Use one of the fixed questions instead."), whoNode({ source: "page" }, "it did not write this question."), fixedButtons(block, name, fixed));
    return block;
  }
  const copy = line("button", "big q", "Copy the message");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(german);
      done.textContent = "Message copied";
    } catch {
      done.textContent = "I could not copy it. Select the message and copy it.";
    }
  });
  // Words the assistant wrote can be steered by what it read: they are always shown, under a label that says whose they are.
  const text = quoted && !written ? [] : [Object.assign(line("p", "sent out", german), { lang: "de" })];
  if (written) text.unshift(line("p", "src", "Written by the assistant. Read it before you send it."));
  const means = written ? [line("p", "src means", "What the assistant says this means. Not a checked translation.")] : [];
  block.append(line("span", "lab", `Message for ${name}`), ...text, ...means, line("p", "src", meaning), copy, whoNode({ source: written ? model : "page" }, written ? "it wrote this question and its meaning." : "a fixed question with a checked meaning."), done);
  if (fixed) block.append(line("p", "src", "If you do not read German, use one of the fixed questions instead."), fixedButtons(block, name, fixed));
  return block;
}

/** The questions the page offers (views/all.js), whose meanings are checked. The one that is pressed takes the place of the block. */
function fixedButtons(block, name, fixed) {
  const row = line("div", "fixed", "");
  for (const [fact, label] of FIXED) {
    const button = line("button", "pill", label);
    button.type = "button";
    button.addEventListener("click", () => {
      const chosen = messageBlock({ name, ...fixed[fact] });
      block.replaceWith(chosen);
      [...chosen.children].find((part) => part.className === "big q")?.focus({ preventScroll: true });
      chosen.scrollIntoView?.({ block: "nearest" }); // the panel got shorter: the new message is read from its top
    });
    row.append(button);
  }
  return row;
}

/**
 * What another site answered, under the assistant's words: { title, lines, says, sources }. from: an answer about a flat, which
 * says itself who gave it (js/who_said.js), in place of says. All of it is that site's text, so
 * it is written as text. A source is a link only when it is a web address, and the host it leads to stands beside it.
 */
function heardBlock({ title, lines, says, from, sources }) {
  const block = line("div", "ai-heard", "");
  block.append(line("b", "", title), ...lines.map((words) => line("p", "", words)), from ? whoNode(from) : whoNode({ source: "site" }, `${says.replace(/^says /, "")}.`), ...sources.map(({ title: name = "Source", url, site, date }) => {
    const row = line("p", "src", ""), web = /^https?:\/\//i.test(url) && site;
    row.append(web ? Object.assign(line("a", "", `${name}: ${site}`), { href: url, target: "_blank", rel: "noopener noreferrer" }) : line("span", "", name));
    if (date) row.append(line("span", "", `, ${date}`));
    return row;
  }));
  return block;
}

const SCROLLS = ["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " ", "Tab"];
/** A node of the kit that is the answer itself: not its status line, a card that asks, or its private note. */
/**
 * The visitor reads the exact sentence before it is sent (capsule.css). "flows": the card at the top of its page has no room for
 * the sentence above sticking buttons, so they follow the text. "hides": other text runs under them, and a fade says so.
 */
function measure(page) {
  for (const actions of page.querySelectorAll(".ns-consent-actions")) {
    const card = actions.parentElement, words = card.querySelector(".ns-consent-req");
    // 6: the card's gap from the top of the page. The buttons stick above the page's bottom padding.
    const need = words && words.getBoundingClientRect().bottom - card.getBoundingClientRect().top + 6 + actions.offsetHeight + parseFloat(getComputedStyle(page).paddingBottom);
    card.classList.toggle("flows", need > page.clientHeight);
    // Once its buttons are scrolled to, the foot's fade goes: it would grey them.
    card.classList.toggle("reached", actions.getBoundingClientRect().bottom <= page.getBoundingClientRect().bottom);
    card.classList.toggle("hides", actions.previousElementSibling?.getBoundingClientRect().bottom > actions.getBoundingClientRect().top + 0.5);
  }
}
const remeasure = ({ currentTarget }) => measure(currentTarget);
const resized = globalThis.ResizeObserver && new ResizeObserver((entries) => entries.forEach(({ target }) => measure(target)));
/**
 * A consent card's buttons are whole above the question box: where they are not, the sheet takes its whole height (sheet.css,
 * .carded). A card taller than the room under the sticking headline goes over it and stands at its title (capsule.css).
 */
function wholeButtons(card) {
  const buttons = card?.querySelector?.(".ns-consent-actions"), page = card?.closest?.(".page");
  // the card's end, not its buttons': these stick at the foot and would seem whole on any card
  if (!buttons || !page || !globalThis.getComputedStyle) return; // no layout, nothing to measure
  page.addEventListener?.("scroll", remeasure, { passive: true }); // the same function: added once
  resized?.observe(page);
  if (!card.classList.contains("over") && card.getBoundingClientRect().bottom <= page.getBoundingClientRect().bottom) return measure(page);
  document.querySelector("#sheet")?.classList.add("carded");
  const style = getComputedStyle(page);
  const over = card.offsetHeight > page.clientHeight - (parseFloat(style.scrollPaddingTop) || 0) - parseFloat(style.paddingBottom);
  card.classList.toggle("over", over);
  if (over) page.scrollTop += card.getBoundingClientRect().top - page.getBoundingClientRect().top - 6;
  else card.scrollIntoView({ block: "nearest" });
  measure(page);
}
const isWords = (node) => !["ns-turn-status", "ns-consent", "ns-linker", "ns-private-note"].some((name) => node.classList.contains(name));

/** One refused own question stops other words while the answer of the page runs (agents/site-actions.js), not after it. */
const unrefuse = () => { if (page) page.refused = null; };

/**
 * The assistant's answers as a panel of the page (D-013), on the screen where the question was asked. The kit's own
 * thread (#ns-msgs) stays in the page unseen: it holds the questions, and what the kit writes there for an answer is
 * moved into the panel as it is, so that the buttons of a consent card or a form keep working.
 */
export class Answers {
  /** The questions of this visit, oldest first: { at, question, free, host, open, started, done, failed, dropped }. */
  asked = [];
  running = null; // the question whose answer is not complete
  sending = false; // a question waits for the runtime to load
  bar = null; // the kit's input bar: it says whether a turn runs
  forgetting = false; // the kit still holds a conversation the visitor started over
  take = null; // collect() for the runtime that runs, once there is one
  watchers = []; // what follows the kit's thread
  status = null; // the kit's status line of the running turn
  now = null; // what the page knows better than that line: the visitor is asked, or a company is
  kitSaid = ""; // the line as the kit wrote it
  worded = ""; // the line as the page wrote it
  hand = false; // the visitor's hand is on the page: the next scroll is his

  /**
   * :param get: Finds an element of the page by its id.
   * :param at: Gives the screen that is shown.
   * :param changed: Called when the panel came, went or grew.
   */
  constructor(get, at, changed) {
    const parts = { panel: "assistant", question: "ai-question", answer: "ai-answer", source: "ai-source", old: "ai-old", oldTitle: "ai-old-title", oldList: "ai-old-list" };
    for (const [name, id] of Object.entries(parts)) this[name] = get(id); // kept: on the start they are not in the page
    Object.assign(this, { at, changed });
    this.panel?.addEventListener?.("animationend", () => this.panel.classList.remove("new"));
  }

  /** The kit answers one question at a time; a second one would be mixed into the first. */
  busy() {
    return this.sending || this.bar?.dataset?.turnActive === "true";
  }

  /** The open answer of a screen. */
  openAt(at) {
    return this.asked.find((one) => one.open && one.at === at);
  }

  /**
   * An answer of the page's own code, complete at once. `notice` is no answer but why there is none: it stands once, and
   * is gone when it is closed.
   */
  tell(question, html, { at = this.at(), notice = false } = {}) {
    // What left the browser for this question before its answer was dropped stands in this one. The kit may refuse more
    // than one call of a turn, so an earlier notice hands it on too.
    const left = this.asked.find((one) => (one.record || one.notice) && one.exchange && one.at === at && one.question === question);
    if (left) this.asked = this.asked.filter((one) => one !== left);
    this.close(at);
    const host = document.createElement("div");
    host.className = "ai-one";
    // Where the free questions are used up, the page's own answer stands above that news (BH-080).
    host.innerHTML = (notice ? ownFor(question, at).map((said) => `<p><b>${MARK}</b> ${esc(said)}</p>`).join("") : "") + html;
    if (left) host.append?.(exchangeBlock(left.exchange));
    const exchange = left?.exchange;
    this.asked.push({ at, question, host, open: true, done: true, own: true, notice, exchange, placed: Boolean(exchange), messages: [] });
    if (this.old) this.old.open = false;
    this.panel?.classList?.add?.("new");
    this.paint();
  }

  /** What was pressed stands in an answer the page wrote itself, not in one of the assistant's. */
  owns(target) {
    return this.asked.some((one) => one.own && one.host.contains?.(target));
  }

  /** Take the notice away. True when there was one. */
  dropNotice() {
    const one = this.asked.find((other) => other.notice);
    if (one && this.unsay(one)) this.paint();
    else this.drop(one ?? null);
    return Boolean(one);
  }

  /** Where a notice holds the record of what left the browser, only the notice goes and the record stays. */
  unsay(notice) {
    if (!notice.exchange) return false;
    notice.host.replaceChildren?.(exchangeBlock(notice.exchange));
    notice.notice = false;
    return true;
  }

  /** A new question on the screen that is shown. The answer before it folds. */
  begin(question) {
    const at = this.at();
    this.close(at);
    const host = document.createElement("div");
    host.className = "ai-one";
    const free = !AssistantMount.keyed, wait = line("p", "asking", FIRST(free)); // until the kit writes its own line
    host.append?.(wait);
    this.running = { at, question, free, host, wait, open: true, messages: [], heard: [], figures: [] };
    this.now = null;
    if (page) Object.assign(page, { wrote: (messages) => this.write(messages), refused: new Set(), heard: (answer) => void this.running?.heard.push(answer), told: (flat, says) => this.told(flat, says), gave: (result, args) => this.gave(result, args), figures: (rows) => void this.running?.figures.push(...rows) });
    this.asked.push(this.running);
    if (this.old) this.old.open = false; // the new answer first
    this.panel?.classList?.add?.("new"); // it rises once, not at each redraw
    this.paint();
    return this.running;
  }

  /** The page's actions wrote these messages to owners ({ name, german, meaning }), or refused one ({ name, refused, fixed }): they stand under the answer that runs. */
  write(messages) {
    const mine = this.running?.messages;
    if (mine) mine.push(...messages.filter((one) => !mine.some((other) => other.german === one.german && other.name === one.name)));
  }

  /** The rent actions gave these sentences for the answer that runs: only their figures may stand in it (guardTurns). */
  told(flat, says) {
    if (this.running) this.running.rent = { flat, says: [...(this.running.rent?.says ?? []), ...says] };
  }

  /** What another tool gave back to the answer that runs: its figures may stand in it too. */
  gave(result, args) {
    if (this.running) this.running.gave = [...(this.running.gave ?? []), ...heardIn(result, args)];
  }

  /** Close the open answer of a screen. A card that waits in it counts as "Do not send". */
  close(at) {
    const one = this.openAt(at);
    if (!one) return;
    one.open = false;
    sayNo(one.host);
    if (one.notice && !this.unsay(one)) this.asked = this.asked.filter((other) => other !== one);
  }

  /** The visitor pressed X, or opened something else in this place. */
  shut() {
    this.close(this.at());
    this.paint();
  }

  /** The visitor left a screen: its answer closes. One still on its way is there when they come back, its cards are not. */
  leave(at) {
    const one = this.openAt(at);
    if (one && !one.done) sayNo(one.host);
    else this.close(at);
  }

  /** The assistant opened another screen itself: its answer goes there too. */
  follow(from, to) {
    const one = this.openAt(from);
    if (!one || one !== this.running) return this.leave(from);
    this.close(to);
    one.at = to;
  }

  /** This question got no answer, and the page says why at the box. */
  drop(one = this.running) {
    if (!one) return;
    // A question that left the browser stays on record, with what came back.
    const left = !one.dropped && !one.record && one.exchange?.question ? one.exchange : null;
    one.dropped = true;
    if (one === this.running) unrefuse();
    this.asked = this.asked.filter((other) => other !== one);
    if (left) {
      const host = document.createElement("div");
      host.className = "ai-one";
      host.append?.(exchangeBlock(left));
      this.asked.push({ at: one.at, question: one.question, host, open: false, done: true, own: true, record: true, placed: true, exchange: left, messages: [] });
    }
    this.paint();
  }

  /** "Start over": nothing of the conversation is left, in the page or in what the kit sends with the next question. */
  clear() {
    unrefuse();
    for (const one of this.asked) {
      one.dropped = true;
      sayNo(one.host);
    }
    this.asked = [];
    this.forgetting = true;
    if (!this.busy()) this.forget();
    this.paint();
  }

  forget() {
    this.forgetting = false;
    document.querySelector("#ns-newchat")?.click?.(); // it is locked while a turn runs
  }

  /** Follow the kit's status line: what it writes there is put in the page's words. */
  hold(node) {
    if (this.status !== node) {
      Object.assign(this, { status: node, worded: "" });
      if (globalThis.MutationObserver) new MutationObserver(() => this.reword()).observe(node, { childList: true, subtree: true, characterData: true });
    }
    this.reword();
  }

  /** What the page says at that line instead, or null for the action's own words. */
  say(now) {
    this.now = now;
    this.reword();
  }

  reword() {
    const line = this.status?.querySelector?.(".ns-turn-status-text");
    if (!line) return;
    const type = this.status.dataset.statusType ?? "";
    if (line.textContent !== this.worded) {
      this.kitSaid = line.textContent;
      if (/\.(completed|failed)$/.test(type)) this.now = null; // the call that was asked about is over
    }
    this.worded = this.now ?? statusLine(this.kitSaid, type, this.running?.free ?? true);
    if (line.textContent !== this.worded) line.textContent = this.worded;
  }

  /**
   * The runtime goes away with a turn that may still run: nothing of its thread is followed any more, so what it writes
   * late reaches no answer, and the next question does not wait for it.
   */
  unwatch() {
    for (const watcher of this.watchers.splice(0)) watcher.disconnect();
    this.drop();
    Object.assign(this, { running: null, bar: null, take: null, status: null, now: null, forgetting: false });
  }

  /** Follow the thread of a runtime that has just started. */
  watch(thread, bar) {
    if (!thread?.children || !globalThis.MutationObserver) return; // no browser
    this.bar = bar;
    const known = new Set(thread.children); // the kit's greeting
    this.take = () => this.collect(thread, bar, known);
    const watcher = new MutationObserver(() => this.collect(thread, bar, known));
    this.watchers.push(watcher);
    watcher.observe(thread, { childList: true });
    if (bar) watcher.observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
  }

  /** Move what the kit wrote since the last time into its answer. */
  collect(thread, bar, known) {
    let came = false; // the answer's first words
    for (const node of [...thread.children]) {
      if (known.has(node)) continue;
      known.add(node);
      if (node.classList.contains("user")) {
        // A question that did not come from the box came from a form of the assistant.
        if (!this.running || this.running.started) this.begin(node.textContent);
        this.running.started = true;
        continue;
      }
      const one = this.running ?? this.asked.findLast((other) => !other.own);
      if (!one || one.dropped) continue;
      this.unwait(one);
      if (node.classList && isWords(node)) scrub(node);
      one.host.append(node);
      if (!one.words && isWords(node)) [one.words, came] = [node, true];
      if (node.classList.contains("ns-turn-status")) this.hold(node);
      // Only the kit's own line: a checked reply has lost the sign's unseen second character (js/ui/turn.js, UNSEEN).
      if (node.textContent.startsWith("⚠️")) one.failed = true;
      if (!one.open || one.at !== this.at()) sayNo(node); // nobody sees this card
    }
    const one = this.running;
    const ended = one && (one.started || one.failed) && bar?.dataset.turnActive !== "true";
    if (ended) this.finish(one);
    this.paint();
    if (came || ended) this.rest();
  }

  /** The line that stood until the kit wrote something goes. */
  unwait(one) {
    one.wait?.remove?.();
    one.wait = null;
  }

  /**
   * The open answer rests with its question's title at the top of what is visible. Where a consent card stands above the
   * answer, the answer's first line, who wrote it, goes to the top instead. Once the visitor scrolled, his place stays until the next answer.
   */
  rest() {
    const one = this.openAt(this.at());
    if (!one || one.his) return;
    this.hand = false;
    const above = Array.from(one.host.children ?? []);
    const under = one.words && above.slice(0, above.indexOf(one.words)).some((node) => node.classList?.contains("ns-consent"));
    (under ? one.words : this.panel)?.scrollIntoView?.({ block: "start" });
    wholeButtons(one.host.querySelector?.(".ns-consent"));
  }

  /** The visitor's hand on the page: a wheel, a finger, a key that scrolls or the scroll bar. The scroll that follows is his. */
  touched({ type, key, target }) {
    if (type === "keydown" && (!SCROLLS.includes(key) || target?.matches?.("input, textarea, select"))) return;
    if (type === "pointerdown" && !target?.classList?.contains?.("page")) return;
    if (type !== "scroll") return void (this.hand = true);
    const one = this.openAt(this.at());
    if (this.hand && one && target?.classList?.contains?.("page")) one.his = true;
  }

  finish(one) {
    one.done = true;
    this.running = null;
    unrefuse();
    this.unwait(one);
    for (const node of [...one.host.children]) if (node.classList?.contains?.("ns-turn-status")) node.remove(); // no line stays under an answer
    if (one.failed || !one.host.children.length) this.lose(one);
    for (const node of [...one.host.children]) if (node.classList && isWords(node)) scrub(node); // words that came after the node did
    const said = oneLine(one.host.textContent);
    // On a flat, the figures under the answer are that flat's alone.
    const open = page?.get().flats.find((f) => f.id === one.at)?.name;
    const figures = one.failed ? [] : figuresIn(said, (one.figures ?? []).filter((figure) => !open || figure.flat === open)), flat = one.rent && page?.get().flats.find((f) => f.id === one.rent.flat);
    // A mixed answer: the page's lines stand as the page's, and the line about the model goes with its words only.
    const bubble = !one.failed && !one.byPage && one.words?.classList.contains("ns-msg") ? one.words : null;
    const apart = bubble && one.pageLines?.length ? setApart(bubble, one.pageLines, wordsOf(one)[0]) : null;
    if (apart) one.words = apart;
    const cards = [
      ...(one.exchange ? [exchangeBlock(one.exchange)] : []),
      ...(figures.length ? [figuresBlock(figures)] : []), ...(one.heard ?? []).map(heardBlock),
      ...one.messages.map((message) => messageBlock(message, Boolean(message.german) && said.includes(oneLine(message.german)), one.free === false ? "own" : "free")),
      ...(flat ? [Object.assign(line("div", "ai-rent", ""), { innerHTML: rentCard(flat, page.get().rents?.[flat.id]) })] : []),
    ];
    // Whose words they are stands right under the words: above the cards, which carry their own sources.
    one.placed = (Boolean(apart) || cards.length > 0) && !one.failed;
    // With no words of the model (a partner's block is the answer) there is nobody to name.
    one.host.append(...(one.placed && !apart && !one.wordless ? [whoNode(...wordsOf(one))] : []), ...cards);
    if (this.forgetting) this.forget();
  }

  /**
   * The turn failed: one plain line and "Try again" (again), and the page puts the question back into its box (kept: true where it stands there).
   * The free model's warning bubble goes; with the visitor's own key it stays, as it says what to do with the key.
   */
  lose(one) {
    one.failed = true;
    if (one.free) for (const node of [...one.host.children]) if (node.textContent.startsWith("⚠️")) node.remove();
    const again = line("button", "big q", "Try again");
    again.type = "button";
    again.addEventListener?.("click", () => this.again?.(one.question));
    const back = !one.dropped && one.open && this.kept?.(one);
    const said = ownFor(one.question, one.at).map((words) => pageRow(` ${words}`)); // the page's own answer (BH-080)
    if (said.length) {
      const block = line("div", "ai-page", "");
      block.append(...said);
      one.host.append(block);
    }
    one.host.append(line("p", "", back ? noModel(one.free, one.late) : noModel(one.free, one.late).replace(" Your question is still here.", "")), again);
  }

  /** Draw the panel of the screen that is shown. What did not change stays, so that nothing in it loses the focus. */
  paint() {
    if (!this.panel || !this.question) return;
    const now = this.openAt(this.at());
    this.panel.hidden = !now;
    if (now) {
      this.question.textContent = now.question;
      if (this.answer.firstElementChild !== now.host) this.answer.replaceChildren?.(now.host);
      this.source.replaceChildren?.(...whoParts(...wordsOf(now)));
      this.source.hidden = !now.done || Boolean(now.failed || now.notice || now.placed);
      const older = this.asked.filter((one) => one.at === now.at && one.done && one !== now).reverse();
      this.old.hidden = !older.length;
      this.oldTitle.textContent = `Earlier questions (${older.length})`;
      if (older.some((one, i) => this.older?.[i] !== one) || older.length !== this.older?.length) {
        this.older = older;
        this.oldList.replaceChildren?.(...older.map((one) => {
          const { question, host } = one;
          const item = document.createElement("div"), title = document.createElement("b");
          title.textContent = question;
          item.append(title, host, ...(one.failed || one.notice || one.placed ? [] : [whoNode(...wordsOf(one))]));
          return item;
        }));
      }
    }
    this.changed();
  }
}

const KEEP = 6;
/** The last messages of a conversation, from a question of the visitor on: what the kit sends again with the next one. */
export function recent(history) {
  const last = history.slice(-KEEP);
  return last.slice(Math.max(0, last.findIndex((message) => message.role === "user")));
}

const STOPPED = "Everything was forgotten, so this turn was stopped.";
const stopped = async () => { throw new Error(STOPPED); };

/**
 * What stops a runtime for good, also while a turn of it runs. The kit has no way to stop a turn and is not edited, so
 * the page takes from the engine what a turn needs: the key, from the engine and from every client that holds a copy;
 * the signal of the message's deadline, which aborts a model call on its way and refuses every later one (runner.js,
 * runModelCallInTime); the page's actions, which the turn may still call; and every yes to a card. A request to another
 * site that is already on its way is not called back. It carries no key.
 *
 * Call it before the runtime's first turn: it notes what each turn is given.
 */
function stopper(engine) {
  const turns = new Set(), make = engine._makeCtx?.bind(engine);
  if (make) engine._makeCtx = (...args) => { const turn = make(...args); turns.add(turn); return turn; };
  return () => {
    engine.byokKey = "";
    for (const { llm } of [engine.top ?? {}, ...turns]) if (llm) llm.apiKey = "";
    for (const turn of turns) {
      turn.apiKey = "";
      turn.composition?.clock?.controller.abort();
    }
    turns.clear();
    engine.runTurn = stopped;
    if (engine.actions) engine.actions.execute = stopped;
    engine.onActionConfirm = async () => false;
    engine.onConsent = async () => "decline";
    engine.consent?.clear(); // an "always" would let a partner be asked without a card
  };
}

/** Mounts the browser runtime, confirms each irreversible action in the visitor's words and hands questions over. */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Ask me about your flats: which one comes first and why, what the city knows, or what to write to an owner.";

  /**
   * The confirmation dialog's words for each irreversible action. None sends anything by itself: where a company can
   * be asked, the dialog is the consent card instead (cardContent). note_reply is here because an agent supplies the reply, and
   * only the visitor knows whether an owner wrote it.
   */
  static DIALOGS = {
    ask_owner: {
      title: "Ask about this flat?",
      sentence: "The page opens this question. If a company can be asked, you see what would be sent and decide there.",
      confirm: "Open the question",
      decline: "Don't ask",
    },
    ask_all: {
      title: "Ask about all your flats?",
      sentence: "The page opens this question for every flat. If a company can be asked, you see what would be sent and decide there.",
      confirm: "Open the questions",
      decline: "Don't ask",
    },
    note_reply: {
      title: "Is this the owner's reply?",
      sentence: "Confirm only if the owner wrote these words to you. The page then asks what it read, before anything changes.",
      confirm: "Note the reply",
      decline: "Don't note it",
    },
    ask_registration_guide: {
      title: `Ask the ${GUIDE}?`,
      sentence: "Only these three choices are sent. Nothing is sent before you agree.",
      confirm: "Send it",
      decline: "Do not send",
    },
    check_landlord_contact: {
      title: `Ask the ${DESK}?`,
      sentence: "Sent: the company name and the address shown above. Not your flats. Nobody opens the address.",
      confirm: "Send it",
      decline: "Do not send",
    },
    get_landlord_facts: {
      title: `Ask the ${DESK}?`,
      sentence: "Sent: the company name. Not your flats.",
      confirm: "Send it",
      decline: "Do not send",
    },
    ...RENT_DIALOGS,
  };

  /** The site of the directory that an action asks, by the action's name. The others ask a flat's company or nobody. */
  static SITES = {
    ask_registration_guide: () => lineOf((line) => line.kind === "guide"),
    check_landlord_contact: deskLine,
    get_landlord_facts: deskLine,
  };

  /** What the consent card of such an action adds: the exact values and whose site it is, or the reason why nothing is asked. */
  static siteCard(action, args) {
    const site = AssistantMount.SITES[action](), guide = action === "ask_registration_guide";
    if (!site?.agent) return { refusal: guide ? "The registration guide is not on the page's checked list, so nothing was sent." : NOT_PUBLIC };
    const words = guide ? guideChoice(args) : [args.company, ...(action === "check_landlord_contact" ? [args.value] : [])];
    if (!words || (!guide && !words.every((one) => typeof one === "string" && one.trim()))) return { refusal: "The question is not complete, so nothing was sent." };
    if (!guide && holdsUnseen(...words)) return { refusal: UNSEEN };
    return { details: {}, leaves: [{ name: site.name, sentence: guide ? words : words.join(": "), about: aboutSite(site) }] };
  }

  /**
   * The dialog as the consent card: whom the question goes to, the exact words that leave and what stays here.
   *
   * :param cards: The cards of ask_all.js, one for each company.
   */
  static cardContent(cards) {
    return {
      title: new Set(cards.map((card) => card.name)).size === 1 ? `Ask ${cards[0].name}?` : `Ask ${new Set(cards.map((card) => card.name)).size} companies?`,
      leaves: cards.map(({ name, sentence, domain }) => {
        const about = aboutSite(lineOf((line) => line.domain === domain));
        return { name, sentence, ...(about && { about }) };
      }),
      sentence: `Only the flat numbers and the question are sent. ${STAYS}`,
      confirm: "Send it",
      decline: "Do not send",
      details: {},
    };
  }

  /** What the visitor reads when the details of a confirmation cannot be built. Nothing is confirmed then. */
  static UNCHECKED = "This could not be checked, so nothing was sent.";

  /** The page puts its answer panel here (Answers): it is told of each runtime that starts. */
  static answers = null;

  /** The page puts its own function here: it gets the free relay's sentence and status when the relay refuses a model call. */
  static onRefused = null;

  /**
   * Watch the runtime's trace for a refused call of the free relay. runtime/llm.js shows a plain-text refusal as
   * written and keeps no reply text for it; a 429 is a refusal whatever its text.
   */
  static watch(engine) {
    engine.trace?.addEventListener("event", ({ detail }) => {
      const { kind, phase, httpStatus, responseText, error } = detail;
      const running = AssistantMount.answers?.running;
      if (running && kind === "model_call" && phase === "end" && tooLate(detail)) running.late = true;
      if (!engine.publisherFundedLLM || kind !== "model_call" || phase !== "end" || !httpStatus) return;
      if (httpStatus !== 429 && responseText !== undefined) return;
      if (handingOver()) return; // the guide's answer stays, with the page's line under it
      AssistantMount.onRefused?.(error, httpStatus);
      AssistantMount.dropBubble(error);
    });
  }

  /**
   * The page shows a refusal at the box, so the chat's own reply with the same sentence goes. The runtime writes that
   * reply only after its trace told the page, so the chat is watched until it is there.
   */
  static dropBubble(sentence) {
    const chat = document.querySelector("#ns-msgs");
    if (!chat || !globalThis.MutationObserver) return; // no chat yet, or no browser
    const watch = new MutationObserver(() => {
      for (const bubble of chat.querySelectorAll(".ns-msg.bot")) {
        if (bubble.textContent !== `⚠️ ${sentence}`) continue;
        bubble.remove();
        watch.disconnect();
      }
    });
    watch.observe(chat, { childList: true });
  }

  /** The boot that runs or is done: a promise of the engine, or of null when it failed. null before the first one. */
  static booting = null;

  /** Load the runtime for a visitor who opens the key line. It is loaded once. */
  static load() {
    return (AssistantMount.booting ??= AssistantMount.start());
  }

  /** True once the visitor has a key: their questions go to the assistant at once. Without one, see dom.js. */
  static keyed = false;

  /** On a visit with a stored key the runtime loads by itself. */
  static resume() {
    AssistantMount.keyed = Boolean(storedKey());
    if (AssistantMount.keyed) AssistantMount.load();
  }

  /**
   * Boot the runtime in #agent-app.
   *
   * :param setup: A key with its router and model, or nothing for what is stored.
   * :return: The runtime's engine, or null when boot failed. The page works without it.
   */
  static async start(setup = {}) {
    try {
      const { boot } = await import(new URL("runtime/index.js", SITE).href);
      const { forgotten } = AssistantMount;
      document.querySelector("#agent-app").innerHTML = SLOTS;
      const { engine } = await boot("#agent-app", {
        originUrl: SITE,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", SITE).href,
        ...setup,
      });
      const stop = stopper(engine);
      if (forgotten !== AssistantMount.forgotten && engine.byokKey) {
        stop(); // it loaded with the key while everything was forgotten
        document.querySelector("#agent-app").innerHTML = "";
        return engine;
      }
      AssistantMount.stops.add(stop);
      AssistantMount.watch(engine);
      const figures = guardTurns(engine, () => AssistantMount.answers?.running?.rent?.says, () => AssistantMount.answers?.running?.gave);
      const reads = guardMcp(engine, { closed: !figures, districts: () => page?.get().flats.map(districtOf).filter(Boolean) ?? [], gave: (result, args) => AssistantMount.answers?.gave(result, args) });
      AssistantMount.mcpClosed = !(figures && reads);
      AssistantMount.partnersClosed = !guardPartners(engine, (exchange) => { if (AssistantMount.answers?.running) AssistantMount.answers.running.exchange = exchange; });
      // Last, so that it is outermost: the page's facts go with each question, and the reply is checked after the rent's figures.
      guardReplies(engine, (wordless) => { if (AssistantMount.answers?.running) AssistantMount.answers.running[wordless ? "wordless" : "byPage"] = true; },
        (lines) => { if (AssistantMount.answers?.running) AssistantMount.answers.running.pageLines = lines; });
      AssistantMount.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = engine.onConsent;
      engine.onConsent = AssistantMount.consent;
      if (!AssistantMount.needsKey(engine)) AssistantMount.greet();
      AssistantMount.answers?.watch(document.querySelector("#ns-msgs"), document.querySelector("#agent-app .ns-inputbar"));
      return engine;
    } catch (error) {
      console.error("Assistant startup failed", error);
      AssistantMount.booting = null; // the next try loads it again
      return null;
    }
  }

  /**
   * Use the visitor's key in this tab, with the model they named or else the provider's default. The runtime starts
   * again with it, so the page and its flats stay as they are.
   *
   * :return: What to tell the visitor.
   */
  static async useKey(key, model = "") {
    if (!key) return "Paste your key first.";
    const { forgotten } = AssistantMount;
    await AssistantMount.booting;
    // The kit knows each provider by the start of its key. A key goes to its own provider only, so without the
    // kit's list nothing is kept: the runtime would send a key with no router to its default one.
    const kit = await import(new URL("runtime/ui.js", SITE).href).catch(() => null);
    if (!kit) return "The assistant could not load, so your key was not saved.";
    const provider = kit.providerForApiKey(key);
    if (!provider) return "I can't tell which provider this key is from. Nothing was saved.";
    if (forgotten !== AssistantMount.forgotten) return AssistantMount.TOO_LATE;
    const setup = { key, model: model || provider.model, router: provider.router };
    try {
      for (const [name, item] of Object.entries(TAB)) sessionStorage.setItem(item, setup[name]);
    } catch {
      // A browser that keeps nothing: the key works until the page is closed.
    }
    AssistantMount.booting = AssistantMount.start({ byokKey: key, model: setup.model, router: setup.router });
    const engine = await AssistantMount.booting;
    if (forgotten !== AssistantMount.forgotten) {
      AssistantMount.dropRuntime(); // it started with the key after everything was forgotten
      return AssistantMount.TOO_LATE;
    }
    AssistantMount.keyed = Boolean(engine);
    return AssistantMount.keyed ? "Your key is ready. Ask in the box." : AssistantMount.FAILED;
  }

  /** "Forget everything on this device": the runtime with the key in it goes. The next question loads it anew, without one. */
  static forgetKey() {
    AssistantMount.forgotten++;
    if (AssistantMount.keyed) AssistantMount.dropRuntime();
  }

  /** Counts up at each "Forget everything": a key whose saving began before it is not kept. */
  static forgotten = 0;
  static TOO_LATE = "Everything was forgotten, so your key was not saved.";

  /** What stops each runtime that was started (stopper). */
  static stops = new Set();

  /** The runtime goes, after whatever it is doing is stopped: a running turn would go on with the key. */
  static dropRuntime() {
    for (const stop of AssistantMount.stops) stop();
    AssistantMount.stops.clear();
    AssistantMount.answers?.unwatch();
    document.querySelector("dialog.assistant-review")?.close?.("decline");
    AssistantMount.keyed = false;
    AssistantMount.booting = null;
    const app = document.querySelector("#agent-app");
    if (app) app.innerHTML = "";
  }

  static FAILED = "The assistant could not load. The rest of the page works.";

  /**
   * One run of the agent listing_reader on a text, outside the chat (ui/heard.js). Null without a model. The kit has
   * no call for one agent, so this builds the run as Engine.runTurn does.
   */
  static async reader(request, { load = () => AssistantMount.load(), kit = () => import(new URL("runtime/runner.js", SITE).href), keyNeeded = (engine) => AssistantMount.needsKey(engine) } = {}) {
    const engine = await load();
    if (!engine || keyNeeded(engine)) return null;
    if (!engine.top) await engine.loadTop();
    const { runAgent, DeadlineClock } = await kit();
    const { network, base, bundleUrl, integrity, manifest, llm } = engine.top;
    const composition = { remoteCalls: 0, peerCalls: new Map(), maxRemoteCalls: 0, maxCallsPerPeer: 0, agentCalls: 0, maxAgentCalls: 2, deadline: Date.now() + 30_000 };
    composition.clock = new DeadlineClock(composition);
    try {
      const ctx = engine._makeCtx({ network, base, bundleUrl, integrity, manifest, llm, slyData: {}, chain: [], isTop: false, history: [], composition });
      return (await runAgent(ctx, "listing_reader", request, undefined, [])).text;
    } finally {
      composition.clock.end();
    }
  }

  /**
   * Hand a question to the kit's chat. Answers shows what comes back.
   *
   * :param wanted: Tells, once the runtime is there, whether the question is still to be sent.
   * :return: False when the assistant could not load.
   */
  static async ask(question, wanted = () => true) {
    const engine = await AssistantMount.load();
    if (!engine) return false;
    if (!wanted()) return true; // "Start over" while the runtime was loading: the question stays here
    if (engine.history) engine.history = recent(engine.history); // the kit would send up to 24 again, with each call
    document.querySelector("#ns-input").value = question;
    document.querySelector("#ns-send").click();
    return true;
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, when a
   *   chat form bundles one of this page's DIALOGS actions with other actions, or when
   *   this question of the visitor gets no card (js/ui/turn_consent.js).
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const needlessly = needless(items[0].action, items[0].arguments, page?.get());
      if (needlessly) throw new Error(needlessly);
      // Before the first await: of two calls in one reply only one gets the card.
      if (!claimCard()) throw new Error(AssistantMount.NO_MORE);
      const asksSite = Object.hasOwn(AssistantMount.SITES, items[0].action);
      if (asksSite) await directory.list(); // our own file, read before the card is built from it
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal === AssistantMount.UNCHECKED) {
        // The other reasons are for the agent. This one is for the visitor too: it is on the page's status line.
        AssistantMount.status(content.refusal);
      }
      if (content.refusal) {
        releaseCard();
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      const { action, arguments: args } = items[0];
      const near = action === "rent_asking_rents"; // like a site of the directory, it has its card already
      const only = onlyUnknown(action, args, page?.get());
      const cards = asksSite ? [AssistantMount.SITES[action]()] : near ? nearCard(page.get(), args.flat) : only ? await AssistantMount.cardsFor(args.fact, only) : !["note_reply", "rent_note"].includes(action) && page.cards ? await page.cards(args.fact ?? args.what, args.flat) : [];
      // Asked by the assistant, a card with nothing to send is not shown at all.
      if (!cards.length && ["ask_owner", "ask_all", "rent_ask"].includes(action) && page?.inTurn) {
        releaseCard();
        throw new Error("Nothing can be sent: there is no company to ask here. Answer from what is known.");
      }
      if (cards.length && !asksSite && !near) Object.assign(content, AssistantMount.cardContent(cards));
      AssistantMount.answers?.say(waiting([...new Set(cards.map((card) => card.name))], action));
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
      if (!confirmed) refuse();
      if (confirmed && cards.length) approve(action, args, cards); // for this one call (agents/site-actions.js ask)
      AssistantMount.answers?.say(confirmed && cards.length ? askingAfter(action, cards, page.get().flats.find((flat) => flat.id === args.flat)) : null);
    } else {
      if (!claimCard()) throw new Error(AssistantMount.NO_MORE);
      AssistantMount.answers?.say(waiting([], items[0]?.action));
      confirmed = await AssistantMount.defaultReview(items);
      if (!confirmed) refuse();
      AssistantMount.answers?.say(null);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * The cards for some of the flats only: one for each of them that a company can be asked about, so that what is
   * sent is word for word what the card shows. The sites asked and the flats of a site are limited as in ask_all.js.
   *
   * :param fact: The question.
   * :param ids: The flats that do not know it.
   * :return: The cards. parts holds [flat id, card] of each, and asked the ids, for agents/site-actions.js ask.
   */
  static async cardsFor(fact, ids) {
    const parts = (await Promise.all(ids.map(async (id) => (await page.cards(fact, id)).map((card) => [id, card])))).flat();
    const sites = [...new Set(parts.map(([, card]) => card.domain))].slice(0, 4);
    const kept = sites.flatMap((domain) => parts.filter(([, card]) => card.domain === domain).slice(0, 8));
    return Object.assign(kept.map(([, card]) => card), { parts: kept, asked: ids });
  }

  /** One sentence on the page's status line. */
  static status(sentence) {
    const status = document.querySelector("#isle");
    if (status) {
      status.textContent = sentence;
      status.classList.add("on");
    }
  }

  static NO_MORE = "One question to the visitor was already put for this message. Ask nothing more: answer now from what is known.";

  /** True on a runtime whose engine lacks a function that the guard of GUTHMANN wraps. */
  static mcpClosed = false;

  /** True on a runtime whose engine lacks a function that the guard of a partner's network wraps. */
  static partnersClosed = false;

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else. For an MCP server "always" is
   *   and for a partner's network "always" is "allow": each call needs its own card.
   *   A partner's request that holds what stays here gets no card (turn_consent.js keptBack).
   * :raises Error: For a partner's network where the page itself shows no card. The kit gives the model the error's
   *   ``toolResult`` in place of "the user declined": the visitor saw no card.
   */
  static async consent(info) {
    const partner = info?.kind === "network" ? info : null;
    // The page's own refusal, with its reason, and nothing of the partner is fetched.
    const noCard = (why) => {
      const said = `The page sent nothing to ${partner.peerOrigin}: ${why}. The visitor was shown no card and did not decline. Do not try another site for this message; answer with what you know.`;
      throw Object.assign(new Error(said), { toolResult: said });
    };
    // One plain line in the answer, where nothing went to a partner's network.
    const unsent = (why) => {
      const running = AssistantMount.answers?.running;
      // A line about a request kept back never takes the place of a question that already left.
      if (partner && running && !running.exchange?.question) running.exchange = { name: partner.peerLabel, line: `Nothing was sent to ${partner.peerLabel}: ${why}` };
      return "decline";
    };
    if (partner) {
      const notes = turnNotes();
      // A company is asked about its own flats only, whatever the model chose: no card, and nothing of it is fetched.
      // The kit names a partner by its host.
      const company = (await directory.list()).find((line) => line.kind === "landlord" && [line.page, line.local].some((at) => at && new URL(at).host === String(partner.peerOrigin).replace(/^https?:\/\//, "")));
      if (company && !(await letBy(asAsked(page?.get()), (line) => line === company))) {
        const said = `The page sent nothing to ${partner.peerOrigin}: ${company.name} does not let the open flat. The visitor was shown no card and did not decline.`;
        throw Object.assign(new Error(said), { toolResult: said });
      }
      if (notes) notes.sought = true; // a partner was to be asked (js/ui/turn.js)
      if (AssistantMount.partnersClosed) {
        unsent("this page could not guard its answer.");
        noCard("this page could not guard the answer of another site");
      }
      if (heldBack()) noCard(heldBack());
      const held = keptBack(partner.requestText, asAsked(page?.get()));
      if (held) {
        holdBack(`the question ${held}`);
        unsent(`the question ${held}.`);
        noCard(`the question ${held}`);
      }
    }
    // An MCP server offers the model every tool it has (docs/agent/MODEL_BUDGET.md): the free model never gets them.
    if (info?.kind === "mcp" && !AssistantMount.keyed) return "decline";
    // Without its guard the server would get what the model writes: the card is not even shown.
    if (info?.kind === "mcp" && AssistantMount.mcpClosed) {
      AssistantMount.status(MCP_CLOSED);
      return "decline";
    }
    if (!claimCard(info?.kind === "mcp" ? { site: `mcp ${info.peerOrigin}`, phase: info.phase } : {})) {
      if (partner) noCard("one question to the visitor was already put for this message");
      return "decline";
    }
    // defaultConsent() adds the card at once. The card has no role, so name it and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    // Each call of an MCP server or of a partner's network needs its own card.
    const once = info?.kind === "mcp" || Boolean(partner);
    if (once) AssistantMount.newestCard()?.querySelector('[data-d="always"]')?.remove();
    if (partner) AssistantMount.wholeRequest(AssistantMount.newestCard(), partner);
    AssistantMount.focusConsentCard();
    const names = info?.peerLabel ? [info.peerLabel] : [];
    AssistantMount.answers?.say(waiting(names));
    const decision = await answer;
    if (!["allow", "always"].includes(decision)) {
      refuse();
      unsent("you did not agree.");
    }
    AssistantMount.answers?.say(names.length && ["allow", "always"].includes(decision) ? askingSites([{ name: names[0] }]) : null);
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return once && decision === "always" ? "allow" : decision;
  }

  /** The kit's card shows the first 140 characters: a partner's card shows every word that leaves, and what stays. */
  static wholeRequest(card, { requestText: request, peerOrigin }) {
    // Whom it goes to, by the host alone: an estimate of tokens says nothing to a person who decides.
    const to = card?.querySelector(".ns-consent-sub");
    if (to) to.textContent = peerOrigin;
    const words = card?.querySelector(".ns-consent-req");
    if (!words) return;
    words.textContent = `“${request}”`;
    const state = asAsked(page?.get()), open = state?.flats.some((flat) => flat.id === state.at);
    words.after(line("div", "ns-consent-stays", `Only this is sent. ${heldBackLine(open)}`));
  }

  /** The consent card that the runtime added last. */
  static newestCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    return cards[cards.length - 1];
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const card = AssistantMount.newestCard();
    const title = card ? card.querySelector(".ns-consent-title") : null;
    // The thread is unseen, so the card goes into the panel before it can take the focus.
    AssistantMount.answers?.take?.();
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A sheet that is low, or drawn down, is raised for a new card: once, here, where it arrives.
    if (card.closest?.("#pages") && !card.closest("[hidden]")) document.querySelector("#sheet")?.classList.remove("low", "short");
    // Its buttons are in view without a scroll of the visitor's: all of a card that fits, else its start. His own place stays.
    if (!AssistantMount.answers?.running?.his) {
      card.scrollIntoView?.({ block: "nearest" });
      wholeButtons(card);
    }
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus({ preventScroll: true }); // a scroll to the title took the buttons below the foot
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, the call in plain words and as
   *   it is sent, and the site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // Without its details and the site's own check, the action is refused.
      console.error("Could not add details to the confirmation dialog", error);
      details = { refusal: AssistantMount.UNCHECKED };
    }
    const { leaves, ...site } = Object.hasOwn(AssistantMount.SITES, item.action) ? details : {};
    return {
      ...AssistantMount.DIALOGS[item.action],
      ...(leaves && { leaves }),
      details: leaves ? site.details : details,
      refusal: details.refusal,
      // The official check, and SPEC's consent rule: the action and its values as they are sent stand in the dialog too.
      sent: `${item.action} ${JSON.stringify(item.arguments)}`,
      // The request stands once, as it is sent (below). Where it uses a short name for a question, the visitor's words say which.
      exact: `${item.action} on ${item.origin} (${item.effect})`,
      ...(Object.hasOwn(PLAIN, item.arguments?.fact) && PLAIN[item.arguments.fact] !== item.arguments.fact
        && { named: `"${item.arguments.fact}" is the request's name for your question: ${PLAIN[item.arguments.fact]}` }),
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    if (Object.hasOwn(AssistantMount.SITES, action)) return AssistantMount.siteCard(action, args);
    if (Object.hasOwn(RENT_DIALOGS, action)) return rentDetails(action, args, page.get());
    const { flats } = page.get();
    const question = [...FIXED, ...QUESTIONS].find(([fact]) => fact === args.fact)?.[1] ?? args.fact;
    if (action === "ask_all") {
      return { Question: question, Flats: listed(page.get()).map((flat) => flat.name).join(", ") };
    }
    const flat = flats.find((one) => one.id === args.flat);
    if (!flat) return { refusal: "There is no such flat on the page. Read the flats with get_comparison." };
    const details = { Question: question, Flat: flat.name };
    if (action !== "note_reply") return details;
    return typeof args.reply === "string" ? { ...details, Reply: args.reply } : { refusal: "Give the reply, word for word." };
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    const leaving = (content.leaves ?? []).map(({ name, sentence: words, about }) => {
      const line = document.createElement("p");
      line.className = "sent out";
      line.textContent = words;
      const site = document.createElement("p"); // whose site it is, from our own directory
      site.textContent = about;
      const lines = about ? [line, site] : [line];
      if (content.leaves.length === 1) return lines; // the title names the company
      const company = document.createElement("p");
      company.textContent = name;
      return [company, ...lines];
    }).flat();
    dialog.append(heading, ...leaving, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    const sent = document.createElement("p"); // under the plain words, for whoever opens the details
    sent.textContent = `Exactly as sent: ${content.sent}`;
    // the other direction, this page's two shared reads, with the one link for builders
    const builders = document.createElement("p"), link = document.createElement("a");
    builders.textContent = "Other sites can ask Flatwing too, for address_facts and rent_check. ";
    Object.assign(link, { href: BUILDERS.url, textContent: BUILDERS.words, target: "_blank", rel: "noopener noreferrer", style: "color:inherit" }); // the dialog is white also at night
    builders.append(link);
    const named = content.named ? [Object.assign(document.createElement("p"), { textContent: content.named })] : [];
    exact.append(exactLabel, exactText, ...named, builders, sent);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else if (!leaving.length) {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.className = "big a";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "big q";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#q")?.focus(); // the one box, on every screen
    }
  }
}
