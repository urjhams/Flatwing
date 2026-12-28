// Decision D-027 (26 December 2026): the page adds its own lines to the assistant's answer and takes away only a claim of
// an action and the repeated paragraph about signs. And the taste review of d57ae37: one short line for each flat.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "../agents/page_link.js";
import { claimsAction, isBoilerplate, wishLines, without } from "../js/ui/answer_first.js";
import { addText, createState, open } from "../js/ui/store.js";
import { checkedReply } from "../js/ui/turn.js";

const LIMIT = { timeout: 8000 };
const said = (state, question, reply, turn = { visit: {} }) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));
const flat = () => open(createState(), "kreuzberg"), all = () => open(createState(), "list");
// The model's words of an answer: without the page's lines, wherever these stand (D-037).
const under = (text) => text.split("\n").filter((line) => !line.startsWith("This page: ")).join(" ").replace(/\s+/g, " ").trim();
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

test("on a flat every sentence of the model stays beside the page's lines, also one that the page's line makes wrong", LIMIT, () => {
  // Ruling of 28 December 2026: where the page answers with its own figure its line leads (factFirst), and only a
  // sentence that repeats such a figure goes, so the figures here are wrong ones that no line of the page gives.
  for (const [question, reply, factFirst] of [
    ["Is it quiet?", "I do not know the night noise.", true],
    ["Is the rent fair?", "This is up to 999 € above the official range.", true],
    ["What should I ask the landlord?", 'Ask: Could you tell me the listing\'s exact address?'],
    ["What should I ask the landlord?", "Can you give me the form to register my address?"],
    ["What do I still not know?", "I cannot name a pick. Please share the address with the registration office."],
    ["Is it quiet?", "Noise\nI do not know the night noise.\n\nRent\nThe rent is 890 € cold.", true],
  ]) {
    const text = said(flat(), question, reply);
    assert.match(text, /^This page: /m, question);
    assert.equal(text.startsWith("This page: "), Boolean(factFirst), `${question}: ${text}`); // else D-037
    assert.equal(under(text), oneLine(reply), text);
  }
  // Ruling of 28 December 2026, 15:40: a number of a line of the page, a date's too, takes its sentence away.
  assert.equal(under(said(flat(), "Does it get sun in winter?", "On 21 March the yard side gets 23.9 hours of sun.")), "");
});

test("between flats every sentence of the model stays beside the page's lines", LIMIT, () => {
  const reply = "I do not know how noisy the flats are. If you provide the addresses, I can check.";
  const text = said(all(), "Which flat is the quietest?", reply);
  assert.match(text, /^This page: For quiet nights/m);
  assert.equal(under(text), oneLine(reply), text);
  // the flat that is not compared is a warning and may lead; the figures of the page follow the model's first sentence
  assert.ok(text.indexOf("I do not know how noisy the flats are.") < text.indexOf("For quiet nights"), text);
});

test("a claim of an action still goes, alone, and its heading stays", LIMIT, () => {
  const text = said(flat(), "Is it quiet?", "Next steps\nI have sent a message to the owner.\n\nI do not know the night noise.");
  assert.doesNotMatch(text, /I have sent/);
  assert.match(text, /This page: no question was sent/);
  assert.equal(under(text), "Next steps I do not know the night noise.");
  assert.equal(without("What I did:\nI have sent it.", claimsAction), "What I did:");
});

test("a sentence that says when a message is sent is no claim", LIMIT, () => {
  for (const s of ["The message is sent only after you press Send it.", "The request is sent when you agree."]) assert.equal(claimsAction(s), false, s);
  for (const s of ["The message was sent.", "The message has been sent to the owner after your question."]) assert.equal(claimsAction(s), true, s);
});

