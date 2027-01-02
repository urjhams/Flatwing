// What was added to the box on the start page, one row each, until Search (BH-266, BH-270, BH-271). Pure, as store.js.
import { addText, createState, open, routeOf } from "./store.js";
import { parseAddress } from "../berlin.js";
import { readLink } from "../read_input.js";
import { directory as checked } from "../directory.js";

export const LINK = /^(?:https?:\/\/|www\.)\S+/i;
const key = (text) => text.trim().replace(/\s+/g, " ");

const push = (state, row) => {
  const n = state.nextRow ?? 1;
  return { ...state, nextRow: n + 1, rows: [...(state.rows ?? []), { id: `row-${n}`, ...row }] };
};

/** What one line says about a pasted text, and whether Search can open it. Read as today, on an empty page. */
function read(text, lines) {
  const link = readLink(text, lines); // the whole text only: a listing that holds or starts with a link is a listing (BH-040, BH-270)
  if (link?.kind === "owner") return { line: "This owner has an agent. I can ask it.", opens: true, owner: link.line, ref: link.ref };
  if (link?.kind === "portal") return { line: link.sentence, opens: false };
  const dry = addText(createState(), text);
  const flat = dry.flats.find((f) => !f.sample);
  if (!flat) return { line: dry.notice, opens: false };
  const line = flat.query ? `Address read: ${flat.query}` : flat.text ? dry.notice ?? "Listing text read, no street and house number." : "Map point read.";
  return { line, opens: true, bare: Boolean(flat.query && !flat.text) };
}

/** One more row. The same text twice is one row; a typed question goes to `ask` and makes none. */
export function putInBox(state, text, { ask, directory = checked.lines } = {}) {
  const words = text.trim();
  if (!words || state.rows?.some((r) => r.text !== undefined && key(r.text) === key(words))) return state;
  if (!LINK.test(words)) {
    const route = routeOf(state, words, null);
    if (route === "assistant" || route === "page") {
      ask?.(words);
      return state;
    }
  }
  const { bare, ...said } = read(words, directory);
  // A typed address answers the one file row that asks for it (BH-254). With none, or several, it is its own row.
  const [asking, more] = bare ? (state.rows ?? []).filter(needsAddress) : [];
  if (asking && !more) return asked(change(state, asking.id, (row) => told({ ...row, address: words, streets: [] })));
  return asked(push(state, { text: words, label: words.split("\n")[0], ...said }));
}

const NO_PICTURE = "No floor plan picture found. A plan drawn as lines cannot be read: add a screenshot of the plan.";
const NO_PLAN = "No floor plan in this file."; // it has pictures, and none looks like one
// The `why` of read_file.js in words. Any other code of a reader counts only when nothing at all was read.
const WHY = { password: "This PDF has a password. Add a copy without one.", "pictures cannot be read yet": "Pictures cannot be read yet.", "not a PDF": "This is not a PDF.", "too large": "This file is too large.", "took too long": "Reading took too long.", "could not be read": "This file could not be read." };

const NO_WALLS = "I can see the picture, but not its walls.";

/** What one line says about a file that was read (BH-267, BH-254, BH-383). */
function lineOf({ facts, unsure, streets, address, plan, pictures, why, read, elsewhere, kept, two, noPlan, who, quotes = {}, looking, ai }) {
  if (elsewhere) return `This flat is in ${elsewhere.town}. I only know Berlin.`;
  const asks = pictures?.length > 0 && !plan;
  const nothing = !Object.keys(facts).length && !Object.keys(unsure).length && !streets.length && !address;
  // A picture that opened is never "could not be read": what is missing is its walls.
  const opened = (plan || asks) && (!WHY[why] || why === "could not be read");
  const said = [opened ? (why && asks ? NO_WALLS : "") : WHY[why] ?? (why && nothing ? WHY["could not be read"] : "")];
  for (const [name, values] of Object.entries(unsure)) said.push(`${name[0].toUpperCase()}${name.slice(1)} not sure: ${values.join(" or ")}${name === "size" ? " m²" : ""}.`);
  // What only the AI model read stands with the words it read it from (js/listing/read/second_reader.js).
  for (const [name, quote] of Object.entries(quotes)) if (facts[name] !== undefined) said.push(`${WORDS[name][0]}: ${figure(facts[name])}${WORDS[name][1]}, read by the AI model from "${quote}".`);
  if (address && plan) said.push("Address and floor plan found");
  else {
    if (address) said.push("Address found.");
    else if (streets.length) said.push(plan ? "Floor plan found. Which address is it?" : "Which address is it?");
    else said.push("I could not read an address. Add it in the box.");
    // A picture or a scan on which nothing sure was read: `read`: the file is a PDF with a text layer.
    if (nothing && !why && !read && (plan || asks)) said.push("The floor plan needs a look.");
    else if (plan && !address && !streets.length) said.push("Floor plan found.");
    if (asks) said.push(pictures.length > 1 ? "Which picture is the floor plan?" : "Is this the floor plan?");
    else if (!plan && !why) said.push(noPlan === true ? NO_PLAN : NO_PICTURE);
  }
  // A picture he picked is one whose walls were not found.
  if (kept && plan) said.push("I keep this plan as a picture. I cannot build it in 3D.");
  return [...said, ...(two ?? []), who, looking ? LOOKING : ai].filter(Boolean).join(" ");
}

