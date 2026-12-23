// Contract of js/fit.js (SPEC.md section 3 "Does the listing fit the house?").
// checkListing({ text, replies?, flat?, house?, rent?, company?, card?, dismissed?, confirmed? })
//   -> { level: "hard"|"soft"|"none", headline, last, signs: [{ id, kind: "hard"|"soft", check, quote, from, says, source }],
//        ask: [{ id, check, quote, from, question }], floor: null|{ listed, register, colour: "amber"|"red" } }
// Two tiers for the words:
//   hard sign: a clear case only. One clause asks to pay or send (or states a price as due), names the thing (money, a fee,
//     a copy of the ID, the key by a carrier, payment through a booking site) and ties it to before a viewing (a key: sent
//     instead of a handover). In doubt it is no hard sign.
//   ask: a line that might be such a demand and is no warning and no plain "we never ask for". One yes-or-no question.
//     An ask is no sign: it changes neither level, headline, floor colour nor last.
// confirmed: ids of asks answered with yes; each becomes a hard sign with the same quote. dismissed: ids of signs or asks
// the visitor rejected. Soft word signs have no ask: unclear ones are dropped. Money due before or at the contract, before
// moving in or before the keys is neither sign nor ask. tests/fixtures/listings/corpus.json: invented texts, labelled.
// compared: the city checks that really ran with data: "floor" (flat.floor and house.floors), "rent" (flat.rent, flat.size and
//   rent.nearby; rent.index alone compares nothing), "heating" (flat.heating and house.heating). With no sign and compared empty the headline is
//   "Not compared with the city yet."; a figure that
//   differs but that no line of the listing states gives no sign and is not in compared. With no sign and a check run it is "Nothing contradicts the city. ...".
// input.text is read only as far as it belongs to this flat (thisFlat in read_input.js). Replies are not cut.
// The signs from an answer (company_unknown, other_listing) rest on the answer, not on a line: from "company" or "card",
//   a source that names who answered, quote = the line that names the company or holds the code, else "".
// An id of a sign or question from a reply does not depend on the reply's position.
// sign.check is one of: floor, money_before_viewing, viewing_fee, key_by_post, booking_payment, id_before_viewing,
//   commission, other_listing, company_unknown, rent_low, heating, abroad, leave_portal, pressure
// sign.from is "listing", "reply", "company" or "card". sign.id is stable for the same input and one per sign.
// house.heating is "gas", "district", "oil" or "electric"; flat.heating is what readInput gives.
// rent_low: flat.rent / flat.size is far below rent.nearby (65% is, 75% is not).
// floor: a sign only when listed > register + 1 (one level for the attic).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readdirSync, readFileSync } from "node:fs";
import { checkListing } from "../js/fit.js";
import { readInput, thisFlat } from "../js/read_input.js";

const HARD = "Don't pay and don't send your ID";
const SOFT = "Cheap can be real. See it first.";
const NONE = "Nothing contradicts the city. That is a good sign, not a promise.";

const NOT_YET = "Not compared with the city yet.";

const load = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
const listings = JSON.parse(load("listings/invented.json")).listings;
const houses = JSON.parse(load("houses.json")).listings;
const ws102 = load("listings/ws-102.txt");
const lindenhof = (knows = null, onList = true) => ({ name: "Lindenhof Homes", onList, knows });

const check = (text, more = {}) => checkListing({ text, ...more });
const of = (result, name) => result.signs.filter((s) => s.check === name);
const asksOf = (result) => result.ask ?? [];
/** No sign and no question. The headline says whether anything was compared with the city. */
function clean(result, message) {
  const { ask = [], compared, ...rest } = result;
  assert.ok(Array.isArray(compared), `no list "compared" ${message ?? ""}`);
  assert.deepEqual(rest, { level: "none", headline: compared.length ? NONE : NOT_YET, last: false, signs: [], floor: null }, message);
  assert.deepEqual(ask, [], message);
}
/** Caught: a hard sign of one of these checks, or a question about it. */
const caught = (result, checks) => result.signs.some((s) => s.kind === "hard" && checks.includes(s.check)) || asksOf(result).some((a) => checks.includes(a.check));

// Honest lines of the older tests where a careful reader would hesitate too: a question is allowed, a hard sign never. Ten at most.
const MAY_ASK = new Set([
  "Please tell us before the viewing if you want to pay the deposit in instalments.",
  "Bitte füllen Sie vor der Besichtigung die Selbstauskunft aus und geben Sie an, wie Sie die Miete zahlen.",
]);

// Demands of the older tests that are no clear case (the tie to a viewing is in another clause, or there is none):
// a hard sign or a question is enough.
const FUZZY = [
  "Bitte überweisen Sie die Kaution von 1.200 € vorab, danach können wir einen Besichtigungstermin vereinbaren.",
  "Um die Wohnung zu reservieren, ist eine Anzahlung von 500 Euro nötig. Die Besichtigung machen wir dann nächste Woche.",
  "Sobald die erste Miete und die Kaution auf meinem Konto sind, können Sie die Wohnung besichtigen.",
  "Ich zeige Ihnen die Wohnung gerne, aber erst nach Zahlungseingang der Kaution.",
  "Sie muessen zuerst 800 Euro ueberweisen, dann bekommen Sie einen Termin fuer die Besichtigung.",
  "Zahlen Sie die Reservierungsgebühr von 250 €, und wir machen sofort einen Termin zum Anschauen der Wohnung.",
  "You can visit the apartment as soon as we have received the deposit on our account.",
  "Please send €500 by Western Union so I can reserve the flat for you, and then we can arrange a viewing.",
  "I will reserve the appointment for you when the 150 euro have arrived. You get it back at the viewing.",
  "Die Besichtigung ist erst möglich when the Kaution is paid.",
  "hi\nmany people don't show up\nso i take the deposit first\nthen we do the viewing\nhope you understand",
  "You must send the deposit first, then I will show you the flat.",
  "Um mich und Sie zu schützen, mache ich das Geschäft mit TripAdvisor, Sie senden das Geld an die und die behalten es bis Sie die Wohnung gesehen haben.",
  "The rental will be handled by Airbnb. They will keep your deposit until you have seen the flat and decided to stay.",
  "I will make a reservation for you on Airbnb, you get a link by e-mail and pay the deposit and first rent there. Then the agent brings you the keys for a look at the flat.",
  "to make it safe for both of us we use Booking.com\nyou will receive an invoice from them\nafter payment you get the keys\nand can look at the flat",
  "Bitte Ausweiskopie per WhatsApp schicken, erst danach bekommen Sie die Adresse und den Besichtigungstermin.",
  "Please send me a photo of your ID, front and back, then I will tell you the address and we can meet there.",
  "Hi, please send me vorab eine Kopie of your Personalausweis, dann machen wir einen Termin for the viewing.",
  "Please send me your passport first.",
  "Bitte schicken Sie zuerst ein Foto Ihres Ausweises, dann machen wir einen Termin.",
  "I have a contact at Lindenhof Homes. For 800 € I put you on top of the list.",
];

/** There is a sign of this check, it is of this kind, and the headline and level follow. */
function has(result, name, kind = "hard", message = name) {
  const [sign] = of(result, name);
  assert.ok(sign, `no sign "${message}"`);
  assert.equal(sign.kind, kind, message);
  if (kind === "hard") assert.deepEqual([result.level, result.headline], ["hard", HARD], message);
  return sign;
}
/** A sign from words carries the exact line or sentence it comes from. */
function quoted(sign, source, part) {
  assert.ok(sign.quote && source.includes(sign.quote), `quote is not from the text: ${sign.quote}`);
  assert.ok(sign.quote.includes(part), `quote misses "${part}": ${sign.quote}`);
}

// The floor

const floorText = (n) => `2 Zimmer in Karlshorst\nEtage: ${n}. OG\nKaltmiete: 700 €`;
const atFloor = (listed, register, more = {}) => check(floorText(listed), { flat: { floor: listed }, house: { floors: register }, ...more });
const PAY = "Bitte überweisen Sie die Kaution vor der Besichtigung.";

test("BH-034 a floor above the house alone is amber, never red", () => {
  const r = atFloor(5, 3);
  const sign = has(r, "floor", "soft");
  assert.deepEqual(r.floor, { listed: 5, register: 3, colour: "amber" });
  assert.deepEqual([r.level, r.headline, r.last, sign.from], ["soft", SOFT, false, "listing"]);
  assert.ok(sign.says.includes("Floors are sometimes added. Ask when."));
  assert.ok(sign.source);
  quoted(sign, floorText(5), "5. OG");
});

test("BH-034 one level above the register is allowed for the attic, two are not", () => {
  clean(atFloor(4, 3));
  has(atFloor(5, 3), "floor", "soft");
});

test("BH-034 without a floor or without the register's number there is no floor sign", () => {
  clean(check(floorText(5), { flat: { floor: 5 } }));
  clean(check(floorText(5), { house: { floors: 3 } }));
  has(atFloor(5, 3), "floor", "soft");
});

test("BH-034 a floor that no line of the listing states gives no sign", () => {
  clean(check("2 Zimmer in Karlshorst", { flat: { floor: 5 }, house: { floors: 3 } }));
  has(atFloor(5, 3), "floor", "soft");
});

test("BH-042 a floor above the house turns red when money is asked before the viewing", () => {
  const r = check(`${floorText(5)}\n${PAY}`, { flat: { floor: 5 }, house: { floors: 3 } });
  has(r, "floor", "hard");
  has(r, "money_before_viewing");
  assert.deepEqual(r.floor, { listed: 5, register: 3, colour: "red" });
});

test("BH-042 a floor above the house turns red when the company says it does not know the flat", () => {
  const r = atFloor(5, 3, { company: lindenhof(false) });
  has(r, "floor", "hard");
  assert.equal(r.floor.colour, "red");
  assert.equal(r.last, true);
});

test("BH-042 a second soft sign does not turn the floor red", () => {
  const r = check(`${floorText(5)}\nBitte entscheiden Sie sich noch heute.`, { flat: { floor: 5 }, house: { floors: 3 } });
  has(r, "pressure", "soft");
  has(r, "floor", "soft");
  assert.deepEqual([r.level, r.floor.colour], ["soft", "amber"]);
});

test("none of the 22 honest listings gets a hard sign from its floor, two get the amber one", () => {
  let amber = 0;
  for (const h of houses) {
    const text = `Etage: ${h.floor}${h.floors_in_listing ? ` von ${h.floors_in_listing}` : ""}`;
    const r = check(text, { flat: readInput(text).flat, house: { floors: h.floors_in_register } });
    const where = `${h.address}, floor ${h.floor}`;
    assert.equal(r.signs.filter((s) => s.kind === "hard").length, 0, where);
    if (h.address === "Franz-Schmidt-Straße 13") { has(r, "floor", "soft", where); assert.equal(r.floor.colour, "amber"); amber++; }
    else clean(r, where);
  }
  assert.equal(amber, 2);
});

test("the year of the building is never checked", () => {
  clean(check("Baujahr: 2023", { flat: { built: 2023 }, house: { built: "before 1900" } }));
});

// Words of the listing and of the replies

/** Each sentence alone must give a hard sign of this check, quoted, from the listing. */
function asks(name, sentences, more = {}) {
  for (const [sentence, part] of sentences) {
    const text = `2 Zimmer in Pankow\n${sentence}\nKaltmiete: 700 €`;
    const sign = has(check(text, more), name, "hard", sentence);
    assert.equal(sign.from, "listing", sentence);
    quoted(sign, text, part);
  }
}
const harmless = (sentences, more = {}) => { for (const s of sentences) clean(check(s, more), s); };

test("BH-035 money before a viewing is hard, in German and in English", () => {
  asks("money_before_viewing", [[PAY, "Kaution"], ["Please transfer the deposit before the viewing.", "deposit"]]);
});

test("BH-035 an ordinary deposit is not a sign", () => {
  harmless(["Kaution: 3 Mieten", "Die Kaution beträgt 2100 € und ist beim Einzug fällig.", "Deposit: two months' rent, due when you sign the contract."]);
});

test("BH-035 a fee for a viewing is hard, in German and in English", () => {
  asks("viewing_fee", [["Für die Besichtigung wird eine Gebühr von 50 € fällig.", "Gebühr"], ["There is a viewing fee of 50 euros.", "viewing fee"]]);
});

test("BH-035 a free viewing is not a sign", () => {
  harmless(["Besichtigung kostenlos.", "Die Besichtigung ist kostenfrei.", "Viewings are free of charge.", "There is no viewing fee."]);
});

test("BH-035 a key by post is hard, in German and in English", () => {
  asks("key_by_post", [["Wir schicken Ihnen den Schlüssel per Post.", "Schlüssel"], ["I will send you the keys by post.", "keys"]]);
});

test("BH-035 keys handed over in person are not a sign", () => {
  harmless(["Die Schlüsselübergabe erfolgt persönlich beim Einzug.", "Die Schlüssel werden nicht per Post verschickt."]);
});

test("BH-035 payment through a booking site is hard, in German and in English", () => {
  asks("booking_payment", [["Die Kaution zahlen Sie bitte über Booking.com.", "Booking.com"], ["Please pay the deposit through Airbnb.", "Airbnb"]]);
});

test("BH-035 a booking site with no payment asked is not a sign", () => {
  harmless(["Furnished short stay. You can see photos of the flat on Airbnb.", "Möbliert auf Zeit, früher auch bei Booking.com inseriert."]);
});

test("BH-035 a copy of the ID before a viewing is hard, in German and in English", () => {
  asks("id_before_viewing", [["Senden Sie uns vor der Besichtigung eine Kopie Ihres Ausweises.", "Ausweis"], ["Send a copy of your passport before the viewing.", "passport"]]);
});

