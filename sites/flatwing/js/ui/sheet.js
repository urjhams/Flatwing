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

/** Wires the handle and the capsule (drag, tap, keys) and the round button that asks on a low screen. moved: the sheet has a new height. */
export function mountSheet($, moved) {
  const sheet = $("sheet"), grab = $("grab"), ask = $("askround");
  if (!grab?.setPointerCapture) return; // the tests' stand-in page has no handle to take hold of
  /** The stop it stands at: the one he chose, else full under a consent card or a typed field, else the middle. */
  const stopNow = () => {
    const chosen = STOPS.findIndex((stop) => sheet.classList.contains(stop.mark));
    if (chosen >= 0) return chosen;
    return sheet.classList.contains("typing") || sheet.classList.contains("carded") || sheet.querySelector("#asked") ? STOPS.length - 1 : MIDDLE;
  };
  // While a consent card waits for its answer the sheet has no low stop: it would put the card out of sight.
  const set = (to) => {
    const at = STOPS[to].name === "low" && sheet.querySelector('#pages :is([data-action$="send"], .ns-consent-actions, #ask-card):not([hidden] *)') ? MIDDLE : to;
    STOPS.forEach((stop, i) => sheet.classList.toggle(stop.mark, i === at));
  };
  // The page moves the sheet too (a card, a typed field, the start screen): the handle says what is, whoever did it.
  const say = () => grab.setAttribute("aria-expanded", String(STOPS[stopNow()].name === "full"));
  new MutationObserver(say).observe(sheet, { attributeFilter: ["class"], childList: true, subtree: true });
  say();
  let held = null, dragged = false;
  const letGo = () => {
    if (held?.low) sheet.classList.add("low"); // a drag that was cancelled; after a release set() says which stop
    held = null;
    sheet.classList.remove("drag");
    sheet.style.height = "";
  };
  // At the low stop the handle is not shown (capsule.css): the capsule takes its drag and its keys.
  const capsule = $("capsule");
  // After a drag or a key the focus goes with the sheet: to the capsule when low, and from the capsule back to the handle.
  const follow = (from) => {
    if (STOPS[stopNow()].name === "low") capsule?.focus();
    else if (from === capsule) grab.focus();
  };
  const down = (event) => {
    dragged = false;
    held = { y: event.clientY, height: sheet.offsetHeight, low: sheet.classList.contains("low"), seen: [[event.timeStamp, event.clientY]] };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event) => {
    if (!held || (!dragged && Math.abs(held.y - event.clientY) < 6)) return;
    dragged = true;
    sheet.classList.remove("low"); // the capsule shows nothing but itself: from here the sheet follows the finger
    sheet.classList.add("drag");
    sheet.style.height = held.height + held.y - event.clientY + "px"; // min-height and max-height keep it between the stops
    if (event.clientY !== held.seen.at(-1)[1]) held.seen.push([event.timeStamp, event.clientY]); // movements only
  };
  const up = (event) => {
    if (!held || !dragged) return void (held = null);
    // The speed is that of the last movement, counted to where it ended and not to the release: under load the release
    // comes late, and the flick would look like a slow drag. A quarter of a second without movement is a finger at rest.
    const { seen } = held;
    if (event.clientY !== seen.at(-1)[1]) seen.push([event.timeStamp, event.clientY]);
    const [end, last] = seen.at(-1), [when, y] = seen.slice(0, -1).find(([at]) => at >= end - 100) ?? seen.at(-2);
    const speed = event.timeStamp - end > 250 ? 0 : (y - last) / Math.max(1, end - when);
    const style = getComputedStyle(sheet), now = sheet.offsetHeight, heights = STOPS.map((stop) => stop.height(style));
    // A drag that has already gone past a stop rests at the nearest one: a flick goes no further than the finger did.
    const passed = heights.some((stop) => Math.abs(held.height - stop) > 2 && (held.height - stop) * (now - stop) < 0); // 2: offsetHeight is whole px
    const at = nearestStop(now, passed ? 0 : speed, heights);
    letGo();
    set(at);
    follow(event.currentTarget);
    // No ring after a finger or a mouse (capsule.css). Chrome would draw one if a key was the last input before the drag.
    if (capsule && STOPS[stopNow()].name === "low") capsule.dataset.quiet = "";
  };
  const keys = (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    set(Math.max(0, Math.min(STOPS.length - 1, stopNow() + (event.key === "ArrowUp" ? 1 : -1))));
    follow(event.currentTarget);
  };
  for (const handle of [grab, capsule].filter(Boolean)) {
    handle.addEventListener("pointerdown", down);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", letGo);
    handle.addEventListener("keydown", keys);
  }
  // The next key on the capsule, or leaving it, brings the keyboard's ring back.
  for (const type of ["keydown", "blur"]) capsule?.addEventListener(type, () => delete capsule.dataset.quiet);
  grab.addEventListener("click", (event) => {
    if (event.detail && dragged) return; // the end of a drag, not a tap
    set(stopNow() === MIDDLE ? STOPS.length - 1 : MIDDLE); // a tap: full, and from anywhere else the middle
  });
  sheet.addEventListener("transitionend", (event) => { if (event.target === sheet) moved(); });
  // The capsule holds no box and no reading: both of its buttons bring the middle first.
  const raise = () => { if (stopNow() < MIDDLE) set(MIDDLE); };
  capsule?.addEventListener("click", (event) => {
    if (event.detail && dragged) return; // the end of a drag, not a tap
    raise();
    grab.focus();
  });
  // Whether the box is open on a low screen is the page's own state (sheet.css): Safari does not focus a pressed button.
  const dock = $("dock"), low = () => matchMedia("(max-height:599px)").matches; // as in sheet.css
  const asking = (on) => dock.classList.toggle("boxopen", on);
  const leave = () => { if (dock.contains(document.activeElement)) document.activeElement.blur(); };
  ask.addEventListener("click", () => { raise(); asking(true); $("q").focus(); });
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