// ---- "Let AI look at this picture": asked only on a tap (part E of the additions of 1 January 2027) ----
const LOOKING = "The AI model is looking.";
/** What the AI model may be asked about this row, { ask, pictures }, or null: which of its several pictures is a floor
 *  plan ("plan"), or the table of a sales sheet that was not read ("table"). One picture alone he answers himself. */
export const lookOf = (row) => (!row?.facts || row.elsewhere || row.looking ? null
  : !row.plan && row.pictures?.length ? (row.looked || row.pictures.length < 2 ? null : { ask: "plan", pictures: row.pictures })
  : row.plan && row.sheet ? { ask: "table", pictures: [row.sheet] } : null);
/** After the tap: the row says what is happening. */
export const lookingRow = (state, rowId) => change(state, rowId, (row) => told({ ...row, looking: true }));
/** What came back (read_send.js lookAt). A failure leaves the row as it was and says why. Of the model's words only
 *  this is used: which pictures to offer as the plan, and names with printed areas. */
export const lookedRow = (state, rowId, { failed, yes, rooms }) => asked(change(state, rowId, ({ looking, ...row }) => {
  if (failed) return told({ ...row, ai: failed });
  if (rooms) return told({ ...row, sheet: undefined, aiRooms: rooms.length ? rooms : undefined, ai: rooms.length ? `Printed on the sheet, read by the AI model: ${rooms.map((r) => `${r.name} ${r.area} m²`).join(", ")}.` : "The AI model read no table of rooms on this picture." });
  if (!row.pictures?.length || row.plan) return told(row); // he chose meanwhile
  const many = row.pictures.length > 1;
  if (!yes.length) return told({ ...row, looked: true, ai: `The AI model sees no floor plan in ${many ? "these pictures" : "this picture"}.` });
  return told({ ...row, looked: true, pictures: yes.map((n) => row.pictures[n]), ai: yes.length > 1 ? "The AI model says these can be the floor plan." : `The AI model says this ${many ? "picture " : ""}is a floor plan.` });
}));

// The facts of a file as the lines of a short listing, so that Search reads them as it reads a pasted one. The file's
// own words are never in it (BH-255).
const LINES = { rent: "Kaltmiete: # €", warm: "Warmmiete: # €", service: "Nebenkosten: # €", heat: "Heizkosten: # €", parking: "Stellplatz: # €", size: "Wohnfläche: # m²", rooms: "Zimmer: #", year: "Baujahr: #" };
function listingOf(address, facts) {
  const lines = Object.entries(LINES).filter(([name]) => facts[name] !== undefined).map(([name, line]) => line.replace("#", String(facts[name]).replace(".", ",")));
  if (facts.floor !== undefined) lines.push(`Etage: ${facts.floor || "EG"}${facts.floors ? ` von ${facts.floors}` : ""}`);
  if (facts.heatingIn === "inside") lines.push("Heizkosten: in den Nebenkosten enthalten");
  // The day it is ready (BH-392), in a form readyDate() reads back: without it the page cannot say "Not ready yet".
  if (facts.ready) lines.push(`${facts.readyWord ?? "Bezugsfrei ab"}: ${facts.ready.split("-").reverse().join(facts.ready.length > 7 ? "." : "/")}`);
  if (facts.ready && facts.building) lines.push("Im Bau");
  return [address, ...lines].join("\n");
}

