// The plan step: a picture in, a flat in metres out. Everything happens in the page, nothing is sent. The look is in plan_step.css.
import { guessCorners, mountCorners } from "./corners.js";
import { fromCamera, readPicture, stillOut, total, without } from "./plan_math.js";

const MOST = 1100; // the longest side of the picture that is read, as in flatten()
const MAX_BYTES = 30e6;
const NO = {
  picture: "This file does not open as a picture. A JPG, a PNG or a screenshot works. For a PDF, take a screenshot of the plan.",
  large: (mb) => `This file has ${mb} MB. Pictures below 30 MB work. A screenshot of the plan is enough.`,
  plan: "That does not look like a floor plan. A scan, a screenshot or a photo of the sheet from above works.",
  sheet: "No rooms could be read on this sheet. Move each ring onto its corner of the paper and read it again. A scan or a screenshot of the plan works too.",
  size: "There is no scale bar under this plan. Add the listed size of the flat, then read it again.",
  levels: "This picture shows two levels, and only one can be read at a time. Cut it to one level and choose it again.",
  desk: "This is a sheet with a desk around it. Choose “A photo of a sheet” and check the four corners.",
  photo: "This looks like a photo, and a photo needs its corners. Choose “A photo of a sheet” and put the four corners on the paper.",
  slanted: "The picture is still slanted. Move the corners.",
  corners: "The four corners do not make a sheet. Move them onto its corners and read it again.",
};
const LIMITS = "Thin or slanted walls can run two rooms together or cut one in two, and a stairwell counts as a room until you tap it away.";
const LOCK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const m2 = (v) => v.toFixed(1) + " m²";

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k in e) e[k] = v; else e.setAttribute(k, v);
  e.append(...kids.filter(Boolean));
  return e;
};
/** The picture on white paper, at most `most` pixels on its long side. */
const paint = (image, most) => {
  const s = Math.min(1, most / Math.max(image.width, image.height)), c = h("canvas", { width: Math.max(1, Math.round(image.width * s)), height: Math.max(1, Math.round(image.height * s)) });
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height);
  return c;
};
const pixels = (c) => c.getContext("2d").getImageData(0, 0, c.width, c.height);

/**
 * Mounts the step. `size` is the listed size in m², or nothing when it is not known. onFlat(flat, about) is called after every
 * reading and after every room that is tapped away or brought back. sheet(image, { size }), if given, is readSheet(): where it
 * reads the room table of a sales sheet, its flat takes the place of the first reading of a scan. `about` has kind, corners, picture, ms and gone, the rooms
 * left out. onFlat(null, null) says that the last reading no longer holds.
 * Returns load(blob, { kind }), setSize(m2), destroy(), and two empty places for the page around it: top and bottom.
 */
