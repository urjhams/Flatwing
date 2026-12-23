// Four handles on a photo of a sheet. No packages. The look is in plan_step.css.
import { CORNERS, backing, clamp, findSheet, fit, inset, isSheet, keyStep, lensPlace, lensSource, moveCorner, toPicture, toScreen, unplaced } from "./corner_math.js";

const LENS = 136, ZOOM = 3;
const el = (tag, cls, more = {}) => Object.assign(document.createElement(tag), { className: cls }, more);
const sizeOf = (image) => [image.naturalWidth || image.width, image.naturalHeight || image.height];

/** The corners of the sheet if they are easy to see, else null. In picture pixels. */
export function guessCorners(image) {
  const [w, h] = sizeOf(image), s = Math.min(1, 400 / Math.max(w, h)), c = el("canvas", "");
  [c.width, c.height] = backing(w, h, s);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, c.width, c.height);
  const found = findSheet(g.getImageData(0, 0, c.width, c.height));
  return found && found.map(([x, y]) => clamp([((x + 0.5) * w) / c.width, ((y + 0.5) * h) / c.height], w, h));
}

/** The part of the window in which the magnifier is not cut off by a panel that hides what sticks out. */
function openRoom(node) {
  const room = { left: 6, top: 6, right: document.documentElement.clientWidth - 6 };
  for (let p = node.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflow === "visible") continue;
    const r = p.getBoundingClientRect();
    room.left = Math.max(room.left, r.left); room.top = Math.max(room.top, r.top); room.right = Math.min(room.right, r.right);
  }
  return room;
}

/**
 * Shows the photo with four corners to drag. `initial` and getCorners() are picture pixels: top left, top right, bottom right,
 * bottom left. onChange(corners) is called with every new valid shape. When no sheet was found the rings start on a placeholder, and
 * getLeft() says how many of them nobody has moved yet.
 */
