// Mounts the assistant, after the kit's templates/site.js. The two tools only read, so the site has no
// confirmation dialog of its own.
export const GREETING = "This desk is unofficial. I can tell you what a city-owned company says on its own pages, and check an address against them.";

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

export async function startAssistant() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    // Loaded here, so that a missing or broken runtime is reported too.
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    neverLinks(document.querySelector("#ns-msgs"));
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey
      ? "Assistant needs your AI provider key. Add it in AI model settings below."
      : "Assistant connected to this page.";
    const first = needsKey ? null : document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = GREETING;
    return engine;
  } catch (error) {
    status.textContent = "The assistant could not load. You can still use the page directly.";
    console.error("Assistant startup failed", error);
    return null;
  }
}

if (typeof window !== "undefined") await startAssistant();
