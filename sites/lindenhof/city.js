// Asks Flatwing for the city's facts of an address, through the kit's bridge client.
// The page does not show them yet: a real address must not stand beside an invented flat.

/** The one partner this file asks. */
export const PARTNER = "https://flatwing.pages.dev";

// Flatwing looks the address up and then makes several city calls.
const TIME_LIMIT = 30_000;

const failed = reason => ({ ok: false, reason });
const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);

/** A city figure carries its source, and a date or, without a value, the reason. */
const isFigure = figure => plain(figure) && typeof figure.source === "string" && figure.source !== ""
  && figure.value !== undefined && (figure.value === null ? typeof figure.reason === "string" : figure.date !== undefined);

/** Figures by name, beside plain text such as the address. No bare number. */
function isFacts(answer) {
  if (!plain(answer)) return false;
  const rest = Object.values(answer).filter(value => typeof value !== "string");
  return rest.length > 0 && rest.every(isFigure);
}

/**
 * The city's facts for a street address, as Flatwing answers them, or {ok: false, reason}.
 * Only the address leaves this page. It never throws.
 */
export async function addressFacts(address) {
  let client;
  let timer;
  const late = new Promise(resolve => {
    timer = setTimeout(resolve, TIME_LIMIT, failed("Flatwing did not answer in time. Try again later."));
  });
  const ask = async () => {
    const { ActionBridgeClient } = await import("./runtime/action-transport.js");
    client = new ActionBridgeClient(`${PARTNER}/bridge/action-bridge.html`);
    await client.connect();
    const answer = await client.request("execute", { name: "address_facts", args: { address }, requestId: crypto.randomUUID(), slyData: {} });
    if (answer?.ok === false && typeof answer.reason === "string") return failed(`Flatwing said no: ${answer.reason.slice(0, 300)}`);
    return isFacts(answer) ? answer : failed("Flatwing sent an answer this page cannot read.");
  };
  try {
    return await Promise.race([ask(), late]);
  } catch {
    return failed("Flatwing could not be reached. Try again later.");
  } finally {
    clearTimeout(timer);
    client?.dispose();
  }
}
