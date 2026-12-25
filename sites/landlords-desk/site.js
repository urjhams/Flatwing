// Mounts the assistant, after the kit's templates/site.js. The two tools only read, so the site has no
// confirmation dialog of its own.
export const GREETING = "This desk is unofficial. I can tell you what a city-owned company says on its own pages, and check an address against them.";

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
