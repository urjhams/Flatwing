// The city map of All flats, the picture only: the points the city map data has, and one pin per house (D-044, D-043).
// Pure: no page and no network. A pin is a button with the page's "open" action: data-id is the best-ranked flat of
// the house, data-ids are all of them, so a tap says which flat or which house was chosen.
// The behaviour is in ../../../flows/citymap.test.mjs.
import { HOMES } from "../../world/houses.js";
import { PLACES } from "../sample_places.js";
import { esc } from "./html.js";

/** Where a flat's house is, metres in EPSG:25833: known for a sample, the address register's for an added flat. */
export const placeOf = (flat) => HOMES[flat.id]?.km.map((km) => Math.round(km * 1000)) ?? flat.address?.at ?? null;

const PIN = 44, LINE = 18, CHAR = 8.2, CHIP = 14; // px: a pin, a line of 14 px text, a letter of it (on average), a label's padding
const SPARE = 4, BROKEN = 32; // px: kept free in a line; lost in a line that ends inside a word (the syllable moved on, the hyphen)
const LEAST = 9000; // metres the picture shows at least, so that one flat is still seen in its city

// The centre every flat is measured against ("Way to the centre"): where the three sample trips end, Alexanderplatz.
// Their stops are a few platforms apart, so the middle of them.
const CENTRE = [0, 1].map((axis) => Object.entries(PLACES)
  .reduce((sum, [id, { trip }]) => sum + HOMES[id].km[axis] * 1000 + trip.legs.at(-1)[2].at(-1)[2 + axis], 0) / Object.keys(PLACES).length);

