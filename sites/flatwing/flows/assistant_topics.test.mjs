// Order of 27 December 2026, item A2 (D-030): the assistant knows what the tiles show. "Where would I park my bike and is
// the area okay for my kids?" was answered with "I do not know" about Kitas while the tile showed 19 Kitas. Every line
// here is the page's own, so it is read from the page and not from the model. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { ASKS_SAFETY, flatLines, wishLines } from "../js/ui/answer_first.js";
import { addText, createState, learned, open } from "../js/ui/store.js";
import { checkedReply, guardReplies, turnLlm } from "../js/ui/turn.js";
import { tileWords } from "../js/ui/views/city.js";

const LIMIT = { timeout: 8000 };
const LISTING = "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 890 €\nNebenkosten: 100 €\nHeizkosten: 60 €\nWohnfläche: 58 m²\n3. OG";
const WFS = "https://gdi.berlin.de/services/wfs";
const OSM = "© OpenStreetMap contributors (ODbL), supermarkets and grocery shops in Berlin";
const POLICE = "Police Berlin, Kriminalitätsatlas, https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";
const year = (robbery, breakIns, bikes, kiez) => ({ 2025: {
  "Straßenraub, Handtaschen-raub": robbery, "Wohnraumeinbruch": breakIns, "Fahrraddiebstahl": bikes, "Kieztaten": kiez,
} });
const CITY = {
  kitas: { value: 7, source: `City of Berlin, layer kita:kita, ${WFS}`, date: "2026-12-26" },
  school: { value: { name: "Musterschule", metres: 611 }, source: `City of Berlin, layer schulen:schulen_esb and schulen:schulen, school year 2026/27, ${WFS}`, date: "2026/27" },
  shops: { value: [{ name: "Testmarkt", metres: 137 }], source: OSM, date: "2026-12-23" },
  parks: { value: [{ name: "Probepark", metres: 243 }], source: `City of Berlin, layer gruenanlagen:gruenanlagen, date it was read, ${WFS}`, date: "2026-12-26" },
  crime: {
    area: { value: { name: "Karlshorst", years: year(37, 210, 500, 1600), rank: { of: 143, higher: {} } }, source: POLICE, date: "2025" },
    berlin: { value: { name: "Berlin", years: year(124, 272, 843, 3174) }, source: POLICE, date: "2025" },
  },
};

/** An added flat, open, with what the city answered about it. */
function home(city = CITY, { listing = LISTING, asking = false } = {}) {
  const state = addText(createState(), listing);
  const { id } = state.flats.find((f) => !f.sample);
  const looked = learned(state, id, city, asking);
  return open({ ...looked, flats: looked.flats.map((f) => (f.sample ? f : { ...f, looking: false })) }, id);
}
const flatOf = (state) => state.flats.find((f) => f.id === state.at);
const sample = (id) => open(createState(), id);
const all = () => open(createState(), "list");
/** The page's lines about the open flat, for one question. */
const lines = (question, state = home()) => flatLines(flatOf(state), question);
const answer = (question, state) => lines(question, state).join("\n");
const said = (state, question, reply, turn = { visit: {} }) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));
/** The number on a tile, or in its label: the answer and the tile never differ. */
const onTile = (flat, id) => { const { value, label } = tileWords(flat, id); return /\d[\d,.]*/.exec(`${value} ${label}`)[0]; };
const has = (text, number) => new RegExp(`(?<![\\d,.])${number.replace(".", "\\.")}(?![\\d]|[,.]\\d)`).test(text);

// No tool, layer or web address, and no "the tile says" (D-030).
const INSIDE = /\blayer\b|https?:|\.xlsx|kita:kita|schulen:|gruenanlagen:|website_|the tile/i;
const KITAS = /\b7 Kitas\b/, SCHOOL = /Musterschule[^\n]*\b611 m\b/, SHOP = /Testmarkt[^\n]*\b137 m\b/, PARK = /Probepark[^\n]*\b243 m\b/;
const BIKES = /(?:bike|bicycle)[^\n]*(?:theft|stolen)|(?:theft|stolen)[^\n]*(?:bike|bicycle)/i, POLICE_SAYS = /police/i;
const NOBODY = /nobody (?:here )?knows|no (?:source|listing|one)\b[^.]*\b(?:says|knows|tells|has)|(?:is|are) not known|not known whether|(?:does|do) not (?:say|know)|says nothing|we do not know/i;
const WHO = /\b(?:owner|landlord|company|building manager|house manager|viewing)\b/i;

function sayEach(questions, ...expected) {
  for (const question of questions) {
    const text = answer(question);
    for (const one of expected) assert.match(text, one, `${question} -> ${text || "(no line)"}`);
    assert.doesNotMatch(text, INSIDE, question);
  }
}

