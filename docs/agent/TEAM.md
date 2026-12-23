# Team

This file says who owns what, how the work runs in parallel and when the lanes meet. The lanes follow `PLAN.md`, checkpoint 1. One builder: Quân. Everything else is agents.

## Lanes

| Lane | Owner | Agent | Owned paths | Test command |
|---|---|---|---|---|
| core | agent | builder-core | `sites/flatwing/js/decide.js`, `sites/flatwing/js/ladder.js`, `sites/flatwing/js/reply.js`, `sites/flatwing/js/message.js`, `sites/flatwing/js/settle.js`, `sites/flatwing/js/fit.js`, `sites/flatwing/js/fit_city.js`, `sites/flatwing/js/fit_words.js`, `sites/flatwing/js/read_input.js`, `sites/flatwing/data/owners.json`, `sites/flatwing/tests/**` | `node --test "sites/flatwing/tests/*.test.mjs"` |
| data | agent | builder-data | `sites/flatwing/js/berlin.js`, `sites/flatwing/js/flats.js`, `sites/flatwing/data/baked/**`, `sites/flatwing/data/tests/**`, `sites/flatwing/scripts/**` | `node --test "sites/flatwing/data/tests/*.test.mjs"` |
| plan-reader | agent | builder-plan-reader | `packages/plan-reader/**` | `node --test "packages/plan-reader/tests/*.test.mjs"` |
| world | agent | builder-world | `sites/flatwing/js/world/**` | `node --test "sites/flatwing/js/world/tests/*.test.mjs"` |
| page | agent | builder-page | `sites/flatwing/index.html`, `sites/flatwing/owners.html`, `sites/flatwing/js/ui/**`, `sites/flatwing/styles/**`, `sites/flatwing/flows/**`, `sites/flatwing/agents/**`, `sites/flatwing/bridge/**`, `sites/flatwing/_headers` | `node --test "sites/flatwing/flows/*.test.mjs"` |
| partners | agent | builder-partners | `sites/lindenhof/**`, `sites/answers/**` | `node --test "sites/lindenhof/tests/*.test.mjs" "sites/answers/tests/*.test.mjs"` |
| lead | agent | lead | `README.md`, `REPORT.md`, `PARKED.md`, `ASSUMPTIONS.md`, `HANDOFF.md`, `docs/evidence/**`, `scripts/deploy/**`, `sites/flatwing/package.json`, `spike/**` | none |

No two lanes own the same files. `python3 scripts/studio/team_check.py` fails when they do.

What each lane delivers (from `PLAN.md`):

- **core**: ranking additions, the ladder, German messages, reply reading, the listing check with its word lists.
- **data**: any Berlin address, every city figure with source and date, baked crime, shops and parks.
- **plan-reader**: the open-source package with its fixtures, README and demo page.
- **world**: city, light, layers, flat, camera, first flight. The prototype's 3D stands in until it is done.
- **page**: the screens from `.product-studio/reference/` on the kit's page, the agent files, the browser flows.
- **partners**: Lindenhof with its own page and several flats in one call, then the answer cards.
- **lead**: reports, evidence, deploy scripts, shared manifests. Writes no feature code.

Models: the lead runs on Fable 5.2. World lane and review lenses: `opus`. Other builders and all test writers: `sonnet`. Checks and research: `haiku`. Every agent and every workflow step names its model.

## Spine

A spine path is a class `git revert` cannot undo. A change to one, to an intent file or to a `BH-` tagged test is always a pull request a person rules on, except what a live delegate grant clears.

| Spine path | What breaks if it goes wrong, and why it is hard to undo |
|---|---|
| `sites/answers/schema.sql` | The table of the answer cards in D1. A wrong change loses cards that owners made |
| `sites/flatwing/data/owners.json` | The checked list of company sites. A wrong entry makes Flatwing trust a site. Only Quân edits it after the first version |

## Start

- Spike: flatwing asks lindenhof about WS-102 across two public addresses, with no model key.
- Pass rule: the answer "not known" shows on the page, and `check_site.mjs` passes for both addresses.
- Result: passed in public on 23 December 2026 (`docs/evidence/checkpoint-0/public-proof.txt`).

## Parallelism

| Lane | Mechanism | Criterion that chose it (one line) |
|---|---|---|
| core | dynamic workflow | many small slices, each with a test agent, a build agent and a drill |
| data | dynamic workflow | the same, plus bake scripts that are checked against fixed rows |
| plan-reader | dynamic workflow | test first with a held-out check: careless corners on 15 photos |
| world | dynamic workflow | built to the reference and compared by screenshots, one writer |
| page | dynamic workflow | browser flows written from `live-demo.md` before the screens |
| partners | dynamic workflow | contract tests on both sides before either side is built |
| lead | inline | reports and decisions |

- One workflow per lane or per check, never one for the whole build.
- Order of landing: partners and core first, then page and data, then plan-reader and world. The fixes from Quân's phone visit (plan-reader, world) start at once because they are small and test first.
- One writer per file, one worktree per lane, started from `dev`.
- Concurrency cap: 4 (plan profile `max`). Under ultracode the workflow's own limit applies, with at most one writer per lane.
- Budget guard at 80%: stop fanning out, finish the work inline, report to the builder. Claude Code waits for a usage limit's reset by itself: build no wait.

## Checkpoints

Berlin time. Each checkpoint runs the whole table "At every checkpoint" in `PLAN.md`, then one polish round, at most two.

| Time | What must run | Who integrates | What is broadcast |
|---|---|---|---|
| Thursday 24 December, 20:00 | Checkpoint 1, the product without AI: three real addresses, ranking, every button, ask all, the listing that does not fit, message and reply "1", "Go and see it", an answer card read by another browser. No model key | lead | decisions since the start, parked slices |
| Friday 25 December, 18:00 | Checkpoint 2, the agent and the web around it: relay with limits, the two agents, 12 conversations, shared `address_facts`, Ankommen, Spree Heat | lead | the same |
| Saturday 26 December, six hours before the subscription ends | Checkpoint 3, finish: every row of the completion bar, accessibility, README, submission text, `HANDOFF.md` | lead | what is parked, with its failing test |

## Time allocation

From `lock.md`: 60/25/15.

| Part | Share | Clock time |
|---|---|---|
| Build, tests first | 60% | 23 December 14:00 to 25 December 12:00 |
| Checks and polish rounds | 25% | at each checkpoint, and 25 December 12:00 to 26 December 02:00 |
| Demo, README, submission | 15% | 26 December, until six hours before the end |

## Task admission

Which step of the live demo (`DS-01` to `DS-08`) or which row of the completion bar does this task improve? If none, it goes to the backlog.

## Backlog

| Task | Why not now |
|---|---|
| Sound | checkpoint 3, the site works without it |
| The drawn clip for the video | checkpoint 3 |
| Polite demands in `fit.js` | waits for `listing_reader` in checkpoint 2, see `PARKED.md` |

## People

| Person | Lane | Agents they run |
|---|---|---|
| Quân | builder: taste, money, scope, `lock.md`, the taste board, the reference, the gate files, `data/owners.json` | this session |
