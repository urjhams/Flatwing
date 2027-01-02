// Thin: puts the views into the page, turns clicks into store actions and asks the outside world.
import { markQuestionBox } from "../../agents/marks.js";
import { connect } from "../../agents/page_link.js";
import { askAll } from "../ask_all.js";
import * as berlin from "../berlin.js";
import { nightHints } from "../night_hints.js";
import { climb, NEEDS_CONNECTION } from "../ladder.js";
import { read_reply } from "../reply.js";
import { answerHeard, askReader, hear } from "./heard.js";
import { Answers, AssistantMount } from "./assistant.js";
import { directory } from "../directory.js";
import { readLink } from "../read_input.js";
import { aboutSite } from "./views/ladder.js";
import { noteSpent, spentDay } from "../keep.js";
import { again, createKeeping, isAnsweredBy, putTo } from "./remember.js";
import { partners } from "./partners.js";
import { noiseFor, sidesOf } from "./noise.js";
import { floorOf, hardSign, setFloor, setWall } from "./store.js";
import { addressOnly, addText, answer, answerTwin, askAgain, closeAdd, didYouMean, dropWaiting, CARD_CODE, cardCode, cardIsStale, cardNumber, cardSaid, choose, confirm, correct, createState, dismiss, failed, fieldsOf, forget, found, holds, isNumber, learned, listed, listingNumber, OFFLINE, onAfter, onAll, onCard, open, openAdd, onDesk, deskOffers, openAsk, openFit, openPanel, partnerSaid, placeAt, ranking, removeFlat, replied, routeOf, siteSaid, setWeight, startOver, typedCode, undo, useNextDoor } from "./store.js";
import { addView } from "./views/add.js";
import { LOOKING_UP, noModel, tooLate } from "./asking.js";
import { createSuggest, loadStreets, streetList } from "./suggest.js";
import { FIXED, meant } from "./views/all.js";
import { answerTo, askedOf, usedUpView } from "./views/answers.js";
import { flatLines } from "./answer_first.js";
import { deskLine, DESK, fitView, NOT_PUBLIC } from "./views/fit.js";
import { GUIDE, withGuide } from "./views/after.js";
import { askPeer } from "../peer.js";
import { settle } from "../settle.js";
import { evidence, whichFits } from "../listing/check/which_fits.js";
import { signsState } from "../tasks/register.js";
import { rentMarks } from "../tasks/rent_marks.js";
import { rentVerdict } from "../rent_agent.js";
import { HEATING } from "../tasks/questions.js";
import { askOwner, replyOwner } from "./ask_owner.js";
import { askGuide, askPapers, askSigns } from "./ask_register.js";
import { clearUp } from "./clear_up.js";
import { ownerOf } from "./owner_line.js";
import { flatView, tabs } from "./views/flat.js";
import { keepView } from "./views/keep.js";
import { day, esc } from "./views/html.js";
import { listView } from "./views/list.js";
import { standing } from "./views/stand.js";
import { mountSheet } from "./sheet.js";
import { bring, fadeEdges } from "./fade_row.js";
import { questionOf } from "./views/questions.js";
import { allCapsule, capsuleView } from "./views/capsule.js";
import { icon } from "./views/icons.js";
import { MODEL_READS, readListing } from "../listing/read/read_listing.js";
import { modelOf } from "../listing/read/model.js";
import { pageClaims } from "../listing/read/page_reader.js";
import { askListing, lookAt, send as askModel, whoRead } from "./read_send.js";
import { checkClaims } from "../listing/check/check_claims.js";
import { earlyOf, joined } from "./early.js";
import { claimData } from "./claim_data.js";
import { addSamples, askOwner as askRowOwner, fileRow, gotClaims, LINK, lookedRow, lookingRow, lookOf, pickPlan, pickStreet, putInBox, readingRow, removeRow, sameFlat, search, secondRow, seeFlat, stepRow, stopRow, typeAddress } from "./rows.js";
import { readFlatFile } from "./read_file.js";
import { ASK_FREE, DOCK_BOX, FREE_AGAIN, FREE_OFFER, meantButtons, refusedView, START_BOX, seeButton, startView, TRIAL_REF, trialForm } from "./views/start.js";
import { createBridge, pictured } from "./world_bridge.js";
import { hearWall, stopSound } from "./sound.js";
import { rentFacts } from "../rent_agent.js";
import { createRentDesk, rentLines } from "./rent_desk.js";
import { catchUp, createStep, listedSize, planOf, PLAN_CSS, PLAN_READER, sleepIn, takePlan, turnPlan, withPlan, withSamplePlans } from "./plan.js";

// Every call has a time limit: a source that never answers fails like one that is down.
const get = async (url) => {
  const reply = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!reply.ok) throw new Error(`the city answered ${reply.status}`);
  return reply.json();
};

// berlin.js has no call for the floors of a house, so the page reads the city's register of buildings itself.
// Only a building that holds the address counts: the floors of a neighbour would be a wrong sign. The same answer brings
// the houses around it, for the flat map and for the 3D (js/world/near.js).
const floorsAt = async (at) => (await import("../world/near.js")).buildingsAt(at, get);

const REGISTER = "Berlin city register of buildings (ALKIS, field aog)";
const ALEXANDERPLATZ = "900100003";
/** The next Tuesday at 08:30. */
function tuesday() {
  const day = new Date();
  day.setDate(day.getDate() + ((9 - day.getDay()) % 7 || 7));
  day.setHours(8, 30, 0, 0);
  return day.toISOString();
}
// A City figure as it comes; a bare value gets its source here. A source that fails leaves its own figure empty.
const figure = (ask, source, date = null) => ask.then(
  (r) => (r && typeof r === "object" && "source" in r ? r : { value: r, source, date }),
  () => ({ value: null, source, reason: "the source could not be read" }),
);
// The shops of Berlin, baked once from OpenStreetMap. Read when an added address first needs them.
let baked;
const bakedShops = () => (baked ??= get(new URL("../../data/baked/shops.json", import.meta.url)).catch((error) => {
  baked = undefined; // read again next time
  throw error;
}));
const city = {
  /** The way to the centre alone: also what "Try again" on its tile asks. */
  commute: (a) => figure(berlin.commute(a.lonLat, ALEXANDERPLATZ, tuesday(), get), "VBB timetable, date it was read", new Date().toISOString().slice(0, 10)),
  findAddress: (text) => berlin.findAddress(text, get),
  /** The register's neighbour of a house it does not have, or null (BH-387). */
  nextDoor: (text) => berlin.nextDoor(text, get),
  /** What that neighbour lends: the street's figures alone. */
  lent: (a) => ({ commute: city.commute(a), kitas: figure(berlin.kitas(a.at, get), "Berlin Kita register"), shops: berlin.shops(a.at, bakedShops), parks: berlin.parks(a.at, get), ...(berlin.crime ? { crime: berlin.crime(a.area, get) } : {}) }),
  addressAt: (lat, lon) => berlin.addressAt(lat, lon, get),
  /** What the city knows about one address: one promise for each key of flat.city. */
  facts: (a, house = figure(floorsAt(a.at), REGISTER)) => ({
    house,
    ring: figure(house.then(async (read) => (await import("../world/near.js")).ringFigure(read)), REGISTER), // for the sun (js/sun.js)
    noise: figure(noiseFor(a, get), "Berlin noise map 2022, calculated for each wall", "2022"),
    kitas: figure(berlin.kitas(a.at, get), "Berlin Kita register"),
    school: figure(berlin.primarySchool(a.at, get), "Berlin school catchment 2026/27", "2026/27"),
    commute: city.commute(a),
    ...(berlin.crime ? { crime: berlin.crime(a.area, get) } : {}),
    shops: berlin.shops(a.at, bakedShops),
    parks: berlin.parks(a.at, get),
    heat: berlin.buildingPassport(a.at, get).then((passport) => passport.heat),
    ...rentFacts(a, get),
  }),
};
const $ = (id) => document.getElementById(id);
let state = createState();
let pasted = null; // a pasted listing with its line breaks, which the one-line box would lose
// The 3D (world_bridge.js calls mountWorld). On a phone it is told how much of the screen the sheet covers.
let mapNote = "", mapIn = null; // what the flat map says about the 3D, and the element it was drawn in
const world = createBridge({ canvas: $("c"), meta: document.querySelector('meta[name="theme-color"]'), onLabels: drawNames, mapView: () => flatMap?.mapViewOf($("sky")) ?? null, onNote: (text) => flatMap?.noteOn(mapIn, (mapNote = text)), onChange: () => {
  if (state.at === "list" || state.flats.some((f) => f.id === state.at && !f.sample)) keepTyping({ ...state }); // its sentence and its picture
} });

// The names in the picture: the house, the pins on the map, the floor the city does not know, the rooms. The world
// sends them after every picture with their place on the screen (js/world/labels.js). They are drawn as the prototype
// draws them: a name that would cover another one is left out, unless it has to be shown.
const TAG_STYLE = { roof: "roof", house: "roof big1", street: "st", yard: "yd", size: "dim" };
const tags = new Map(); // one element for each name; the house has its own in index.html

/**
 * What a name must keep clear of: the round buttons, and the sheet (at the bottom of a phone, a panel
 * on the left of a wide screen).
 */
const controlsNow = () => ({
  controls: [...(document.querySelectorAll?.("#views, #top .round") ?? [])].map((c) => c.getBoundingClientRect()).filter((r) => r.height), // a hidden button has no box
  sheet: $("sheet")?.getBoundingClientRect?.(),
});

/**
 * Where a name goes, or null when it is not shown. boxes: what the names before it take. tag: its element, filled.
 * slides: a name that would cover another one may move sideways, as far as its arrow stays on its place.
 * own: the name of the house, which is placed first. house: what it takes, which no other name may cover. heads: the
 * numbered pins. boarding: the stop where the visitor boards, which has to be named, and ring: what its station ring
 * takes on the screen. way: a stop on the way, which is named only over its own point. A goal that is off the screen is a note: no arrow, and clear of all of these (`note` in the answer).
 */
function placeOf({ title, small = "", kind, left, top, first, edge }, boxes, tag, { controls, sheet, slides, atNight, own, boarding, ring, way, house = [], heads = [] }) {
  const screen = globalThis.innerWidth ?? Infinity, tall = globalThis.innerHeight ?? Infinity;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const crosses = (box, r) => box[0] < r.right && box[2] > r.left && box[1] < r.bottom && box[3] > r.top;
  const panel = sheet?.height ? sheet : null;
  // A place that is not in view has no name. The goal of a trip is named at the edge, wherever it is.
  if (!edge && (left < 0 || left > screen || top < 0 || top > tall || (panel && crosses([left, top, left, top], panel)))) return null;
  const pinned = edge && top < 118; // its place is above the screen: it stays at the top edge
  const x = pinned ? clamp(left, panel?.width < screen ? panel.right + 110 : 86, screen - 86) : left; // right of a sheet at the left
  const width = tag.offsetWidth || (kind === "size" ? 60 : 24 + Math.max(title.length, small.length) * 7.6);
  const height = tag.offsetHeight || (small ? 42 : 28);
  const above = kind === "roof" || kind === "house";
  const from = kind === "right" ? 26 : kind === "left" ? -26 - width : -width / 2;
  const box = [x + from, (pinned ? 118 : top) - height * (above ? 1.2 : 0.5)]; // a name above its place is moved up by 120%
  box.push(box[0] + width, box[1] + height);
  let shift = 0, down = 0;
  const move = (dx, dy) => {
    shift += dx;
    down += dy;
    box[0] += dx;
    box[2] += dx;
    box[1] += dy;
    box[3] += dy;
  };
  move(clamp(0, 10 - box[0], screen - 10 - box[2]), clamp(0, 10 - box[1], tall - 10 - box[3])); // fully inside the screen
  if (panel && crosses(box, panel)) {
    if (panel.width < screen) move(panel.right + 8 - box[0], 0);
    else move(0, panel.top - 8 - box[3]);
  }
  const reach = Math.max(0, width / 2 - 14); // the arrow stays on the name
  const slide = pinned ? width : reach; // the goal at the top edge points at nothing near
  const anchor = pinned ? 118 : top;
  const across = kind === "right" ? "26px" : kind === "left" ? "calc(-100% - 26px)" : "-50%";
  const placed = (arrow, note) => {
    boxes.push(box);
    return { arrow, note, transform: `translate(${x + shift}px, ${anchor + down}px) translate(${across}, ${above ? "-120%" : "-50%"})` };
  };
  /** The nearest place 8 px clear of the controls, the panel, the pins and the names: aside if that is enough, else below. */
  const note = () => {
    const taken = [...controls, ...(panel ? [panel] : []), ...[...heads, ...boxes].map(([l, t, r, b]) => ({ left: l, top: t, right: r, bottom: b }))]
      .map((r) => ({ left: r.left - 8, top: r.top - 8, right: r.right + 8, bottom: r.bottom + 8 }));
    const [l, t] = box;
    const far = ([dx, dy]) => [dy !== 0 || Math.abs(dx) > width, Math.abs(dx) + Math.abs(dy)];
    const found = [t, ...taken.map((r) => r.bottom)]
      .flatMap((y) => [l, ...taken.flatMap((r) => [r.right, r.left - width])].map((at) => [at - l, y - t]))
      .filter(([dx, dy]) => {
        const at = [l + dx, t + dy, l + dx + width, t + dy + height];
        return at[0] >= 10 && at[2] <= screen - 10 && at[1] >= 10 && at[3] <= tall - 10 && !taken.some((r) => crosses(at, r));
      })
      .sort((a, b) => far(a)[0] - far(b)[0] || far(a)[1] - far(b)[1])[0];
    if (found) move(...found);
    return placed(0, true);
  };
  const off = left < 0 || left > screen || top > tall || (panel && crosses([left, top, left, top], panel));
  if (edge && (pinned || off)) return note();
  /** The name can stand dx further along: on the screen, its arrow still on its place, under no control. */
  const room = (dx) => {
    const at = [box[0] + dx, box[1], box[2] + dx, box[3]];
    return Math.abs(shift + dx) <= slide && at[0] >= 10 && at[2] <= screen - 10
      && !controls.some((r) => crosses(at, r)) && !(panel && crosses(at, panel));
  };
  const crossed = controls.filter((r) => crosses(box, r));
  if (crossed.length) { // aside if that is enough, else below them
    const aside = crossed.flatMap((r) => [r.left - 8 - box[2], r.right + 8 - box[0]]).find(room);
    if (aside === undefined) move(0, Math.max(...crossed.map((r) => r.bottom)) + 8 - box[1]);
    else move(aside, 0);
  }
  const covered = (at) => boxes.filter(([l, t, r, b]) => crosses(at, { left: l, top: t, right: r, bottom: b }));
  const hitsHouse = (at) => house.some(([l, t, r, b]) => crosses(at, { left: l, top: t, right: r, bottom: b }));
  /** Free dx aside and dy further down: on the screen, on no pin or name, not on the house and under no control. */
  const clear = (dx, dy = 0) => {
    const at = [box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy];
    return !covered(at).length && !hitsHouse(at) && at[0] >= 10 && at[2] <= screen - 10 && at[1] >= 10
      && ![...controls, ...(panel ? [panel] : [])].some((r) => crosses(at, r));
  };
  // The house's name keeps off the numbered pins, the only boxes before it: sideways as far as its arrow still meets the
  // roof (20 px to each side of its point), or upwards, whichever is shorter and within that room. At night it stands over the
  // names of the two walls, or not at all.
  if (own && covered(box).length) {
    const dxs = [0, ...boxes.flatMap(([l, , r]) => [r + 2 - box[0], l - 2 - box[2]])].filter((dx) => Math.abs(shift + dx) <= reach + 20);
    const dys = [0, ...boxes.map(([, t]) => t - 2 - box[3])].filter((dy) => dy <= 0 && dy >= (atNight ? -90 : -60));
    const way = dxs.flatMap((dx) => dys.map((dy) => [dx, dy])).filter(([dx, dy]) => clear(dx, dy))
      .sort(([x1, y1], [x2, y2]) => Math.abs(x1) - y1 - (Math.abs(x2) - y2))[0];
    if (way) move(...way);
    else if (atNight) return null; // the names of the two walls are what the panel asks about
  }
  if (boarding) { // where it is, or aside, or else under its pin, under its ring or beside it: never on one of these or on the house
    const aside = [0, ...[...boxes, ...house].flatMap(([l, , r]) => [r + 2 - box[0], l - 2 - box[2]])].find((dx) => (!dx || room(dx)) && clear(dx));
    if (aside !== undefined) {
      move(aside, 0);
      return placed(clamp(-shift, -reach, reach), false);
    }
    const middle = clamp(x - width / 2, 10, screen - 10 - width), places = [[middle, top + 30]]; // the pin is 28 px high
    if (ring) {
      const [l, t, r, b] = ring, level = (t + b - height) / 2;
      places.push([middle, b + 2], [l - 2 - width, level], [r + 2, level]);
    }
    const under = places.map(([l, t]) => [l - box[0], t - box[1]]).find(([dx, dy]) => clear(dx, dy));
    if (!under) return null;
    move(...under);
    return placed(0, true); // no arrow: it would point away from the pin
  }
  const others = covered(box);
  if (others.length && (slides || !first)) { // a name that has to be shown moves aside if it can, and stays if not
    if (!slides && !first) return null;
    const free = (dx) => room(dx) && !covered([box[0] + dx, box[1], box[2] + dx, box[3]]).length;
    const aside = [Math.max(...others.map((b) => b[2])) + 2 - box[0], Math.min(...others.map((b) => b[0])) - 2 - box[2]].find(free);
    if (aside === undefined && !first) return null;
    move(aside ?? 0, 0);
  }
  // Every name gives way to the house's: a goal moves, any other is left out and its numbered pin stays.
  if (hitsHouse(box)) return edge ? note() : null;
  if (way && down) return null; // pushed off its point, below the controls or onto the line: its dot on the line stays
  return placed(clamp(-shift, -reach, reach), false);
}

