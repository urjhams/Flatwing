// The rent check in the running page: it says what a new answer changed, takes the visitor's own word and
// asks GUTHMANN after the consent card. dom.js gives it the page (get, update, say) and hands it every press "rent-...".
// The behaviour is in ../../flows/plan_c.test.mjs.
import { NEEDS_CONNECTION } from "../ladder.js";
import { noteSent } from "../went_out.js";
import { districtOf, isDown, rentChange, rentReread } from "../rent_agent.js";
import { isBuiltYear, isRentFact, RENT_TITLES } from "../rent_questions.js";
import { askingRents } from "../rent_sources.js";
import { read_reply } from "../reply.js";
import { onRents, replied, siteSaid } from "./store.js";

const today = () => new Date().toISOString().slice(0, 10);
const NO_YEAR = "That is not a year from 1850 to this year, so nothing changed.";
const NO_ANSWER = "That is not an answer the rent check knows, so nothing changed.";
const STAYS = "The owner has answered this already, so that answer stays.";

/** For "Remember and continue" (remember.js, again.rentCheck): what new answers, or figures read again, did to one flat's check. */
export function rentLines(before, after, flatId) {
  const [was, now] = [before, after].map((state) => state.flats.find((f) => f.id === flatId));
  const line = was && now && (rentChange(was, now) || rentReread(was, now));
  return line ? [`${now.name}: ${line}`] : [];
}

/**
 * page: { get, update(state), say(text) }. `post` is fetch, `visit` keeps the server's district ids
 * while the tab is open.
 */
export function createRentDesk(page, { post = (...args) => fetch(...args), visit = {} } = {}) {
  const flatOf = (id) => page.get().flats.find((f) => f.id === id);
  const note = (id, change) => page.update(onRents(page.get(), id, change));

  const desk = {
    /**
     * The next state, with one line on each flat whose check a new answer changed. The line belongs to the step that made
     * it, so the next step takes it away: the Undo beside it is the page's one Undo. Undo brings back a state with its line.
     */
    follow(was, next) {
      if (next.history.length < was.history.length) return next;
      // A new flat in the place of one that was still looked up is a step too, although their number stays the same.
      const stepped = next.history.length > was.history.length || next.history.at(-1)?.added !== was.history.at(-1)?.added;
      if (!stepped && next.flats === was.flats) return next;
      const before = new Map(was.flats.map((f) => [f.id, f]));
      const flats = next.flats.map((flat) => {
        const old = before.get(flat.id), news = (old && rentChange(old, flat)) || (stepped ? undefined : flat.rent_news);
        return news === flat.rent_news ? flat : { ...flat, rent_news: news };
      });
      return flats.some((f, i) => f !== next.flats[i]) ? { ...next, flats } : next;
    },

    /**
     * An answer in words: { ok, value } or { ok, reason }. It is the visitor's own word unless `who` is "owner", which
     * means that the owner wrote these words to the visitor. Never decided from the words themselves.
     */
    note(id, fact, text, who = "visitor") {
      const flat = flatOf(id);
      if (!flat || !isRentFact(fact)) return { ok: false, reason: "The rent check knows built, furnished and exception." };
      const words = String(text ?? "").trim(), read = read_reply(words, { flat: id, fact, date: today(), company: flat.company });
      const own = who !== "owner";
      const code = own && fact !== "built" && Object.hasOwn(RENT_TITLES[fact][1], words.toLowerCase()) ? words.toLowerCase() : undefined;
      const value = read.settle?.value ?? code; // "yes" is no exception: only a code of the list is kept
      if (value === undefined) return { ok: false, reason: fact === "built" ? NO_YEAR : own ? NO_ANSWER : read.why };
      // BH-012: the visitor's own word never takes the place of what came from somebody else.
      if (own && ["site", "card", "message"].includes(flat.got?.[fact]?.source)) return { ok: false, reason: STAYS };
      const next = own ? siteSaid(page.get(), id, fact, { answer: { value, source: "visitor", by: "you", date: today() } }) : replied(page.get(), id, fact, read, today());
      // An answer that counts less changes nothing, so it is not taken: no reply is kept and there is nothing to undo.
      if (next.flats.find((f) => f.id === id)?.got?.[fact]?.value !== value) return { ok: false, reason: STAYS };
      page.update(next);
      return { ok: true, value };
    },

    /** Ask GUTHMANN for this flat, after the yes, until it has answered once. Only the name of the district is handed on, and only its id leaves. */
    async near(id) {
      const flat = flatOf(id), now = page.get().rents?.[id];
      if (!flat || now?.sending || (now?.rents && !isDown(now.rents))) return now?.rents ?? null;
      if (globalThis.navigator?.onLine === false) return note(id, { card: false, said: NEEDS_CONNECTION }), { reason: NEEDS_CONNECTION };
      note(id, { card: false, said: null, sending: true });
      const mine = page.get().rents[id];
      noteSent("GUTHMANN", "a public source", flat.id);
      const rents = await askingRents(districtOf(flat), { post, visit });
      if (page.get().rents?.[id] === mine) note(id, { sending: false, rents }); // not after "Start over"
      return rents;
    },

    /** "Forget everything on this device": the server's list of districts goes. The asking rents go with the page's state. */
    forget() {
      delete visit.districts;
    },

    /** A press in the panel. `field` gives the element of the year. */
    press(action, field) {
      const { at } = page.get();
      if (action === "rent-near") note(at, { card: true, said: null });
      else if (action === "rent-near-decline") note(at, { card: false, said: "Nothing was sent." });
      else if (action === "rent-near-send") desk.near(at);
      else if (action === "rent-year") {
        const typed = field.value.trim(), done = isBuiltYear(Number(typed)) ? desk.note(at, "built", typed) : { ok: false, reason: NO_YEAR };
        if (!done.ok) page.say(done.reason);
      }
    },
  };
  return desk;
}

// ---- the assistant's dialogs (assistant.js review): the same cards as in the panel ----
export const RENT_DIALOGS = {
  rent_ask: { title: "Ask about the rent?", sentence: "The page opens this question. If a company can be asked, you see what would be sent and decide there.", confirm: "Open the question", decline: "Don't ask" },
  rent_asking_rents: { title: "Ask GUTHMANN, a public source?", sentence: "Not the address, not the rent. Your browser asks mcp.guthmann.estate. Source of what comes back: GUTHMANN®.", confirm: "Send it", decline: "Do not send" },
  rent_note: { title: "Is this right?", sentence: "Confirm only if you know this, or if the owner wrote it to you. The rent check then counts with it.", confirm: "Yes, use it", decline: "No" },
};
const NO_FLAT = "There is no such flat on the page. Read the flats with get_comparison.";
/** The readable details of one of these actions, or its refusal. */
export function rentDetails(action, { flat: id, what, value, who }, state) {
  const flat = state.flats.find((f) => f.id === id);
  if (!flat) return { refusal: NO_FLAT };
  if (action === "rent_asking_rents") return districtOf(flat) ? { "Sent, and nothing else": `the district ${districtOf(flat)}` } : { refusal: "The district of this flat is not known." };
  if (!isRentFact(what)) return { refusal: "The rent check asks about built, furnished or exception." };
  return { Question: RENT_TITLES[what][0], Flat: flat.name, ...(action === "rent_note" && { [who === "owner" ? "The owner wrote" : "You said"]: String(value) }) };
}
/** What stands on the card for GUTHMANN, so that the press counts for this one call (agents/rent-actions.js). */
export const nearCard = (state, id) => [{ name: "GUTHMANN", sentence: districtOf(state.flats.find((f) => f.id === id)) }];
