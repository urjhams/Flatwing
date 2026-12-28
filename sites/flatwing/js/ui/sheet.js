// The sheet of a screen higher than wide has its stops (order of 27 December, part 1): the middle, the default, and full,
// for reading. It is never closed. styles/sheet.css holds their heights: min-height is the middle, max-height the full one.
// The low stop, the capsule, is not built yet. A wide screen has the sheet at the left and no handle.

/**
 * The stops, lowest first. height: from the sheet's computed style. mark: the class of a sheet the visitor put there.
 * The capsule lane adds its low stop here, in front; the handle works on whatever stands in this list.
 */
export const STOPS = [
  { name: "middle", mark: "short", height: (style) => parseFloat(style.minHeight) },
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
    if (event.clientY !== held.seen.at(-1)[1]) held.seen.push([event.timeStamp, event.clientY]); // movements only
  });
  grab.addEventListener("pointerup", (event) => {
    if (!held || !dragged) return void (held = null);
    // The speed is that of the last movement, counted to where it ended and not to the release: under load the release
    // comes late, and the flick would look like a slow drag. A quarter of a second without movement is a finger at rest.
    const { seen } = held;
    if (event.clientY !== seen.at(-1)[1]) seen.push([event.timeStamp, event.clientY]);
    const [end, last] = seen.at(-1), [when, y] = seen.slice(0, -1).find(([at]) => at >= end - 100) ?? seen.at(-2);
    const speed = event.timeStamp - end > 250 ? 0 : (y - last) / Math.max(1, end - when);
    const style = getComputedStyle(sheet);
    const at = nearestStop(sheet.offsetHeight, speed, STOPS.map((stop) => stop.height(style)));
    letGo();
    set(at);
  });
  grab.addEventListener("pointercancel", letGo);
  grab.addEventListener("click", (event) => {
    if (event.detail && dragged) return; // the end of a drag, not a tap
    set(stopNow() === STOPS.length - 1 ? MIDDLE : STOPS.length - 1); // a tap: full, and back to the middle
  });
  grab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    set(Math.max(0, Math.min(STOPS.length - 1, stopNow() + (event.key === "ArrowUp" ? 1 : -1))));
  });
  sheet.addEventListener("transitionend", (event) => { if (event.target === sheet) moved(); });
  // Whether the box is open on a low screen is the page's own state (sheet.css): Safari does not focus a pressed button.
  const dock = $("dock"), low = () => matchMedia("(max-height:599px)").matches; // as in sheet.css
  const asking = (on) => dock.classList.toggle("boxopen", on);
  const leave = () => { if (dock.contains(document.activeElement)) document.activeElement.blur(); };
  ask.addEventListener("click", () => { asking(true); $("q").focus(); });
  for (const type of ["pointerdown", "focusin"]) dock.addEventListener(type, () => asking(true));
  document.addEventListener("pointerdown", (event) => {
    if (event.target.closest?.("#dock, #askround, #streets")) return; // #streets: the street names under the box
    asking(false);
    if (low()) leave();
  });
  document.addEventListener("submit", (event) => {
    if (event.target.id !== "ask-bar" || !low()) return;
    asking(false); // words that stay in the box keep it open (sheet.css), and the keyboard
    if ($("q").value) return;
    leave();
    ask.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !low()) return;
    asking(false);
    if (!dock.contains(event.target)) return;
    leave();
    ask.focus();
  });
}