/** A wall by its compass letters, or by one word: "South-west wall" is "SW". The panel's card has the full name. Its figure stays with it. */
const shortWall = ({ title, small }) => [/^(?:north|east|south|west)/i.test(title) ? title.replace(/ wall$/, "").split("-").map((word) => word[0].toUpperCase()).join("") : title.replace(/ wall$/, ""), /\d+ dB$/.exec(small)?.[0]].filter(Boolean).join(" ");

/**
 * Where the name of a wall goes while the night panel asks about it: the free place nearest to its own, as { arrow, note,
 * transform, box, far }, or null when nothing is free. A place that is no longer above the wall's point has no arrow.
 */
function placeWall({ left, top }, boxes, tag, { controls, sheet }) {
  const width = tag.offsetWidth, height = tag.offsetHeight, GAP = 8; // the arrow of a name takes the 8 px below it
  const right = (globalThis.innerWidth ?? Infinity) - 10 - width, low = (globalThis.innerHeight ?? Infinity) - 10 - height;
  const taken = [...controls, ...(sheet?.height ? [sheet] : []), ...boxes.map(([l, t, r, b]) => ({ left: l, top: t, right: r, bottom: b }))]
    .map((r) => ({ left: r.left - GAP, top: r.top - GAP, right: r.right + GAP, bottom: r.bottom + GAP }));
  const x = left - width / 2, y = top - height * 1.2, reach = width / 2 - 14;
  const xs = [x, 10, right, ...taken.flatMap((r) => [r.right, r.left - width])].filter((l) => l >= 10 && l <= right);
  const ys = [y, 10, low, ...taken.flatMap((r) => [r.bottom, r.top - height])].filter((t) => t >= 10 && t <= low);
  const best = xs.flatMap((l) => ys.map((t) => ({ l, t, note: Math.abs(l - x) > reach || t > y + GAP || t < y - 90 })))
    .filter(({ l, t }) => !taken.some((r) => l < r.right && l + width > r.left && t < r.bottom && t + height > r.top))
    .map((at) => ({ ...at, far: Math.abs(at.l - x) + Math.abs(at.t - y) + (at.note ? 60 : 0) }))
    .sort((a, b) => a.far - b.far)[0];
  if (!best) return null;
  const { l, t, note, far } = best;
  return { arrow: note ? 0 : x - l, note, far, box: [l, t, l + width, t + height], transform: `translate(${l + width / 2}px, ${t + height * 1.2}px) translate(-50%, -120%)` };
}

/** The names of the two walls, which are never left out (D-019): moved, or shortened where the full name would stand far off. */
function drawWalls(walls, boxes, used, around) {
  for (const label of [...walls].sort((a, b) => b.top - a.top)) { // the lower one keeps its place, the one behind it moves up
    const tag = tagFor(label.id), full = `${esc(label.title)}<small>${esc(label.small)}</small>`;
    const put = (html) => { if (tag.innerHTML !== html) tag.innerHTML = html; return placeWall(label, boxes, tag, around); };
    tag.className = "tag roof";
    let place = put(full);
    if (!place || place.far > 120) {
      const short = put(esc(shortWall(label)));
      place = short && !(place?.far <= short.far) ? short : put(full);
    }
    if (!place) continue; // the sheet covers the whole picture
    boxes.push(place.box);
    used.add(tag);
    show(tag, place);
  }
}

/** A name at its place. Without an arrow where it points at nothing near. */
function show(tag, { transform, arrow, note }) {
  if (note) tag.className += " away";
  tag.style.opacity = "1";
  tag.style.transform = transform;
  tag.style.setProperty?.("--a", `${arrow}px`); // the arrow stays on the place
}

function tagFor(id) {
  let tag = tags.get(id);
  if (!tag) {
    tag = document.createElement("div");
    tag.setAttribute("aria-hidden", "true");
    document.body.appendChild(tag);
    tags.set(id, tag);
  }
  return tag;
}

/** The flat has a house in the 3D picture. */
const in3D = (flat) => Boolean(flat) && !world.why(flat);

/** The world calls this after every picture. */
function drawNames(labels) {
  const house = $("name");
  if (!house?.style) return;
  // On All flats the world shows the city and names the house it marks: only a house that is still in the list.
  const named = state.at === "list" ? (l) => state.flats.some((f) => f.name === l.title)
    : () => in3D(state.flats.find((f) => f.id === state.at));
  const shown = labels.filter((l) => l.front && named(l));
  // The numbered places of a typed address all get their names, also where two stand close; a sample's picture stays as it is.
  const numbered = ["food", "kids", "work"].includes(state.panel);
  const slides = numbered && state.flats.some((f) => f.id === state.at && !f.sample);
  // Below its name each listed place has a pin with the number of its row: no other name may cover it.
  // The house is placed first: the visitor never loses the flat. Then, on a trip, the stop where the visitor boards
  // (with its minutes on foot), then the goal, then the rest.
  const trip = state.panel === "work";
  const boards = (l) => trip && Boolean(l.small?.endsWith(" on foot"));
  const rank = (l) => (l.id === "house" ? 0 : boards(l) ? 1 : l.edge ? 2 : 3);
  // While the night panel is open the two walls go before all: the house's name moves up from them, or steps aside.
  const walls = state.panel === "night" ? shown.filter((l) => l.kind === "roof") : [];
  const house3d = [], inOrder = shown.filter((l) => !walls.includes(l)).sort((a, b) => rank(a) - rank(b));
  const heads = numbered ? shown.filter((l) => l.kind === "roof" && l.top >= 0) : [];
  const headOf = ({ left, top }) => [left - 14, top, left + 14, top + 28];
  const rings = shown.flatMap((l) => (l.ring ? [l.ring] : [])); // the ring where one boards counts as taken, like a pin head
  const boxes = [], used = new Set(), around = { ...controlsNow(), slides, atNight: walls.length > 0 };
  drawWalls(walls, boxes, used, around);
  boxes.forEach((box) => { box[1] -= 8; }); // over a wall's name there is room for the arrow of the house's
  for (const label of inOrder) {
    const className = `tag ${TAG_STYLE[label.kind] ?? ""}`;
    const own = label.id === "house";
    // A new name gets its element only if it has room by a guess of its size.
    const pins = [...heads.filter((l) => l !== label).map(headOf), ...rings];
    const taken = [...boxes, ...pins];
    // A stop on the way has no line below its name; a listed stop near the flat has its distance there.
    const way = trip && !own && !label.small && !label.edge;
    const where = { ...around, own, boarding: boards(label), ring: label.ring, way, house: house3d, heads: [...pins, ...house3d] };
    if (!own && !tags.has(label.id) && !placeOf(label, [...taken], {}, where)) continue;
    const tag = own ? house : tagFor(label.id);
    tag.className = className; // its words and its look first: the size measured is the size drawn
    if (own) {
      if (tag.textContent !== label.title) tag.textContent = label.title;
    } else {
      const html = esc(label.title) + (label.small ? `<small>${esc(label.small)}</small>` : "");
      if (tag.innerHTML !== html) tag.innerHTML = html;
    }
    const place = placeOf(own ? { ...label, first: true } : label, taken, tag, where);
    if (!place) continue;
    boxes.push(taken.at(-1)); // the room this name takes
    if (boards(label)) house3d.push(taken.at(-1)); // the goal gives way to it, as to the house
    // The house's name, and the roof under its arrow.
    if (own) house3d.push(taken.at(-1), [label.left - 20, label.top, label.left + 20, label.top + 40]);
    used.add(tag);
    show(tag, place);
  }
  for (const tag of [house, ...tags.values()]) if (!used.has(tag)) tag.style.opacity = "0";
}

// The black pill says what is happening. With nothing to say it is not there: an empty one is a black shape over the
// picture.
function say(text) {
  $("isle").textContent = text ?? "";
  $("isle").classList[text ? "add" : "remove"]("on");
}

/** The flat map has the sky of the light button. */
const paintNight = () => $("sky")?.classList?.toggle?.("night", world.night);

/** The light button: light and dark, and nothing else. What it chose lasts until the question changes (D-040). */
function switchSky() {
  world.toggleNight();
  paintNight();
}

let viewOf = ""; // the screen and question the last redraw showed

// Without a key, text goes to a model only when the visitor presses a control that says so (SPEC.md section 7): while
// such a question is in the box, the line stands at it and the send control says "Ask the free assistant".
// offered: the words the page shows this for. agreed: a question went before, so the line is shorter.
let offered = null, agreed = false;
// The relay's refusal and the question it was about, until the visitor's next question or a saved key.
let refused = null, lastAsked = "", canRetry = false;
// A pasted listing shows on one line in the box and is read with its lines.
const typedOrPasted = (shown) => (pasted !== null && oneLine(pasted) === shown ? pasted : shown);
// The day on which the relay said that its free amount is used up. Its day ends at 00:00 UTC, and until then no question
// is sent to it. Kept for this tab, so that a reload does not ask again. With the visitor's own key nothing of it applies.
let spent = spentDay();
const usedUp = () => !AssistantMount.keyed && spent === today();
function noteUsedUp() {
  spent = today();
  noteSpent(spent);
}
/** A long text or a line break makes the box grow, to five lines; a short one has it at its one line again. */
function fitBox() {
  const box = $("q");
  if (box?.tagName !== "TEXTAREA") return;
  box.style.height = ""; // the look's own height (page.css): an empty box has that
  const rim = box.offsetHeight - box.clientHeight || 0; // its see-through edges above and below, which scrollHeight leaves out
  // At most five whole lines of 24px with 4px above and below them (page.css), so that no line is sliced. Where the
  // edges cannot be measured, they count as the start screen's on a phone, 14px each.
  if (box.value && box.scrollHeight > box.clientHeight) box.style.height = `${Math.min(box.scrollHeight + rim, 5 * 24 + 8 + (rim || 28))}px`;
}

/** The send control says what a press does now. */
function paintGo() {
  const go = $("go");
  if (!go) return fitBox();
  const free = offered !== null;
  go.classList?.toggle?.("say", free);
  // The start screen's button holds words; the one at the bottom an arrow, and its name (views/start.js).
  if (state.at === null) go.textContent = free ? ASK_FREE : "Search";
  else {
    go.innerHTML = free ? ASK_FREE : icon("up");
    go.setAttribute?.("aria-label", free ? ASK_FREE : "Send");
  }
  fitBox(); // after the control has its words: they set how wide the box is
}
/**
 * The start screen stands on its bottom edge, so lines that come under the box would lift the headline onto the lit
 * house. While the offer or a refusal stands, the room above the headline is held as it was before them, and the new
 * lines take room below: the samples move down and the screen scrolls. Call it before those lines are written.
 */
function holdHeadline(held) {
  const above = state.at === null ? document.querySelector("#land .brand")?.style : undefined;
  if (!above) return;
  if (!held) above.marginBottom = "";
  else if (!above.marginBottom && globalThis.getComputedStyle) above.marginBottom = getComputedStyle(document.querySelector("#land .brand")).marginBottom;
}
function paintFree() {
  const slot = $("free-ask");
  const html = refused !== null ? refusedView(refused, canRetry) : offered === null ? "" : agreed ? FREE_AGAIN : FREE_OFFER;
  holdHeadline(html !== "");
  // Written only when it changes: the slot is a live region, and each letter typed comes here. What was written is
  // kept: the browser's own reading of the slot differs from it, and writing again would fold what the visitor opened.
  if (slot && (slot.written !== html || !slot.innerHTML)) slot.innerHTML = slot.written = html;
  const words = $("free-words");
  if (words) words.textContent = offered === null ? "" : `Your words: “${offered}”`;
  paintMeant();
  paintGo();
}
// Street names while typing and "Did you mean" (suggest.js). The box on the start screen takes an address; so does
// every field that says data-suggest="street".
const streets = () => loadStreets(get);
const suggest = createSuggest({ doc: document, load: streets });
const takesAddress = (field) => field?.dataset?.suggest === "street" || (field?.id === "q" && state.at === null);
document.addEventListener("mousedown", (event) => suggest.hold(event));
globalThis.visualViewport?.addEventListener?.("resize", () => suggest.place());
// Under the box of the other screens; the start screen and the form draw their own (views/start.js, views/add.js).
function paintMeant() {
  const slot = $("meant");
  if (slot) slot.innerHTML = state.at === null || state.adding ? "" : meantButtons(state.meant);
}
/** The index came after the refusal: the close names are offered now, if that line still stands. */
function offerStreets({ missed }) {
  if (!missed || streetList()) return;
  streets().then((list) => {
    if (state.missed !== missed) return;
    update(didYouMean(state, list));
  });
}
/** What is in the box now: the line and the label stand for it, or go. */
function consider(text) {
  if (!AssistantMount.keyed && !usedUp() && routeOf(state, typedOrPasted(text), streetList()) === "assistant") return offer(text);
  offered = null; // a refusal stays until the next question for the assistant
  paintFree();
}
/** A new offer, or none: an older refusal goes with it. */
function offer(question) {
  offered = question;
  refused = null;
  paintFree();
}
/** The question of a turn that failed stands in the box again, with no new line about the model; typed words stay. */
/** The question goes back into an empty box. True where the box holds it now. */
function putBack(question) {
  if (!question || $("q").value.trim()) return Boolean(question) && $("q").value === oneLine(question);
  pasted = question;
  $("q").value = oneLine(question);
  paintGo();
  return true;
}
AssistantMount.onRefused = (sentence, status) => {
  const { question = lastAsked, at } = answers.running ?? {};
  answers.drop(); // the refusal stands at the box, once
  if (status === 429) { // used up for today: that stands where the answer would
    noteUsedUp();
    answers.tell(question, usedUpView, { at, notice: true });
    return putBack(question);
  }
  canRetry = status >= 500 || status === 408; // the server failed, so the same question can go once more
  const late = tooLate({ httpStatus: status });
  const line = !canRetry ? sentence : late ? noModel(true, true) : `${sentence} Your question is still here.`;
  // Said only where it is so: what the visitor has typed since is left alone.
  refused = putBack(question) ? line : line.replace(" Your question is still here.", "");
  paintFree();
  reveal(".answers + *", { block: "start" }); // the press brought the answer into view: back to what stands under it
};

// The start screen has its own question box; every other screen has it at the bottom of the sheet. The start screen
// fades out, and keeps the look of its box until it has gone: a copy with no names, which nothing can find or use.
const LEAVING_BOX = START_BOX.replace(/<(\/?)form\b/g, "<$1div").replace("<div ", "<div inert ").replace(/ (?:id|for|name|data-agent-check)="[^"]*"/g, "");
let docked = false;
function placeBox(land) {
  const dock = $("dock");
  if (land) {
    docked = false;
    if (dock) dock.innerHTML = "";
    $("land").innerHTML = startView(state);
    paintPictures();
  } else if (dock && !docked) {
    docked = true;
    $("land").innerHTML = startView({ ...state, rows: [], flying: null }).replace(START_BOX, LEAVING_BOX);
    dock.innerHTML = DOCK_BOX;
  }
}
/** The pictures a row asks about, drawn into its buttons (BH-267). */
function paintPictures() {
  for (const canvas of document.querySelectorAll?.("#land canvas[data-pic]") ?? []) {
    const picture = state.rows?.find((r) => r.id === canvas.closest("[data-row]").dataset.row)?.pictures?.[canvas.dataset.pic];
    if (!picture) continue;
    const { data, width, height } = picture;
    Object.assign(canvas, { width, height });
    canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  }
}

