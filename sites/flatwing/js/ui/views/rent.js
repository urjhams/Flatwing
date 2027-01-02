// The rent of one flat beside the official table: the wide tile under the city's tiles, the panel "Is the rent in the
// official range?", and the small result card under an answer of the assistant. (flat, state) -> HTML. Every figure and
// every sentence comes from js/rent_agent.js. The behaviour is in ../../../flows/plan_c.test.mjs.
import { cityOf, districtOf, isDown, LAST_LINE, listedBuilt, listedSays, yearOpen, longDay, middleOf, nearSays, NOT_FOR_LIST, rentVerdict, rowOf, sourceOf, trialLine } from "../../rent_agent.js";
import { MIETSPIEGEL } from "../../../data/baked/mietspiegel2026.js";
import { exceptions } from "../../rent.js";
import { isRentFact, RENT_TITLES } from "../../rent_questions.js";
import { addressOnly } from "../store.js";
import { more } from "./panels/common.js";
import { day, esc as plain, eur, unitIn } from "./html.js";
import { icon } from "./icons.js";
import { askingFigure, askingLine, askingNear } from "../asking.js";
import { whoLine, whoSmall, whoTag } from "./who.js";

/** Escaped, and an amount stays on one line with its €. */
const esc = (text) => plain(text).replace(/(?<=\d) €/g, "&nbsp;€");
const line = (html, look = "") => `<p${look && ` class="${look}"`}>${html}</p>`;
const small = (text) => line(esc(text), "src");
const link = (href, words) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(words)}</a>`;

/** "Source: X" without its first word, where the line says already whose word it is. */
const bareSource = (text) => text.replace(/^Source: /, "");

/** The tile. It says one short state. `data-over` marks a rent above the range where the rent cap can apply (rentVerdict), and nothing else. */
export function rentTile(flat, open) {
  const { state, over } = rentVerdict(flat);
  return `<button class="tile wide${state === "looking it up" ? " wait" : ""}" data-action="panel" data-id="rent"${over ? " data-over" : ""} aria-pressed="${esc(open === "rent")}" aria-label="Rent: ${esc(state)}, against the official range">${icon("range")}<b>${esc(state)}</b><em>Rent, official range</em></button>`;
}

/** The official range as a band, its middle as a lighter band inside it, and the asked rent as a dark mark. */
function band({ range, asked }) {
  const low = range.low.eur_month, high = range.high.eur_month, own = asked.eur_month;
  const from = Math.min(low, own), room = (Math.max(high, own) - from) * 0.06 || 1, all = Math.max(high, own) - from + 2 * room;
  const at = (euros) => `${(((euros - from + room) / all) * 100).toFixed(1)}%`, wide = (a, b) => `${(((b - a) / all) * 100).toFixed(1)}%`;
  const { from: a, to: b } = range.middle;
  return `<div class="rentbar" role="img" aria-label="Official range ${esc(eur(low))} to ${esc(eur(high))}, asked ${esc(eur(own))}"><i style="left:${esc(at(low))};width:${esc(wide(low, high))}"></i><s style="left:${esc(at(a.eur_month))};width:${esc(wide(a.eur_month, b.eur_month))}"></s><u style="left:${esc(at(own))}"></u></div><p class="key"><span class="k1">official range</span><span class="k2">middle</span><span class="k3">asked: ${esc(eur(own))}</span></p>`;
}

/** Three figures of a range in a table, each with its price per m² and its row and page. */
function figures(range, caption) {
  const per = (figure) => `${figure.eur_m2.toFixed(2)} € per m²`;
  const row = (name, euros, under) => `<tr><th scope="row">${name}</th><td>${esc(euros)}<small>${under.map(esc).join("<br>")}</small></td></tr>`;
  const { low, middle, high } = range, same = middle.from.eur_m2 === middle.to.eur_m2;
  const cite = (figure) => `${per(figure)}, ${rowOf(figure)}`;
  return `<table class="hours rents"><caption>${caption}</caption><tbody>${row("Low", eur(low.eur_month), [cite(low)])}${row("Middle", middleOf(middle), same ? [cite(middle.from)] : [cite(middle.from), cite(middle.to)])}${row("High", eur(high.eur_month), [cite(high)])}</tbody></table>`;
}

/** That an answer is only a trial, in the open: the fold below is closed at first. */
const trial = (flat) => (trialLine(flat) ? line(`<b>${esc(trialLine(flat))}</b>`) : "");
const listingOf = (flat) => ({ source: flat.sample ? "the sample listing, invented" : flat.fix?.rent !== undefined || flat.fix?.size !== undefined ? "the listing, corrected by you" : "the listing you pasted", date: "not checked" });
/** The sentence about the listing's year with whose word it is, or "". Where the city's block has no such house, the city's source too. */
function listedLine(flat) {
  const listed = listedBuilt(flat), { ages } = cityOf(flat);
  // The visitor corrects a rent or a size, never this year: it is always the listing's own.
  return listed ? `${line(esc(listedSays(flat)))}${whoLine(listingOf({ ...flat, fix: undefined }))}${ages?.value && !listed.late && (yearOpen(flat) || listed.year > parseInt(ages.date, 10)) ? whoLine({ source: ages.source, date: yearOpen(flat) ? "as of 2015" : `as of ${day(ages.date)}` }) : ""}` : "";
}
/** Why something is unknown, one line each. */
const reasonLines = (words, flat) => words.reasons.map(({ says }) => (says === listedSays(flat) ? listedLine(flat) : line(esc(says)))).join("");

/** What the check used, each with where it is from. */
function used(flat) {
  const { place, ages } = cityOf(flat), got = flat.got ?? {};
  const row = (name, value, from) => line(`${name}: <b>${esc(value)}</b>${whoSmall(from)}`);
  const own = listingOf(flat);
  const listed = listedBuilt(flat), block = ages?.value ? row("Year built", "only the block's houses are known", { source: ages.source, date: `as of 2015. ${ages.value.limit}` }) : "";
  const year = got.built ? row("Year built", got.built.value, got.built) : listed ? row("Year built", `the listing says ${listed.year} (not checked)`, own) + (yearOpen(flat) ? block : "") : block;
  return `<details><summary class="lnk">What the check used</summary>${row("Cold rent and size", `${eur(flat.rent)}, ${flat.size} m²`, own)}${place?.value ? row("Location class", `${place.value.wohnlage}, ${place.value.part === "Ost" ? "former east" : "former west"}`, place) : ""}${year}${["furnished", "exception"].filter((fact) => got[fact]).map((fact) => row(RENT_TITLES[fact][0], RENT_TITLES[fact][1][got[fact].value], got[fact])).join("")}</details>`;
}

/** What the last answer changed, with Undo. */
export const rentNews = (flat) => (flat.rent_news ? `<div class="news" role="status"><p>${esc(flat.rent_news)}</p><button class="lnk" data-action="undo">Undo</button></div>` : "");
/** Under the ladder of a question about the rent: what its answer changed, and the way back. */
export const rentBack = (flat, fact) => (isRentFact(fact) ? `${flat.got?.[fact] ? rentNews(flat) : ""}<button class="lnk" data-action="panel" data-id="rent">Back to the rent check</button>` : "");

const ASKS = { built: "Ask the owner for the year built", furnished: "Ask if it is furnished", exception: "Ask about an exception" };
const askButton = (fact, look) => `<button class="big ${look}" data-action="ask" data-id="${fact}">${ASKS[fact]}</button>`;

const yearField = `<label class="size" for="rent-year"><span>I know the year</span><input id="rent-year" inputmode="numeric" maxlength="4" autocomplete="off"></label><button class="big q" data-action="rent-year">Use this year</button>`;
/** The year built: whom to ask, and the visitor's own word. */
function yearRow(flat, main) {
  // Where the listing names the year, nobody is asked for it, unless the city's block has no such house: then it is still
  // open (BH-318). The field stays, to put a wrong one right.
  return `${listedBuilt(flat) && !yearOpen(flat) ? "" : askButton("built", main ? "a" : "q")}<label class="size" for="rent-year"><span>I know the year<small class="hint">It counts as your own word.</small></span><input id="rent-year" inputmode="numeric" maxlength="4" autocomplete="off"></label><button class="big q" data-action="rent-year">Use this year</button>`;
}

/** GUTHMANN's asking rents: the button, the consent card, the wait, and the answer or that there is none. */
function near(flat, now = {}) {
  const district = districtOf(flat), head = "<h4>Asking rents nearby</h4>";
  if (!district) return "";
  if (now.sending) return `${head}${askingLine(askingNear(flat))}`;
  if (now.rents && !isDown(now.rents)) {
    const [first, ...rest] = nearSays(now.rents, district, flat.size), source = rest.pop();
    if (!source) return `${head}${line(esc(first), "say")}`; // the one sentence why there is none
    return `${head}<div role="status">${line(`<b>${esc(first)}</b>`)}${rest.map((s) => line(esc(s))).join("")}</div>${line(`${whoTag("public")} ${esc(bareSource(source))} ${link(now.rents.link, "guthmann.estate")}`, "src")}`;
  }
  if (now.card) return `${head}<p><b>Ask GUTHMANN, a public source?</b></p><p class="sent out">Sent: only the district of this flat (${esc(district)}).</p>${small("Not the address, not the rent. Your browser asks mcp.guthmann.estate. Source of what comes back: GUTHMANN®.")}
