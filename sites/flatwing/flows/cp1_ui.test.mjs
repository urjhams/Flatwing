// The checkpoint review's findings on the page, 27 December: what a visitor sees at 390 and at 1280 px.
// No browser and no network: the views, the real js/ui/dom.js on stand-ins, and styles/page.css read by a small cascade.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { El, soon, stand, visit } from "./remembered_page.mjs";
import { planView, takePlan, turnPlan, withPlan } from "../js/ui/plan.js";
import { createState, open, openPanel } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { ASK_FREE } from "../js/ui/views/start.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { addText, seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 20_000 };
const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");

// ---- page.css, as a browser at one width would apply it ----

/** Splits at a top-level separator: not inside (), [] or quotes. */
function split(text, separator) {
  const parts = [];
  let depth = 0, quote = "", from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ""; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (!depth && c === separator) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  return [...parts, text.slice(from)].map((p) => p.trim()).filter(Boolean);
}

/** Every style rule with its media condition. */
function rulesOf(css, media = "", out = []) {
  let i = 0;
  while (i < css.length) {
    const brace = css.indexOf("{", i);
    if (brace < 0) break;
    let depth = 1, end = brace + 1, quote = "";
    for (; depth && end < css.length; end++) {
      const c = css[end];
      if (quote) { if (c === quote) quote = ""; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
    }
    const head = css.slice(i, brace).trim(), body = css.slice(brace + 1, end - 1);
    if (head.startsWith("@media")) rulesOf(body, head, out);
    else if (!head.startsWith("@")) out.push({ media, selectors: split(head, ","), declarations: split(body, ";") });
    i = end;
  }
  return out;
}
const RULES = rulesOf(CSS.replace(/\/\*[\s\S]*?\*\//g, ""));
// The order of 27 December lays the page out by height and shape too: each width stands for a screen with its height.
const applies = (media, width) => {
  const height = width < 600 ? 844 : 800, wide = width > height;
  return !/prefers|hover|pointer|print/.test(media)
    && !(wide ? /orientation:\s*portrait/ : /orientation:\s*landscape|min-aspect-ratio/).test(media) && !(wide && /max-aspect-ratio/.test(media))
    && [...media.matchAll(/(min|max)-(width|height):\s*(\d+)px/g)].every(([, edge, side, px]) => (edge === "min" ? (side === "width" ? width : height) >= +px : (side === "width" ? width : height) <= +px));
};

/** The last compound of a selector and what stands before it: [before, combinator, compound]. */
function lastStep(selector) {
  let depth = 0;
  for (let i = selector.length - 1; i >= 0; i--) {
    const c = selector[i];
    if (c === ")" || c === "]") depth++;
    else if (c === "(" || c === "[") depth--;
    else if (!depth && /[\s>+~]/.test(c)) {
      const combinator = selector.slice(0, i + 1).match(/\s*[>+~]?\s*$/)[0].trim() || " ";
      return [selector.slice(0, i + 1).replace(/[\s>+~]+$/, ""), combinator, selector.slice(i + 1)];
    }
  }
  return ["", "", selector];
}
/** A node: { tag, id, classes, attrs, has, parent }. has: the classes of what stands inside it. */
function matchesCompound(node, compound) {
  let rest = compound;
  while (rest) {
    let found;
    if ((found = /^\*/.exec(rest))) { rest = rest.slice(1); continue; }
    if ((found = /^[a-z][\w-]*/i.exec(rest))) { if (node.tag !== found[0]) return false; }
    else if ((found = /^\.([\w-]+)/.exec(rest))) { if (!node.classes?.includes(found[1])) return false; }
    else if ((found = /^#([\w-]+)/.exec(rest))) { if (node.id !== found[1]) return false; }
    else if ((found = /^\[([\w-]+)(?:[$^*]?=[^\]]*)?\]/.exec(rest))) { if (!node.attrs?.includes(found[1])) return false; }
    else if ((found = /^:(is|where|not|has)\(/.exec(rest))) {
      let depth = 1, end = found[0].length;
      for (; depth; end++) depth += rest[end] === "(" ? 1 : rest[end] === ")" ? -1 : 0;
      const list = split(rest.slice(found[0].length, end - 1), ",");
      const hit = found[1] === "has"
        ? list.some((s) => node.has?.includes(s.replace(/^\s*>?\s*\./, "")))
        : list.some((s) => matches(node, s));
      if (hit === (found[1] === "not")) return false;
      rest = rest.slice(end);
      continue;
    } else return false; // a state or a pseudo element: not the element at rest
    rest = rest.slice(found[0].length);
  }
  return true;
}
function matches(node, selector) {
  const [before, combinator, compound] = lastStep(selector);
  if (!matchesCompound(node, compound)) return false;
  if (!before) return true;
  if (combinator === ">") return Boolean(node.parent) && matches(node.parent, before);
  if (combinator !== " ") return false; // no siblings are needed here
  for (let up = node.parent; up; up = up.parent) if (matches(up, before)) return true;
  return false;
}
const specificity = (selector) => {
  const plain = selector.replace(/:(is|not|has|where)\(([^()]*(?:\([^()]*\))?[^()]*)\)/g, (_, kind, list) => (kind === "where" ? "" : " " + split(list, ",")[0]));
  return (plain.match(/#[\w-]+/g)?.length ?? 0) * 10000 + (plain.match(/\.[\w-]+|\[[^\]]*\]|(?<!:):[\w-]+/g)?.length ?? 0) * 100 + (plain.match(/(^|[\s>+~])[a-z][\w-]*/gi)?.length ?? 0);
};
/** The winning value of a property on the node itself, or undefined. */
function own(node, property, width) {
  let best;
  RULES.forEach((rule, order) => {
    if (!applies(rule.media, width)) return;
    const weight = Math.max(-1, ...rule.selectors.filter((s) => matches(node, s)).map(specificity));
    if (weight < 0) return;
    for (const declaration of rule.declarations) {
      const colon = declaration.indexOf(":");
      const name = declaration.slice(0, colon).trim();
      let value = declaration.slice(colon + 1).trim();
      const important = /!important$/.test(value);
      value = value.replace(/\s*!important$/, "");
      if (name === "font" && property === "font-size") value = /([\d.]+px)/.exec(value)?.[1];
      else if (name !== property) continue;
      if (value === undefined) continue;
      const rank = [important ? 1 : 0, weight, order];
      if (!best || rank.some((v, k) => v > best.rank[k] && rank.slice(0, k).every((w, j) => w === best.rank[j]))) best = { rank, value };
    }
  });
  return best?.value;
}
const fontSize = (node, width) => {
  for (let at = node; at; at = at.parent) {
    const value = own(at, "font-size", width);
    if (value && value !== "inherit") return parseFloat(value);
  }
  return 16;
};
const shown = (node, width) => own(node, "display", width) !== "none";
const el = (tag, parent, classes = [], more = {}) => ({ tag, parent, classes, ...more });

// ---- the question box ----
// Stand-ins for the box: how many signs go in a line depends on the send control beside it, as on the page.
const textarea = Object.fromEntries(RULES.find((r) => !r.media && r.selectors.includes(".bar textarea")).declarations.map((d) => d.split(/:(.*)/).slice(0, 2)));
const LINE = parseFloat(textarea["line-height"]), PAD = parseFloat(textarea.padding);
/** The three looks of the box: its height when empty and its see-through edge above and below. */
function lookOf(id, width) {
  const body = el("body", null, ["work"]);
  const bar = el("form", el("div", body, [], id === "dock" ? { id: "dock" } : { id: "land" }), ["bar", "glass"]);
  const box = el("textarea", bar);
  return { height: parseFloat(own(box, "height", width)), rim: 2 * parseFloat(own(box, "border-width", width)) };
}
const LOOKS = { dock: lookOf("dock", 390), phone: lookOf("land", 390), desktop: lookOf("land", 1280) };
const WIDE = 22, NARROW = 34; // signs in a line beside "Ask the free assistant", and beside the arrow or "Go"
const lines = (text, per) => text.split("\n").reduce((sum, row) => sum + Math.max(1, Math.ceil(row.length / per)), 0);
const heightFor = (count, look) => count * LINE + 2 * PAD + look.rim + "px";

async function boxPage(t, look) {
  const more = { getComputedStyle: () => ({ lineHeight: LINE + "px", paddingTop: PAD + "px", paddingBottom: PAD + "px", borderTopWidth: look.rim / 2 + "px", borderBottomWidth: look.rim / 2 + "px", marginBottom: "0px" }) };
  const page = await visit(t, undefined, { more });
  const q = page.get("q"), go = page.get("go");
  const classes = new Set();
  go.classList = { add: (n) => classes.add(n), remove: (n) => classes.delete(n), toggle: (n, on) => (on ? classes.add(n) : classes.delete(n)), contains: (n) => classes.has(n) };
  const wide = () => classes.has("say") && (go.textContent === ASK_FREE || go.innerHTML === ASK_FREE);
  const tall = () => parseFloat(q.style.height) || look.height;
  q.id = "q";
  q.tagName = "TEXTAREA";
  Object.defineProperty(q, "offsetHeight", { get: tall, configurable: true });
  Object.defineProperty(q, "clientHeight", { get: () => tall() - look.rim, configurable: true });
  Object.defineProperty(q, "scrollHeight", { get: () => Math.max(tall() - look.rim, lines(q.value, wide() ? WIDE : NARROW) * LINE + 2 * PAD), configurable: true });
  const type = async (text) => {
    q.value = text;
    await page.fire("input", q);
    return q.style.height;
  };
  return { page, q, type, wide };
}

const QUESTION = "Which flat is quietest at night?"; // one line beside the arrow, two beside the wide button
const LONGER = "Which of these flats has the most sun in the morning?"; // two lines, then three

// BH-022
test("on the start screen the box holds the whole question once the send control has its long words", LIMIT, async (t) => {
  const { type, wide } = await boxPage(t, LOOKS.phone);
  for (const [text, count] of [[QUESTION, 2], [LONGER, 3], ["Is it quiet there, and can I cook?", 2]]) {
    await type("");
    const height = await type(text);
    assert.ok(wide(), "the send control says what a press does: " + text);
    assert.equal(height, heightFor(count, LOOKS.phone), text);
  }
});

// BH-022
test("on a work screen, where the arrow becomes the long button, the box holds the whole question", LIMIT, async (t) => {
  const { page, type, wide } = await boxPage(t, LOOKS.dock);
  await page.press("open", "kreuzberg");
  for (const [text, count] of [[QUESTION, 2], [LONGER, 3]]) {
    await type("");
    const height = await type(text);
    assert.ok(wide(), text);
    assert.equal(height, heightFor(count, LOOKS.dock), text);
  }
});

test("as today: a short question, an address and an emptied box keep the box at its one line", LIMIT, async (t) => {
  const { type, wide } = await boxPage(t, LOOKS.phone);
  assert.equal(await type("Any cats here?"), "", "a question of one line beside the long button");
  assert.ok(wide());
  assert.equal(await type("Karl-Marx-Allee 90"), "", "an address is offered to no model");
  assert.ok(!wide());
  await type(LONGER);
  assert.equal(await type(""), "");
});

test("as today: a text of two or three lines has a box of exactly that height", LIMIT, async (t) => {
  const { type } = await boxPage(t, LOOKS.phone);
  // A line break in one word each, so that the send control's width changes nothing.
  assert.equal(await type("Karlshorst\nMarzahn"), heightFor(2, LOOKS.phone));
  assert.equal(await type("Karlshorst\nMarzahn\nKreuzberg"), heightFor(3, LOOKS.phone));
});

// BH-022. The phone's look on the start screen passes today (five lines); the other two do not.
for (const [name, look] of Object.entries(LOOKS)) {
  test("at its height limit the box (" + name + ") shows whole lines, four or five of them", LIMIT, async (t) => {
    const { type } = await boxPage(t, look);
    const long = "We have one cat and I work nights, so I need to sleep during the day. Which of these flats would suit us best? ".repeat(3).trim();
    for (const text of [long, long + " And why?", "a\nb\nc\nd\ne\nf\ng\nh"]) {
      const inside = parseFloat(await type(text)) - look.rim;
      const count = Math.floor((inside - PAD) / LINE), over = inside - count * LINE;
      assert.ok(over >= PAD && over <= 2 * PAD, "the box shows " + inside + " px: " + count + " lines and " + over + " px, so a line is sliced");
      assert.ok(count === 4 || count === 5, "lines shown: " + count);
    }
  });
}

// ---- All flats: text sizes ----
const WIDTHS = [390, 1280];
function allFlats() {
  const body = el("body", null, ["work"]);
  const pages = el("div", el("div", body, [], { id: "sheet" }), [], { id: "pages" });
  const page = el("div", pages, ["page"], { has: ["flats", "note", "keep-ask"] });
  const note = el("div", page, ["note"], { has: ["big"] });
  const keep = el("section", page, ["keep-ask"]);
  const details = el("details", keep);
  return {
    title: el("b", note), reason: el("p", note), press: el("button", note, ["big", "a"]),
    remember: el("b", el("p", keep)), kept: el("summary", details), keptText: el("p", details, ["src"]),
    yes: el("button", el("div", keep, ["row"]), ["pill", "yes"]),
  };
}

test("the reason under the question that decides is at least 17 px wherever it is shown", () => {
  const { reason } = allFlats();
  assert.ok(shown(reason, 1280), "shown on a laptop");
  for (const width of [390, 860, 1280]) if (shown(reason, width)) assert.ok(fontSize(reason, width) >= 17, width + " px wide: " + fontSize(reason, width));
});

test("the button of that question and the two lines about remembering are at least 14 px", () => {
  const parts = allFlats();
  for (const width of WIDTHS) {
    for (const name of ["press", "remember", "kept"]) assert.ok(fontSize(parts[name], width) >= 14, name + " at " + width + " px wide: " + fontSize(parts[name], width));
  }
});

test("as today: the other words of those two cards keep their size, and the button stays easy to press", () => {
  const { title, press, kept, keptText, yes } = allFlats();
  for (const width of WIDTHS) {
    assert.ok(fontSize(title, width) >= 16, "the question itself");
    assert.ok(fontSize(keptText, width) >= 14, "what is kept, once opened");
    assert.equal(fontSize(yes, width), 14, "Remember");
    assert.equal(own(press, "min-height", width), "44px");
    assert.equal(own(kept, "cursor", width), "pointer");
  }
});

test("on a phone the deciding card has no empty strip under its question: the reason shows, or the question is centred", () => {
  const { title, reason } = allFlats();
  const centred = own(title, "align-self", 390) === "center" && /span|\/\s*-1/.test(own(title, "grid-row", 390) ?? own(title, "grid-area", 390) ?? "");
  const card = own(title.parent, "align-content", 390) === "center" && !/span 3/.test(own(allFlats().press, "grid-row", 390) ?? "");
  assert.ok(shown(reason, 390) || centred || card, "the reason is hidden and the question stands at the top of its card");
});

// ---- the floor plan card of a flat that has its rooms ----
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").replace(/ ([.,:])/g, "$1").trim();
const rooms = (state, id) => openPanel(open(state, id), "rooms");
const card = (state) => withPlan(flatView(state), state).split("What the city knows")[0];
/** The place of the upload step, when it is on show. */
const stepShown = (html) => {
  const tag = /<div\b[^>]*\bid="planstep"[^>]*>/.exec(html)?.[0];
  return tag && !/\shidden\b/.test(tag) ? tag : null;
};
const another = (html) => /<button([^>]*)>\s*Use another picture\s*<\/button>/.exec(html);
const streetSwitch = (html) => html.search(/<button[^>]*data-action="street"/);
const reading = () => {
  const { street, things, ...flat } = structuredClone(KREUZBERG_FLAT);
  return flat;
};
/** The words after "yard:" and after "street:". */
const sides = (html) => {
  const said = words(html);
  return { yard: /yard(?: side)?:\s*([^.:]*)/i.exec(said)?.[1], street: /street(?: side)?:\s*([^.:]*)\./i.exec(said)?.[1] };
};

// BH-006
for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
  test("the card of " + id + ", whose rooms are known, opens with them and the street switch, not with an upload", () => {
    const html = card(rooms(createState(), id));
    const at = streetSwitch(html), upload = stepShown(html);
    assert.ok(at > 0, "the street switch is there");
    assert.ok(!upload, "no upload step stands on the card before it is asked for");
    assert.match(words(html.slice(0, at)), /Bedroom\D{0,12}\d+(\.\d)? m²/, "a room size before the switch");
    const button = another(html);
    assert.ok(button, "Use another picture");
    assert.ok(html.indexOf(button[0]) > at, "below the rooms and the switch");
    assert.doesNotMatch(button[1], /class="(?:[^"]*\s)?a(?:\s[^"]*)?"/, "a second choice, not the amber one");
  });
}

// BH-006
test("the room sizes stand together in one short text, so the switch is in the first view of the card", () => {
  for (const id of ["kreuzberg", "karlshorst"]) {
    const html = card(rooms(createState(), id));
    const together = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => words(m[1]))
      .some((p) => ["Bedroom", "Living room", "Study", "Kitchen"].every((name) => p.includes(name)) && (p.match(/m²/g)?.length ?? 0) >= 4);
    assert.ok(together, id + ": one line of the page for each room pushes the switch out of view");
  }
});

// BH-008
test("the card says which rooms are on the quiet yard and which on the street, and follows the switch", () => {
  const state = rooms(createState(), "kreuzberg");
  assert.deepEqual(sides(card(state)), { yard: "Bedroom, Kitchen", street: "Living room, Study" });
  assert.deepEqual(sides(card(turnPlan(state, "kreuzberg", "top"))), { yard: "Living room, Study", street: "Bedroom, Kitchen" });
  const marzahn = sides(card(rooms(createState(), "marzahn")));
  assert.match(marzahn.yard ?? "", /Bedroom/);
  assert.match(marzahn.street ?? "", /^Living room$/);
});

// BH-006
test("the visitor's own reading opens the same way, and claims no side before the street is said", () => {
  const taken = rooms(takePlan(createState(), "kreuzberg", reading()), "kreuzberg");
  const html = card(taken);
  assert.ok(!stepShown(html));
  assert.ok(another(html));
  assert.ok(streetSwitch(html) > 0);
  assert.deepEqual(sides(html), { yard: undefined, street: undefined });
  const said = card(turnPlan(taken, "kreuzberg", "bottom"));
  assert.deepEqual(sides(said), { yard: "Bedroom, Kitchen", street: "Living room, Study" });
});

test("as today: a flat without rooms opens with the upload step, its size field and its hint", () => {
  const added = addText(createState(), "Karl-Marx-Allee 90\nKaltmiete: 900 €");
  const state = rooms(added, added.flats.at(-1).id);
  const html = card(state);
  assert.ok(stepShown(html));
  assert.equal(another(html), null);
  assert.equal(streetSwitch(html), -1);
  assert.match(html, /data-plan-size/);
  assert.match(words(html), /a scan or a screenshot of the plan works best/);
});

test("as today: the Marzahn plan keeps its author's credit, and a closed card keeps the headline", () => {
  assert.match(planView(rooms(createState(), "marzahn"), "marzahn"), /Martin Püschel.*CC BY-SA 3\.0/);
  assert.match(card(open(createState(), "kreuzberg")), /class="lead"/);
});

const element = () => {
  const one = new El();
  one.replaceChildren = (held) => { one.held = held; };
  return one;
};
/** The running page, with a stand-in plan step where the deploy puts the real one. */
async function running(t) {
  const site = mkdtempSync(join(tmpdir(), "flatwing-cp1-"));
  mkdirSync(join(site, "plan-reader", "ui"), { recursive: true });
  writeFileSync(join(site, "package.json"), '{"type":"module"}');
  writeFileSync(join(site, "plan-reader", "ui", "plan_step.js"), "export const mountPlanStep = (container, options) => { container.mounted = options; return { setSize() {}, destroy() {} }; };\n");
  t.after(() => rmSync(site, { recursive: true, force: true }));
  const made = {}, listeners = {};
  const get = (id) => (made[id] ??= element());
  const host = element();
  get("pages").querySelector = (selector) => (selector === "#planstep" && get("pages").innerHTML.includes('id="planstep"') ? host : null);
  stand(t, {
    document: { baseURI: String(pathToFileURL(site)) + "/", body: element(), head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) },
  });
  await import("../js/ui/dom.js?cp1plan=" + Math.random());
  const press = async (dataset) => {
    const target = { dataset, closest: (selector) => (selector === "[data-action]" ? target : null) };
    listeners.click({ target, preventDefault() {} });
    await soon();
  };
  const until = async (done) => {
    for (const end = Date.now() + 3000; !done() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 5));
  };
  /** A listing typed into the box: a flat of his own, which has no rooms yet. */
  const add = async (text) => {
    get("q").value = text;
    await seeing(async () => { await listeners.submit({ target: {}, preventDefault() {} }); await soon(); });
  };
  return { press, add, until, host, html: () => get("pages").innerHTML };
}

// BH-006
test("Use another picture brings the upload step, and the step stays while the new picture is read", LIMIT, async (t) => {
  const page = await running(t);
  await page.press({ action: "open", id: "kreuzberg" });
  await page.press({ action: "panel", id: "rooms" });
  assert.ok(!stepShown(page.html()), "not before it is asked for");
  const button = another(page.html());
  assert.ok(button, "Use another picture");
  await page.press({ action: /data-action="([^"]*)"/.exec(button[1])?.[1], id: /data-id="([^"]*)"/.exec(button[1])?.[1] });
  await page.until(() => page.host.held?.mounted);
  assert.ok(stepShown(page.html()), "the upload step is on show");
  assert.ok(page.host.held?.mounted, "and it is the real plan step");
  // The step tells the page what it read: its own list of rooms must not vanish under the visitor.
  page.host.held.mounted.onFlat(reading(), { gone: [] });
  await soon();
  assert.ok(stepShown(page.html()), "still on show after the reading");
});

// BH-006
test("as today: on a flat without rooms the step is there at once, and it stays when the picture is read", LIMIT, async (t) => {
  const page = await running(t);
  await page.add("Kaltmiete: 700 €\nWohnfläche: 50 m²");
  await page.press({ action: "panel", id: "rooms" });
  await page.until(() => page.host.held?.mounted);
  assert.ok(stepShown(page.html()));
  page.host.held.mounted.onFlat(reading(), { gone: [] });
  await soon();
  assert.ok(stepShown(page.html()), "the visitor's picture and its rooms do not vanish under him");
});

// ---- the date of the city's noise map ----
// BH-005
test("as today: the night panel gives the noise map's name with the date of its figure", () => {
  const wall = (db, faces) => ({ db, calculated: true, faces });
  for (const [layer, name, date, shown] of [["ua_stratlaerm_2022:dc", "traffic", "2022", "2022"], ["ua_stratlaerm_2022:de_strassen_oberirdischeubahn2022", "tram tracks", "2023-05-04", "4 May 2023"]]) {
    const noise = { value: { quiet: 38, loud: 55, street: wall(55, "N"), yard: wall(38, "S") }, source: "City of Berlin, layer " + layer, date };
    const flat = { ...createState().flats[0], sample: false, city: { noise }, facts: { night_db: { source: noise.source, date } } };
    const html = words(cityPanel(flat, "night")).replace(/&#39;/g, "'");
    assert.ok(html.includes("the city's noise map 2022, " + name + ", " + shown), html);
  }
});