const told = (row) => ({ ...row, line: lineOf(row), opens: Boolean(row.address), listing: row.address && listingOf(row.address, row.facts), look: lookOf(row) ? { ask: lookOf(row).ask, n: lookOf(row).pictures.length } : undefined });
/** A file's row that an address would open. */
const needsAddress = (row) => Boolean(row.facts) && !row.address && !row.elsewhere;
// A name that is only an id says nothing to anybody (BH-385).
const shown = (name) => (/^(?=.*\d)[0-9a-f_-]{8,}\.\w+$/i.test(name) ? (/\.pdf$/i.test(name) ? "PDF" : "Picture") : name);
const change = (state, rowId, next) => (state.rows?.some((r) => r.id === rowId) ? { ...state, rows: state.rows.map((r) => (r.id === rowId ? next(r) : r)) } : state);

/** A file that is being read: its row says the step and offers "Stop" (BH-252). */
export const readingRow = (state, name, step) => push(state, { label: shown(name), line: step, reading: true, opens: false });
export const stepRow = (state, rowId, step) => change(state, rowId, (row) => ({ ...row, line: step }));
export const stopRow = (state, rowId) => change(state, rowId, ({ id, label }) => ({ id, label, line: "Stopped. Nothing was read.", opens: false }));

/** A file that was read (ui/read_file.js), in place of its reading row `rowId`, or as a new row. */
export function fileRow(state, name, { facts, unsure = {}, streets, plan, pictures, why, text, elsewhere, noPlan, sheet }, rowId) {
  // A flat of another town gets no picture question: nothing here will open.
  const row = told({ label: shown(name), facts, unsure, streets, plan, pictures: elsewhere ? undefined : pictures, why, address: facts.address, read: Boolean(text), elsewhere, noPlan: !elsewhere && noPlan, sheet });
  return asked(rowId ? change(state, rowId, () => ({ id: rowId, ...row })) : push(state, row));
}

/** The model's second reading of a row's file (secondRead), unless the row was joined with another file meanwhile. `before`: the result the row was made from. An address he chose or typed stays. */
export const secondRow = (state, rowId, before, { facts, unsure, streets, quotes }, who) => asked(change(state, rowId, (row) => {
  if (row.facts !== before.facts) return row;
  const chosen = row.address !== before.facts.address ? row.address : undefined;
  return told({ ...row, who, facts, unsure, quotes, streets: chosen ? [] : streets, address: chosen ?? facts.address });
}));

// ---- several files of one flat are one flat (BH-389) ----

/** "Gartenstraße 9-10, 10115 Berlin" as its street, its house numbers and its letter, or null. */
function house(address) {
  const [, street, from, letter = "", to] = /^(.*?)\s*(\d+)\s*([a-z])?(?:\s*[-–/]\s*(\d+)\s*[a-z]?)?\s*(?:,|$)/i.exec(address ?? "") ?? [];
  if (!street) return null;
  return { street: parseAddress(`${street} 1`)?.street.toLowerCase() ?? street.toLowerCase(), from: +from, to: +(to ?? from), letter: letter.toLowerCase(), plz: /\b\d{5}\b/.exec(address)?.[0] };
}
/** The same street and the same or an overlapping number. */
function oneHouse(a, b) {
  const x = house(a), y = house(b);
  return Boolean(x && y) && x.street === y.street && x.from <= y.to && y.from <= x.to && !(x.letter && y.letter && x.letter !== y.letter) && !(x.plz && y.plz && x.plz !== y.plz);
}

// A picture whose walls were not found is asked "Is this the floor plan?" first: one question at a time on a row.
const picturesOnly = (row) => Boolean(row.facts && row.plan) && !row.address && !row.elsewhere && !Object.keys(row.facts).length && !row.streets?.length;