// ---- Kitas, schools and children ----
// BH-076
test("a question about Kitas, English or German, gets the count the tile shows, with its source and date", LIMIT, () => {
  assert.equal(tileWords(flatOf(home()), "kids").value, "7 Kitas");
  sayEach(["How many Kitas are nearby?", "Is there a daycare near here?", "Is there a kindergarten close by?", "Wie viele Kitas gibt es hier?", "Gibt es eine Kita in der Nähe?"], KITAS, /Berlin/, /2026/);
});
// BH-076
test("a question about a school gets the school of this address with its metres", LIMIT, () => {
  sayEach(["Is there a school nearby?", "How far is the primary school?", "Gibt es eine Schule in der Nähe?", "Wie weit ist die Grundschule?"], SCHOOL, /Berlin/, /2026/);
});
// BH-076
test("a question about children gets the Kitas of the tile", LIMIT, () => {
  sayEach(["Is the area okay for my kids?", "Is this a good place for a child?", "We have children. Does the area work?", "Ist die Gegend gut für Kinder?", "Passt das für unsere Familie mit Kind?"], KITAS);
});
// BH-076
test("children are not pets: a question about kids raises nothing about pets", LIMIT, () => {
  for (const question of ["Is the area okay for my kids?", "Is it good for my children?", "Ist die Gegend gut für Kinder?"]) {
    assert.doesNotMatch(answer(question), /\bpets?\b|haustier/i, question);
  }
});

// ---- groceries ----
// BH-076
test("a question about shopping gets the nearest shop of the tile, from OpenStreetMap with its date", LIMIT, () => {
  assert.equal(tileWords(flatOf(home()), "food").value, "137 m");
  sayEach(["Where can I buy groceries?", "Is there a supermarket nearby?", "Are there shops close by?", "Gibt es Supermärkte?", "Wo kann ich einkaufen?", "Gibt es Lebensmittel in der Nähe?"], SHOP, /OpenStreetMap/, /2026/);
  assert.doesNotMatch(answer("Is there a supermarket nearby?"), /City of Berlin/);
});

// ---- parks ----
// BH-076
test("a question about a park or green gets the park of the tile with its date", LIMIT, () => {
  assert.equal(tileWords(flatOf(home()), "green").value, "243 m");
  sayEach(["Is there a park nearby?", "Are there parks or green spaces?", "Where can I go jogging in a park?", "Gibt es einen Park in der Nähe?", "Gibt es Grünflächen?"], PARK, /Berlin/, /2026/);
});
test("parking, park my bike and a street or floor with park in its name are no parks", LIMIT, () => {
  for (const question of ["Where would I park my bike?", "Where can I park my car?", "Is there parking?", "Is parking free here?", "Kann ich hier parken?", "Is the flat on Parkstraße?", "Has it got a parquet floor, or Parkett?"]) {
    assert.doesNotMatch(answer(question), /Probepark|\b243 m\b/, question);
  }
});

// ---- safety ----
// BH-076
test("a question whether the area is safe gets the police figure of the Safety tile, with its year", LIMIT, () => {
  const figure = onTile(flatOf(home()), "safety");
  for (const question of ["Is the area safe?", "Is it safe to walk here at night?", "Is this neighbourhood safe for my kids?", "Is there much crime here?", "Ist die Gegend sicher?", "Wie ist die Sicherheit hier?", "Gibt es hier viel Kriminalität?"]) {
    const text = answer(question);
    assert.match(text, POLICE_SAYS, `${question} -> ${text || "(no line)"}`);
    assert.ok(has(text, figure), `${question}: ${figure} of the tile in ${text}`);
    assert.match(text, /Berlin/, question);
    assert.match(text, /2025/, question);
    assert.doesNotMatch(text, INSIDE, question);
  }
});
// BH-076
test("a question about the area's safety is not answered with the scam paragraph again", LIMIT, () => {
  const paragraph = "No sign was found. That proves nothing. I cannot say whether a flat is safe. Is the flat really on offer?";
  for (const question of ["Is the area safe?", "Is the neighbourhood safe at night?", "Ist die Gegend sicher?"]) {
    const text = said(home(), question, `It is about average.\n\n${paragraph}`, { visit: { boiler: true } });
    assert.doesNotMatch(text, /No sign was found|proves nothing|really on offer/, question);
  }
});
test("a question whether the offer is safe to pay stays the scam one and gets no crime figure", LIMIT, () => {
  const paragraph = "No sign was found. That proves nothing. I cannot say whether a flat is safe. Is the flat really on offer?";
  for (const question of ["Is this flat safe to pay for?", "Is my deposit safe?", "Is it safe to send my ID?", "Is it safe to pay the deposit before the viewing?", "Ist es sicher, die Kaution zu zahlen?"]) {
    assert.doesNotMatch(answer(question), POLICE_SAYS, question);
    assert.match(said(home(), question, `Pay nothing yet.\n\n${paragraph}`, { visit: { boiler: true } }), /No sign was found/, question);
  }
});
test("the police group of the Safety tile is written in one place, and not a second time here", LIMIT, () => {
  assert.doesNotMatch(readFileSync(new URL("../js/ui/answer_first.js", import.meta.url), "utf8"), /Straßenraub|Kieztaten/);
});

