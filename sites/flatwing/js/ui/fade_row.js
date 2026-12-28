// A row that scrolls sideways and fades at an edge only while more is hidden there (page.css and capsule.css draw the
// mask from --l and --r): the flats, the ready questions and the questions about a flat.
export const FADE = 24; // px at an edge that fade out

/** room: the row's own padding at its ends. Under it, nothing is hidden. */
export function fadeEdges(row, room) {
  if (!row?.style?.setProperty) return; // no row on this screen
  row.style.setProperty("--l", row.scrollLeft > room ? FADE + "px" : "0px");
  row.style.setProperty("--r", row.scrollLeft < row.scrollWidth - row.clientWidth - room ? FADE + "px" : "0px");
}

/** Scrolls the row no further than needed for this item to stand clear of both edges. It rests where an item begins, where the row snaps. */
export function bring(row, item, behavior, items) {
  const from = item.offsetLeft - FADE, to = item.offsetLeft + item.offsetWidth + FADE - row.clientWidth;
  let left = row.scrollLeft;
  if (left > from) left = from;
  else if (left < to) left = Math.min(from, items.map((one) => one.offsetLeft - FADE).find((start) => start >= to) ?? to);
  // Also where the item already stands clear: a glide from the press before may still run, and would carry it out of view.
  else behavior = "instant";
  row.scrollTo({ left, behavior });
}
