# Lock

Draft written 22 December 2026 for Quân to confirm. Commit it only when you agree with every line.

## Decision

- Idea in one sentence: Flatwing flies you to each Berlin flat you found, shows what the city knows, catches a listing that does not fit its house, and gets the answer that decides from the owner's agent, an answer card, or a message.
- Adopted from: SPEC.md
- Project state: event
- Track: Open Agentic Web Challenge

## My part

- I deliver: the product site, two partner sites with their own agents, the answer cards, the relay, the open-source plan reader
- I use from others: the challenge kit, Berlin open data, the community transport API, Workers AI, the Ankommen registration guide
- Contract: SPEC.md section 4, the action tables
- Contract owner: Quân

## Why this one

- Lived problem: Quân searched for a flat in Berlin with a wall of browser tabs and only learned by luck that the area was safe enough.
- Track fit: no database knows which side a bedroom faces, or whether a listing is genuine. Only the owner does, so the answer has to come from another site.
- Visible moment: the best price is on the 5th floor of a house with 3. The floor floats in red above the roof, and then the company's own agent says "we do not rent that out".

## Kill criteria

- Two sites on two public addresses cannot exchange one structured answer and both pass the official check, after both ways in checkpoint 0 were tried.
- The city's address or noise service stays down for a full day before checkpoint 1.

## Spike

- What: flatwing asks lindenhof about WS-102 across two public addresses, with no model key
- Pass rule: the answer "not known" shows on the page, and check_site.mjs passes for both addresses
- Result: not run yet

## Slice scope (N4)

| In | Out |
|---|---|
| Any Berlin address, pasted text, a floor plan as a drawing or a flat photo | Scraping portals, accounts, other cities |
| The grid of facts on the 3D map, the first flight, the ranking | Applying for a flat, legal advice |
| The ladder: look it up, ask their site, message and reply. One question for all flats | Alerts for new listings |
| The answer card: made by the owner, with consent, opened by a code that she writes in the chat. In the listing only where the portal clearly allows it | Links sent to owners, accounts or profiles for owners |
| The check of a listing against the city's data | Calling anyone a fraud, scores in percent |
| Lindenhof and Spree Heat on their own addresses, one site we did not build | Live voice |
| address_facts for any agent on the web, the plan reader as a package | Hand-drawn plans |

## Time allocation

| Part | Share | Hours |
|---|---|---|
| Build, tests first | 60% | 36 |
| Checks and polish rounds | 25% | 15 |
| Demo, README, submission | 15% | 9 |

## Side-challenge decisions

| Challenge | Compete: yes/no | What it adds to the slice |
|---|---|---|
| none | no | nothing |

## Linked files

- Demo script: live-demo.md
- Completion bar: completion-bar.md
- Taste board: ../taste-board.md
- Approved screens: ../reference/

## Handoff

team-forge reads exactly these next:

- [ ] This lock
- [ ] completion-bar.md
- [ ] live-demo.md
- [ ] taste-board.md and reference/
- [ ] SPEC.md and PLAN.md
- [ ] The time left: agents until the subscription ends on 26 December 2026, the challenge until 11 January 2027, 17:00 Berlin time
