// BH-293: how many cases each function met, and for F1 the slowest first claim and the quotes that are not verbatim.
// functions[F1..F6] is async (input, onClaim) => answer. A case is met when the answer holds every field of `expected`;
// a list holds the same number of entries, in any order.
const GOAL_MS = 2000;
const flat = (text) => text.replace(/\s+/g, " ");

function holds(answer, expected) {
  if (expected === null || typeof expected !== "object") return answer === expected;
  if (answer === null || typeof answer !== "object") return false;
  if (Array.isArray(expected)) return answer.length === expected.length && expected.every((e) => answer.some((a) => holds(a, e)));
  return Object.keys(expected).every((key) => holds(answer[key], expected[key]));
}

export async function report(cases, functions, { now = () => performance.now() } = {}) {
  const by = {};
  let firstClaimMs = null, notVerbatim = 0;
  for (const one of cases) {
    const row = (by[one.function] ??= { cases: 0, met: 0 });
    row.cases += 1;
    const start = now();
    let first = null, answer;
    try {
      answer = await functions[one.function](one.input, () => { first ??= now() - start; });
    } catch {
      continue; // a function that fails has not met the case
    }
    if (holds(answer, one.expected)) row.met += 1;
    if (one.function !== "F1") continue;
    // A first claim that never came through onClaim arrived with the answer.
    if (answer?.claims?.length) firstClaimMs = Math.max(firstClaimMs ?? 0, first ?? now() - start);
    notVerbatim += (answer?.claims ?? []).filter((claim) => !flat(one.input.text).includes(flat(claim.quote))).length;
  }
  return { by, firstClaimMs, goalMs: GOAL_MS, withinGoal: firstClaimMs !== null && firstClaimMs <= GOAL_MS, notVerbatim };
}