// The files of the start page, chosen or dropped: each is a row that is read on the device (BH-252, BH-267).
const reading = new Map(); // row id -> what stops its reading
const stopReading = (id) => {
  reading.get(id)?.abort();
  reading.delete(id);
};
function addFiles(files) {
  for (const file of files) {
    const next = readingRow(state, file.name, "Reading the file.");
    const { id } = next.rows.at(-1), stop = new AbortController();
    reading.set(id, stop);
    update(next);
    // only the line of the row is written: a redraw would take the keyboard away from the box
    const onStep = (step) => {
      state = stepRow(state, id, step);
      const line = document.querySelector?.(`#land [data-row="${id}"] .found`);
      if (line) line.textContent = step;
    };
    readFlatFile(file, { signal: stop.signal, onStep }).then((result) => {
      if (!reading.delete(id)) return; // stopped or removed
      const show = (read) => {
        if (state.at !== null) return void (state = read); // an open flat is left alone; the row shows on the start page
        keepTyping(read);
        const row = read.rows.find((r) => r.id === id);
        const isle = $("isle");
        if (isle && row) isle.textContent = `${row.label}: ${row.line}`; // said aloud
      };
      show(fileRow(state, file.name, result, id));
      // The model reads second: the row stands already, and Search never waits for it. No answer in time: the rules stand.
      if (MODEL_READS && !AssistantMount.keyed) whoRead(result, askListing).then(({ second, who }) => who && show(secondRow(state, id, result, second, who)));
    }).catch(console.error);
  }
}
// The whole start page takes a drop, not only the box (BH-262).
const dragsFiles = (event) => state.at === null && event.dataTransfer?.types?.includes("Files");
document.addEventListener("dragover", (event) => dragsFiles(event) && event.preventDefault());
document.addEventListener("drop", (event) => {
  if (!dragsFiles(event)) return;
  event.preventDefault(); // the browser would open the file itself
  addFiles(event.dataTransfer.files);
});

// Only a sheet below the picture covers any of it: on a screen wider than high it stands beside it (sheet.css).
const tellSheet = () => world.sheet(state.at !== null && !(globalThis.innerWidth > globalThis.innerHeight) ? $("sheet")?.offsetHeight ?? 0 : 0);
document.addEventListener("pointerdown", (event) => { world.tap(); answers.touched(event ?? {}); });
$("sheet")?.addEventListener?.("transitionend", () => moreBelow()); // a sheet drawn down hides what was in view, with no scroll
// The floor plan step (plan.js): its style and code are fetched when it is first opened.
const loadPlan = () => {
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: PLAN_CSS }));
  return import(new URL(`${PLAN_READER}ui/plan_step.js`, document.baseURI).href);
};
const makeStep = () => createStep({ load: loadPlan, pictureOf: (id) => state.filePlans?.[id], box: () => document.createElement("div"), onFlat: (id, reading) => update({ ...takePlan(state, id, reading), picking: id }) }); // the step he used stays
let planStep = makeStep();
// The assistant's answers (assistant.js, D-013). Their panel is one element for the whole visit: each redraw puts it back
// where the tiles open. The start screen has no place for it.
const answers = AssistantMount.answers = new Answers($, () => state.at, () => { uncard(); tellSheet(); moreBelow(); });
// A turn that failed (assistant.js lose): its question stands in the box again, unless the visitor typed something else there.
answers.kept = ({ question, at }) => {
  if (at === state.at && !$("q").value.trim()) fill($("q"), question);
  return at === state.at && $("q").value === oneLine(question);
};
answers.again = (question) => askAssistant(question);
for (const type of ["wheel", "touchmove"]) document.addEventListener(type, (event) => answers.touched(event), { capture: true, passive: true });
// Who moves from one screen to another. A press of the visitor leaves the answer behind; a step of the assistant, or of
// another agent, takes a running answer along. visitor: a press is being handled. awaited: the flat they typed, which opens later.
let visitor = false, awaited = null;
let shownAt = null, shownWaiting = null; // at the last redraw
function press(run) {
  visitor = true;
  try {
    return run();
  } finally {
    visitor = false;
  }
}
function moveAnswers() {
  const from = shownAt, theirs = visitor || (awaited !== null && awaited === shownWaiting);
  shownAt = state.at;
  shownWaiting = state.waiting;
  if (from === state.at) return;
  // The cards of a question for all flats that still wait count as "Do not send" too.
  if (theirs && from === "list" && state.all?.cards?.length && !state.all.sending?.length) state = { ...state, all: { ...state.all, shut: true } };
  if (theirs) answers.leave(from);
  else answers.follow(from, state.at);
}
globalThis.addEventListener?.("resize", tellSheet);
globalThis.addEventListener?.("resize", () => (placeStrip(null), fadeAsks()));

// Without the 3D, a flat map of the house stands where it would be (BH-024), north up, with the houses around it. A sample
// has its roofs, an added address the outlines of the city's register. Without either, a quiet drawing.
// js/world/flat_map.js draws it from what the page holds. The file is not waited for: it needs no WebGL, and comes before the 3D.
let flatMap = null;
const mapFile = import("../world/flat_map.js");
mapFile.then((loaded) => {
  flatMap = loaded;
  paintSky();
}).catch(() => {}); // the drawing stays

const drawing = (name) => `<svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Drawing of a house: ${esc(name)}">
<path d="M0 252h390" stroke="#aab4c8" stroke-width="10"/><path fill="#c3cbdc" d="M40 170h70v77H40zM282 150h66v97h-66z"/>
<path fill="#8b97b3" d="M135 110h120v137H135z"/><path fill="#6d7995" d="M127 112l68-42 68 42z"/>
<path fill="#eef1f7" d="M152 130h22v26h-22zM216 130h22v26h-22zM152 174h22v26h-22zM184 214h22v33h-22zM216 174h22v26h-22z"/><path fill="#ffb52e" d="M184 130h22v26h-22z"/></svg>`;
let painted = "";
/** The picture behind the sheet: of the open flat, on All flats of the first in the list. The start has the map of the house its night city begins at, until that is there. */
function paintSky() {
  const sky = $("sky"), flat = state.at === null ? state.flats.find((f) => f.id === "kreuzberg") : pictured(state);
  if (!sky) return;
  const picture = !flat ? "" : flatMap?.mapOf(flat, { flats: state.flats, night: state.panel === "night" }) ?? (state.at === null ? "" : drawing(flat.name));
  if (picture !== painted || !sky.innerHTML) sky.innerHTML = painted = picture; // the same map stays: the 3D begins where it looks
  flatMap?.noteOn((mapIn = sky), mapNote);
}

const STILL = { preventScroll: true };
const controlOf = (action, id) => `[data-action="${action}"]${id ? `[data-id=${JSON.stringify(id)}]` : ""}`;
// A redraw takes the pressed button with it: the keyboard goes to its successor, not to the top of the page.
function refocus({ action, id, field }) {
  const same = field ? `[data-field="${field}"]` : controlOf(action, id);
  // Without a scroll: where the page stands is decided by what was pressed (showOpened), or it stays.
  if (state.at === null) return ($("land").querySelector?.(same) ?? $("q")).focus(STILL);
  (onSheet(same) ?? onSheet('[aria-current="true"]'))?.focus(STILL);
}

// The wall that is heard (sound.js), and where the visitor listens from. A redraw makes new buttons, so the pressed ones
// are marked again.
let heard = null, through = "outside";
function markHeard() {
  for (const button of $("pages").querySelectorAll?.('[data-action="listen"]') ?? []) button.setAttribute("aria-pressed", String(button.dataset.id === heard));
  for (const button of $("pages").querySelectorAll?.('[data-action="through"]') ?? []) button.setAttribute("aria-pressed", String(button.dataset.id === through));
}
/** The night figure of the open flat by wall, as hearWall() takes it. */
function wallsHeard() {
  const flat = openFlat(), night = flat?.info?.night;
  const value = flat?.sample ? night && { quiet: night[0], loud: night[1] } : flat?.city?.noise?.value;
  return value && sidesOf(value, flat.sample);
}
function listen(side) {
  if (heard === side) hush();
  else {
    const { ok, reason } = hearWall(side, wallsHeard(), through);
    if (ok) world.hear((heard = side));
    else {
      hush();
      say(reason);
    }
  }
  markHeard();
}
/** Outside, or in the room with the window tilted or closed. What is heard goes on from there. */
function listenFrom(window) {
  through = window;
  if (heard) hearWall(heard, wallsHeard(), through);
  markHeard();
}
function hush() {
  heard = null;
  stopSound();
  world.hear(null);
}

// The folds of a panel (views/ladder.js) and the fields in them. A redraw makes them anew, closed and empty: while the
// same question of the same flat is shown, they stay as the visitor left them.
const FOLD_FIELDS = ["reply", "adno", "code", "rent-year"];
const foldsShown = () => [...($("pages").querySelectorAll?.("details") ?? [])];
const titleOf = (fold) => fold.querySelector("summary").textContent;
let drawn = ""; // what the last redraw showed
let drawnForm = ""; // the form that adds a flat, as it was last written
let leftAt = 0; // how far the screen was scrolled when the form took its place
const ADD_FIELDS = ["add-street", "add-text"];

let askedBefore = false; // a line "Asking ..." stood in the page at the last redraw
let toldBefore = ""; // what the guide's entry said at the last redraw
function render() {
  const shownBefore = shownAt;
  const move = slideFor(shownBefore);
  moveAnswers();
  restored = null;
  // The form is written only when it changes: a figure of the city that arrives leaves the field, its caret and its list alone.
  const form = state.adding ? addView(state) : "";
  if (!form || form !== drawnForm) suggest.close(); // the field is drawn anew: taking the old one away must not apply what stood in it
  const same = drawn === (drawn = `${state.at}/${state.panel}/${state.card?.fact}`);
  const opened = same ? foldsShown().filter((f) => f.open).map(titleOf) : [];
  const filled = same ? FOLD_FIELDS.map((id) => [id, $(id)?.value]) : [];
  const land = state.at === null;
  // All flats keeps its place over a redraw: the answers to a question stay where they were brought into view. The
  // form that adds a flat starts at its top, and closing it goes back to where the screen stood.
  const top = () => $("pages").querySelector?.(".page")?.scrollTop ?? 0;
  if (state.adding && !drawnForm) leftAt = top();
  const stayed = viewOf === `${state.at}/${state.panel}`;
  // The same holds for a flat's open panel and for an answer that is read while the assistant opens a tile under it.
  const reads = shownBefore === state.at && Boolean(answers.openAt(state.at));
  const scrolled = state.adding ? (drawnForm ? top() : 0) : !stayed && !reads ? 0 : drawnForm ? leftAt : top();
  const held = document.activeElement;
  const typed = $("q")?.value; // a figure of the city can arrive while the visitor types
  const picked = ["group", "activity", "free-key", "free-model"].map((id) => [id, $(id)?.value]); // the two choices for the registration guide
  const own = { open: $("more")?.open, key: $("ai-key")?.value, model: $("ai-model")?.value }; // the open fold "More" and a key that is being typed
  const unfolded = $("free-key-line")?.open; // the key fields at a refusal
  document.body.className = land ? "night land" : "work";
  document.querySelector('meta[name="theme-color"]').content = land ? "#050a1f" : "#e9edf3";
  const moved = land ? true : !docked; // the box is drawn anew: what was typed goes into the new one
  placeBox(land);
  if (moved && typed) {
    $("q").value = typed;
  }
  paintBox();
  if (land && own.open) {
    $("more").open = true;
    $("ai-key").value = own.key;
    if (own.model) $("ai-model").value = own.model;
  }
  const open3d = openFlat();
  const across = theQuestions()?.scrollLeft; // where the visitor left the row of ready questions
  if (form && form === drawnForm) {
    const drawnAnew = document.createElement?.("div");
    if (drawnAnew) drawnAnew.innerHTML = tabs(state);
    putStrip(drawnAnew?.querySelector?.("nav"));
  } else {
    const kept = form && drawnForm ? ADD_FIELDS.map((id) => [id, $(id)?.value]) : [];
    $("pages").innerHTML = land ? "" : form ? `<div class="page">${tabs(state)}${form}</div>` : `<div class="page"><div class="answers"></div>${state.flying && state.flying !== state.at && state.flats.some((f) => f.id === state.flying) ? seeButton(state.flying) : ""}${keepView(state.panel === "money" ? { ...state, panel: null } : state)/* with Cost open, what stands above a flat stays */}${state.at === "list" ? withGuide(listView({ ...state, talked: answers.asked.length > 0 }), state) : state.panel === "offer" ? fitView(state) : withGuide(withPlan(flatView({ ...state, no3d: open3d && world.why(open3d) }), state), state)}</div>`;
    putStrip($("pages").querySelector?.(".tabs"));
    slide(move);
    for (const [id, value] of kept) if (value) $(id).value = value;
    if (kept.length && ADD_FIELDS.includes(held?.id)) $(held.id)?.focus();
  }
  drawnForm = form;
  // While the form is open it takes the place of the box at the bottom, which stays in the page.
  if ($("dock")) $("dock").hidden = Boolean(form);
  if (!form) $("sheet")?.classList?.remove("typing");
  keepBack();
  for (const fold of foldsShown()) if (opened.includes(titleOf(fold))) fold.open = true;
  for (const [id, value] of filled) if (value && $(id)) $(id).value = value;
  // A headline that warns or says what to do sticks over the answer (capsule.css): the answer stands under it, in its .lead.
  if (!land) (document.querySelector("#pages [data-says] ~ .lead h2")?.parentElement ?? document.querySelector("#pages .answers"))?.append?.(answers.panel);
  answers.paint();
  paintFree(); // the start screen's box is new
  if (unfolded) $("free-key-line").open = true;
  for (const [id, value] of picked) if (value && $(id)) $(id).value = value;
  const flat = state.flats.find((f) => f.id === state.at);
  markQuestionBox(document); // a new box comes with the start screen and with the sheet
  // The stop he chose stays until the start screen; a consent card that comes again is full again.
  if (land || shownBefore === null) $("sheet")?.classList?.remove("tall", "short", "low"); // nor one set while it was out of sight
  else if (!$("pages").querySelector?.("#asked") && !["typing", "carded"].some((c) => $("sheet")?.classList?.contains?.(c))) $("sheet")?.classList?.remove("short");
  const city = state.at === "list" && in3D(pictured(state)); // All flats shows it with a flat marked
  const asked = viewOf !== `${state.at}/${state.panel}`; // another question, or another screen
  if (asked) {
    viewOf = `${state.at}/${state.panel}`;
    hush(); // the panel was closed, or another screen is open
    $("sheet")?.classList?.remove("low"); // what has just been opened is seen
  }
  const capsule = $("capsule");
  if (capsule) capsule.innerHTML = land ? "" : flat ? capsuleView(flat, state.panel, planOf(state, flat.id), world.why(flat), state.wait?.at === flat.id && !state.wait.read && state.wait.state !== "silent" ? state.wait : undefined) : allCapsule(listed(state).length);
  markHeard();
  const light = $("light")?.style; // .round sets display, so `hidden` would not hide it
  if (light) light.display = flat && state.panel !== "sun" ? "" : "none";
  // A redraw of All flats keeps the names: the picture stands still and sends none again.
  if (!in3D(flat) && !(city && same)) drawNames([]);
  tellSheet();
  paintSky(); // behind the sheet, before the world looks where the map stands
  world.update(withSamplePlans(state)); // last: it puts the colour of the sky back into theme-color
  // The question decides the sky (D-040): night for the start page, All flats and the night noise, else day.
  if (asked) world.setNight(state.at === null || state.at === "list" || state.panel === "night");
  paintNight();
  turnToWall(flat);
  const host = state.panel === "rooms" && flat ? $("pages").querySelector("#planstep") : null;
  if (host) planStep.show(host, flat);
  if (held?.closest?.(".ps, #assistant, #dock, #strip") && held.isConnected) held.focus(STILL); // in the plan step, the answers, the strip or the box, which stay
  else if (held?.id === "ai-key") $("ai-key")?.focus(STILL);
  else if (held?.dataset?.card !== undefined) focusCard(cardHeading()); // a redraw while the card is read
  else if ((held?.dataset?.action && held.dataset.action !== "sky") || held?.dataset?.field || held?.id === "q" || held?.id === "go") refocus(held.dataset); // "sky" is in the top bar, which stays
  else if (same && FOLD_FIELDS.includes(held?.id)) $(held.id)?.focus(STILL);
  suggest.redrawn();
  if (land && shownBefore !== null) $("land").scrollTop = 0; // back on the start screen: it begins with the name, wherever it was left
  placeStrip(state.at);
  const asks = theQuestions();
  if (asks && across) asks.scrollLeft = across;
  fadeAsks();
  if (scrolled) $("pages").querySelector(".page").scrollTop = scrolled;
  // Whom the page asks now is seen where he pressed, also where the card that went was longer than this one line.
  const asksNow = ($("pages").innerHTML ?? "").includes('class="asking"');
  if (asksNow && !askedBefore && stayed) reveal(".asking", { block: "nearest" });
  askedBefore = asksNow;
  // What came of the guide's card stands far down the flat's page (BH-354): it is brought into view when it is new.
  const told = $("pages").querySelector?.("#register-here [role=status]")?.textContent ?? "";
  if (told && told !== toldBefore && stayed) reveal("#register-here [role=status]", { block: "nearest" });
  toldBefore = told;
  noticeCard(shownBefore !== state.at);
  moreBelow();
}

/** A long answer that goes on below the visible part fades out at the edge (page.css). */
function moreBelow() {
  const page = $("pages").querySelector?.(".page"), open = page?.querySelector?.("#assistant:not([hidden]), .pan.rent");
  const end = open?.getBoundingClientRect?.().bottom, view = page?.getBoundingClientRect?.(), edge = view?.bottom;
  // A consent card's buttons that are whole in the page are not faded: they are the answer asked for.
  const asks = open?.querySelector?.('.ns-consent-actions, [data-action$="send"], #ask-card')?.getBoundingClientRect?.();
  page?.classList?.toggle?.("more", end > edge + 8 && !(asks?.bottom <= edge + 1 && asks.top >= view.top));
}

