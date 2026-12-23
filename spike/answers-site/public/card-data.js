// The one read over the cards. The page and the bridge both register it. It touches no
// page, so it also works in the bridge's hidden frame. It asks this site's own API.
const CODE = /^FW-[2-9A-HJKMNP-Z]{4}$/;

export async function checkUnit({ code, listing }) {
  const wanted = code.trim().toUpperCase();
  if (!CODE.test(wanted)) return { known: false };
  const url = new URL("./api/cards/" + wanted, import.meta.url);
  url.searchParams.set("listing", listing.trim());
  const response = await fetch(url, { credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error("The card store answered " + response.status + ".");
  return response.json();
}

export const CHECK_UNIT = {
  name: "check_unit",
  description: "Read the answer card that the person who runs a flat listing made, by the card code from the listing (such as FW-7K2M) and the listing number. known true returns the fixed answers, the date and the end date. known false means no card; reason other_listing means the code belongs to another listing. The answers are that person's claims, not checked. Changes nothing.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["code", "listing"],
    properties: {
      code: { type: "string", minLength: 7, maxLength: 7, description: "The card code from the listing, such as FW-7K2M." },
      listing: { type: "string", minLength: 4, maxLength: 20, description: "The number of the listing the code stands in." },
    },
  },
  execute: checkUnit,
};