export function mountPlanStep(container, { size, onFlat, sheet } = {}) {
  let picture = null, kind = null, corners = null, desk = null, shot = false, flat = null, gone = new Set(), ms = 0, note = "", busy = false, turn = 0, tool = null, watch = null;
  let last = null; // the last good reading. When the same picture is read again, the rooms tapped away stay away
  let reads = 0; // a late answer of the sheet reader counts only for the reading it was asked for
  const top = h("div"), bottom = h("div"), head = h("div", { className: "ps-head" }), kinds = h("div", { className: "ps-kinds", role: "group", "aria-label": "What is in the picture?" });
  const stage = h("div", { className: "ps-stage" }), acts = h("div", { className: "ps-acts" }), stop = h("p", { className: "ps-stop", role: "alert", hidden: true }), stay = h("p", { className: "ps-stay" });
  stay.innerHTML = LOCK; stay.append("The picture stays on this device.");
  const pick = (camera) => h("input", { type: "file", accept: "image/*", hidden: true, ...(camera && { capture: "environment" }), onchange: (e) => { const f = e.target.files[0]; if (f) load(f, camera ? { kind: "photo" } : {}); e.target.value = ""; } });
  const files = pick(false), camera = pick(true);
  const root = h("div", { className: "ps" }, h("div", { className: "ps-in" },
    h("div", { className: "ps-a" }, top, head, kinds), stage, h("div", { className: "ps-b ps-acts" }, stop, acts, stay, bottom)), files, camera);
  container.append(root);

  const big = (text, onclick, amber) => h("button", { type: "button", className: amber ? "ps-big a" : "ps-big", onclick }, text);
  const another = () => big("Another picture", () => files.click());
  const title = (text, sub, main) => head.replaceChildren(h("h2", { tabIndex: -1 }, text), ...(sub ? [h("p", { className: main ? "" : "ps-sub" }, sub)] : []));
  const focus = () => head.querySelector("h2").focus();
  const clear = () => { tool?.destroy(); tool = null; watch?.disconnect(); watch = null; stage.replaceChildren(); };
  const refuse = (text) => { note = text; stop.textContent = text; stop.hidden = !text; if (text) stop.scrollIntoView({ block: "nearest" }); };
  const forget = () => { reads++; if (flat) onFlat?.(null, null); flat = null; gone = new Set(); };
  const tell = () => onFlat?.(without(flat, gone), { kind, corners: kind === "photo" ? corners : null, picture: { width: picture.canvas.width, height: picture.canvas.height, from: picture.from }, ms, gone: flat.rooms.filter((r) => gone.has(r.id)) });

  root.addEventListener("dragover", (e) => e.preventDefault());
  root.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); });

  function showStart() {
    clear();
    stage.append(h("p", { className: "ps-drop" }, "Or drop the plan here"));
    title("See how big each room is", "Choose the floor plan from the listing, or take a photo of the sheet.");
    kinds.hidden = true;
    acts.replaceChildren(big("Choose a picture", () => files.click(), true), ...(matchMedia("(pointer: coarse)").matches ? [big("Take a photo", () => camera.click())] : []));
  }

  /** The main button. It waits until every ring that started on a placeholder has been moved. */
  const ready = () => {
    const left = tool?.getLeft() ?? 0, b = acts.querySelector(".ps-big");
    b.disabled = left > 0; b.classList.toggle("a", !left);
    b.textContent = left ? `${left} ${left === 1 ? "corner" : "corners"} to go` : "Read the plan";
  };

  function showPicture() {
    clear();
    if (kind === "photo") title("Put the four corners on the sheet", "Lay the paper flat.");
    else if (kind) title("Ready to read");
    else title("What is in the picture?", "A photo needs its four corners. A scan is read as it is.");
    kinds.hidden = false;
    kinds.replaceChildren(...[["scan", "A scan or a screenshot"], ["photo", "A photo of a sheet"]].map(([k, text]) => h("button", { type: "button", "aria-pressed": String(kind === k), onclick: () => {
      if (busy || kind === k) return;
      kind = k; refuse(""); showPicture(); kinds.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
    } }, text)));
    if (kind === "photo") {
      tool = mountCorners(stage, picture.canvas, { initial: corners ?? desk ?? undefined, onChange: (c) => { corners = c; ready(); if (note) refuse(""); } });
      corners = tool.getCorners();
    } else stage.append(picture.canvas);
    acts.replaceChildren(...(kind ? [big("Read the plan", read, true)] : []), another());
    if (kind) ready();
  }

  function showFlat() {
    clear();
    const now = without(flat, gone), n = now.rooms.length, area = new Map(now.rooms.map((r) => [r.id, r.m2])), order = [...flat.rooms].sort((p, q) => q.m2 - p.m2).map((r) => r.id);
    const scale = now.source === "sheet" ? "Room names and printed areas from the table on the sheet" : now.scale === "bar" ? "Scale from the bar under the plan" : `Scale from the listed size of ${size} m²`;
    title(`${n} ${n === 1 ? "space" : "spaces"}, ${m2(total(now.rooms))}`, scale, true);
    kinds.hidden = true;
    const toggle = (id) => {
      if (gone.has(id)) gone.delete(id); else if (n > 1) gone.add(id); else return;
      showFlat(); tell();
      acts.querySelector(`[data-room="${id}"]`).focus({ preventScroll: true });
    };
    const canvas = h("canvas", { role: "img", "aria-label": "The plan as it was read. The list has the same rooms." });
    stage.append(h("div", { className: "ps-plan" }, canvas));
    const drawn = drawFlat(canvas, stage, flat, order, area);
    watch = new ResizeObserver(drawn.draw); watch.observe(stage);
    canvas.addEventListener("click", (e) => { const id = drawn.at(e.offsetX, e.offsetY); if (id != null) toggle(id); });
    const row = (id, i) => {
      const off = gone.has(id), text = off ? "Bring back" : "Not a room";
      return h("li", { className: off ? "ps-off" : "" }, h("i", {}, String(i + 1)), h("b", {}, off ? "Left out" : m2(area.get(id))),
        h("button", { type: "button", disabled: !off && n === 1, "data-room": id, "aria-label": `${text}: room ${i + 1}`, onclick: () => toggle(id) }, text));
    };
    acts.replaceChildren(h("p", { className: "ps-sub ps-pad" }, LIMITS), h("ul", { className: "ps-rooms" }, ...order.map(row)),
      h("div", { className: "ps-two" }, kind === "photo" && big("Move the corners", () => { forget(); showPicture(); focus(); }), another()));
  }

  async function load(blob, { kind: given = null } = {}) {
    const mine = ++turn;
    if (blob.size >= MAX_BYTES) return refuse(NO.large(Math.round(blob.size / 1e6)));
    let image, start;
    try { [image, start] = await Promise.all([createImageBitmap(blob), blob.slice(0, 131072).arrayBuffer()]); } catch { if (mine === turn) refuse(NO.picture); return; }
    if (mine !== turn) return image.close();
    refuse(""); forget(); busy = false; corners = null;
    // A photo keeps twice the pixels: the sheet is only a part of it, and flatten() makes it 1100 at most.
    picture = { canvas: paint(image, MOST * 2), from: { width: image.width, height: image.height } };
    image.close();
    Object.assign(picture.canvas, { className: "ps-look", role: "img", ariaLabel: "The picture you chose" });
    desk = guessCorners(picture.canvas); shot = fromCamera(start);
    kind = given ?? (desk || shot ? "photo" : null);
    showPicture(); focus();
  }

  async function read() {
    if (busy) return;
    // A sheet on a desk read as a scan gives wrong rooms, not an error. It is stopped here.
    if (kind === "scan" && desk) return refuse(NO.desk);
    if (kind === "scan" && shot) return refuse(NO.photo);
    if (tool?.getLeft()) return;
    const mine = picture;
    busy = true; refuse("");
    acts.querySelector(".a")?.replaceChildren(h("span", { className: "ps-spin" }), "Reading the plan");
    await new Promise((r) => setTimeout(r, 40)); // lets the button change first
    if (mine !== picture) return;
    const got = work(), at = ++reads, asked = kind === "scan" && sheet, failed = typeof got === "string";
    const fail = () => { forget(); showPicture(); refuse(got); };
    const show = (next) => {
      const how = String([kind, kind === "photo" ? corners : ""]);
      gone = last?.picture === picture && last.how === how ? stillOut(last.flat, last.gone, next) : new Set();
      flat = next; last = { picture, how, flat, gone };
      showFlat(); tell();
    };
    if (!failed) { busy = false; show(got); focus(); }
    // The words of a sheet take seconds to read: the walls are shown first, and the sheet's reading follows.
    const found = asked ? fromSheet(await sheet(pixels(paint(mine.canvas, MOST)), { size }).catch(() => null)) : null;
    if (at !== reads || mine !== picture || kind !== (asked ? "scan" : kind)) return;
    busy = false;
    if (found) { refuse(""); show(found); if (failed) focus(); } else if (failed) fail();
  }

  /** The flat, or the sentence that says why not. */
  function work() {
    const t0 = performance.now(), noPlan = kind === "photo" ? NO.sheet : NO.plan;
    try {
      const image = pixels(kind === "photo" ? picture.canvas : paint(picture.canvas, MOST)), { flat: got, no } = readPicture(image, { kind, corners, size });
      ms = Math.round(performance.now() - t0);
      return got ?? (no === "plan" ? noPlan : NO[no]);
    } catch { return noPlan; }
  }

  showStart();
  return {
    top, bottom, load,
    setSize(next) { if (next === size || (!(next > 0) && !(size > 0))) return; size = next; if (flat) read(); else if (note === NO.size) refuse(""); },
    destroy() { turn++; picture = null; clear(); root.remove(); },
  };
}