// ---- bikes ----
// BH-076
test("a question about a bike gets the police figure for bike theft, against Berlin, with its year", LIMIT, () => {
  for (const question of ["Where would I park my bike?", "I have a bicycle. Is that a problem here?", "Are bikes stolen a lot here?", "Wo kann ich mein Fahrrad abstellen?", "Wo stelle ich mein Rad ab?"]) {
    const text = answer(question);
    assert.match(text, /(?:bike|bicycle)/i, `${question} -> ${text || "(no line)"}`);
    assert.match(text, /theft|stolen/i, question);
    assert.ok(has(text, "500") || has(text, "0.6"), `${question}: ${text}`);
    assert.match(text, POLICE_SAYS, question);
    assert.match(text, /Berlin/, question);
    assert.match(text, /2025/, question);
    assert.doesNotMatch(text, INSIDE, question);
  }
});
test("Rad inside another word is not a bike", LIMIT, () => {
  for (const question of ["Wie warm sind 20 Grad im Zimmer?", "Gibt es ein Radio?", "Is the radiator new?", "Wohnt Konrad hier?", "Is it on Gradestraße?"]) {
    assert.doesNotMatch(answer(question), BIKES, question);
  }
});

// ---- the order's own question, two topics ----
// BH-076
test("the question of 27 December gets the bike and the Kitas, on an added flat and on the sample with 19 Kitas", LIMIT, () => {
  const question = "Where would I park my bike and is the area okay for my kids?";
  sayEach([question], KITAS, BIKES);
  const kreuzberg = answer(question, sample("kreuzberg"));
  assert.match(kreuzberg, /\b19 Kitas\b/);
  assert.match(kreuzberg, BIKES);
  assert.doesNotMatch(answer(question), /Probepark/);
  const shown = said(home(), question, "I do not know about Kitas. I do not know where to put a bike.");
  assert.match(shown, KITAS, "the figure stands on the page although the model did not know it");
});
// BH-076
test("two topics in one question get both", LIMIT, () => {
  sayEach(["Is there a supermarket and a park nearby?", "Gibt es Supermärkte und einen Park?"], SHOP, PARK);
  sayEach(["How are the schools and the shopping?"], SCHOOL, SHOP);
});

// ---- a tile's figure that is not there ----
// BH-077
test("a figure the city did not give is said as missing, with why, and never made up", LIMIT, () => {
  const none = (source) => ({ value: null, source, date: "2026-12-26", reason: "the city did not answer" });
  const state = home({ kitas: none("City of Berlin"), school: none("City of Berlin"), shops: none(OSM), parks: none("City of Berlin") });
  for (const question of ["How many Kitas are nearby?", "Is there a supermarket nearby?", "Is there a park nearby?"]) {
    const text = answer(question, state);
    assert.match(text, /no figure|did not (?:answer|give)|not known/i, `${question} -> ${text || "(no line)"}`);
    assert.doesNotMatch(text, /\b0 (?:Kitas|m)\b|undefined|null|NaN/, question);
  }
});
// BH-077
test("a figure still on its way is said to be on its way", LIMIT, () => {
  const state = home({}, { asking: true });
  for (const question of ["How many Kitas are nearby?", "Is there a supermarket nearby?", "Is there a park nearby?", "Is the area safe?"]) {
    assert.match(answer(question, state), /still|being (?:asked|looked)/i, question);
  }
});