// The bedroom's wall, chosen by the visitor or answered by somebody else, stands in the picture while the night panel is open,
// also when the panel is opened again. A sample's picture stays as it is.
let turned = "";
function turnToWall(flat) {
  const wall = state.panel === "night" && in3D(flat) ? (!flat.sample && ["street", "yard"].find((side) => side === flat.got?.side?.value)) || null : undefined;
  const now = wall === undefined ? "" : `${flat.id}/${wall}`;
  if (now === turned) return;
  const chosen = turned.startsWith(`${flat?.id}/`) || wall; // a panel that opens without a choice shows the whole house by itself
  turned = now;
  if (now && chosen) world.showWall(wall);
}

const first = (of) => ranking(of).find((r) => !r.out && !hardSign(of.flats.find((f) => f.id === r.id)))?.id;
/**
 * The flat that moved to first place among flats that stay listed. Samples that leave the list or come back (D-014)
 * change who is compared, not how a flat ranks, and a flat that has just come moved past nobody.
 */
function newFirst(was) {
  const id = first(state);
  const aside = ({ flats }) => flats.some((f) => f.aside);
  if (state.at === null || id === first(was) || aside(state) !== aside(was)) return undefined;
  return listed(was).find((f) => f.id === id);
}
// The strip of flat tabs stands in a row of its own above the scrolling page (#strip in index.html). The views draw it
// first in their HTML, and each redraw brings the row that is there up to date from it: the same element, the same tabs,
// scrolled to where it was. All and the plus stand fixed at its ends, the flats between them scroll (.run, page.css).
const OPEN_TAB = '.tabs [aria-current="true"]';
const QUESTIONS = "Questions for all flats"; // the row of ready questions (views/all.js) scrolls and fades as the flats do
const ROWS = `.tabs .run, [aria-label="${QUESTIONS}"]`;
const theQuestions = () => $("pages").querySelector?.(`[aria-label="${QUESTIONS}"]`);
// Each row's own room at its ends (page.css, capsule.css).
const fadeAsks = () => fadeEdges(theQuestions(), 16);
const fadeRun = () => fadeEdges(theRun(), 8);
const flatTabs = (run) => [...run.querySelectorAll('[data-action="open"]')];
const theRun = () => $("strip")?.querySelector?.(".run");
const lessMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function putStrip(nav) {
  const strip = $("strip"), run = theRun(), drawnRun = nav?.querySelector?.(".run");
  if (!run || !drawnRun) return strip?.replaceChildren?.(...(nav ? [nav] : []));
  strip.querySelector(".all").setAttribute("aria-current", nav.querySelector(".all").getAttribute("aria-current"));
  const kept = new Map(flatTabs(run).map((tab) => [tab.dataset.id, tab]));
  let last = run.firstElementChild; // the highlight
  for (const drawnTab of flatTabs(drawnRun)) {
    const tab = kept.get(drawnTab.dataset.id) ?? drawnTab;
    kept.delete(drawnTab.dataset.id);
    if (tab !== drawnTab) {
      tab.setAttribute("aria-current", drawnTab.getAttribute("aria-current"));
      if (tab.innerHTML !== drawnTab.innerHTML) tab.innerHTML = drawnTab.innerHTML;
    }
    if (last.nextElementSibling !== tab) last.after(tab); // only a tab out of place is moved: a move takes the keyboard from it
    last = tab;
  }
  for (const gone of kept.values()) gone.remove();
  nav.remove?.();
}
let broughtTo = null; // the flat the row was last scrolled to
/** After a redraw, or a change of the window (at null): the highlight under the open tab, one tab stop, and a newly opened flat in view. */
function placeStrip(at) {
  const run = theRun();
  if (!run?.scrollTo) return; // no row, or no picture of the page to measure
  const tabs = flatTabs(run), open = tabs.find((tab) => tab.getAttribute("aria-current") === "true");
  const stop = tabs.includes(document.activeElement) ? document.activeElement : open ?? tabs[0];
  for (const tab of tabs) {
    tab.tabIndex = tab === stop ? 0 : -1;
    tab.classList?.toggle("first", tab.querySelector?.("i")?.textContent === "1"); // amber is the first place's (page.css)
  }
  const glide = run.querySelector(".glide");
  if (open) {
    glide.style.width = open.offsetWidth + "px";
    glide.style.transform = `translateX(${open.offsetLeft}px)`;
    void glide.offsetWidth; // a first highlight stands there at once: it glides only from a tab it has stood under
  }
  run.classList.toggle("lit", Boolean(open));
  // Smoothly from a flat that was in the row to another. The first look at the row, and a changed window, are there at once.
  if (open && (at === null || at !== broughtTo)) bring(run, open, at === null || broughtTo === null || lessMotion() ? "instant" : "smooth", tabs);
  if (at !== null) broughtTo = at;
  fadeRun();
}
// A mouse wheel turns up and down. Over the flats it scrolls their row while that can go on, and then the page: the row
// stands above the scrolling page, so the browser would take the wheel nowhere. Over the ready questions, which are part
// of the page, it stays the page's, and only with shift does it move their row. A sideways wheel is the browser's, as is
// ctrl with the wheel, a trackpad's pinch.
for (const id of ["strip", "pages"]) $(id)?.addEventListener?.("wheel", (event) => {
  const { deltaX, deltaY, ctrlKey, shiftKey } = event;
  if (ctrlKey || Math.abs(deltaY) <= Math.abs(deltaX)) return;
  const row = (id === "strip" || shiftKey) && event.target.closest?.(ROWS);
  const step = deltaY * (event.deltaMode ? 40 : 1);
  if (row && (step > 0 ? row.scrollLeft < row.scrollWidth - row.clientWidth - 1 : row.scrollLeft > 0)) {
    event.preventDefault();
    return row.scrollBy({ left: step, behavior: "instant" });
  }
  if (id !== "strip" || shiftKey) return;
  event.preventDefault();
  $("pages").querySelector(".page")?.scrollBy({ top: step, behavior: "instant" });
}, { passive: false });
// A ready question that the keyboard reaches comes whole into view, clear of the fades (the row's scroll padding).
$("pages")?.addEventListener?.("focusin", (event) => {
  const chip = event.target;
  if ((chip.parentElement?.getAttribute?.("aria-label") === QUESTIONS) && chip.matches(":focus-visible")) chip.scrollIntoView({ block: "nearest", inline: "nearest" });
});
/** The flats are one tab stop: the arrow keys go from flat to flat, Home and End to the ends. Enter opens, as on any button. */
function stripKey(event) {
  const run = event.target.closest?.(".run");
  if (!run || event.altKey || event.ctrlKey || event.metaKey) return false;
  const tabs = flatTabs(run), at = tabs.indexOf(event.target);
  const next = tabs[{ ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key]];
  if (at < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return false;
  event.preventDefault();
  if (next) {
    for (const tab of tabs) tab.tabIndex = tab === next ? 0 : -1;
    next.focus(STILL);
    // Home and End may cross the whole row: there at once. A smooth scroll that long leaves the focused tab out of sight.
    bring(run, next, lessMotion() || event.key === "Home" || event.key === "End" ? "instant" : "smooth", tabs);
  }
  return true;
}
// The content of another flat comes in from the side of its tab. The new page stands at once and only moves into place,
// so there is no blank frame, and a quick next press replaces it: the last one wins. A redraw on the way carries it on.
const SLIDE = 260; // ms, as .page.from-left and .from-right in page.css
let sliding = null;
function slideFor(before) {
  if (before === state.at) return sliding && Date.now() - sliding.since < SLIDE ? sliding : (sliding = null);
  const order = ranking(state).map((r) => r.id), place = (id) => (id === "list" ? -1 : order.indexOf(id));
  sliding = before && state.at && !state.adding ? { side: place(state.at) < place(before) ? "from-left" : "from-right", since: Date.now() } : null;
  return sliding;
}
function slide(move) {
  const page = move && $("pages").querySelector?.(".page");
  if (!page) return;
  page.classList?.add?.(move.side);
  page.style?.setProperty?.("--since", `${move.since - Date.now()}ms`);
}
// What is looked for on the sheet: in the strip's row, else in the page.
const onSheet = (selector) => $("strip")?.querySelector?.(selector) ?? $("pages").querySelector?.(selector);
const reveal = (selector, options) => onSheet(selector)?.scrollIntoView?.(options);
const OWN_PANEL = ".pan:not(#assistant)"; // the assistant's stands before it, also while it is hidden
const GAP = 12; // px of air above what was opened
/** How far a part stands below the top of its scrolling page. Counted from the layout: a panel that still rises is measured where it will rest. */
function depthOf(part, page) {
  let depth = 0;
  for (let one = part; one && one !== page; one = one.offsetParent) depth += one.offsetTop;
  return depth;
}
let brought = 0; // counts what was brought to the top
const STUCK = "[data-says]~.lead>h2"; // a headline that sticks (capsule.css); flat.js marks it by headline()'s own flag
/** Bring the first line of a part to the top of what is visible, at once. */
function rest(part, gap = GAP, over = false) {
  brought++;
  const page = part?.closest?.(".page");
  if (page?.clientHeight) {
    // A headline that sticks (capsule.css) is measured from the top of the page, and what follows it comes to rest under it.
    const stuck = page.querySelector?.(STUCK);
    if (stuck && part === stuck) page.scrollTop = 0;
    else if (!over && stuck && stuck.compareDocumentPosition(part) & 4) gap += stuck.offsetHeight; // 4: part follows it
    page.scrollTop = depthOf(part, page) - gap;
  }
  else part?.scrollIntoView?.({ block: "nearest" });
}
/**
 * A press that stays on its screen leaves its button where it is on the glass, however much came or went above it. Called
 * before the press, it gives what to call after it. When Undo takes itself away on All flats, the ranking is what changed.
 */
function holding(button, { action, id }) {
  const from = drawn, times = brought, was = button.closest?.(".page") && button.getBoundingClientRect?.().top;
  return () => {
    const page = onSheet(".page");
    if (!Number.isFinite(was) || !page || from !== drawn || times !== brought) return;
    const now = onSheet(controlOf(action, id))?.getBoundingClientRect?.().top;
    if (Number.isFinite(now)) page.scrollTop += now - was;
    else if (action === "undo" && state.at === "list") rest(onSheet(".flats"));
  };
}
/** The heading of the consent card on the screen: its bold question, or the title of the question for all flats. */
function cardHeading() {
  const owners = $("pages").querySelector?.("#ask-card h3"); // BH-325's card, whose buttons are "consent-yes" and "consent-no"
  if (owners?.closest && owners.parentElement) return owners;
  const send = $("pages").querySelector?.('[data-action$="send"]');
  if (!send?.dataset) return null;
  if (send.dataset.action === "all-send") return send.closest(".pan")?.querySelector("header") ?? null;
  let one = send.previousElementSibling;
  while (one && !(one.firstElementChild?.tagName === "B" && one.textContent.trim().endsWith("?"))) one = one.previousElementSibling;
  return one ?? null;
}
/**
 * A consent card is read before its buttons are pressed: its panel stands at the first line when the card fits in under it, else
 * the card's own heading does. The keyboard goes to that heading, unless somebody types.
 */
function showCard(heading, focuses = true) {
  const page = heading.closest(".page"), panel = heading.closest(".pan"), no = [...heading.parentElement.querySelectorAll('[data-action$="decline"], [data-action="consent-no"]')].at(-1);
  const end = no ? depthOf(no, page) + no.offsetHeight + GAP : 0;
  // The owner's card (BH-325) is taller than the older ones: where it does not fit under the sticking headline, the sheet
  // takes its whole height before the card may go over the headline.
  const stuck = heading.closest("#ask-card") && page.querySelector?.(STUCK);
  const cramped = () => stuck && end - depthOf(panel, page) + stuck.offsetHeight > page.clientHeight;
  const place = (over) => {
    const [part, gap] = no && end - depthOf(panel, page) > page.clientHeight ? [heading, 6] : [panel]; // closer: the line above it stays hidden
    panel?.classList?.toggle("over", Boolean(over)); // capsule.css: above the headline only while the card needs its room
    rest(part, gap, over);
  };
  const below = () => no && end - page.scrollTop > page.clientHeight;
  place();
  // Buttons that would not be whole above the question box: the sheet takes its whole height (sheet.css, .carded).
  if (below() || cramped()) {
    $("sheet")?.classList?.add("carded");
    place();
  }
  // Under a headline that sticks they can still fall below the foot. Then the card goes over it (capsule.css): it is read first.
  if (below() && page.querySelector?.(STUCK)) place(true);
  if (!focuses || document.activeElement?.value) return;
  focusCard(heading);
}
function focusCard(heading) {
  if (!heading) return;
  Object.assign(heading, { tabIndex: -1 }).dataset.card = ""; // a heading takes the keyboard only with a tabindex
  heading.focus(STILL);
}
let cardShown = "", cardAt = null; // the card of the last redraw, and how far the page was scrolled for it
/** No card waits for a press: the sheet is at its own stop again. */
function uncard() {
  if (!$("pages").querySelector?.('[data-action$="send"], .ns-consent-actions, #ask-card')) $("sheet")?.classList?.remove("carded");
}
/**
 * A card that has just come is brought into view, whoever opened it. Not under an answer that is read, and not the guide's when
 * another screen is opened on which it still waits: it is an errand for later.
 */
function noticeCard(moved) {
  const heading = cardHeading(), is = heading ? `${state.at} ${heading.textContent}` : "";
  uncard();
  if (is && is !== cardShown) $("sheet")?.classList?.remove("short", "low"); // a new card is full, also after one he drew down
  const waits = moved && Boolean(is && heading.parentElement.querySelector?.('[data-action="register-send"]'));
  const page = heading?.closest?.(".page");
  // It can grow a moment later, when the line on whose site it is has been read: then it is placed again, unless he scrolled.
  const grew = is === cardShown && cardAt !== null && page?.scrollTop === cardAt;
  if (is && (is !== cardShown || grew) && !waits && !answers.openAt(state.at)) {
    showCard(heading, !grew); // the keyboard is in it by then
    cardAt = page?.scrollTop ?? null;
  } else if (!grew) cardAt = null;
  cardShown = is;
}
/** A line that was unfolded: what it holds is seen too, or the line goes to the top. */
function showFold(fold) {
  const page = fold.closest(".page");
  if (page && depthOf(fold, page) + fold.offsetHeight + GAP > page.scrollTop + page.clientHeight) rest(fold);
}
/** A flat that has just come or got its listing is read from its headline, once: where the visitor scrolls after that is his. */
// The question about remembering stands above the headline: it is read with it, never left half under the tabs.
const showHeadline = () => rest($("pages").querySelector?.(".keep-ask") ?? $("pages").querySelector?.("#scam-card") ?? $("pages").querySelector?.(STUCK) ?? $("pages").querySelector?.(".lead"));
/** The panel that a press opened stands at its first line. While an answer of the assistant is read, that one keeps its place. */
function showOpened() {
  const first = onSheet(".pan"), heading = cardHeading();
  if (first && first === answers.panel && !first.hidden) reveal(".pan", { block: "nearest" });
  else if (heading) showCard(heading);
  else {
    const part = first === answers.panel ? onSheet(OWN_PANEL) : first;
    if (part?.parentElement?.classList?.contains("nine")) intoView(part);
    else rest(part);
  }
}
/** An answer under its tiles is scrolled to only as far as it must be to be seen whole; a higher one stands at its top (BH-350). */
function intoView(panel) {
  const page = panel.closest(".page");
  if (!page?.clientHeight) return rest(panel);
  brought++;
  const stuck = page.querySelector(STUCK), head = stuck?.offsetHeight ?? 0;
  const top = depthOf(panel, page) - head - GAP;
  const room = page.clientHeight - (parseFloat(getComputedStyle(page).scrollPaddingBottom) || 0); // the ask button of a low screen
  let to = Math.min(Math.max(page.scrollTop, depthOf(panel, page) + panel.offsetHeight + GAP - room), top);
  // Under a headline that sticks no tile is cut off: its row goes under the headline whole.
  for (const tile of stuck ? panel.parentElement.querySelectorAll(':scope>[data-action="panel"]') : []) {
    const from = depthOf(tile, page), end = from + tile.offsetHeight;
    if (from < to + head && to + head < end) to = end - head;
  }
  page.scrollTop = to;
}
/** The line of the company card that says what happened is seen, also from where its button was pressed. */
function showLine() {
  const line = onSheet(".pan :is(.asking, [role=status])"), page = line?.closest(".page");
  if (!page) return;
  const depth = depthOf(line, page); // counted from the layout: the panel may still rise
  if (depth < page.scrollTop || depth + line.offsetHeight > page.scrollTop + page.clientHeight) rest(line);
}
/** What came of the guide's card is seen: the wait or the sentence, which the middle stop of All flats can leave outside. */
const showSaid = () => rest(onSheet(".pan :is(.asking, [role=status])")?.closest(".pan")); // counted from the layout: the panel may still rise
/** After "Read it": the panel at its first line where what the reply changed fits in under it, else the quoted reply or the sentence about it (BH-011). */
function showReply() {
  const panel = onSheet(OWN_PANEL), told = onSheet(`${OWN_PANEL} [data-reply]`), page = panel?.closest(".page");
  const below = told && page && depthOf(told, page) + told.offsetHeight + GAP - depthOf(panel, page) > page.clientHeight;
  rest(below ? told : panel);
}
const offline = () => globalThis.navigator?.onLine === false;
// A scroll does not bubble, so it is caught on its way down.
document.addEventListener("scroll", (event) => {
  const { target } = event;
  answers.touched({ type: "scroll", target });
  if (target.classList?.contains("page")) moreBelow();
  if (target.classList?.contains("run")) fadeRun();
  if (target.getAttribute?.("aria-label") === QUESTIONS) fadeAsks();
  suggest.place(); // the list of street names moves with its field
}, true);

// The question that stays open from flat to flat (D-040). Null: none, and every tile is closed (BH-089).
let question = null;
/** A flat that is opened shows the open question. A warning stands above the row, so it is seen first. */
function onQuestion(next) {
  const left = openFlat(), come = next.flats.find((f) => f.id === next.at);
  // Recorded when a question is opened or closed; an owner's panel in between changes nothing.
  if (questionOf(next.panel)) question = questionOf(next.panel);
  else if (next.panel === null && next.at === state.at && questionOf(state.panel)) question = null;
  if (next.at === state.at && !left?.matches) return next; // not another flat, and no choice of house just settled
  // Not onto a flat with the scam warning: the warning is its page, and the 3D behind it shows the house.
  return come && next.panel === null && !come.matches && question && !hardSign(come) ? { ...next, panel: question } : next;
}

const update = (next) => {
  if (next === state) return;
  next = onQuestion(next);
  const was = state;
  // catchUp: a floor plan that waited for the city's noise figure. follow: what an answer did to the rent check. Then it is kept.
  state = keeping.save(rentDesk.follow(was, catchUp(next)));
  render();
  // A new first place is said in the live region (BH-022).
  const winner = newFirst(was);
  // D-018: a flat without a night figure that counts gets no praise while quiet nights matter.
  const unknown = winner && ranking(state).find((r) => r.id === winner.id).noNight;
  const text = state.notice || (winner ? `${winner.name} is now ${unknown ? "first. Quiet nights could not be compared." : "your first choice"}` : "");
  // A notice alone stands on the page itself: the pill opens for a new first place, and closes when there is no text.
  if (winner || !text) say(text);
  else $("isle").textContent = text;
  askTheCity();
  askHints();
  if (state.panel === "offer" && openFlat() && deskOffers(openFlat()).length) needList(); // is the desk public?
  if (!directory.lines && (state.panel === "offer" || state.flats.some((f) => Object.values(f.got ?? {}).some((got) => got.source === "site")))) needList(); // whether that site is a demo company
  offerForget();
};
// The rent check of the page (rent_desk.js).
const rentDesk = createRentDesk({ get: () => state, update: (next) => keepTyping(next), say });
again.rentCheck = rentLines; // it runs again when a returning visitor's press brings something new (remember.js)

// The houses of an earlier visit, or of a step that Undo took back, can still be in the browser: then the start says so.
async function offerForget() {
  const nothing = () => state.at === null && !state.history.length && !state.kept;
  if (!nothing() || !(await holds()) || !nothing()) return;
  state = { ...state, kept: true };
  render();
}


// Asked from the state, not from a press: a flat that Undo brings back is looked up too.
const asking = new Set();
function askTheCity() {
  for (const flat of state.flats) {
    if (flat.looking && !flat.matches && !asking.has(flat.id)) lookUp(flat);
    else if ((flat.address || flat.nextDoor) && !flat.city) askFacts(flat);
  }
}

// What is worth a look at night (night_hints.js), asked once for a flat, when its house is read and its night panel is
// open or its night tile has no figure to show.
// What could not be read is asked for again when the panel opens the next time.
const hinted = new Set(), unread = new Set(), forTile = new Set(); // forTile: asked once without the panel, so a failure is not asked in a loop
async function askHints() {
  const flat = openFlat();
  for (const id of unread) {
    if (state.panel === "night" && flat?.id === id) continue; // still open: no second try by itself
    unread.delete(id);
    hinted.delete(id);
  }
  // A flat of an earlier visit (back) asks nothing before a press.
  const noFigure = !flat?.back && flat?.city?.noise?.value && flat.city.noise.value.street?.calculated !== true && flat.facts.night_db === undefined;
  if ((state.panel !== "night" && (!noFigure || forTile.has(flat.id))) || !flat?.address || !flat.city?.house || hinted.has(flat.id)) return;
  hinted.add(flat.id);
  forTile.add(flat.id);
  const { at, label } = flat.address;
  const { hints, reason } = await nightHints({ at, label, ground: flat.city.house.value?.ground ?? null }, { get }).catch((error) => ({ hints: [], reason: error.message }));
  if (reason) unread.add(flat.id);
  const now = state.flats.find((f) => f.id === flat.id);
  if (now && (hints.length || reason || now.city?.hintsUnread)) keepTyping(learned(state, flat.id, { hints, hintsUnread: Boolean(reason) }, now.asking));
}

// What the box held when the flat that is waited for was sent.
let sent = "";
// The address of the flat that was waited for when the register did not answer. An agent's action puts nothing into
// the box, so "Try again" takes it from here.
let lost = "";
/** The register answered: the box is cleared only when a flat was added from what still stands in it. */
function answered(flatId, next, told = true) {
  if (state.waiting !== flatId) return keepTyping(next);
  $("isle").classList.remove("on");
  const added = next.at === flatId;
  if (added && $("q").value === sent) $("q").value = "";
  keepTyping(next);
  if (added) showHeadline(); // what was waited for is here: its name and figures are read from the top
  if (told && !added && next.at !== null && !next.adding) say(next.notice); // the start screen and the form show the sentence by their field
}

async function lookUp(flat) {
  asking.add(flat.id);
  try {
    const matches = flat.query ? await city.findAddress(flat.query) : [await city.addressAt(...flat.coords)].filter(Boolean);
    asking.delete(flat.id);
    // A listing's house that the register lacks: is there a neighbour to offer?
    const nextDoor = !matches.length && flat.text && flat.query ? await city.nextDoor(flat.query).catch(() => null) : null;
    const next = didYouMean(found(state, flat.id, matches, { nextDoor }), streetList());
    answered(flat.id, next);
    offerStreets(next);
  } catch {
    asking.delete(flat.id);
    const waited = state.waiting === flat.id;
    let next = failed(state, flat.id);
    if (next === state) return; // removed while the register was answering
    if (waited) lost = flat.query ?? "";
    // A map link from an agent left nothing that could be sent again.
    if (waited && !lost && !state.adding && !$("q").value.trim()) next = { ...next, retry: null };
    offlineSaid(flat, next, waited);
  }
}

/**
 * The city did not answer: said once. A flat that is marked says it under itself, and the start screen and the form by
 * their field. A new address that gave no flat, typed under another one, is no sentence of that flat: the black pill
 * says it, with the address in front, and it is not written on the page.
 */
function offlineSaid(flat, next, waited) {
  const aside = waited && next.at !== null && !next.adding;
  answered(flat.id, aside ? { ...next, notice: null } : next, false);
  if (aside) say(flat.query ? `${flat.query}: ${OFFLINE}` : OFFLINE);
}

/** A redraw from the city must not take back what is being typed into a field. */
function keepTyping(next) {
  const field = document.activeElement?.dataset?.field;
  const typed = field && document.activeElement.value;
  update(next); // a pasted reply that was not read yet is kept by render()
  const input = field && $("pages").querySelector(`[data-field="${field}"]`);
  if (input && input.value !== typed) {
    input.value = typed;
    restored = input;
  }
}

// A figure put back by script sends no "change" unless more is typed: it is taken when the field is left, or on Enter.
let restored = null;
function takeRestored({ target }) {
  if (target === restored) takeField(target);
}
function takeField(input) {
  restored = null;
  const { field, planSize } = input.dataset;
  const next = planSize === undefined ? correct(state, state.at, field, input.value) : listedSize(state, state.at, input.value);
  if (next !== state) return update(next);
  render(); // the field shows the old figure again
  say("That is not a number, so nothing changed.");
}

/** Each figure is shown as soon as it is there: a slow source never holds back the others. */
async function askFacts(flat) {
  keepTyping(learned(state, flat.id, {}, true));
  const asked = Object.entries(flat.address ? city.facts(flat.address) : city.lent(flat.nextDoor));
  const answered = await Promise.all(asked.map(async ([key, answer]) => {
    const value = await answer;
    keepTyping(learned(state, flat.id, { [key]: value }, true));
    return isAnsweredBy(key, value);
  }));
  keepTyping(learned(state, flat.id, {}, false, answered.every(Boolean) ? today() : undefined)); // without the day the next visit offers to read them again
}

/** "Try again" on the commute tile: the timetable alone is asked once more. */
async function askCommute(flat) {
  const at = flat?.address ?? flat?.nextDoor;
  if (!at || flat.asking) return; // the figures are on their way
  keepTyping(learned(state, flat.id, { commute: undefined }, true));
  const commute = await city.commute(at);
  keepTyping(learned(state, flat.id, { commute }, false));
}

// The ladder of a dashed button. The checked list is read when it is first needed.
const checkedList = () => directory.list();
const climbFor = async (flat, fact, consent) => {
  const owners = await checkedList();
  const result = await climb(flat, fact, { owners: directory.lines && owners, listing: flat.text, consent, ask: (request) => partners.ask(request) });
  return { ...result, owner: owners.find((o) => o.domain === result.consent?.domain) };
};
/** What is shown needs a line of the directory: the page is drawn again once the file is there. */
const needList = () => directory.lines || checkedList().then(() => directory.lines && keepTyping({ ...state }));
const openFlat = () => state.flats.find((f) => f.id === state.at);
const today = () => new Date().toISOString().slice(0, 10);

async function openLadder(fact, code) {
  if (visitor) answers.shut(); // one panel at a time; what the assistant opens stands under its answer
  const flat = openFlat();
  const { consent, unchecked, unlisted, unloaded, owner } = await climbFor(flat, fact, false);
  if (state.at !== flat.id) return;
  const said = offline() ? NEEDS_CONNECTION : null;
  const { notice } = state;
  const next = openAsk(state, { fact, consent, unchecked, unlisted, unloaded, owner, code, said });
  update(code ? { ...next, notice } : next); // a card opened by a paste keeps what the page said about the paste
  showOpened();
}

/**
 * What a press asked for stands at its first line once it is there: a longer card that went leaves the page scrolled past it.
 * Called at the press, it gives what to call with the answer. Who moved the page in between keeps his place.
 */
function resting(selector) {
  answers.hand = false;
  return () => {
    const top = (one) => onSheet(one)?.getBoundingClientRect?.().top;
    if (!answers.hand && top(selector) < top(".page")) reveal(selector, { block: "start" });
  };
}

let sending = false; // one request at a time
let round = 0; // counts up at Start over: an answer to a question from before it is dropped
async function send() {
  if (sending) return say("A question is still on its way.");
  if (cardIsStale(state)) return update(askAgain(state));
  const { fact, owner } = state.card;
  const flat = openFlat();
  sending = true;
  const asked = round, rest = resting(OWN_PANEL);
  update(onCard(state, { sending: true, said: null }));
  const result = await climbFor(flat, fact, true);
  sending = false;
  if (asked !== round) return;
  const said = result.noAnswer
    ?? (result.company ? `${owner.name} does not know flat ${flat.ref}.${fact === "genuine" ? "" : ' "Really on offer?" shows why this matters.'}`
      : result.answer ? null : `${owner.name} has no answer to this. Nothing changed.`);
  const put = result.noAnswer === NEEDS_CONNECTION ? state : putTo(state, [flat.id], fact, { kind: "site", name: owner.name, domain: owner.domain });
  update(siteSaid(put, flat.id, fact, result));
  if (state.card.flat !== flat.id || state.card.fact !== fact) return said ? say(said) : undefined;
  update(onCard(state, { sending: false, said }));
  rest();
}

// An answer card by the code from the chat (BH-029). Only the code and the listing number leave.
function typeCode() {
  const code = $("code").value.trim().toUpperCase();
  update(onCard(state, CARD_CODE.test(code) ? { code, said: null } : { said: "A code looks like FW-7K2M. Nothing was sent." }));
}

async function sendCode() {
  if (sending) return say("A question is still on its way.");
  const { fact, code } = state.card;
  const flat = openFlat();
  if (offline()) return update(onCard(state, { said: NEEDS_CONNECTION }));
  const asked = round, rest = resting(OWN_PANEL);
  sending = true;
  update(onCard(state, { sending: "card", said: null }));
  // The page keeps the time limit too (BH-013), as climb() does for a site.
  let timer, said, trial;
  try {
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("no answer in time")), 10_000)));
    const reply = await Promise.race([partners.card({ code, ref: cardNumber(flat) }), late]);
    if (asked === round) {
      const next = cardSaid(putTo(state, [flat.id], fact, { kind: "card", code }), flat.id, reply, today());
      said = next.said;
      trial = next.fact; // a trial card: its panel shows what it answered
      update(next.state);
    }
  } catch {
    said = "The answers site did not answer. Nothing changed.";
    if (asked === round) update(putTo(state, [flat.id], fact, { kind: "card", code }));
  }
  clearTimeout(timer);
  sending = false;
  if (asked !== round) return;
  if (state.card.flat !== flat.id || state.card.fact !== fact) return said ? say(said) : undefined;
  update(onCard(state, { code: null, sending: false, said, ...(trial && { fact: trial, told: true }) }));
  rest();
}

