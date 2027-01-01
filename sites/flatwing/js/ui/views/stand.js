// All flats: the map, what can go and why, the one question that can decide, and up to three side by side (BH-368 to
// BH-372). Every rule is js/compare.js; this only shows what it gives. Pure: (state) -> HTML.
import { compare } from "../../compare.js";
import { coldRent } from "../../decide.js";
import { hardSign, listed } from "../store.js";
import { esc, eur } from "./html.js";
import { cityMap, placeOf } from "./citymap.js";

const FACTS = {
  monthly_eur: ["Monthly cost", (v) => eur(v)], night_db: ["Night noise", (v) => `${v} dB`], sun_h: ["Sun", (v) => `${v} h`], commute_min: ["Way to the centre", (v) => `${v} min`],
  street_robbery: ["Street robbery", String], break_ins: ["Break-ins", String], bike_theft: ["Bike theft", String],
  kitas_500m: ["Kitas", String], school_m: ["School", (v) => `${v} m`], supermarket_m: ["Shop", (v) => `${v} m`],
};
const label = (fact) => FACTS[fact]?.[0] ?? fact.replaceAll("_", " ");
const figure = (fact, spread) => {
  if (!spread) return "not known";
  const say = FACTS[fact]?.[1] ?? String;
  return spread.best === spread.worst ? say(spread.best) : `${say(spread.best)} to ${say(spread.worst)}`;
};

const ASKS = { genuine: (n) => `Is ${n} really on offer?`, heating: (n) => `Is the house in ${n} heated?`, side: (n) => `Which side does the bedroom face in ${n}?`, rent: (n) => `What is the rent in ${n}?` };
const button = (action, words, id = "", look = "pill") => `<button class="${look}" data-action="${action}"${id && ` data-id="${esc(id)}"`}>${words}</button>`;

/** What compare() says of the visitor's flats as they stand: kept flats stay, set aside ones are out. */
export function standing(state) {
  const aside = new Set(state.setAside);
  const flats = listed(state).filter((f) => f.id !== state.waiting && !aside.has(f.id));
  const hard = flats.filter(hardSign).map((f) => f.id);
  const found = compare(flats, { wants: state.chose ? state.wants : undefined, limit: state.limit, hard, compareNow: state.compareNow });
  const kept = new Set(state.stays);
  return { flats, ...found, canGo: found.canGo.filter((g) => !kept.has(g.id)) };
}

/** One pin for each house; flats of one house get one card with the address once. */
function map(flats, ranks) {
  const at = flats.map((f) => ({ id: f.id, name: f.name, rank: ranks.get(f.id), hard: Boolean(hardSign(f)), place: placeOf(f) }));
  const houses = new Map();
  for (const f of flats) if (f.address?.label) houses.set(f.address.label, [...(houses.get(f.address.label) ?? []), f]);
  const line = (f) => `<p><b>${esc(f.name)}</b>: ${[coldRent(f) != null && `${eur(coldRent(f))} cold`, f.size && `${esc(f.size)} m²`, f.floor != null && `floor ${esc(f.floor)}`].filter(Boolean).join(", ")}</p>`;
  const shared = [...houses].filter(([, there]) => there.length > 1).map(([address, there]) => `<div class="house-card"><h4>${there.length} flats at ${esc(address)}</h4>${there.map(line).join("")}</div>`).join("");
  return (at.some((f) => f.place) ? cityMap(at, { width: 340, height: 300 }) : "") + shared;
}

const scam = (f) => `<div class="go-row" data-flat="${esc(f.id)}"><p class="label">Warning signs of a scam</p><b>${esc(f.name)}</b></div>`;

