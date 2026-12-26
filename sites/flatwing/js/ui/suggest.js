// Street names under an address field, from the index baked from the city's register (js/streets.js). The index is not
// part of the first load: it is fetched when an address field first gets the focus, once. The typed letters never
// leave the device. The behaviour is in ../../flows/lookup_forgiving.test.mjs.
import { readList, sharesStart, split, suggest } from "../streets.js";
import { esc } from "./views/html.js";

const INDEX = new URL("../../data/baked/streets.json", import.meta.url);
let list = null, coming = null;
/** The index, once it has arrived; else null. */
export const streetList = () => list;
/** Fetch the index, once. Null where it cannot be had: the page then does without, and the next need asks again. */
export const loadStreets = (get) => (coming ??= get(INDEX).then((baked) => (list = readList(baked))).catch(() => (coming = null)));

// Not the start of a street: a question, a link, a pasted listing.
const QUESTION = /^(?:can|may|is|are|does|do|will|would|could|should|how|what|when|where|which|who|why|has|have|darf|kann|ist|sind|gibt|hat|haben|wie|was|wann|wo|welche[rsn]?|wer|warum)(?:\s|$)/iu;
const NOT_A_STREET = /[?!:;@€\n]|https?|www\.|\//i;

/**
 * Up to five streets for what stands in the field, each name once with its districts. None once a number is typed.
 * A name that only resembles what is typed is listed when that is no street's whole name and fewer than three names
 * begin with it, and only with the same first two letters.
 */
export function streetsFor(text, streets) {
  const typed = text.trim();
  if (!streets || typed.length > 60 || (typed.match(/\p{L}/gu)?.length ?? 0) < 3 || QUESTION.test(typed) || NOT_A_STREET.test(typed) || split(typed).number !== null) return [];
  const found = suggest(typed, streets, 30);
  const begins = new Set(found.filter((s) => s.how === "exact" || s.how === "start").map((s) => s.name));
  const resembling = begins.size < 3 && !found.some((s) => s.how === "exact");
  const listed = found.filter((s) => s.how !== "near" || (resembling && sharesStart(typed, s.name)));
  const names = [...new Set(listed.map((s) => s.name))].slice(0, 5);
  return names.map((name) => ({ name, where: districtsOf(name, streets) }));
}

/** "Tegel, Charlottenburg and 3 more" */
export function districtsOf(name, streets) {
  const all = [...new Set(streets.filter((s) => s.name === name).flatMap((s) => s.districts))];
  return all.length > 3 ? `${all.slice(0, 2).join(", ")} and ${all.length - 2} more` : all.join(", ");
}

// What says something about the typed words, under the box of the start screen and under the form that adds a flat.
const SAID = '[role="status"], .meant, #free-words, #free-ask, [data-action="choose"]';

/** The combobox of one page: one list, moved under whichever address field has the focus. */
export function createSuggest({ doc, load, win = globalThis }) {
  let field = null, box, listbox, note, said, shown = [], active = -1, chosen = null;

  function build() {
    if (box) return;
    const element = (tag, attributes) => {
      const made = doc.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
      return made;
    };
    box = element("div", { id: "streets", class: "streets" });
    listbox = element("ul", { id: "street-list", role: "listbox", "aria-label": "Berlin streets" });
    note = element("p", { class: "hint" });
    said = element("p", { class: "vh", "aria-live": "polite" });
    box.append(listbox, note);
    box.hidden = true;
    doc.body.append(box, said);
  }

  /**
   * How far down the form and what it says about the typed words reach: a message, "Did you mean" and its buttons
   * stand between the field and the list, never under it. The next form's messages are not this field's.
   */
  function saidUnder(form, bottom) {
    for (let part = form.nextElementSibling; part && part.tagName !== "FORM"; part = part.nextElementSibling) {
      const at = part.matches?.(SAID) && part.getBoundingClientRect();
      if (at?.height) bottom = Math.max(bottom, at.bottom);
    }
    return bottom;
  }

  /** Under the field's form, so that its button stays free. Above it where the keyboard leaves no room below. */
  function place() {
    if (!field || box.hidden) return;
    const form = field.closest?.("form") ?? field, at = form.getBoundingClientRect?.();
    if (!at) return;
    const bottom = saidUnder(form, at.bottom);
    const view = win.visualViewport ?? { offsetTop: 0, height: win.innerHeight };
    const below = view.offsetTop + view.height - bottom - 14;
    const above = at.top - view.offsetTop - 14;
    const up = below < Math.max(1, shown.length) * 52 + 12 && above > below;
    Object.assign(box.style, {
      left: `${at.left}px`, width: `${at.width}px`,
      top: up ? "auto" : `${bottom + 8}px`, bottom: up ? `${win.innerHeight - at.top + 8}px` : "auto",
      maxHeight: `${Math.max(104, up ? above : below)}px`,
    });
  }

  function paint(hint = "") {
    listbox.innerHTML = shown.map((s, i) => `<li id="street-${i}" role="option" aria-selected="${i === active}" data-action="pick-street" data-id="${i}"><b>${esc(s.name)}</b><small>${esc(s.where)}</small></li>`).join("");
    listbox.hidden = !shown.length;
    note.textContent = hint;
    note.hidden = !hint;
    box.hidden = !shown.length && !hint;
    field.setAttribute("aria-expanded", String(shown.length > 0));
    if (active < 0) field.removeAttribute("aria-activedescendant");
    else field.setAttribute("aria-activedescendant", `street-${active}`);
    place();
  }

  function close() {
    if (!field) return;
    shown = [];
    active = -1;
    said.textContent = "";
    paint();
  }

  function input() {
    if (chosen !== null && field.value === chosen) return;
    chosen = null;
    shown = streetsFor(field.value, list);
    active = -1;
    paint();
    const count = shown.length;
    said.textContent = count ? `${count} ${count === 1 ? "street" : "streets"}. Use the arrow keys.` : "";
  }

  function pick(index) {
    const street = shown[index];
    if (!street) return null;
    field.value = chosen = `${street.name} `;
    field.focus();
    field.setSelectionRange?.(chosen.length, chosen.length);
    shown = [];
    active = -1;
    paint("Add the house number.");
    said.textContent = "Add the house number.";
    return field;
  }

  return {
    /** An address field got the focus. */
    focus(next) {
      build();
      if (field && field !== next) close();
      field = next;
      for (const [name, value] of [["role", "combobox"], ["aria-autocomplete", "list"], ["aria-controls", "street-list"], ["aria-expanded", "false"]]) field.setAttribute(name, value);
      return load()?.then?.(() => {
        if (field === next && list && next.value) input();
      });
    },
    input(target) {
      if (target === field) input();
    },
    /** True where the key was the list's: the page then does nothing else with it. */
    key(event) {
      if (event.target !== field || !shown.length) {
        if (event.target !== field || event.key !== "Escape" || box.hidden) return false;
        close(); // the hint about the house number takes its own Escape too
        event.preventDefault();
        return true;
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        active = active < 0 ? (step > 0 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length;
        paint();
      } else if (event.key === "Escape") close();
      else if (event.key === "Enter" && active >= 0) pick(active);
      else return false;
      event.preventDefault();
      return true;
    },
    pick,
    /** A press on the list must not take the focus from the field. */
    hold(event) {
      if (event.target?.closest?.("#streets")) event.preventDefault();
    },
    blur(target) {
      if (target === field) close();
    },
    close,
    /** The page was drawn anew: a list whose field is gone goes with it. */
    redrawn() {
      if (field?.isConnected === false) {
        close();
        field = null;
      } else place(); // a message may have come or gone under the field
    },
    place,
  };
}
