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

// BH-014
test("the registration guide's answer of the walk is quoted with every document it lists", KIT, async (t) => {
  const { block, lines } = await ask(t, VIETNAM, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM), words: GUIDE });
  for (const start of ["Completed and signed registration form", "National passport", "Landlord's move-in confirmation (Wohnungsgeberbestätigung)", "Marriage or birth certificates"]) {
    assert.ok(lines.some((line) => line.startsWith(start)), `${start}\n${lines.join("\n")}`);
  }
  assert.doesNotMatch(block.textContent, /goes on at/);
});

// BH-014
test("a partner's answer is cut only over 1,500 characters", KIT, async (t) => {
  const words = Array.from({ length: 40 }, (_, i) => `Bring the paper number ${i + 10} along with you.`).join("\n");
  const { block, lines } = await ask(t, VIETNAM, { asks: [call("other_sites", { request: VIETNAM }), "See below."], sites: passOn(ANKOMMEN, VIETNAM), words });
  const shown = lines.join("\n");
  assert.ok(shown.length > 1400 && shown.length <= 1500, `${shown.length}`);
  assert.match(block.textContent, /goes on at/);
});