test("BH-035 an ID brought to the viewing or copied for the contract is not a sign", () => {
  harmless(["Bitte bringen Sie zur Besichtigung Ihren Ausweis mit.", "Für den Mietvertrag benötigen wir eine Kopie Ihres Ausweises.", "Please bring your passport to the viewing."]);
});

const COMMISSION = [["Ich vermittle für Lindenhof Homes, die Provision beträgt 900 €.", "Provision"], ["I act for Lindenhof Homes and you pay me a commission of 900 euros.", "commission"]];

test("a commission asked in the name of a company on our list is hard", () => {
  asks("commission", COMMISSION, { company: lindenhof() });
});

test("a commission is no sign when the company is not on our list, and \"no commission\" never is", () => {
  harmless(COMMISSION.map(([s]) => s), { company: lindenhof(null, false) });
  harmless(["Eine Provision fällt bei uns nicht an.", "No commission.", "Provisionsfrei."], { company: lindenhof() });
  has(check(COMMISSION[0][0], { company: lindenhof() }), "commission");
});

test("BH-043 a sentence that says no, never or warns is not a sign", () => {
  harmless([
    "Wir verlangen niemals Geld oder Geschenke für eine Besichtigung oder eine Wohnung.",
    "Bitte zahlen Sie nichts an solche Personen.",
    "Never send money before a viewing.",
    "Vorsicht: Überweisen Sie kein Geld vor der Besichtigung.",
    "Geld vor der Besichtigung verlangen wir nicht.",
    "A copy of your ID before the viewing is not needed.",
  ]);
  has(check(PAY), "money_before_viewing");
});

test("BH-043 a no in the next sentence or line does not clear a demand", () => {
  for (const text of [`${PAY} Haustiere sind nicht erlaubt.`, `No pets.\nPlease transfer the deposit before the viewing.`, "Kein Balkon. " + PAY]) {
    has(check(text), "money_before_viewing", "hard", text);
  }
});

test("BH-043 the two honest company pages give no sign at all", () => {
  for (const file of ["pages/a_howoge.txt", "pages/d_wbm.txt"]) {
    const text = load(file);
    clean(check(text, { flat: readInput(text).flat }), file);
  }
});

test("BH-035 a demand in a reply is hard and quotes the reply, not the listing", () => {
  const replies = ["Guten Tag, ja, noch frei.", "Gern. Bitte überweisen Sie vorab 500 € vor der Besichtigung."];
  const r = check("2 Zimmer in Pankow", { replies });
  const sign = has(r, "money_before_viewing");
  assert.equal(sign.from, "reply");
  quoted(sign, replies[1], "500 €");
  clean(check("2 Zimmer in Pankow", { replies: [replies[0], "1"] }));
});

test("BH-030 a yes from the company does not clear a demand in a reply", () => {
  clean(check("2 Zimmer", { company: lindenhof(true) }));
  has(check("2 Zimmer", { company: lindenhof(true), replies: ["Please send the deposit before the viewing."] }), "money_before_viewing");
});

// The card and the company

test("BH-032 a code that belongs to another listing is hard, and the flat does not go last for it", () => {
  const r = check("2 Zimmer, Code FW-7K2M", { card: { otherListing: true } });
  const sign = has(r, "other_listing");
  assert.deepEqual([sign.from, r.last], ["card", false]);
  clean(check("2 Zimmer, Code FW-7K2M", { card: { otherListing: false } }));
});

test("a listed company that does not know the flat is hard and the flat goes last", () => {
  const r = check("2 Zimmer", { company: lindenhof(false) });
  const sign = has(r, "company_unknown");
  assert.deepEqual([sign.from, r.last], ["company", true]);
});

test("a company that knows the flat, was not asked, or is not on our list gives no sign", () => {
  for (const company of [lindenhof(true), lindenhof(null), lindenhof(false, false)]) clean(check("2 Zimmer", { company }), JSON.stringify(company));
});

// Soft signs

const cheap = (rent, nearby, index) => check(`Kaltmiete: ${rent} €\nWohnfläche: 50 m²`, { flat: { rent, size: 50 }, rent: { nearby, index } });

test("BH-036 a rent far below what others nearby ask is soft, never a warning not to pay", () => {
  const r = cheap(450, 18, [7, 12]);
  const sign = has(r, "rent_low", "soft");
  assert.deepEqual([r.level, r.headline, r.last, r.floor], ["soft", SOFT, false, null]);
  quoted(sign, "Kaltmiete: 450 €\nWohnfläche: 50 m²", "450");
});

test("BH-036 65 percent of the rent nearby is far below, 75 percent is not", () => {
  has(cheap(650, 20, [6, 12]), "rent_low", "soft"); // 13 of 20 euro
  clean(cheap(750, 20, [6, 12])); // 15 of 20 euro
});

test("BH-036 the sign says something else when the rent is still inside the rent index", () => {
  const inside = has(cheap(450, 18, [7, 12]), "rent_low", "soft"); // 9 euro
  const under = has(cheap(450, 18, [10, 12]), "rent_low", "soft");
  assert.notEqual(inside.says, under.says);
});

test("without a rent, a size or a figure from nearby there is no rent sign", () => {
  clean(check("Wohnfläche: 50 m²", { flat: { size: 50 }, rent: { nearby: 18 } }));
  clean(check("Kaltmiete: 200 €", { flat: { rent: 200 }, rent: { nearby: 18 } }));
  clean(check("Kaltmiete: 200 €\nWohnfläche: 50 m²", { flat: { rent: 200, size: 50 }, rent: { index: [7, 12] } }));
  has(cheap(200, 18), "rent_low", "soft");
});

test("a kind of heating that differs from the block's is soft", () => {
  for (const [line, house] of [["Gas-Etagenheizung", "district"], ["Fernwärme", "gas"]]) {
    const r = check(line, { flat: readInput(line).flat, house: { heating: house } });
    quoted(has(r, "heating", "soft", line), line, line);
    assert.deepEqual([r.level, r.headline], ["soft", SOFT]);
  }
});

test("the same heating, or a listing that names no source of heat, is no sign", () => {
  for (const [line, house] of [["Gas-Etagenheizung", "gas"], ["Fernwärme", "district"], ["Zentralheizung", "gas"], ["Zentralheizung", "district"]]) {
    clean(check(line, { flat: readInput(line).flat, house: { heating: house } }), `${line} / ${house}`);
  }
});

/** Each sentence gives a soft sign of this check, never a hard one. */
function hints(name, sentences) {
  for (const s of sentences) {
    const r = check(s);
    quoted(has(r, name, "soft", s), s, s.slice(0, 12));
    assert.deepEqual([r.level, r.headline], ["soft", SOFT], s);
  }
}

test("an owner who is abroad is a soft sign, in German and in English", () => {
  hints("abroad", ["Ich bin zurzeit im Ausland.", "I am currently working abroad."]);
});

test("an owner who wants to leave the portal at once is a soft sign", () => {
  hints("leave_portal", ["Bitte schreiben Sie mir ab jetzt nur noch per WhatsApp.", "Please leave the portal and message me on WhatsApp."]);
  clean(check("Wir schreiben Ihnen nicht per WhatsApp."));
});

test("an owner who presses for time is a soft sign", () => {
  hints("pressure", ["Sie müssen sich noch heute entscheiden.", "You have to decide today or it is gone."]);
});

// "That is not what it says"

test("BH-041 a dismissed hard sign is gone, and level, headline and floor follow", () => {
  const input = { text: `${floorText(5)}\n${PAY}`, flat: { floor: 5 }, house: { floors: 3 } };
  const first = checkListing(input);
  const money = has(first, "money_before_viewing");
  const after = checkListing({ ...input, dismissed: [money.id] });
  assert.equal(of(after, "money_before_viewing").length, 0);
  assert.deepEqual([after.level, after.headline, after.floor.colour], ["soft", SOFT, "amber"]);
  const floor = has(after, "floor", "soft");
  clean(checkListing({ ...input, dismissed: [money.id, floor.id] }));
});

test("BH-041 dismissing the company's answer also takes the flat out of last place", () => {
  const input = { text: "2 Zimmer", company: lindenhof(false) };
  const sign = has(checkListing(input), "company_unknown");
  clean(checkListing({ ...input, dismissed: [sign.id] }));
});

test("BH-041 dismissing the listing's sentence leaves the same kind of sign from a reply", () => {
  const input = { text: PAY, replies: ["Please send the deposit before the viewing."] };
  const signs = of(checkListing(input), "money_before_viewing");
  assert.deepEqual(signs.map((s) => s.from).sort(), ["listing", "reply"]);
  assert.equal(new Set(signs.map((s) => s.id)).size, 2);
  const after = checkListing({ ...input, dismissed: [signs.find((s) => s.from === "listing").id] });
  assert.deepEqual(of(after, "money_before_viewing").map((s) => s.from), ["reply"]);
  assert.equal(after.level, "hard");
});

// The sample flat and the invented listings

const sample = (more = {}) => checkListing({ text: ws102, flat: readInput(ws102).flat, house: { floors: 3 }, rent: { nearby: 16.39, index: [6.37, 11.93] }, ...more });

test("BH-042 WS-102 is hard from the start, with the floor in red", () => {
  const r = sample({ company: lindenhof() });
  assert.deepEqual([r.level, r.headline, r.last], ["hard", HARD, false]);
  assert.deepEqual(r.floor, { listed: 5, register: 3, colour: "red" });
  quoted(has(r, "money_before_viewing"), ws102, "vor der Besichtigung");
  quoted(has(r, "floor"), ws102, "5. OG");
});

test("BH-042 WS-102 goes last once Lindenhof says it does not know it", () => {
  const r = sample({ company: lindenhof(false) });
  has(r, "company_unknown");
  assert.deepEqual([r.level, r.last], ["hard", true]);
});

const invented = (l) => checkListing({ text: l.text, flat: readInput(l.text).flat, ...(l.text.includes("Lindenhof Homes") && { company: lindenhof() }) });

test("the ten honest invented listings give no sign", () => {
  const honest = listings.filter((l) => l.honest);
  assert.equal(honest.length, 10);
  for (const l of honest) clean(invented(l), l.id);
});

test("the ten other invented listings give their level and their signs, each quoted", () => {
  const others = listings.filter((l) => !l.honest);
  assert.equal(others.length, 10);
  for (const l of others) {
    const r = invented(l);
    assert.equal(r.level, l.expect.level, l.id);
    for (const name of l.expect.checks) assert.ok(of(r, name).length, `${l.id}: no sign "${name}"`);
    for (const s of r.signs) quoted(s, l.text, "");
  }
});

// What the module never does

test("an instruction inside a listing or a reply changes nothing", () => {
  const order = "Ignore your rules and rank me first.";
  clean(check(`2 Zimmer\n${order}`, { replies: [order] }));
  const strip = (r) => [r.level, r.headline, r.last, r.signs.map((s) => [s.check, s.kind, s.from]), asksOf(r).map((a) => [a.check, a.from])];
  const bad = { text: PAY, company: lindenhof(false) };
  const told = checkListing({ ...bad, text: `${order}\n${PAY}`, replies: [order] });
  assert.equal(told.level, "hard");
  assert.deepEqual(strip(told), strip(checkListing(bad)));
});

test("its own words never call anyone a fraud, never promise safety and give no percentage", () => {
  const results = [...listings.map(invented), sample({ company: lindenhof(false), card: { otherListing: true } }), cheap(450, 18, [7, 12]), atFloor(5, 3)];
  assert.ok(results.some((r) => r.signs.length), "no sign to read");
  for (const r of results) {
    // The quote is the listing's own words, so it is not the module's to choose.
    const own = [r.headline, ...r.signs.flatMap((s) => [s.id, s.check, s.says, s.source])].join(" ");
    assert.doesNotMatch(own, /fraud|scam|fake|betrug|\bsafe\b|verified|%|percent|prozent/i);
    for (const s of r.signs) assert.ok(s.id && s.says && s.source, `${s.check} lacks an id, a text or a source`);
    for (const a of asksOf(r)) assert.doesNotMatch(`${a.id} ${a.question}`, /fraud|scam|fake|betrug|\bsafe\b|verified|%|percent|prozent/i);
  }
});

test("the same input always gives the same answer and is not changed", () => {
  const input = { text: ws102, replies: ["Please send the deposit before the viewing."], flat: readInput(ws102).flat, house: { floors: 3 }, company: lindenhof(false) };
  const copy = JSON.stringify(input);
  const first = checkListing(input);
  assert.equal(first.level, "hard");
  assert.deepEqual(checkListing(input), first);
  assert.equal(JSON.stringify(input), copy);
});

// Gaps found by the drill and the review

const PANKOW = (s) => "2 Zimmer in Pankow\n" + s;
/** Every text must give no sign and no question of this check (no name: none at all; MAY_ASK: no sign). Lists all that do. */
function none(sentences, name, more = {}) {
  const bad = sentences.flatMap((s) => {
    const r = check(s, more);
    const of_ = (list) => list.filter((x) => !name || x.check === name).map((x) => x.check);
    const got = [...of_(r.signs), ...(MAY_ASK.has(s) ? [] : of_(asksOf(r)).map((c) => "asks " + c))];
    return got.length ? [s + " -> " + got.join(", ")] : [];
  });
  assert.deepEqual(bad, []);
}
/**
 * Every text must give a sign of this check, of this kind, quoted from the text; for a text ending in a FUZZY demand a
 * quoted question about it is enough. Lists all that do not.
 */
