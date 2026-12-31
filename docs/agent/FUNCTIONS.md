# The six functions

Quân's words of 31 December 2026 (decision D-068). His sentences are kept as he wrote them, and nothing is added.
The order and his answers are kept word for word in `.claude/worktrees/_preview-keep/phase/ORDER-PHASE.md` and `ANSWERS-1.md`.

## Rules that hold for all six

- In all of them the model reads and words, and code compares and decides.
- Every claim keeps its source.
- "Not known" is a valid answer.
- Booking a viewing stays the last step, in the owner's own window. Flatwing never asks for or stores name and contact, and the model never sees them.
- "Lanes A to F" in the order means read, check, owner, tasks, world, measure.
- Lane measure writes the 100 listings and questions with expected answers from the contract, not from the code.
- Lane integration connects everything to the page.

## F1 Read the listing

Starts by itself while the camera flies, no button. The listing reader pulls out claims, each with its exact words from the listing. Names and contacts are removed before sending. Code checks each claim against the city data, the plan and the visitor's wishes: fits / differs / ask / too early. The claim is pinned at its place on the building. Goal: first claim within 2 seconds, every quote verbatim.

- Lanes: read (claims), check (verdicts), world (camera stop and label, a tap stops it).
- From the order of the same day: if the cleaning fails, nothing is sent and the page's own reader does the work.

## F2 Ask the owner

The visitor asks in his own words, such as "I have a dog, do they accept it?". Lindenhof's agent reads its own house rules and answers: yes / yes, if / no / a person must answer, with the rule quoted. It may ask one question back.

- Lane: owner.

## F3 Clear this up

Appears only where F1 found "differs". Flatwing asks the owner again with the evidence. For heating, Lindenhof asks Spree Heat onward. Both statements stand side by side, and code says which one the data fits. Never invent a contradiction: for WS-102 Lindenhof's true answer is that it does not know this flat, and that is the result to show.

- Lanes: check (evidence), owner (answers and the chain), integration (the two statements).

## F4 Too early to ask

Appears when a listing or a pasted reply asks for papers or personal data. The model recognises what is asked for; code compares it with the three-stage table: "Not yet", and at which stage it may be asked. A flat whose listing asks for an ID copy is never praised.

- Lane: tasks.

## F5 Can I register here?

Asks the owner whether they sign the Wohnungsgeberbestätigung, then asks the Ankommen agent which papers to bring. If Ankommen does not answer, say so and show the owner's part alone.

- Lanes: tasks, owner (the owner's answer).

## F6 Is this rent normal?

The official range that is already there plus GUTHMANN's asking rents: the flat's bar between two marks, each with source and date. Code decides, no model verdict.

- Lane: tasks.

## Where the rest is written

- Shapes: `docs/agent/CONTRACTS.md`, "Claim from a listing", "What an owner may ask for, by stage" (with INV-001) and "Owner agent's answer". Each of the three has lines "Calls" with the modules and functions that the lanes build.
- Behaviours: `docs/agent/BEHAVIORS.md`, the ids below. A behaviour that is not built stands in `docs/agent/waiting-tests.txt`.
- Decisions of 31 December 2026: D-061 to D-077 in `docs/agent/DECISIONS.md`.

## BH ids of each lane

A lane takes only its own ids off the waiting list. It changes no behaviour text and no BH test. A lane may add a new BH test for a behaviour of its own that has none yet (the three with the status "browser": BH-258, BH-278, BH-279).

| Lane | Ids | What they hold |
|---|---|---|
| read | BH-170 to BH-179 | F1: the claims, the cleaning, the page's own reader, the time limit for the model (BH-178), a link to an owner's site |
| check | BH-180 to BH-189 | F1: the four results. F3: the evidence, and which statement the data fits |
| world | BH-190 to BH-199 | F1: the pin at its place, the camera stop and its label, the tap |
| owner | BH-200 to BH-219 | F2, F3 and F5 at Lindenhof: the answers, the chain to Spree Heat, the link per flat, the viewing window |
| tasks | BH-220 to BH-249 | F4, F5, F6, and the questions offered on a flat |
| integration | BH-250 to BH-289 | item 3 of the order from BH-250 (the readers on the page); item 4 from BH-260 (the start page) and the six functions on the page |
| measure | BH-290 to BH-299 | the 100 listings and questions |
| integration | BH-310 to BH-329 | the six functions on the flat's page: what the visitor sees or presses first for each of F1 to F6, and that the page calls the lane's function (BH-310 to BH-315). Tests in `sites/flatwing/flows/bh_310_page.test.mjs` |
| plan-reader | BH-300 to BH-309 | item 3 of the order: readPdf gives the floor plan picture of a PDF, with text on the page or without (D-077). Tests in `packages/plan-reader/tests/bh_*.test.mjs` |

A behaviour that only real Chrome can show has the status "browser". Its test is a browser test, and it never stands on the waiting list.
