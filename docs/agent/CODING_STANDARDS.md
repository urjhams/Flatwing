# Coding standards

The review lenses read this file on every review. `AGENTS.md` holds pointers only. A standard is a rule a person can judge; a rule a script can check goes in the gate instead.

## Standards

| Id | Standard | Why (the failure it answers) | Check |
|---|---|---|---|
| S-01 | A run that starts headless Chrome ends it: no `Google Chrome --headless` process of the run is left when it is over, whether it passed, failed or was stopped. | 29 December 2026: the builder asked for it while two lanes ran browser tests on his machine. | review; the lead lists the processes with `ps` after each agent ends |

## Moving a rule into a check

A mechanical violation (a banned API, an import direction, a file location) is not a standard to remember. Write the check (a lint custom rule, a script in the gate, a row in `CONSTRAINTS.md`), set its Check column, and record the move with `studio.py decide`. A standard that no review has needed for a long time is removed at the retro.