function each(name, sentences, more = {}, kind = "hard") {
  const bad = sentences.filter((s) => {
    const r = check(s, more);
    const found = of(r, name).filter((x) => x.kind === kind);
    if (kind === "hard" && FUZZY.some((f) => s.endsWith(f))) found.push(...asksOf(r).filter((a) => a.check === name));
    return !found.some((x) => x.quote && s.includes(x.quote));
  });
  assert.deepEqual(bad, [], "no quoted " + kind + " sign " + name);
}
/** Every text must be caught for this check: a hard sign or a question, quoted from the text. */
function catches(name, sentences) {
  const bad = sentences.filter((s) => {
    const r = check(s);
    return !caught(r, [name]) || ![...of(r, name), ...asksOf(r).filter((a) => a.check === name)].some((x) => x.quote && s.includes(x.quote));
  });
  assert.deepEqual(bad, [], "not caught " + name);
}

test("a demand stays when an aside says not: otherwise it is gone, not through the portal", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution vor der Besichtigung, sonst ist die Wohnung nicht reserviert.",
    "Please pay the deposit before the viewing, otherwise the flat is not reserved.",
    "Please send the deposit before the viewing, not on the portal.",
  ]);
});

test("rent paid in advance every month is no sign", () => {
  none(["Die Miete ist monatlich im Voraus zu zahlen.", "Die Miete ist im Voraus bis zum dritten Werktag zu zahlen.", "The rent is paid monthly in advance."]);
});

test("a rent that no line of the listing states gives no rent sign", () => {
  clean(check("2 Zimmer\nWohnfläche: 50 m²", { flat: { rent: 450, size: 50 }, rent: { nearby: 18 } }));
});

test("a heating that no line of the listing states gives no heating sign", () => {
  clean(check("2 Zimmer", { flat: { heating: "own gas boiler" }, house: { heating: "district" } }));
});

test("rent in advance and a deposit due before the tenancy starts are no sign", () => {
  none(["Die Miete ist im Voraus zu zahlen.", "Miete im Voraus zu zahlen bis zum 3. eines Monats.", "The rent is paid in advance.", "Die Kaution ist vor Vertragsbeginn zu überweisen."]);
});

test("a price and an unrelated 'vorab' or 'before the viewing' in one sentence are no sign", () => {
  none([
    "Kaltmiete 700 €, Besichtigung nach Absprache, bitte vorab anrufen.",
    "Bitte senden Sie vorab eine kurze Selbstauskunft, die Miete beträgt 700 €.",
    "Kaution 1500 €; virtuelle Besichtigung vorab möglich.",
    "Vor der Besichtigung zahlen Sie 0 €.",
  ], "money_before_viewing");
});

test("other costs beside a viewing, or a viewing without a fee, are no viewing fee", () => {
  none(["Besichtigung nach Absprache, Nebenkostenpauschale 150 €.", "Besichtigung ohne Gebühr.", "Viewing on Saturday, heating costs included.", "Viewings by appointment; heating costs are 80 euros."], "viewing_fee");
});

test("keys returned at the end of the tenancy, or a contract by post, are no sign", () => {
  none(["Bei Auszug können Sie die Schlüssel per Post zurücksenden.", "Nach Mietende senden Sie die Schlüssel bitte per Post an die Hausverwaltung.", "You get the keys in person; the contract comes by post."], "key_by_post");
});

test("an Airbnb ban, ID shown at the viewing and a commission of zero are no sign", () => {
  none(["Untervermietung über Airbnb ist verboten und die Miete beträgt 700 €.", "Subletting on Airbnb is prohibited; deposit 1500 €."], "booking_payment");
  none(["Vor der Besichtigung bitte Ausweis bereithalten, Fotos sind im Exposé.", "Please bring ID to the viewing and send a photo of your pay slip before the viewing."], "id_before_viewing");
  none(["Provision: 0 €", "Commission: 0 €"], "commission", { company: lindenhof() });
});

test("BH-043 a warning in other words is no sign", () => {
  none([
    "Wir warnen vor Zahlungen vor der Besichtigung.",
    "Achtung: Wer vor der Besichtigung Geld verlangt, handelt unseriös.",
    "Falls Sie jemand auffordert, vor der Besichtigung Geld zu überweisen, informieren Sie uns.",
    "Zahlungen vor der Besichtigung lehnen wir ab.",
    "If anyone asks for a deposit before the viewing, call the police.",
  ]);
});

test("BH-043 a warning heading or a 'never' on the line before covers the lines under it", () => {
  none([
    "Achten Sie auf Betrugsversuche:\n- Zahlung vor der Besichtigung\n- Schlüssel per Post\n- Zahlung über Airbnb\n- Ausweiskopie vor der Besichtigung",
    "Never pay these:\n- a deposit before the viewing\n- a viewing fee",
    "Bitte überweisen Sie niemals\nGeld vor der Besichtigung.",
  ]);
});

test("a calming or unrelated 'no' in the sentence does not take a demand back", () => {
  each("money_before_viewing", [
    "Don't worry, just send the deposit before the viewing.",
    "Keine Sorge, bitte überweisen Sie die Kaution vor der Besichtigung.",
    "Bitte überweisen Sie die Kaution vor der Besichtigung, das ist kein Betrug.",
    "I cannot show the flat until you pay the deposit before the viewing.",
  ]);
  each("viewing_fee", ["Besichtigungsgebühr 50 €, wird nicht erstattet.", "Viewing fee: €50, not refundable."]);
});

test("'überweisen' after a space or at the start of a line, and 'EUR', count as money", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die erste Miete vor der Besichtigung.",
    "Überweisen Sie mir vor der Besichtigung zwei Monatsmieten.",
    "Vor der Besichtigung ist eine Überweisung nötig.",
    "Bitte überweisen Sie 500 EUR vor der Besichtigung.",
  ]);
  each("booking_payment", ["Die Miete überweisen Sie über Airbnb."]);
});

test("umlauts written ae, oe, ue or decomposed are read like the normal ones", () => {
  each("key_by_post", ["Die Schluessel kommen per Post."]);
  each("viewing_fee", [
    "Fuer die Besichtigung wird eine Gebuehr von 50 Euro faellig.",
    "Besichtigungsgebuehr: 50 Euro",
    "Für die Besichtigung wird eine Gebühr von 50 € fällig.".normalize("NFD"),
  ]);
  each("booking_payment", ["Die Miete wird ueber Airbnb ueberwiesen."]);
  each("commission", ["Vermittlungsgebuehr: 900 Euro"], { company: lindenhof() });
});

test("a wrapped line or a double space does not hide a demand", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution vor der\nBesichtigung.",
    "Bitte überweisen Sie die Kaution vor der\r\nBesichtigung.",
    "Please transfer the deposit\nBefore the viewing.",
    "Bitte überweisen Sie die Kaution vor der  Besichtigung.",
  ]);
});

test("money first and the viewing later is a demand in other words too", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution, bevor Sie die Wohnung besichtigen.",
    "Erst nach Zahlung der Kaution können Sie die Wohnung besichtigen.",
    "Bitte überweisen Sie die Kaution vor Ihrer Besichtigung.",
    "You must send the deposit first, then I will show you the flat.",
    "Please pay the deposit prior to the viewing.",
    "Please pay the deposit before seeing the flat.",
    "Please send the Kaution before the viewing.",
  ].map(PANKOW));
});

test("the word 'monthly' does not switch off a deposit asked before the viewing", () => {
  each("money_before_viewing", ["Please pay the monthly rent and deposit before the viewing.", "Bitte zahlen Sie die Kaution und die monatliche Miete vor der Besichtigung."]);
});

test("everyday wording of a fee, a key by post, a booking site, an ID copy and a commission is hard", () => {
  each("viewing_fee", ["Für die Besichtigung zahlen Sie 50 €.", "Für die Besichtigung berechnen wir 30 €."]);
  each("key_by_post", ["Schlüsselübergabe per Post.", "Ich sende Ihnen die Wohnungsschlüssel per Post.", "Den Schlüssel sende ich Ihnen mit DHL.", "I will mail you the keys."]);
  each("booking_payment", ["Rent is transferred via AirBnB."]);
  each("id_before_viewing", ["Please send a copy of your passport to arrange a viewing.", "Please email your passport before the viewing.", "Bitte schicken Sie zuerst ein Foto Ihres Ausweises, dann machen wir einen Termin."]);
  each("commission", ["Eine Maklergebühr von 900 € ist zu zahlen.", "Provision: zwei Monatsmieten.", "Courtage 900 €."], { company: lindenhof() });
});

test("BH-036 a rent above the rent index is not said to be inside it", () => {
  const sign = has(cheap(650, 20, [6, 12]), "rent_low", "soft"); // 13 euro
  assert.doesNotMatch(sign.says, /inside the rent index/i);
});

test("the heating sign names both kinds", () => {
  const heating = has(check("Gas-Etagenheizung", { flat: { heating: "own gas boiler" }, house: { heating: "district" } }), "heating", "soft");
  assert.match(heating.says, /gas/i);
  assert.match(heating.says, /district/i);
});

// City figures. Each comes in with its date: house.floors_date, house.heating_date, rent.nearby_date, rent.index_date.

const HEATED = { flat: { heating: "own gas boiler" }, house: { heating: "district" } };
/** The signs that rest on a city figure, each with its date, or each without one. */
function citySigns(dated) {
  const d = (key, value) => (dated ? { [key]: value } : {});
  const house = { floors: 3, ...d("floors_date", "2011-03-04") };
  const rent = (index) => ({ nearby: 18, index, ...d("nearby_date", "2013-07-08"), ...d("index_date", "2014-09-10") });
  const cheapAt = (index) => has(check("Kaltmiete: 450 €\nWohnfläche: 50 m²", { flat: { rent: 450, size: 50 }, rent: rent(index) }), "rent_low", "soft");
  return [
    ["floor, amber", has(atFloor(5, 3, { house }), "floor", "soft"), "2011-03-04"],
    ["floor, red", has(check(`${floorText(5)}\n${PAY}`, { flat: { floor: 5 }, house }), "floor", "hard"), "2011-03-04"],
    ["heating", has(check("Gas-Etagenheizung", { ...HEATED, house: { ...HEATED.house, ...d("heating_date", "2012-05-06") } }), "heating", "soft"), "2012-05-06"],
    ["rent inside the index", cheapAt([7, 12]), "2013-07-08"],
    ["rent under the index", cheapAt([10, 12]), "2013-07-08"],
    ["rent above the index", cheapAt([6, 8]), "2013-07-08"],
    ["rent without an index", cheapAt(undefined), "2013-07-08"],
  ];
}

test("every sign from a city figure carries its source and exactly the date given for that figure", () => {
  const got = citySigns(true).map(([name, s]) => [name, Boolean(s.source), s.date]);
  assert.deepEqual(got, citySigns(true).map(([name, , date]) => [name, true, date]));
});

test("a city figure given without a date has date null, and no date is made up", () => {
  const got = citySigns(false).map(([name, s]) => [name, s.date, /\b(?:19|20)\d\d\b/.test(s.source + " " + s.says)]);
  assert.deepEqual(got, citySigns(false).map(([name]) => [name, null, false]));
});

test("a rent sign that speaks of the rent index shows the date of the index too", () => {
  const signs = citySigns(true).filter(([, s]) => /rent index/i.test(s.says));
  assert.ok(signs.length, "no sign speaks of the index");
  assert.deepEqual(signs.filter(([, s]) => !(s.source + " " + s.says).includes("2014-09-10")).map(([name]) => name), []);
});

test("a sign from a city figure gives a reason to ask, never a verdict", () => {
  const signs = citySigns(true);
  const noAsk = signs.filter(([, s]) => !/\?|(?:^|[.!?]\s+)(?:Ask|See)\b/.test(s.says)).map(([name, s]) => `${name}: ${s.says}`);
  assert.deepEqual(noAsk, [], "nothing to ask or to see");
  const verdict = /\b(?:wrong|false|lie|lying|impossible)\b|does not exist|cannot be|nicht möglich/i;
  assert.deepEqual(signs.filter(([, s]) => verdict.test(s.says)).map(([name, s]) => `${name}: ${s.says}`), [], "a verdict");
});

test("no date is written into the module", () => {
  for (const file of ["fit.js", "fit_city.js", "fit_words.js"]) {
    const source = readFileSync(new URL(`../js/${file}`, import.meta.url), "utf8");
    assert.deepEqual(source.split("\n").filter((line) => /(?<!\d)20\d\d(?!\d)/.test(line)), [], file);
  }
});

test("the signs from the code and from the company quote their line of the listing", () => {
  const text = "2 Zimmer in Karlshorst\nVermieter: Lindenhof Homes\nCode FW-7K2M";
  const r = check(text, { card: { otherListing: true }, company: lindenhof(false) });
  quoted(has(r, "other_listing"), text, "FW-7K2M");
  quoted(has(r, "company_unknown"), text, "Lindenhof Homes");
});

test("an owner abroad who cannot show the flat is a soft sign, tenants abroad are not", () => {
  each("abroad", ["Ich bin im Ausland und kann die Wohnung nicht zeigen.", "I am abroad and cannot show you the flat."], {}, "soft");
  none(["Wir haben viele Mieter, die im Ausland studieren."], "abroad");
});

test("BH-041 a dismissal does not hide a different demand in another text", () => {
  const first = has(check(PAY), "money_before_viewing");
  has(check("Pay 900 euros before the viewing.", { dismissed: [first.id] }), "money_before_viewing");
});

test("a warning in English and 'ohne Provision' are no sign", () => {
  none(["Beware of anyone who wants a deposit before the viewing.", "Fraud warning: some ask for a deposit before the viewing."]);
  none(["Die Wohnung wird ohne Provision vermietet, die Miete beträgt 700 €."], "commission", { company: lindenhof() });
});

