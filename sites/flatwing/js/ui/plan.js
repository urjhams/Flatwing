// The floor plan step inside the flat page (slice PG-11). The behaviour is in ../../flows/plan.test.mjs.
// Reading the picture is packages/plan-reader's job. Here: its place in the page and what its result changes.
import { MARZAHN_FLAT } from "../marzahn_flat.js";
import { settle } from "../settle.js";
import { sunOf } from "../sun.js";
import { readPlanSheet } from "./read_file.js";
import { KREUZBERG_FLAT } from "../world/sample_flat.js";
import { correct, floorOf, setFloor } from "./store.js";
import { esc, unitIn } from "./views/html.js";
import { icon } from "./views/icons.js";

// Relative to the site root. The deploy copies packages/plan-reader to sites/flatwing/plan-reader/.
export const PLAN_READER = "./plan-reader/";
export const PLAN_CSS = `${PLAN_READER}ui/plan_step.css`;

const NOT_LOADED = "The floor plan step could not be loaded. Reload the page to try again.";

// The pictures that must be shown with a credit, by the SHA-256 of the file: a file's name alone proves nothing.
// tests/fixtures/plans/p2.jpg, the plan of the Marzahn sample. Its licence asks for the author, the licence and the change.
const P2_CREDIT = `<p class="src">Grundriss Plattenbau P2 by <a href="https://commons.wikimedia.org/wiki/File:Grundriss_Plattenbau_P2.JPG" target="_blank" rel="noopener">Martin Püschel, Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>. Enlarged from the original.</p>`;
const CREDITS = { "6ac716cfaf38efa531512016c0b57a25898d38a58ee94b3aa3824b19ebb716ab": P2_CREDIT };

// The samples come with their rooms and their street side: sample data, as their listings are. All are listed with
// 72 m². Kreuzberg and Karlshorst share the one invented drawing of the prototype, Marzahn has the rooms of the plan P2
// (a living room and three more, the 4 rooms its invented listing names).
// flats.js holds the side of the bedroom that these plans show.
const SAMPLE_PLANS = { kreuzberg: KREUZBERG_FLAT, karlshorst: KREUZBERG_FLAT, marzahn: MARZAHN_FLAT };
/** The reading of this flat: what the visitor added, or else the sample's own plan, or nothing. */
export const planOf = (state, flatId) => state.plans?.[flatId] ?? SAMPLE_PLANS[flatId];
/** The state as the 3D gets it: the samples' plans under the visitor's readings. */
export const withSamplePlans = (state) => ({ ...state, plans: { ...SAMPLE_PLANS, ...state.plans } });

