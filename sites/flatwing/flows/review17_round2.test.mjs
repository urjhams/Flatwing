// Review round 2 on pull request 17 and the official check: what the dialog holds, what a unit label does, what the
// panel says while an action runs, who wrote a message, and a few more. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { Answers, AssistantMount } from "../js/ui/assistant.js";
import { addText, createState, found } from "../js/ui/store.js";

const LIMIT = { timeout: 5_000 };
const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => actions.get(name).execute(args);

/** A page in this state. The list of companies can be read, the city cannot. */
function pageIn(t, state) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).endsWith("data/owners.json") ? { ok: true, json: async () => OWNERS } : { ok: false, json: async () => ({}) });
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
  assert.deepEqual(irreversible.map((a) => a.name).sort(), ["ask_all", "ask_owner", "note_reply"]);
  const sample = { flat: "marzahn", fact: "genuine", reply: "Ja, die Wohnung ist frei." };
  for (const { name, inputSchema } of irreversible) {
    const args = Object.fromEntries(inputSchema.required.map((key) => [key, sample[key]]));
    AssistantMount.openDialog(AssistantMount.dialogContent({ action: name, origin: "https://flatwing.example", effect: "irreversible", arguments: args }), () => {});
    const dialog = body.children.at(-1);
    const details = dialog.find((n) => n.tag === "details");
    assert.equal(details.open, false, name);
    const line = details.children.at(-1).textContent;
    assert.equal(line, `Exactly as sent: ${name} ${JSON.stringify(args)}`);
    for (const value of Object.values(args)) assert.ok(line.includes(JSON.stringify(value)), `${name}: ${value}`);
    assert.match(details.textContent, /really on offer\?[\s\S]*Exactly as sent:/, "the plain words stand first");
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