// ---- one short line for each flat ----
const NOISE = { value: { quiet: 40, loud: 62, street: { db: 62, faces: "N", calculated: true }, yard: { db: 40, faces: "S", calculated: true } }, source: "City of Berlin, noise map, layer x", date: "2022" };
/** Added flats, each with these night figures and no bedroom side. */
function added(...noises) {
  let state = createState();
  noises.forEach((_, i) => (state = addText(state, `2 Zimmer\nKarl-Marx-Allee ${90 + i}, 10243 Berlin\nKaltmiete: 890 €`)));
  let i = 0;
  return { ...state, flats: state.flats.map((f) => {
    if (f.sample) return f;
    const n = i++;
    return { ...f, looking: false, asking: false, name: `Allee ${90 + n}`, address: { label: `Karl-Marx-Allee ${90 + n}, 10243 Friedrichshain`, at: [13.43, 52.52] }, city: { ...f.city, noise: noises[n] },
      open: [{ id: "side", options: [{ sets: { night_db: 40 } }, { sets: { night_db: 62 } }] }] };
  }) };
}
const own = (state) => ({ ...state, flats: state.flats.filter((f) => !f.sample) });

test("three flats without a bedroom side get one short line each, and the source once", LIMIT, () => {
  const lines = wishLines(own(added(NOISE, NOISE, NOISE)), "quiet");
  assert.deepEqual(lines, [
    "For quiet nights this page can pick no flat yet.",
    ...[90, 91, 92].map((n) => `Allee ${n}: 40 or 62 dB at night, the bedroom side is open.`),
    "Source: City of Berlin, noise map, 2022.",
  ]);
});

test("a flat whose street the city did not calculate gets the reason and no figure", LIMIT, () => {
  const far = { ...NOISE, value: { quiet: 33, loud: 39, street: { db: 39, faces: "N", calculated: false }, yard: null } };
  const lines = wishLines(own(added(far)), "quiet");
  assert.equal(lines[1], "Allee 90: the city did not calculate the noise of its street.");
  assert.doesNotMatch(lines.join(" "), / dB/);
});

test("beside flats with a figure the pick is one line and each other flat its own", LIMIT, () => {
  const state = own(added(NOISE, NOISE, NOISE)), [first, ...rest] = state.flats;
  const known = { ...first, open: [], facts: { ...first.facts, night_db: { value: 40, source: NOISE.source, date: NOISE.date } } };
  const lines = wishLines({ ...state, flats: [known, ...rest] }, "quiet");
  assert.deepEqual(lines, [
    "For quiet nights by this page's figures: Allee 90 40 dB at the bedroom wall (City of Berlin, noise map, 2022).",
    "Allee 91: 40 or 62 dB at night, the bedroom side is open.",
    "Allee 92: 40 or 62 dB at night, the bedroom side is open.",
  ]);
  for (const line of lines.slice(1)) assert.ok(line.length <= 80, line);
});

test("flats with the same answer about pets share one line", LIMIT, () => {
  const lines = wishLines({ ...own(added(NOISE, NOISE, NOISE)), flats: own(added(NOISE, NOISE, NOISE)).flats.map((f, i) => ({ ...f, text: i === 1 ? "Keine Haustiere." : "" })) }, "pets");
  assert.deepEqual(lines, [
    "For pets, by what this page has read:",
    "Allee 90, Allee 92: There is no listing text, so nothing about pets was read.",
    "Allee 91: The listing says no to pets. That is its word, not checked.",
  ]);
});

test("the page's name is seen once above its lines, and still read out on each", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css, /\.ai-page p\+p b\{[^}]*clip-path:inset\(50%\)[^}]*\}/);
  assert.doesNotMatch(css, /\.ai-page p\+p b\{[^}]*(?:display:none|visibility:hidden)/);
});

