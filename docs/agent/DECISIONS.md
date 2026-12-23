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