function typeNumber() {
  const number = $("adno").value.replace(/\s/g, "");
  if (!isNumber(number)) return say("That does not look like a listing number.");
  update(listingNumber(state, state.at, number));
}

function readReply() {
  const fact = state.card?.fact;
  const flat = openFlat();
  const text = $("reply").value;
  if (!text.trim()) return say("Paste the reply first.");
  $("reply").value = "";
  if (state.panel !== "ask") return readSectionReply(flat, text);
  const done = hear(replies, flat.id, fact, text, { ask: false }); // nothing goes to a model before the visitor's press
  const read = read_reply(text, { flat: flat.id, fact, date: today(), company: flat.company });
  const marked = read.why && (read.signs.length || read.ask.length); // a warning sign or a question was added
  update(onCard(state, { said: marked ? "This reply does not clearly answer the question. The line is marked." : read.why, heard: "sentence" }));
  showReply();
  // BH-313: a pasted reply may ask too early too. It stays on this device (BH-039), so the word list reads it.
  earlyOf(text, false).then((early) => early && keepTyping({ ...state, flats: state.flats.map((f) => (f.id === flat.id ? { ...f, early: joined(f.early, early) } : f)) }));
  return done;
}

// ---- "Only the owner knows": every request waits for a yes on its card (BH-311, BH-324, BH-325) ----
const onFlat = (id, more) => keepTyping({ ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, ...(typeof more === "function" ? more(f) : more) } : f)) });
let answerCard = null;
const closeCard = (yes) => {
  const done = answerCard;
  answerCard = null;
  if (state.consent) keepTyping({ ...state, consent: null });
  done?.(yes);
};
/** The page's consent card as a promise: true after "Send it". A newer card says no to the one before it. */
async function consent(card) {
  await checkedList(); // the card's fold is the directory's line
  closeCard(false);
  // A new request starts: what came of the one before it goes, such as "Nothing was sent."
  say();
  if (openFlat()?.asked?.sentence) onFlat(state.at, { asked: null });
  return new Promise((done) => {
    answerCard = done;
    keepTyping({ ...state, consent: { at: state.at, card } }); // noticeCard brings it into view
  });
}
const ownerAsk = (flat, tool) => (sends) => askPeer(ownerOf(flat), tool, sends);

// BH-357, BH-358, BH-361: the newest wait is the one shown. "Stop waiting" ends every request that is out.
let stopper = new AbortController();
/** For one request to an owner's agent: { ask, signal, end(answer) }. shows: where its answer will stand. */
function waitFor(flat, tool, shows, more = []) {
  const line = ownerOf(flat), by = line.name.split(" ")[0], { signal } = stopper;
  let mine;
  const ask = (sends) => {
    mine = { at: flat.id, by, shows, state: "asking", steps: ["Flatwing", by, ...more], since: Date.now() };
    keepTyping({ ...state, wait: mine });
    rest($("pages").querySelector?.(".waiting")); // its clock is its top edge: not under a headline that sticks
    return askPeer(ownerOf(flat), tool, sends); // not `line`: his yes has read the directory since
  };
  const end = (answer) => {
    if (!mine || state.wait !== mine) return;
    const silent = Boolean(answer?.silent), onward = answer?.onward?.by;
    const steps = silent ? ["Flatwing", by] : ["Flatwing", by, ...(onward ? [onward] : []), ...more];
    keepTyping({ ...state, wait: { ...mine, state: silent ? "silent" : "answered", steps, since: Date.now() } });
    seen();
  };
  return { ask, signal, end };
}
function stopWaiting() {
  stopper.abort();
  stopper = new AbortController();
  keepTyping({ ...state, wait: null });
}
/** An answer is read once the sheet is not folded (BH-361). The sheet never opens by itself (BH-362). */
function seen() {
  const { wait } = state;
  if (wait?.state !== "answered" || wait.read || $("sheet")?.classList?.contains?.("low")) return;
  keepTyping({ ...state, wait: { ...wait, read: true } });
  reveal(wait.shows, { block: "nearest" });
}