/** The flat of a sales sheet, its rooms with the table's names and printed areas, or null where no table was read. */
function fromSheet(read) {
  if (!read?.flat || read.no || !read.rooms.some((r) => r.printed !== undefined)) return null;
  const rooms = read.flat.rooms.map((r) => {
    const own = read.rooms.find((q) => q.id === r.id);
    return { ...r, name: own?.names.join(" and ") || r.name, sure: Boolean(own?.sure), printed: own?.printed };
  });
  return { ...read.flat, rooms, source: "sheet", sheetFloor: read.facts.floor?.value };
}

/** Draws walls, openings and rooms into the width of `box`. at(x, y) tells which room is there. */
function drawFlat(canvas, box, flat, order, area) {
  let s;
  const all = [...flat.walls, ...flat.open.map((o) => o.r)], [x0, y0] = [0, 1].map((k) => Math.min(...all.map((r) => r[k]))), [x1, y1] = [2, 3].map((k) => Math.max(...all.map((r) => r[k])));
  const draw = () => {
    const wide = box.clientWidth - 36, tall = innerHeight * (box.clientWidth > 500 ? 0.84 : 0.5);
    if (wide <= 0) return;
    s = Math.min(wide / (x1 - x0), tall / (y1 - y0));
    const W = (x1 - x0) * s, H = (y1 - y0) * s, d = devicePixelRatio, g = canvas.getContext("2d");
    canvas.style.width = W + "px"; canvas.style.height = H + "px"; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    const px = (r) => ({ x: (r[0] - x0) * s, y: (r[1] - y0) * s, w: (r[2] - r[0]) * s, h: (r[3] - r[1]) * s });
    const fill = (r, colour, more) => { const p = px(r); g.fillStyle = colour; g.fillRect(p.x - more, p.y - more, p.w + 2 * more, p.h + 2 * more); };
    for (const r of flat.rooms) for (const f of r.floor) fill(f, area.has(r.id) ? "#ffffff" : "#c9ccd3", 0.5);
    for (const o of flat.open) fill(o.r, o.kind === "window" ? "#9cc3df" : "#ffffff", 0.3);
    for (const r of flat.walls) fill(r, "#111318", 0.4 + 0.012 * s); // a little more closes the notches of a grainy photo
    g.textAlign = "center"; g.textBaseline = "middle";
    const font = (weight) => (g.font = `${weight} 15px -apple-system,BlinkMacSystemFont,Inter,"Segoe UI",Roboto,sans-serif`);
    const space = (p) => Math.min(p.w, 110) * Math.min(p.h, 60);
    order.forEach((id, i) => {
      // the words stand in the roomiest part of the floor
      const parts = flat.rooms.find((q) => q.id === id).floor.map(px), p = parts.reduce((a, b) => (space(b) > space(a) ? b : a)), on = area.has(id), x = p.x + p.w / 2, y = p.y + p.h / 2, text = on ? m2(area.get(id)) : "Not a room";
      g.fillStyle = on ? "#111318" : "#3f4450";
      font(on ? 600 : 400);
      // both lines fit when the box around them lies on this room, which a grainy photo cuts into many flat strips
      const half = g.measureText(text).width / 2 + 3, inRoom = (u, v) => parts.some((q) => u >= q.x - 1 && u <= q.x + q.w + 1 && v >= q.y - 1 && v <= q.y + q.h + 1);
      const both = [-1, 0, 1].every((a) => [-23, -12, 0, 12, 23].every((b) => inRoom(x + a * half, y + b)));
      if (both) g.fillText(text, x, y + 11);
      font(700);
      if (both || Math.min(p.w, p.h) > 14) g.fillText(String(i + 1), x, both ? y - 9 : y);
    });
  };
  draw();
  return { draw, at: (x, y) => flat.rooms.find((r) => r.floor.some((f) => x / s + x0 >= f[0] && x / s + x0 <= f[2] && y / s + y0 >= f[1] && y / s + y0 <= f[3]))?.id };
}