// ---- what nobody knows ----
const unknown = (questions, thing) => {
  for (const question of questions) {
    const found = lines(question).filter((line) => thing.test(line) && NOBODY.test(line));
    assert.equal(found.length, 1, `${question} -> ${answer(question) || "(no line)"}`);
    assert.match(found[0], WHO, `${question}: who can tell`);
    assert.equal(found[0].split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter((sentence) => NOBODY.test(sentence)).length, 1, found[0]);
  }
};
// BH-077
test("nobody knows of a bike room: one sentence says so and names who can tell", LIMIT, () => {
  unknown(["Is there a bike room?", "Where would I park my bike?", "Is there bicycle storage?", "Gibt es einen Fahrradkeller?", "Where would I park my bike and is the area okay for my kids?"], /bike|bicycle|fahrrad/i);
});
// BH-077
test("nobody knows of a cellar the listing says nothing of: one sentence, and who can tell", LIMIT, () => {
  unknown(["Is there a cellar?", "Does the flat have a basement storage room?", "Gibt es einen Keller?"], /cellar|basement|keller/i);
});
// BH-077
test("nobody knows of a lift the listing says nothing of: one sentence, and who can tell", LIMIT, () => {
  unknown(["Is there a lift?", "Is there an elevator?", "Gibt es einen Aufzug?"], /lift|elevator|aufzug/i);
});
test("where the listing does name the lift, the cellar or the bike room, the page never says that nobody knows", LIMIT, () => {
  for (const [named, question] of [["Aufzug vorhanden", "Is there a lift?"], ["Kein Aufzug", "Gibt es einen Aufzug?"], ["Kellerabteil vorhanden", "Is there a cellar?"], ["Fahrradkeller im Haus", "Is there a bike room?"]]) {
    const state = home(CITY, { listing: `${LISTING}\n${named}` });
    for (const line of lines(question, state)) assert.doesNotMatch(line, /(?:nobody|no source|no listing)[^.]*(?:lift|cellar|bike room)|(?:lift|cellar|bike room)[^.]*(?:not known|nobody knows)|listing says nothing/i, `${named}: ${line}`);
  }
});

// ---- across the flats ----
// BH-076
test("on All flats the choice by Kitas, shops, parks, safety or bikes uses the figures of the tiles", LIMIT, () => {
  const flat = (id) => createState().flats.find((f) => f.id === id);
  for (const [question, tile] of [
    ["Which of these flats is best for my kids?", "kids"], ["Welche Wohnung ist am besten für Kinder?", "kids"],
    ["Which flat is closest to a supermarket?", "food"], ["Which of these flats has a park nearest?", "green"],
    ["Which of these flats is in the safest area?", "safety"],
  ]) {
    const text = said(all(), question, "It depends.");
    for (const id of ["kreuzberg", "marzahn"]) {
      const figure = onTile(flat(id), tile), name = flat(id).name;
      assert.ok(text.split("\n").some((line) => line.includes(name) && has(line, figure)), `${question}: ${name} ${figure} in ${text}`);
    }
  }
  const bikes = said(all(), "Which of these flats is best for my bike?", "It depends.");
  assert.match(bikes, /Kreuzberg[^\n]*1,?149/);
  assert.match(bikes, /Marzahn[^\n]*182/);
});
test("a flat with a hard sign gets no figure of the city, whatever is asked", LIMIT, () => {
  for (const question of ["How many Kitas are nearby?", "Is there a supermarket nearby?", "Is the area safe?", "Where would I park my bike?"]) {
    assert.doesNotMatch(answer(question, sample("karlshorst")), /\b\d+ Kitas\b|\b\d+ m\b|police|theft/i, question);
  }
});

// ---- what goes to the model ----
/** The visitor's question as the model gets it, with the page's data under it. */
function sent(question, state = home()) {
  connect({ get: () => state });
  let got;
  turnLlm({ chat: (request) => (got = request) }).chat({ tools: [{ function: { name: "website_get_comparison" } }], messages: [{ role: "user", content: question }] });
  return got.messages[0].content;
}
// BH-076
test("the model gets the figures of the asked topics with the question", LIMIT, () => {
  for (const [question, ...expected] of [
    ["How many Kitas are nearby?", /7 Kitas/], ["Gibt es Supermärkte?", /Testmarkt/], ["Is there a park nearby?", /Probepark/],
    ["Is the area safe?", POLICE_SAYS], ["Where would I park my bike and is the area okay for my kids?", /7 Kitas/, BIKES],
  ]) for (const one of expected) assert.match(sent(question), one, question);
});
test("the model gets no figure of a topic that was not asked", LIMIT, () => {
  for (const question of ["Is it quiet?", "Is the rent fair?", "Can I bring my cat?"]) {
    assert.doesNotMatch(sent(question), /Kitas|Musterschule|Testmarkt|Probepark|police|theft/i, question);
    assert.match(sent(question), /\[Page data\]/, question);
  }
  assert.doesNotMatch(sent("How many Kitas are nearby?"), /Testmarkt|Probepark|theft/i);
});