/** What an owner's agent said to a question, or why nothing came, on the flat. `question` is the words the visitor saw. */
function ownerSaid(id, question, answer) {
  // Every answer stays readable, also one that closes nothing: a new one never takes the place of an older one.
  const kept = (f, one) => [...(f.answers ?? []), { question, ...one }];
  if (answer.silent) return onFlat(id, (f) => ({ silent: answer, asked: null, sentWords: [...(f.sentWords ?? []), question], answers: kept(f, { sentence: answer.sentence, date: today() }) }));
  if (!answer.sent && answer.sentence) return onFlat(id, { asked: { sentence: answer.sentence } });
  onFlat(id, (f) => ({ asked: { question, answer }, answers: kept(f, { answer }) }));
  const value = question === HEATING && ({ yes: "yes", "yes if": "yes", no: "no" })[answer.answer];
  if (value) keepTyping(settle(state, { flat: id, fact: "heating", value, source: "site", by: answer.by, date: answer.as_of ?? today() }));
}
async function askTheOwner(question) {
  const flat = openFlat();
  if (!question.trim()) return say("Write your question first.");
  await putToOwner(flat, question, (deps) => askOwner(flat, question, deps));
}
/** A question or a reply to the owner's agent, with the wait around it. Stopped: nothing changes. */
async function putToOwner(flat, question, call) { // question: the visitor's own
  const line = ownerOf(flat);
  const wait = line ? waitFor(flat, "answer_question", "#owner-answer") : {};
  const answer = await call({ consent, ask: wait.ask, signal: wait.signal });
  if (answer.stopped) return;
  ownerSaid(flat.id, question, answer);
  wait.end?.(answer);
}
async function replyToOwner() {
  const flat = openFlat(), question = flat.asked?.answer?.question, reply = $("owner-reply").value;
  if (!question || !reply.trim()) return say("Write your reply first.");
  await putToOwner(flat, flat.asked.question, (deps) => replyOwner(flat, question, reply, deps));
}
async function askToSign() {
  const flat = openFlat();
  const wait = waitFor(flat, "answer_question", "#register-here");
  const answer = await askSigns(flat, { consent, ask: wait.ask, signal: wait.signal });
  if (answer.stopped) return;
  if (!answer.silent && (answer.sent === false || answer.known === undefined)) return say(answer.sentence ?? "The owner's answer has another shape. Nothing changed.");
  say();
  onFlat(flat.id, answer.silent ? { silent: answer } : { signs: answer });
  wait.end(answer);
  // what came of the card is seen (BH-089): the card stood elsewhere
  if (!$("sheet")?.classList?.contains?.("low")) rest($("pages").querySelector?.("#register-here"));
}
async function clearClaim(id, quote, kind) {
  const flat = state.flats.find((f) => f.id === id);
  const data = claimData(state, flat, { claims: flat.claims });
  const wait = ownerOf(flat) ? waitFor(flat, "answer_claim", "[data-statements]", ["City data"]) : {};
  const done = await clearUp(state, id, quote, { kind, consent, ask: wait.ask, signal: wait.signal, evidenceFor: (claim) => evidence(claim, data), whichFits: (claim, answer) => whichFits(claim, answer, data) });
  if (wait.signal?.aborted) return;
  const { cleared, silent, sentWords } = done.flats.find((f) => f.id === id);
  onFlat(id, { cleared, silent, sentWords });
  wait.end?.({ silent });
}
async function askForPapers(group) {
  const flat = openFlat();
  if (offline()) return keepTyping({ ...state, register: { flat: flat.id, said: NEEDS_CONNECTION } });
  // The date is not sent. It may be typed before or after the button, and the card draws the page again, so it is kept.
  const typed = () => $("move-in")?.value || undefined;
  let date = typed() ?? state.register?.moveIn;
  const about = { group, get moveIn() { return date; } };
  const result = await askPapers(about, {
    consent: async (card) => {
      const yes = await consent(card);
      date = typed() ?? date;
      return yes;
    },
    askTool: (request) => partners.register(request), signs: signsState(flat.signs),
  });
  if (state.register?.flat !== flat.id) return;
  keepTyping({ ...state, register: { flat: flat.id, moveIn: date, ...(result.sent === false ? { said: result.sentence } : { result }) } });
}
async function askTheGuide(text) {
  const flat = openFlat(), onGuide = (guide) => state.register?.flat === flat.id && keepTyping({ ...state, register: { ...state.register, guide } });
  const answer = await askGuide(text, {
    consent: async (card) => {
      const yes = await consent(card);
      if (yes) onGuide({ said: "Asking the Ankommen guide. This may take some seconds." });
      return yes;
    },
    askAgent: ({ request }) => AssistantMount.partner(GUIDE_URL, request),
  });
  onGuide(answer.sentence ? { said: answer.sentence } : answer);
}
const GUIDE_URL = "https://ankommen-registration.pages.dev/registration_desk";

// A reply pasted into the field of the section fills in every open question it answers, after the visitor's yes (BH-320).
const signsReply = (text) => (!/wohnungsgeber|landlord'?s? confirmation/i.test(text) || text.includes("?") ? null
  : /(?<!\p{L})(nein|nicht|kein\w*|no|not|won't)(?!\p{L})/iu.test(text) ? "no" : /(?<!\p{L})(ja|yes|unterschreibe|sign)(?!\p{L})/iu.test(text) ? "yes" : null);
function readSectionReply(flat, text) {
  const found = [], signs = [];
  for (const fact of ["side", "pets", "heating", "viewings", "genuine"]) {
    const get = (words) => read_reply(words, { flat: flat.id, fact, date: today(), company: flat.company });
    let read = get(text);
    // A sentence that asks for a paper is "Too early to ask"'s, and does not make the answer beside it unclear (BH-320).
    if (!read.settle && !read.signs.length && read.ask.length) {
      const rest = get(read.ask.reduce((left, { quote }) => left.replace(quote, ""), text));
      if (rest.settle) read = { ...rest, ask: read.ask };
    }
    if (read.settle) found.push({ words: read.quote, read });
    else if (read.signs.length || read.ask.length) signs.push({ fact, read });
  }
  const sign = signsReply(text);
  if (sign) found.push({ words: text.trim(), signs: { reply: sign, date: today() } });
  if (signs.length) keepTyping(replied(state, flat.id, signs[0].fact, { ...signs[0].read, settle: null }, today())); // BH-035: the lines are marked
  onFlat(flat.id, { replyRead: { found, why: found.length ? null : "This reply answers no open question, so nothing changed." } });
  // A reply that only asks too early is read back too, with its exact words (BH-320).
  earlyOf(text, false).then((early) => early && onFlat(flat.id, (f) => ({ early: joined(f.early, early), ...(!found.length && { replyRead: { found: early.lines.map(({ quote }) => ({ words: quote })), why: null } }) })));
}
function applyReply(yes) {
  const flat = openFlat(), { found = [] } = flat.replyRead ?? {};
  if (yes) for (const one of found) {
    if (one.read) keepTyping(replied(state, flat.id, one.read.settle.fact, one.read, today()));
    else if (one.signs) onFlat(flat.id, { signs: one.signs });
  }
  onFlat(flat.id, { replyRead: null });
}
/** The page as hear() sees it: the second reader is the assistant's listing_reader (ui/assistant.js). */
const replies = { get: () => state, update: (next) => update(next), read: (request) => AssistantMount.reader(request), get keyed() { return AssistantMount.keyed; } };

// What a move needs, from the registration guide (BH-021). Only the three choices leave.
async function sendGuide() {
  if (sending) return say("A question is still on its way.");
  if (!state.after) return;
  const { group, activity, at } = state.after;
  if (offline()) return update(onAfter(state, { group, activity, at, said: NEEDS_CONNECTION }));
  update(onAfter(state, { group, activity, at, sending: true }));
  const mine = state.after;
  const result = await registration({ group, activity });
  if (state.after === mine) update(onAfter(state, { group, activity, at, ...result }));
}

/** One read of another site that the visitor agreed to: its reply, or `said`, why there is none. One request at a time. */
async function reach(name, ask) {
  if (sending) return { said: "A question is still on its way. Nothing was sent." };
  if (offline()) return { said: NEEDS_CONNECTION };
  const asked = round;
  sending = true;
  // The page keeps the time limit too (BH-013), as for the answer card.
  let timer;
  try {
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("no answer in time")), 10_000)));
    const reply = await Promise.race([ask(), late]);
    return asked === round ? { reply } : { said: "The page was started over, so the answer was dropped." };
  } catch (error) {
    return { said: error?.says ?? `${name} did not answer. Nothing changed.` }; // `says` is our own sentence (peer.js)
  } finally {
    clearTimeout(timer);
    sending = false;
  }
}
/** The guide, for the button and for the assistant (agents/site-actions.js). */
const registration = ({ group, activity }) => reach(GUIDE, () => partners.register({ step: "anmeldung", group, activity }));
/** The landlords desk, for the panel and for the assistant. `read`: "contact" or "facts" (partners.js). */
const askDesk = async (read, args) => {
  await checkedList();
  return deskLine()?.agent ? reach(`The ${DESK}`, () => partners[read](args)) : { said: NOT_PUBLIC };
};

/** "Answer as the owner yourself": the form of the answers site, in another tab once the visitor has done anything here, which only this one holds. */
async function openTrial() {
  const own = state.history.length > 0; // a flat of his own, or an answer, a wish or a floor on a sample
  const tab = own ? globalThis.open?.("", "_blank") : null; // opened within the press, or the browser blocks it
  await checkedList();
  const form = trialForm();
  if (!form || (own && !tab)) {
    tab?.close();
    return say(form ? "The browser blocked the new tab. Allow it and press again." : "The answers site could not be found. Try again.");
  }
  if (tab) tab.opener = null;
  (tab ?? globalThis).location.assign(form);
}

/** "Check this address with the landlords desk" (views/fit.js): the consent card, then one read. */
function openDesk(i) {
  const flat = openFlat(), offer = deskOffers(flat)[i];
  if (offer) update(onDesk(state, { flat: flat.id, ...offer }));
}
async function sendDesk() {
  if (sending) return say("A question is still on its way.");
  if (!state.desk || state.desk.sending) return;
  const { flat, company, value } = state.desk;
  update(onDesk(state, { flat, company, value, sending: true }));
  const mine = state.desk;
  const result = await askDesk("contact", { company, value });
  if (state.desk === mine) keepTyping(onDesk(state, { flat, company, value, ...result }));
}

// One question for all flats (ask_all.js): a card for each partner, and one call for each card agreed to.
let questionsAsked = 0, undos = 0;
const forAll = async (fact, more, flats = state.flats) => askAll(flats, fact, {
  owners: await checkedList(), listings: Object.fromEntries(state.flats.map((f) => [f.id, f.text])), demands: state.wants, ...more,
});

async function askEveryFlat(fixed, typed = fixed ? "" : $("q").value.trim(), first = []) {
  if (!fixed && !typed) { // nothing is sent and nothing comes back up: the cursor goes into the box
    $("q").focus?.();
    say("Type a yes or no question first, such as: is there a lift?");
    return false;
  }
  if (visitor) answers.shut();
  if (!fixed && $("q").value.trim() === typed) { // they are asked: the box is free again
    $("q").value = "";
    paintGo();
  }
  // Words that are one of the offered questions ask that one, and the page says so. Anything else goes by message as typed.
  const known = fixed ? FIXED.find(([fact]) => fact === fixed) : meant(typed);
  const fact = fixed || (known?.[0] ?? typed); // an agent may name a fact that has no button
  const changed = [...first, ...(!fixed && known && typed !== known[3] ? [`You typed "${typed}". Only this is asked: "${known[3]}"`] : [])];
  const id = ++questionsAsked;
  const asked = round;
  const { cards } = known ? await forAll(fact) : { cards: [] };
  if (id === questionsAsked && asked === round) update(onAll(state, { id, fact, fixed: Boolean(fixed || known), typed: !fixed, cards, notes: offline() ? [...changed, NEEDS_CONNECTION] : changed, sending: null, flight: null, declined: [], shut: false }));
}

/** The one press that agrees to every card shown: one call for each partner, each answer as it comes. */
async function sendAll() {
  if (sending) return say("A question is still on its way.");
  const { id, fact } = state.all;
  if (!state.all.cards.length) return;
  const asked = round, undone = undos;
  sending = true;
  const now = (await forAll(fact)).cards;
  // Undo at the same moment as the press: nothing is sent, and the cards stay to be pressed again.
  if (asked !== round || undone !== undos || state.all?.id !== id) return void (sending = false);
  const { cards } = state.all;
  const fresh = (card) => now.find((c) => c.domain === card.domain);
  if (cards.some((card) => JSON.stringify(fresh(card)) !== JSON.stringify(card))) {
    // BH-015: a card would read differently now, so it is shown again before anything is sent.
    sending = false;
    return update(onAll(state, { cards: cards.flatMap((card) => fresh(card) ?? []), notes: ["Something changed since you read the card. Nothing was sent."] }));
  }
  // Who each flat's bird flies to (views/all.js). The birds are only drawn: the calls start at once.
  const to = Object.fromEntries(state.flats.map((f) => [f.id, cards.find((c) => c.refs.includes(f.ref))]));
  // "Nothing was sent." is no longer true from here on.
  const notes = state.all.notes.filter((note) => !note.endsWith("Nothing was sent."));
  update(onAll(state, { notes, sending: cards.map((c) => c.domain), flight: { at: Date.now(), to, back: {} } }));
  reveal(".all3", { block: "nearest" });
  await Promise.all(cards.map(async (card) => {
    let reached = false; // offline no site is asked, so no question waits for one
    const { answers, companies, notes } = await forAll(fact, { consent: [card], ask: (request) => ((reached = true), partners.ask(request)) });
    if (asked !== round) return;
    const theirs = (said) => card.refs.includes(state.flats.find((f) => f.id === said.flat)?.ref);
    const put = !reached ? state : putTo(state, state.flats.filter((f) => card.refs.includes(f.ref)).map((f) => f.id), fact, { kind: "site", name: card.name, domain: card.domain });
    update(partnerSaid(put, fact, answers.filter(theirs), companies, id));
    if (state.all?.id !== id) return;
    const { sending: waiting, cards: left, notes: said, flight } = state.all;
    update(onAll(state, {
      sending: waiting.filter((domain) => domain !== card.domain),
      cards: left.filter((c) => c.domain !== card.domain),
      notes: [...said, ...notes],
      flight: { ...flight, back: { ...flight.back, [card.domain]: Date.now() } },
    }));
    reveal(".all3", { block: "nearest" });
  }));
  sending = false;
}

// The same question from the assistant: its dialog is the consent card (assistant.js review), so the page opens none.
/** One flat, with its number also when it left the list, or every flat that is listed (D-014). */
const flatsAsked = (id) => (id === undefined ? listed(state) : state.flats.filter((f) => f.id === id).map((f) => (f.aside ? { ...f, ref: f.aside.ref } : f)));

/** Ask the companies on the cards the visitor agreed to. The answers are kept as after a press on the page, and returned. */
async function sendAgreed(fact, id, cards) {
  const busy = sending, asked = round, reached = [];
  const ask = (request) => (reached.push(request), partners.ask(request));
  sending = true;
  try {
    const result = await forAll(fact, { consent: busy ? [] : cards, ask }, flatsAsked(id));
    if (busy) return { ...result, reached, notes: ["A question is still on its way. Nothing was sent."] };
    if (asked !== round) return { answers: [], messages: [], companies: [], reached, notes: ["The page was started over, so the answer was dropped."] };
    if (result.cards.length) await showStale(fact, id, result); // only a card that is old comes back
    const theirs = ({ flat }) => flatsAsked(id).some((f) => f.id === flat && cards.some((card) => card.refs.includes(f.ref)));
    const put = reached.reduce((now, { domain, refs }) => putTo(now, flatsAsked(id).filter((f) => refs.includes(f.ref)).map((f) => f.id), fact, { kind: "site", name: cards.find((c) => c.domain === domain).name, domain }), state);
    keepTyping(partnerSaid(put, fact, result.answers.filter(theirs), result.companies));
    return { ...result, reached };
  } finally {
    if (!busy) sending = false;
  }
}

