// Measuring time on a busy machine. The measure is the CPU time, not the clock on the wall, so waiting for a free
// core does not count. Other work can still make a run slower (cold caches, a slow core), never faster, so the best
// of several runs is the measure that is closest to what the code itself takes.
import vm from "node:vm";

const RUNS = 7;
// Only this thread where Node can tell (threadCpuUsage), else the process (Node 22 in CI).
const cpu = (since) => (process.threadCpuUsage ?? process.cpuUsage).call(process, since);
const once = (run) => {
  const from = cpu();
  run();
  const { user, system } = cpu(from);
  return (user + system) / 1000;
};

// For an absolute bound: the best of up to five runs, in ms. It stops at the first run under the bound.
export function bestTime(run, bound) {
  let best = Infinity;
  for (let i = 0; i < 5 && best >= bound; i++) best = Math.min(best, once(run));
  return best;
}

// For growth: the best time for the small and for the big input, after one warm-up. The runs alternate, so that a
// busy spell hits both sizes. It gives up after three runs when the big one never got under `hang`.
export function bestPair(run, small, big, hang = Infinity) {
  run(small);
  let [bestSmall, bestBig] = [Infinity, Infinity];
  for (let i = 0; i < RUNS && !(i >= 3 && bestBig >= hang); i++) {
    bestSmall = Math.min(bestSmall, once(() => run(small)));
    bestBig = Math.min(bestBig, once(() => run(big)));
  }
  return [bestSmall, bestBig];
}

// Runs code with a vm timeout, which stops a reading that would otherwise run for minutes. A busy machine can push
// one run over the limit, so only three timeouts in a row are a failure.
export function finishes(code, context, timeout) {
  for (let i = 1; ; i++) {
    try {
      return vm.runInNewContext(code, context, { timeout });
    } catch (error) {
      if (i === 3 || error.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw error;
    }
  }
}
