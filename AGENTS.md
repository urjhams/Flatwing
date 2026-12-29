<!-- product-studio:pin:start -->
## Product Studio

State: `.product-studio/project.json`, written only by
`python3 scripts/studio/studio.py`. Decisions: `docs/agent/DECISIONS.md`. Standards: `docs/agent/CODING_STANDARDS.md`.

- State **event**, merge policy `trunk_gate`, guardrails `off`, judged by the event rubric, plus partner technology.
- Plan profile **max**: at most 4 agents at once; at 80% usage window, stop fan-out, report.
- Taste bar: `~/.product-studio/taste-board.md`. Load any `design-taste-frontend` skill before design work.
- Agents: choose model tier and effort before briefing (`studio.py show capabilities.budget.roles`).
- Write a decision once (`studio.py decide`); new data supersedes it by a new entry.
- Blocked twice by one thing: fix its cause by rule, hook or setting (`studio.py friction`).
- Never install, download or add an MCP server without asking.
- When, outside graduate, the builder asks for a judgment, plan or ADRs after the event or prototype, put `/product-studio:graduate` in the answer's first line and stop there: graduate gathers evidence before any verdict.
- Never work on the default branch. A leaf slice lands on `dev` with `scripts/studio/land.py commit -m <message> -- <paths>`, which runs the free gate; a sensitive or spine path goes through a pull request and `land.py auto`. `land.py checkpoint` reviews the range and asks to promote it. The default branch moves only when a person approves: `land.py promote`.
- A delegate grant is on until 2026-12-26T18:00:00+01:00; after that it is off. The grant is the builder's approval for the default branch: `land.py checkpoint` promotes.
<!-- product-studio:pin:end -->

## Project rules

- Every run that starts headless Chrome ends it. When a test, probe or picture run is over (passed, failed or stopped), check with `ps` that no `Google Chrome --headless` process of that run is left, and end any by its process id. Never the builder's own Chrome, never another agent's live run. Every brief for an agent that drives Chrome says so, and the lead checks after each agent ends.