export function mountCorners(container, image, { onChange, initial } = {}) {
  const [w, h] = sizeOf(image);
  const start = inset(w, h);
  let corners = initial && isSheet(initial, w, h) ? initial.map((p) => [...p]) : guessCorners(image) ?? start;
  let view, held = null, room, talk;

  const root = el("div", "pc"), stage = el("div", "pc-stage"), photo = el("canvas", "pc-photo");
  const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg"), lens = el("canvas", "pc-lens", { hidden: true });
  const live = el("p", "pc-vh"), help = el("p", "pc-vh", { id: "pc-help-" + Math.random().toString(36).slice(2), textContent: "Arrow keys move this corner. With Shift it moves ten times as far." });
  live.setAttribute("aria-live", "polite");
  for (const x of [lines, lens, photo]) x.setAttribute("aria-hidden", "true");
  lines.setAttribute("class", "pc-lines");
  const shapes = ["pc-under", "pc-over"].map((cls) => { const p = document.createElementNS(lines.namespaceURI, "polygon"); p.setAttribute("class", cls); lines.append(p); return p; });
  const handles = CORNERS.map((name, i) => { const b = el("button", "pc-handle", { type: "button" }); b.setAttribute("aria-label", name); b.setAttribute("aria-describedby", help.id); b.dataset.corner = i; return b; });
  stage.append(photo, lines, ...handles);
  root.append(stage, lens, help, live);
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Four corners of the sheet");
  container.append(root);

  const draw = (shape = corners, ok = true) => {
    const at = shape.map((p) => toScreen(view, p));
    shapes.forEach((s) => s.setAttribute("points", at.map((p) => p.join()).join(" ")));
    const open = unplaced(shape, start);
    handles.forEach((b, i) => { b.style.transform = `translate(${at[i][0]}px,${at[i][1]}px)`; b.classList.toggle("pc-open", open[i]); });
    root.classList.toggle("pc-no", !ok);
  };
  const layout = () => {
    const css = getComputedStyle(root), pad = parseFloat(css.paddingLeft), wide = root.clientWidth - 2 * pad, tall = parseFloat(css.maxHeight) - 2 * pad;
    if (wide <= 0) return;
    const f = fit(w, h, wide, tall > 0 ? tall : Infinity);
    view = { ...f, x: 0, y: 0 };
    stage.style.width = f.w + "px"; stage.style.height = f.h + "px";
    [photo.width, photo.height] = backing(f.w, f.h, devicePixelRatio);
    const g = photo.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 0, 0, photo.width, photo.height);
    draw();
  };

  /** `by` is the finger, or the corner itself for the keyboard, in the window. */
  const magnify = (corner, by) => {
    const spot = lensPlace(by, LENS, room), from = root.getBoundingClientRect(), src = lensSource(view, corner, LENS, ZOOM);
    lens.hidden = false;
    lens.dataset.side = spot.below ? "below" : "above";
    lens.style.transform = `translate(${spot.x - LENS / 2 - from.left}px,${spot.y - LENS / 2 - from.top}px)`;
    [lens.width, lens.height] = backing(LENS, LENS, devicePixelRatio);
    const g = lens.getContext("2d"), n = lens.width, k = n / src.side, m = n / 2;
    g.fillStyle = "#2b2f3a"; g.fillRect(0, 0, n, n);
    // the +0.5 puts the middle of the pixel under the cross
    g.setTransform(k, 0, 0, k, -(src.x + 0.5) * k, -(src.y + 0.5) * k);
    g.drawImage(image, 0, 0, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const [colour, thick] of [["#fff", 4], ["#111318", 1.5]]) {
      g.strokeStyle = colour; g.lineWidth = thick * devicePixelRatio; g.beginPath();
      g.moveTo(m, m * 0.5); g.lineTo(m, m * 1.5); g.moveTo(m * 0.5, m); g.lineTo(m * 1.5, m); g.stroke();
    }
  };
  const say = (text) => { clearTimeout(talk); talk = setTimeout(() => (live.textContent = text), 250); };
  const tell = (i) => say(`${CORNERS[i]}: ${Math.round(corners[i][0])} across, ${Math.round(corners[i][1])} down${getLeft() ? `. ${getLeft()} to go` : ""}`);
  const refuse = () => say("The corners cannot cross or lie on each other. The corner went back.");
  const take = (next) => { corners = next; onChange?.(getCorners()); };
  const getCorners = () => corners.map((p) => [...p]);
  const getLeft = () => unplaced(corners, start).filter(Boolean).length;

  handles.forEach((b, i) => {
    b.addEventListener("pointerdown", (e) => {
      if (held || e.button) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      b.setPointerCapture(e.pointerId);
      const box = stage.getBoundingClientRect(), c = toScreen(view, corners[i]);
      room = openRoom(root);
      // the corner keeps its distance to the finger, so it does not jump at the first touch
      held = { id: e.pointerId, off: [box.left + c[0] - e.clientX, box.top + c[1] - e.clientY], ok: true };
      b.classList.add("pc-held");
      magnify(corners[i], [e.clientX, e.clientY]);
    });
    b.addEventListener("pointermove", (e) => {
      if (held?.id !== e.pointerId) return;
      const box = stage.getBoundingClientRect();
      const next = moveCorner(corners, i, toPicture(view, [e.clientX + held.off[0] - box.left, e.clientY + held.off[1] - box.top]), w, h);
      held.ok = next.ok;
      if (next.ok) take(next.corners);
      draw(next.corners, next.ok);
      magnify(next.corners[i], [e.clientX, e.clientY]);
    });
    const drop = (e) => {
      if (held?.id !== e.pointerId) return;
      const { ok } = held;
      held = null;
      b.classList.remove("pc-held");
      lens.hidden = true;
      draw(); // back to the last valid shape
      if (ok) tell(i); else refuse();
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(type, drop);
    b.addEventListener("keydown", (e) => {
      const step = keyStep(e.key, e.shiftKey);
      if (!step || held) return;
      e.preventDefault();
      const next = moveCorner(corners, i, [corners[i][0] + step[0], corners[i][1] + step[1]], w, h);
      if (next.ok) { take(next.corners); tell(i); } else refuse();
      draw();
      const box = stage.getBoundingClientRect(), c = toScreen(view, corners[i]);
      room = openRoom(root);
      magnify(corners[i], [box.left + c[0], box.top + c[1]]);
    });
    b.addEventListener("blur", () => { if (!held) lens.hidden = true; });
  });

  layout();
  const watch = new ResizeObserver(layout);
  watch.observe(container);
  addEventListener("resize", layout);
  return {
    getCorners, getLeft,
    destroy() { clearTimeout(talk); watch.disconnect(); removeEventListener("resize", layout); root.remove(); },
  };
}
