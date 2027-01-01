# Team

Who owns which files, and how we work. One builder: Quân. Everything else is agents.

## Lanes

The same nine names as `.product-studio/team.json`. That file holds the exact list of files and each test command. `python3 scripts/studio/team_check.py` fails when two lanes own one file.

| Lane | Owns |
|---|---|
| read | `sites/flatwing/js/listing/read/**`, the input readers, the city data, its bakes and their tests |
| check | `sites/flatwing/js/listing/check/**`, the fit and rent checks, decide, compare, cost |
| owner | `sites/lindenhof/**`, `sites/spree-heat/**`, `sites/answers/**`, `sites/landlords-desk/**` |
| tasks | `sites/flatwing/js/tasks/**`, ladder, message, reply, settle, ask all, peer |
| world | `sites/flatwing/js/world/**`, walls, sun, place |
| plan-reader | `packages/plan-reader/**` |
| measure | `eval/**`, the measure and check scripts, the conversations |
| integration | `index.html`, `js/ui/**`, `styles/**`, `flows/**`, `agents/**`, `bridge/**` of `sites/flatwing`, `sites/relay/**`. The only writer of `dom.js` and `store.js` |
| lead | reports, evidence, deploy scripts, shared manifests, `scripts/**`, `prototype/**`, `audio/**`, `spike/**`, root documents |

Three rules:

1. Every file under `sites/` and `packages/` has exactly one owner.
2. Each lane owns its tests, inside its own folders, and exports one function per task.
3. Only integration connects that function to the page.

## Spine

A spine path is a class `git revert` cannot undo. A change to one, to an intent file or to a `BH-` tagged test is always a pull request a person rules on. The exceptions are a live delegate grant, and a lane that takes its own proved id off the waiting list: it lands without a person. A spine path, an intent file or a `BH-` test still waits for a person.

| Spine path | What breaks if it goes wrong |
|---|---|
| `sites/answers/schema.sql` | The table of the answer cards. A wrong change loses cards that owners made |
| `sites/flatwing/data/owners.json` | The checked list of company sites. A wrong entry makes Flatwing trust a site. Only Quân edits it after the first version |
| `scripts/waiting.mjs` | The reader of the waiting list. A wrong edit turns failing BH tests green |

## Task admission

- Which step of the live demo (DS-01 to DS-08) or which row of the completion bar does this task improve? If none, it goes to `PARKED.md`.
- Work the builder orders himself is admitted by his order: the lead records it with `studio.py decide`.

## How to wait

- Never ask for a file again and again with Read, and no sleep loops. A command that needs under 10 minutes runs in the foreground with its timeout set. A longer one runs in the background: the agent hands over and ends, and the lead goes on when it is told that the command is done.
- While a long run goes, the lead starts another slice.
- One heavy run at a time on this Mac: a full test set, a mutation drill or a headless Chrome run takes a lock first. Use `python3 scripts/studio/studio.py heavy -- <command>`.
- The sandbox stays on. These commands, and nothing else, run with it off, each as a command of its own: `python3 scripts/studio/studio.py heavy -- <command>` and `python3 scripts/studio/land.py verify` (`ps` is refused inside the sandbox, so a run could not end what it started), git add, commit and push in a worktree (`.git/worktrees` cannot be written inside it), and `gh` (its certificate check fails inside it).
- What a run starts, it ends: `studio.py heavy` does it. After a Chrome run, still look with `ps` (rule in `AGENTS.md`).
- While a lane works it runs only its own tests. The whole quick suite runs once, at landing.

## Tests

