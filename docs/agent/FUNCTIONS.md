# The six functions

Quân's words of 31 December 2026 (decision D-068). His sentences are kept as he wrote them, and nothing is added.
The order and his answers are kept word for word in `.claude/worktrees/_preview-keep/phase/ORDER-PHASE.md` and `ANSWERS-1.md`.
His rulings of the same day on pull request 84 are kept word for word in `ANSWERS-3.md` of the same folder. Each function below has a line "Ruled" with what they changed (decisions D-079 to D-093).
His rulings I, J and K of the same day (a flat whose owner has no agent, one way to register, step 2 as an agent conversation) are in the same file. They stand below as lines "Ruled, parts I, J and K" and in the section "A flat whose owner has no agent" (decisions D-094 to D-096).
His last rulings of the same day, about 12:10, are in the same file too: the words for a rent, K made smaller, and parts F, G and H. They stand below as lines "Ruled last" and in the section "Only the owner knows" (decisions D-097 to D-102). With them the contract of pull request 84 is complete.
His order of 1 January 2027 is kept word for word in `ANSWERS-6.md` of the same folder. Its part 1 stands below in the section "The flat page and the wait" and as lines "Ruled on 1 January 2027" (decisions D-121 to D-127).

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
- Ruled: the line on the start page is exactly "An AI model reads the text of the listing. Contact details are taken out first." The cleaning also removes a name after Herr, Frau, Familie, Mr, Mrs or Ms inside a sentence (BH-171, BH-264). A claim that asks for a thing gets "too early" only where a later stage allows the thing, else "not allowed" (BH-185). The time limit for the model is 6 seconds, set from ten measured calls (BH-178). All three samples show F1 (BH-316).
- Ruled last: a rent never reads "differs" on the page, because the listing states its own rent. The claim keeps its result. The page says "above the official range", "inside the official range" or "depends on the year built" (BH-242, BH-281, BH-192). On WS-102 no green sign and no praise stands beside the rent.
- Ruled on the cells that were open: a size is compared only when the plan's scale comes from printed dimensions or a scale bar; then up to 5 percent apart fits, more than 10 percent differs, between them ask (BH-332). The rooms are counted the German way, every room except kitchen, bath, WC, hall, storage and balcony (BH-333). Lane check makes its plan itself, with the rooms, the area and the scale (BH-335). A kind of heating is held against the block's figure: 95 percent or more fits, 0 percent with the whole block known differs, everything between says ask (BH-334), and such a claim to ask is one of the offered questions (BH-345). A rent with no rent limit is held against the official range (BH-336).

## F2 Ask the owner

The visitor asks in his own words, such as "I have a dog, do they accept it?". Lindenhof's agent reads its own house rules and answers: yes / yes, if / no / a person must answer, with the rule quoted. It may ask one question back.

- Lane: owner.
- Ruled: when the question is about heating, Lindenhof asks Spree Heat onward, with the building code alone, and the answer carries "onward" as in F3 (BH-212). "Heating works?" on WS-101 is a question to the owner and no longer "by message" (BH-317). The visitor's reply to a question back is cleaned and waits for its own yes on a consent card (BH-284).
- Ruled, part I: the field "Ask the owner" is the one thing that needs an agent of the owner. A flat whose owner has no agent has no such field and no greyed-out button (BH-311, BH-319). An owner's agent that does not answer within the time limit: the flat shows the view of a flat without an agent, with "Lindenhof did not answer." (BH-322).
- Ruled last, part F: the card that asks an owner is short. It shows the title "Ask Lindenhof Homes?", one line "Demo company · lindenhof.example", the request whole in one box, "Exactly this is sent.", "Send it" and "Do not send", and one closed fold "Details". Its own words are 20 at most (BH-325). "Only the flat number WS-101 is sent" goes wherever a question is sent too (BH-329). Part G: an offered question is tapped to ask, and the heating question has no button of its own (BH-283, BH-317, BH-326).
- Ruled on 1 January 2027, item e: the card's title is "Ask the owner's agent?", and for a claim that differs "Ask the owner which is right?". Under it stand "Lindenhof Homes, the owner. Its own agent answers." and "lindenhof.example, a demo company". The word limit becomes 24 (BH-325, D-123).

