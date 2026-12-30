An agent reads its brief and the files named there, not all of PLAN.md, SPEC.md, CONTRACTS.md or DECISIONS.md.

# Brief

Copy this page, replace each example line, hand it to the agent.

## Goal
Example: The reader takes "5th floor" from an English listing.

## BH ids, or the demo step (DS-##) or the builder's order it serves
Example: BH-<nnn> (grep it in docs/agent/BEHAVIORS.md), or DS-02, or the order of 30 December 2026 (D-060)

## Worktree and files to read (absolute paths)
Example: /Users/quandinh/Documents/GitHub/Flatwing/.claude/worktrees/lane-read ; read /Users/quandinh/Documents/GitHub/Flatwing/.claude/worktrees/lane-read/sites/flatwing/js/read_input.js

## Files it may change
Example: sites/flatwing/js/read_input.js, sites/flatwing/tests/read_input_english.test.mjs (lane read, docs/agent/TEAM.md)

## Own test command
Example: node --test sites/flatwing/tests/read_input_english.test.mjs

## How it waits for long runs
Example: under 10 minutes in the foreground with a timeout; longer in the background, hand over and end. No Read loop, no sleep loop.

## Model and effort
Example: Sonnet medium

## Done when
Example: its own tests pass, `land.py verify` ran for the commit, everything is committed and `git status --porcelain` is empty.
