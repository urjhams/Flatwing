// "See this flat" (BH-280): a pasted listing no longer opens its flat by itself. For tests that only need the flat
// open: these open the listing that was just added, where the page did not. Today it does, so they change nothing.
// ponytail: opens with store.open; press the button itself here once it is built.
import { page } from "../agents/page_link.js";
import { addText as paste, open } from "../js/ui/store.js";

const unopened = (before, after) => after.flats.find((f) => f.text && after.at !== f.id && !before?.flats.some((b) => b.id === f.id));

/** store.addText, then the press. */
export function addText(state, text, how) {
  const next = paste(state, text, how);
  const flat = unopened(state, next);
  return flat ? open(next, flat.id) : next;
}

/** The same on the running page (js/ui/dom.js), around whatever puts the listing there (a paste event too). */
export async function seeing(act) {
  const before = page?.get();
  await act();
  const after = page?.get();
  const flat = after && unopened(before, after);
  if (!flat) return;
  page.update(open(after, flat.id));
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
}
