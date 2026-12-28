// The sheet of a screen higher than wide has its stops (order of 27 December, part 1): the middle, the default, and full,
// for reading. It is never closed. styles/sheet.css holds their heights: min-height is the middle, max-height the full one.
// The low stop, the capsule, is not built yet. A wide screen has the sheet at the left and no handle.

/** Full (true) or middle for a sheet let go at this height, moving up at "speed" px per ms (down is negative). */
export const nearestStop = (height, speed, { middle, full }) => (Math.abs(speed) > 0.4 ? speed > 0 : height > (middle + full) / 2);

/** Wires the handle (drag, tap, keys) and the round button that asks on a low screen. moved: the sheet has a new height. */
export function mountSheet($, moved) {
  const sheet = $("sheet"), grab = $("grab"), ask = $("askround");
  if (!grab?.setPointerCapture) return; // the tests' stand-in page has no handle to take hold of
  // "short": he drew it down although a consent card or a typed field would hold it full
  const tall = () => sheet.classList.contains("tall") || (!sheet.classList.contains("short") && (sheet.classList.contains("typing") || Boolean(sheet.querySelector("#asked"))));
  const set = (full) => {
    sheet.classList.toggle("tall", full);
    sheet.classList.toggle("short", !full);
    grab.setAttribute("aria-expanded", String(full));
  };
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
    const style = getComputedStyle(sheet), limits = { middle: parseFloat(style.minHeight), full: parseFloat(style.maxHeight) };
    const full = nearestStop(sheet.offsetHeight, (y - event.clientY) / Math.max(1, event.timeStamp - when), limits);
    letGo();
    set(full);
  });
  grab.addEventListener("pointercancel", letGo);
  grab.addEventListener("click", (event) => {
    if (event.detail && dragged) return; // the end of a drag, not a tap
    set(!tall());
  });
  grab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    set(event.key === "ArrowUp");
  });
  sheet.addEventListener("transitionend", (event) => { if (event.target === sheet) moved(); });
  ask.addEventListener("click", () => $("q").focus()); // the box shows itself while it has the keyboard (sheet.css)
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.target.id !== "q" || !matchMedia("(max-height:599px)").matches) return; // as in sheet.css
    event.target.blur();
    ask.focus();
  });
}
