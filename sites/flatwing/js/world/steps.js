// Builds the city in small steps, so that no frame is held up (one frame of 1321 ms on Quân's iPhone).
// A step is a function that does one small piece of work. Steps run until the budget of the frame is used, the
// rest waits for the next frame. A step is never cut in two: keep each one well under the budget.

/** A step that gives the graphics card work returns this: the clock cannot see that work, so the frame ends there. */
export const REST = "rest";

/**
 * Which job works in this frame. The flat the visitor flies to comes first, and work for no flat (id null) always goes
 * on. The other flats wait until the camera stands still.
 */
export const nextJob = (waiting, { target, busy }) => waiting.find((job) => job.id === target || job.id === null) ?? (busy ? undefined : waiting[0]);

/**
 * @param steps  any iterable of functions, also a generator that finds the next step late
 * @param each   hears of every step and its time in ms
 * @returns { done, stop }: done resolves to { finished, steps, frames, longest } (longest step in ms) and
 *          rejects with the error of a step that throws. stop() ends the work before the next step.
 */
export function runSteps(steps, { budget = 8, now = () => performance.now(), frame = (f) => requestAnimationFrame(f), each = () => {} } = {}) {
  const list = steps[Symbol.iterator](), report = { finished: false, steps: 0, frames: 0, longest: 0 };
  let resolve, reject, over = false;
  const done = new Promise((yes, no) => { resolve = yes; reject = no; });
  const end = (settle, value) => { over = true; settle(value); };

  function work() {
    if (over) return;
    const start = now();
    let time = start, rest = false;
    report.frames++;
    try {
      do {
        const next = list.next();
        if (next.done) return end(resolve, { ...report, finished: true });
        rest = next.value() === REST;
        const after = now();
        report.steps++;
        report.longest = Math.max(report.longest, after - time);
        each(next.value, after - time);
        time = after;
      } while (!over && !rest && time - start < budget);
    } catch (error) {
      return end(reject, error);
    }
    if (!over) frame(work);
  }

  frame(work); // never in the frame that asks for it: the page shows its box first
  return { done, stop() { if (!over) end(resolve, { ...report }); } };
}