/** The credit of a chosen picture, or "" when none is known for it. */
async function creditOf(file) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return CREDITS[[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")] ?? "";
}

/** Shows the credit under the plan step, in the place the step leaves for the page. The picture chosen last counts. */
function creditUnder(step) {
  for (const type of ["change", "drop"]) {
    step.element.addEventListener?.(type, async (event) => {
      const file = event.target.files?.[0] ?? event.dataTransfer?.files?.[0];
      if (!file) return;
      step.picked = file;
      const credit = await creditOf(file).catch(() => "");
      if (step.picked === file && step.mounted?.bottom) step.mounted.bottom.innerHTML = credit;
    });
  }
}

/** A read file's floor plan, { data, width, height }, as the image file the plan step takes. */
async function asBlob({ data, width, height }) {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  return canvas.convertToBlob();
}

/**
 * One plan step for each flat, in an element of its own that outlives the redraws of the page.
 * load: () => the plan step's module. box: () => a new element. onFlat: (flatId, reading or null).
 * pictureOf: (flatId) => the floor plan its file held, or null: the step then opens with it (BH-256).
 */
export function createStep({ load, box, onFlat, pictureOf = () => null, toBlob = asBlob, sheet = readPlanSheet }) {
  const steps = new Map();
  return {
    /** After every redraw while the plan of this flat is open. */
    async show(host, flat) {
      const known = steps.get(flat.id);
      const step = known ?? { element: box() };
      host.replaceChildren(step.element);
      if (known) return step.mounted?.setSize(flat.size);
      steps.set(flat.id, step);
      try {
        const { mountPlanStep } = await load();
        // The rooms tapped away go along: the drawing still counts them when it numbers its rooms.
        const told = (reading, about) => onFlat(flat.id, about?.gone?.length && reading ? { ...reading, gone: about.gone } : reading ?? null);
        step.mounted = mountPlanStep(step.element, { size: flat.size, onFlat: told, sheet });
        creditUnder(step);
        const picture = pictureOf(flat.id);
        // A picture that cannot be handed over leaves the step as it is: the visitor chooses one.
        if (picture) await toBlob(picture).then((blob) => step.mounted.load(blob, { kind: "scan" })).catch(() => {});
      } catch {
        step.element.textContent = NOT_LOADED;
      }
    },
  };
}

const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const namedBedroom = (plan) => plan.rooms.find((r) => /bedroom|schlaf/i.test(r.name ?? ""));

/** "street" or "yard", or nothing when the plan cannot say: no street yet, no bedroom, no window on either side. */
function sideOf(plan) {
  if (!plan?.street) return undefined;
  const sides = (namedBedroom(plan) ?? plan.rooms.find((r) => r.id === plan.sleep))?.sides ?? [];
  if (sides.includes(plan.street)) return "street";
  return sides.includes(OPPOSITE[plan.street]) ? "yard" : undefined;
}

/** The flat with the question "side" as the plan answers it now. An answer of an earlier plan is taken back first. */
function answered(flat, plan) {
  let next = flat;
  // The listing's word gives way to a plan that can say the side.
  if (flat.got?.side?.source === "plan" || (flat.got?.side?.source === "listing" && sideOf(plan))) {
    const { side: question, ...closed } = flat.closed;
    const { side, ...got } = flat.got;
    const facts = { ...flat.facts };
    for (const option of question.options) for (const name of Object.keys(option.sets)) delete facts[name];
    next = { ...flat, facts, got, closed, open: [question, ...flat.open] };
  }
  const value = sideOf(plan);
  // BH-012: an answer somebody gave stays. A plan never replaces it.
  if (!value || next.got?.side) return next;
  // A flat added by address gets this question with the city's noise figure or the sun (store.js, learned).
  const sets = next.open.find((q) => q.id === "side")?.options.find((o) => o.id === value).sets;
  if (!sets) return next;
  // Of an added flat; a sample has its figures in its question.
  for (const [name, figure] of [["night_db", next.city?.noise], ["sun_h", next.sample ? undefined : sunOf(next)]]) {
    if (figure?.value && name in sets) next = { ...next, facts: { ...next.facts, [name]: { source: figure.source, date: figure.date } } };
  }
  return settle({ flats: [next] }, { flat: flat.id, fact: "side", value, source: "plan", by: "your floor plan", date: new Date().toISOString().slice(0, 10) }).flats[0];
}

/** Keeps the reading and lets it answer. The steps Undo can go back to get the same answer, so Undo keeps it. */
function keep(state, flatId, plan) {
  const { [flatId]: _, ...plans } = state.plans ?? {};
  const apply = (flats) => flats.map((f) => (f.id === flatId ? answered(f, plan) : f));
  return { ...state, plans: plan ? { ...plans, [flatId]: plan } : plans, flats: apply(state.flats), history: state.history.map((s) => ({ ...s, flats: apply(s.flats) })) };
}

/** The figures of the walls can arrive after the plan was read: then the plan answers now. */
export function catchUp(state) {
  const waits = state.flats.find((f) => !f.sample && !f.got?.side && f.open.some((q) => q.id === "side") && sideOf(state.plans?.[f.id]));
  return waits ? keep(state, waits.id, state.plans[waits.id]) : state;
}

/** True when both readings have this room in the same part of the drawing. */
function samePlace(a, b, id) {
  const at = (plan) => plan.rooms.find((r) => r.id === id)?.at.map((v, k) => v / (k ? plan.d : plan.w));
  const was = at(a), is = at(b);
  return Boolean(was && is) && was.every((v, k) => Math.abs(v - is[k]) < 0.02);
}

export function takePlan(state, flatId, reading) {
  // What was said about a sample's own plan is not said about the visitor's picture.
  const before = state.plans?.[flatId]?.rooms === SAMPLE_PLANS[flatId]?.rooms ? undefined : state.plans?.[flatId];
  // The plan step says "no reading" before it reads another picture. So a reading that follows one is of the same
  // picture, with a room tapped away or another listed size: what the visitor said about it stays.
  const said = reading && before ? { street: before.street, sleep: samePlace(before, reading, before.sleep) ? before.sleep : undefined } : {};
  const next = keep(state, flatId, reading && { ...reading, ...said });
  // The floor printed on a sales sheet counts where nobody said one, and the page says where it is from (BH-394).
  const floor = reading?.sheetFloor;
  if (!Number.isInteger(floor) || floorOf(next.flats.find((f) => f.id === flatId)) !== null) return next;
  const told = setFloor(next, flatId, floor);
  return told === next ? next : { ...told, flats: told.flats.map((f) => (f.id === flatId ? { ...f, floorFrom: floor } : f)) };
}

/** The listed size typed under the plan step: the step needs it to scale a plan that has no scale bar. */
export function listedSize(state, flatId, value) {
  const flat = state.flats.find((f) => f.id === flatId);
  if (flat.text) return correct(state, flatId, "size", value);
  const size = Number(String(value).replace(/m²|qm|\s/gi, "").replace(",", "."));
  if (!(size > 0)) return state;
  const flats = state.flats.map((f) => (f === flat ? { ...f, size } : f));
  return { ...state, flats, notice: null, history: [...state.history, { flats: state.flats, wants: state.wants }] };
}

const change = (state, flatId, what) => (planOf(state, flatId) ? keep(state, flatId, { ...planOf(state, flatId), ...what }) : state);
export const turnPlan = (state, flatId, street) => change(state, flatId, { street });
export const sleepIn = (state, flatId, roomId) => change(state, flatId, { sleep: roomId });

const button = (action, id, pressed, text) => `<button data-action="${action}" data-id="${esc(id)}" aria-pressed="${pressed}">${text}</button>`;
const choices = (label, buttons) => `<p>${label}</p><div class="sw" role="group" aria-label="${label}">${buttons.join("")}</div>`;

/** The numbers the drawing of the plan step gives its rooms: by size, also counting the rooms tapped away. */
function numbers({ rooms, gone = [], scale }) {
  const total = (list) => list.reduce((sum, r) => sum + r.m2, 0);
  // Without a scale bar the rooms that stay have grown: back to the sizes of the drawing.
  const grown = scale === "size" ? total(rooms) / (total(rooms) - total(gone)) : 1;
  const all = [...rooms.map((r) => ({ id: r.id, m2: +(r.m2 / grown).toFixed(1) })), ...gone].sort((a, b) => b.m2 - a.m2 || a.id - b.id);
  return new Map(all.map((r, i) => [r.id, i + 1]));
}

// A flat without a listed size has no field anywhere else when it was added by address.
const sizeField = (flat) => (flat.sample || (flat.text && flat.size) ? "" : `<p><label>Listed size in m² ${unitIn("m²", `<input data-field="size" data-plan-size inputmode="decimal" value="${esc(flat.size ?? "")}">`)}</label></p>`);

/** What the plan does not change in the ranking, in words. */
function unchanged(flat, plan, own) {
  if (!plan.street) return "";
  if (!own && !flat.got?.side) return "This sample plan has not answered where the bedroom is. Press the street side to use it.";
  if (flat.got?.side && !["plan", "listing"].includes(flat.got.side.source)) return "You already have an answer about the bedroom side. It stays, whatever the plan shows.";
  if (!sideOf(plan)) return "The plan does not show a bedroom window on that side or opposite, so the noise stays open.";
  return flat.got?.side ? "" : "The city's noise figure for this house is not there, so the ranking does not change.";
}

/** The upload step is on show: the flat has no rooms yet, or the visitor asked for another picture. */
const stepOn = (state, flatId) => !planOf(state, flatId) || state.picking === flatId;

/** What the page says under the plan step: the rooms, where the visitor sleeps and where the street is. */
export function planView(state, flatId) {
  const flat = state.flats.find((f) => f.id === flatId);
  const plan = planOf(state, flatId);
  const hint = `${sizeField(flat)}<p class="src">For a photo: a scan or a screenshot of the plan works best.</p>`;
  if (!plan) return hint;
  const number = numbers(plan);
  const list = [...plan.rooms].sort((a, b) => number.get(a.id) - number.get(b.id));
  const name = (room) => esc(room.name ?? `Room ${number.get(room.id)}`);
  // Of a sales sheet: a room agrees with its printed area, or it is shown as not sure (BH-394).
  const witness = (r) => (plan.source !== "sheet" ? "" : r.sure ? ", agrees with the sheet" : r.printed === undefined ? ", not sure" : `, not sure: the sheet prints ${r.printed.toFixed(2)} m²`);
  // What the AI model read on the sheet, on his tap (rows.js lookedRow): names and printed areas, never a measure of its own.
  const printed = (state.aiRooms?.[flatId] ?? []).map((r) => `<span>${esc(r.name)}: <b>${esc(r.area)} m²</b> printed, read by the AI model</span>`).join(" ");
  const rooms = `<p class="sizes">${list.map((r) => `<span>${name(r)}${r.m2 === undefined ? "" : `: <b>${r.m2.toFixed(1)} m²</b>${witness(r)}`}</span>`).join(" ")}</p>${printed && `<p class="sizes">${printed}</p>`}`;
  // Which rooms have a window on the street, and which only on the other side. Nothing before the street is said.
  const facing = (label, has) => {
    const names = plan.street ? list.filter((r) => has(r.sides ?? [])).map(name) : [];
    return names.length ? `<b>${label}:</b> ${names.join(", ")}.` : "";
  };
  const sides = [facing("Yard", (s) => !s.includes(plan.street) && s.includes(OPPOSITE[plan.street])), facing("Street", (s) => s.includes(plan.street))].filter(Boolean).join(" ");
  const sleep = namedBedroom(plan) ? "" : choices("Where do you sleep?", list.map((r) => button("sleep", r.id, plan.sleep === r.id, name(r))));
  const street = choices("Which side of the plan is the street?", Object.keys(OPPOSITE).map((side) => button("street", side, plan.street === side, side[0].toUpperCase() + side.slice(1))));
  const note = unchanged(flat, plan, state.plans?.[flatId]);
  // The picture's author, wherever the rooms read from it are shown.
  const credit = plan.rooms === MARZAHN_FLAT.rooms ? P2_CREDIT : "";
  return `<div class="edge">${rooms}${sides && `<p>${sides}</p>`}${sleep}${street}${note && `<p>${note}</p>`}</div>${credit}${hint}`;
}

export const PLAN_PANEL = "<!--plan-->"; // where views/flat.js leaves the place of the panel

/** The flat page with the place for the plan step while the question "Rooms" is open. */
export function withPlan(html, state) {
  const flat = state.flats.find((f) => f.id === state.at);
  const open = state.panel === "rooms";
  const on = open && stepOn(state, flat.id);
  const another = on ? "" : `<button class="big" data-action="picture">Use another picture</button>`;
  const panel = open ? `<div class="pan"><header><b>Floor plan</b><button class="x" data-action="open" data-id="${flat.id}" aria-label="Close">${icon("no")}</button></header><div id="planstep" tabindex="-1"${on ? "" : " hidden"}></div>${planView(state, flat.id)}${another}</div>` : "";
  return open ? html.replace(PLAN_PANEL, () => panel) : html;
}