<button class="big a" data-action="rent-near-send">Send it</button><button class="big q" data-action="rent-near-decline">Do not send</button>`;
  const said = now.said ?? (now.rents && nearSays(now.rents)[0]); // why the last try gave nothing
  return `${head}${said ? `<p role="status">${esc(said)}</p>` : ""}<button class="big q" data-action="rent-near">Compare with asking rents nearby (GUTHMANN®, a public source)</button>`;
}

/** near() beside a line that says there is no figure: no html once GUTHMANN has answered. asked: its own words say how that went. */
export const nearAsk = (flat, now) => (now?.rents && !isDown(now.rents) ? {} : { html: near(flat, now), asked: Boolean(now?.sending || now?.rents) });

/** The exceptions in plain words, each with its official links. */
function changes(flat) {
  const got = flat.got ?? {};
  const rows = exceptions().map((one) => `<li>${one.owner_must_say ? '<strong class="must">The owner has to tell you this unasked, before the contract.</strong>' : ""}${esc(one.says)} <small class="src">${one.links.map((href, i) => link(href, i ? new URL(href).host.replace("www.", "") : one.paragraph)).join(", ")}</small></li>`).join("");
  const asks = ["furnished", "exception"].filter((fact) => !got[fact]).map((fact) => askButton(fact, "q")).join("");
  const others = NOT_FOR_LIST.map(({ says, page }) => `<li>${esc(says)} <small class="src">Brochure, page ${page}</small></li>`).join("");
  return `<h4>What can change this</h4><details><summary class="lnk">Exceptions to the 10 percent rule</summary><ul class="plain">${rows}</ul></details><details><summary class="lnk">Flats the table is not for</summary><ul class="plain">${others}</ul></details>${asks}`;
}

const HELP = (help) => line(`${link(help.link, "Mietpreisprüfstelle")}: the city checks your rent with you, free of charge.`);
const END = `<p class="last"><b>${LAST_LINE}</b></p>`;

// Short: the verdict, one bar, why it is open, and the year only where it is missing (BH-366, BH-367).
function result(flat, words, now, extra) {
  const { check } = words, { rule } = check.ten_percent;
  const open = check.missing.some((m) => m.what === "built");
  const official = `${whoTag("page")} ${esc(bareSource(words.source))} In force since ${link(MIETSPIEGEL.in_force_source, longDay(MIETSPIEGEL.in_force))}. ${link(MIETSPIEGEL.sources[0], "Brochure (PDF)")}`;
  const off = words.named.some((one) => one.off);
  // A sample that names its year is not asked for it in sight: the field waits in the fold.
  const ask = open && !(flat.sample && /\bErbaut: (?:18|19|20)\d\d/.test(flat.text));
  // Why it is open stays in sight, except the long sentence about a year nobody has named.
  const why = open && !listedBuilt(flat) ? "" : reasonLines(words, flat);
  const year = open || listedBuilt(flat) ? yearRow(flat, !now?.card) : "";
  // A named exception, and with a new house the table's notes, are never only in a folded row (BH-057).
  const named = words.named.map((one) => `<div class="general"><p>${esc(one.words)}</p>${line(link(one.links[0], one.paragraph), "src")}</div>`).join("");
  const short = `${words.fresh && line(`<b>${esc(words.fresh)}</b>`, "say")}${line(`<b>${esc(words.standing)}</b>`, "say")}${rentNews(flat)}${trial(flat)}${band(check)}${named}${why}${ask ? yearField : ""}`;
  return `${short}${more(`${why ? "" : reasonLines(words, flat)}${ask ? year.replace(yearField, "") : year}
${figures(check.range, "Official range, cold, a month")}${line(esc(words.middle))}${line(official, "src")}${words.fresh ? "" : `${figures(check.ten_percent, `What the 10 percent rule would allow${off ? ", without that exception" : ""}`)}${line(esc(words.above))}${small("Every value inside the range can be the comparison rent, so this is a range too (brochure, page 9).")}`}${words.fresh ? "" : line(`${esc(rule.says)} ${link(rule.link, rule.paragraph)}, ${link(rule.regulation.link, `Berlin's regulation of ${longDay(rule.regulation.date)}`)}`, "src")}
${words.notes.map(small).join("")}${used(flat)}${extra}`)}`;
}

/** Why there is no result, and the one thing to do. */
function none(flat, state, says) {
  const say = line(`<b>${esc(says)}</b>`, "say");
  if (state.kind === "missing") {
    if (addressOnly(flat)) return `${say}<button class="big a" data-action="add-listing">Add the listing text</button>`;
    const field = (name, label) => (state.missing.includes(name) ? `<label class="size"><span>${label}</span>${unitIn(label, `<input data-field="${name === "size" ? "size" : "rent"}" inputmode="decimal">`)}</label>` : "");
    return say + field("size", "Size in m²") + field("cold rent", "Cold rent in €");
  }
  if (state.kind === "address") return say;
  if (state.kind !== "out" && state.kind !== "late") return askingLine(askingFigure("rent"));
  const listed = listedLine(flat);
  return `${say}${rentNews(flat)}${trial(flat)}${listed && listed + yearRow(flat, true)}${(state.check?.out_of_scope ?? [{ page: 7 }]).map(({ page }) => line(`${whoTag("table")} ${esc(sourceOf())}, brochure, page ${page}. ${link(MIETSPIEGEL.sources[0], "Brochure (PDF)")}`, "src")).slice(0, 1).join("")}${used(flat)}`;
}

/** The panel, or "" while another one is open. */
export function rentPanel(state, flat) {
  if (state.panel !== "rent") return "";
  const { now, words, none: says } = rentVerdict(flat), asked = state.rents?.[flat.id];
  const nearby = near(flat, asked), live = asked && (asked.sending || asked.card || asked.rents || asked.said); // what he asked for stays in sight
  const body = words ? `${result(flat, words, asked, `${live ? "" : nearby}${changes(flat)}${HELP(words.check.help)}${END}`)}${live ? nearby : ""}` : `${none(flat, now, says)}${now.check ? HELP(now.check.help) : ""}${END}`;
  return `<div class="pan rent"><header>${icon("range")}<b>Is the rent in the official range?</b><button class="x" data-action="open" data-id="${esc(flat.id)}" aria-label="Close">${icon("no")}</button></header>${body}</div>`;
}

/** The code's own result under an answer of the agent: the same figures as in the panel. `says` only where there is no result. */
export function rentCard(flat, asked) {
  const { kind, words, none: says } = rentVerdict(flat);
  const head = `<span class="lab">Rent check of ${esc(flat.name)}, worked out by this page</span>`;
  const rents = asked?.rents ? nearSays(asked.rents, districtOf(flat), flat.size).map((s) => (s.startsWith("Source: ") ? line(`${whoTag("public")} ${esc(bareSource(s))}`, "src") : line(esc(s)))).join("") : "";
  // What an owner, a site or the visitor said, and the check counts with, stands with its own source.
  const answers = Object.entries(flat.got ?? {}).filter(([fact]) => isRentFact(fact)).map(([fact, got]) => line(`${RENT_TITLES[fact][0]} <b>${esc(RENT_TITLES[fact][1]?.[got.value] ?? got.value)}</b>${whoSmall(got)}`)).join("");
  const news = flat.rent_news ? line(esc(flat.rent_news)) : "";
  if (!words) return `${head}${line(`<b>${esc(says)}</b>`)}${kind === "out" || kind === "late" ? listedLine(flat) : ""}${trial(flat)}${answers}${rents}${whoLine({ source: "page" }, "this sentence, from what is known about the flat.")}${small(LAST_LINE)}`;
  return `${head}${line(`<b>${esc(words.standing)}</b>`)}${band(words.check)}${line(esc(words.range))}${news}${trial(flat)}${reasonLines(words, flat)}${words.fresh ? "" : line(`${esc(words.rule)} ${esc(words.above)}`)}${words.named.map((one) => line(esc(one.words))).join("")}${line(`${whoTag("page")} ${esc(bareSource(words.source))}`, "src")}${answers}${rents}${small(LAST_LINE)}`;
}