/** One question at a time stands on a row: { with, says }. A "No" is remembered on the row. */
function asked(state) {
  const rows = (state.rows ?? []).map(({ same, ...row }) => row);
  const flats = rows.filter((r) => r.address);
  const may = (row, other) => !row.notSame?.includes(other.id);
  for (const [i, row] of rows.entries()) {
    let other = row.address && flats.find((o) => rows.indexOf(o) < i && oneHouse(o.address, row.address) && may(row, o));
    let says = "Are these the same flat?";
    // A picture without an address belongs to the one flat there is. Beside two it belongs to neither by itself.
    if (!other && picturesOnly(row) && flats.length === 1 && may(row, flats[0])) [other, says] = [flats[0], `Is this the plan of ${flats[0].address}?`];
    if (other) {
      // While "Is this the plan of ...?" stands, the row says only that question.
      rows[i] = { ...row, same: { with: other.id, says, only: picturesOnly(row) } };
      break;
    }
  }
  return { ...state, rows };
}

const FIELD = { rent: ["Rent", " €"], warm: ["Total rent", " €"], service: ["Service charges", " €"], heat: ["Heating", " €"], size: ["Size", " m²"], rooms: ["Rooms", ""], floor: ["Floor", ""], year: ["Year built", ""] };
const WORDS = { ...FIELD, floors: ["Floors", ""], ready: ["Ready", ""], address: ["Address", ""] };
const figure = (value) => (typeof value === "number" ? String(value).replace(".", ",") : value);

/** The two rows as one: the first file's figure counts, and where the second says another, both stand with their file. */
function joined(first, second) {
  const facts = { ...second.facts, ...first.facts };
  const two = [...(first.two ?? []), ...(second.two ?? []), ...Object.entries(FIELD)
    .filter(([name]) => first.facts?.[name] !== undefined && second.facts?.[name] !== undefined && first.facts[name] !== second.facts[name])
    .map(([name, [words, unit]]) => `${words}: ${figure(first.facts[name])}${unit} in ${first.label}, ${figure(second.facts[name])}${unit} in ${second.label}.`)];
  const unsure = Object.fromEntries(Object.entries({ ...second.unsure, ...first.unsure }).filter(([name]) => facts[name] === undefined));
  const plan = first.plan ?? second.plan ?? second.pictures?.[0];
  return {
    ...first, label: `${first.label} + ${second.label}`, facts, unsure, plan, two: two.length ? two : undefined,
    pictures: plan ? undefined : first.pictures ?? second.pictures, streets: [], why: plan ? null : first.why, kept: first.kept || Boolean(!first.plan && !second.plan && plan),
    read: first.read || second.read, sheet: first.sheet ?? second.sheet, aiRooms: first.aiRooms ?? second.aiRooms,
  };
}

/** "Yes" or "No" to the question on a row. */
export function sameFlat(state, rowId, yes) {
  const row = state.rows?.find((r) => r.id === rowId), other = state.rows?.find((r) => r.id === row?.same?.with);
  if (!other) return state;
  if (!yes) return asked(change(state, rowId, (r) => ({ ...r, notSame: [...(r.notSame ?? []), other.id] })));
  const one = told(joined(other, row));
  return asked({ ...state, rows: state.rows.filter((r) => r.id !== rowId).map((r) => (r.id === other.id ? one : r)) });
}

export const pickStreet = (state, rowId, street) => asked(change(state, rowId, (row) => told({ ...row, address: street, streets: [] })));
/** index: the picture among the row's pictures, or null for "None of these" (BH-267). */
export const pickPlan = (state, rowId, index) => asked(change(state, rowId, (row) => told({ ...row, plan: index === null ? null : row.pictures[index], kept: index !== null, pictures: undefined })));

/** What is typed in a row's own address box (BH-384). Search reads it. */
export const typeAddress = (state, rowId, typed) => change(state, rowId, (row) => ({ ...row, typed }));
const NEEDS = "Add a Berlin address here.";
// The row's typed address, read as one typed into the main box; what is no address keeps its reason.
function answered(row, directory) {
  const words = row.needs && !row.address && row.typed?.trim();
  if (!words) return row;
  const said = read(words, directory);
  return said.bare ? told({ ...row, address: words, streets: [] }) : { ...row, line: said.line };
}

/** Try three samples (BH-272): one row for each sample flat that is not in the box yet. */
export const addSamples = (state) => state.flats.filter((f) => f.sample && !state.rows?.some((r) => r.sample === f.id))
  .reduce((next, f) => push(next, { sample: f.id, label: f.name, line: "Invented sample listing.", opens: true }), state);