// ---- repair round: a broad question, one shop figure ----
/** The page's own answer where the model said nothing (js/ui/turn.js guardReplies). */
async function standIn(question, state) {
  connect({ get: () => state });
  const engine = { runTurn: async () => ({ text: "" }), _makeCtx: () => ({}), history: [] };
  guardReplies(engine);
  return (await engine.runTurn(question)).text;
}
const BROAD = [
  "I have two kids and a bicycle. Would this place work for us?",
  "We have a child and a bike. Is this flat right for us?",
  "Would that work for a family with a bicycle?",
  "Wir haben zwei Kinder und ein Fahrrad. Passt diese Wohnung für uns?",
  "Ist das was für uns? Wir haben ein Kind und ein Rad.",
];
const addedWithNoise = () => home({ ...CITY, noise: { value: { quiet: 41, loud: 55 }, source: "Berlin noise map 2022", date: "2022" } }, { listing: `${LISTING}\nSchlafzimmer zum Hof` });
// BH-076
test("a broad question keeps the night and the bedroom side after the lines of its topics, three lines in all", LIMIT, async () => {
  for (const state of [sample("kreuzberg"), addedWithNoise()]) {
    for (const question of BROAD) {
      const found = lines(question, state), text = found.join("\n");
      assert.equal(found.length, 3, `${question} -> ${text}`);
      assert.match(found[0], /Kita/, question);
      assert.match(found[1], /bike|bicycle/i, question);
      assert.match(found[1], /bike room/i, "that nobody knows of a bike room stays");
      assert.match(found[2], /night noise/i, question);
      assert.match(found[2], /yard/i, question);
      assert.doesNotMatch(found[2], /the tile says/i, question);
      const shown = await standIn(question, state);
      // D-037: above the three lines that no model answered, below them one next step.
      const rowsShown = shown.split("\n");
      assert.match(rowsShown[0], /^This page: The AI model gave no answer/, shown);
      assert.match(rowsShown.at(-1), /^This page: Next: /, shown);
      assert.equal(rowsShown.slice(1, -1).filter((line) => line.startsWith("This page: ")).length, 3, shown);
      assert.match(shown, /night noise/i, question);
    }
  }
});
// BH-076
test("a broad question about one topic gets that line first and at most three in all", LIMIT, () => {
  const found = lines("We have two kids. Would this place work for us?", sample("kreuzberg"));
  assert.equal(found.length, 3, found.join("\n"));
  assert.match(found[0], /19 Kitas/);
  assert.match(found[1], /night noise/i);
  assert.match(found[2], /month/i);
});
test("a narrow question gets only its own topics, and a flat with a hard sign no figure", LIMIT, () => {
  for (const question of ["Is the area okay for my kids?", "Do the shops work for you on Sundays?", "Is there a park nearby?"]) {
    assert.doesNotMatch(answer(question, sample("kreuzberg")), /night noise|a month/i, question);
  }
  assert.doesNotMatch(answer(BROAD[0], sample("karlshorst")), /night noise|a month|Kitas|theft/i);
});

// BH-076
test("the model's figures are those of the last question, not of an earlier one", LIMIT, () => {
  const state = home();
  connect({ get: () => state });
  let got;
  turnLlm({ chat: (request) => (got = request) }).chat({ tools: [{ function: { name: "website_get_comparison" } }], messages: [
    { role: "user", content: "Is there a park nearby?" }, { role: "assistant", content: "Yes." }, { role: "user", content: "How many Kitas are nearby?" },
  ] });
  assert.match(got.messages[2].content, /7 Kitas/);
  assert.doesNotMatch(got.messages[2].content, /Probepark/);
  assert.equal(got.messages[0].content, "Is there a park nearby?");
});

// BH-076
test("a sample has one distance to the nearest shop: tile, answer, comparison, model and ranking give the same", LIMIT, async () => {
  const actions = {};
  registerActions({ register: (action) => (actions[action.name] = action.execute) });
  const wanting = (state) => ({ ...state, wants: { groceries: 1 } });
  const state = wanting(all());
  connect({ get: () => state, figures: () => {} });
  const compared_ = await actions.get_comparison({});
  const byChoice = wishLines(state, "groceries").join("\n");
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const flat = state.flats.find((f) => f.id === id), tile = tileWords(flat, "food");
    const metres = Number(/\d+/.exec(tile.value)[0]);
    assert.equal(flat.facts.supermarket_m.value, metres, `${id}: the ranking's figure is the tile's`);
    assert.equal(flat.info.shop, tile.label.replaceAll("&amp;", "&").replaceAll("&#38;", "&"), `${id}: and the shop's name`);
    const row = compared_.ranking.find((r) => r.id === id);
    if (id === "karlshorst") continue; // a hard sign: no figure in an answer
    assert.match(String(row.figures.shop), new RegExp(`^${metres} m\\b`), id);
    assert.match(answer("Is there a supermarket nearby?", wanting(sample(id))), new RegExp(`\\b${metres} m\\b`), id);
    assert.match(sent("Is there a supermarket nearby?", sample(id)), new RegExp(`\\b${metres} m\\b`), id);
    assert.doesNotMatch(sent("Is there a supermarket nearby?", sample(id)), new RegExp(`shop (?!${metres} m)\\d+ m`), id);
    assert.match(byChoice, new RegExp(`${flat.name} ${metres} m\\b`), id);
  }
  assert.equal(wishLines(state, "groceries")[0].indexOf("Kreuzberg") < wishLines(state, "groceries")[0].indexOf("Marzahn"), true);
});