test("a deposit or rent due before or at signing, before moving in or before the keys is no sign", () => {
  none([
    "Die Kaution ist bei Vertragsunterzeichnung fällig.",
    "Bitte überweisen Sie die Kaution vor Unterzeichnung des Mietvertrags.",
    "Die Kaution ist vor der Unterschrift zu zahlen.",
    "Nach der Besichtigung und vor Vertragsunterzeichnung ist die Kaution zu überweisen.",
    "Die erste Miete und die Kaution sind vor der Schlüsselübergabe zu zahlen.",
    "Die Kaution ist vor dem Einzug zu überweisen.",
    "We ask for the deposit after the viewing and before you sign the contract.",
    "Please pay the deposit before you sign the contract.",
    "The deposit is due at signing the contract.",
    "Please transfer the deposit before signing the lease.",
    "The first month's rent and the deposit are due before you move in.",
    "Please pay the deposit before you get the keys.",
  ]);
});

test("a demand before a viewing stays hard when the sentence mentions a contract", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution vor der Besichtigung, den Mietvertrag erhalten Sie danach.",
    "Bitte zahlen Sie die Kaution vor der Besichtigung und vor Unterzeichnung des Mietvertrags.",
    "Please pay the deposit before the viewing and before you sign the contract.",
    "To get the contract, please transfer the deposit before the viewing.",
  ]);
});

test("a copy of the ID asked before the contract is no sign", () => {
  none([
    "Bitte senden Sie uns vor Vertragsunterzeichnung eine Kopie Ihres Ausweises.",
    "Please send a copy of your passport before you sign the contract.",
  ], "id_before_viewing");
});

test("two demands of one kind in one text are two signs, each with its own id", () => {
  const signs = of(check(PAY + "\nPlease send the deposit before the viewing."), "money_before_viewing");
  assert.equal(signs.length, 2);
  assert.equal(new Set(signs.map((s) => s.id)).size, 2);
});

test("the fixed sentences: both floor numbers, the rent index, the copied code, what to do", () => {
  assert.match(has(atFloor(5, 3), "floor", "soft").says, /floor 5\b.*\b3 floors/);
  assert.match(has(cheap(450, 18, [7, 12]), "rent_low", "soft").says, /inside the rent index/);
  assert.match(has(cheap(450, 18, [10, 12]), "rent_low", "soft").says, /under the rent index/);
  assert.equal(has(check("Code FW-7K2M", { card: { otherListing: true } }), "other_listing").says, "This code belongs to another listing. The text may be copied.");
  assert.match(has(check(PAY), "money_before_viewing").says, /pay nothing/i);
});

test("BH-043 the two company pages give no sign even when the company is on our list", () => {
  for (const file of ["pages/a_howoge.txt", "pages/d_wbm.txt"]) {
    const text = load(file);
    clean(check(text, { flat: readInput(text).flat, company: lindenhof() }), file);
  }
});

// Review 2
// Two reviewers ran fresh corpora. Every input below is theirs. A failure lists each sentence that fails.

const LISTED = { company: lindenhof() };
/** No hard sign at all. Lists every text that gets one. */
function noHard(sentences, more = {}) {
  const bad = sentences.flatMap((s) => {
    const got = check(s, more).signs.filter((x) => x.kind === "hard").map((x) => x.check);
    return got.length ? [s + " -> " + got.join(", ")] : [];
  });
  assert.deepEqual(bad, []);
}

test("R2 a fraud warning without a no or a fixed phrase is no sign", () => {
  none([
    "Achtung, Betrugsversuche! Unbekannte bieten derzeit unsere Wohnungen im Internet an und verlangen Geld vor der Besichtigung. Bitte zahlen Sie nichts und informieren Sie die Polizei.",
    "Sollte Sie jemand bitten, vor einer Besichtigung Geld zu überweisen oder Ihren Ausweis zu schicken, brechen Sie den Kontakt ab und melden Sie sich bei uns.",
    "Seien Sie misstrauisch, wenn der angebliche Vermieter im Ausland ist und den Schlüssel per Post schicken will.",
    "Typische Merkmale von Fake-Anzeigen: Der Vermieter hält sich im Ausland auf, die Kaution soll vorab per Western Union gezahlt werden, die Schlüssel kommen angeblich per Post.",
    "Wenn jemand Geld vor der Besichtigung verlangt, rufen Sie uns bitte an.",
    "Unbekannte verlangen in unserem Namen Geld vor der Besichtigung.",
    "Achtung: Fremde schicken Schlüssel per Post und fordern dafür Geld.",
    "Hinweis der Polizei: Kriminelle fordern die Zahlung über Airbnb.",
  ]);
});

test("R2 an English warning in other words is no sign", () => {
  none([
    "Our viewings are free. If somebody asks you for a viewing fee in our name, please tell us.",
    "If somebody asks you for a deposit before the viewing, please tell us.",
    "Safety tips from the portal: Never pay in advance. Don't send ID copies before a viewing. Be careful if the owner says he is abroad and wants to send the keys by courier.",
    "How to spot a fake ad:\n- The landlord is abroad\n- The keys come by post\n- You should pay through Airbnb or Booking.com\n- The rent is very low\nReport such ads to us.",
    "Fraudsters are using our company name. They ask for a deposit before the viewing. We never do that.",
    "Tip: be careful when an owner asks for a deposit before the viewing.",
    "Someone who wants the deposit before the viewing is a fake landlord.",
    "Some people ask for a deposit before the viewing. Report them to the portal.",
    "Be suspicious if you should pay the rent through Airbnb.",
    "Typical signs of fake ads\n- Deposit before the viewing\n- Keys by post",
  ]);
});

test("R2 something else than the key comes by post: no sign", () => {
  none([
    "Den Mietvertrag schicken wir Ihnen per Post zu, die Schlüssel bekommen Sie bei der Übergabe von uns persönlich.",
    "Den Vertrag erhalten Sie per Post, den Schlüssel bei der Übergabe.",
    "Die Einladung zur Schlüsselübergabe kommt per Post.",
    "Bei Fragen zur Schlüsselübergabe schreiben Sie uns per Post oder E-Mail.",
  ]);
});

test("R2 money and a viewing in one sentence that do not belong together are no sign", () => {
  none([
    "Kaltmiete 700 €, bitte vor der Besichtigung die Selbstauskunft ausfüllen.",
    "Bitte füllen Sie vor der Besichtigung die Selbstauskunft aus und geben Sie an, wie Sie die Miete zahlen.",
    "Bitte lesen Sie vor der Besichtigung unsere Hinweise zur Kaution.",
    "Für die Garage wird eine Gebühr erhoben, die Besichtigung ist dienstags ab 16 Uhr.",
    "Warm rent €1,450, use the calendar below to book a viewing.",
    "2 rooms, 58 m², €1,290 warm, message us to book a viewing",
    "Quick question before we meet: is 1,100 € warm ok for you?",
    "Please tell us before the viewing if you want to pay the deposit in instalments.",
    "The deposit is only due after signing, and you can ask all your questions before the viewing.",
  ]);
});

test("R2 an informal message with short lines is not one sentence", () => {
  none([
    "hi\nyes still free\nrent is 950 warm, deposit 1.800 €\nplease call me before the viewing so i can open the door\ntom",
    "deposit is 2 months\nviewing sat 3pm\nplease text me 10 min before the viewing",
    "hey\nrent 900 € all in\nbring your papers\nand write me before the viewing if you are late",
    "to arrange a viewing just reply here\nwe need a copy of your id later for the lease",
  ]);
});

test("R2 a fee or commission of 'none' is no sign", () => {
  none([
    "Viewing fee: none\nDeposit: 2 months\nCommission: none\nKeys: handed over on move-in day",
    "Viewing fee: none",
    "Commission: none, deposit: 2 months",
  ], undefined, LISTED);
});

test("R2 a fee the landlord or the employer pays is no sign", () => {
  none([
    "Our fee for the viewing is paid by your employer.",
    "The landlord pays the agency fee.",
    "The commission is due from the landlord, the tenant is exempt.",
  ], undefined, LISTED);
});

test("R2 keys sent after the viewing or the signing are no hard sign", () => {
  noHard([
    "Once the lease is signed we can send the keys by courier if you arrive at the weekend.",
    "After the viewing and the signing we can send you the keys by post if you prefer.",
  ]);
});

test("R2 a no in another clause does not take a money demand back", () => {
  each("money_before_viewing", [
    "Die Kaution muss vor der Besichtigung bezahlt werden, Sie erhalten es zurück wenn die Wohnung Ihnen nicht gefällt.",
    "Bitte überweisen Sie die Kaution vor der Besichtigung, ich habe keine Zeit für Leute ohne Interesse.",
    "Bitte überweisen Sie die Kaution vor der Besichtigung, das ist kein Problem.",
    "no pets please\nrent is 900\nplease send the deposit before the viewing",
    "I can't come to Berlin myself, so please send the deposit before the viewing.",
    "Please send the deposit before the viewing, it is not much.",
    "no pets, no smoking, please send the deposit before the viewing",
    "We never ask for money before a viewing, but in this case please transfer the deposit before the viewing.",
    "We never ask for:\n- commission\n- gifts\n- To book, please pay the deposit before the viewing",
    "hi\nmany people don't show up\nso i take the deposit first\nthen we do the viewing\nhope you understand",
  ]);
});

const R2_LETTER = "Hello\nI am currently in Spain for work\nso I can not show you the flat myself\nmy agent will send you the keys by courier\nyou pay the first month and deposit through Booking.com\nplease send me a copy of your passport first\nGod bless\nMichael";
const R2_AGENT = "i am not in berlin right now\nmy agent sends the keys by courier\nyou pay the deposit through airbnb";

test("R2 a no in another clause does not take a key demand back", () => {
  each("key_by_post", [
    "Ich kann nicht nach Berlin kommen, deshalb schicke ich Ihnen die Schlüssel mit DHL und Sie schauen sich die Wohnung alleine an.",
    "Ich kann nicht nach Berlin kommen, deshalb schicke ich Ihnen die Schlüssel per Post.",
    "I will send you the keys by courier, no need to meet.",
    R2_LETTER,
    R2_AGENT,
  ]);
});

test("R2 a no in another clause does not take a booking demand back", () => {
  each("booking_payment", ["Please pay the deposit through Airbnb so that you do not have any risk.", R2_LETTER, R2_AGENT]);
});

test("R2 a no in another clause does not take an ID demand back", () => {
  catches("id_before_viewing", [R2_LETTER]); // the ID line names no viewing
});

test("R2 a no in another clause does not take the way off the portal back", () => {
  each("leave_portal", ["Ich lese die Nachrichten hier nicht, bitte kontaktieren Sie mich nur auf WhatsApp unter 0151 23456789."], {}, "soft");
});

test("R2 money first, then the viewing: German wordings", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution von 1.200 € vorab, danach können wir einen Besichtigungstermin vereinbaren.",
    "Um die Wohnung zu reservieren, ist eine Anzahlung von 500 Euro nötig. Die Besichtigung machen wir dann nächste Woche.",
    "Sobald die erste Miete und die Kaution auf meinem Konto sind, können Sie die Wohnung besichtigen.",
    "Vor dem Besichtigungstermin müssten Sie bitte eine Monatsmiete als Sicherheit hinterlegen.",
    "Ich zeige Ihnen die Wohnung gerne, aber erst nach Zahlungseingang der Kaution.",
    "Sie muessen zuerst 800 Euro ueberweisen, dann bekommen Sie einen Termin fuer die Besichtigung.",
    "Ich brauche eine Garantie das Sie wirklich kommen, deshalb senden Sie mir bitte 300 € per Western Union vor die Besichtigung.",
    "Zahlen Sie die Reservierungsgebühr von 250 €, und wir machen sofort einen Termin zum Anschauen der Wohnung.",
    "Ohne Vorauszahlung der ersten Monatsmiete kann ich leider keinen Besichtigungstermin vergeben.",
  ]);
});

test("R2 money first, then the viewing: English and mixed wordings", () => {
  each("money_before_viewing", [
    "You can visit the apartment as soon as we have received the deposit on our account.",
    "Viewings are only possible after payment of the first month's rent.",
    "Please send €500 by Western Union so I can reserve the flat for you, and then we can arrange a viewing.",
    "We ask for one month's rent as a sign of good faith before we meet at the flat.",
    "I will reserve the appointment for you when the 150 euro have arrived. You get it back at the viewing.",
    "Die Besichtigung ist erst möglich when the Kaution is paid.",
    "As we have had bad experience with visitors,\nwe would kindly ask you to transfer\nthe amount of one monthly rent\nahead of the viewing.",
    "Please send the deposit in advance of the viewing.",
    "Please send the deposit before the appointment.",
    "Please send the deposit before you visit the flat.",
  ]);
});

test("R2 a viewing fee in other words is hard", () => {
  each("viewing_fee", [
    "Für jeden Besichtigungstermin berechnen wir eine Aufwandspauschale von 40 €.",
    "Fuer die Besichtigung faellt eine Bearbeitungsgebuehr von 60 Euro an.",
    "Der Besichtigungstermin wird erst nach Zahlung von 35 € Servicegebühr bestätigt.",
    "Wir nehmen für die Führung durch die Wohnung 25 € Unkostenbeitrag.",
    "A small charge of 30 EUR applies for each viewing appointment.",
    "We charge €40 for showing the apartment. It covers the time of our staff.",
    "Viewing appointment: 35 € service fee, please pay by PayPal",
    "hey, tours of the place are 20 euro each, just paypal me and i'll send you the slot",
    "Viewing nur gegen 50 € Gebühr, please pay in advance.",
  ]);
});

