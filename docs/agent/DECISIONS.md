# Decisions

Written once. A decision changes only through a new entry that supersedes it,
and only with new data. `A-###` entries are assumptions, each with the signal that would revisit it.

## D-001 · 2026-12-23 · State event, plan profile max, search built-in, design tool none (the look is decided by .product-studio/reference and the taste board), pinned in AGENTS.md
- Why: RUN.md step 5 and PLAN.md: state event, lead on Fable with ultracode, opus for World and lenses, sonnet builders, haiku checks. This machine's stored default said pro; PLAN.md describes the max column, so max was taken and is noted in ASSUMPTIONS.md
- Commit: fbdc656
- Status: active

## D-002 · 2026-12-23 · Host Claude Code 2.1.357 with dynamic workflows; stack plain JavaScript modules, node:test, no build step, no formatter; test command runs every *.test.mjs under sites and packages; integration branch dev, default main; CI runs both suites twice
- Why: claude --version, package.json files, .github/workflows/test.yml, git branches on 23 December 2026
- Commit: fbdc656
- Status: active

## D-003 · 2026-12-23 · Seven lanes as in PLAN.md checkpoint 1 (core, data, plan-reader, world, page, partners, lead), one workflow per lane, review.lenses with tests, review.mutation required, merge.max_diff_lines 800
- Why: PLAN.md, sections 'Checkpoint 1' and 'At every checkpoint'
- Commit: fbdc656
- Status: active

## D-004 · 2026-12-23 · Delegate grant until 2026-12-26T18:00:00+01:00: paid cap 0 USD, packages three, wrangler, jpeg-js, domains registry.npmjs.org, api.cloudflare.com, dash.cloudflare.com, pages.dev, workers.dev, gdi.berlin.de, v6.bvg.transport.rest, www.berlin.de, download.geofabrik.de
- Why: the builder ran studio.py delegate
- Commit: ea92eb2
- Status: active

## D-005 · 2026-12-23 · A later answer that is weaker or unclear never moves got, facts, open or the ranking; it is kept apart as a quote (flat.apart). An empty reply keeps nothing. An answer from a company's own check_unit counts as clear in any words.
- Why: SPEC section 3 trust order site, card, message; the core lane's fixer and its test disagreed (CF-23), ruled by the lead on 23 December
- Commit: 739b549
- Status: active

## D-006 · 2026-12-23 · Word rules and plan heuristics get at most two fix rounds per lane in checkpoint 1; what a third review still finds goes to PARKED.md with its input, not into more rules.
- Why: Three lanes (core, plan reader) showed the same pattern on 23 December: each fix of a wording or shape rule brought one new regression; Quân's decision D1 puts the product page first
- Commit: 739b549
- Status: active

## D-007 · 2026-12-23 · A mixed offer (short stays through a booking site beside long stays with a viewing) is a question, not a hard sign. A commission is a hard sign only in the name of a company on the list in data/owners.json, otherwise a question.
- Why: Quân's decision 2 of 23 December; the word rules in fit.js stay as they are except for these two
- Commit: 85379db
- Status: active

## D-008 · 2026-12-24 · The page follows the demo script and the approved screens where they differed (24 December): one button asks all flats at once (Ask all three), each company keeps its own Do not send; Go and see it stays reachable under an open question; the safety panel shows every kind with its place among the police areas; in Really on offer the verdict stands first. The tests that asserted the earlier screens (ask_all, ask_actions, fix1_look, fix3_views) were changed with these screens.
- Why: Quân, 24 December 2026: the three weakest things a judge would notice are to be taken care of; they were the demo script against the page, panels thinner than the approved screens, and the untested AI path
- Commit: d0fae4e
- Status: active

## D-009 · 2026-12-24 · Scope stays Berlin, and every Berlin address must work like a sample: live 3D of the house and its neighbours from the city's register of buildings, built in the browser. All of Germany is not built: no national source gives noise per wall, school catchments or police areas (analysis of 24 December).
- Why: Quân, 24 December 2026: agree to keep scope in Berlin only, as long as it work perfectly; the real case seemed not to work at all, only the samples
- Commit: 38d5152
- Status: active

## D-010 · 2026-12-24 · A city tile shows its figure and one label, as in the approved prototype. The source and its date stand at the figure in the tile's opened panel, for every city figure. This replaces SPEC.md line 13 (source and date next to every figure in the tile).
- Why: Quân, 24 December 2026: the panel visually looks not as correct like the prototype; he started the plan whose step 6 and decision 2 say this
- Commit: 38d5152
- Status: active

## D-011 · 2026-12-24 · The three sample flats are ideal cases: each opens with its rooms and the side its rooms face, as sample data. An open bedroom question and an Add plan tile are shown by an added address. Demo steps DS-02 and DS-03 need new words from Quân.
- Why: Quân, 24 December 2026: for the sample I think they should be the ideal cases with the flat information
- Commit: 38d5152
- Status: active

## D-012 · 2026-12-24 · A typed address or map pin stays on the start screen with 'Looking it up' until the city's register has answered; the flat opens only when there is one. On a miss the typed text stays and the page says what it read and what to try. This replaces BH-004's 'the flat appears at once' for a bare address; a pasted listing still opens at once.
- Why: Quân, 24 December 2026: on his iPad the page showed a panel for a moment and went back, and his text was gone; he started the plan whose step 2 says this
- Commit: 3e4285c
- Status: active
