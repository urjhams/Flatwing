// A canvas that can fade, for tests without a browser: canvas.animate() of the Web Animations API. The page's cross-fade
// is made with it, so that a test can see it (page.css stays as it is). Nothing ends by itself: end() or tick() ends a fade.
/** clock: the time of the test's page in ms, for tick(). */
export function fading(canvas, clock = () => 0) {
  const made = [];
  canvas.animate = (frames, options) => {
    let done, fail;
    const finished = new Promise((yes, no) => { done = yes; fail = no; }), heard = [];
    finished.catch(() => {});
    const animation = {
      frames, options: typeof options === "number" ? { duration: options } : { ...options }, started: clock(), playState: "running", onfinish: null, finished,
      addEventListener: (name, f) => { if (name === "finish") heard.push(f); },
      cancel() { animation.playState = "idle"; fail(new Error("cancelled")); },
      finish() {
        if (animation.playState !== "running") return;
        animation.playState = "finished"; done(animation);
        for (const f of [animation.onfinish, ...heard]) f?.({ type: "finish" });
      },
    };
    made.push(animation);
    return animation;
  };
  // As in a browser: what still holds the picture, a running fade or a finished one that keeps its last frame.
  canvas.getAnimations = () => made.filter((a) => a.playState === "running" || (a.playState === "finished" && /forwards|both/.test(a.options.fill ?? "")));
  const settle = () => new Promise(setImmediate);
  return {
    made,
    running: () => made.filter((a) => a.playState === "running"),
    /** True when the visitor sees the 3D at its full strength. */
    clear: () => !canvas.hidden && canvas.getAnimations().length === 0,
    /** Ends every fade that runs, also one that was asked to end after its duration. */
    async end() { for (const a of [...made]) a.finish(); await settle(); await settle(); },
    /** Ends the fades whose duration is over on the page's clock. */
    async tick() { for (const a of [...made]) if (clock() - a.started >= (a.options.duration ?? 0)) a.finish(); await settle(); },
  };
}
/** The last opacity of a fade, however its frames are written. */
export const endsAt = ({ frames }) => Number([].concat(Array.isArray(frames) ? frames.at(-1)?.opacity : frames?.opacity).at(-1));
