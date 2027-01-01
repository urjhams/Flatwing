// What was added to the box on the start page, one row each, until Search (BH-266, BH-270, BH-271). Pure, as store.js.
import { addText, createState, open, routeOf } from "./store.js";
import { readLink } from "../read_input.js";

export const LINK = /^(?:https?:\/\/|www\.)\S+/i;
const key = (text) => text.trim().replace(/\s+/g, " ");

const push = (state, row) => {
  const n = state.nextRow ?? 1;
  return { ...state, nextRow: n + 1, rows: [...(state.rows ?? []), { id: `row-${n}`, ...row }] };
};

/** What one line says about a pasted text, and whether Search can open it. Read as today, on an empty page. */
function read(text) {
  const link = readLink(text); // the whole text only: a listing that starts with a link is a listing (BH-270)
  if (link?.kind === "portal") return { line: link.sentence, opens: false };
  const dry = addText(createState(), text);
  const flat = dry.flats.find((f) => !f.sample);
  if (!flat) return { line: dry.notice, opens: false };
  const line = flat.query ? `Address read: ${flat.query}` : flat.text ? dry.notice ?? "Listing text read, no street and house number." : "Map point read.";
  return { line, opens: true };
}

/** One more row. The same text twice is one row; a typed question goes to `ask` and makes none. */
export function putInBox(state, text, { ask } = {}) {
  const words = text.trim();
  if (!words || state.rows?.some((r) => r.text !== undefined && key(r.text) === key(words))) return state;
  if (!LINK.test(words)) {
    const route = routeOf(state, words, null);
    if (route === "assistant" || route === "page") {
      ask?.(words);
      return state;
    }
  }
  return push(state, { text: words, label: words.split("\n")[0], ...read(words) });
}

/** A file that was read (ui/read_file.js). Files are not taken by the page yet: slice 2 adds the buttons and the drop. */
export function fileRow(state, name, { facts, streets, why }) {
  const line = why ?? (facts.address ? "Address found" : streets.length ? `Which street is it? ${streets.join(", ")}` : "No address found");
  return push(state, { label: name, line, opens: false, address: facts.address });
}

export const removeRow = (state, rowId) => ({ ...state, rows: state.rows.filter((r) => r.id !== rowId) });

/**
 * Every row that can be opened becomes a flat. `flying` is the first of them and no flat page is open. The rows that
 * cannot be opened stay in the box. A bare address is waited for: it opens when the city's register has answered.
 */
export async function search(state, { streets } = {}) {
  let next = state, flying = null;
  const kept = [];
  for (const row of state.rows ?? []) {
    const after = row.opens ? addText(next, row.text, { streets }) : null;
    const id = after && (after.next > next.next ? `added-${next.next}` : after.waiting);
    if (!id) {
      kept.push(after ? { ...row, line: after.notice ?? row.line, opens: false } : row);
      continue;
    }
    flying ??= id;
    next = after;
  }
  if (!flying) return { ...state, rows: kept };
  const bare = !next.flats.find((f) => f.id === flying).text;
  return { ...next, rows: kept, flying, at: null, panel: null, notice: null, waiting: bare ? flying : null };
}

export const seeFlat = (state, flatId) => open(state, flatId);
