// Three seams of decision D-017 (a flat with a hard sign is never first or best): the headline of a flat's page, the
// order of the ranking with "Last place.", and what an agent is told about that order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addText, checkFlat, confirm, createState, open, ranking } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { flatView, tabs } from "../js/ui/views/flat.js";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";

const LIMIT = { timeout: 5_000 };
const DAY = "2026-12-25";
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
const change = (state, id, more) => ({ ...state, flats: state.flats.map((f) => (f.id === id ? { ...f, ...more(f) } : f)) });
const headline = (state, id) => words(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(flatView(open(state, id)))[1]);
const PRAISE = /quiet|sun|cheapest|bedroom/i;

// Each way a flat turns red without the floor: what its text or an answer says.
const RED = {
  money_before_viewing: { text: "Bitte vor der Besichtigung die Kaution überweisen." },
  viewing_fee: { text: "Die Besichtigung kostet 50 €." },
  key_by_post: { text: "Den Schlüssel schicken wir per Post." },
  booking_payment: { text: "Bitte zahlen Sie die Kaution über Booking.com." },
  id_before_viewing: { text: "Bitte senden Sie eine Kopie Ihres Ausweises vor der Besichtigung." },
  commission: { text: "Provision an Lindenhof Homes: 2 Monatsmieten.", company: { name: "Lindenhof Homes", onList: true, knows: true, date: DAY } },
  other_listing: { otherListing: DAY },
  company_unknown: { company: { name: "Lindenhof Homes", onList: true, knows: false, date: DAY } },
};

// Each fact that makes the headline say something else: without a red sign, the words it leads to.
const night = (night_db) => (f) => ({ facts: { ...f.facts, night_db: { value: night_db } } });
const bare = (more = {}) => (f) => ({ facts: { monthly_eur: f.facts.monthly_eur }, sample: false, city: {}, info: undefined, got: {}, ...more });
const BRANCHES = [
  ["loud on the yard", (f) => ({ ...night(55)(f), got: { side: { value: "yard" } } }), /still loud there/],
  ["loud", (f) => ({ ...night(55)(f), got: {} }), /gets the street/],
  ["side without noise", bare({ got: { side: { value: "yard" } } }), /on the yard side/],
  ["quiet", night(40), /^Sleep in the quiet/],
  ["quiet, sun on the street", (f) => ({ ...night(40)(f), info: { ...f.info, sun: [1, 8] } }), /sun is on the street side/],
  ["no noise figure", bare({ city: { noise: { value: null } } }), /no night noise figure/],
  ["cheapest", bare(), /^The cheapest/],
  ["nothing known", (f) => ({ ...bare()(f), facts: {} }), /^So where is the bedroom/],
];

// BH-025
test("a flat with a hard sign has its warning as the headline, never praise, whatever else is known", LIMIT, () => {
  // Marzahn has no hard sign of its own and the lowest rent, so every branch can be reached with it.
  const start = createState();
  for (const [branch, facts, without] of BRANCHES) {
    const plain = change(start, "marzahn", (f) => ({ ...facts(f) }));
    assert.match(headline(plain, "marzahn"), without, `premise: ${branch}`);
    for (const [name, red] of Object.entries(RED)) {
      const state = change(plain, "marzahn", () => red);
      const sign = checkFlat(flatOf(state, "marzahn")).signs.find((s) => s.kind === "hard");
      assert.equal(sign?.check, name, `premise: ${branch}, ${name}`);
      assert.equal(headline(state, "marzahn"), sign.says, `${branch}, ${name}`);
      assert.doesNotMatch(headline(state, "marzahn").replace("The listing", ""), PRAISE, `${branch}, ${name}`);
    }
  }
});

// BH-034
test("a red floor keeps its headline, and a question the visitor said yes to counts as a warning", LIMIT, () => {
  assert.equal(headline(createState(), "karlshorst"), "The listing names a floor that isn't there.");
  const asked = change(createState(), "marzahn", () => ({ text: "Wohnung. Provision: 2 Monatsmieten." }));
  const [question] = checkFlat(flatOf(asked, "marzahn")).ask;
  assert.equal(headline(confirm(asked, "marzahn", question.id), "marzahn"), "A commission is asked. Ask who it is for before you pay anything.");
});

const unknown = RED.company_unknown;
// Three flats and an added one: Kreuzberg has no warning, Karlshorst is red, Marzahn's company does not know it, and
// the added flat is ruled out by a wish that must hold.
function fourGroups(notOurs = ["marzahn"]) {
  let state = addText(createState(), "Turmstraße 21, 10559 Berlin");
  const added = state.flats.at(-1).id;
  state = { ...state, flats: state.flats.map((f) => ({ ...f, aside: false })) };
  state = change(state, added, (f) => ({ facts: { ...f.facts, genuine: { value: false } } }));
  for (const id of notOurs) state = change(state, id, () => unknown);
  return { state, added };
}
/** The names of the flats whose row in "Ask all" says it is in the last place. */
const saidLast = (state) => [...allView({ ...state, all: { fact: "side", fixed: true, cards: [], notes: [], sending: null } }).matchAll(/data-flat="([^"]+)"[\s\S]*?<\/section>/g)]
  .filter(([lane]) => lane.includes("Last place.")).map(([, id]) => id);

// BH-034
test("a flat its company does not know stands last, after the flats a wish rules out and the red ones", LIMIT, () => {
  const { state, added } = fourGroups();
  assert.deepEqual(ranking(state).map((r) => r.id), ["kreuzberg", "karlshorst", added, "marzahn"]);
  assert.deepEqual([...tabs(state).matchAll(/<i>(.*?)<\/i>/g)].map(([, no]) => no), ["1", "-", "-", "-"]);
});

test("Last place. is said only of the flat that is last, also where two companies do not know their flat", LIMIT, () => {
  for (const notOurs of [["marzahn"], ["marzahn", "kreuzberg"]]) {
    const { state } = fourGroups(notOurs);
    assert.deepEqual(saidLast(state), [ranking(state).at(-1).id], String(notOurs));
  }
});

// BH-025
test("get_comparison says the order it really gives: the flat its company does not know after the ruled out ones", LIMIT, async (t) => {
  const before = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, json: async () => [] });
  const { state, added } = fourGroups();
  const found = new Map();
  registerActions({ register: (a) => found.set(a.name, a) });
  connect({ get: () => state, update: () => {} });
  t.after(() => ((globalThis.fetch = before), connect(null)));
  const out = await found.get("get_comparison").execute({});
  assert.deepEqual(out.ranking.map((r) => r.id), ["kreuzberg", "karlshorst", added, "marzahn"]);
  assert.equal(out.order, "Best first by demand, then flats with a warning, ruled out, and last not known to their company. Open counts in the middle.");
});
