// The one way this page asks another site from its own buttons: the visitor agrees first, then
// the partner's shared read runs through its action bridge, within our own deadline.
// No model and no key.
import { ActionBridgeClient, sameOriginAsset } from "./runtime/action-transport.js";

const LIMIT_MS = 10000;
let busy = false;

/** Name the partner and the exact text, and wait for the visitor. Escape declines. */
function askConsent(partner, sent) {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.id = "consent";
    const title = document.createElement("h2");
    title.textContent = `Ask ${partner.name}?`;
    title.tabIndex = -1;
    title.autofocus = true;
    const text = document.createElement("p");
    text.textContent = `This is sent to ${partner.name} (${new URL(partner.network).host}), and nothing else:`;
    const exact = document.createElement("pre");
    exact.id = "consent-text";
    exact.textContent = sent;
    const button = (id, label) => {
      const element = document.createElement("button");
      element.id = id;
      element.textContent = label;
      element.addEventListener("click", () => dialog.close(id));
      return element;
    };
    dialog.append(title, text, exact, button("consent-allow", "Allow"), button("consent-decline", "Don't send"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "consent-allow");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Run one shared read in a hidden frame, within LIMIT_MS for all steps. */
async function callRead(partner, action, args) {
  const abort = new AbortController();
  let client = null;
  let timer = null;
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      client?.dispose();
      reject(new Error("No answer in time."));
    }, LIMIT_MS);
  });
  const work = async () => {
    const base = partner.network.slice(0, partner.network.lastIndexOf("/"));
    const response = await fetch(`${base}/agent-manifest.json`, { credentials: "omit", signal: abort.signal });
    if (!response.ok) throw new Error(`The partner's manifest answered ${response.status}.`);
    const manifest = await response.json();
    abort.signal.throwIfAborted();
    client = new ActionBridgeClient(sameOriginAsset(base, manifest.actions.bridge), partner.name);
    await client.connect();
    // The consent dialog showed args as they are here, and nothing else goes with them.
    return client.request("execute", { name: action, args, requestId: crypto.randomUUID(), slyData: {} });
  };
  try {
    return await Promise.race([work(), deadline]);
  } finally {
    clearTimeout(timer);
    client?.dispose();
  }
}

/**
 * Consent, then call a partner's shared read. Writes the progress and the failure sentences
 * into output; the caller writes the answer.
 *
 * :param partner: { name, network } from partner-config.js.
 * :param action: The name of the shared read.
 * :param args: Exactly what leaves this page.
 * :param output: The element that shows what happened.
 * :param check: Throws when the reply has another shape.
 * :param allowed: True only when the runtime's own dialog already asked the visitor.
 * :return: { ok: true, reply } or { ok: false, reason }.
 */
export async function askPartner({ partner, action, args, output, check, allowed = false }) {
  if (busy) return { ok: false, reason: "Another question is still open." };
  busy = true;
  try {
    output.textContent = "";
    if (!allowed && !await askConsent(partner, JSON.stringify(args))) {
      output.textContent = "Nothing was sent";
      return { ok: false, reason: "The visitor declined. Nothing was sent." };
    }
    output.textContent = `Asking ${partner.name}...`;
    const reply = await callRead(partner, action, args);
    check(reply);
    return { ok: true, reply };
  } catch (error) {
    console.warn(`Asking ${partner.name} failed:`, error);
    const reason = `${partner.name} did not answer. Nothing changed.`;
    output.textContent = reason;
    return { ok: false, reason };
  } finally {
    busy = false;
  }
}