- One run per commit. The builder or fixer runs `python3 scripts/studio/land.py verify` for its commit. Checkers and lenses read `land.py verify --show`. They may run single cases by name or a probe of their own, never a whole file again for the same commit.
- The whole set runs once at each checkpoint, and before `main` moves: `land.py verify --all` (D-121). The readers' browser files fail without `FLATWING_KIT`, so every run of them sets it (D-127).
- The plan reader's quick set is `packages/plan-reader/tests/*.test.mjs`. Its full set (`packages/plan-reader/tests/full/`: the grids, the hard finds, the todos) runs once when a change touches `packages/plan-reader`, and once before `main` moves.
- The fast loop (`profile.testing.fast_cmd`, budget 60 seconds) holds no Chrome file. It runs the tests of `sites/`, `eval/`, and of the plan reader `plan.test.mjs` and `bh_*.test.mjs`.
- A waiting BH test lives in a file the fast loop runs, because `land.py` proves it with that loop. For the plan reader that is `packages/plan-reader/tests/bh_<name>.test.mjs`, with one or two sheets.
- Browser files end in `.spec.mjs`. They are the slow files of `profile.testing.areas`, which is the map from a changed path to the browser subjects it needs. `sites/flatwing/scripts/browser.sh` runs the parts of one subject side by side.
- A fresh worktree needs `node copy-three.mjs`, `node copy-plan-reader.mjs` and `node copy-runtime.mjs <kit>` in `sites/flatwing` before its browser tests run.

## Review and size

- How we land from 1 January 2027 (D-121): an ordinary slice lands the short way, `land.py commit`, or `land.py auto` where the studio wants a pull request, with the fast tests plus the browser subjects of the area it changed. No lenses per slice and no full browser set.
- The five lenses and the full browser set run once at the end of part 2 and once at the end of part 4, as a checkpoint (`land.py checkpoint`). Lenses run no browser tests.
- A command that needs the builder's click (`land.py approved`, `land.py promote`) is never left open: it goes on his list, the work goes on, and it is asked when he writes.
- One fix round per checkpoint (`profile.review.fixer_rounds` is 1). After it, a medium finding left is a fix slice. A high one holds the checkpoint.
- Round 1: all lenses read the whole diff and report everything in one go.
- Next round: only the fix, two questions. Is each finding closed? Did the fix break something? The tool can still make a lens read again (security always does).
- Only high and medium findings block (the tool blocks on critical too). A high security finding always blocks.
- A low finding goes to `PARKED.md` and never opens a round. The lead writes it there: no script does.
- "No test covers this" opens no round, unless it is about the main path of the visitor. Collect these and close them in one slice before `main` moves.
- The same place fails twice: no third patch. A fresh agent starts from the task statement, or the part is taken out.
- A slice over 600 added lines, tests included, is split before review. The tool counts differently, so the lead checks this too.

## Behaviours: one approval

- The behaviours, contracts and `BH-` tests of a whole phase go into one contract pull request. The builder approves it once.
- The waiting list is `docs/agent/waiting-tests.txt`, one BH id per line. A listed test runs and must fail. The reader is `scripts/waiting.mjs`.
- A lane takes only its own ids off the list when its code is built and proved. That step alone needs no person. A spine path, an intent file or a `BH-` test still waits for a person.
- A change to what the visitor sees still waits for his look.

## Models and effort

Every agent and every workflow step names both.

| Role | Model and effort |
|---|---|
| lead | Fable medium. High only for the contract pull request |
| builder, test writer, fixer | Sonnet medium |
| lanes read, owner, tasks: only where a prompt for the free model or a safety rule is written | Fable medium |
| lane world | Opus medium |
| review of correctness and of tests | Sonnet medium |
| review of security | Sonnet high |
| review of taste | Opus medium |
| search, listing, running a check | Haiku low |

- Effort goes up one step only after the same slice failed review once, and only for that slice.
- The lead writes no feature code.
- A commit carries the name of the model that wrote it.
- The agent files `.claude/agents/builder.md`, `test-writer.md`, `checker.md` and `fixer.md` hold model and effort; a workflow step names both in its call.

## The builder's time

- He answers twice a day, about 12:00 and 21:00 Berlin time.
- Everything that needs him goes into one list: `python3 scripts/studio/studio.py ask "<what>" --why "<why>" --recommend "<choice>" --on-yes "<then>" --on-no "<then>"`. Without `--interrupt` the question waits for the next report.
- No lane waits for him in between. If he says nothing, the lane takes the option the spec leans to and writes it down with `studio.py decide`.
- Silence is never a yes for a merge, for money or security, for a step that cannot be undone, or for a change to what the visitor sees.

## Parallelism

- One worktree per lane, started from `dev`. One writer per file. Every agent gets a brief by the form `docs/agent/BRIEF.md`.
- The number of agents at once comes from the plan profile (`budget.concurrency`).
- At 80% of the usage window: stop starting new agents, finish inline, report.
