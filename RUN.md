# Start the run

1. Start checkpoint 0 at once, also without product-studio 3.10.0. For checkpoint 1 have delegate mode and its follow-up ready.
2. Unzip this folder into the new repository and put the challenge kit beside it. If a repository was already started from the Whichside starter, begin a new one.
3. Open `prototype/index.html` once. Open "Really on offer?" for Karlshorst, ask all three flats about the cat, and make an answer card as Ms Weber. Then read `.product-studio/ideation/lock.md` and `.product-studio/taste-board.md`: both are yours. Change what you disagree with and commit them.
4. Finish the list "only Quân can do these" in `PLAN.md`.
5. Set up product-studio with state `event`. Set `review.lenses`, `review.mutation` and `merge.max_diff_lines` as in `PLAN.md`.
6. Turn the grant on until the hour your Claude Max subscription ends on 26 December, then run the preflight until it passes.
7. Keep the Mac awake (`caffeinate -dims` in a second window). Start with `claude --model fable --effort high`, then type `/effort ultracode`. If the `/model` list says "Requires usage credits" beside Fable, decide first whether you want to pay for it, or use `opus`. That turns ultracode on and leaves the effort at high. Do not use `--effort ultracode`: it sets xhigh.
8. Paste the prompt below, then the goal.

## Prompt

```
Build Flatwing to the end of PLAN.md. Read SPEC.md, PLAN.md, .product-studio/taste-board.md, .product-studio/reference and everything in .product-studio/ideation first, and open prototype/index.html in a browser. The idea and the design are locked: go to team-forge, then review-loop. Do not run ideation-lab and do not explore new looks.

You are the lead. Plan, split, review and decide. Use one workflow per lane or per check, never one for the whole build, so that I can speak to you in between. You run on Fable 5.2 and write no feature code yourself. Name the model of every agent, because an agent without one runs on yours: opus for the World lane and the review lenses, sonnet for other building and all test writing, haiku for checking and research. One writer per file, one worktree per lane, started from the integration branch.

The story: about thirty browser tabs become one companion that looks things up, compares, and says what nobody knows yet. It never promises what it cannot know. A judge must see within a minute that other sites and people answer, not only a map.

Work checkpoint by checkpoint. Do checkpoint 0 first and alone, with throwaway code. Do not start another lane before its first question passes on public addresses.

Test first, as PLAN.md describes. One agent writes the failing test from the behaviour, another makes it pass and may not touch the test. Every slice goes through the drill. A test that proves nothing goes back. Looks and movement are not test first: build them to the reference and compare screenshots at 390 and 1280 px.

At every checkpoint run the whole table in PLAN.md, then one polish round against the four judging criteria, at most two. Deploy, then run the official check on the public addresses.

When something fails, find the cause before you change code. At most 3 tries at the same failure, then one fresh agent that starts from the task text, then park it as PLAN.md describes and go on. Come back to it at the next checkpoint. You never drop a feature: only I do.

Do not wait for me on ordinary choices. Take the option the spec leans to and write one line in ASSUMPTIONS.md. Stop and ask only for: spending above the cap, a secret or a login, a change to lock.md, the taste board, the reference or the gate files, or anything published under my name outside these sites.

26 December is the end of my subscription, not a deadline for the product. If time runs short, keep the quality and leave open work well described. Six hours before the end, stop new slices and do the section "The last six hours" in PLAN.md. Never weaken, skip or repeat a test to make it pass. Never edit runtime/ or generated files. Never invent a figure: every number comes from a source in SPEC.md section 6 or is labelled as a sample. No em dash in any text people read.

After each checkpoint write REPORT.md, at most 30 lines: what works with its address, a score from 1 to 5 for each of the four criteria with one reason, what failed and how it was fixed, what is parked and why, what I must do.
```

## Goal condition

```
Done when all of this holds: check_site.mjs passes without --scripted-only on every public site in SPEC.md; every applicable row in completion-bar.md is "verified" with evidence; the drill says "pinned" for every core slice and all planted bugs are caught; the whole suite passed twice in a row on the integration branch; the taste lens passed against the reference at 390 and 1280 px; a fresh agent that saw only the public address and live-demo.md finished DS-01 to DS-08 on desktop and at 390 px; PARKED.md is empty; REPORT.md lists what Quân must do. In any case stop when the delegate grant ends, with HANDOFF.md written and every parked slice described with its failing test.
```