function canGoView({ flats, canGo }) {
  const of = (id) => flats.find((f) => f.id === id);
  const why = ({ id, reason, check, for: speaks }) => {
    if (reason === "let") return `<b>Already let.</b> ${esc(check.site ?? "The owner's card")} said so${check.date ? `, ${esc(check.date)}` : ""}.`;
    if (reason === "limit") return `<b>${eur(check.rent)} cold.</b> Your limit is ${eur(check.limit)}.`;
    const other = of(check.by);
    const rows = check.on.map((fact) => `<tr><th scope="row">${label(fact)}</th><td>${figure(fact, spreadOf(other, fact))}</td><td>${figure(fact, spreadOf(of(id), fact))}</td></tr>`).join("");
    return `<details><summary class="lnk">${esc(other.name)} beats it</summary><table class="hours"><thead><tr><td></td><th scope="col">${esc(other.name)}</th><th scope="col">${esc(of(id).name)}</th></tr></thead><tbody>${rows}</tbody></table><p>${speaks.length ? `For ${esc(of(id).name)}: ${speaks.map((f) => label(f).toLowerCase()).join(", ")}.` : `Nothing speaks for ${esc(of(id).name)} alone.`}</p></details>`;
  };
  const row = (g) => `<div class="go-row" data-flat="${esc(g.id)}"><div><b>${esc(of(g.id).name)}</b><div class="why">${why(g)}</div></div>${button("keep", "Keep", g.id)}</div>`;
  return `<h2>${canGo.length} of your ${flats.length} flats can go</h2><p class="src">Nothing is deleted. You can bring each one back.</p>${canGo.map(row).join("")}<div class="float">${button("set-aside", `Set aside ${canGo.length}`, "", "act")}</div>`;
}
const spreadOf = (flat, fact) => {
  const own = flat.facts[fact], all = own?.range ?? (own?.value == null ? [] : [own.value]);
  return all.length ? { best: Math.min(...all), worst: Math.max(...all) } : null;
};

function decideView({ flats, question }) {
  const flat = flats.find((f) => f.id === question.flat), [fact] = question.asks;
  const options = flat.open.find((q) => q.id === fact)?.options.slice(0, 2) ?? [];
  const word = (id) => id[0].toUpperCase() + id.slice(1);
  return `<div id="decide"><h2>${ASKS[fact]?.(esc(flat.name)) ?? esc(flat.name)}</h2><p class="src">Your answer can take a flat off the list.</p><div class="two">${options.map((o) => button("decide", word(o.id), `${flat.id} ${fact} ${o.id}`)).join("")}</div>${button("compare-now", "Compare now", "", "act")}</div>`;
}

function compareView(state, { flats, ranks, side, shortlist }) {
  const shown = side ?? shortlist;
  if (!shown) return "";
  const out = new Set((shortlist?.left ?? []).map((l) => l.id));
  const columns = ranks.filter((r) => !out.has(r.id)).map((r) => flats.find((f) => f.id === r.id));
  if (columns.length < 2) return "";
  const name = (id) => esc(flats.find((f) => f.id === id).name);
  const rows = shown.rows.map(({ fact, of }) => `<tr><th scope="row">${label(fact)}</th>${columns.map((f) => `<td>${figure(fact, of[f.id])}</td>`).join("")}</tr>`).join("");
  const { first } = shown;
  const says = ({ fact, than }) => `${label(fact).toLowerCase()}, against ${name(than)}`;
  const head = first ? `<h2>See ${name(first.id)} first</h2><p><b>For it:</b> ${says(first.for)}.</p><p><b>Against it:</b> ${first.against ? says(first.against) : "nothing that counts"}.</p>` : "<h2>About the same</h2>";
  const picked = state.chose ? "Your wishes" : "Cost, night noise, sun, way";
  const limit = state.limit == null ? "No rent limit" : `Rent limit ${eur(state.limit)}`;
  const change = state.changing ? `<label class="size" for="rent-limit"><span>Highest cold rent in €</span><input id="rent-limit" inputmode="numeric" value="${state.limit ?? ""}"></label>${button("limit", "Use this limit")}` : button("limit-open", "Change");
  return `<div id="compare">${head}<p class="src">${picked}. ${limit}. </p>${change}<table class="hours"><thead><tr><td></td>${columns.map((f) => `<th scope="col">${esc(f.name)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** { map, first, later }: `first` is what he is asked to do, shown above the ranking; `later` stands under it. */
export function standView(state) {
  const found = standing(state), { flats, canGo, question } = found;
  const ranks = new Map(found.ranks.map((r) => [r.id, r.rank]));
  const all = listed(state).filter((f) => f.id !== state.waiting);
  const warned = flats.filter(hardSign).map(scam).join("");
  const aside = all.filter((f) => state.setAside?.includes(f.id));
  const gone = aside.length ? `<div class="asided"><p>${aside.length} set aside</p>${button("unaside", "Undo")}${aside.map((f) => button("unaside", `Bring back ${esc(f.name)}`, f.id)).join("")}</div>` : "";
  const ask = question && flats.length - warned.length > 0 && found.ranks.length > 3 && !state.compareNow ? decideView(found) : "";
  const body = canGo.length && !state.compareNow ? canGoView(found) : ask || compareView(state, found);
  const urgent = gone || (found.ranks.length > 3);
  // With three flats or fewer the ranking stays at the top: its first rows are seen without a scroll (scripts/check_first.mjs).
  return { map: map(all, ranks), first: urgent ? warned + gone + body : "", later: urgent ? "" : warned + body };
}
