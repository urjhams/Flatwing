// Review round 2 on pull request 17 and the official check: what the dialog holds, what a unit label does, what the
// panel says while an action runs, who wrote a message, and a few more. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { Answers, AssistantMount } from "../js/ui/assistant.js";
import { addText, checkFlat, createState, found, hardSign, partnerSaid, ranking, routeOf, setWeight } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";

const LIMIT = { timeout: 5_000 };
const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => actions.get(name).execute(args);

/** A page in this state. The list of companies can be read, the city cannot. */
function pageIn(t, state) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).endsWith("data/directory.json") ? { ok: true, json: async () => OWNERS } : { ok: false, json: async () => ({}) });
  const holder = { state };
  connect({ get: () => holder.state, update: (next) => (holder.state = next) });
  t.after(() => {
    globalThis.fetch = before;
    connect(null);
  });
  return holder;
}

/** Stand in for a global for one test. */
function standIn(t, name, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
}

/** As much of an element as the dialog and the answer panel use. */
class El {
  constructor(tag = "div") {
    Object.assign(this, { tag, className: "", children: [], parent: null, dataset: {}, own: "", open: false, hidden: false });
    const names = () => this.className.split(" ").filter(Boolean);
    this.classList = { contains: (c) => names().includes(c), add: (c) => (this.className = [...names(), c].join(" ")), remove() {} };
  }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(""); }
  set textContent(text) { this.own = String(text); this.children = []; El.changed(this); }
  get firstElementChild() { return this.children[0] ?? null; }
  static changed(node) { for (let at = node; at; at = at.parent) at.seen?.(); }
  append(...nodes) {
    for (const node of nodes) {
      node.remove?.();
      node.parent = this;
      this.children.push(node);
    }
    El.changed(this);
  }
  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  find(test) { return test(this) ? this : this.children.reduce((found, c) => found ?? c.find?.(test), null); }
  querySelector(s) { return this.find((n) => n !== this && n.classList.contains(s.slice(1))); }
  querySelectorAll() { return []; }
  addEventListener() {}
  setAttribute() {}
  showModal() {}
  close() {}
}

const documentOf = (t) => {
  const body = new El("body");
  standIn(t, "document", { URL: "https://flatwing.example/index.html", body, activeElement: null, createElement: (tag) => new El(tag), querySelector: () => null, querySelectorAll: () => [] });
  return body;
};

// ---- 1. the dialog holds what is sent ----
test("the dialog of every irreversible action holds its name and each argument value as sent, behind the plain words", LIMIT, (t) => {
  pageIn(t, createState());
  const body = documentOf(t);
  const irreversible = [...actions.values()].filter((a) => a.effect === "irreversible");
  assert.deepEqual(irreversible.map((a) => a.name).sort(), ["ask_all", "ask_owner", "ask_registration_guide", "check_landlord_contact", "get_landlord_facts", "note_reply", "rent_ask", "rent_asking_rents", "rent_note"]); // the rent check: plan C of 2026-12-25
  const sample = { flat: "marzahn", fact: "genuine", reply: "Ja, die Wohnung ist frei.", what: "built", value: "1985" };
  // The three that ask another site show a card made from the directory: plan_b_wave2.test.mjs.
  for (const { name, inputSchema } of irreversible.filter((a) => !Object.hasOwn(AssistantMount.SITES, a.name))) {
    const args = Object.fromEntries(inputSchema.required.map((key) => [key, sample[key]]));
    AssistantMount.openDialog(AssistantMount.dialogContent({ action: name, origin: "https://flatwing.example", effect: "irreversible", arguments: args }), () => {});
    const dialog = body.children.at(-1);
    const details = dialog.find((n) => n.tag === "details");
    assert.equal(details.open, false, name);
    const line = details.children.at(-1).textContent;
    assert.equal(line, `Exactly as sent: ${name} ${JSON.stringify(args)}`);
    for (const value of Object.values(args)) assert.ok(line.includes(JSON.stringify(value)), `${name}: ${value}`);
    if (args.fact) assert.match(details.textContent, /really on offer\?[\s\S]*Exactly as sent:/, "the plain words stand first");
    const unopened = dialog.children.filter((c) => c !== details).map((c) => c.textContent).join(" ");
    assert.doesNotMatch(unopened, /ask_all|ask_owner|note_reply|genuine|marzahn/, name);
  }
});