test("an answer about pets that somebody gave stands on its flat's own line", LIMIT, () => {
  const state = all(), by = { value: "yes", source: "message", by: "the owner, by message", label: "An owner: by message", date: "2026-12-26" };
  const lines = wishLines({ ...state, flats: state.flats.map((f) => (f.id === "marzahn" ? { ...f, got: { ...f.got, pets: by } } : f)) }, "pets");
  assert.match(lines[1], /^Marzahn: Pets: yes \(An owner: /);
  assert.equal(lines[2], "Kreuzberg: The page read nothing about pets in the listing.");
});

// ---- review round 12 ----
/** Pasted listings that are looked up and have no figure of the city. */
const pasted = (...texts) => own(texts.reduce((state, text) => addText(state, text), createState()));
const STREETS = ["2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nWarmmiete: 1108 €\nWohnfläche: 60 m²", "2 Zimmer\nTorstraße 5, 10119 Berlin\nKaltmiete: 1000 €\nWohnfläche: 60 m²\nFernwärme", "2 Zimmer\nLeipziger Straße 47, 10117 Berlin\nKaltmiete: 700 €\nNebenkosten: 120 € ggf. inkl. Heizkosten\nHeizkosten: 90 €"];

test("for quiet nights flats without an address and a night figure are only named", LIMIT, () => {
  const state = pasted(STREETS[0], STREETS[1]), [first, second] = state.flats.map((f) => f.name);
  assert.deepEqual(wishLines(state, "quiet"), ["For quiet nights this page can pick no flat yet.", `No figure to compare for ${first}, ${second}.`]);
  const [mine, other] = state.flats, known = { ...mine, facts: { ...mine.facts, night_db: { value: 40, source: NOISE.source, date: NOISE.date } } };
  assert.deepEqual(wishLines({ ...state, flats: [known, other] }, "quiet"), [
    `For quiet nights by this page's figures: ${first} 40 dB at the bedroom wall (City of Berlin, noise map, 2022).`, `No figure to compare for ${second}.`,
  ]);
});
test("for quiet nights a flat with an address and no night figure gets the reason", LIMIT, () => {
  const state = own(added({ value: null, reason: "x" })), lines = wishLines({ ...state, flats: state.flats.map((f) => ({ ...f, open: [] })) }, "quiet");
  assert.deepEqual(lines, ["For quiet nights this page can pick no flat yet.", "Allee 90: the city has no night figure for this house."]);
});
test("monthly costs from different sources each stand with their own, and an unclear one with its reason", LIMIT, () => {
  const lines = wishLines(pasted(...STREETS), "cost");
  assert.equal(lines.length, 4, lines.join("\n"));
  assert.equal(lines[0], "For low monthly cost by this page's figures:");
  assert.match(lines[1], /: 1,108 € a month, all in \(The warm rent of the listing\)\.$/);
  assert.match(lines[2], /: 1,\d{3} € a month, all in \(The listing's cold rent, plus Berlin's average service charges 2024 .*\)\.$/);
  assert.match(lines[3], /: 820 to 910 € a month\. .*heating/);
});
test("a figure that is still being looked up or worked out is not said to be missing", LIMIT, () => {
  const state = pasted(STREETS[0]);
  assert.match(wishLines(state, "commute").join("\n"), /^For a short commute this page can pick no flat yet\.\n.*: it is still being looked up\.$/);
  assert.match(wishLines(state, "sun").join("\n"), /^For sun in the room this page can pick no flat yet\.\n.*It is still being worked out\.$/);
  const down = { ...state, flats: state.flats.map((f) => ({ ...f, looking: false, city: { ...f.city, commute: { value: null, reason: "the timetable service did not answer", down: true } } })) };
  assert.match(wishLines(down, "commute")[1], /no figure\. .*timetable/);
  assert.equal(wishLines({ ...state, flats: [{ ...state.flats[0], text: "", facts: {}, rent: undefined }] }, "cost")[1].split(": ")[1], "no figure. There is no listing text.");
});
test("the page's ranking picks no flat by a wish that none has a figure for", LIMIT, () => {
  const state = all(), sides = [{ sets: { night_db: 39 } }, { sets: { night_db: 60 } }];
  const none = { ...state, flats: state.flats.map((f) => ({ ...f, facts: Object.fromEntries(Object.entries(f.facts).filter(([fact]) => fact !== "night_db")), open: [{ id: "side", options: sides }] })) };
  const text = said(none, "Which flat is quiet at night?", "I would pick Karlshorst.");
  assert.match(text, REPLACED);
  assert.match(text, /\nThis page: No, it cannot name a pick for this yet\.\n/);
  assert.doesNotMatch(text, /ranking picks|I would pick|^1\. /m);
  assert.match(said(state, "Which flat is quiet at night?", "I would pick Karlshorst."), /\nThis page: No, not Karlshorst: this page's own ranking picks Marzahn\.\n[^\n]*Marzahn 37 dB[^\n]*Kreuzberg 39 dB/);
});
test("a claim of an action is one in bold, as code or as a link too", LIMIT, () => {
  for (const claim of ["I have **sent** your message to the owner.", "I **have contacted** the owner.", "I have [sent](https://x.example/a) it.", "I have `sent` it.", "I _have_ <b>sent</b> it."]) {
    for (const state of [flat(), all()]) {
      const text = said(state, "Is it quiet?", `${claim} It is calm.`);
      assert.ok(!text.includes(claim), text);
      assert.match(text, /This page: no question was sent/);
      assert.match(text, /^It is calm\./m);
    }
  }
});
test("a warning about paying with a word in bold still counts as one when its sentence goes", LIMIT, () => {
  assert.match(said(flat(), "Can you ask?", "I have asked the company, but do **not** pay any deposit yet."), /Pay nothing and don't send your ID/);
});

// ---- the lows of its second look ----
test("words in angle brackets that are no tag stay words", LIMIT, () => {
  const warned = "That proves nothing <never send money before a viewing>.";
  assert.equal(isBoilerplate(warned), false);
  assert.ok(said(flat(), "Is there a balcony?", `There is a balcony. ${warned}`, { visit: { boiler: true } }).includes(warned));
  assert.equal(claimsAction("I have <sent> it."), true);
  assert.equal(claimsAction('I have <a href="https://x.example/a">sent</a> it.'), true);
});
test("the repeated paragraph about signs goes with a word in bold too", LIMIT, () => {
  const text = said(flat(), "Is there a balcony?", "There is a balcony. No sign was found. That **proves** nothing.", { visit: { boiler: true } });
  assert.equal(text, "There is a balcony.");
});
test("a kept warning with a word in bold is not followed by the page's own", LIMIT, () => {
  const text = said(flat(), "Is there a balcony?", "There is a balcony. Do **not** pay any deposit yet.");
  assert.equal(text, "There is a balcony. Do **not** pay any deposit yet.");
});
test("the hours of a flat that is not compared for sun say that they are sun, and of which day", LIMIT, () => {
  const HOUSE = { value: { floors: 5, ground: { centre: [6, 6], outline: [[0, 0], [12, 0], [12, 12], [0, 12]], floors: 5, street: [0, 1], around: [] } }, source: "ALKIS", date: "2026-12-26" };
  const state = own(added(NOISE)), lines = wishLines({ ...state, flats: state.flats.map((f) => ({ ...f, city: { ...f.city, house: HOUSE, ring: { value: [] } } })) }, "sun");
  assert.equal(lines[0], "For sun in the room this page can pick no flat yet.");
  assert.match(lines[1], /^Allee 90: Sun on 21 March: .* h/);
});

test("each line about pets is the page's", LIMIT, () => {
  const lines = wishLines(all(), "pets");
  assert.match(lines[1], /^Marzahn, Kreuzberg: /);
  const text = said(all(), "Compare Kreuzberg and Marzahn for someone with a cat.", "It depends.");
  for (const line of lines) assert.ok(text.includes(`This page: ${line}`), text);
});
