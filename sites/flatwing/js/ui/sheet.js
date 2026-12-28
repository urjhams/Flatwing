// The sheet of a screen higher than wide has its stops (order of 27 December, part 1): low, a floating capsule; the
// middle, the default; and full, for reading. It is never closed. styles/sheet.css and capsule.css hold their heights:
// min-height is the low one, --mid the middle, max-height the full one. A wide screen has the sheet at the left and no handle.

/**
 * The stops, lowest first. height: from the sheet's computed style. mark: the class of a sheet the visitor put there.
 * The capsule lane adds its low stop here, in front; the handle works on whatever stands in this list.
 */
export const STOPS = [
  { name: "low", mark: "low", height: (style) => parseFloat(style.minHeight) },
  { name: "middle", mark: "short", height: (style) => parseFloat(style.getPropertyValue("--mid")) },
  { name: "full", mark: "tall", height: (style) => parseFloat(style.maxHeight) },
];
const MIDDLE = STOPS.findIndex((stop) => stop.name === "middle");

/**
 * Which of these heights (lowest first) a sheet goes to that is let go at this height, moving up at "speed" px per ms (down
 * is negative): the nearest one, or after a flick the next one that way. Never below the lowest: it is never closed.
 */
export function nearestStop(height, speed, heights) {
  const last = heights.length - 1;
  if (Math.abs(speed) <= 0.4) return heights.reduce((best, stop, i) => (Math.abs(stop - height) < Math.abs(heights[best] - height) ? i : best), 0);
  if (speed < 0) return Math.max(0, heights.findLastIndex((stop) => stop < height));
  const above = heights.findIndex((stop) => stop > height);
  return above < 0 ? last : above;
}

/** Wires the handle (drag, tap, keys) and the round button that asks on a low screen. moved: the sheet has a new height. */
export function mountSheet($, moved) {
  const sheet = $("sheet"), grab = $("grab"), ask = $("askround");
  if (!grab?.setPointerCapture) return; // the tests' stand-in page has no handle to take hold of
  /** The stop it stands at: the one he chose, else full under a consent card or a typed field, else the middle. */
  const stopNow = () => {
    const chosen = STOPS.findIndex((stop) => sheet.classList.contains(stop.mark));
    if (chosen >= 0) return chosen;
    return sheet.classList.contains("typing") || sheet.querySelector("#asked") ? STOPS.length - 1 : MIDDLE;
  };
  const set = (at) => STOPS.forEach((stop, i) => sheet.classList.toggle(stop.mark, i === at));
  // The page moves the sheet too (a card, a typed field, the start screen): the handle says what is, whoever did it.
  const say = () => grab.setAttribute("aria-expanded", String(STOPS[stopNow()].name === "full"));
  new MutationObserver(say).observe(sheet, { attributeFilter: ["class"], childList: true, subtree: true });
  say();
  let held = null, dragged = false;
  const letGo = () => {
    held = null;
    sheet.classList.remove("drag");
    sheet.style.height = "";
  };
  grab.addEventListener("pointerdown", (event) => {
    dragged = false;
    held = { y: event.clientY, height: sheet.offsetHeight, seen: [[event.timeStamp, event.clientY]] };
    grab.setPointerCapture(event.pointerId);
  });
  grab.addEventListener("pointermove", (event) => {
    if (!held || (!dragged && Math.abs(held.y - event.clientY) < 6)) return;
    dragged = true;
    sheet.classList.add("drag");
    sheet.style.height = held.height + held.y - event.clientY + "px"; // min-height and max-height keep it between the stops
    held.seen.push([event.timeStamp, event.clientY]);
  });
  grab.addEventListener("pointerup", (event) => {
    if (!held || !dragged) return void (held = null);
    const [when, y] = held.seen.find(([at]) => at >= event.timeStamp - 100) ?? [event.timeStamp, event.clientY];
    const style = getComputedStyle(sheet), now = sheet.offsetHeight, heights = STOPS.map((stop) => stop.height(style));
    // A drag that has already gone past a stop rests at the nearest one: a flick goes no further than the finger did.
    const passed = heights.some((stop) => Math.abs(held.height - stop) > 2 && (held.height - stop) * (now - stop) < 0); // 2: offsetHeight is whole px
    const at = nearestStop(now, passed ? 0 : (y - event.clientY) / Math.max(1, event.timeStamp - when), heights);
    letGo();
    set(at);
  });
  grab.addEventListener("pointercancel", letGo);
  grab.addEventListener("click", (event) => {
    if (event.detail && dragged) return; // the end of a drag, not a tap
    set(stopNow() === MIDDLE ? STOPS.length - 1 : MIDDLE); // a tap: full, and from anywhere else the middle
  });
  grab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    set(Math.max(0, Math.min(STOPS.length - 1, stopNow() + (event.key === "ArrowUp" ? 1 : -1))));
  });
  sheet.addEventListener("transitionend", (event) => { if (event.target === sheet) moved(); });
  // The capsule holds no box and no reading: both of its buttons bring the middle first.
  const raise = () => { if (stopNow() < MIDDLE) set(MIDDLE); };
  $("capsule")?.addEventListener("click", () => { raise(); grab.focus(); });
  ask.addEventListener("click", () => { raise(); $("q").focus(); }); // the box shows itself while it has the keyboard (sheet.css)
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.target.id !== "q" || !matchMedia("(max-height:599px)").matches) return; // as in sheet.css
    event.target.blur();
    ask.focus();
  });
}