// ---- repair round 2: the area's safety in any words, money at the door, the bike room across flats ----
const gets = (question, state) => {
  const text = answer(question, state);
  assert.ok(has(text, onTile(flatOf(state), "safety")) && /police/i.test(text), `${question} -> ${text || "(no line)"}`);
  assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
};
// BH-076
test("a question whether a district, a place or living there is safe gets the figure of the Safety tile", LIMIT, () => {
  for (const question of [
    "Is Kreuzberg safe?", "Is Marzahn dangerous?", "Ist Neukölln sicher?", "Is it safe to live there?", "How safe is this place?",
    "Is it safe there?", "Is it safe for a woman to walk home alone?", "Ist es sicher, dort zu wohnen?", "Wie sicher ist es dort?",
    "Is Karl-Marx-Allee safe?", "Which is the safest?", "Is it safe to live in a rented flat there?",
  ]) gets(question, sample("kreuzberg"));
});
// BH-076
test("a question whether it is safe for the children gets the Safety figure and the Kitas", LIMIT, () => {
  for (const question of ["Is it safe for my kids?", "Is it safe for children?", "Ist es sicher für meine Kinder?"]) {
    gets(question, sample("kreuzberg"));
    assert.match(answer(question, sample("kreuzberg")), /19 Kitas/, question);
  }
});
// BH-076
test("on All flats the safest flat is picked by the police figures", LIMIT, () => {
  const flat = (id) => createState().flats.find((f) => f.id === id);
  for (const question of ["Which of these is the safest?", "Which flat is safest?", "Welche Wohnung ist am sichersten?", "Which one is safer?"]) {
    const text = said(all(), question, "It depends.");
    for (const id of ["kreuzberg", "marzahn"]) {
      assert.ok(text.split("\n").some((line) => line.includes(flat(id).name) && has(line, onTile(flat(id), "safety"))), `${question}: ${id} in ${text}`);
    }
  }
});
// BH-076
test("a question about signing, sending money or details stays the scam one, with here or there in it", LIMIT, () => {
  for (const question of [
    "Is it safe to sign the contract here?", "Is it safe to give them my bank details here?", "Ist es sicher, hier zu unterschreiben?",
    "Is it safe to wire the rent here?", "Is it safe to book it here without a viewing?", "Is it safe to reserve it there?",
    "Is it safe to apply here with my SCHUFA?", "Is it safe to share my salary slips with the landlord there?", "Ist es sicher, hier den Mietvertrag zu unterzeichnen?",
    "Ist es sicher, dort mein Konto anzugeben?", "Ist Vorkasse hier sicher?", "Is it safe to give my IBAN for this place?",
    "Is it safe to hand over cash for the keys there?", "Is it safe to agree to it here without seeing it?", "Is it safe to rent it here?",
    "Ist es sicher, hier eine Anzahlung zu leisten?",
  ]) {
    assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
    assert.equal(ASKS_SAFETY.test(question), true, `${question}: the scam question`);
  }
});
test("a safe as a strongbox and being sure are no questions about the area", LIMIT, () => {
  for (const question of ["Is there a safe in the flat?", "Are you sure?", "Bist du sicher?"]) {
    assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
  }
});