const rankOf = (flat) => (flat.hard ? Infinity : flat.rank ?? Infinity);
const byRank = (a, b) => a.hard - b.hard || (rankOf(a) === rankOf(b) ? 0 : rankOf(a) - rankOf(b)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
const short = (flat) => flat.name.split(",")[0];

/** Flats within a metre of each other are in one house. In rank order, so each house is named by its best flat. */
function houses(flats) {
  const all = [];
  for (const flat of [...flats].sort(byRank)) {
    if (!flat.place) continue;
    const house = all.find(({ place }) => Math.hypot(place[0] - flat.place[0], place[1] - flat.place[1]) <= 1);
    if (house) house.flats.push(flat);
    else all.push({ place: flat.place, flats: [flat] });
  }
  return all;
}

/**
 * The part of the free area for the pins: its bottom strip is for the credit and the flats that are on no map. The
 * strip is as tall as its text; the flats are named while that takes a third of the free height at most, else counted.
 */
function parts(flats, { width, height, free = { x: 0, y: 0, w: width, h: height } }) {
  const off = flats.filter((f) => !f.place);
  // The strip's text has 8 px at each side, a label's has CHIP + SPARE: the same wrapping, at this width.
  const tall = (text) => sizeOf(text, free.w - 16 + CHIP + SPARE).h - 4;
  const heightOf = (note) => 8 + tall("© OpenStreetMap contributors. Shops: 24 December 2026. Bars: 25 December 2026.") + (note ? tall(note) : 0);
  let note = off.length ? `Not on the map: ${off.map((f) => f.name).join("; ")}` : "";
  if (heightOf(note) > free.h / 3 && off.length) note = off.length === 1 ? "1 flat is not on the map" : `${off.length} flats are not on the map`;
  const strip = heightOf(note);
  return { note, strip, free, area: { x: free.x, y: free.y, w: free.w, h: free.h - strip } };
}

/** North up, east right, one scale: every house and the centre inside the area, with room for a pin and label. */
function projection(all, area) {
  const span = (axis) => {
    const values = [CENTRE, ...all.map((h) => h.place)].map((place) => place[axis]);
    return [(Math.min(...values) + Math.max(...values)) / 2, Math.max(...values) - Math.min(...values)];
  };
  const [[east, wide], [north, high]] = [span(0), span(1)];
  const side = Math.min(48, area.w * 0.14), top = Math.min(32, area.h * 0.12), bottom = Math.min(56, area.h * 0.22);
  const scale = Math.min((area.w - 2 * side) / Math.max(wide, LEAST), (area.h - top - bottom) / Math.max(high, LEAST));
  const x = area.x + area.w / 2, y = area.y + top + (area.h - top - bottom) / 2;
  return ([e, n]) => [x + (e - east) * scale, y - (n - north) * scale];
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (box, area) => box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h;

/** The free square nearest to the house, at least `gap` px from what is there, for which `fits` says yes. */
function pinAt(x, y, taken, area, gap, fits = () => true, most = area.w + area.h) {
  const clamp = (v, from, size) => Math.min(Math.max(v - PIN / 2, from), from + size - PIN);
  for (let r = 0; r <= most; r += 6) {
    const turns = r ? Math.max(8, Math.round(r / 2)) : 1;
    for (let i = 0; i < turns; i++) {
      const angle = Math.PI / 2 + (2 * Math.PI * i) / turns;
      const pin = { x: clamp(x + r * Math.cos(angle), area.x, area.w), y: clamp(y + r * Math.sin(angle), area.y, area.h), w: PIN, h: PIN };
      const room = { x: pin.x - gap, y: pin.y - gap, w: PIN + 2 * gap, h: PIN + 2 * gap };
      if (!taken.some((other) => overlaps(room, other)) && fits(pin)) return pin;
    }
  }
  return null;
}

// No narrower than a letter of 14 px semibold is drawn, so a box is never smaller than its text.
const widthOf = (text) => [...text].reduce((sum, c) => sum + (/[ .,;:'!|ijlI]/.test(c) ? 5 : /[frt()/-]/.test(c) ? 6.5
  : /[mwMW@%]/.test(c) ? 13 : /[A-ZÄÖÜ]/.test(c) ? 10.5 : /[ -ÿ]/.test(c) ? 9 : 15), 0);

/**
 * The box a text needs when it wraps at this width. The browser hyphenates a word that is longer than a line, at a
 * place not known here: each of its lines is counted as partly lost, and what follows it starts a new line.
 */
function sizeOf(text, width) {
  const most = width - CHIP - SPARE;
  let lines = 1, used = 0, longest = 0, unbroken = true;
  for (const word of text.split(/(?<=[ -])/)) {
    const whole = widthOf(word.trimEnd());
    if (used && used + whole > most) [lines, used] = [lines + 1, 0];
    if (whole > most) [lines, used, longest, unbroken] = [lines + Math.ceil(whole / (most - BROKEN)) - 1, most, most, false];
    else {
      longest = Math.max(longest, used + whole);
      used += widthOf(word);
    }
  }
  return { w: Math.ceil(longest) + CHIP, h: lines * LINE + 4, whole: unbroken };
}

const measured = new Map();
/** The boxes a label can have: those that break no word first, among them the one with fewest lines. */
function sizesOf(text) {
  let sizes = measured.get(text);
  if (!sizes) measured.set(text, sizes = [144, 200, 104].map((width) => sizeOf(text, width)).sort((a, b) => b.whole - a.whole || a.h - b.h));
  return sizes;
}

/** Whether the straight line from one point to the other runs through the box. */
function crosses([x1, y1], [x2, y2], b) {
  let from = 0, to = 1;
  for (const [p, q] of [[x1 - x2, x1 - b.x], [x2 - x1, b.x + b.w - x1], [y1 - y2, y1 - b.y], [y2 - y1, b.y + b.h - y1]]) {
    if (!p) { if (q <= 0) return false; }
    else if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
  }
  return from < to;
}

/**
 * A place for the text right beside its pin that covers nothing, or null. Words stay whole while a box lets them, and
 * among such places one that no lead line runs through is taken.
 */
function labelAt(text, pin, taken, area, leads = []) {
  for (const unbroken of [true, false]) {
    let crossed = null;
    for (const { w, h, whole } of sizesOf(text)) {
      if (whole !== unbroken) continue;
      const centre = pin.x + (PIN - w) / 2, middle = pin.y + (PIN - h) / 2;
      const left = pin.x - w - 2, right = pin.x + PIN + 2, above = pin.y - h - 2, below = pin.y + PIN + 2;
      for (const [x, y] of [[centre, below], [right, middle], [left, middle], [centre, above]]) {
        const box = { x, y, w, h, text, whole };
        if (!inside(box, area) || taken.some((other) => overlaps(box, other))) continue;
        if (!leads.some(([house, end]) => crosses(house, end, box))) return box;
        crossed ??= box;
      }
    }
    if (crossed) return crossed;
  }
  return null;
}

/** The lead line of a pin moved off its house, from the house to its middle; else null. */
function leadOf([x, y], pin) {
  const end = [pin.x + PIN / 2, pin.y + PIN / 2];
  return Math.hypot(end[0] - x, end[1] - y) > PIN / 2 ? [[x, y], end] : null;
}

const houseDot = ([x, y]) => ({ x: x - 4, y: y - 4, w: 8, h: 8 });

/**
 * A flat with neither a rank nor a sign has nothing but its name, so with `first` its pin and name are placed first,
 * together; where a pin finds no free spot, it is `crowded`. Then the other pins, then their labels: the name where it
 * covers nothing, else the rank or the count inside the pin, or nothing but the dot: a name is never written inside a
 * pin. The dots on the other houses stay uncovered while there is room, and no lead line runs through a pin or a label
 * where another spot near the house allows it; `covered` counts the dots that could not be kept free.
 */
function arrange(all, at, area, gap, kept, first) {
  const pins = [], labels = [], taken = [];
  let crowded = false;
  const points = all.map((house) => at(house.place)), dots = points.map(houseDot);
  const off = (pin) => !kept.some((other) => overlaps(pin, other));
  const bare = ({ flats }) => flats.length === 1 && !flats[0].hard && flats[0].rank == null;
  const others = (i) => dots.filter((_, j) => j !== i);
  const leads = () => pins.map((pin, i) => pin && leadOf(points[i], pin)).filter(Boolean);
  const put = (i, fits) => {
    const [x, y] = points[i], foreign = others(i);
    const open = (pin) => off(pin) && !foreign.some((dot) => overlaps(pin, dot));
    const straight = (pin) => {
      const lead = leadOf(points[i], pin);
      return !lead || ![...taken, ...kept].some((other) => crosses(...lead, other));
    };
    const find = (space, wanted, most) => pinAt(x, y, taken, area, space, (pin) => wanted.every((one) => one(pin)), most);
    // Near the house first for a straight line; a name, then the line, then the other houses' dots give way, in turn.
    pins[i] = (fits && (find(gap, [open, straight, fits], 150) ?? find(0, [open, straight, fits], 150)
      ?? find(gap, [open, fits]) ?? find(0, [open, fits])))
      ?? find(gap, [open, straight], 150) ?? find(0, [open, straight], 150) ?? find(gap, [open]) ?? find(0, [open])
      ?? find(gap, [off]) ?? find(0, [off]);
    if (!pins[i]) [crowded, pins[i]] = [true, { x: x - PIN / 2, y: y - PIN / 2, w: PIN, h: PIN }];
    taken.push(pins[i]);
  };
  let named = 0;
  const name = (i) => {
    const { flats } = all[i], [first] = flats, count = flats.length > 1 ? `${flats.length} flats` : "";
    const own = leadOf(points[i], pins[i]) ? [dots[i]] : [];
    const lines = pins.map((pin, j) => pin && j !== i && leadOf(points[j], pin)).filter(Boolean);
    const label = labelAt(count ? `${short(first)}, ${count}` : short(first), pins[i], [...taken, ...kept, ...others(i), ...own], area, lines);
    if (label) named++;
    labels[i] = label ?? { ...pins[i], text: count || (first.hard ? "" : String(first.rank ?? "")) };
    taken.push(labels[i]);
  };
  const order = [...all.keys()];
  const early = order.filter((i) => first && bare(all[i]));
  for (const i of early) {
    put(i, (pin) => labelAt(short(all[i].flats[0]), pin, [...taken, ...kept, ...others(i), pin], area, leads()));
    name(i);
  }
  const rest = order.filter((i) => !early.includes(i));
  for (const i of rest) put(i);
  for (const i of rest) name(i);
  const covered = order.filter((i) => leadOf(points[i], pins[i])
    && [...pins.filter((_, j) => j !== i), ...labels].some((box) => overlaps(dots[i], box))).length;
  return { pins, labels, named, crowded, covered };
}

/** The places the centre's mark can take: the dot on the centre, the name on a side or at a corner of it. */
function marks(at, area) {
  const [x, y] = at(CENTRE), dot = { x: x - 4, y: y - 4, w: 8, h: 8 };
  return [144, 104].flatMap((width) => {
    const { w, h } = sizeOf("Alexanderplatz", width);
    return [[x + 6, y - h / 2], [x - 6 - w, y - h / 2], [x - w / 2, y + 6], [x - w / 2, y - 6 - h],
      [x + 4, y + 4], [x - 4 - w, y + 4], [x + 4, y - 4 - h], [x - 4 - w, y - 4 - h]]
      .map(([left, top]) => ({ dot, name: { x: left, y: top, w, h } }));
  }).filter(({ name }) => inside(dot, area) && inside(name, area));
}

const free = ({ dot, name }, taken) => !taken.some((other) => overlaps(dot, other) || overlaps(name, other));

/**
 * Pins further apart leave more room for names, as long as none is moved far from its house. Where a name placed early
 * leaves no spot for a later pin, the names give way: a free spot for every pin counts for more than any name.
 */
function arranged(all, at, area, kept = []) {
  const near = ({ pins }) => pins.every((pin, i) => {
    const [x, y] = at(all[i].place);
    return Math.hypot(pin.x + PIN / 2 - x, pin.y + PIN / 2 - y) <= 150;
  });
  let best;
  for (const gap of [48, 24, 4]) {
    let tried = arrange(all, at, area, gap, kept, true);
    if (tried.crowded) {
      const dots = arrange(all, at, area, gap, kept, false);
      if (!dots.crowded) tried = dots;
    }
    const better = !best || (best.crowded !== tried.crowded ? best.crowded
      : best.covered !== tried.covered ? tried.covered < best.covered : tried.named > best.named);
    if ((near(tried) || gap === 4) && better) best = tried;
    if (best?.named === all.length && !best.crowded && !best.covered) break;
  }
  return { ...best, near: near(best) };
}

/**
 * The arrangement and the centre's mark, or null. Where the flats as arranged leave no place for the mark, they are
 * arranged again around one, and the one that keeps most names wins. A house on the centre itself stays where it is:
 * then there is no mark.
 */
function marked(all, at, area) {
  const houses = all.map((house) => houseDot(at(house.place)));
  const spots = marks(at, area).filter((spot) => free(spot, houses));
  const plain = arranged(all, at, area);
  const there = spots.find((spot) => free(spot, [...plain.pins, ...plain.labels]));
  if (there) return { ...plain, centre: there };
  let best;
  for (const spot of spots) {
    const tried = arranged(all, at, area, [spot.dot, spot.name]);
    const boxes = tried.pins.map((pin, i) => [pin, tried.labels[i]]);
    const clean = boxes.every((mine, i) => mine.every((one) => free(spot, [one])
      && boxes.slice(i + 1).every((others) => !others.some((other) => overlaps(one, other)))));
    if (tried.near && clean && tried.covered <= plain.covered && !(best?.named >= tried.named)) best = { ...tried, centre: spot };
    if (best?.named === plain.named) break;
  }
  return best ?? { ...plain, centre: null };
}

function search(flats, options) {
  const { area, ...rest } = parts(flats, options);
  const all = houses(flats), at = projection(all, area);
  const best = marked(all, at, area);
  const layout = all.map((house, i) => {
    const [x, y] = at(house.place);
    return { ids: house.flats.map((f) => f.id), x, y, pin: best.pins[i], label: best.labels[i] };
  });
  return { ...rest, area, all, at, layout, centre: best.centre, named: best.named };
}

// Choosing a flat draws the map again with the same flats in the same picture: that is not searched a second time.
const laid = new Map();
function place(flats, options) {
  const { width, height, free } = options;
  const key = JSON.stringify([width, height, free, flats.map((f) => [f.id, f.name, f.rank, f.hard, f.place])]);
  let found = laid.get(key);
  if (!found) {
    laid.set(key, found = search(flats, options));
    if (laid.size > 8) laid.delete(laid.keys().next().value);
  }
  return found;
}

/** Where each house, its pin and its label are, in picture px, in rank order. */
export const pinLayout = (flats, options) => place(flats, options).layout;

const px = (n) => Math.round(n * 10) / 10;
const box = ({ x, y, w, h }) => `left:${px(x)}px;top:${px(y)}px;width:${px(w)}px${h ? `;height:${px(h)}px` : ""}`;
const date = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const spoken = (flat) => (flat.hard ? `Warning signs of a scam, ${flat.name}, not ranked` : `${flat.name}, ${flat.rank == null ? "not ranked" : `rank ${flat.rank}`}`);
const SIGN = `<svg class="sign" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 1.5 17 16H1z"/><path class="mark" d="M9 7v4M9 13.6v.1"/></svg>`;

function button({ flats }, { ids, pin, label }, selected) {
  const [first] = flats, sel = ids.includes(selected), inPin = label.x === pin.x && label.y === pin.y;
  const classes = ["pin", first.hard ? "scam" : first.rank === 1 ? "first" : "", sel ? "sel" : ""].filter(Boolean).join(" ");
  const number = inPin || first.hard || first.rank == null ? "" : first.rank;
  const name = flats.length > 1 ? `${flats.length} flats: ${flats.map(spoken).join("; ")}` : spoken(first);
  return `<button class="${classes}" data-action="open" data-id="${esc(first.id)}" data-ids="${esc(ids.join(" "))}" aria-label="${esc(name)}" aria-pressed="${sel}" style="${box(pin)}">`
    + `<span class="dot">${number}</span>`
    + `<span class="lbl${inPin ? ` inpin${/^\d+$/.test(label.text) ? " rank" : ""}` : label.whole ? " whole" : ""}" lang="de" style="${box({ x: label.x - pin.x, y: label.y - pin.y, w: label.w })}">${esc(label.text)}</span>`
    + `${flats.some((f) => f.hard) ? SIGN : ""}</button>`;
}

/** The points of the baked city data inside the picture, as dots: where they are dense, the city is built. */
function dots(ground, at, width, height) {
  const points = [...(ground?.shops.shops ?? []), ...(ground?.night.bars ?? [])];
  return points.map((point) => at([point.at(-2), point.at(-1)]))
    .filter(([x, y]) => x > -8 && y > -8 && x < width + 8 && y < height + 8)
    .map(([x, y]) => `M${Math.round(x)} ${Math.round(y)}h0`).join("");
}

/** The map as markup. `free` is the part no sheet covers; the ground is drawn behind the sheet too. */
export function cityMap(flats, options) {
  const { width, height, selected, ground } = options;
  const { area, all, at, layout, note, strip, free, centre } = place(flats, options);
  const mark = centre ? `<div class="centre" aria-hidden="true"><i style="${box(centre.dot)}"></i><span style="${box(centre.name)}">Alexanderplatz</span></div>` : "";
  const drawn = dots(ground, at, width, height);
  const leads = layout.filter(({ x, y, pin }) => Math.hypot(pin.x + PIN / 2 - x, pin.y + PIN / 2 - y) > PIN / 2)
    .map(({ x, y, pin }) => `<path class="lead" d="M${px(x)} ${px(y)}L${px(pin.x + PIN / 2)} ${px(pin.y + PIN / 2)}"/><circle class="house" cx="${px(x)}" cy="${px(y)}" r="3.5"/>`).join("");
  const credit = ground ? `<p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>. Shops: ${date(ground.shops.date)}. Bars: ${date(ground.night.date)}.</p>` : "";
  const missing = note ? `<p>${esc(note)}</p>` : "";
  return `<div class="citymap" style="width:${width}px;height:${height}px">`
    + `<svg class="ground" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><path class="built" d="${drawn}"/><path class="points" d="${drawn}"/>${leads}</svg>`
    + mark
    + all.map((house, i) => button(house, layout[i], selected)).join("")
    + `<div class="about" style="${box({ x: free.x, y: free.y + free.h - strip, w: free.w, h: strip })}">${missing}${credit}</div></div>`;
}