## F3 Clear this up

Appears only where F1 found "differs". Flatwing asks the owner again with the evidence. For heating, Lindenhof asks Spree Heat onward. Both statements stand side by side, and code says which one the data fits. Never invent a contradiction: for WS-102 Lindenhof's true answer is that it does not know this flat, and that is the result to show.

- Lanes: check (evidence), owner (answers and the chain), integration (the two statements).
- Ruled: a rent claim gets no "Clear this up": the listing states its own rent, so there is nothing to contradict, and F6 is the place for it (BH-187, BH-285). WS-101 says "Baujahr: 1925" while the city's map says before 1900 and Lindenhof says 1895: this shows both statements side by side on a flat its owner knows (BH-316).
- Ruled, part I: on a flat whose owner has no agent the claim that differs still shows what the listing says and what the data says, with source and date. In place of "Clear this up" stands the question itself, and it is in the list "Check at the viewing" (BH-321, BH-285).

## F4 Too early to ask

Appears when a listing or a pasted reply asks for papers or personal data. The model recognises what is asked for; code compares it with the three-stage table: "Not yet", and at which stage it may be asked. A flat whose listing asks for an ID copy is never praised.

- Lane: tasks.
- Ruled: "Too early" only where a later stage allows it. A thing the guidance calls "unzulässig" shows "The guidance does not allow this." A copy of the ID shows "Not allowed at a viewing. The guidance names no later stage for it." Never "at no stage" (BH-220, BH-223). The page's own reader knows a word list, so F4 and "not praised" work without the model (BH-234, BH-313). WS-102 asks for a copy of the ID and shows F4 (BH-316).

## F5 Can I register here?

Asks the owner whether they sign the Wohnungsgeberbestätigung, then asks the Ankommen agent which papers to bring. If Ankommen does not answer, say so and show the owner's part alone.

