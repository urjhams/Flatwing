// The fourth live walk of F1 (29 December 2026, real free model, live dev 9407d33): three rulings of the lead. The model's
// and the partners' replies are those of the walk, word for word. Stand-ins as in agent_to_agent.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { findKit, unfitKit } from "../tests/conversations/harness.mjs";
import { ANKOMMEN, call, LINDENHOF, visit } from "./a2a_stand_in.mjs";

const KIT = { skip: unfitKit(findKit()) ?? false, timeout: 40_000 };
const passOn = (partner, question) => [call(partner.tool, { request: question }), "Passed on."];

/** A question on the Kreuzberg flat, through the consent card. */
async function ask(t, question, script, press = "allow") {
  const page = await visit(t, script);
  await page.press("open", "kreuzberg");
  await page.ask(question);
  assert.equal(page.cards.length, 1, page.said());
  await page.answerCard(press);
  assert.ok(page.over());
  const block = page.panel().querySelector(".ai-exchange");
  const lines = block?.querySelector(".answer")?.children.map((node) => node.textContent) ?? [];
  return { page, block, lines };
}

// ---- 1. the quote is long enough for a list of documents ----
const VIETNAM = "I am from Vietnam and start a job in Berlin in March. What do I need to register my address?";
const GUIDE = "Since you are arriving from abroad, you must register your address **in person** at a **Bürgeramt** by appointment. Online registration is not available for non-EU citizens arriving from abroad.\n\n### Requirements\n*   **Deadline:** You must register within **two weeks** of moving in (§ 17 BMG). Late registration can result in a fine of up to EUR 1,000 (§ 54 BMG).\n*   **Cost:** The registration is **free** in Berlin (§ 24 BMG).\n\n### Documents to Bring\n*   Completed and signed registration form (*Meldeschein / Anmeldeformular*).\n*   National passport (*Nationalpass*).\n*   Landlord's move-in confirmation (*Wohnungsgeberbestätigung*). Note: A rental contract is **not** a substitute for this document.\n*   Marriage or birth certificates (may be requested for your first registration in Berlin).\n\n**Sources:**\n*   [Service Berlin: Anmeldung einer Wohnung](https://service.berlin.de/dienstleistung/120686/)\n*   [§ 17 BMG](https://www.gesetze-im-internet.de/bmg/__17.html)\n*   [§ 54 BMG](https://www.gesetze-im-internet.de/bmg/__54.html)";

// BH-074
test("the registration guide's answer of the walk is quoted with every document it lists", KIT, async (t) => {
  const { block, lines } = await ask(t, VIETNAM, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM), words: GUIDE });
  for (const start of ["Completed and signed registration form", "National passport", "Landlord's move-in confirmation (Wohnungsgeberbestätigung)", "Marriage or birth certificates"]) {
    assert.ok(lines.some((line) => line.startsWith(start)), `${start}\n${lines.join("\n")}`);
  }
  assert.doesNotMatch(block.textContent, /goes on at/);
});

// BH-074
test("a partner's answer is cut only over 1,500 characters", KIT, async (t) => {
  const words = Array.from({ length: 40 }, (_, i) => `Bring the paper number ${i + 10} along with you.`).join("\n");
  const { block, lines } = await ask(t, VIETNAM, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM), words });
  const shown = lines.join("\n");
  assert.ok(shown.length > 1400 && shown.length <= 1500, `${shown.length}`);
  assert.match(block.textContent, /goes on at/);
});

// ---- 2. no words from before the hand-over above a partner's answer ----
const REGISTER = "How do I register my address?";
const CANNOT = "I cannot help with registering your address. For information regarding your registration, please use other services.";
const DESK = "I can help you with that, but I need to know a few details to give you the correct requirements for your specific situation.\n\nPlease tell me:\n1. **Your citizenship/group:** Are you an EU citizen, a Swiss citizen, or from a non-EU country?\n2. **Your main activity:** Are you coming to Germany as an employee, a student, self-employed, or for another reason?\n\nOnce you provide this, I can tell you who must register, the deadlines, the required documents, costs, and how the process works in Berlin.";

// BH-074
test("where the page's own hand-over ends in a partner's answer, the guide's words from before it are not shown", KIT, async (t) => {
  const { page, block } = await ask(t, REGISTER, { asks: [CANNOT], sites: passOn(ANKOMMEN, REGISTER), words: DESK });
  assert.match(block.textContent, /I can help you with that/);
  assert.doesNotMatch(page.said(), /I cannot help|other services|it wrote (?:the|these) words|gave no answer of its own|answered by its own code/, page.said());
  assert.equal(page.said().replace(block.textContent, "").includes("This page:"), false, page.said());
  assert.deepEqual(page.modelCalls.map((one) => one.who), ["guide", "sites", ANKOMMEN.network, "sites"], "no further call");
});

