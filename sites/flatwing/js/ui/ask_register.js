// F5's three requests to another site, each after its own card (BH-287, BH-324, BH-328).
import { lineOf } from "../directory.js";
import { clean as cleanText, hasContact } from "../listing/read/clean.js";
import { guideAnswer, guideAsk, papersFor, REGISTER_ASKS, toolRequest } from "../tasks/register.js";
import { askOwner, NOT_SENT } from "./ask_owner.js";

export const GUIDE_WAIT_MS = 45_000;
const ankommen = () => ({ name: "Ankommen registration guide", domain: lineOf((line) => line.kind === "guide")?.domain ?? "ankommen-registration.pages.dev" });
const refused = { sent: false, sentence: NOT_SENT };

/** Step 1: the fixed question to the owner's agent. */
export const askSigns = (flat, deps) => askOwner(flat, REGISTER_ASKS, deps);

/** Step 2: Ankommen's tool. Its time limit starts at the yes. */
export async function askPapers(about, { consent, askTool, signs, waitMs }) {
  const { group } = about;
  if (!(await consent({ to: ankommen(), sends: toolRequest(group) }))) return refused;
  const { moveIn } = about; // read after the yes
  return papersFor({ group, moveIn }, { askTool: (request) => askTool({ step: "anmeldung", ...request }), signs, moveIn, waitMs });
}

/** "Ask the guide something else": cleaned first, then its card, then Ankommen's agent. */
export async function askGuide(text, { consent, askAgent, clean = cleanText, waitMs = GUIDE_WAIT_MS }) {
  const { request, sentence } = guideAsk(text, { clean, hasContact });
  if (sentence) return { sentence };
  if (!(await consent({ to: ankommen(), sends: { request } }))) return refused;
  let timer;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(reject, waitMs, new Error("late")); });
    return guideAnswer(await Promise.race([askAgent({ request }), late]));
  } catch (error) {
    return { said: error?.httpStatus === 429 || /\b429\b/.test(error?.message) ? "The free amount of the AI model is used up, so the Ankommen guide cannot answer now." : "The Ankommen guide did not answer." };
  } finally {
    clearTimeout(timer);
  }
}