// ---- 2. a unit label is left out of the look-up ----
const house = (label) => [{ id: "a1", label, district: "Friedrichshain", at: [13.43, 52.51] }];

// BH-003, BH-017
test("a unit label with its number is not sent to the register, and the page says what it left out", LIMIT, () => {
  const lines = [["Karl-Marx-Allee 90 WE 12", "Karl-Marx-Allee 90", "WE 12"], ["Turmstraße 21, Wohnung 3", "Turmstraße 21", "Wohnung 3"],
    ["Turmstraße 21 flat 5", "Turmstraße 21", "flat 5"], ["Leipziger Straße 47, Whg. Nr. 7", "Leipziger Straße 47", "Whg. Nr. 7"],
    ["Oranienstraße 25, apartment 4, 10999 Berlin", "Oranienstraße 25", "apartment 4"]];
  for (const [line, street, unit] of lines) {
    const state = addText(createState(), line);
    assert.equal(state.history.length, 1, line);
    const flat = state.flats.at(-1);
    assert.equal(flat.query.split(",")[0], street, line);
    assert.doesNotMatch(flat.query, /WE|Wohnung|flat|Whg|apartment/, line);
    assert.equal(flat.name, street, line);
    const there = found(state, flat.id, house(`${street}, 10243 Berlin`));
    assert.match(there.notice, new RegExp(`You typed ${unit.replace(/\./g, "\\.")}, so I took the house\\.`), line);
  }
});

// BH-003
test("a floor named by its label after the house sets the floor", LIMIT, () => {
  const flat = addText(createState(), "Turmstraße 21, floor 3").flats.at(-1);
  assert.deepEqual([flat.query, flat.fix], ["Turmstraße 21", { floor: 3 }]);
});

// ---- 3. the line that stands while an action runs ----
/** A panel that follows a thread of the kit: `status(text, type)` writes there as runtime/ui.js writes its status line. */
function panel(t) {
  documentOf(t);
  let observers = [];
  standIn(t, "MutationObserver", class {
    constructor(seen) { this.seen = seen; observers.push(this); }
    observe(node) { node.seen = () => this.seen([]); }
    disconnect() {}
  });
  const answers = new Answers(() => undefined, () => "list", () => {});
  answers.paint = () => {};
  const before = AssistantMount.answers;
  AssistantMount.answers = answers;
  t.after(() => (AssistantMount.answers = before));
  const thread = new El(), bar = new El();
  bar.dataset.turnActive = "true";
  answers.watch(thread, bar);
  answers.begin("Can I bring my cat?");
  let node = null, words = null;
  return {
    answers,
    status(text, type = "tool.started") {
      if (!node) {
        node = new El();
        node.className = "ns-msg bot ns-turn-status";
        words = new El("span");
        words.className = "ns-turn-status-text";
        node.append(words);
        node.dataset.statusType = type;
        words.textContent = text;
        thread.append(node);
      } else {
        node.dataset.statusType = type;
        words.textContent = text;
      }
    },
    line: () => words.textContent,
  };
}
// changed by plan D of 2026-12-25: each phrase says whom it asks, or that this page does it, and why
const PHRASES = {
  get_comparison: "Reading your flats on this page, to compare them", show_on_map: "Opening the figure on this page, so you can see it",
  add_listing: "Asking the city of Berlin for this address", set_demand: "Ranking your flats on this page again, by what matters to you",
  ask_owner: "Looking on this page for whom to ask about this flat", ask_all: "Looking on this page for whom to ask about your flats",
  check_listing: "Checking the listing on this page against the data of the city of Berlin", write_message: "Writing the message to the owner on this page, for you to send",
  note_reply: "Reading the owner's reply on this page, to see what it answers", address_facts: "Asking the city of Berlin for the figures of this address",
  check_unit: "Asking another site about the flat", book_viewing: "Asking another site for a viewing",
  ask_registration_guide: "Preparing your question to the registration guide on this page", check_landlord_contact: "Preparing your question to the landlords desk on this page",
  get_landlord_facts: "Preparing your question to the landlords desk on this page",
  rent_check: "Working out the rent check on this page", rent_ask: "Preparing your question to the owner on this page",
  rent_asking_rents: "Preparing your question to GUTHMANN, a public source, on this page", rent_note: "Working out the rent check on this page again",
};
const kitName = (tool) => tool.split(/_/).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