- Lanes: tasks, owner (the owner's answer).
- Ruled: Ankommen's time limit starts at the visitor's yes on Ankommen's consent card (BH-228, BH-324).
- Ruled, parts I, J and K: there is one way to register. One entry "Can I register here?" stands on every flat, inside "Only the owner knows", with an agent of the owner or without (BH-314). The row "After you have chosen ..." and the button "What do I need to register there?" go from the flat and from All flats (BH-021). The sentence above, "Asks the owner ..., then asks the Ankommen agent", no longer holds as one call: F5 has two halves, and each works without the other. It stays one function; there is no seventh.
  - Half 1, step 1, the owner: "Will the owner sign the Wohnungsgeberbestätigung? You need it to register." With an agent a tap opens the consent card and asks; without one the question stands in "Check at the viewing", and a pasted reply can answer it. It asks for no citizenship and no job. A no of the owner stands in the flat's headline as something against it (BH-208, BH-227, BH-287).
  - Half 2, step 2, "What papers do I need?". Ruled last, "K is made smaller": the papers depend on the citizenship group alone, so no model reads a sentence. Three buttons, "EU citizen", "Swiss citizen", "Not an EU citizen", with nothing chosen beforehand; a move-in date is optional (BH-238). The job is not asked: Ankommen's tool gets the group and "other", and the card shows that (BH-239). The result is a checklist, "From the owner" and "From you", with every paper from Ankommen's tool, then the deadline with its sources; the last day only when the words "two weeks" can be read safely (BH-240). "From the owner" has four states: signs it, does not, not asked yet, and "The owner named in the listing does not know this flat." (BH-227). On WS-101 Lindenhof signs it, by its house rule "You get the signed Wohnungsgeberbestätigung on the day you move in." (BH-208). Below the checklist stands one field, "Ask the guide something else": it goes to Ankommen's agent after its own card, the page says that it may take some seconds, the checklist never waits for it, and its answer is shown whole up to 1,500 characters with its sources (BH-241, BH-328). These sources come out of an agent's words, so they are shown as text with the full address, never as links; only the sources of Ankommen's tool may be links (D-118). If Ankommen's tool does not answer, the page says so, and step 1 stays as it is (BH-228). The page: BH-324.
  - Lanes: tasks builds the checklist and the two small functions for the guide's agent (`js/tasks/register.js`), integration the page, owner the owner's answer.

## F6 Is this rent normal?

The official range that is already there plus GUTHMANN's asking rents: the flat's bar between two marks, each with source and date. Code decides, no model verdict.

- Lane: tasks.
- Ruled: the rent check keeps using the city's figure, never the listing's year, while the two differ (BH-330, BH-318).
- Ruled last: the words beside the bar are whole phrases, "above the official range", "inside the official range" or "below the official range", and never "differs". On WS-102 no green sign and no praise stands beside it (BH-288).

## A flat whose owner has no agent

Quân's ruling I. This is the normal case in real life, so it must not look like a broken version of the other one. The sample of Ms Weber, WS-103, shows it.

- The section "Only the owner knows" says once: "This owner has no agent yet. Ask these yourself, then paste the reply here." Below it stand the open questions as "Check at the viewing" and the field for the pasted reply. No field "Ask the owner", no greyed-out button, no text to copy. The code field for an answer card is one closed fold at the end of the section (BH-319).
- A pasted reply fills in what it answers, with "from the owner's reply" and the day. F4 checks it. The question it answers leaves the list (BH-320).
- F1, F4 and F6 are the same as on every other flat. F3 shows the question itself (BH-321). F5 stands there too (BH-314). Only the field of F2 needs an agent (BH-311).
- An owner with an agent who does not answer within the time limit falls back to exactly this view, with "Lindenhof did not answer." in place of the first sentence (BH-322).
- One test walks WS-103 and holds that F1, F4, F5, F6 and the pasted reply give a result with no request to any owner (BH-323, `sites/flatwing/flows/bh_323_no_agent.test.mjs`).
## Only the owner knows

Quân's ruling G: one place for questions to the owner. The row "What only the owner knows" with its five buttons is gone. The title of the section is his.

- The section has five parts, in this order: what is already answered, one line each, with who said it and the day; at most three offered questions, each with its why, and a tap opens the card of F; the field "Ask the owner", only where the owner has an agent; "Can I register here?"; and every other open question, in "Check at the viewing" (BH-326).
- "Really on offer?" is among the offered questions while it is open, and always first on a flat with a hard warning sign (BH-243). It and a heating claim to ask both keep a place among the three; BH-233 says who yields (D-119). Its tap opens the page's own check of the listing, with the card of F in it (BH-326).
- "See it" is the last step: booking a viewing in the owner's own window (BH-327).
- The line "Solid buttons show. Dashed ones ..." is gone. The nine tiles about the city's data stand before the section (BH-084).
- Ruled on 1 January 2027, items d and f: the section keeps the order of BH-326 and looks like picture 04: answered lines with a check, open ones with an empty ring, one line why. The place for a pasted reply gets a title and its purpose: "Got a reply?" and "Paste it, and I tick off what it answers." Then "I read this. Right?" with "Yes, tick it off" and "No" (BH-320, D-123).
- Old button, where it is now. Really on offer?: an offered question, first on a flat with a hard warning sign. Bedroom side and Pets allowed?: "Check at the viewing" while open, or an offered question when the listing gives a reason; with an agent the visitor asks in "Ask the owner". See it: the last step. Heating works?: an offered question where the listing's heating is open, as on WS-101, else "Check at the viewing".
- Part H is a decision only: streets and trees come with the next prompt, in lane world (D-102). No behaviour changes for it.

## The flat page and the wait

Quân's order of 1 January 2027, part 1, items a to k. Lane integration builds them in part 3, after the six functions. The pictures are in `.claude/worktrees/_preview-keep/design/`; the contract and the code's own numbers win over a picture.

- a. Nine tiles replace the row of question buttons. Each tile: name, value, small picture. Three in a row, no sideways scrolling. All are closed when a flat opens: "a flat opens on Cost" ends. A tap opens the answer directly under that row, a second tap closes it, one at a time (BH-084, BH-089, BH-350).
- b. A tile, its panel and its capsule show the same number (BH-351). Safety takes the figure of D-038, not street robbery (BH-352). Amber only where a real limit is passed: rent above the official range, safety above average (BH-353).
- c. Order of the flat page: tabs, headline, what the listing says, the nine tiles, "Only the owner knows", the rest as today (BH-354). "What the listing says" shows the claims that differ or need a look first and folds the ones that fit into one line such as "2 more lines fit" (BH-355). A scam flat shows its white warning card first (BH-356).
- g. Waiting for an owner's agent: a line of steps, "Stop waiting", a real clock on the card's edge, and for a year the block's houses as small houses. Green means "the city's data fits this statement", never "trusted" (BH-357 to BH-360).
- h. The sheet is folded while it waits: "Asking Lindenhof" and "You can look around", then "Lindenhof answered" and "Tap to read". The sheet never opens by itself (BH-361, BH-362).
- i. The copied-listing warning of BH-032 is checked when a flat opens, so it shows for every flat (BH-363).
- j. Start page: "Try three samples" is hidden while rows stand in the box (BH-364). On a phone the headline stays readable over the lit building (BH-365).
- k. All flats and the short panels: D-034, D-038 and D-042 to D-045 as behaviours. The short panels (BH-366, BH-367), the scam flat (BH-368), All flats (BH-369 to BH-372), the end of the flat page (BH-373, BH-374). Where these decisions describe the old start page, today's start page stands (D-126).
- Items d, e and f changed BH-326, BH-325 and BH-320; they stand above.

## The expected table of the three samples

The table "sample by function" is an expected table. `sites/flatwing/flows/fixtures/expected_table.json` holds, for WS-101, WS-102 and WS-103 and for each of F1 to F6, the exact result, what it rests on, where that stands (file and line), the rule that gives it, and one mark: "computed" (worked out on 31 December 2026 by the repository's own code and data), "expected" (read from the sample's text and the rules) or "open" (it cannot be backed, so it is not filled and no test holds it). Quân checked the table on 31 December 2026 and ruled the open cells: it has 43 lines, 28 computed and 15 expected, and none is open (D-112 to D-117). The register's floors of all three houses stand in the samples, each with the day it was read. A key of a line that begins with `page_` is held on the running page only. Seven waiting tests hold the table. One per function, so that each lane takes its own id off the list: BH-179 (F1, lane read with check and world), BH-213 (F2, lane owner), BH-331 (F3, lane check), BH-235, BH-236 and BH-237 (F4, F5 and F6, lane tasks). And BH-316, the last test of lane integration, for the whole table on the running page. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides.

## Where the rest is written

- Shapes: `docs/agent/CONTRACTS.md`, "Claim from a listing", "What an owner may ask for, by stage" (with INV-001) and "Owner agent's answer". Each of the three has lines "Calls" with the modules and functions that the lanes build.
- Behaviours: `docs/agent/BEHAVIORS.md`, the ids below. A behaviour that is not built stands in `docs/agent/waiting-tests.txt`.
- Decisions of 31 December 2026: D-061 to D-077, and D-079 to D-093 for the rulings on pull request 84, in `docs/agent/DECISIONS.md`. D-078 is the flight's.
- Decisions D-097 to D-102: his last rulings. D-097 the open cells 4 and 5 (Lindenhof signs on WS-101; the fourth state), D-098 the words for a rent, D-099 K made smaller (it supersedes D-096), D-100 part F, D-101 part G, D-102 part H (it supersedes D-076).
- Decisions D-094 to D-096: his rulings I, J and K. The contract "Can I register here? (F5, two halves)" in `docs/agent/CONTRACTS.md` names the calls of both halves.

## BH ids of each lane

A lane takes only its own ids off the waiting list. It changes no behaviour text and no BH test. A lane may add a new BH test for a behaviour of its own that has none yet (the three with the status "browser": BH-258, BH-278, BH-279).

| Lane | Ids | What they hold |
|---|---|---|
| read | BH-170 to BH-179 | F1: the claims, the cleaning, the page's own reader, the time limit for the model (BH-178), a link to an owner's site |
| check | BH-180 to BH-189 | F1: the five results. F3: the evidence, and which statement the data fits |
| check | BH-330 to BH-339 | a second range, because BH-180 to BH-189 are all in use: the rent check and a listing's year (BH-330). Test in `sites/flatwing/tests/rent_bh_330.test.mjs`. F3 on the three samples (BH-331). The rules of the cells that were open: size (BH-332), rooms (BH-333), heating (BH-334), the plan that lane check gets (BH-335), a rent with no rent limit (BH-336). Tests in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs` |
| tasks | BH-345 to BH-349 | a third range: a heating claim to ask is one of the offered questions (BH-345). Test in `sites/flatwing/js/tasks/bh_questions.test.mjs` |
| world | BH-190 to BH-199 | F1: the pin at its place, the camera stop and its label, the tap |
| owner | BH-200 to BH-219 | F2, F3 and F5 at Lindenhof: the answers, the chain to Spree Heat for a claim (BH-206) and for a question (BH-212), the link per flat, the viewing window |
| tasks | BH-220 to BH-249 | F4 with its word list (BH-234), F5, F6, and the questions offered on a flat |
| integration | BH-250 to BH-289 | item 3 of the order from BH-250 (the readers on the page); item 4 from BH-260 (the start page) and the six functions on the page |
| measure | BH-290 to BH-299 | the 100 listings and questions |
| integration | BH-310 to BH-329 | the six functions on the flat's page: what the visitor sees or presses first for each of F1 to F6, and that the page calls the lane's function (BH-310 to BH-315). Tests in `sites/flatwing/flows/bh_310_page.test.mjs`. Also: every function has a result to show on the three samples (BH-316, `flows/bh_316_samples.test.mjs`), "Heating works?" asks the owner (BH-317), and the rent panel still offers to ask for the year (BH-318) |
| tasks | BH-238 to BH-243 | F5's second half (rulings J and K, made smaller): three buttons for the citizenship group and no model (BH-238), what goes to Ankommen's tool (BH-239), the checklist from Ankommen's tool (BH-240), the question to the guide's agent and its answer (BH-241). BH-227 and BH-228 changed with them. Tests in `sites/flatwing/js/tasks/bh_register.test.mjs`. The page's words for a rent claim (BH-242, `js/tasks/bh_claim_words.test.mjs`). "Really on offer?" among the offered questions (BH-243, `js/tasks/bh_questions.test.mjs`) |
| integration | BH-319 to BH-324 | A flat whose owner has no agent (ruling I): its view (BH-319), a pasted reply (BH-320), F3 without an agent (BH-321), an owner's agent that does not answer (BH-322), tests in `sites/flatwing/flows/bh_319_no_agent.test.mjs`; the walk of WS-103 (BH-323, `flows/bh_323_no_agent.test.mjs`); step 2 of "Can I register here?" on the page (BH-324) |
| integration | BH-325 to BH-329 | Quân's parts F and G: the short card (BH-325) and where "Only the flat number WS-101 is sent" stays (BH-329), tests in `sites/flatwing/flows/bh_325_card.test.mjs`; the section "Only the owner knows" (BH-326) and "See it" as the last step (BH-327), tests in `flows/bh_326_owner_section.test.mjs`; "Ask the guide something else" on the page (BH-328) |
| integration | BH-350 to BH-379 | The page of part 3, Quân's order of 1 January 2027 (BH-350 to BH-374 are in use): the nine tiles, the same number, the order of the flat page and "What the listing says" (BH-350 to BH-356); waiting for an owner's agent and the folded sheet (BH-357 to BH-362); the copied-listing warning at every flat and the start page (BH-363 to BH-365); the short panels, the scam flat, All flats and the end of the flat page (BH-366 to BH-374). BH-084 and BH-089 changed with them and wait too. The fast tests are in `sites/flatwing/flows/bh_3*.test.mjs`. Only real Chrome shows BH-350, BH-359, BH-362, BH-365 and BH-374: status "browser" |
| plan-reader | BH-300 to BH-309 | item 3 of the order: readPdf gives the floor plan picture of a PDF, with text on the page or without (D-077). Tests in `packages/plan-reader/tests/bh_*.test.mjs` |

A behaviour that only real Chrome can show has the status "browser". Its test is a browser test, and it never stands on the waiting list.