/** BH-014: the consent card for the owner's site stands on its first row, with every flat number that would be sent. */
export function askOwner(state, domain, about) { // about: whose site it is (views/ladder.js), from dom.js
  const rows = state.rows.filter((r) => r.owner?.domain === domain);
  return change(state, rows[0].id, (row) => ({ ...row, about, ask: [...new Set(rows.map((r) => r.ref))] }));
}

// What a link to an owner's flat opens: the sample with that number, once the owner confirmed it (BH-268).
async function confirmed(state, { owner, ref }, checkUnit) {
  const reply = await checkUnit?.({ domain: owner.domain, refs: [ref] });
  const unit = reply?.units?.find((u) => u.ref === ref);
  const flat = unit?.known ? state.flats.find((f) => f.sample && (f.ref ?? f.aside?.ref) === ref) : undefined;
  // ponytail: the first word is the company's short name; a directory line could carry one if a second owner needs it
  const name = owner.name.split(" ")[0];
  if (flat) return { id: flat.id };
  if (!unit) return { line: reply?.said ?? "Nothing was sent. Press Search to ask again." };
  return { line: unit.known ? `${name} knows this flat. I have no building for it.` : `${name} does not know this flat` };
}

export const removeRow = (state, rowId) => asked({ ...state, rows: state.rows.filter((r) => r.id !== rowId) });

/**
 * Every row that can be opened becomes a flat. `flying` is the first of them and no flat page is open. The rows that
 * cannot be opened stay in the box. A bare address is waited for: it opens when the city's register has answered.
 */
export async function search(state, { streets, checkUnit, read, directory = checked.lines } = {}) {
  let next = state, flying = null, sample = false;
  const kept = [];
  const rows = (state.rows ?? []).map((row) => answered(row, directory));
  for (const { ask, about, ...row } of rows) {
    if (row.sample || row.owner) { // an existing sample flat: no new flat
      const { id = row.sample, line } = row.owner ? await confirmed(state, row, checkUnit) : {};
      if (!id) {
        kept.push({ ...row, line });
        continue;
      }
      flying ??= id;
      sample = true;
      continue;
    }
    const after = row.opens ? addText(next, row.text ?? row.listing, { streets }) : null;
    const id = after && (after.next > next.next ? `added-${next.next}` : after.waiting);
    if (!id) {
      kept.push(after ? { ...row, line: after.notice ?? row.line, opens: false } : row);
      continue;
    }
    flying ??= id;
    // the floor plan picture of its file, for the Rooms step of this flat (BH-256)
    next = row.plan ? { ...after, filePlans: { ...after.filePlans, [id]: row.plan } } : after;
    // names and printed areas the AI model read on its sheet, to stand beside the measured rooms
    if (row.aiRooms) next = { ...next, aiRooms: { ...next.aiRooms, [id]: row.aiRooms } };
    // What two files say differently stands on the flat too (BH-389).
    if (row.two) next = { ...next, flats: next.flats.map((f) => (f.id === id ? { ...f, two: row.two } : f)) };
  }
  if (!flying) {
    // Search is never silent (BH-384): it points at the first row an address would open.
    const at = kept.findIndex(needsAddress);
    if (at < 0) return { ...state, rows: kept };
    const row = kept[at], why = row.typed?.trim() ? row.line : `${lineOf(row).replace(" Add it in the box.", "")} ${NEEDS}`;
    kept[at] = { ...row, needs: true, line: why };
    return { ...state, rows: kept, focus: row.id };
  }
  // Samples that were set aside are listed again (D-014).
  if (sample && next.flats.some((f) => f.aside)) next = open(next, "samples");
  const { text } = next.flats.find((f) => f.id === flying);
  const bare = !text;
  // F1 starts by itself while the camera flies. Nothing is waited for: gotClaims puts the answer on the flat.
  if (text) read?.(text, flying);
  return { ...next, rows: kept, focus: undefined, flying, at: null, panel: null, notice: null, waiting: bare ? flying : null };
}

/** The reader's answer on the flat: the claims, who read them, and why it was not the model (BH-281, BH-282). */
export const gotClaims = (state, flatId, { claims, by, why }) => ({ ...state, flats: state.flats.map((f) => (f.id === flatId ? { ...f, claims, claimsBy: by, claimsWhy: why } : f)) });

/** "See this flat" (BH-280): the flat's page opens on this press and on no other. */
export const seeFlat = (state, flatId) => ({ ...open(state, flatId), flying: null });
