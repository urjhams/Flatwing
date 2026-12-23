# Handoff: lead

State on 23 December 2026, 14:20 Berlin time. Rebuild from this file after a compaction.

## Where things are

- Pull request 2 (`studio/install` into `dev`): the studio install and Quân's decisions of 23 December. Only Quân can merge it: the merge guard blocks `land.py` until `dev` holds `scripts/studio`, and agents may not run `gh pr merge`.
- No delegate grant yet. Its hour, cap, packages (three, wrangler, jpeg-js) and domains are Quân's to give.
- The sandbox of the install blocks the network (only github.com), local ports and headless Chrome. Push, gh, deploys, screenshots and `check_site.mjs` run as single commands outside it.
- Lanes run as workflows, one per lane. Every agent works in its own worktree and hands its commit to the next (`git merge --ff-only`). Nothing is on `dev` yet. When a lane ends, put its head on `lane/<name>` and integrate on `integrate/cp1`.
- Workflow script: the scratchpad file `lane-slices.workflow.js`, briefs `brief-<lane>.md` beside it (scratchpad of the session, copy them here if they must survive a reboot).
- `lane/plan-reader` starts at Quân's fix from `fix/square-corners` (`square.js`, `tests/careless.test.mjs`). Delete that remote branch once the two files are in `main`.

## Next

1. Read each lane's result, park what failed after its tries, integrate on `integrate/cp1`, run the whole suite twice.
2. Core, second run: CO-07 English listings, CO-08 mixed offer and commission, CO-09 portal link sentence.
3. Page, second run on the integrated tree: ladder, message and reply, ask all, the plan step, the card by code, Ankommen, the world.
4. Deploy: plan reader demo (tell Quân when live), then `lindenhof`, `answers`, `flatwing`. `check_site.mjs` on each.
5. Checkpoint 1 table of PLAN.md, one polish round, REPORT.md with the link and the three weakest things a judge would notice.
6. From the evening of 25 December: `main` always deployable, `HANDOFF.md` up to date.

## Blocks it

- Pull request 2 not merged, no grant: nothing reaches `dev` or `main`.
- The Otari key is deferred (Quân, 23 December, away from home): the official check runs with `--scripted-only` until he adds `CONFORMANCE_OTARI_API_KEY` to `.env.local` himself. Agents may not write `.env.*` (deny rule of the install).
- Quân is away from his Mac for now: the two scaffold commands and the grant wait for his terminal. Pull request 2 can be merged from a phone.