test("while an action runs the panel says in plain words what happens, for all nineteen actions", LIMIT, (t) => {
  const page = panel(t);
  assert.equal(Object.keys(PHRASES).length, 19); // three that ask another site, four of the rent check: plans B and C of 2026-12-25
  assert.ok([...actions.keys()].every((name) => PHRASES[name]), "every action of this page has a phrase");
  for (const [name, phrase] of Object.entries(PHRASES)) {
    page.status(`Running ${kitName(name.startsWith("check_unit") || name === "book_viewing" ? name : `website_${name}`)}…`);
    assert.equal(page.line(), phrase, name);
  }
});

test("an action without a phrase, a line that names an agent and the kit's own lines name the model that is asked", LIMIT, (t) => {
  const page = panel(t);
  for (const [text, type, line] of [["Running Website Something New…", "tool.started", "Asking the free AI model what to do next"], ["Flatwing Guide is working…", "agent.started", "Asking the free AI model what you mean"],
    ["Website Ask Owner finished; reviewing the result…", "tool.completed", "Asking the free AI model to write the answer"], ["Website Ask Owner could not complete; continuing with available results…", "tool.failed", "Asking the free AI model to write the answer"]]) {
    page.status(text, type);
    assert.equal(page.line(), line, text);
  }
  page.status("Planning your request…", "turn.started");
  assert.equal(page.line(), "Asking the free AI model what you mean");
});

/** One call of the runtime's question before an action, with the company card when `cards` is given. */
async function reviewed(t, page, action, args, { cards = [], answer }) {
  pageIn(t, createState()).state;
  connect({ get: () => createState(), update() {}, cards: async () => cards });
  const during = [];
  t.mock.method(AssistantMount, "openDialog", (content, resolve) => {
    during.push(page.line());
    resolve(answer);
  });
  await AssistantMount.review([{ action, origin: "https://flatwing.example", effect: "irreversible", arguments: args }]);
  return during;
}

test("the panel says that it waits for the visitor's yes, and after Send it whom it asks", LIMIT, async (t) => {
  const cards = [{ name: "Lindenhof Homes", domain: "lindenhof.example", sentence: "Flats WS-101: Are pets allowed?" }];
  const page = panel(t);
  page.status("Flatwing Guide is working…", "agent.started");
  const during = await reviewed(t, page, "ask_owner", { flat: "kreuzberg", fact: "pets" }, { cards, answer: true });
  assert.deepEqual(during, ["Waiting for your yes to ask Lindenhof Homes"]);
  assert.equal(page.line(), "Asking Lindenhof Homes, after your yes");
  page.status("Running Website Ask Owner…");
  assert.equal(page.line(), "Asking Lindenhof Homes, after your yes", "the kit's line for the same call does not take its place");
  page.status("Website Ask Owner finished; reviewing the result…", "tool.completed");
  assert.equal(page.line(), "Asking the free AI model to write the answer");
  page.status("Running Website Get Comparison…");
  assert.equal(page.line(), PHRASES.get_comparison);
});

