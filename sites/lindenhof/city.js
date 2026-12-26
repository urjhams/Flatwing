// Asks Flatwing for the city's facts of an address, through the kit's bridge client.
// It asks nobody for consent: city-ask.js and the page show the card first, and cut what comes back.

/** The one partner this file asks. */
export const PARTNER = "https://flatwing.pages.dev";

// Flatwing looks the address up and then makes several city calls.
export const TIME_LIMIT = 30_000;

const failed = reason => ({ ok: false, reason });

/** The addresses a refusal offers, at most three, as quoted text with nothing a page could read as markup. "" without one. */
function named(matches) {
  const some = (Array.isArray(matches) ? matches : []).filter(match => typeof match === "string").slice(0, 3)
    .map(match => JSON.stringify(match.slice(0, 100)).replaceAll("<", "&lt;").replaceAll(">", "&gt;"));
  return some.length ? ` It names ${some.join(", ")}.` : "";
}
const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);

const text = value => typeof value === "string" && value !== "";

/** A city figure carries its source. A value has its date, or says why the date is unknown. No value has the reason. */
const isFigure = figure => plain(figure) && text(figure.source) && figure.value !== undefined
  && (figure.value !== null && text(figure.date) || (figure.value === null || figure.date === null) && text(figure.reason));

/** Flatwing's answer for one address: ok, the address, four figures and the police figures. No bare number beside them. */
function isFacts(answer) {
  if (!plain(answer)) return false;
  const { ok, address, noise, kitas, school, transport, safety, ...more } = answer;
  return ok === true && text(address)
    && [noise, kitas, school, transport].every(isFigure) && text(transport.to)
    && plain(safety) && text(safety.counted) && isFigure(safety.area) && isFigure(safety.berlin)
    && Object.values(more).every(value => typeof value === "string" || isFigure(value));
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
    if (answer?.ok === false && typeof answer.reason === "string") return failed(`Flatwing said no: ${answer.reason.slice(0, 300)}${named(answer.matches)}`);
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