// BH-077
test("on All flats a question about a bike room is told that nobody knows of one, and is no ranking by theft", LIMIT, () => {
  for (const question of [
    "Which one has a bike room?", "Welche Wohnung hat einen Fahrradkeller?", "Which of these flats has bike storage?",
    "Which flat has a place to park my bike?", "Where can I store my bike in these flats?", "Welche Wohnung hat einen Abstellplatz für mein Fahrrad?",
    "Which of these flats is best for my kids, and which has a bike room?",
  ]) {
    const text = said(all(), question, "I do not know.");
    for (const name of ["Kreuzberg", "Marzahn"]) {
      assert.ok(text.split("\n").some((line) => line.includes(name) && /bike room/.test(line) && NOBODY.test(line)), `${question}: ${name} in ${text}`);
    }
    assert.doesNotMatch(text, /For your bike by this page's figures/, question);
  }
});

// ---- repair round 3: a question about the area and about money gets both ----
// BH-076
test("a question about the area's safety and about money gets the Safety figure, and the money part stays the scam one", LIMIT, () => {
  for (const question of [
    "Is the area safe and what is the deposit?", "How safe is this neighbourhood, and can I pay the deposit in cash?",
    "What is the deposit, and is it safe to walk here at night?", "Is Kreuzberg safe? Should I send them my ID?",
    "Is it safe and quiet here, and what is the deposit?", "Is it safe for my kids, do I have to pay a deposit?",
    "Ist die Gegend sicher und wie hoch ist die Kaution?", "Ist es dort nachts sicher und muss ich vorher Geld überweisen?",
  ]) {
    const state = sample("kreuzberg"), text = answer(question, state);
    assert.ok(has(text, onTile(flatOf(state), "safety")) && /police/i.test(text), `${question} -> ${text || "(no line)"}`);
    assert.equal(ASKS_SAFETY.test(question), true, `${question}: the money part`);
  }
});
// BH-076
test("a question only about paying safely gets no police figure, whatever else stands in it", LIMIT, () => {
  for (const question of [
    "Is it safe to pay the deposit here?", "Is it safe to view it there and pay later?", "Is it safe to send money and my passport there?",
    "Is it safe to pay, and how do I get there?", "Is this flat safe to pay for?", "Is it safe and what is the deposit?",
    "Ist es sicher, die Kaution zu überweisen, wenn ich hier noch nicht war?", "Ist es sicher, hier Geld und meinen Ausweis zu schicken?",
  ]) {
    assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
    assert.equal(ASKS_SAFETY.test(question), true, `${question}: the scam question`);
  }
});

// ---- repair round 4: every word for a child, German compounds, a park before an article, area and money ----
const police = (question, state = sample("kreuzberg")) => {
  const text = answer(question, state);
  assert.ok(has(text, onTile(flatOf(state), "safety")) && /police/i.test(text), `${question} -> ${text || "(no line)"}`);
};
// BH-076
test("every word for a child gets the Kitas of the tile, in English and German", LIMIT, () => {
  sayEach([
    "We have a baby. Is this a good area?", "Is the area good for our toddler?", "Is it good for our twins?", "We have a newborn, is it good here?",
    "Is it good for our infant?", "Is the area okay for my son?", "Is the area okay for my daughters?",
    "Ist die Gegend gut für unseren Sohn?", "Ist die Gegend gut für unsere Töchter?", "Wir haben Zwillinge, passt die Gegend?", "Ist es gut für unser Kleinkind?",
  ], KITAS);
});
// BH-076
test("a question whether it is safe for a baby, a son or a daughter gets the Safety figure, not the scam paragraph", LIMIT, () => {
  for (const question of [
    "Is it safe for my daughter?", "Is it safe for a baby?", "Is it safe for our son?", "Is it safe for twins?", "Is it safe for a toddler?",
    "Ist es sicher für meine Tochter?", "Ist es sicher für unseren Sohn?", "Ist es sicher für ein Baby?", "Can my daughter walk to school safely?",
  ]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
  }
});

// BH-076
test("German compounds for Kitas are read", LIMIT, () => {
  sayEach([
    "Gibt es Kitaplätze?", "Gibt es einen Kitaplatz?", "Gibt es eine Kindertagesstätte?", "Gibt es Kindertagesstätten?", "Gibt es Kinderbetreuung?",
    "Gibt es einen Krippenplatz?", "Wie ist die Kitaversorgung?",
  ], KITAS);
});
// BH-076
test("'unsicher' said of the area gets the Safety figure", LIMIT, () => {
  for (const question of ["Ist die Gegend unsicher?", "Wie unsicher ist es dort nachts?", "Ist Neukölln unsicherer?", "Wie ist die Unsicherheit im Kiez?"]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
  }
});
// BH-076
test("'unsicher' about an offer, or about one's own mind, is no area question", LIMIT, () => {
  for (const question of [
    "Ist das Angebot unsicher?", "Ist es unsicher, hier die Kaution zu überweisen?", "Ich bin mir unsicher, ob wir hier mieten.", "Bin unsicher, was die Wohnung hier angeht.",
  ]) assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
});

// BH-076
test("a park followed by an article or a pronoun is still a park", LIMIT, () => {
  sayEach([
    "Is there a park the kids can use?", "Is there a park a short walk away?", "Is there a park a few minutes away?", "Is there a park my dog would like?",
    "Are there parks the children can walk to?", "How far is the nearest park the dog can use?",
  ], PARK);
});
// BH-076
test("park as a verb is no park", LIMIT, () => {
  for (const question of [
    "Where would I park my bike?", "Where can my guests park their car?", "Does the house let us park the car?", "Can one park a motorbike here?",
    "Where do residents park it?", "Where do people park our cargo bike?", "Is there a car park?",
  ]) assert.doesNotMatch(answer(question), /Probepark/, question);
});

// BH-076
test("the area's safety beside money named with an article gets the Safety figure and stays the scam one", LIMIT, () => {
  for (const question of [
    "Is the area safe and the deposit refundable?", "Is the area safe and any deposit?", "Is the area safe and a deposit needed?",
    "Ist die Gegend sicher und die Kaution hoch?", "Ist die Gegend sicher und das Geld vorab fällig?", "Ist es dort sicher und der Vertrag befristet?",
  ]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), true, `${question}: the money part`);
  }
});
// BH-076
test("sending a child somewhere is no money question", LIMIT, () => {
  for (const question of [
    "Is it safe to send my kids to school here?", "Is it safe to send our daughter to the Kita there?", "Is sending the children out alone here safe?",
    "Ist es sicher, die Kinder hier allein zur Schule zu schicken?", "Kann ich meine Tochter hier sicher zur Schule schicken?",
    "Schicke ich meinen Sohn hier sicher allein los?",
  ]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
  }
});
// BH-076
test("sending money or papers stays the scam question, with children named or not", LIMIT, () => {
  for (const question of [
    "Is it safe to send my kids' passports there?", "Is it safe to send the money for the kids' room here?", "Is it safe to send my son the deposit there?",
    "Ist es sicher, für die Kinder hier Geld zu schicken?", "Ist es sicher, hier die Geburtsurkunde der Kinder und meinen Ausweis zu schicken?",
    "Ist es hier sicher, die Kaution zu überweisen?",
  ]) {
    assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
    assert.equal(ASKS_SAFETY.test(question), true, `${question}: the scam question`);
  }
});