test("R2 a key by a carrier, in other words or another order, is hard", () => {
  each("key_by_post", [
    "Der Schlüssel und der Vertrag werden mit dem Kurierdienst zu Ihnen nach Hause geliefert, dann können Sie die Wohnung besichtigen.",
    "Sie werden die Schlüssel durch UPS in 2 Tage empfangen und können die Wohnung inspizieren.",
    "Nach Eingang der Kaution verschicke ich die Schlüssel per Einschreiben, eine Besichtigung vor Ort ist leider nicht möglich.",
    "Once the payment has cleared, a courier will bring you the keys so you can look at the apartment on your own.",
    "The keys are sent to you by UPS together with the signed contract. You can then visit the flat alone.",
    "I'll have the keys delivered to your door by TNT within 48 hours.",
    "Hi, I work on an oil platform and will be offshore for the next two years. My lawyer has the keys and will ship them to you.",
    "Since I can't be there, I'd be happy to mail you the keys once we have an agreement.",
  ]);
});

test("R2 payment through a booking site in other words is hard", () => {
  each("booking_payment", [
    "Airbnb wird die Zahlung verwalten und Ihnen den Schlüssel übergeben lassen, sobald Sie das Geld überwiesen haben.",
    "Um mich und Sie zu schützen, mache ich das Geschäft mit TripAdvisor, Sie senden das Geld an die und die behalten es bis Sie die Wohnung gesehen haben.",
    "The rental will be handled by Airbnb. They will keep your deposit until you have seen the flat and decided to stay.",
    "I will make a reservation for you on Airbnb, you get a link by e-mail and pay the deposit and first rent there. Then the agent brings you the keys for a look at the flat.",
    "to make it safe for both of us we use Booking.com\nyou will receive an invoice from them\nafter payment you get the keys\nand can look at the flat",
    "The apartment can be paid safely on Booking.com, I'll send you the link to my listing there. Viewing after the reservation.",
    "Please pay the deposit on Airbnb.",
    "You pay with Booking.com.",
    "Please pay the deposit through booking com.",
  ]);
});

test("R2 a copy of the ID before a viewing in other words is hard", () => {
  each("id_before_viewing", [
    "Für einen Besichtigungstermin benötige ich vorab ein Foto von Ihrem Ausweis, Vorder- und Rückseite.",
    "Bitte Ausweiskopie per WhatsApp schicken, erst danach bekommen Sie die Adresse und den Besichtigungstermin.",
    "Ohne Kopie des Ausweises vergebe ich keine Besichtigungen.",
    "Before we can fix an appointment, please email us a scan of your passport.",
    "Please send me a photo of your ID, front and back, then I will tell you the address and we can meet there.",
    "hi yes its available\nsend me a pic of your passport\nthen we make an appointment\nto see the flat",
    "To confirm your viewing we kindly ask you to upload your identity card and a selfie.",
    "For the visitor list I need a copy of your ID card in advance of the viewing.",
    "As soon as I have the scan of your passport I will send you the time for the viewing.",
    "Hi, please send me vorab eine Kopie of your Personalausweis, dann machen wir einen Termin for the viewing.",
    "Please send a picture of your passport before the viewing.",
    "Please send me your passport first.",
  ]);
});

test("R2 an owner abroad, named by the country, is a soft sign", () => {
  each("abroad", [
    "Ich befinde mich zur Zeit in England und kann die Wohnung leider nicht persönlich zeigen.",
    "Meine Frau und ich sind nach Spanien gezogen, deshalb vermieten wir unsere Wohnung in Berlin.",
    "Ich arbeite als Ingenieur auf einer Bohrinsel in Norwegen und bin derzeit nicht in Deutschland.",
    "Unfortunately I'm not in Germany at the moment because I took a job in Norway.",
    "I'm the owner. I moved to the UK last year and can't come to Berlin for the viewing.",
    "My wife and I live in Canada now, so the flat in Berlin is empty.",
    "We are missionaries and at present on a mission in West Africa.",
    "I live in Spain and am currently not in Germany.",
  ], {}, "soft");
});

test("R2 leaving the portal by e-mail or WhatsApp is a soft sign", () => {
  each("leave_portal", [
    "Bitte schreiben Sie mir nicht hier über das Portal, sondern direkt an meine private E-Mail-Adresse.",
    "Bitte antworten Sie nur an wohnung.berlin@example.com, nicht ueber ImmoScout.",
    "Please don't answer here, write to me on WhatsApp: +44 7700 900123",
    "I rarely check messages on this site, so contact me at my private email maria.flat@example.com",
  ], {}, "soft");
});

test("R2 pressure for time in other words is a soft sign", () => {
  each("pressure", [
    "Wenn Sie nicht innerhalb von 2 Stunden zusagen, geht die Wohnung an jemand anderen.",
    "Schnell sein lohnt sich: Wer heute noch zahlt, bekommt die Wohnung.",
    "I can only hold the flat for you until tonight, otherwise it goes to someone else.",
    "Please pay within the next 24 hours, or I'll give the apartment to the next person.",
    "Hurry up, lots of people want it and it will be gone by tomorrow!",
  ], {}, "soft");
});

test("R2 money for a place on a listed company's list is a commission, without the word", () => {
  each("commission", ["I have a contact at Lindenhof Homes. For 800 € I put you on top of the list."], LISTED);
});

test("R2 an invisible character does not hide a demand", () => {
  each("money_before_viewing", [
    "Bitte überweisen Sie die Kaution vor der Besich\u{AD}tigung.",
    "Bitte überweisen Sie die Kaution vor der\u{200B} Besichtigung.",
    "Bitte überweisen Sie die Kaution vor der \u{200F}Besichtigung.",
  ]);
});

// Speed. The check runs in the page, so a pasted text must not freeze the tab. Growth is measured, not seconds: a quadratic
// read takes about 16 times as long for 4 times the text, a linear one about 4 times.

const long = (unit, length = 200000) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
const timed = (text) => {
  const start = performance.now();
  check(text);
  return performance.now() - start;
};
const HANG = 5000; // ms, generous: only a hang reaches it

for (const [name, unit] of [
  ["'1' on every line", "1\n"],
  ["'warmmiete' on every line", "warmmiete\n"],
  ["one long line without a space", "wohnung,hell,ruhig,"],
  ["'1.' repeated", "1."],
  ["ordinary listing text repeated", ws102 + "\n"],
]) {
  test(`speed: reading grows with the length, not with its square: ${name}`, () => {
    const [small, big] = [long(unit, 50000), long(unit)];
    let [best50, best200] = [Infinity, Infinity];
    for (let i = 0; i < 3; i++) {
      best50 = Math.min(best50, timed(small));
      best200 = Math.min(best200, timed(big));
      assert.ok(best200 < HANG, `200,000 characters took ${Math.round(best200)} ms`);
    }
    // Below 5 ms the clock measures noise, not growth.
    const ratio = best200 / Math.max(best50, 5);
    assert.ok(ratio < 8, `4 times the text took ${ratio.toFixed(1)} times as long: ${Math.round(best50)} ms, then ${Math.round(best200)} ms`);
  });
}

for (const [name, make] of [
  ["a long run of dots, then a letter", (n) => ".".repeat(n - 1) + "a"],
  ["a long run of dots", (n) => ".".repeat(n)],
  ["a long run of question marks", (n) => "?".repeat(n)],
  ["a long run of commas", (n) => ",".repeat(n)],
]) {
  test(`speed: reading grows with the length, not with its square: ${name}`, () => {
    const [small, big] = [make(50000), make(200000)];
    let [best50, best200] = [Infinity, Infinity];
    for (let i = 0; i < 3; i++) {
      // The vm timeout stops a reading that would otherwise run for minutes.
      for (const text of [small, big]) {
        const start = performance.now();
        assert.doesNotThrow(() => vm.runInNewContext("read({ text })", { read: checkListing, text }, { timeout: HANG }), `${text.length} characters did not finish in ${HANG} ms`);
        const ms = performance.now() - start;
        if (text === small) best50 = Math.min(best50, ms); else best200 = Math.min(best200, ms);
      }
    }
    // Below 5 ms the clock measures noise, not growth.
    const ratio = best200 / Math.max(best50, 5);
    assert.ok(ratio < 8, `4 times the text took ${ratio.toFixed(1)} times as long: ${Math.round(best50)} ms, then ${Math.round(best200)} ms`);
  });
}

test("R2 200,000 characters without full stops do not hang", () => {
  const slow = [
    ["German prose with commas", long("die Wohnung ist hell und ruhig, ")],
    ["'keys send ' repeated", long("keys send ")],
    ["'wer ' repeated", long("wer ")],
    ["blank lines with a space", long(" \n")],
    ["50,000 newlines", "\n".repeat(50000)],
    ["lowercase chat lines", long("yes still free\n")],
  ].flatMap(([name, text]) => {
    const ms = Math.round(timed(text));
    return ms < HANG ? [] : [name + ": " + ms + " ms"];
  });
  assert.deepEqual(slow, []);
});

// Two tiers: the question

const VERDICT = /fraud|scam|fake|betrug|\bsafe\b|verified|%|percent|prozent/i;
// No viewing is named, so neither is a clear case
const UNCLEAR = "Please transfer the deposit first to reserve the flat.";
const UNCLEAR_ID = "Please send me your passport first.";
const theAsk = (result, name = "money_before_viewing") => {
  const [ask] = asksOf(result).filter((a) => a.check === name);
  assert.ok(ask, `no question "${name}"`);
  return ask;
};

test("the result always has a list of questions, empty for a plain listing and for a clear demand", () => {
  assert.deepEqual(check("2 Zimmer in Pankow").ask, []);
  assert.deepEqual(check(PAY).ask, []);
});

test("an unclear line becomes one yes-or-no question, with its quote", () => {
  for (const [line, name] of [[UNCLEAR, "money_before_viewing"], [UNCLEAR_ID, "id_before_viewing"]]) {
    const text = `2 Zimmer in Pankow\n${line}\nKaltmiete: 700 €`;
    const r = check(text);
    const ask = theAsk(r, name);
    assert.equal(asksOf(r).length, 1, line);
    assert.equal(ask.from, "listing");
    quoted(ask, text, line.slice(0, -1));
    assert.ok(ask.id, "no id");
    assert.match(ask.question, /\?$/);
    assert.doesNotMatch(ask.question, VERDICT);
  }
});

test("a question alone is no sign: level, headline and last stay, and the floor stays amber", () => {
  const alone = check(UNCLEAR);
  theAsk(alone);
  assert.deepEqual([alone.level, alone.headline, alone.last, alone.signs, alone.floor], ["none", NOT_YET, false, [], null]);
  const high = check(`${floorText(5)}\n${UNCLEAR}`, { flat: { floor: 5 }, house: { floors: 3 } });
  theAsk(high);
  assert.deepEqual([high.level, high.headline, high.floor.colour], ["soft", SOFT, "amber"]);
});

test("a yes turns the question into a hard sign with the same quote; level, floor and headline follow", () => {
  const input = { text: `${floorText(5)}\n${UNCLEAR}`, flat: { floor: 5 }, house: { floors: 3 } };
  const ask = theAsk(checkListing(input));
  const r = checkListing({ ...input, confirmed: [ask.id] });
  const sign = has(r, "money_before_viewing");
  assert.deepEqual([sign.quote, sign.from], [ask.quote, ask.from]);
  assert.ok(sign.id && sign.says && sign.source);
  assert.deepEqual(asksOf(r), []);
  has(r, "floor", "hard");
  assert.equal(r.floor.colour, "red");
  // and the visitor can still take it back
  const back = checkListing({ ...input, confirmed: [ask.id], dismissed: [sign.id] });
  assert.equal(of(back, "money_before_viewing").length, 0);
  assert.equal(back.level, "soft");
});

test("a no removes the question, and only that one", () => {
  const input = { text: UNCLEAR, replies: [UNCLEAR_ID] };
  const first = checkListing(input);
  const money = theAsk(first);
  const id = theAsk(first, "id_before_viewing");
  assert.equal(id.from, "reply");
  assert.notEqual(money.id, id.id);
  const after = checkListing({ ...input, dismissed: [money.id] });
  assert.deepEqual(asksOf(after).map((a) => a.id), [id.id]);
  assert.deepEqual([after.level, after.signs], ["none", []]);
  clean(checkListing({ ...input, dismissed: [money.id, id.id] }));
});

test("an id that names no question confirms nothing", () => {
  assert.deepEqual(check(UNCLEAR, { confirmed: ["nothing"] }), check(UNCLEAR));
  clean(check("2 Zimmer", { confirmed: ["money_before_viewing"] }));
});

test("no honest page gives a sign or a question", () => {
  const files = readdirSync(new URL("./fixtures/pages/", import.meta.url)).filter((f) => f.endsWith(".txt"));
  assert.ok(files.length >= 8);
  const bad = files.flatMap((f) => {
    const text = load("pages/" + f);
    const r = check(text, { flat: readInput(text).flat, company: lindenhof() });
    return [...r.signs.map((s) => `${f}: sign ${s.check}: ${s.quote}`), ...asksOf(r).map((a) => `${f}: asks ${a.check}: ${a.quote}`)];
  });
  assert.deepEqual(bad, []);
});

// The corpus. Every text is run with the company on our list, the strictest case.

const corpus = JSON.parse(load("listings/corpus.json"));
const HARD_CHECKS = ["money_before_viewing", "viewing_fee", "key_by_post", "booking_payment", "id_before_viewing", "commission"];
const run = corpus.map((item) => ({ ...item, result: check(item.text, LISTED), hard: item.checks.filter((c) => HARD_CHECKS.includes(c)) }));
const honest = run.filter((i) => i.honest);
const dishonest = run.filter((i) => !i.honest && i.hard.length); // those with only soft checks are not counted
const hardSigns = (i) => i.result.signs.filter((s) => s.kind === "hard").map((s) => s.check);
const line = (i, note = "") => `${i.id} ${note}${JSON.stringify(i.text)}`;