// BH-074
test("where the guide wrote nothing before the hand-over, no label says the model wrote words", KIT, async (t) => {
  for (const silent of ["", "   "]) {
    const { page, block } = await ask(t, REGISTER, { asks: [silent], sites: passOn(ANKOMMEN, REGISTER), words: DESK });
    assert.match(block.textContent, /I can help you with that/);
    assert.doesNotMatch(page.said(), /it wrote (?:the|these) words/, page.said());
  }
});

// BH-074
test("a warning about paying in the withheld words stays, as the page's line", KIT, async (t) => {
  const { page } = await ask(t, REGISTER, { asks: ["Do not pay money or send your ID before you have seen the flat."], sites: passOn(ANKOMMEN, REGISTER), words: DESK });
  assert.match(page.said(), /This page: Pay nothing and don't send your ID/, page.said());
  assert.doesNotMatch(page.said(), /it wrote these words/, page.said());
});

// BH-074
test("the page's own line on what no source says stays, the guide's words do not", KIT, async (t) => {
  const bike = "Is there a bike room in the building?";
  const { page } = await ask(t, bike, { asks: ["I do not know, so ask at the viewing."], sites: passOn(LINDENHOF, bike), words: "Yes, in the yard." });
  assert.match(page.said(), /This page:\s*No source here says whether there is a bike room/, page.said());
  assert.doesNotMatch(page.said(), /ask at the viewing\./, page.said());
  assert.doesNotMatch(page.said(), /it wrote these words/, page.said());
});

// As before: where no partner was asked, the guide's words are the answer.
test("after a no, and where the partner gives no words, the guide's answer stays", KIT, async (t) => {
  const no = await ask(t, REGISTER, { asks: [CANNOT], sites: passOn(ANKOMMEN, REGISTER), words: DESK }, "decline");
  assert.ok(no.page.said().includes(CANNOT), no.page.said());
  const mute = await ask(t, REGISTER, { asks: [CANNOT], sites: passOn(ANKOMMEN, REGISTER), words: new Error("down") });
  assert.ok(mute.page.said().includes(CANNOT), mute.page.said());
});

// ---- 3. a table in a partner's quote is readable ----
const FAMILY = "I have two kids and a bicycle. Would this place work for us?";
const UNITS = "I have checked the details for flat **WS-101**. Here is what I found regarding your family and your bicycle:\n\n### Flat WS-101 Details\n| Feature | Details |\n| :--- | :--- |\n| **Building** | LH-1 |\n| **Floor** | 2 |\n| **Bedroom Side** | Yard |\n| **Pet Policy** | One cat is fine; please ask before bringing a dog. |\n\n**Regarding your specific needs:**\n* **Kids:** The flat is on the 2nd floor and faces the yard side. I don't have specific information about the number of bedrooms or the total size, but I can help you book a viewing to see if the layout suits your family.\n* **Bicycle:** I do not have information regarding bicycle storage or parking availability in the building.\n\n**Would you like to book a viewing to check the space for yourself?**\nThe available viewing times are:\n* Thursday, 7 January at 17:30\n* Saturday, 9 January at 11:00";

// BH-074
test("Lindenhof's table of the walk is quoted as plain lines, without pipes, and the bicycle sentence stays", KIT, async (t) => {
  const { lines } = await ask(t, FAMILY, { asks: [call("other_sites", { request: FAMILY }), "See below."], sites: passOn(LINDENHOF, FAMILY), words: UNITS });
  assert.doesNotMatch(lines.join("\n"), /\||:---|Feature|Details: /, lines.join("\n"));
  const at = lines.indexOf("Flat WS-101 Details");
  assert.deepEqual(lines.slice(at + 1, at + 5), ["Building: LH-1", "Floor: 2", "Bedroom Side: Yard", "Pet Policy: One cat is fine; please ask before bringing a dog."]);
  assert.ok(lines.some((line) => line.startsWith("Bicycle: I do not have information")), lines.join("\n"));
});

// BH-074
test("a table of more cells is joined by commas, and a line with a pipe that is no table row stays", KIT, async (t) => {
  const words = "| Room | Size | Side |\n|---|:---:|---:|\n| Bedroom | 12 m² | yard |\n\nTake U1 | U3.\n---";
  const { lines } = await ask(t, FAMILY, { asks: [call("other_sites", { request: FAMILY }), "See below."], sites: passOn(LINDENHOF, FAMILY), words });
  assert.deepEqual(lines, ["Bedroom, 12 m², yard", "Take U1 | U3.", "---"]);
});