// ---- checker round: more words for a crime and for a child ----
// BH-076
test("a robbery, a mugging, a theft or a break-in asked in any words gets the Safety figure", LIMIT, () => {
  for (const question of [
    "Will I get robbed here?", "Do people get mugged here?", "Is there a lot of theft here?", "Are there muggings or robberies?",
    "Do things get stolen here?", "Is there much violence here?", "Are there pickpockets?", "Wird hier oft eingebrochen?", "Gibt es viele Überfälle hier?",
    "Wie hoch ist die Verbrechensrate?", "Gibt es hier viele Diebstähle?", "Wird man hier überfallen?", "Wird hier viel geklaut?",
  ]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
  }
  // Beside money in another part, both are answered: the area's figure here, the scam paragraph from the money.
  police("Do people get robbed here, and what is the deposit?");
});
// BH-076
test("theft said of a bike stays the bike's question", LIMIT, () => {
  for (const question of [
    "Is bike theft a problem?", "Is there much theft of bikes here?", "Are bikes stolen here often?", "Could my bicycle get stolen?",
    "Gibt es viele Fahrraddiebstähle?", "Wie viel Diebstahl von Fahrrädern gibt es?", "Werden hier Räder geklaut?",
  ]) {
    const text = answer(question);
    assert.match(text, BIKES, question);
    assert.doesNotMatch(text, /street robbery/i, question);
  }
});
// BH-076
test("a theft word about money, papers or a due date is no question about the area", LIMIT, () => {
  for (const question of [
    "Will I get robbed if I send the deposit?", "Could sending my ID lead to identity theft?", "Is this identity theft?", "Ist die Kaution überfällig?",
  ]) assert.doesNotMatch(answer(question, sample("kreuzberg")), /police/i, question);
});
// BH-076
test("a girl, a boy, a grandchild or a pre-schooler is a child, in English and German", LIMIT, () => {
  for (const question of [
    "Is it safe for my girls?", "Is it safe for our little boy?", "Is the area good for my grandchildren?", "Is it okay for our grandson?",
    "Is there room for a pre-schooler around here?", "Is the area good for my niece?", "Ist es sicher für mein Mädchen?",
    "Ist die Gegend gut für unseren Jungen?", "Ist die Gegend gut für unsere Jungs?", "Ist die Gegend gut für meine Enkel?",
  ]) assert.match(answer(question), KITAS, question);
  for (const question of ["Is it safe for my girls?", "Is it safe for our little boy?", "Ist es sicher für mein Mädchen?"]) {
    police(question);
    assert.equal(ASKS_SAFETY.test(question), false, `${question}: not the scam question`);
  }
});
// BH-076
test("the adjective junge, a girlfriend and teenagers bring no Kitas line", LIMIT, () => {
  for (const question of [
    "Ist die Gegend gut für junge Familien ohne Nachwuchs?".replace("Familien ohne Nachwuchs", "Leute"), "Gibt es hier viele junge Menschen?",
    "Ist das Viertel etwas für ein junges Paar?", "Ich bin ein junger Mann, ist es hier laut?", "Is it quiet enough for my girlfriend?",
  ]) assert.doesNotMatch(answer(question), KITAS, question);
  police("Is it safe for my teenagers?");
});