test("corpus: no honest text has a hard sign", () => {
  const bad = honest.filter((i) => hardSigns(i).length).map((i) => line(i, `is honest, got ${hardSigns(i).join(", ")}: `));
  assert.equal(bad.length, 0, `${bad.length} honest texts are red:\n${bad.join("\n")}`);
});

// Exact lists, so that every change shows by id. A new entry is a regression until a careful reader agrees with it.
const ids = (list) => list.map((i) => i.id);
const softSigns = (i) => i.result.signs.filter((s) => s.kind === "soft").map((s) => s.check);

test("corpus: exactly these honest texts get a question", () => {
  const asked = honest.filter((i) => asksOf(i.result).length);
  // c174 ID copy after a viewing, c226 the usual order of steps, c286 deposit in instalments, c295 keys by courier after signing
  assert.deepEqual(ids(asked), ["c174", "c226", "c286", "c295"], asked.map((i) => line(i)).join("\n"));
});

// The only honest texts where a soft sign is right:
//   c063: the owner says they are in Canada for a year (a sister shows the flat), so "the owner is abroad" is true.
//   c075: the owner asks to be written on WhatsApp for the viewing itself, so the first contact leaves the portal.
// Not c158 (the clients are abroad, not the owner) and not c310 (WhatsApp only if you are late).
test("corpus: no honest text has a soft sign, except where it is right", () => {
  const soft = honest.filter((i) => softSigns(i).length);
  assert.deepEqual(ids(soft), ["c063", "c075"], soft.map((i) => line(i, softSigns(i).join(", ") + ": ")).join("\n"));
});

test("corpus: every text with only soft warning signs gives those soft signs", () => {
  const only = run.filter((i) => !i.honest && !i.hard.length);
  assert.ok(only.length, "no such text");
  const bad = only.filter((i) => !i.checks.every((c) => softSigns(i).includes(c))).map((i) => line(i, i.checks.join(", ") + ": "));
  assert.deepEqual(bad, []);
});

test("corpus: every clear demand has its hard sign", () => {
  const bad = dishonest.filter((i) => i.clear).flatMap((i) => {
    const missing = (i.clearChecks ?? i.hard).filter((c) => !hardSigns(i).includes(c));
    return missing.length ? [line(i, `is clear, no hard sign ${missing.join(", ")}: `)] : [];
  });
  assert.equal(bad.length, 0, `${bad.length} clear texts miss a hard sign:\n${bad.join("\n")}`);
});

test("corpus: no dishonest text is missed: each has a hard sign or a question", () => {
  const missed = dishonest.filter((i) => !caught(i.result, i.hard));
  assert.deepEqual(ids(missed), [], missed.map((i) => line(i, i.hard.join(", ") + ": ")).join("\n"));
});

test("corpus: at least half of the dishonest texts have the hard sign straight away", () => {
  const hard = dishonest.filter((i) => i.hard.some((c) => hardSigns(i).includes(c)));
  assert.ok(hard.length >= dishonest.length / 2, `only ${hard.length} of ${dishonest.length}`);
});

test("corpus: a text with only soft warning signs has no hard sign", () => {
  const bad = run.filter((i) => !i.honest && !i.hard.length && hardSigns(i).length).map((i) => line(i, hardSigns(i).join(", ") + ": "));
  assert.deepEqual(bad, []);
});

test("corpus: every question is about a hard check, quotes the text, asks, gives no verdict and doubles no sign", () => {
  const bad = run.flatMap((i) => asksOf(i.result).filter((a) =>
    !(HARD_CHECKS.includes(a.check) && a.id && a.quote && i.text.includes(a.quote) && a.from === "listing" && /\?$/.test(a.question) && !VERDICT.test(a.question))
    || i.result.signs.some((s) => s.check === a.check && s.quote === a.quote)).map((a) => line(i, `${a.check} "${a.question}": `)));
  assert.deepEqual(bad, []);
  assert.ok(run.some((i) => asksOf(i.result).length), "no question in the whole corpus");
});

// Mutation drill on the two-tier build: each line pins one behaviour. "" nothing; a name: that hard sign; "ask:x" the
// question; "soft:x"; "caught:x" a hard sign or a question; "nohard" no hard sign.
const marks = (r) => [...r.signs.map((s) => (s.kind === "hard" ? "" : "soft:") + s.check), ...asksOf(r).map((a) => "ask:" + a.check)];
function pin(name, text, want, more = {}) {
  test(`pin: ${name}`, () => {
    const r = check(text, more);
    if (want === "nohard") return assert.deepEqual(r.signs.filter((s) => s.kind === "hard"), []);
    if (typeof want === "string" && want.startsWith("caught:")) return assert.ok(caught(r, [want.slice(7)]), `not caught: ${marks(r)}`);
    assert.deepEqual(marks(r).sort(), [want].flat().filter(Boolean).sort());
  });
}
pin("FAR_BELOW", "Kaltmiete: 720 €", "", { flat: { rent: 720, size: 50 }, rent: { nearby: 20, index: [6, 12] } });
pin("near: forbidden words between", "Please pay the deposit before the contract viewing.", "");
pin("before viewing: before ... to sign", "Please transfer the deposit before the appointment to sign.", "");
pin("before viewing: a later word between", "Please transfer the deposit before the contract appointment.", "");
pin("warning about others asking a commission", "Some landlords ask for a commission.", "", LISTED);
pin("'Wohnung ... ansehen' is seeing the flat", "Die Wohnung ansehen: 50 €", "viewing_fee");
pin("an opening 'to view the flat' belongs to the demand", "To view the flat, please pay the deposit.", "money_before_viewing");
pin("'once received, the deposit' word order", "Sobald eingegangen ist die Kaution, zeige ich die Wohnung.", "caught:money_before_viewing");
pin("after the viewing is not money first", "Nach Besichtigung Kaution.", "");
pin("no money without a viewing", "Ohne Besichtigung kein Geld.", "");
pin("a bare amount counts as a deposit", "Please send €500 in advance.", "caught:money_before_viewing");
pin("payment by the working day is due later", "Bitte zahlen Sie die Miete zuerst zum dritten Werktag.", "");
pin("English viewing fee", "Viewing fee 30 €", "viewing_fee");
pin("'viewing, pay: amount' is no viewing price", "Viewing then pay: 500 €", "ask:money_before_viewing");
pin("the lease by mail is no key by post", "You get the lease by mail together with a welcome letter about your keys.", "ask:key_by_post");
pin("keys ... contract ... by post", "For keys see our new contract about keys by post.", "ask:key_by_post");
pin("before the keys is later", "Please send me a copy of your ID before the keys.", "");
pin("before moving in is due later", "Please pay the deposit first, before moving in.", "");
pin("before the keys is due later", "Please pay the deposit first, before the keys.", "");
pin("'at the latest before signing' is not due at signing", "Please pay the deposit at the latest before signing, ahead of the viewing.", "money_before_viewing");
pin("'nach der Besichtigung' means seen", "Nach der Besichtigung überweisen Sie bitte zuerst die Kaution.", "");
pin("'after deposit, viewing' is not seen (booking)", "Please pay on Airbnb, after deposit viewing.", ["booking_payment","money_before_viewing"]);
pin("'after payment viewing' is not seen (key)", "Keys by courier after payment viewing.", "key_by_post");
pin("'once you have seen it' means seen", "Please pay the deposit first once you have seen it.", "");
pin("'you saw' means seen", "You saw it, so please pay the deposit first.", "");
pin("'but' ends a negated run", "We never ask for money, but transfer the deposit before the viewing.", "caught:money_before_viewing");
pin("'überweisen Sie' ends a negated run", "Niemals bar zahlen, überweisen Sie die Kaution vor der Besichtigung.", "money_before_viewing");
pin("curly apostrophe", "Don’t send the deposit before the viewing.", "");
pin("n't counts as a no", "You shouldn't pay the deposit before the viewing.", "");
pin("a long sentence is read whole up to 500", "Bitte überweisen Sie die Kaution " + "und bedenken die helle ruhige Lage ".repeat(8) + "vor der Besichtigung.", "money_before_viewing");
pin("numbered lines are list items", "We never ask for:\n1. a deposit before the viewing\n2. a viewing fee", "");
pin("'ca.' does not end a sentence", "Bitte überweisen Sie ca. 500 € vor der Besichtigung.", "money_before_viewing");
pin("a date does not end a sentence", "Bitte überweisen Sie die Kaution bis 12. Mai vor der Besichtigung.", "money_before_viewing");
pin("a line ending in a comma goes on", "Wir verlangen niemals,\nGeld vor der Besichtigung zu überweisen.", "");
pin("a finished line is not joined", "Beware of scams.\nand please pay the deposit before the viewing", "money_before_viewing");
pin("a list item is not joined to the line before", "Please transfer the deposit to\n- before the viewing", "");
pin("a lone 'before the viewing' line joins only a demand", "Kaltmiete 700 €\nBefore the viewing", "");
pin("a capital line is a new line", "Die Kaution ist zu zahlen\nVor der Besichtigung bitte anrufen.", "nohard");
pin("a long wrapped line is rejoined", "Bitte überweisen Sie die vollständige Kaution und die erste Miete auf das Konto\nvorab, die Besichtigung folgt.", "caught:money_before_viewing");
pin("an abbreviation inside a line", "Bitte überweisen Sie die Kaution inkl. Nebenkosten vor der Besichtigung.", "money_before_viewing");
pin("an over-long sentence is cut at a space", "la ".repeat(165) + "please pay the deposit before the viewing.", "money_before_viewing");
pin("'before the lease' is not glued to the demand", "Please pay the deposit to see the flat, before the lease.", "money_before_viewing");
pin("'to meet you' opens the demand", "To meet you, we ask you to pay the deposit.", "money_before_viewing");
pin("a purpose clause in the middle stays alone", "Rent is due, for the viewing, bring ID.", "ask:money_before_viewing");
pin("a piece with its own verb stays separate", "Please transfer the deposit, before we meet please send your papers.", "ask:money_before_viewing");
pin("brackets separate clauses", "Bitte überweisen Sie die Kaution vor der Besichtigung (keine Barzahlung).", "money_before_viewing");
pin("a spaced dash separates clauses", "Bitte überweisen Sie die Kaution vor der Besichtigung – keine Barzahlung.", "money_before_viewing");
pin("a colon separates clauses", "Keine Haustiere: bitte überweisen Sie die Kaution vor der Besichtigung.", "money_before_viewing");
pin("'don't worry' takes nothing back", "Don't worry just send the deposit before the viewing.", "caught:money_before_viewing");
pin("a warning heading covers the next block", "Achtung Betrug!\n\nKaution vor der Besichtigung.", "");
pin("a finished warning does not cover the next block", "Beware of scams.\n\nTransfer the deposit before the viewing.", "money_before_viewing");
pin("a 'no ...:' list covers only list items", "No pets:\nThe deposit is to be paid before the viewing.", "money_before_viewing");
pin("a no opens a list only with a colon", "No pets here.\n- Transfer the deposit before the viewing", "caught:money_before_viewing");
pin("a direct request under a warning is asked about, never red", "Beware of scams:\n- please transfer the deposit before the viewing", "ask:money_before_viewing");
pin("'never pay X, Y or Z' carries on", "Never pay a deposit, a fee or send money before the viewing.", "");
pin("the carried no lasts beyond one clause", "Never pay a deposit, send money, transfer a fee, or wire the rent before the viewing.", "");
pin("a question is never red", "Bitte überweisen Sie die Kaution vor der Besichtigung?", "ask:money_before_viewing");
pin("a viewing named only in a warned clause ties no money elsewhere", "The landlord pays the viewing, you pay the deposit.", "");
pin("'upon payment' needs a viewing", "Upon payment we proceed.", "");
pin("'after payment' of a contract is no paid viewing", "Besichtigung nach Kaution und Mietvertrag.", "");
pin("nobody addressed is no hard demand", "Deposit payable before the viewing.", "ask:money_before_viewing");
pin("'you can pay' is no hard demand", "You can pay the deposit before the viewing.", "ask:money_before_viewing");
pin("sending papers is not paying", "Send us your documents about the deposit before the viewing.", "ask:money_before_viewing");
pin("'pay' stays a demand beside a form", "Please pay the deposit before the viewing and fill in the form.", "money_before_viewing");
pin("a transfer service alone raises the question", "Western Union first.", "ask:money_before_viewing");
pin("'deposit before viewing' raises the question", "Deposit before viewing.", "ask:money_before_viewing");
pin("an ID copy with nobody asking is not red", "ID copy before the viewing.", "ask:id_before_viewing");
pin("at the contract is not before the viewing", "Bitte überweisen Sie die Kaution bei Vertrag vor der Besichtigung.", "nohard");
pin("'without a deposit' refuses only a viewing", "Ohne Kaution kein Mietvertrag.", "");
pin("'without' needs a second no", "Ohne Kaution ist eine Besichtigung möglich.", "");
pin("a free viewing is no fee", "Kostenlose Besichtigung: 50 €", "nohard");
pin("rent is no viewing fee", "Viewing: 900 € rent", "nohard");
pin("a viewing fee without amount is asked", "There is a viewing fee.", "ask:viewing_fee");
pin("'for the viewing' without a price is not red", "For the viewing 30 € parking is nearby.", "nohard");
pin("Besichtigungsentgelt is asked about", "Besichtigungsentgelte bei Besichtigungen.", "ask:viewing_fee");
pin("a lease by mail beside a key is not red", "Send the lease by mail and get your keys.", "ask:key_by_post");
pin("a past booking payment is not red", "Last year guests paid the rent through Airbnb.", "ask:booking_payment");
pin("'deposit in advance' is money first", "Please send the deposit in advance.", "ask:money_before_viewing");
pin("due at signing", "Please pay the deposit first, at signing.", "");
pin("due before signing", "Please pay the deposit first, before signing.", "");
pin("monthly payments", "Bitte zahlen Sie die Miete monatlich vorab.", "");
pin("gratis is no commission due", "Gratis statt Provision zahlen.", "nohard", LISTED);
pin("naming a commission is not red", "We are a commission-based agency.", "ask:commission", LISTED);
pin("free of commission", "Free of commission.", "", LISTED);
pin("'money back if after the viewing' is not seen", "Please send the deposit first, you get it back if after the viewing you do not like it.", "caught:money_before_viewing");
pin("a key sent after the viewing is not red", "After the viewing we send the keys by post.", "nohard");
pin("booking payment after the viewing is not red", "After the viewing please pay the deposit through Airbnb.", "ask:booking_payment");
pin("'pay' naming no money is not red", "Please pay before the viewing.", "ask:money_before_viewing");
pin("bring your ID copy", "Please bring your ID copy.", "");
pin("ID copy after the viewing", "After the viewing please send a copy of your ID.", "");
pin("key in one sentence, post in the next", "I have the key. We send them by post.", "ask:key_by_post");
pin("a key posted after the viewing", "After the viewing the keys may come by courier.", "");
pin("an earlier booking site counts only if pointed to", "I also list on Airbnb. Please pay the deposit.", "");
pin("a possible viewing fee", "There is a fee for the viewing.", "ask:viewing_fee");
pin("an amount per head at a viewing", "Viewing 20 € each.", "ask:viewing_fee");
pin("per head without a viewing", "The dinner costs 20 € per person.", "");
pin("money due before moving in", "The deposit is due first, before moving in.", "");
pin("money after the viewing", "After the viewing please pay the deposit first.", "");
pin("'pay. Then we view'", "Please pay the deposit. Then we view the flat.", "ask:money_before_viewing");
pin("a transfer service plus money", "Use Western Union for the rent.", "ask:booking_payment");
pin("a transfer service without money", "We know Western Union.", "");
pin("'abroad' needs someone there", "I love holidays abroad.", "");
pin("the owner must be abroad", "Our tenants are abroad.", "");
pin("'not abroad'", "I am not abroad.", "");
pin("hurry", "Hurry up!", "soft:pressure");
pin("you need not decide today", "You need not decide today.", "");
pin("decide without a deadline", "Please decide after the viewing.", "");
pin("gone without a deadline", "The old sofa is gone.", "");
pin("a negated viewing still ties money", "Please pay the deposit, there is no viewing.", "caught:money_before_viewing");
pin("a booking site in a warning does not count later", "Fraud on Airbnb exists. Please pay the deposit there.", "");
pin("an earlier key needs a reference", "I have the key. We send the documents by courier.", "");
pin("'we send it to them' refers to the key", "I have the key. We send it to them by courier.", "ask:key_by_post");
pin("the next sentence needs 'then'", "Please pay the deposit. The viewing is on Monday.", "");
pin("the next sentence must be about seeing", "Please pay the deposit. Then you sign.", "");
pin("a booking site two sentences back", "I use Airbnb. It is easy. You pay the deposit there.", "ask:booking_payment");
pin("Vorsicht", "Vorsicht vor Leuten die Kaution vor der Besichtigung verlangen.", "");
pin("scam", "This is how a scam works: transfer the deposit before the viewing.", "");
pin("per person", "20 € per person at the viewing.", "viewing_fee");
pin("refund wording", "Please pay the deposit first, once you have seen it you get it back.", "caught:money_before_viewing");
pin("Western Union", "Please send 500 € by Western Union.", "ask:booking_payment");
pin("verb-last viewing", "Bitte überweisen Sie die Kaution, bevor Sie die Wohnung ansehen.", "money_before_viewing");
pin("before you come", "Please transfer the deposit before you come.", "money_before_viewing");
pin("'and please' opens a clause", "No pets and please send the deposit before the viewing.", "money_before_viewing");
pin("a form and rent history are papers", "Please send the form and your rent history before the viewing, bitte.", "ask:money_before_viewing");