/** BH-015: the card the visitor agreed to is old: the page shows its own, with the question as it reads now. */
async function showStale(fact, id, { cards, notes }) {
  keepTyping(open(state, id ?? "list"));
  if (id === undefined) {
    await askEveryFlat(fact, undefined, notes);
    update(onAll(state, { cards }));
  } else {
    await openLadder(fact);
    update(onCard(state, { said: notes[0] }));
  }
}

/** `field`: the field of the form that was sent ("street" or "text"), or none for the one question box. */
function add(text, field) {
  const box = $(field ? `add-${field}` : "q");
  const typed = box.value;
  if (state.waiting && typed === sent) return; // pressed again while the register is still asked
  const kept = dropWaiting(state);
  const index = streetList();
  const asked = field ? addText({ ...kept, adding: field }, text, { join: true, streets: index }) : addText(kept, text, { attach: state.at, streets: index });
  const added = didYouMean(asked, index);
  const opened = added.history.length > kept.history.length && !added.waiting; // a new flat, or the open one filled
  awaited = added.waiting;
  if (added.waiting) sent = typed;
  // Text the page refuses or still looks up stays in the box, to be put right.
  // DS-06: a line that only says the card's code adds no flat: it opens the consent card instead.
  const said = !field && !opened && !added.waiting && typedCode(kept, text.trim());
  if (opened || said) {
    box.value = ""; // free for the next flat
    paintGo();
  }
  // BH-280: a new listing does not open its page by itself. "See this flat" does.
  const listing = opened && added.next > kept.next && added.flats.find((f) => f.id === added.at)?.text;
  const flying = listing ? added.at : null;
  update(said ? { ...added, notice: null, missed: null } : flying ? { ...added, at: kept.at, flying } : added);
  offerStreets(added);
  if (added.waiting && state.at !== null && !state.adding) say(LOOKING_UP); // the form says it in place
  // BH-032: a card code inside the listing goes the way of a typed one, so nothing leaves before "Send it".
  // A reply noted at the open flat changed no listing: its code was dealt with when the listing came.
  const now = opened && !flying ? openFlat().text ?? "" : "";
  const code = opened && now !== kept.flats.find((f) => f.id === state.at)?.text && cardCode(now);
  if (opened && !flying) (state.panel === "offer" ? showOpened : showHeadline)();
  if (flying) readFlat(flying);
  if (now && now !== kept.flats.find((f) => f.id === state.at)?.text) readFlat(state.at);
  if (code) carded.add(state.at);
  if (code || said) openLadder("genuine", code || said);
}

function addFromForm(field) {
  const box = $(`add-${field}`);
  if (!box.value.trim()) return box.focus();
  add(box.value, field);
}

// Escape is the × of the open panel, the one that holds the keyboard or else the last on the screen. It does nothing
// from the question box, from a field with words in it, or on a panel with a card that waits for a yes or a no: the
// page's own consent card, or one of the kit's (runtime/ui.js), which its × answers with a no.
function shutPanel(target) {
  const field = target.matches?.("input:not([type=file]), textarea");
  if (field && (target.value || target.id === "q")) return;
  const mine = target.closest?.(".pan");
  const x = mine ? mine.querySelector("header .x") : [...document.querySelectorAll(".pan header .x")].filter((one) => one.getClientRects().length).at(-1);
  if (!x || target.closest?.("dialog") || (mine ?? x.closest(".pan")).querySelector('[data-action$="send"], .ns-consent-actions, .ns-linker-form .ghost')) return;
  const { action } = x.dataset, { panel, card, all } = state;
  x.click();
  if (action === "answer-shut") return; // a click without a pointer puts the keyboard on the question box, which opened it
  // Back to what opened it. Where that button is gone: the panel's place in the page.
  const opener = action === "keep-shut" ? controlOf("keep-check") : action === "all-shut" ? (!all.typed && onSheet(controlOf("all", all.fact)) ? controlOf("all", all.fact) : '[data-action="all"]:not([data-id])') : panel === "offer" ? controlOf("offer") : panel === "ask" ? controlOf("ask", card.fact) : controlOf("panel", panel === "rent" ? "money" : panel); // the rent row goes with the Cost panel
  let back = onSheet(opener);
  if (!back && (back = onSheet(STUCK) ?? onSheet(".lead") ?? onSheet(".page"))) back.tabIndex = -1;
  back?.focus(STILL);
}

function closeForm() {
  update(closeAdd(state));
  onSheet('[data-action="add-flat"]')?.focus?.(); // the X is gone
}

// The back gesture closes the form: opening it adds one step to the browser's history. A close by the page takes that
// step back; after the gesture it is gone already.
let pushed = false;
function keepBack() {
  const open = Boolean(state.adding);
  if (open === pushed) return;
  pushed = open;
  if (open) globalThis.history?.pushState?.({ add: true }, "");
  else globalThis.history?.back?.();
}
globalThis.addEventListener?.("popstate", () => {
  if (!state.adding) return;
  pushed = false;
  closeForm();
});
// On a screen higher than wide the sheet takes its full height once a field of the form is used, so that the keyboard does not cover it.
// It keeps it until the form closes: a sheet that shrank at once would move the button from under the finger.
document.addEventListener("focusin", ({ target }) => {
  if (ADD_FIELDS.includes(target.id)) {
    $("sheet")?.classList.add("typing");
    $("sheet")?.classList.remove("short");
    tellSheet();
  }
  if (takesAddress(target)) suggest.focus(target); // after the sheet has grown: the list is measured from the field
});

// D-015: a flat with only an address has no owner to ask, so a typed question the page knows gets that flat's own answer.
function askThisFlat(fact) {
  $("q").value = "";
  paintGo();
  if (fact !== "genuine") return openLadder(fact);
  answers.shut();
  update(openFit(state));
  showOpened();
}

// "Add the listing text" (views/owner.js): the box asks for the listing of this flat while it is open and has none.
let wantsListing = null;
function askForListing() {
  wantsListing = state.at;
  paintBox();
  $("q").focus();
}
function paintBox() {
  const wanted = wantsListing === state.at && addressOnly(openFlat() ?? {});
  if (!wanted) wantsListing = null;
  if (state.at !== null) $("q").placeholder = wanted ? "Paste the listing text of this flat" : state.at === "list" ? "Ask about all flats" : "Can I bring my cat?";
}

/** A question typed into the box is asked of all flats, as if typed into the box of that screen (BH-026). */
async function askFromBox(question) {
  if (!state.flats.length) return say("Add a flat first, then I can ask about it.");
  $("q").value = "";
  paintGo();
  update(open(state, "list"));
  const short = question.slice(0, 200).replace(/\p{Cs}$/u, "").trim(); // that box takes no more
  await askEveryFlat(undefined, short, question.length > 200 ? [`Your question was longer than 200 characters, so it was shortened to: “${short}”`] : []);
  showAnswers();
}

/** The answers to a question for all flats stand above the ranking: their panel comes to the top. Not after an empty box. */
function showAnswers(asked) {
  if (asked === false || state.at !== "list") return;
  const heading = cardHeading();
  if (heading) showCard(heading);
  else reveal("#asked", { block: "start" });
}

/** The box holds the pasted text on one line; give back the lines if nothing was changed. */
// Each run of space is looked at once: a pattern around the line break took seconds on a long run.
const oneLine = (text) => text.replace(/\s+/g, (space) => (space.includes("\n") ? " " : space));
function fill(box, text) {
  pasted = text;
  box.value = oneLine(text);
  consider(box.value); // a script's text sends no "input"
}

/** `from` is "ai" for the fields of the start screen, "free" for those at a refusal. */
async function saveKey(from) {
  const key = $(`${from}-key`).value.trim();
  const model = $(`${from}-model`)?.value?.trim();
  $(`${from}-key`).value = "";
  if ($(`${from}-model`)) $(`${from}-model`).value = "";
  say(await AssistantMount.useKey(key, model));
  if (!AssistantMount.keyed) return;
  const was = answers.dropNotice() || refused !== null;
  offer(null);
  if (!was) return;
  if (!$("q").value) fill($("q"), lastAsked); // one more press sends it with the key
}

/** The answer's panel opens on this screen; a question typed on the start opens All flats (D-013). */
function makeRoom() {
  $("q").value = "";
  offer(null);
  if (state.at === null) update(open(state, "list"));
  const kept = question;
  if (state.panel) update(openPanel(state, null)); // one panel at a time
  question = kept; // that close is not the visitor's: the question stays open for the next flat (D-040)
  if (state.at === "list" && state.all && !state.all.shut) update(onAll(state, { shut: true }));
}

/** A question the page's own code answers (views/answers.js), without a model. */
function answerHere(question) {
  const asked = askedOf(state, question);
  makeRoom();
  const { state: next, html, open: check, panel = "offer" } = answerTo(state, asked);
  if (check) {
    answers.shut();
    update(openPanel(open(state, check), panel));
    return showOpened(); // its first line at the top, however long it is
  }
  update(next); // a wish is set as its button sets it, with Undo
  answers.tell(question, html);
  answers.rest();
}

/** The question's panel opens at once. */
async function askAssistant(question) {
  if (answers.busy()) {
    consider($("q").value);
    return say("The answer to your last question is still on its way.");
  }
  lastAsked = question;
  makeRoom();
  if (usedUp()) {
    answers.tell(question, usedUpView, { notice: true });
    putBack(question);
    return answers.rest();
  }
  const one = answers.begin(question);
  answers.rest(); // its title first, however long it is
  answers.sending = true;
  const loaded = await AssistantMount.ask(question, () => !one.dropped);
  answers.sending = false;
  if (one.dropped && answers.forgetting && !answers.busy()) answers.forget();
  if (loaded) return;
  answers.drop(one);
  fill($("q"), question); // nothing that was typed is lost
  say(AssistantMount.FAILED);
}

// The assistant's model builds its own forms and fields: what happens in them is never the visitor using the page.
// What the page wrote there itself is its own.
const fromAssistant = (event) => !answers.owns(event.target) && Boolean(event.target?.closest?.("#agent-app") || event.target?.closest?.("#ai-said"));
const AI = ["agent-app", "ai-said"]; // the kit's own place, and the part of the panel that holds what it wrote

// "toggle" does not bubble, so it is caught on its way down.
document.addEventListener("toggle", async ({ target }) => {
  if (target.id === "more" && target.open && !(await AssistantMount.load())) say(AssistantMount.FAILED);
}, true);
document.addEventListener("submit", (event) => press(() => submitted(event)));
async function submitted(event) {
  event.preventDefault();
  if (fromAssistant(event)) return;
  if (event.target?.id === "key-form") return saveKey("ai");
  if (event.target?.id === "free-key-form") return saveKey("free");
  if (event.target?.id === "ask-owner") return askTheOwner($("owner-question").value);
  if (event.target?.id === "ask-guide") return askTheGuide($("guide-question").value);
  suggest.close();
  if (event.target?.id === "add-bar") return addFromForm("street");
  if (event.target?.id === "add-more") return addFromForm("text");
  const box = $("q");
  // A typed link to an owner with an agent is a row too, not "I can't open this site" (BH-268).
  if (state.at === null && OWNER_LINK.test(box.value) && readLink(box.value.trim(), await directory.list())?.kind === "owner") return searchRows();
  // Rows in the box: Search opens them. A question typed beside them still goes to the assistant.
  if (state.at === null && state.rows?.length && (!box.value.trim() || routeOf(state, typedOrPasted(box.value), streetList()) === "look")) return searchRows();
  if (box.value.trim()) {
    const shown = offered;
    // A pasted listing gets its lines back. A question the page showed on one line goes as it was shown.
    const text = pasted !== null && shown !== box.value && oneLine(pasted) === box.value ? pasted : box.value;
    offer(null);
    const route = routeOf(state, typedOrPasted(box.value), streetList());
    if (route === "assistant") {
      // Words the page has not shown the line for are not sent without a key: the line comes first.
      if (!AssistantMount.keyed && !usedUp()) {
        if (shown !== text) return offer(text);
        agreed = true;
      }
      return askAssistant(text);
    }
    if (route !== "page") return add(text);
    if (!meant(text.trim())) return answerHere(text.trim());
    const open = openFlat();
    // A sample flat stays as it was (DS-05, BH-026): its demo asks all three at once.
    const fact = open && !open.sample && meant(text.trim())?.[0];
    if (!fact) return askFromBox(text.trim());
    // A question about the one open flat is answered on its screen (task E): the panel of that question, and under it
    // what the page knows already.
    const known = addressOnly(open) ? [] : flatLines(open, text.trim(), fact);
    const asked = state.at;
    await askThisFlat(fact);
    if (known.length && state.at === asked) answers.tell(text.trim(), known.map((one) => `<p><b>This page:</b> ${esc(one)}</p>`).join(""));
    return;
  }
  // DS-05: on All flats the empty box shows a question, and its arrow asks that one. On one flat it asks it for that
  // flat: the ladder, so nothing is sent before the visitor agrees.
  if (state.at === "list") return askEveryFlat("pets").then(showAnswers);
  if (state.at !== null) return openLadder("pets");
  try {
    fill(box, await navigator.clipboard.readText());
  } catch {
    // The browser said no: the visitor pastes into the box.
  }
  box.focus();
}
/** Search with rows in the box. One row goes the way of a typed text, with all that the box says about it. */
async function searchRows() {
  const box = $("q");
  if (box.value.trim()) {
    const words = typedOrPasted(box.value);
    box.value = ""; // before the redraw, which carries what stands in the box into the new one
    update(putInBox(state, words));
  }
  const [row, more] = state.rows;
  if (!more && row.text !== undefined && !row.owner) { // a file's row always goes through search()
    if (!row.opens) return box.focus(); // its line says what to do
    update(removeRow(state, row.id));
    fill(box, row.text);
    return add(row.text);
  }
  const owned = state.rows.find((r) => r.owner);
  if (owned) return update(askRowOwner(state, owned.owner.domain, aboutSite(owned.owner))); // the card comes before anything is sent (BH-014)
  return fly();
}
/** "Send it" or "Do not send" on a row's card. */
async function answerRow(id, yes) {
  const row = state.rows?.find((r) => r.id === id);
  if (!row?.ask || sending) return;
  if (!yes) return fly();
  const { reply, said } = await reach(row.owner.name, () => partners.ask({ domain: row.owner.domain, refs: row.ask }));
  return fly(() => ({ units: reply, said }));
}
// F1 (BH-264, BH-310): it starts by itself. The listing's text goes to the model; what is cleaned away first and what
// stands in for a failed call is read_listing.js's. A visitor with an own key is told that their facts go to that
// company, so the relay gets nothing. Code holds every claim against what the page holds (lane check), F4 looks for what
// may not be asked yet (lane tasks), and the claim stops get each claim (lane world).
async function readFlat(flatId) {
  const find = () => state.flats.find((f) => f.id === flatId);
  const flat = find(), { text } = flat;
  const put = (changes) => find()?.text === text && keepTyping({ ...state, flats: state.flats.map((f) => (f.id === flatId ? { ...f, ...changes } : f)) });
  let stops;
  try {
    const { createClaimStops } = await import("../world/claim_stops.js"); // no static import of lane world
    stops = createClaimStops(world.houseFor(flat), floorOf(flat));
    world.showClaims(flat, stops);
  } catch {} // no house in the picture: the claims stand on the page only
  const arrived = [];
  const { claims, by, why } = await readListing(text, { model: AssistantMount.keyed ? undefined : modelOf(askModel), onClaim: (claim) => {
    stops?.add(claim);
    arrived.push(claim);
    put({ claims: [...arrived] });
  } });
  const early = await earlyOf(text, MODEL_READS && !AssistantMount.keyed);
  if (!find()) return;
  const checked = await checkClaims(claims, claimData(state, find(), { claims, early }));
  checked.forEach((claim) => stops?.add(claim));
  put({ claims: checked, claimsBy: by, claimsWhy: why, early: joined(find().early, early) });
}
async function fly(checkUnit) {
  const next = await search(state, { streets: streetList(), checkUnit });
  if (!next.flying) { // the row's line says what to do, and Search never does nothing (BH-384)
    update(next);
    const field = next.focus ? $("land").querySelector?.(`input[data-id="${next.focus}"]`) : $("q");
    field?.focus();
    return field?.scrollIntoView?.({ block: "nearest" });
  }
  // A bare address opens when the register has answered; there is nothing to read at it (BH-280).
  awaited = next.waiting;
  // A sample that stood in the box is read too, also where another flat is flown to (BH-323).
  const fresh = next.flats.filter((f) => f.text && (f.id === next.flying || state.rows.some((r) => r.sample === f.id) || !state.flats.some((g) => g.id === f.id)));
  const read = Boolean(next.flats.find((f) => f.id === next.flying).text);
  update(next.waiting || read ? next : open(next, next.flying));
  fresh.forEach((f) => readFlat(f.id));
}
/** "See this flat" (BH-280). BH-032: the code of the listing that opens brings its card, as in add(). */
function see(id) {
  update(seeFlat(state, id));
  showHeadline();
  askCode();
}
// BH-363: the card code of a listing is asked about when its flat opens, once for each flat while the page is open.
const carded = new Set();
function askCode() {
  const flat = openFlat();
  const code = cardCode(flat?.text ?? "");
  if (!code || carded.has(flat.id) || flat.otherListing) return;
  carded.add(flat.id);
  openLadder("genuine", code);
}
// "What the listing says" for a sample opened by its tab (BH-355): the page's own reader, at once and with no request.
// Search reads it again with the model.
function readSample(next) {
  const flat = next.flats.find((f) => f.id === next.at);
  if (!flat?.sample || flat.claims) return next;
  const read = pageClaims(flat.text), claims = checkClaims(read, claimData(next, flat, { claims: read }));
  return Array.isArray(claims) ? gotClaims(next, flat.id, { claims, by: "page" }) : next; // the check answers at once
}
// An owner's link is known only with the checked list, which is read when a link with a flat number asks for it.
const OWNER_LINK = /[?&]flat=/;
const toBox = (words) => (OWNER_LINK.test(words)
  ? directory.list().then((lines) => update(putInBox(state, words, { directory: lines })))
  : update(putInBox(state, words)));