test("after Do not send the panel no longer waits for a yes", LIMIT, async (t) => {
  const page = panel(t);
  page.status("Running Website Ask All…");
  await reviewed(t, page, "ask_all", { fact: "pets" }, { answer: false });
  assert.equal(page.line(), PHRASES.ask_all);
});

test("while the kit's own card waits, the panel says that it waits for the visitor's yes", LIMIT, async (t) => {
  const page = panel(t);
  page.status("Running Check Unit…");
  let press;
  const kept = AssistantMount.defaultConsent;
  AssistantMount.defaultConsent = () => new Promise((done) => (press = done));
  t.after(() => (AssistantMount.defaultConsent = kept));
  const asked = AssistantMount.consent({ peerLabel: "Lindenhof Homes" });
  assert.equal(page.line(), "Waiting for your yes to ask Lindenhof Homes");
  press("decline");
  await asked;
  assert.equal(page.line(), PHRASES.check_unit);
});

// ---- 4. a message the assistant wrote itself ----
const LABEL = "Written by the assistant. Read it before you send it.";

/** The blocks under an answer that runs, after write_message with this question. The answer quotes the German text. */
async function written(t, question, meaning) {
  pageIn(t, createState());
  documentOf(t);
  const host = new El(), answers = new Answers(() => undefined, () => "list", () => {});
  answers.running = { host, messages: [] };
  connect({ get: () => createState(), update() {}, wrote: (messages) => answers.write(messages) });
  const out = await run("write_message", { flat: "marzahn", question, meaning });
  host.append(Object.assign(new El("p"), { own: out.german }));
  answers.finish(answers.running);
  return { out, block: host.children.at(-1) };
}

// BH-010
test("a message that is not one of the fixed questions says that the assistant wrote it, above the text, with its meaning under it", LIMIT, async (t) => {
  // Changed by the review of pull request 20: an own question about money is refused, so this one asks about the kitchen
  const own = "Ist eine Einbauküche dabei?";
  const meaning = "Is there a fitted kitchen?"; // Changed by review 17 round 4: an own question carries its English meaning
  const { out, block } = await written(t, own, meaning);
  const lines = block.children.map((c) => c.textContent);
  const at = lines.indexOf(out.german);
  assert.ok(at > 0, "the German text stands in the block, also where the answer quotes it");
  assert.equal(lines[at - 1], LABEL);
  // Changed by the review of pull request 20: a line that names the English as the assistant's claim stands between them
  assert.equal(lines[at + 1], "What the assistant says this means. Not a checked translation.");
  assert.match(lines[at + 2], /^Hello, I have a question about flat /);
  assert.ok(lines[at + 2].includes(meaning), "the English meaning stands under the German words");
  assert.doesNotMatch(lines[at + 2], /Your own question/);
});

// BH-010
test("a fixed question keeps its look", LIMIT, async (t) => {
  const { out, block } = await written(t, "pets");
  assert.deepEqual(block.children.map((c) => c.textContent).slice(0, 3), ["Message for Marzahn", out.meaning, "Copy the message"]);
  assert.ok(!block.textContent.includes(LABEL));
});

// ---- 5. one line that asks for money or an ID ----
// BH-035
test("a line with an amount and a demand to pay or to send an ID is read by the page's own checks", LIMIT, () => {
  const table = [
    ["Please send 500 € before viewing, I am abroad.", "look", "money_before_viewing"],
    ["Überweisen Sie 300 € Kaution vor der Besichtigung", "look", "money_before_viewing"],
    ["Please send a copy of your ID and 200 € before the viewing", "look", "id_before_viewing"],
    ["Should I send 500 € before viewing?", "assistant"],
    ["Is it normal that I have to transfer 300 € before the viewing", "assistant"],
    ["Can you pay the deposit for the flat for me?", "assistant"],
    ["I have 900 € per month", "assistant"],
  ];
  for (const [line, route, sign] of table) {
    assert.equal(routeOf(createState(), line), route, line);
    const state = addText(createState(), line);
    assert.equal(state.history.length, sign ? 1 : 0, line);
    if (!sign) continue;
    const flat = state.flats.at(-1);
    assert.equal(flat.text, line);
    assert.equal(flat.looking, undefined, "no address: nothing goes to the register");
    const check = checkFlat(flat);
    assert.equal(check.level, "hard", line);
    assert.ok(check.signs.some((s) => s.check === sign), line);
  }
});