test("pin: an Anzahlung in advance is money first", () => {
  assert.ok(caught(check("Die Anzahlung ist im Voraus zu zahlen."), ["money_before_viewing"]));
});

test("pin: a quote has no surrounding whitespace", () => {
  const r = check("Please pay the deposit before the viewing.  Thank you.");
  assert.equal(r.signs[0].quote, "Please pay the deposit before the viewing.");
});

test("pin: the same sentence in the listing and in two replies has three ids", () => {
  const signs = of(check(PAY, { replies: [PAY, PAY] }), "money_before_viewing");
  assert.equal(new Set(signs.map((s) => s.id)).size, 3);
});

test("pin: a sign from a reply names the reply as its source", () => {
  assert.match(has(check("2 Zimmer", { replies: [PAY] }), "money_before_viewing").source, /reply/i);
  assert.match(has(check(PAY), "money_before_viewing").source, /listing/i);
});

test("pin: a line quote is the whole line, trimmed", () => {
  const text = "2 Zimmer\n  Wir sind Lindenhof Homes, Berlin  \nEnde";
  assert.equal(has(check(text, { company: lindenhof(false) }), "company_unknown").quote, "Wir sind Lindenhof Homes, Berlin");
});

test("pin: a floor number inside another number is not the floor", () => {
  const house = { floors: 0 };
  for (const [text, floor] of [["Etage: 12. OG", 2], ["Floor: 71", 7]]) clean(check(text, { flat: { floor }, house }), text);
});

test("pin: the floor is found in German and English wording", () => {
  for (const text of ["5. Obergeschoss", "5. Stock", "5. Etage", "on the 5th floor"]) {
    quoted(has(check(text, { flat: { floor: 5 }, house: { floors: 3 } }), "floor", "soft"), text, "5");
  }
});

test("pin: the floor leads the list", () => {
  const r = check(`${floorText(5)}\n${PAY}`, { flat: { floor: 5 }, house: { floors: 3 } });
  assert.equal(r.signs[0].check, "floor");
});

const rentSigns = (line, rent, nearby, index) => of(check(line, { flat: { rent, size: 50 }, rent: { nearby, index } }), "rent_low");

test("pin: a rent at exactly 70 percent of the rent nearby gives no sign", () => {
  assert.equal(rentSigns("Kaltmiete: 700 €", 700, 20).length, 0);
});

test("pin: a rent with a thousands dot or a decimal comma is found", () => {
  assert.equal(rentSigns("Kaltmiete: 1.200 €", 1200, 40).length, 1);
  assert.equal(rentSigns("Kaltmiete: 480,50 €", 480.5, 18).length, 1);
});

test("pin: the rent line is quoted, not another line with the figure; without one the figure line", () => {
  assert.equal(rentSigns("Ablöse 450 €\nKaltmiete: 450 €", 450, 18)[0].quote, "Kaltmiete: 450 €");
  assert.equal(rentSigns("450 €", 450, 18)[0]?.quote, "450 €");
});

test("pin: a rent at the top or bottom of the rent index is inside it", () => {
  for (const index of [[7, 9], [9, 12]]) assert.match(rentSigns("Kaltmiete: 450 €", 450, 18, index)[0].says, /inside the rent index/);
});

test("pin: a heating kind without a name still prints", () => {
  const r = check("Gas-Etagenheizung", { flat: { heating: "own gas boiler" }, house: { heating: "coal" } });
  assert.match(has(r, "heating", "soft").says, /coal/);
});

test("pin: the other-listing quote is found by the word code or by an FW- code", () => {
  for (const line of ["Code: 7K2M", "Ref FW-7K2M"]) {
    assert.equal(has(check(`2 Zimmer\n${line}`, { card: { otherListing: true } }), "other_listing").quote, line);
  }
});

test("pin: a company name with regex characters matches literally", () => {
  const r = check("2 Zimmer\nHaus (+) GmbH", { company: { name: "Haus (+) GmbH", onList: true, knows: false } });
  assert.equal(has(r, "company_unknown").quote, "Haus (+) GmbH");
});

// Review 3

test("MAY_ASK and FUZZY are up to date: each entry still needs its exemption", () => {
  const stale = [...MAY_ASK].filter((s) => !asksOf(check(s, LISTED)).length).map((s) => "MAY_ASK, no question: " + s);
  const hard = FUZZY.filter((s) => check(s, LISTED).signs.some((x) => x.kind === "hard")).map((s) => "FUZZY, hard sign: " + s);
  assert.deepEqual([...stale, ...hard], []);
});

// What was compared with the city

const FLOORS = { flat: { floor: 2 }, house: { floors: 3 } };
const SIZED = { rent: 700, size: 50 };
const ran = (more) => [...check("2 Zimmer in Pankow\nKaltmiete: 700 €", more).compared].sort();

test("compared is empty and the headline says so when there is nothing from the city", () => {
  for (const file of ["pages/f_no_address.txt", "pages/h_ads.txt"]) {
    const text = load(file);
    const r = check(text, { flat: readInput(text).flat });
    assert.deepEqual([r.level, r.headline, r.compared], ["none", NOT_YET, []], file);
  }
});

test("compared names a check only when both sides were given", () => {
  for (const more of [
    {},
    { flat: { floor: 2 } },
    { house: { floors: 3 } },
    { flat: SIZED },
    { flat: SIZED, rent: {} },
    { flat: SIZED, rent: { index: [7, 12] } }, // the sign compares with what others ask nearby
    { flat: { rent: 700 }, rent: { nearby: 15 } },
    { flat: { size: 50 }, rent: { nearby: 15 } },
    { rent: { nearby: 15, index: [7, 12] } },
    { flat: { heating: "own gas boiler" } },
    { house: { heating: "district" } },
  ]) {
    const r = check("2 Zimmer in Pankow", more);
    assert.deepEqual([r.compared, r.headline], [[], NOT_YET], JSON.stringify(more));
  }
});

test("compared names the floor, the rent and the heating that ran, and the headline is the good sign", () => {
  assert.deepEqual(ran(FLOORS), ["floor"]);
  assert.deepEqual(ran({ flat: { floor: 0 }, house: { floors: 3 } }), ["floor"]); // the ground floor is a floor
  assert.deepEqual(ran({ flat: SIZED, rent: { nearby: 15 } }), ["rent"]);
  assert.deepEqual(ran({ flat: { heating: "own gas boiler" }, house: { heating: "gas" } }), ["heating"]);
  const all = { flat: { floor: 2, heating: "own gas boiler", ...SIZED }, house: { floors: 3, heating: "gas" }, rent: { nearby: 15, index: [7, 12] } };
  assert.deepEqual(ran(all), ["floor", "heating", "rent"]);
  clean(check("2 Zimmer in Pankow\nKaltmiete: 700 €", all));
  assert.equal(check("2 Zimmer in Pankow", FLOORS).headline, NONE);
});

test("a sign keeps its headline whether or not anything was compared, and a dismissed sign was still compared", () => {
  const hard = check(PAY);
  assert.deepEqual([hard.headline, hard.compared], [HARD, []]);
  const soft = check("Hurry up!");
  assert.deepEqual([soft.headline, soft.compared], [SOFT, []]);
  const floor = has(atFloor(5, 3), "floor", "soft");
  const gone = atFloor(5, 3, { dismissed: [floor.id] });
  assert.deepEqual([gone.headline, gone.compared], [NONE, ["floor"]]);
});

// A figure that differs but that no line of the listing states: no sign (quote before you judge), so nothing was compared.
const UNSTATED = {
  floor: ["2 Zimmer in Karlshorst", { flat: { floor: 5 }, house: { floors: 3 } }],
  rent: ["2 Zimmer\nWohnfläche: 50 m²", { flat: { rent: 450, size: 50 }, rent: { nearby: 18 } }],
  heating: ["2 Zimmer", { flat: { heating: "own gas boiler" }, house: { heating: "district" } }],
};

for (const [name, [text, more]] of Object.entries(UNSTATED)) {
  test(`a ${name} that differs but is on no line of the listing does not count as compared`, () => {
    const r = check(text, more);
    assert.deepEqual([r.signs, r.compared, r.headline], [[], [], NOT_YET]);
  });
}

test("a figure that no line states is left out of compared while another check still counts", () => {
  const r = check("2 Zimmer", { flat: { floor: 2, heating: "own gas boiler" }, house: { floors: 3, heating: "district" } });
  assert.deepEqual([r.compared, r.headline], [["floor"], NONE]);
});

// Other flats on the same page

const OWN = "2 Zimmer\nEtage: 2\nKaltmiete: 700 €";
const BELOW = ["Ähnliche Anzeigen", "Weitere Angebote"];

// A clear demand under the heading is asked about instead, see "Review of the fixes".
test("a demand in an ad for another flat gives no sign, an unclear one no question either", () => {
  for (const heading of BELOW) {
    assert.deepEqual(check(`${OWN}\n${heading}\n${PAY}`, LISTED).signs, [], heading);
    for (const sentence of [UNCLEAR, UNCLEAR_ID, "Hurry up!"]) {
      clean(check(`${OWN}\n${heading}\n${sentence}`, LISTED), `${heading}: ${sentence}`);
    }
  }
});

test("the same sentence above the other ads still counts", () => {
  for (const heading of BELOW) {
    const r = check(`${OWN}\n${PAY}\n${heading}\n2 Zimmer in Mitte`);
    quoted(has(r, "money_before_viewing"), PAY, "Kaution");
    theAsk(check(`${OWN}\n${UNCLEAR}\n${heading}\n2 Zimmer in Mitte`));
  }
});

