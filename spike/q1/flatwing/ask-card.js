// Asks the answers site whether a listing carries an answer card.
import { ANSWERS } from "./partner-config.js";
import { askPartner } from "./partner.js";

// The same limits as the answers site's check_unit, so a typing mistake never reaches it.
const CODE = /^FW-[A-Z0-9]{4}$/;
const LISTING = /^[A-Za-z0-9-]{4,20}$/;

function check(reply) {
  if (typeof reply?.known !== "boolean") throw new Error("The partner's answer has another shape.");
  if (reply.known && !(reply.answers && typeof reply.answers === "object" && typeof reply.as_of === "string")) throw new Error("The partner's answer lacks the answers or the date.");
}

export async function askCard(code, listing) {
  const output = document.querySelector("#card");
  const args = { code: code.trim().toUpperCase(), listing: listing.trim() };
  if (!CODE.test(args.code) || !LISTING.test(args.listing)) {
    output.textContent = "Enter a code such as FW-7K2M and the listing number. Nothing was sent";
    return;
  }
  const result = await askPartner({ partner: ANSWERS, action: "check_unit", args, output, check });
  if (!result.ok) return;
  const { reply } = result;
  if (!reply.known) {
    output.textContent = reply.reason === "other_listing"
      ? "This code belongs to another listing. The text may be copied."
      : "No card with this code.";
    return;
  }
  const answers = Object.entries(reply.answers).map(([key, value]) => `${key}: ${value}`.replaceAll("_", " "));
  output.textContent = `${answers.join(", ")} (by message, not checked: the code was typed in by hand, ${new Date(reply.as_of).toLocaleDateString("sv-SE")})`;
}