// ---- 6. two pins ----
const DAY = "2026-12-22";

// BH-009
test("get_comparison still names the company of a flat that has its answer", LIMIT, async (t) => {
  const answered = partnerSaid(createState(), "pets", [{ flat: "kreuzberg", value: "yes", source: "site", by: "Lindenhof Homes", label: "from their site", date: DAY }], []);
  pageIn(t, answered);
  assert.equal(answered.flats.find((f) => f.id === "kreuzberg").got?.pets?.by, "Lindenhof Homes", "premise: the answer is there");
  const row = (await run("get_comparison")).ranking.find((r) => r.id === "kreuzberg");
  assert.deepEqual([row.company, row.ask], ["Lindenhof Homes", "its company can be asked after you agree"]);
});

// D-017
test("when every flat has a red warning and is ruled out, the list says that no flat is left", LIMIT, () => {
  const pay = "Bitte vor der Besichtigung die Kaution überweisen.";
  let state = setWeight(createState(), "quiet", 1);
  state = { ...state, at: "list", flats: state.flats.map((f) => ({ ...f, text: pay, facts: { ...f.facts, genuine: { value: false } } })) };
  assert.ok(state.flats.every(hardSign), "premise: red");
  assert.ok(ranking(state).every((r) => r.out), "premise: ruled out");
  const html = listView(state);
  assert.match(html, /No flat is left/);
  assert.doesNotMatch(html, /Every flat left here has a red warning/);
});

// ---- 7. the start's headline keeps its place while the assistant is offered ----
/** The real page on a stand-in document. The room above the headline is what the browser would work out: 212 px. */
async function startPage(t) {
  const made = {}, listeners = {}, measured = [];
  const element = (id) => Object.assign(new El(), { id, style: {}, value: "", innerHTML: "", textContent: "", placeholder: "", closest: () => null, focus() {}, removeAttribute() {}, scrollIntoView() {} });
  const byId = (id) => (made[id] ??= element(id));
  const brand = element("brand"), body = element("body");
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body, head: element("head"), activeElement: body, getElementById: byId,
    querySelector: (s) => (s === "#land .brand" ? brand : /^#[\w-]+$/.test(s) ? byId(s.slice(1)) : element()),
    querySelectorAll: () => [], createElement: () => element(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const kept = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = {
    document, window: globalThis, sessionStorage: kept(), localStorage: kept(),
    location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/index.html", pathname: "/", search: "", hash: "" },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }),
    getComputedStyle: () => {
      measured.push(byId("free-ask").innerHTML + byId("free-words").textContent);
      return { marginBottom: "212px" };
    },
  };
  for (const [name, value] of Object.entries(globals)) standIn(t, name, value);
  await import("../js/ui/dom.js?r17=start");
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
  await settle();
  return {
    brand, measured,
    async type(text) {
      byId("q").value = text;
      for (const listener of listeners.input ?? []) listener({ type: "input", target: byId("q"), preventDefault() {} });
      await settle();
    },
    offered: () => byId("free-ask").innerHTML,
  };
}

test("while the assistant is offered on the start, the room above the headline stays as it was", LIMIT, async (t) => {
  const page = await startPage(t);
  await page.type("How loud is it at night");
  assert.notEqual(page.offered(), "", "premise: the offer stands");
  assert.equal(page.brand.style.marginBottom, "212px");
  await page.type("How loud is it at night there");
  assert.deepEqual(page.measured, [""], "measured once, before the offer's lines were written");
  await page.type("Karl-Marx-Allee 90");
  assert.equal(page.offered(), "");
  assert.equal(page.brand.style.marginBottom, "", "without the offer the page lays itself out again");
});