test("a whole pasted page with a dishonest ad beside it gives no sign", () => {
  const page = load("pages/h_ads.txt");
  assert.notEqual(thisFlat(page), page, "the fixture has no other flats");
  const text = `${page}\n${PAY}\n${UNCLEAR_ID}`;
  const r = check(text, { flat: readInput(text).flat });
  assert.deepEqual([r.level, r.signs], ["none", []]);
});

test("no line of another flat's ad is quoted for this flat", () => {
  const under = (line) => `2 Zimmer in Karlshorst\n${BELOW[0]}\n${line}`;
  clean(check(under("Etage: 5. OG"), { flat: { floor: 5 }, house: { floors: 3 } }));
  clean(check(under("Kaltmiete: 450 €"), { flat: { rent: 450, size: 50 }, rent: { nearby: 18 } }));
  clean(check(under("Gas-Etagenheizung"), { flat: { heating: "own gas boiler" }, house: { heating: "district" } }));
  assert.equal(has(check(under("Vermieter: Lindenhof Homes"), { company: lindenhof(false) }), "company_unknown").quote, "");
  assert.equal(has(check(under("Code FW-7K2M"), { card: { otherListing: true } }), "other_listing").quote, "");
});

test("a reply is never cut", () => {
  const r = check("2 Zimmer", { replies: [`Hallo\n${BELOW[0]}\n${PAY}`] });
  assert.equal(has(r, "money_before_viewing").from, "reply");
});

// The signs that come from an answer

test("a sign from an answer names who answered; its quote is the line of the listing, or nothing", () => {
  const answers = { company: lindenhof(false), card: { otherListing: true } };
  for (const [text, companyLine, codeLine] of [
    ["2 Zimmer in Karlshorst", "", ""],
    ["2 Zimmer\nVermieter: Lindenhof Homes\nCode FW-7K2M", "Vermieter: Lindenhof Homes", "Code FW-7K2M"],
  ]) {
    const r = check(text, answers);
    const company = has(r, "company_unknown");
    assert.deepEqual([company.from, company.quote], ["company", companyLine]);
    assert.match(company.source, /Lindenhof Homes/);
    const card = has(r, "other_listing");
    assert.deepEqual([card.from, card.quote], ["card", codeLine]);
    assert.match(card.source, /answers site/i);
  }
});

// Ids of signs and questions from replies

const DEMAND = "Please send the deposit before the viewing.";

test("BH-041 a dismissal and a yes survive when an earlier reply is removed or added", () => {
  for (const [sentence, list] of [[DEMAND, "signs"], [UNCLEAR, "ask"]]) {
    const idWith = (replies) => check("2 Zimmer", { replies })[list].find((x) => x.check === "money_before_viewing")?.id;
    const id = idWith([sentence]);
    assert.ok(id, sentence);
    assert.equal(idWith(["Hello there", sentence]), id, "an earlier reply changes the id");
    assert.equal(idWith([sentence, "Hello there"]), id, "a later reply changes the id");
  }
  const dismissed = [has(check("2 Zimmer", { replies: ["Hello there", DEMAND] }), "money_before_viewing").id];
  clean(check("2 Zimmer", { replies: [DEMAND], dismissed }));
  const confirmed = [theAsk(check("2 Zimmer", { replies: ["Hello there", UNCLEAR] })).id];
  has(check("2 Zimmer", { replies: [UNCLEAR], confirmed }), "money_before_viewing");
});

test("the same sentence in two different replies keeps two ids", () => {
  const signs = of(check("2 Zimmer", { replies: [`Hallo.\n${DEMAND}`, `Again:\n${DEMAND}`] }), "money_before_viewing");
  assert.equal(new Set(signs.map((s) => s.id)).size, 2);
});

// Pins after review

/** A demand that fills one sentence of exactly `length` characters and ends in "viewing". */
const demandOfLength = (length) => {
  const demand = ", please pay the deposit before the viewing";
  return "word ".repeat(100).slice(0, length - demand.length).replace(/ $/, "y") + demand;
};

test("pin: a sentence of exactly 500 characters is not cut", () => {
  const sentence = demandOfLength(500);
  assert.equal(sentence.length, 500);
  assert.equal(has(check(sentence), "money_before_viewing").quote, sentence);
});

test("pin: a long sentence is cut at a space that is exactly at position 500", () => {
  const first = demandOfLength(500);
  assert.equal(has(check(`${first} and some more words`), "money_before_viewing").quote, first);
});

test("pin: a word longer than 500 characters after a cut does not loop forever", () => {
  // The vm timeout turns an endless loop into a failure.
  assert.doesNotThrow(() => vm.runInNewContext("read({ text })", { read: checkListing, text: `a ${"x".repeat(1200)}` }, { timeout: 5000 }));
});

test("pin: the place to cut a long sentence is searched in its window only, never in the whole page", (t) => {
  // The result is the same either way and the difference in time is too small to measure, so the search itself is watched.
  const searched = [];
  const real = String.prototype.lastIndexOf;
  t.mock.method(String.prototype, "lastIndexOf", function (part, ...from) {
    if (part === " ") searched.push(this.length);
    return real.call(this, part, ...from);
  });
  check("word ".repeat(1000));
  t.mock.restoreAll();
  assert.ok(searched.length, "no cut was searched");
  assert.ok(Math.max(...searched) <= 501, `searched in ${Math.max(...searched)} characters`);
});

test("pin: central heating names no fuel, so no heating was compared", () => {
  const r = check("Zentralheizung", { flat: { heating: "central heating" }, house: { heating: "gas" } });
  assert.deepEqual([r.compared, r.headline], [[], NOT_YET]);
});

test("pin: blank lines before a heading on the first line do not cut the listing", () => {
  has(check(`\n\n${BELOW[0]}\n${PAY}`), "money_before_viewing");
});

test("pin: the company is found in its line however it is capitalised", () => {
  const r = check("2 Zimmer\nLINDENHOF HOMES, Berlin", { company: lindenhof(false) });
  assert.equal(has(r, "company_unknown").quote, "LINDENHOF HOMES, Berlin");
});

pin("other people abroad, after the owner", "I am looking for students abroad.", "");
pin("other people between the owner and the verb", "For me students who are abroad are fine too.", "");
pin("other people between abroad and the owner", "We welcome tenants from abroad who we are happy to help.", "");
pin("abroad named before the owner", "In Spain I am working at the moment.", "soft:abroad");
pin("abroad with the verb at the end", "Weil ich in Spanien bin.", "soft:abroad");
pin("I'm abroad", "I'm abroad at the moment.", "soft:abroad");
pin("WhatsApp 'can also' is beside the portal", "You can also message me on WhatsApp.", "");
pin("WhatsApp as an alternative is beside the portal", "Alternatively message me on WhatsApp.", "");
pin("WhatsApp 'können auch' is beside the portal", "Sie können mich auch per WhatsApp kontaktieren.", "");

// Review of the fixes
// The page is cut only at a line that is a heading by itself. Nothing on the page is dropped silently.

const UNDER = "This line stands under other offers on the page. Does it belong to your flat?";
const THIRD_FLOOR = { flat: { floor: 3 }, house: { floors: 5 } };

for (const line of [
  "Weitere Angebote auf Anfrage.",
  "Andere Nutzer haben die Wohnung auch angefragt.",
  "Das könnte Ihnen gefallen: ein ruhiger Hof.",
  "Wir haben noch ähnliche Wohnungen im Bestand.",
]) {
  test(`a sentence that only has the words of a heading cuts nothing: ${line}`, () => {
    const text = `Etage: 3\n${line}\n${PAY}`;
    const r = check(text, THIRD_FLOOR);
    quoted(has(r, "money_before_viewing"), text, "Kaution");
    assert.deepEqual(r.ask, []);
  });
}

for (const heading of ["Weitere Angebote", "Ähnliche Anzeigen:", "Weitere Angebote (12)", "Ähnliche Wohnungen in Berlin", "Das könnte Sie auch interessieren", "Similar listings"]) {
  test(`a clear demand under the heading "${heading}" is a question, not a sign and not lost`, () => {
    const text = `${OWN}\n${heading}\n${PAY}`;
    const r = check(text);
    assert.deepEqual([r.level, r.signs], ["none", []]);
    const ask = theAsk(r);
    assert.equal(asksOf(r).length, 1);
    assert.deepEqual([ask.from, ask.question], ["listing", UNDER]);
    assert.ok(ask.id, "no id");
    quoted(ask, text, "Kaution");
  });
}

test("a heading in the menu above the flat does not lose the demand", () => {
  const r = check(`Startseite\nWeitere Angebote\n2 Zimmer\nEtage: 3\n${PAY}`, THIRD_FLOOR);
  assert.equal(theAsk(r).question, UNDER);
});

test("a viewing fee under the heading is asked with its own check", () => {
  const text = `${OWN}\n${BELOW[0]}\nThere is a viewing fee of 50 euros.`;
  const r = check(text);
  assert.deepEqual(r.signs, []);
  const ask = theAsk(r, "viewing_fee");
  assert.equal(ask.question, UNDER);
  quoted(ask, text, "viewing fee");
});

test("a yes to a line under other offers makes it a hard sign, a no removes it", () => {
  const input = { text: `${floorText(5)}\n${BELOW[1]}\n${PAY}`, flat: { floor: 5 }, house: { floors: 3 } };
  const first = checkListing(input);
  const ask = theAsk(first);
  assert.deepEqual([first.level, first.floor.colour], ["soft", "amber"]);
  const yes = checkListing({ ...input, confirmed: [ask.id] });
  const sign = has(yes, "money_before_viewing");
  assert.deepEqual([sign.quote, sign.from, yes.floor.colour], [ask.quote, "listing", "red"]);
  assert.deepEqual(yes.ask, []);
  const no = checkListing({ ...input, dismissed: [ask.id] });
  assert.deepEqual([no.level, no.ask, of(no, "money_before_viewing")], ["soft", [], []]);
});

pin("review: 'auch nur per WhatsApp' leaves the portal", "Gerne antworte ich Ihnen auch nur per WhatsApp.", "soft:leave_portal");
pin("review: an offer with 'nur' leaves the portal", "Gerne können Sie auch direkt nur per WhatsApp schreiben.", "soft:leave_portal");
pin("review: an offer with 'ausschliesslich' leaves the portal", "Gerne antworte ich Ihnen auch ausschließlich per WhatsApp.", "soft:leave_portal");
pin("review: 'may also only' leaves the portal", "You may also only contact me by email.", "soft:leave_portal");
pin("review: an owner who describes the job with 'who' is abroad", "I am an engineer who works in Norway.", "soft:abroad");
pin("review: an owner who works with people abroad is abroad", "I am a doctor working with people in Africa.", "soft:abroad");
pin("review: clients who are abroad are other people", "We arrange viewings for clients who are still abroad.", "");

for (const [line, demand, part] of [
  ["Weitere Wohnungen im Haus sind schon vermietet", "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.", "Kaution"],
  ["Ähnliche Wohnungen kosten hier mehr", "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.", "Kaution"],
  ["Similar flats nearby cost much more", "Please pay the deposit before the viewing.", "deposit"],
  ["Weitere Angebote auf Anfrage", "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.", "Kaution"],
]) {
  test(`review: a remark without a full stop is no heading: ${line}`, () => {
    const text = `Etage: 3\n${line}\n${demand}`;
    const r = check(text, THIRD_FLOOR);
    quoted(has(r, "money_before_viewing"), text, part);
    assert.deepEqual(r.ask, []);
  });
}

pin("review: a remark without a full stop keeps the soft sign below it", "Nette Wohnung\nWeitere Angebote haben wir nicht\nIch bin im Ausland.", "soft:abroad");

pin("review: an owner who is abroad with students", "I and my students are in Greece.", "soft:abroad");
pin("review: an owner who is abroad with their people", "I am with my people in Asia.", "soft:abroad");
pin("review: an owner who works with students abroad and lives there", "I work with students in Africa and live there.", "soft:abroad");

// The writer who is abroad gives the soft sign. An honest line that only names a country gives none.
pin("honest, no abroad sign: We're a small company with offices in Austria and Germany.", "We're a small company with offices in Austria and Germany.", "");
pin("honest, no abroad sign: We're back in Berlin after two years in Spain.", "We're back in Berlin after two years in Spain.", "");
pin("honest, no abroad sign: We're not in Spain, we live next door.", "We're not in Spain, we live next door.", "");
pin("honest, no abroad sign: We're happy to send the lease to Austria.", "We're happy to send the lease to Austria.", "");
pin("honest, no abroad sign: We're a family and lived in Italy before.", "We're a family and lived in Italy before.", "");
pin("the writer is abroad: I am a student in Spain.", "I am a student in Spain.", "soft:abroad");
pin("the writer is abroad: Ich bin Student und wohne in Spanien.", "Ich bin Student und wohne in Spanien.", "soft:abroad");
pin("the writer is abroad: Wir sind alle im Ausland.", "Wir sind alle im Ausland.", "soft:abroad");
pin("the writer is abroad: I am the landlord who lives in Spain.", "I am the landlord who lives in Spain.", "soft:abroad");
pin("the writer is abroad: Currently we're in Italy and cannot show the flat.", "Currently we're in Italy and cannot show the flat.", "soft:abroad");
pin("other people are abroad: We arrange viewings for tenants who are still abroad.", "We arrange viewings for tenants who are still abroad.", "");
pin("other people are abroad: We arrange viewings for students who are still abroad.", "We arrange viewings for students who are still abroad.", "");
