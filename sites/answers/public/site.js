// Mounts the assistant below the card. From the kit's templates/site.js, with GREETING and the
// status lines filled in. The only action reads and no other site can be reached, so the
// template's own confirmation dialog and consent card handling are left out.

/**
 * Words of a model are never a link, as on Flatwing: in the chat a link becomes "label (address)" and a picture its
 * describing words, so neither can be pressed or loaded.
 */
function neverLinks(msgs) {
  if (!msgs || !globalThis.MutationObserver) return;
  const scrub = () => {
    for (const node of msgs.querySelectorAll("a, img")) {
      const words = (node.tagName === "IMG" ? node.getAttribute("alt") : node.textContent) ?? "", to = node.getAttribute("href");
      node.replaceWith(to && !words.includes(to) ? `${words} (${to})` : words);
    }
  };
  new MutationObserver(scrub).observe(msgs, { childList: true, subtree: true });
  scrub();
}

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Ich sage Ihnen, was auf der Antwortkarte zu einer Inseratsnummer und einem Code steht. Ich erstelle, ändere und lösche keine Karte. "
    + "I say what the answer card for a listing number and a code holds. I make, change and delete no card.";

  /**
   * The confirmation dialog's words for each irreversible action. This page has none.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      neverLinks(document.querySelector("#ns-msgs"));
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Der Assistent braucht den Schlüssel Ihres KI-Anbieters. Tragen Sie ihn unten unter „AI model settings“ ein. The assistant needs your AI provider key. Add it in AI model settings below."
        : "Der Assistent ist mit dieser Seite verbunden. The assistant is connected to this page.";
      if (needsKey) document.querySelector("#technical")?.setAttribute("open", "");
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "Der Assistent konnte nicht geladen werden. Die Karte oben geht trotzdem. The assistant could not load. You can still use the card above.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run, with the runtime's own dialog,
   * then put focus back in the chat.
   *
   * :param items: The actions waiting for confirmation.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Put focus back in the chat input when a dialog left it on the page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file without one.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