// A pasted listing or link on the start page becomes a row; a short line, a question or a card's code stays in the box.
document.addEventListener("paste", (event) => {
  if (event.target.id !== "q" || event.target.value) return;
  event.preventDefault();
  const text = event.clipboardData.getData("text"), words = text.trim();
  if (state.at === null && (words.includes("\n") || LINK.test(words)) && !typedCode(state, words) && routeOf(state, words, streetList()) === "look") return toBox(words);
  fill(event.target, text);
});
document.addEventListener("input", (event) => {
  suggest.input(event.target);
  // no redraw: the cursor stays where it is
  if (event.target.dataset?.address !== undefined) return void (state = typeAddress(state, event.target.dataset.id, event.target.value));
  if (event.target.id !== "q") return;
  consider(event.target.value);
});
document.addEventListener("keydown", (event) => {
  answers.touched({ type: "keydown", key: event.key, target: event.target });
  // A list of street names that is open takes its own Escape first.
  if (suggest.key(event)) return consider($("q")?.value ?? "");
  if (stripKey(event)) return;
  if (event.key === "Escape" && !event.defaultPrevented) return state.adding ? closeForm() : shutPanel(event.target);
  if (event.key !== "Enter") return;
  // The box takes several lines, and Enter still sends it, as from a field of one line: Shift and Enter writes a new line.
  if (event.target.id === "q" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    return event.target.form?.requestSubmit();
  }
  if (event.target.id === "rent-year") return rentDesk.press("rent-year", event.target);
  if (event.target.id === "place") return update(placeAt(state, state.at, event.target.value));
  takeRestored(event);
});
document.addEventListener("focusout", (event) => {
  suggest.blur(event.target);
  takeRestored(event);
});
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]"), hold = button && holding(button, button.dataset);
  press(() => clicked(event));
  hold?.();
  const fold = event.target.closest("summary")?.parentElement;
  if (fold?.open === false) setTimeout(() => showFold(fold)); // the browser unfolds it after this
});
/** Nothing of the visit goes on: no answer that is on its way, no plan step and no conversation. */
function leaveAll() {
  round++;
  question = null;
  planStep = makeStep();
  for (const id of [...reading.keys()]) stopReading(id);
  answers.clear();
  offer(null);
  lastAsked = "";
  through = "outside"; // where the next visitor listens from
  hush();
}
// What the page remembers on this device, and what is still open when the visitor comes back (remember.js).
const keeping = createKeeping({
  get: () => state, update: (next) => keepTyping(next), say, offline, lines: () => checkedList(), round: () => round,
  busy: (on) => (on === undefined ? sending : (sending = on)), resting,
  ask: (request) => partners.ask(request), card: (request) => partners.card(request), facts: (address) => city.facts(address),
  show(selector) { // on the screen that is open: the start leaves a copy of itself while it fades out
    const button = $(state.at === null ? "land" : "pages").querySelector?.(selector);
    button?.focus?.({ preventScroll: true });
    button?.closest?.(".device")?.scrollIntoView?.({ block: "nearest" });
  },
  async reply(id, fact) {
    update(open(state, id));
    await openLadder(fact);
    const fold = $("reply")?.closest?.("details");
    if (fold) fold.open = true;
    $("reply")?.focus?.();
  },
  // Both forgettings begin here, so the key and a running turn go at once, not after the browser's cache answered.
  houses: async () => AssistantMount.forgetKey() || !globalThis.caches || (await forget()) || !(await holds()),
  wipe(notice) {
    leaveAll();
    rentDesk.forget();
    for (const id of ["ai-key", "free-key"]) if ($(id)) $(id).value = ""; // one that was typed and not saved
    carded.clear();
    spent = pasted = null;
    sent = lost = ""; // the addresses that "Try again" would send
    update({ ...createState(), next: state.next, keep: { can: state.keep.can, since: null, later: false }, notice });
    $("land").scrollTop = 0; // also where it was pressed at the foot of the start screen
  },
});
globalThis.addEventListener?.("storage", (event) => keeping.elsewhere(event));
globalThis.addEventListener?.("pageshow", () => keeping.shown()); // a page that comes back after a forgetting it missed
function clicked(event) {
  const button = event.target.closest("[data-action]");
  if (!button || AI.some((id) => button.closest?.(`#${id}`)?.id === id)) return; // as fromAssistant(), for presses
  const { action, id } = button.dataset;
  $("isle").classList.remove("on");
  if (action === "open") {
    update(readSample(open(state, id)));
    askCode();
  } else if (action === "commute-again") askCommute(openFlat());
  else if (action === "trial") openTrial();
  else if (action === "remove-row") {
    stopReading(id);
    update(removeRow(state, id));
  } else if (action === "files") $("files")?.click?.();
  else if (action === "stop") {
    stopReading(id);
    update(stopRow(state, id));
  } else if (action === "next-door") update(useNextDoor(state, id));
  else if (action === "same") update(sameFlat(state, id, button.dataset.yes === "1"));
  else if (action === "plan-pick") update(pickPlan(state, id, button.dataset.n === undefined ? null : Number(button.dataset.n)));
  else if (action === "ai-look") {
    // "Let AI look at this picture": the only place a picture leaves the device, and only on this press.
    const look = lookOf(state.rows?.find((row) => row.id === id));
    if (look) {
      update(lookingRow(state, id));
      lookAt(look).then((got) => update(lookedRow(state, id, got)));
    }
  } else if (action === "samples") update(addSamples(state));
  else if (action === "see-flat") see(id);
  // ponytail: no owner's agent offers a tool for a claim yet, so the press says so and nothing goes out
  else if (action === "clear-up") {
    if (state.at !== id) see(id); // on the start page after Search: the card stands on the flat's page
    clearClaim(id, button.dataset.quote, button.dataset.kind);
  }
  else if (action === "ask-offered") askTheOwner(id);
  else if (action === "owner-reply") replyToOwner();
  else if (action === "register-owner") askToSign();
  else if (action === "stop-waiting") stopWaiting();
  else if (action === "register-papers") keepTyping({ ...state, register: { flat: state.at } });
  else if (action === "register-group") askForPapers(id);
  else if (action === "consent-yes" && answerCard) closeCard(true);
  else if (action === "consent-yes" && state.panel === "offer") openLadder("genuine").then(send);
  else if (action === "consent-no" || action === "card-close") { if (answerCard) closeCard(false); say("Nothing was sent."); }
  else if (action === "confirm" && id === "reply") applyReply(true);
  else if (action === "heard" && openFlat()?.replyRead) applyReply(id === "yes");
  else if (action === "row-send" || action === "row-decline") answerRow(id, action === "row-send");
  else if (action === "list") {
    update(open(state, "list"));
    // The button beside the box says "What matters to you": the wishes are what it shows. The tab "All" begins at the top.
    if (id === "wants") rest($("pages").querySelector?.(".wants"));
  }
  else if (action === "add-flat") {
    answers.shut();
    update(openAdd(state));
  }
  else if (action === "add-close") closeForm();
  else if (action === "retry" && state.adding) {
    // An address the page offers goes into the street field; "Try again" sends what was sent.
    const which = state.retry === true ? state.adding : "street";
    const field = $(`add-${which}`);
    if (state.retry !== true) field.value = state.retry;
    else if (!field.value) field.value = lost;
    addFromForm(which);
  }
  else if (action === "want") update({ ...setWeight(state, id, state.wants[id] ? 0 : 1), chose: true });
  // All flats (views/stand.js): nothing is set aside before his press, and each flat can be brought back (BH-370).
  else if (action === "keep") update({ ...state, stays: [...(state.stays ?? []), id] });
  else if (action === "set-aside") update({ ...state, setAside: [...(state.setAside ?? []), ...(id ? [id] : standing(state).canGo.map((g) => g.id))] });
  else if (action === "ask-owner-of") update(openFit(open(state, id)));
  else if (action === "unaside") update({ ...state, setAside: id ? state.setAside.filter((one) => one !== id) : [] });
  else if (action === "compare-now") update({ ...state, compareNow: true });
  else if (action === "decide") {
    const [flat, fact, value] = id.split(" ");
    update(answer(state, flat, { [fact]: value }, "you"));
  } else if (action === "limit-open") update({ ...state, changing: true });
  else if (action === "limit") update({ ...state, changing: false, limit: Number($("rent-limit").value.replace(/\D/g, "")) || undefined });
  else if (action === "choose") update(choose(state, id));
  else if (action === "twin") {
    $("q").value = ""; // the address that is answered for
    update(answerTwin(state, id === "yes"));
  }
  else if (action === "pick-street") {
    if (suggest.pick(Number(id))) consider($("q")?.value ?? "");
  }
  else if (action === "meant") {
    const take = state.meant?.[Number(id)]?.text;
    if (!take) return;
    const field = state.adding && "street"; // in the form the name goes into the form's own field
    add(($(field ? "add-street" : "q").value = take), field);
  }
  else if (action === "retry") {
    if (state.retry !== true) $("q").value = state.retry;
    else if (!$("q").value.trim()) $("q").value = lost;
    add($("q").value);
  }
  else if (action === "home") update(open(state, null)); // the start screen; the flats stay
  else if (action === "restart") {
    leaveAll();
    const next = startOver(state);
    update(state.at === "list" ? open(next, "list") : next); // on All flats its Undo stands there (BH-276)
  }
  else if (keeping.press(action, id)) return;
  else if (action === "picture") {
    update({ ...state, picking: state.at });
    onSheet("#planstep")?.focus?.(); // the button is gone, and the step is what he asked for
  }
  else if (action === "street") update(button.dataset.street ? pickStreet(state, id, button.dataset.street) : turnPlan(state, state.at, id));
  else if (action === "sleep") update(sleepIn(state, state.at, Number(id)));
  else if (action === "remove") update(open(removeFlat(state, id), "list"));
  else if (action === "undo") {
    undos++;
    update(undo(state));
  }
  else if (action === "sky") switchSky();
  else if (action === "answer-shut") {
    answers.shut();
    // The X is gone. By keyboard (no pointer press: detail 0) the box that opened the panel gets the focus. A tap stays
    // on the open tab: focus in the box would raise a phone's keyboard.
    if (event.detail) onSheet(OPEN_TAB)?.focus?.();
    else $("q")?.focus?.(STILL);
  } else if (action === "panel") {
    answers.shut();
    // A second tap on the open tile closes it.
    const shut = questionOf(state.panel) === id;
    update(openPanel({ ...state, picking: null }, shut ? null : id));
    if (!shut) showOpened();
  } else if (action === "offer") {
    answers.shut();
    update(openFit(state));
    showOpened();
  }
  else if (action === "ask") openLadder(id);
  else if (action === "add-listing") askForListing();
  else if (action === "place") update(placeAt(state, state.at, id ?? $("place").value));
  else if (action === "shut") update(openPanel(state, null));
  else if (action === "listen") listen(id);
  else if (action === "through") listenFrom(id);
  else if (action === "wall") update(setWall(state, state.at, id));
  else if (action === "floor") update(setFloor(state, state.at, Number(id)));
  else if (action === "send") { send(); showLine(); }
  else if (action === "decline") { update(onCard(state, { declined: true, said: "Nothing was sent." })); showLine(); }
  else if (action === "register-send") { sendGuide(); showSaid(); }
  else if (action === "register-decline") { update(onAfter(state, { ...state.after, said: "Nothing was sent." })); showSaid(); }
  else if (action === "desk") openDesk(Number(id));
  else if (action === "desk-send") sendDesk();
  else if (action === "desk-decline") update(onDesk(state, { ...state.desk, said: "Nothing was sent." }));
  else if (action === "code" && state.panel !== "ask") { // the fold of the section (BH-319): the card opens with its panel
    const code = $("code").value.trim().toUpperCase();
    if (CARD_CODE.test(code)) openLadder("heating", code);
    else say("A code looks like FW-7K2M. Nothing was sent.");
  } else if (action === "code") typeCode();
  else if (action === "card-send") sendCode();
  else if (action === "card-decline") update(onCard(state, { code: null, said: "Nothing was sent." }));
  else if (action === "adno") typeNumber();
  else if (action === "all") askEveryFlat(id).then(showAnswers);
  else if (action === "all-send") sendAll();
  else if (action === "ask-again") askAssistant(lastAsked);
  else if (action === "all-shut") update(onAll(state, { shut: true }));
  else if (action === "all-decline") {
    const declined = [...state.all.declined, ...(state.all.cards.find((c) => c.domain === id)?.refs ?? [])];
    update(onAll(state, { cards: state.all.cards.filter((c) => c.domain !== id), declined, notes: ["Nothing was sent."] }));
    if (!state.all.cards.length) showAnswers(); // that was the one button under the list: "Nothing was sent." stands at the top
  }
  else if (action === "read") readReply();
  else if (action === "heard-model") {
    askReader(replies);
    showReply();
  }
  else if (action === "heard" || action === "heard-year") {
    update(answerHeard(state, action === "heard" ? id : $("heard-year").value));
    showReply();
  }
  else if (action === "price") update(correct(state, state.at, id, fieldsOf(state.flats.find((f) => f.id === state.at)).price));
  else if (action === "confirm") update(confirm(state, state.at, id));
  else if (action === "dismiss") update(dismiss(state, state.at, id));
  else if (action === "rent-normal") {
    const came = id && state.at !== id; // from the start page after Search
    if (came) see(id);
    const { words, now } = rentVerdict(openFlat()); // without a check the flat's view says the verdict's one sentence
    keepTyping({ ...state, marks: { flat: state.at, result: words ? rentMarks(now.check, state.rents?.[state.at]?.rents ?? null) : null } });
    if (came) reveal(".marks", { block: "center" }); // the answer stands far down the flat's page
  }
  else if (action?.startsWith("rent-")) rentDesk.press(action, $("rent-year"));
}
document.addEventListener("change", (event) => {
  if (fromAssistant(event)) return;
  if (event.target.id === "files") {
    addFiles([...event.target.files]);
    event.target.value = ""; // the same file can be chosen again
    return;
  }
  if (event.target.dataset?.field) takeField(event.target);
});

// The actions of agents (agents/site-actions.js). A question goes the way of the buttons: it shows the consent
// card, and only the visitor's press sends it. With the assistant that card is its dialog: cards() says whom a
// question would go to, and send() asks them after the press.
connect({
  get: () => state,
  update: (next) => {
    const flying = next.flying !== state.flying && next.flying;
    keepTyping(next);
    if (flying) readFlat(flying); // F1 starts by itself for the assistant's add_listing too (BH-310)
  },
  askOne: (id, fact) => (keepTyping(open(state, id)), openLadder(fact)),
  askEvery: (fact) => (keepTyping(open(state, "list")), askEveryFlat(fact)),
  cards: async (fact, id) => (await forAll(fact, {}, flatsAsked(id))).cards,
  send: sendAgreed,
  register: registration,
  desk: askDesk,
  rent: rentDesk,
  read: replies.read,
  get keyed() { return AssistantMount.keyed; },
});
state = onQuestion(keeping.start(state)); // the flats of an earlier visit, before the first picture, open as any flat. Nothing is asked for them
render();
world.start(withSamplePlans(state)); // after the box and the samples are on the screen (BH-001)
offerForget();
mountSheet($, tellSheet);
// After mountSheet's own listeners: a tap on the capsule has raised the sheet by now.
$("capsule")?.addEventListener?.("click", seen);
$("sheet")?.addEventListener?.("transitionend", seen);
/** Back from there with #card=<code>: the sample flat opens with the consent card for that code. Nothing is sent. */
function cardInAddress() {
  const { location, history } = globalThis;
  const code = /^#card=(.*)$/s.exec(location?.hash ?? "")?.[1];
  if (code === undefined || !CARD_CODE.test(code)) return;
  const flat = state.flats.find((f) => f.sample && (f.aside?.ref ?? cardNumber(f)) === TRIAL_REF);
  if (flat) {
    answers.shut();
    update(open(state, flat.id));
    openLadder("heating", code);
  }
  history?.replaceState?.(history.state, "", `${location.pathname}${location.search}`); // a reload opens no old card
}
cardInAddress();
globalThis.addEventListener?.("hashchange", cardInAddress);
AssistantMount.resume(); // last too: the first picture never waits for the runtime
