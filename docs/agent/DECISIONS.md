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
- Status: superseded by D-060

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

## D-013 · 2026-12-25 · The assistant's answer opens as a panel where the tiles open, on the screen where the question was asked: the question is the title, the answer and its source under it, older ones fold under 'Earlier questions'. The start shows nothing of the conversation; a question typed on the start opens All flats with the answer there. A consent card that waits counts as 'Do not send' when the visitor leaves the screen.
- Why: Quân, 25 December 2026: after a question on a flat the chat bubbles stood under the address box of the start; he chose option A of the design round (https://flatwing-spike.pages.dev/ux/)
- Commit: f114042
- Status: active

## D-014 · 2026-12-25 · The three sample flats are listed only while the visitor has no flat of his own. When he adds one they leave the tabs, the ranking and 'Ask all', with one plain line and 'Show the samples' to bring them back. With one flat the list says it is the first flat and offers to add another. Demo steps DS-07 and DS-08 in live-demo.md change with this (Quân's file): DS-08 moves before DS-07, and DS-07 shows the samples stepping aside.
- Why: Quân, 25 December 2026: 'for the sample flats, shouldn't add them into the compare list'; an address-only flat ranked first above the three samples. He chose rule 1 of the design round, to try
- Commit: f114042
- Status: active

## D-015 · 2026-12-25 · On a flat that has only an address, an owner question (pets, really on offer, bedroom side) answers in three parts: no data for this flat, one line that holds in general and is labelled as general and not about this flat, and 'Add the listing text' as the next step. No message to copy is offered until there is a listing. This is the one place where the page says something general about tenancy law; SPEC section 11 otherwise excludes rent-law advice.
- Why: Quân, 25 December 2026: a message to copy makes no sense with only an address; he wants a plain 'no data' and what holds in general, to try first and refine after
- Commit: f114042
- Status: active

## D-016 · 2026-12-25 · A flat is added from a plus pinned at the end of the flat tabs, and from an "Add a flat" row on All flats. Both open the address and listing form inside the sheet: the 3D and the open flat stay, the wait for the register and a refusal are shown in that form. A listing given there is a new flat, or joins the flat that has the same address; "Add the listing text" on a flat stays the way to fill that flat (D-015). The strip keeps scrolling as it does; tabs are not reduced to their number. The start screen stays the front door and is no longer needed to add.
- Why: Quân chose option A of the design round on 2026-12-25 (plus in the tabs, against a search field on top and one box for asking and adding). Adding is seen where flats are counted and nothing is guessed. The page already reads an address or a listing from one function, so only the entry point and the state inside the sheet are new.
- Commit: 705c202
- Status: active

## D-017 · 2026-12-25 · A flat with a hard sign (a red warning) stands below every flat without one, for every wish and for all wishes together. It gets no place number, no praise and no "Go and see it"; its warning is said first, on the page and in what agents get. It stands above a flat that its company does not know. Soft signs and open sign questions still move nothing, and dismissing the last hard sign puts the flat back at its score. Agents get the warning in plain words, never the internal name of a check.
- Why: Quân's plan of 2026-12-25, part A1, after he saw "Karlshorst: Best for sleep" live: the fake offer scored full marks for quiet nights, and the ranking knew only the answer "not ours". This supersedes SPEC line 97 where it sends only that flat last.
- Commit: b5d22f6
- Status: active

## D-018 · 2026-12-25 · When "Quiet nights" is on, a flat whose street the city did not calculate never stands above a flat that has a night figure, and gets no praise for quiet. Its noise is left out of the score, not guessed: the figure it has is only traffic from further away, and the page says that quiet nights could not be compared. The same holds when the road data could not be read.
- Why: Quân's plan of 2026-12-25, part N1: the noise map 2022 covers only part of the streets (59 of 72 sampled addresses had no mapped road within 45 m), and a flat without a figure scored 50 and could win over a loud flat.
- Commit: 57cc39f
- Status: active

## D-019 · 2026-12-25 · Street side and yard side mean the wall at the entrance and the wall opposite, for noise and for sun alike, each with the middle value of its points, not the loudest and the quietest point. Where that is unclear (a free-standing block, a back that is louder than the entrance side, a street in front that is not calculated), the walls are named by compass direction and the visitor chooses his own wall.
- Why: Quân's plan of 2026-12-25, part N2 and its correction: on 6 of 21 houses the wall away from the entrance is louder than the street side, so "street = loudest" was wrong, and noise and sun could mean different walls.
- Commit: 57cc39f
- Status: active

## D-020 · 2026-12-25 · The night figure the page shows first is outside the wall: traffic only, the average from 22:00 to 6:00. Under it stands an estimate for the room with the window closed, tilted and open, from the outside figure minus 28, 16 and 10 dB(A) (the median differences in Locher et al. 2018), labelled as an estimate, with the note that old windows let in more; below 25 dB it says "under 25 dB". The ranking, other sites and the message use only the outside figure.
- Why: Quân's correction of 2026-12-25 to part N3: the visitor compares the figure with what he hears in bed, and ours is outside the wall. The ranking keeps the outside figure so that flats stay comparable.
- Commit: 57cc39f
- Status: active

## D-021 · 2026-12-25 · Sun is worked out for the flat's own floor, on 21 March, 21 June and 21 December, as a range where one side has several walls. Without a floor the page shows the range from the lowest to the highest floor and asks "Which floor?" for every flat, also for an address without a listing; the ground floor (Erdgeschoss) is 0 and "1. OG" is 1. The ranking uses 21 March and no sun figure until the floor is known. Houses are as high as 3.2 m plus 2.8 m for each floor, in the sun and in the 3D.
- Why: Quân's plan of 2026-12-25, part S and its correction: the middle floor was used for every flat, and in tall houses the floor changes the hours by half a day. The height rule is the one he names from the city's noise model; his example hours were worked out with the old 3 m rule and will shift.
- Commit: 57cc39f
- Status: active

## D-022 · 2026-12-25 · The landlord directory is a new data file, sites/flatwing/data/directory.json, that holds only the sites the code already trusted on 25 December (the demo landlord, the answers site, the Ankommen guide) plus our own landlords desk; owners.json is not edited. The consent card is built from our own directory line and the other site's manifest is read only after the visitor's yes.
- Why: The plan asks for one trusted directory file, TEAM.md keeps owners.json for Quân alone, and the kit's spec wants approval before a third-party manifest is fetched; which companies are trusted stays Quân's call, so no new company is added by an agent.
- Commit: d1b7715
- Status: active

## D-023 · 2026-12-25 · Noise bars and map dots take the colour of their wall's side (orange street, blue yard, yellow side walls), not of their loudness; a wall without a calculated figure of its own is pale and has no value
- Why: Loudness is already the bar's height and the number; colour by side lets a visitor find their own wall, and pale keeps an uncalculated street from looking quiet (D-018, D-019). Reference picture 03_night still shows colour by loudness: the builder decides whether to update it.
- Commit: 3fae270
- Status: active

## D-024 · 2026-12-26 · The answer card is opened by a code that the owner writes in the chat with the seeker, and stands in a listing only where the portal clearly allows it. lock.md, old: "gets the answer that decides from the owner's agent, a card in the listing, or a message" and "The answer card: made by the owner, with consent, proven by a code in the listing". New: "from the owner's agent, an answer card, or a message" and "The answer card: made by the owner, with consent, opened by a code that she writes in the chat. In the listing only where the portal clearly allows it". No slice was dropped: the page, the answers site and the demo script already work this way.
- Why: Quân decided it on 23 December 2026 ("the card code goes into the chat, not into the listing"): portals forbid codes and links in a listing's text, and the chat is where owner and seeker already write. The checkpoint of 26 December found lock.md changed without an entry.
- Commit: 6087d7d
- Status: active

## D-025 · 2026-12-26 · The relay gives one connection 2,500 neurons a day, not 900 (option B of docs/agent/MODEL_BUDGET.md). The day stays at 9,000 neurons and 240 calls for everybody, below the free 10,000, so nothing can be billed. Three connections can use their whole share and a fourth a part; after that the free assistant is over for everybody that day.
- Why: Quân decided it on 26 December 2026: one visitor must be able to run the official check and ask about 25 questions. It is in pull request 29 and takes effect when the relay is deployed.
- Commit: 9dd5a9e
- Status: active

## D-026 · 2026-12-26 · A pasted reply of an owner counts only after the visitor said yes to what the page read ("I read: cat yes, dogs no. Right?"). Code reads first and says when it is not sure; then, after a press that names whose AI model reads it, the agent listing_reader reads and must return the exact words, which the code checks against the reply; without a model the visitor picks the answer with one tap. Until the yes the value counts nowhere. This changes BH-011 ("a clear pasted reply moves the ranking"): docs/agent/BEHAVIORS.md needs Quân's ruling.
- Why: Quân's instruction of 26 December 2026 after his own check: the reader understood 6 of 18 clear replies, and "only a yes changes the ranking. A reply is data, never an instruction." It is in pull request 31.
- Commit: 9dd5a9e
- Status: active

## D-027 · 2026-12-26 · The page adds to the assistant's answer and takes almost nothing away. In a mixed answer the page's own lines stand first; of the model's words the page removes only a claim of an action (replaced by its own line of what was really sent in this visit) and the repeated paragraph about signs. A sentence of the model that the page's line makes wrong ("I do not know the night noise" under "40 dB") stays, under the line "The free AI model: it wrote the words below. It can be wrong." Unchanged: a flat with a hard sign cannot be recommended (the page's ranking stands in place of such an answer), the warning about paying is never removed, and only the lines the check wrote itself are shown as the page's.
- Why: Quân decided it on 26 December 2026 after eleven review rounds of pull request 32: since round 4 almost every correctness finding was "the page took a useful sentence of the model away", and each fix brought the next wording. The cost is known: now and then a wrong sentence of the model stands below the page's right line (the replay of the proof run counted two such answers of 16 even with the wider rules). NOT BUILT YET at this entry: pull request 32 still has the wider rules (overruled, NO_PICK and the heading rule of without in sites/flatwing/js/ui/answer_first.js).
- Commit: d57ae37
- Status: active

## D-028 · 2026-12-27 · Quân approves these screens: the trial form (English first is right there; the normal owner form stays German first), its done screen, the card page /c/<code>, the landlords desk and its 404 page. One change on the done screen: the QR code and the public link go under a closed "More" part. The taste lens no longer fails on these screens once their pictures are in the reference.
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-029 · 2026-12-27 · The assistant and consent: at most one consent card for one question of the visitor. After a no ("Don't ask") nothing more is asked for that question and the answer comes from what is known. A fact that is already known is never asked for. Children are not pets. Every question ends with an answer. All of this is enforced in code, not only in the instructions. Found live on 27 December: "I have two kids and a bicycle. Would this place work for us?" gave consent cards for pets and the bedroom side again and again and never an answer.
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-030 · 2026-12-27 · The assistant's answers: the first sentence is the direct answer (yes, no, or "it depends on X"), then at most three reasons with figures, then one next step. The model does not repeat lines the page already added. No tool names, layer names or service addresses and no "the tile says"; sources are named in plain words and the full source stays in the panel. Bars and pubs come from OpenStreetMap, not from the City of Berlin. If a tile shows a fact the answer uses it (topics for Kitas, schools and children, groceries, parks, safety and bikes, in English and German); if nobody knows, the answer says so in one sentence.
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-031 · 2026-12-27 · The flat switcher is a real scroll view. As many flats as fit are shown; a tab that does not fit is partly visible with a soft fade at the edge, never hidden (the old rule "no half tab" is gone). The two arrow buttons go. "All" and "+" stay fixed at the ends. It scrolls by finger, trackpad, wheel and keyboard; the selected flat is highlighted, scrolls into view, and the highlight glides. The strip element and its scroll position are kept between updates. On a change of flat the panel moves softly in the direction of the new tab and the camera flies to the new house; the last tap wins; under reduce motion it switches at once.
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-032 · 2026-12-27 · The tile "Street robbery" becomes "Safety". Its figure is the police's own summed group "Kieztaten" for the latest year against Berlin (data/baked/crime.json); no score is invented. The large text is "Below average", "About average" or "Above average" by written, tested limits; the small text gives the figure ("0.5x Berlin's rate"). The panel keeps its rows, starts with this figure and one sentence on what the group contains, and keeps the note on areas with many visitors. The assistant, address_facts and Lindenhof's address card use the same name and figure. Street robbery stays as a detail row and as the basis of the wish "Safe late at night".
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-033 · 2026-12-27 · "What only the owner knows": the prepared message, "Paste the reply here", the code field and the "make an answer card" line leave all tile panels and the rent panel. A tile panel has one main action: (a) the owner's site has an agent: ask it, with the consent card; (b) the flat has an answer card code: open the card, with the consent card; (c) neither: the sentence "This owner has no agent, so only they can tell you" and small choices to enter the answer as the visitor's own word, and an open question goes to "What to check there". A code and an owner's reply are typed or pasted into the one question box; one reply can answer several open questions; what was read is shown with the words marked and counts nothing before the visitor's yes; an unclear text gets one short question; code reads first and words go to the free model only after the visitor's tap. Under the tiles one line: "Heard from the owner? Paste it below." The assistant writes a message to the owner only when the visitor asks: one natural German message with all open questions, no "1 = ja, 2 = nein", never a link. "Ask all flats": a flat whose owner has no agent says so and keeps the question in its list. This is Quân's ruling on BH-011: a pasted reply counts only after the visitor's yes (D-026 stands).
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: superseded by D-036

## D-034 · 2026-12-27 · The UX round of 27 December: "All flats" shows a map of Berlin with every flat as a pin with name and rank, a hard warning in red, and a tap flies down to the flat. The view switch always shows the real view, and for one flat "City" is called "Area". "All flats" has only the bottom question box, with the ready questions as chips. A flat with a hard warning never suggests writing to that person: where the named company is on our list the action is "Check with <its real name>", otherwise the main action is to leave the flat. The rent panel's first screen is the verdict, the bar and, if needed, "I know the year"; tables, the 10 percent rule and sources are in closed parts and nothing is lost. Start page: the main button is "Go", Paste is a small second action, and "Samples" at the top right goes there. The Kreuzberg headline is one short line with the rest below it; this replaces item 4 of Quân's list of 26 December (the rent excess in the headline). Every panel opens at its title.
- Why: Quân's order of 27 December 2026 for the next round (goal: an honest 18 of 20). Where it contradicts SPEC, BEHAVIORS or an older test, the order wins and they are updated.
- Commit: d24075f
- Status: active

## D-035 · 2026-12-27 · Not to be done: the relay's counts per address are not cleared; the old local branches and the branch protection on GitHub are left alone.
- Why: Quân's order of 27 December 2026.
- Commit: d24075f
- Status: active

## D-036 · 2026-12-27 · "What only the owner knows", smallest version (replaces D-033 where they differ). No prepared message in the interface, and writing, translating or improving messages to owners is out of scope for this round, also through the assistant; the existing write tool stays as it is and is not extended or advertised. A tile whose owner has no agent and no answer card shows only: what the listing says in one line if it says something; one short instruction that fits the question ("Really on offer?": see the flat and meet the owner before you pay anything or send an ID; "Bedroom side": the owner or a floor plan can tell you; "See it": ask the owner for a date); and "Got an answer?" with small choices and in small text "or paste the reply below". A choice counts as the visitor's own word. No German text, no copy button, no second input field, and no separate line "Heard from the owner? Paste it below." On a flat with a hard warning nothing suggests writing to that person: pay nothing and leave this flat, or check with the named company's own site if it is on our list. "Ask all flats": sites with an agent are asked after the visitor's yes; for the others one line says "No agent. Ask the owner yourself" and the question goes to "What to check there". The amber card in "All flats" stays as it is and no new hint of that kind is added. Unused interface code, tests and texts go. SPEC gets a section "Assumptions not tested with users": these are design decisions without user evidence; no A/B test, no tracking and no analytics are built.
- Why: Quân's change of 27 December 2026 to part B3 of his order of the same day: the smallest version. What stands of D-033: one main action per tile panel (the owner's agent, or the answer card, each with the consent card), a code and a pasted reply go into the one question box, and a reply counts only after the visitor's yes.
- Supersedes: D-033
- Commit: b2e17c5
- Status: active

## D-037 · 2026-12-27 · Order of an answer of the assistant (changes the order of D-027, the rest of D-027 stands): a warning about paying or sending an ID stays above everything; then the first sentence is the direct answer (yes, no, or "it depends on X"); then at most three reasons with figures, which are the page's own lines where the page knows the fact; then one next step. The model is given the page's lines for the question and does not repeat them, and code drops a sentence of the model that only repeats one. Code also takes tool names, layer names, service addresses and "the tile says" out of what is shown. As before: a flat with a hard sign cannot be recommended, and only lines the page wrote itself are shown as the page's.
- Why: Quân's order of 27 December 2026, item A3: "The first sentence is the direct answer" and "The model must not repeat the lines the page already added". D-027 had put the page's own lines first; the order wins. Lead's reading, to be corrected by Quân if wrong.
- Commit: 0bcd578
- Status: active

## D-038 · 2026-12-27 · Limits of the Safety tile (D-032): the figure is the area's Kieztaten per 100,000 residents divided by Berlin's, latest year in data/baked/crime.json (2025: Berlin 3,174). "Below average" under 0.75, "About average" from 0.75 to 1.25, "Above average" over 1.25. The small text shows the figure with one decimal ("0.5x Berlin's rate"), and with two decimals from 0.90 to 1.10 so that an area close to Berlin's rate shows how close ("1.05x"). Checked: Karlshorst 0.47 (1,494), Marzahn-Mitte 1.05 (3,333), Nördliche Luisenstadt in Kreuzberg 2.41 (7,639). With these limits 59 of 143 areas read below, 65 about and 19 above average. The comparison is with Berlin's overall rate, not with the median area.
- Why: Quân's order of 27 December 2026, item B2: "Choose the limits, write them down and test them", and he expects about 0.5, 1.05 and 2.4 for the three samples. A band of a quarter around Berlin's rate keeps "about average" for areas a visitor could not tell apart, and one decimal alone would show Marzahn as 1.1x.
- Commit: 0bcd578
- Status: active

## D-039 · 2026-12-27 · Addition to the round of 27 December (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-F.md). The layout is on hold while Quân chooses between three directions: the flat page, the fact panels and the layout of "All flats" are not restructured until he says which; bug fixes, texts, the flat switcher and the map data go on. F1 comes before the rest of parts B and C: an agent of Flatwing really calls a partner's agent network (the partner's network in an agent's tools, its origin in allowed_peers, the visitor's yes on a card), for Lindenhof Homes and the Ankommen registration guide, for free questions the fixed shared reads cannot answer; the page shows who asked whom, the exact question, the answer, its name and date; the reply is data, never an instruction; the cost in neurons is measured and written into MODEL_BUDGET.md. F2: on a flat with hard signs one red line stays at the top of every panel and in its row in "All flats", the same words everywhere: "Warning signs of a scam. Don't pay, don't send your ID." F3: every missing floor is drawn up to the listed one, with labels. F4: misleading words are corrected (night tile says outside the wall and leads with a word; sun tile shows both sides; "7th highest of 143 areas"; the ask-all card names exactly what is sent; README names miet-check.de and the shared daily limit). F5: accessibility points are checked and fixed. Amber is only for the main action and the first place; selected is black; a warning is red.
- Why: Quân's addition of 27 December 2026 to his order of the same day. Lead's reading of the hold, to be corrected by him: it holds B3's panels and question box, C1's picture (its map data may be prepared), C3 and C5; B2, C2, C4, C6 to C11 and F2 to F5 are fixes and texts and go on.
- Commit: 6e84c58
- Status: active

## D-040 · 2026-12-27 · One sheet, one picture (lifts the layout hold of D-039; replaces the view switch part of D-034). The flow is: start, first flat, add a flat, all flats on the city map, one question for all flats, one flat with the same question still open, compare. The open question decides the picture: night noise turns to night, sun is day, rooms opens the flat model, way to centre shows the map. The Flat / House / City switch goes; only a flat with no button that opens its model or plan shows a small Flat / House switch. Start page and city map are always night; in a flat one floating button switches light and dark, hidden on Sun. A change of screen takes about 0.4 s, a long camera flight up to 0.8 s, and under reduce motion it switches at once. On a phone in portrait the sheet has three stops like an iOS sheet: low is a floating capsule 72 px high with the answer of the open question (small picture, one big line, one small line; the round ask button beside it has the same height and clear space to the bottom edge and the safe area), middle is the default and works completely on its own, full is for reading. A visible handle works by drag, tap and keyboard, and the sheet is never closed completely. A scam flat's capsule always says "Don't pay. Don't send your ID.", never a number.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-041 · 2026-12-27 · The row of flats (adds to D-031): "All" is fixed at the left and one labelled button at the right, "+ Add" on phones and "+ Add a flat" where there is room; the second add card and the arrows go. The gap between items is always 8 px and the row scrolls under both fixed ends. The row fades to the background colour with no blur, masked so that it is fully gone exactly at the edge of the neighbour button with no line and no gap, and a side fades only when more is hidden there. The row of questions works the same way and fades at the edge of the sheet.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-042 · 2026-12-27 · Panels: one number, one picture, one sentence, the rest folded. Nothing is deleted: today's full text, tables, law and sources move into closed rows such as "Details and source". With the rows closed a panel shows at most 50 words. Rent check: the verdict, one bar with range and asked rent, one sentence, "I know the year" when the year is missing. Night noise: the outside figure is the biggest thing, one scale with bedroom and street side, a window control (closed, tilted, open) that changes the figure in the room, one Listen button, "traffic only" stays visible, and both figures when the bedroom side is unknown. Monthly cost: a donut of rent, service and heating, each with its amount and "from the listing" or "average", "about" while any part is an average, the rent check as one row below, and no donut without a rent. Safety: "More reported crime than average" (never "More crime"), three neutral bars (all close to home, break-ins, bike theft) with a mark for Berlin, and the note on areas with many visitors; D-032 and D-038 keep their tile words and limits. Way to centre: total time and number of changes, then one leg per line, station names in between folded and reachable by keyboard, map labels "This flat" and "Alexanderplatz, 13 min". Red is only for scam warnings; statistics use a neutral colour; the orange-red noise columns in the 3D scene become the purple of the noise scale.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-043 · 2026-12-27 · The scam flat (replaces the solid red of D-034 and of F2 in D-039): a white card with one red label "Warning signs of a scam", then in big black words "Don't pay. Don't send your ID.", then the reasons. It shows as soon as the flat opens and stays at the top of every panel. In lists it is a normal card with the red label; on the map a white pin with a small red sign. The main button is "Leave this flat"; "Check the company" only when the named company is on our list. Such a flat is never ranked or compared.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-044 · 2026-12-27 · All flats: a city map with every flat; flats in one house share one pin ("2 flats") and one card with the shared facts once and then rent, size, floor, sun and noise side for each. One question box at the bottom with the ready questions as chips. Under the title one line ("Cost, night noise, sun, way. No rent limit. Change") where the visitor picks what matters and may enter a rent limit, which the page passes to rank(); the page never says "you picked" before the visitor chose. Up to 3 flats: side by side, only what differs, and "See X first" with one line for and one against. More than 3: the page suggests with evidence and the visitor decides: (a) "N of your M flats can go", each row with one reason that can be checked (the owner's agent says it is let, over the visitor's own limit, or another flat is better on everything that counts), a tap shows both flats side by side with what speaks for the one that would go, and each row has "Keep"; (b) nothing is set aside until the visitor presses the floating button, then "N set aside" and "Undo", the list stays open and each flat can be brought back alone; (c) still more than 3 and one question can remove a flat: that one question with two buttons of equal weight, "Compare now" always there, and with no useful question left, compare. Fair rules in code with tests: a flat loses only if it loses even in its best case; a missing figure never sets a flat aside ("not enough known"); small differences are "about the same" by limits written down with their reason, and a limit without a reason is not used and is reported to Quân; equal flats share a rank. "Ask which are still free": a consent card names the sites, answers appear flat by flat, and nothing is claimed for owners without an agent. The amber question card becomes step c; with 3 flats or fewer it is one quiet row.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-045 · 2026-12-27 · Start page and the end of the flat page: the start has the input with "Go", "Show me in 30 seconds" right below, three sample flats as buttons, "Try it as the owner", and "More" (own AI key, clear my data, for builders). Below the facts of a flat: "Only the owner knows" as simple rows with "Ask" or the known answer (D-036 stands), the registration guide, then two filled buttons with icons, "Remove this flat" and "Samples"; Remove is not red and offers "Undo". One way to close (the cross), one date style ("22 December 2026"), long names and addresses wrap with German hyphenation and are never cut, map labels stay short and never cover each other, and no text is under 14 px.
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## D-046 · 2026-12-27 · Screen sizes, height first, then shape: under about 600 px of height the question box becomes a round button and the row of questions scrolls with the content but stays reachable, with at least 290 px of reading space at 844 x 390 and 640 x 400. Wider than high: sheet left, picture right; higher than wide: picture on top, sheet below. Checked at 1280x800, 390x844, 320x568, 844x390, 640x400, 1180x820 and 820x1180, with no sideways scrolling. SPEC's "Assumptions not tested with users" gains the three sheet stops, the 600 px limit, comparing at most 3 flats, three safety rows and the "about the same" limits. main moves only with Quân's yes (D-035 stands).
- Why: Quân's order of 27 December 2026, evening (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-LAYOUT.md): the layout is decided and the hold of D-039 is lifted. Where it contradicts SPEC, BEHAVIORS, the reference pictures or an older test, the order wins.
- Commit: 6e84c58
- Status: active

## A-001 · 2026-12-27 · Rulings of the lead during the round of 27 December, made where the orders left a point open or a rule failed its checks; each is Quân's to overrule. (1) Consent gate of the assistant (D-029): structural, with no word lists: one card for one question, none after a no, a known fact is never asked for through the assistant, and a card for a fact is refused when the question has topics and none is the fact's topic. (2) An answer without a model (narrows D-037): the page works out no yes or no from a question's words; it says the model gave no answer, shows at most three of its own lines and one next step. (3) The picture on a change of flat (D-031): a camera move between two flats of one house; between houses the old picture stays as a still and cross-fades into the new one in 0.4 s; never an empty or plain frame. (4) What may leave for a partner's agent (F1): a request is held when it has a run of three or more digits that is not part of the open flat's own reference or address, an "@", a character that cannot be seen, or the name, street or reference of another flat; after a held request no further partner call in that turn. (5) Reply reader (D-036): read_many returns what it read, what it did not read, the signature lines, and a flag sure; an unknown sentence never deletes an answer and never passes as harmless; only a recognised withdrawal drops one; the visitor's yes decides. (6) Fair rules (D-044): the crime limits (30, 18 and 32 percent, the median change of an area's rate against the earlier year) apply on the smaller of two rates; way 1 minute, sun 0.2 h; no limit for night noise (the 5 dB classes could not be confirmed from the source), monthly cost, Kitas, school and shop distance; a side that only the listing claims can still be the one question. (7) Layout plan: the nine tiles become one row of questions; a flat opens on Cost unless a question is open; 0.4 s applies to the first flight too, up to 0.8 s; the 50 words count everything a panel shows with rows closed but not the scam card or the rows of flats and questions. (8) A floor sign alone (no hard sign) is drawn neutral grey in the 3D scene. (9) The nearest shop of a sample is the nearest of the list its tile is drawn from (Kreuzberg 151 m, Marzahn 195 m). (10) The city map's ground is drawn from the OpenStreetMap points in the repository with one centre mark; a real outline of Berlin needs a download that Quân must approve.
- Why: Recorded so that the rulings do not live only in pull request texts. Details and the checks that led to each: .claude/worktrees/_preview-keep/round2/RULINGS.md and the review rounds on pull requests 40 to 45.
- Revisit when: not recorded
- Commit: 0cf5563
- Status: active

## D-047 · 2026-12-27 · The pill "Samples" at the top right of the page is removed everywhere. What it said becomes a tooltip on the "sample" label of each sample building button: on hover of the label and on keyboard focus of the button, tied to the button for screen readers, with the same words reachable on touch as one quiet line by the sample buttons. The button "Samples" at the end of a flat's page (D-045) stays.
- Why: Quân, 27 December 2026, 23:17, looking at the switcher preview: "I think remove this sample button. show the tooltip when hover on an sample building button instead make more sense", then "or when hover on that button sample label". The touch line is the lead's addition, since a tooltip does not exist on touch.
- Commit: 0cf5563
- Status: active

## D-048 · 2026-12-28 · Floor plan, reading the sheet: the visitor gives one picture and the page reads it by itself, on the device, with no AI model ("The picture stays on this device" stays true). The text is read by OCR in the browser (for example tesseract.js with German data), every file hosted by us with no CDN, loaded only after a file is chosen and run in a worker; the content security policy gains only 'wasm-unsafe-eval' in script-src, never 'unsafe-eval'; the licences are checked and named; without OCR the plan still works without the printed facts. The flat is found first as the group of thick connected walls; logo, table, small map and scale bar are not rooms. Sheets are read by words and strokes, never by position. A weak cell is read again, cut out and enlarged. A floor or size that fails a plain check is shown as not read, never as a fact: not read is acceptable, wrong is not. Two room names in one found room mean a thin wall was missed: look again, and if none is found show one room with both names; no wall is invented. Scale: the bar first, then the listed size; balcony and terrace count a quarter in the Wohnfläche, at most half (WoFlV § 4).
- Why: Quân's order of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN.md): he tried a real address with a real sheet and did not understand how to get to the 3D flat. It adds to the layout order and changes nothing else in it; where it contradicts SPEC, BEHAVIORS or an older test, it wins.
- Commit: 7fdafca
- Status: active

## D-049 · 2026-12-28 · Floor plan, the place in the house: three levels, and the page always says which one it is on. (a) Floor unknown: the whole house glows and the model of the flat opens on its own. (b) Floor known, place not sure: that floor is lit, one place is marked "Estimate", and sun and noise are ranges over all possible places. (c) Place known, read from the sheet for sure or set by the visitor ("You placed it here"): single figures. A small map on the sheet gives the place along the house; the outline from the city data gives the direction, so the compass only decides between the possible ends and sides, and a compass that does not fit the outline was misread. When north is not sure the page does not ask and does not block: it keeps level b and shows the range. Printed facts and the visitor's own words never overwrite each other silently: where they differ the page asks once. This replaces placing the flat near the middle of the house without a word (standIn, onFloor in js/world/houses.js).
- Why: Quân's order of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN.md): he tried a real address with a real sheet and did not understand how to get to the 3D flat. It adds to the layout order and changes nothing else in it; where it contradicts SPEC, BEHAVIORS or an older test, it wins.
- Commit: 7fdafca
- Status: active

## D-050 · 2026-12-28 · A listing as PDF is a quiet extra of the one input: the file picker accepts it and the help text names it; nobody is told they need one or sent to a listing site. The text layer is read on the device (for example pdf.js, hosted by us, loaded only when needed); a page without text is drawn as a picture and read as a sheet. The positions of the words join a label with its own value; "in Nebenkosten enthalten" means heating is included, not a figure; garage or parking rent is its own cost, never heating. Only the facts of this flat are taken: other flats, adverts and the name of the logged-in person are never shown, stored or sent, and the text of a PDF never goes to a model. For a year built of 2014 or later the rent check shows the first-use exception (§ 556f BGB) in the verdict, as "probably does not apply".
- Why: Quân's order of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN.md): he tried a real address with a real sheet and did not understand how to get to the 3D flat. It adds to the layout order and changes nothing else in it; where it contradicts SPEC, BEHAVIORS or an older test, it wins.
- Commit: 7fdafca
- Status: active

## D-051 · 2026-12-28 · Floor plan, the flow on the page: the one input on the start page and behind "+ Add" takes an address, listing text, a picture or a PDF, with a picture button inside the input beside "Go", and drop and paste of a picture. Reading starts at once, with no "What is in the picture?" and no "Read the plan": the picture with frames around what was found, a short list that fills up, one "Stop" button. A photo of paper has its corners found by code; the four corners are asked for only when that fails. Then "Found your flat": the house on top with the flat marked, one row per fact with the cut-out of the sheet it was read from, a tick on sure facts, a neutral grey "Estimate" for a place that is not sure with the line "Sun and noise show a range until you set the place.", a tap on a row changes it, and amber only for "Walk in". A tap on "Estimate" opens "Where on the 4th floor?" (tap the house or a slider with keyboard, then "It is here" or "I do not know"). Flat not found: "Draw a frame around the flat" with four handles, then "Read this part" or "Another picture"; never a wrong result without a word. A flat without a plan has one row in Rooms: "Add a floor plan to walk in". Quân's sheet, listing, address and name are never committed; test sheets are drawn by us. The picture and the PDF are not stored. Lane plan-read (reading, place, PDF) runs beside the layout lanes; lane plan-page starts after the lanes near and start and before words and proof.
- Why: Quân's order of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN.md): he tried a real address with a real sheet and did not understand how to get to the 3D flat. It adds to the layout order and changes nothing else in it; where it contradicts SPEC, BEHAVIORS or an older test, it wins.
- Commit: 7fdafca
- Status: active

## D-052 · 2026-12-28 · Coloured floor plans (joins lane plan-read): walls are found by their own even colour and thickness, starting from the outer shell, with no hard-coded colour; loose thin strokes that touch no wall are furniture and are dropped. The text is read from a mask of near-black ink, enlarged, and once more turned by 90 degrees for upright numbers. Printed dimensions are a scale; the order of trust is the scale bar, then printed dimensions that agree with each other, then the listed size. A wide glass door to a balcony is an opening, not a missing wall, and the balcony is not a room. The tests gain two coloured, furnished plans drawn by us, one without room names.
- Why: Quân's addition of 28 December 2026 to the floor plan order (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN-add.md). Same limits, same done means.
- Commit: 7fdafca
- Status: active

## D-053 · 2026-12-28 · Sample furniture (a new lane after plan-page): every flat with a plan gets simple furniture in the style of the sample flats, from the existing things list in js/world/flat.js and simple shapes of our own, with no model and no download. Rules in pure code: back against a wall, free floor in front, doors and the way to them clear, nothing tall before a window, nothing overlaps; a piece that does not fit is replaced by a smaller one or left out. Room type: the printed name first; without a name a guess from size, windows, doors and position, marked with a question mark ("Bedroom?"), and a tap changes the type and the furniture follows; two rooms about equally likely stay a guess. A guessed bedroom never decides a figure: night noise and sun show a range until the name is printed or the visitor chose the room. The model always shows "Sample furniture" and one button that hides it. Furniture has real sizes and a tap on a piece shows its size ("Bed, 1.80 x 2.00 m"); the page never says that something fits, since the measured rooms can be off by several percent. Not in this round, and written into SPEC as a later idea with the reason that it needs exact measurements: the visitor's own furniture, moving pieces by hand, a "does it fit" check.
- Why: Quân's addition of 28 December 2026 to the floor plan order (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PLAN-add.md). Same limits, same done means.
- Commit: 7fdafca
- Status: active

## D-054 · 2026-12-28 · One set of components, styles/parts.css, built with the lane folds, before the panel lanes, plan-page and the furniture lane, which then use only these parts; it changes the look only, no text, figure, source or behaviour. Space: 4, 8, 12, 16, 24 px; 12 px between two blocks in a panel, 8 px between a label and its control, and two controls that are not one group never touch (at least 8 px). Radius: panel 26, card in a panel 20, field and segmented control 16, small label 10, button and capsule half of their height; the sheet keeps its own; an element inside another has the outer radius minus the padding. Text field: 48 px high, radius 16, 17 px text, one look for text, number and select; a number is right-aligned with its unit; a field has a thin line around it and a button only the fill. Segmented control: 44 px to press, selected is black. Buttons, four kinds only: main (amber, one per screen), normal (black), quiet (grey fill), icon only; an action is never blue text, which is only for a link that opens a page or a source, so "Undo", "Your flats", "Start over", "Show" and "Hide" become quiet buttons. Closed row: one arrow, one height, at least 48 px. Fact row (for "Found your flat" and "Only the owner knows"): small picture or icon, one bold line, one small line, and at the right a tick, a grey label or an arrow. The plan step takes its values from the same variables, with defaults so that packages/plan-reader still works alone. Checks: a browser test opens every panel in every state at 390x844, 320x568 and 1280x800 and fails on two ungrouped controls closer than 8 px, an overlap, less than 44 px to press, or a panel that closes with something other than the cross; a plain check fails on a border-radius or control height outside the list unless a comment gives the reason; contrast at least 4.5 to 1 for text and 3 to 1 for a field's edge. Fixed at once, as its own small pull request: the floor plan panel's blocks get one gap from their container, its close is the cross of the other panels, one drawing of the cross is kept, and Escape closes the open panel with the focus back on the button that opened it.
- Why: Quân's follow-up of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-PARTS.md): page.css and plan_step.css hold 32 different border-radius values and at least three kinds of text field.
- Commit: 7fdafca
- Status: active

## D-055 · 2026-12-28 · The 3D scene, a smooth switch: the flat is merged into one InstancedMesh per material for walls and one per material for furniture (two groups, since each scales on its own), then floors and openings, with a goal of at most 40 draw calls a frame including shadows (measured before: about 209 on the Marzahn sample, flat to building). The shadow map is not drawn in every frame of a flight: at its start and its end, and in between only if a check of the pictures shows a visible jump; the sun slider stays live. The frame budget of steps.js stays (8 ms before the first picture, 4 ms beside a moving one) and nothing new builds, parses or uploads outside of it. No worker for now; one comes only if a piece that cannot be sliced takes more than 8 ms on a processor four times slower, and then it only fetches, parses, simplifies and triangulates and hands over typed arrays; drawing stays on the main thread, no OffscreenCanvas. When frames get slow the page gives up, in this order and never back and forth until the next flat: trees, then streets, then the pixel ratio from 2 to 1.5 during a flight only; never the building, the flat or an answer. Reduced motion is unchanged: no flight. Two bugs are fixed first as their own small pull request: the floor around the flat (pad in world/city.js) no longer writes depth, and the flat's walls and furniture cast a shadow only while the flat is open far enough (s.flat above 0.6). Texts say "building", not "house", where they mean the building the flat is in.
- Why: Quân's order of 28 December 2026, afternoon (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-SCENE.md). It adds to the earlier orders and stops nothing that is running.
- Commit: b87dcde
- Status: active

## D-056 · 2026-12-28 · Real streets and trees in the 3D scene, from Berlin's open data on the server the page already asks (gdi.berlin.de, licence dl-de/zero-2-0, named in "Details and source"): streets from the WFS strassenbefahrung (carriageway, pavement, cycle path, parking, green, pavement crossing, public square, tram track; geometry only, within 200 m; the survey is of 2014 and 2015 and the page says so), trees from the WFS baumbestand with height and crown where given. Whether the page itself may read them (CORS) is checked first. On the screen the building comes first, then the neighbours, then streets, then trees; they come in softly and never hold up the first picture or an answer; if the source is silent the ground stays plain and nothing is said. Streets are simplified to 10 cm, one flat mesh per colour just above the ground, no shadow cast, no textures, calm colours, no cars, no markings. Trees are very simple shapes in a pale green, one InstancedMesh for crowns and one for trunks, at most 30 triangles a tree, and none stands in front of the flat's building or inside a house. By night the same shapes take night colours so that windows and noise columns stay the brightest things, and they fade in "Way to centre" and "Safety". The data is cached with kept.js for 30 days, and the three samples have theirs baked into the repository. MOST_TRIANGLES (65,000) and MOST_CALLS count streets and trees too: fewer trees, not a higher limit, and no higher limit without a measurement on a phone. Not to be done: Google 3D tiles, aerial photos, the height of the ground. SPEC gets a short section "Another city" (what is Berlin only today and what a new city needs), with the height of the ground as its own point. If time gets short, this part waits first.
- Why: Quân's order of 28 December 2026, afternoon (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-SCENE.md). It adds to the earlier orders and stops nothing that is running.
- Commit: b87dcde
- Status: active

## D-057 · 2026-12-28 · Sample furniture is optional and comes last, after streets and trees; nothing waits for it, and if it is not good or not smooth it is left out and said so. This replaces the furniture part of D-053. A room is furnished only when its type is sure: its name is printed on the plan and was read clearly, or the visitor chose it; size, windows and doors are never enough (the guess got 4 of 7 rooms wrong on the Kreuzberg sample with the names hidden). It is decided room by room: a sure room is furnished, any other stays empty, with no guessed furniture and no "Bedroom?" label. An unnamed room keeps its number; a tap on it offers the types (bedroom, living room, kitchen, bath, other) and then the furniture appears; the page never asks for this on its own and never blocks "Walk in". One switch "Furniture" sits on the model, on by default, remembered on this device with the flat, hidden when no room is furnished; while furniture shows the model says "Sample furniture"; the three sample flats follow the same rule. The furniture never changes a figure: night noise and sun follow the bedroom only when its name is printed or the visitor chose it, else they stay a range. Kept from before: rules in plain code, no model, simple shapes of our own, back against a wall, doors and the way to them clear, nothing overlaps, a piece that does not fit is left out, real sizes shown on a tap ("Bed, 1.80 x 2.00 m"), never "it fits". It comes only after the merged meshes and adds at most one draw call per material.
- Why: Quân's order of 28 December 2026, afternoon (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-SCENE.md). It adds to the earlier orders and stops nothing that is running.
- Commit: b87dcde
- Status: active

## D-058 · 2026-12-28 · The flight between two buildings comes back, shorter: one movement of about 1.2 s with never an empty frame, in three steps. Leave (about 0 to 0.3 s): the camera pulls away from the old building towards the new one, no haze. Change (about 0.3 to 0.6 s): the old picture dissolves into the new one while both move; the new camera is already high above the new building and coming down; if only one picture can be drawn live, the old one may be the still, but the new one moves from the first moment. Land (to about 1.2 s): the camera comes down and slows softly, and the name appears at the end. This overrules ruling A-001 (3), replaces the cross-fade between flats in different buildings, and is the one exception to the 0.8 s limit of the layout order. When the new building is not ready, step 1 finishes, the old picture stays and moves on very slowly, and step 2 starts when the building stands: never haze, never a frozen picture without movement; after the patience time of today the flat map takes over. The last tap wins, a new tap starts from what is on the screen, nothing queues. Two flats in one building: a short flight inside the scene, as today. The open question stays open (with "Night noise" open it is a flight at night without a flash of daylight). The panel shows the new flat at once. Reduced motion: switch at once. The first flight from the start page and the flight down from the city map stay as they are. It follows the merged meshes of D-055; on a slow device the cross-fade is used instead. The preview offers 0.8, 1.2 and 1.6 s behind an address parameter; 1.2 s is the default.
- Why: Quân's order of 28 December 2026 (verbatim in .claude/worktrees/_preview-keep/round2/ORDER-FLIGHT.md): he likes the flight because it shows that you go to another place; the old one took 3 s with about 0.7 s of empty haze, and the cross-fade took the movement away.
- Commit: b87dcde
- Status: active

## D-059 · 2026-12-29 · Headless Chrome is closed after every run: an agent that starts headless Chrome for a test, a probe or pictures ends it when the run is over, checks with ps, and says so in its reply; every brief for such an agent carries the rule (AGENTS.md, standard S-01); the lead checks after each agent ends and ends leftovers by process id, never the builder's own Chrome.
- Why: Quân, 29 December 2026, 13:08: "make sure for any runs on chrome, terminate it when finished", and 14:45: "the chrome rule should be stated in the project workflow".
- Commit: 9407d33
- Status: active

## A-002 · 2026-12-29 · "A drawing is read within 2 seconds" (BH-006) holds for a clean plan picture only; a full sheet may take longer (measured up to 4.5 s), is read off the main thread with a visible state, and a test counts the readings instead of the time.
- Why: Lead's ruling of 28 December 2026, 21:37, on pull request 62: the finder reads a full sheet two to four times. Quân may overrule it.
- Revisit when: the plan page measures a full sheet on a slow phone (part 6 of the floor plan order)
- Commit: 9407d33
- Status: active

## D-060 · 2026-12-30 · Nine lanes replace the seven of D-003: read, check, owner, tasks, world, plan-reader, measure, integration, lead. Every file under sites/ and packages/ has exactly one owner. merge.max_diff_lines is 600 and six agents run at once. review.fixer_rounds stays 1.
- Why: Quân's order of 30 December 2026 (make the repository fast to work in) and his correction of the same evening
- Supersedes: D-003
- Affected lanes: read,check,owner,tasks,world,plan-reader,measure,integration,lead
- Commit: 00b17a97
- Status: active

## D-061 · 2026-12-31 · The description of the one flat in a listing, also from a PDF, may go to the free model so that an agent can read it. This replaces one rule of D-050, "the text of a PDF never goes to a model"; the rest of D-050 stands. Before anything is sent, code removes names, email addresses, phone numbers, other flats and adverts. One line under the drop area says that an AI model reads the text. If that cleaning fails, nothing is sent and the page's own reader does the work.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 1 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md). He calls it the last rule of D-050. The last sentence of D-050 is the rule about the year built, so the replaced sentence is quoted here.
- Affected lanes: read,integration
- Commit: c75ab654
- Status: active

## D-062 · 2026-12-31 · The start page becomes one drop area for saved listings (PDF, link, text or address). "Show me in 30 seconds" goes, the three samples become one button, the rest moves into More. The design is approved and is built as item 4 of the order of 31 December 2026 says. This replaces the start page of D-045 (the input with "Go", "Show me in 30 seconds", three sample flats as buttons, "Try it as the owner" on the start page); the sample buttons of D-047 go with it.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 2, and item 4 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: integration
- Commit: c75ab654
- Status: active

## D-063 · 2026-12-31 · After a flat's listing has been read, the page waits for the visitor to press "See this flat". It never jumps there by itself. This replaces "a pasted listing opens its flat at once" in BH-004.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 3 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: integration
- Commit: c75ab654
- Status: active

## D-064 · 2026-12-31 · The questions offered on a flat follow its listing: at most three, each with one short line that says why it is there. A question the listing already answers is not offered.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 4 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: tasks,integration
- Commit: c75ab654
- Status: active

## D-065 · 2026-12-31 · The viewing window of the sample owner Lindenhof takes Flatwing's look. It is built later, in lane owner (lane C of the order). Its address line and the sentence that Flatwing does not see what is typed there stay.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 5 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: owner
- Commit: c75ab654
- Status: active

## D-066 · 2026-12-31 · Flatwing never asks for or stores the visitor's name or contact. They are typed only in the owner's own window when a viewing is booked. Booking a viewing stays the last step, and the model never sees name and contact.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 6 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md), and his answer 1 of the same day (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md).
- Affected lanes: read,owner,tasks,integration
- Commit: c75ab654
- Status: active

## D-067 · 2026-12-31 · The pull request that lists Flatwing in the organisers' directory waits until the six functions run on the public address, check_partner.mjs passes and Quân has said yes. It is prepared and not opened.
- Why: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 7 (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: lead
- Commit: c75ab654
- Status: active

## D-068 · 2026-12-31 · The six functions F1 to F6 (Read the listing, Ask the owner, Clear this up, Too early to ask, Can I register here?, Is this rent normal?) are defined in docs/agent/FUNCTIONS.md, in Quân's words. In all of them the model reads and words, and code compares and decides. Every claim keeps its source, and "not known" is a valid answer. "Lanes A to F" in the order means read, check, owner, tasks, world, measure. Lane measure writes the 100 listings and questions with expected answers from the contract, not from the code. Lane integration connects everything to the page.
- Why: Quân's answer 1 of 31 December 2026 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md): the six functions were missing from his order, and he asked to write them into docs/agent so that no later session has to ask.
- Affected lanes: read,check,owner,tasks,world,measure,integration
- Commit: c75ab654
- Status: active

## D-069 · 2026-12-31 · The three-stage table of what an owner may ask for comes only from two files of January 2026 on datenschutzkonferenz-online.de/media/oh/: OH_Einholung_von_Selbstauskuenften_Mietinteressenten_V2.pdf (Version 2.0) and OH_Einholung_von_Selbstauskuenften_Mietinteressenten_V2_Anhang.pdf (its annex). Never the 2024 version and never a third site. Each row of the table names its file and page. Smoking is "not covered", never "not allowed". An ID copy is excluded at the viewing, and no stage is named for it unless the PDF names one. The page says that this is guidance by the data protection authorities, not legal advice. Code decides, never the model.
- Why: Quân's order of 31 December 2026, item 2, and his answer 2 of the same day (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md). His own reading of the three stages is a cross-check only: the PDF wins, and he is told where they differ.
- Affected lanes: tasks
- Commit: c75ab654
- Status: active

## D-070 · 2026-12-31 · 'wasm-unsafe-eval' stands only on the OCR worker's own response. The page's own script-src line stays as it is. This makes D-048 exact, which said that the content security policy gains 'wasm-unsafe-eval' in script-src. Real Chrome proves that the OCR runs with it.
- Why: Quân's answer 3 of 31 December 2026 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md): worker only, as the plan-host branch does. Item 3 of his order had named the page's script-src.
- Affected lanes: integration,plan-reader
- Commit: c75ab654
- Status: active

## D-071 · 2026-12-31 · The picture path (a picture or a photo read by OCR) stays unpublished, and the page does not offer it, until libtiff's licence file is added as libtiff.txt with its row in SOURCES.md. Quân saves the file by hand, because gitlab.com does not let tools fetch it, and no other route to it is tried. Its text is compared with LICENSE.md of github.com/libsdl-org/libtiff and he is told any difference. The PDF-with-text path does not wait for this.
- Why: Quân's answer 4 of 31 December 2026 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md).
- Affected lanes: integration,plan-reader,lead
- Commit: c75ab654
- Status: active

## D-072 · 2026-12-31 · A link per flat: ?flat=WS-101 on Lindenhof's page, built in lane owner. No street anywhere: not in the directory line, which describes a site and not a flat, and not in Lindenhof's data. The flat is invented and must not get a real street. The link gives the reference, Lindenhof confirms it, and Flatwing opens its existing sample WS-101. An unknown reference gives "Lindenhof does not know this flat", with no building shown.
- Why: Quân's answer 5 of 31 December 2026 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md).
- Affected lanes: owner,read,integration
- Commit: c75ab654
- Status: active

## D-073 · 2026-12-31 · In More there is one action, "Clear my data on this device". It is the "Forget everything on this device" of BH-064 under the new name, with its confirmation, and it removes the AI key too. No Undo. "Start over" leaves the start page with its two paragraphs. It stays as a small link at the end of All flats, with its Undo, and does not touch the key. This corrects "clear my data on this device (with Undo)" in item 4 of the order.
- Why: Quân's answer 6 of 31 December 2026 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md): a button with this name must not keep the AI key.
- Affected lanes: integration
- Commit: c75ab654
- Status: active

## D-074 · 2026-12-31 · "Try three samples" puts the three sample listings into the box as rows, and the rows open the three existing sample flats. F1 reads their own listing texts (TEXTS in js/ui/samples.js) live, not a recording. They stay marked as invented samples. If the free amount is used up, the page says so and shows only the code's checks.
- Why: Quân's order of 31 December 2026, item 4, and his answer 7 of the same day (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-1.md).
- Affected lanes: read,integration
- Commit: c75ab654
- Status: active

## D-075 · 2026-12-31 · The prepared message to an owner with its copy button goes (js/ui/dom.js, views/ladder.js, views/all.js), and the assistant's write_message tool goes too (agents/site-actions.js, agents/rent-actions.js). This replaces one part of D-036, "the existing write tool stays as it is"; the rest of D-036 stands. js/reply_reader.js keeps the wording of a question that it takes from js/message.js. An open question goes to a short list "Check at the viewing" on that flat, with no text to send.
- Why: Quân's order of 31 December 2026, item 4, "Also goes" (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: tasks,integration
- Commit: c75ab654
- Status: active

## D-076 · 2026-12-31 · Real streets and trees (D-056) and sample furniture (D-053, D-057) pause until 6 January 2027. Nothing of them is built before that day.
- Why: Quân's order of 31 December 2026, item 1: "Pause until 6 January: real streets and trees, sample furniture" (verbatim in .claude/worktrees/_preview-keep/phase/ORDER-PHASE.md).
- Affected lanes: world,plan-reader
- Commit: c75ab654
- Status: superseded by D-102

## D-077 · 2026-12-31 · A floor plan in a PDF is covered whether its page has text or not. Quân: "we should cover this case, the plan can have or have no text." readPdf gives the picture of every page of a PDF that holds a drawing (a floor plan), with text on that page or without; a page with text only gives no picture (BH-300; lane plan-reader has BH-300 to BH-309). The row of a normal listing PDF can say "Address and floor plan found". The picture goes to today's step in Rooms, already filled in. That step reads walls and needs no OCR, so it does not wait for libtiff's licence file (D-071): only reading printed words from a picture waits.
- Why: Quân's word of 31 December 2026, about 03:20 Berlin, after a side agent's note that readPdf gives a floor plan picture only for pages without text (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-2.md).
- Affected lanes: plan-reader,integration
- Commit: fa4bb15e
- Status: active

## D-078 · 2026-12-31 · The old flight comes back, only faster. Between two buildings: the path of main's flightThere (leave 250 m towards the next building, arrive from 310 m away, at least 430 m camera distance in between, pitch 0.42, so that the city passes below) in 2.2 s instead of 3.0 s; flight= in the address offers 1.8, 2.2 and 2.6. Haze may hide the change of building, but the picture is empty for 0.2 s at most (it was about 0.7 s). The first flight from the start page gets its old movement back, about 4 s, in place of the cross-fade of at most 0.8 s; a tap makes it faster; the listing is read during this flight. Kept: the sheet shows the new flat at once, the last tap wins, night stays night, reduced motion switches at once, a slow device cross-fades, a building that is not ready never leaves an empty or frozen picture, flats in one building keep their short flight, and frames are not slower than before. The numbers D-061 to D-077 belong to the contract pull request 84.
- Why: Quân, 31 December 2026, after trying dev on his iPhone: "the flight between two houses is wrong: it moves a little and then switches to the next house." and "I want the old flight back, only faster. This replaces the movement of D-058." (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, part 1)
- Supersedes: the movement of D-058 (its other rules stay) and, for these two flights, the 0.8 s limit of D-040
- Affected lanes: world,integration
- Status: active

## D-079 · 2026-12-31 · F4 works without the model. The page's own reader knows a word list, and code sets the lines of F4 and "not praised" from it: Ausweiskopie, Personalausweis in Kopie, ID copy, Kopie des Personalausweises and Ausweis vorab stand for a copy of the ID; Selbstauskunft for a self-disclosure form; SCHUFA for a credit report; Gehaltsnachweis for a proof of income. Letter case does not matter, an entry may stand inside a longer word, and in the two entries of three words the middle word is free. The list runs in every call, also beside a model, and when MODEL_READS is false or the cleaning failed it runs alone and nothing is sent. A model of F4 gets only the cleaned text (BH-234, BH-313, BH-226).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, the five open points, point 1 and point 3, with his five added words (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,integration
- Commit: b6881498
- Status: active

## D-080 · 2026-12-31 · F5: Ankommen's time limit starts at the visitor's yes on the second consent card, not when F5 starts. canRegister takes the yes as beforeGuide and counts waitMs from the call of askGuide (BH-228, BH-287, BH-314).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, the five open points, point 2 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,integration
- Commit: b6881498
- Status: active

## D-081 · 2026-12-31 · The visitor's reply to an owner's question back has a call of its own, replyOwner in js/ui/ask_owner.js. The reply is cleaned like the question and waits for a yes on a consent card of its own, which shows the flat's reference, the question it answers and the cleaned reply (BH-284, BH-311). Markup tests are named for the register's source title and URL, GUTHMANN's reason and source, F4's quotes and the why of an offered question (BH-287, BH-288, BH-286, BH-283).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, the five open points, points 4 and 5 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: integration,owner
- Commit: b6881498
- Status: active

## D-082 · 2026-12-31 · Every function F1 to F6 must be visible on the three samples. Two invented lines are added to the sample texts, marked as invented as before: WS-102 also asks "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises." (shows F4), and WS-101 says "Baujahr: 1925" while the city's map says before 1900 and Lindenhof says 1895 (shows F3 with both statements, and the data fits the owner). One behaviour holds the table sample x function, worked out by the real rules with stand-ins for the models only (BH-316).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, A (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: read,check,owner,tasks,integration
- Commit: b6881498
- Status: active

## D-083 · 2026-12-31 · The rent check keeps using the city's figure, never the listing's year, while the two differ: the range rests on the years of the city's block alone, the page says "So the range uses the city's years.", and the button to ask the owner for the year stays. This replaces "the range is for both" of the contract "Rent check". A listing's year that the block has counts as before, and a person's answer goes before both. F6 takes this rent check as it is (BH-330, BH-318, BH-230).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, A (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: check,integration,tasks
- Commit: b6881498
- Status: active

## D-084 · 2026-12-31 · A question about the heating goes onward: Lindenhof asks Spree Heat with the building code alone, and the answer carries "onward" as a statement of F3 does. Its yes or no comes from Spree Heat's answer, never from the model. "Heating works?" on a flat whose owner has an agent is a question to the owner and no longer "by message" (BH-212, BH-317).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, A (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: owner,integration
- Commit: b6881498
- Status: active

## D-085 · 2026-12-31 · A rent claim gets no "Clear this up" and has no evidence: the listing states its own rent, so there is nothing to contradict. F6 is the place for it (BH-187, BH-285).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, B (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: check,integration
- Commit: b6881498
- Status: active

## D-086 · 2026-12-31 · The page must not promise more than the code does. The line on the start page is exactly "An AI model reads the text of the listing. Contact details are taken out first." The cleaning also removes a name after Herr, Frau, Familie, Mr, Mrs or Ms inside a sentence. This makes D-061 exact, which said that code removes names: code removes the names it can find, and the line speaks of contact details only (BH-264, BH-171).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, C, and his yes to choice 7 with that change (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: read,integration
- Commit: b6881498
- Status: active

## D-087 · 2026-12-31 · "Too early" only where a later stage allows the thing. A row of the stage table has one of four classes: allowed from a stage on, with its condition; not allowed (the guidance calls it "unzulässig"); the copy of the ID, which is not allowed at a viewing and for which the guidance names no later stage; not covered. The page says exactly "The guidance does not allow this." and "Not allowed at a viewing. The guidance names no later stage for it.", and never "at no stage". mayAsk answers allowed, not yet, not allowed, not at viewing or not covered. A claim that asks for a thing gets "too early" only for "not yet", and a fifth result, "not allowed", for the other two. The things are keys in snake_case, one for each thing of his reading E; the rows are written by the builder of the table. This makes D-069 exact (BH-220, BH-223, BH-224, BH-185, BH-180, BH-286).
- Why: Quân's rulings of 31 December 2026 on pull request 84, part 2, D and E, and his answers to choices 6 and 10 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,check,integration
- Commit: b6881498
- Status: active

## D-088 · 2026-12-31 · A plan drawn as lines in a PDF is not read in this phase: the reader never draws a page of a file it does not trust. The row then says exactly "Address found. No floor plan picture found. A plan drawn as lines cannot be read: add a screenshot of the plan." (BH-267, BH-300).
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices, 3 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: plan-reader,integration
- Commit: b6881498
- Status: active

## D-089 · 2026-12-31 · Which picture of a PDF is the floor plan: the first picture in which the Rooms reader finds walls. If none or more than one fits, the row shows the pictures and asks. The row says "floor plan found" only after walls were found. The reader looks through at least 12 pictures of a file, one at a time, within the size and time limits; 12 stands until the lead sets the measured number (BH-250, BH-267, BH-256, BH-300).
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices, 4 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: plan-reader,integration
- Commit: b6881498
- Status: superseded by D-111

## D-090 · 2026-12-31 · A tap on the flight to the building makes it faster, and a tap between claims stops the camera (BH-193). The flight itself and its length are decided in D-078 and change in the flight's own pull request, so BH-002 keeps its words here.
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices, 17 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: world
- Commit: b6881498
- Status: active

## D-091 · 2026-12-31 · One list, not two: what "Go and see it" says to check there is the list "Check at the viewing" of that flat, under that title. The line for coming back stays (BH-025, BH-275, BH-062).
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices, 18 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: integration
- Commit: b6881498
- Status: active

## D-092 · 2026-12-31 · The time limit for a model that does not answer (BH-178) comes from a measurement: the three sample texts go to the free model, ten calls in all, and the limit is set from the seconds to the first complete claim. It is 10 seconds at most. 6 seconds stands in the documents, marked LIMIT FROM MEASUREMENT, until the lead sets the number.
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices, 22 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: read
- Commit: b6881498
- Status: superseded by D-110

## D-093 · 2026-12-31 · The other choices of the contract pull request stand as they were read: 1, 2, 5, 8, 9, 11 to 16, 19, 20, 21 and 23 (section 9 of contract-summary.md). For choice 9 the rule is now written: when a listing gives more than three questions, the ones from claims that differ come first, then the ones from claims to ask (BH-233).
- Why: Quân's rulings of 31 December 2026 on pull request 84, the 23 choices: "Yes to all, except" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,integration
- Commit: b6881498
- Status: active

## D-094 · 2026-12-31 · A flat whose owner has no agent is the normal case and has a view of its own, shown by the sample WS-103. The section "What only the owner knows" says once "This owner has no agent yet. Ask these yourself, then paste the reply here."; below it stand the open questions as "Check at the viewing" and the field for the pasted reply; no field "Ask the owner", no greyed-out button, no text to copy; the code field for an answer card is one closed fold at the end (BH-319). A pasted reply fills in what it answers, with "from the owner's reply" and the day, and F4 checks it (BH-320). F3 there shows the question itself in place of "Clear this up" (BH-321, BH-285). F1, F4, F5 and F6 need no agent; only the field of F2 does (BH-311, BH-314). An owner's agent that does not answer within 10 seconds falls back to exactly this view, with "Lindenhof did not answer." in place of the first sentence (BH-322). One test walks WS-103 and holds that no request goes to any owner (BH-323). His parts F, G and H have not arrived: "the card of F" is read as the consent card of "Ask the owner", and the line "Solid buttons show. Dashed ones look it up ..." is not removed.
- Why: Quân's rulings of 31 December 2026 on pull request 84, part I (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: integration,tasks,owner
- Commit: 559afddd
- Status: active

## D-095 · 2026-12-31 · One way to register: one entry "Can I register here?" on every flat, inside "What only the owner knows", with two steps that work without each other. Step 1, the owner: "Will the owner sign the Wohnungsgeberbestätigung? You need it to register."; with an agent a tap opens the consent card and asks, without one the question stands in "Check at the viewing" and a pasted reply can answer it; it asks for no citizenship and no job; a no of the owner stands in the flat's headline as something against it. Step 2, "What papers do I need?", can be pressed without step 1. The row "After you have chosen ..." and the button "What do I need to register there?" go from the flat and from All flats; the moment "after you have chosen" comes back in "Found your flat" in a later prompt. If Ankommen does not answer, the page says so and step 1 stays. The two choices are not kept on the device; the probe found that they are not kept (state.after is in memory only). canRegister and askRegister go, and with them the form of D-080 (beforeGuide); its rule stays: Ankommen's time limit starts at the yes on Ankommen's card. This replaces the F5 line of part I and changes BH-021, BH-208, BH-227, BH-228, BH-287 and BH-314.
- Why: Quân's rulings of 31 December 2026 on pull request 84, part J (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,owner,integration,measure
- Commit: 559afddd
- Status: active

## D-096 · 2026-12-31 · Step 2 of "Can I register here?" is a real agent conversation; it is the second half of F5 and no seventh function. One field, "Tell me about you in one sentence.", with the placeholder "I work here, I'm not from the EU, I move in on 1 February" and the line "An AI model reads this sentence. You see what goes to the Ankommen guide before it is sent." Flatwing's model gets the cleaned sentence and gives only the group, the activity, the move-in date if named, and one question; code checks group and activity against the guide's two lists, and what the sentence does not say is asked, one question at a time, never guessed (BH-238). The card shows exactly the group, the activity and the question; never the country, a name, a contact, the people moving in by name, or the flat; the sentence is not sent to Ankommen and not kept on the device (BH-239, BH-324). After the yes Ankommen's agent registration_desk is asked and may ask one question back; the list of papers comes from Ankommen's tool alone. The result is a checklist, "From the owner" and "From you", then the deadline with sources and the day they were checked; code works out the last day only when a move-in date is known and the deadline's words can be read safely (BH-240). "Choose instead" gives the two choices and a result without a model (BH-241). The probe of registration_desk answered 3 of 3 times in 5 to 9 seconds, with the tool's papers each time, and never asked back; so the agent is kept, and nothing on the page depends on its words. Lane tasks builds the reading and the checklist, lane integration the page.
- Why: Quân's rulings of 31 December 2026 on pull request 84, part K (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md).
- Affected lanes: tasks,integration
- Commit: 559afddd
- Status: superseded by D-099

## D-097 · 2026-12-31 · F5, step 1: the open cells 4 and 5 of the expected table. On WS-101 Lindenhof's answer to step 1 is "yes", by its house rule "You get the signed Wohnungsgeberbestätigung on the day you move in."; lane owner writes that rule letter for letter into its house rules, and the fixture owner_answer.json holds the answer as the case "signs" (BH-208). So "From the owner" says that Lindenhof signs it, with the day. "From the owner" has four states: signs it (with the owner's name and the day), does not, not asked yet, and "The owner named in the listing does not know this flat." (WS-102). A fifth word, "not known", stays for the two cases that the four do not cover: a person must answer, and an owner's agent that did not answer (BH-227, BH-240, BH-287).
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, "The open cells", points 4 and 5 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Affected lanes: owner,tasks,integration
- Commit: 4a256db4
- Status: active

## D-098 · 2026-12-31 · Words for a rent: a rent never reads "differs" on the page, because the listing states its own rent. The claim keeps its result, and the contract's five result words stay. The page says "above the official range" (differs), "inside the official range" (fits) or "depends on the year built" (ask). One function of lane tasks gives the words, resultWords in js/tasks/claim_words.js (BH-242), and every place that shows a rent claim uses it: the claims on the flat (BH-281), the label on the building (BH-192) and the line beside the bar of F6 (BH-288). On WS-102 no green sign and no praise stands beside the rent; the rule is written for every flat with a hard warning sign and every flat that must not be praised (BH-226). Two phrases are the drafter's, because the three name the official range only: "above your rent limit" and "within your rent limit" for a claim held against the visitor's rent limit, and "below the official range" beside the bar of F6.
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, "Words" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Affected lanes: tasks,world,integration
- Commit: 4a256db4
- Status: active

## D-099 · 2026-12-31 · Step 2 of "Can I register here?" is made smaller: no model of Flatwing reads a sentence. The papers depend on the citizenship group alone (probe-k.md). "What papers do I need?" shows three buttons, "EU citizen", "Swiss citizen", "Not an EU citizen", with nothing chosen beforehand; a move-in date is optional and is never sent (BH-238). The job is not asked: Ankommen's tool needs a value, so it gets "other", and the card shows that (BH-239). After the yes the tool gives the checklist: "From the owner", "From you", the deadline and the sources; the last day only when the words "two weeks" can be read safely, else the words and no date (BH-240). Below the checklist stands one field, "Ask the guide something else" (for example "My landlord does not give me the paper"): it goes to registration_desk, Ankommen's agent, after its own consent card, as the assistant does it; the page says that it may take some seconds; the checklist never waits for it; its answer is shown whole up to 1,500 characters with its sources, not cut at 600 (BH-241, BH-328). readAboutYou, nextAsk, guideRequest, GUIDE_QUESTION and "Choose instead" go, and with them every word about a model's reading in BEHAVIORS.md, CONTRACTS.md and FUNCTIONS.md. Kept from D-096: step 2 is the second half of F5 and no seventh function; the list of papers comes from Ankommen's tool alone; nothing of step 2 is kept on the device; lane tasks builds the checklist, lane integration the page. BH-238, BH-239 and BH-241 are replaced and keep their ids; BH-240, BH-227, BH-228, BH-323 and BH-324 follow.
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, "K is made smaller, because of your measurement" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Supersedes: D-096
- Affected lanes: tasks,integration,measure
- Commit: 4a256db4
- Status: active

## D-100 · 2026-12-31 · Part F: the card that asks an owner is short. For F2, F3 and step 1 of F5 the open card shows only: the title "Ask Lindenhof Homes?" and one line "Demo company · lindenhof.example" (for a real company its name and domain); the request in one box, whole (for F2 the flat number and the question, for F3 the claim and its evidence); "Exactly this is sent."; "Send it" and "Do not send"; and one closed fold "Details" with the address that is really called, who checked the site and when. The card's own words, without the request, the buttons and the fold, are 20 at most, with a test (BH-325). The two cards of step 2 (Ankommen's tool and "Ask the guide something else") have the same parts. "Only the flat number WS-101 is sent" goes wherever a question is sent too, because it would be false; it stays on a card of check_unit, which sends the number alone: a link to an owner's flat (BH-268), "Ask the owner for the year built" (BH-318) and the open questions of a visitor who comes back (BH-062) (BH-329). For a flat whose owner has an agent, "A code from the chat?" and "make an answer card" do not stand on the card; the code field is the one closed fold at the end of the section. This closes the place that was marked OPEN: PART F (BH-287).
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, part F, "The card that asks an owner is short" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Affected lanes: integration
- Commit: 4a256db4
- Status: active

## D-101 · 2026-12-31 · Part G: one place for questions to the owner. The row "What only the owner knows" with its five buttons (Really on offer?, Bedroom side, Pets allowed?, See it, Heating works?) becomes one section with the title "Only the owner knows", in this order: what is already answered, one line each, with who said it and the day; at most three offered questions, each with its why, and a tap opens the card of F; the field "Ask the owner", only where the owner has an agent; "Can I register here?"; every other open question, in "Check at the viewing" (BH-326). "Really on offer?" is among the offered questions while it is open, and always first on a flat with a hard warning sign (BH-243). "See it" becomes the last step, booking a viewing in the owner's own window (BH-327). The line "Solid buttons show. Dashed ones ..." goes. The row of nine buttons about the city's data stays. Nothing that can be asked before is lost: Really on offer? is an offered question; Bedroom side and Pets allowed? stand in "Check at the viewing" while open, or are offered when the listing gives a reason, and with an agent the visitor asks in "Ask the owner"; See it is the last step; Heating works? is an offered question where the listing's heating is open, as on WS-101, else it stands in "Check at the viewing". Chosen by the drafter where the ruling is silent: the tap on "Really on offer?" opens the page's own check of the listing (the warning, the signs, the missing floors), with the card of F in it; an answered line keeps the marks of the old answered button; a flat with only an address keeps its five buttons with "needs the listing" (D-015), without the line. The old behaviours BH-005, BH-009, BH-010 and BH-011 change their words; BH-275, BH-283, BH-317, BH-319 and BH-320 follow. This closes the place that was marked OPEN: PART G.
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, part G, "One place for questions to the owner" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Affected lanes: integration,tasks
- Commit: 4a256db4
- Status: active

## D-102 · 2026-12-31 · Part H: real streets and trees (D-056) no longer wait for 6 January 2027. They come with the next prompt, in lane world, after the points on the building. Condition: the flight and the standing picture on an iPhone get no slower; else streets and trees are left out. Sample furniture (D-053, D-057) still comes last, and its pause until 6 January 2027 stays, because part H names streets and trees only. Nothing of this is built in pull request 84, and no behaviour changes for it.
- Why: Quân's rulings of 31 December 2026, about 12:10, on pull request 84, part H, "Streets and trees" (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md, last block).
- Supersedes: D-076
- Affected lanes: world,plan-reader
- Commit: 4a256db4
- Status: active

## D-110 · 2026-12-31 · The time limit for a model that does not answer is 6 seconds (BH-178, MODEL_WAIT_MS 6000). It rests on the measurement of 31 December 2026: ten calls to the free model with the three sample texts gave the first complete claim after 0.77 seconds in the middle; nine of ten came within 1.5 seconds; one of ten took 36.6 seconds, so no limit up to 10 seconds would have saved it (.claude/worktrees/_preview-keep/phase/measure-22.md). The mark LIMIT FROM MEASUREMENT goes from the documents.
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md): "6 seconds stays."
- Supersedes: D-092
- Affected lanes: read
- Commit: 4a256db4
- Status: active

## D-111 · 2026-12-31 · A PDF is searched for its floor plan through 16 pictures at most, one at a time, and the search stops at the first picture in which the walls check finds walls: that picture is the plan. So "more than one fits" cannot happen any more; when none fits, the row shows the pictures and asks. The row says "floor plan found" only after walls were found, as before. readPdf hands each picture on when it is made (onPicture) and keeps none of them; without onPicture it gives three pictures at most, as before. The walls check is the one of the measurement: a copy of the picture with a long side of 1100 pixels, toFlat(image, 60) and isPlan. The time limits are 60 seconds for the whole file and 5 seconds for one picture; at a limit the row shows the pictures and asks (.claude/worktrees/_preview-keep/phase/measure-4.md; BH-250, BH-256, BH-267, BH-300). The mark NUMBER FROM MEASUREMENT goes from the documents.
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md): "16 pictures, one at a time, and it stops at the plan it finds."
- Supersedes: D-089
- Affected lanes: plan-reader,integration
- Commit: 4a256db4
- Status: active

## D-112 · 2026-12-31 · A size claim is compared only when the plan's scale comes from printed dimensions or a scale bar, not when the plan is scaled from the listing's own size. Then up to 5 percent apart fits, more than 10 percent differs, between them ask; the difference is counted against the listing's figure, and the plan's area is the sum of its rooms. On the three samples the claim says ask. Lane check makes its plan itself (planForCheck): the number of rooms in the German sense, the unclear rooms, whether all rooms were read, the area, and where the scale comes from (BH-332, BH-335).
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md), "THE OPEN CELLS", point 1.
- Affected lanes: check,integration
- Commit: 4a256db4
- Status: active

## D-113 · 2026-12-31 · The rooms of a listing are counted as German listings count Zimmer: every room of the plan except kitchen, bath, WC, hall, storage and balcony. A room gets its kind from its name, by a closed word list. A half room (the listing's number is not whole), an unclear room (no name, or a word of the list inside a longer word) and a plan not read whole say ask. On the samples the plans have 3, 3 and 4 such rooms: fits, with the source "the sample's plan" (BH-333, BH-335; BH-182 keeps its words).
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md), "THE OPEN CELLS", point 2.
- Affected lanes: check
- Commit: 4a256db4
- Status: active

## D-114 · 2026-12-31 · A kind of heating is held against the city's figure for the block, which is not about the house. The kind that the listing names at 95 percent or more fits. At 0 percent with the whole block known it differs; the whole block is known when the four shares add up to 99 percent or more. Everything between says ask. WS-102 and WS-103 fit (100 percent), and WS-101 says ask (76 percent gas). A heating claim to ask is always one of the offered questions, as the fixed question "Does the heating work?"; on WS-101 its tap asks Lindenhof, which asks Spree Heat onward (BH-334, BH-345; BH-233 names the exception; BH-212, BH-283 and BH-317 keep their words).
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md), "THE OPEN CELLS", point 3.
- Affected lanes: check,tasks,integration
- Commit: 4a256db4
- Status: active

## D-115 · 2026-12-31 · The city's register was read once for the two other sample houses on 31 December 2026: WS-101 has 5 floors above ground and WS-103 has 20; WS-102 has 3, read on 22 December 2026. The samples hold each figure with the day it was read. The floor claims follow the real figure by BH-181: "Etage: 2. OG" against 5 floors and "Etage: 12. OG" against 20 floors fit. The point of WS-101 lies 0.2 m outside the wall of its house, so the page's own look-up at that point would find no house; the figure stands in the sample as data (.claude/worktrees/_preview-keep/phase/floors.md).
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md), "THE OPEN CELLS", point 6.
- Affected lanes: check,integration
- Commit: 4a256db4
- Status: active

## D-116 · 2026-12-31 · The invented pasted reply on WS-103 is "Haustiere sind kein Problem. Bitte senden Sie mir vorab eine Ausweiskopie." Its first sentence answers the question "Pets allowed?", which then shows its answer with "from the owner's reply" and the day and leaves "Check at the viewing" (BH-320). Its second sentence gives the line of F4 for a copy of the ID (BH-235). The expected table holds both.
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md), "THE OPEN CELLS", point 7.
- Affected lanes: tasks,integration
- Commit: 4a256db4
- Status: active

## D-117 · 2026-12-31 · The expected table is confirmed and has no open cell: 43 lines, 28 computed and 15 expected. Confirmed choices: "Erbaut: 1925" stays on WS-101; the rent claim of WS-102 is "fits" and its F6 position is "inside"; the source of the year claim is the city's count of the block; the dog answer takes the fixture's house rule; both differences of the stage table to his reading stand as the files say. The rule for a rent with no rent limit has a behaviour of its own (BH-336). The contract names the keys of data.city that lane check reads: house, ages, range and heat. The table holds the page's words for a rent as keys that begin with page_, and the lines of F5 follow his rulings on step 1 and on the smaller step 2 (the behaviours BH-208 and BH-238 to BH-241 are the other drafter's of this round).
- Why: Quân's rulings of 31 December 2026, about 12:10, after he saw the expected table (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-3.md): "The table is good. All filled cells are right, also your choices".
- Affected lanes: read,check,owner,tasks,integration
- Commit: 4a256db4
- Status: active

## D-118 · 2026-12-31 · A source that comes out of the words of an agent or of a model is shown as text, with its full address, and is never a link that can be pressed. This holds for the sources of the Ankommen guide's agent under "Ask the guide something else": the shown answer holds no link, and a markdown link in it shows as its plain words. Only the sources of Ankommen's tool, which are structured (title and url) and stand in the checklist, may be links, by the page's own rule for links: https only, shown with the host. askGuide also cleans the question (an email address or a phone number is taken out) before the card is made and before anything is sent, and the card shows the cleaned text (BH-328, BH-241, BH-324, contract "Can I register here?").
- Why: Round 3 of the lenses on pull request 84, security, high: the guide's sources are addresses and titles taken from a model's words, so a made-up or steered link could become pressable. The lead's ruling for the one fix round of 31 December 2026 (.claude/worktrees/_preview-keep/phase/round3-84.md).
- Affected lanes: tasks,integration
- Commit: a2d36ee3
- Status: active

## D-119 · 2026-12-31 · Who gets the three places of the offered questions. "Really on offer?" has its place first while it is open. A heating claim to ask that was held against the block's figure is always among the three. The places that are left go to the questions of BH-233, in its order. When both are there, the last of BH-233's own order yields: the three are then "Really on offer?", the heating question and the first question of BH-233's order. Where each stands does not change: "Really on offer?" is first on a flat with a hard warning sign and last on every other flat, and the heating question is the last of the questions that come from claims. BH-233 says the rule once; BH-243 and BH-345 point to it.
- Why: Round 3 of the lenses on pull request 84, correctness, medium: BH-243 and BH-345 both claimed the third place on WS-101, and no test held both. The lead's ruling for the one fix round of 31 December 2026. Quân's ruling G (D-101) and his ruling on the open cells, point 3 (D-114), stay as they are.
- Affected lanes: tasks,integration
- Commit: a2d36ee3
- Status: active

## D-120 · 2026-12-31 · Changes to the flight of D-078, after the builder tried it on his phone. (1) The first flight from the start page takes about 3 s, not 4, and a flat whose house is not in the picture yet (a typed address, an added listing) gets it too: it shows on the city map while its house is found and built, then the camera flies down in about 3 s (it was at most 0.8 s). (2) Between two buildings two houses are never seen at the same time, and no still picture is used: the old house goes fully into the haze, the camera changes place inside the haze, then the new house comes out of it. The haze closes in about 0.45 s and opens in about 0.45 s, with soft ends, and the camera keeps moving the whole time. The houses may be hidden for up to 0.4 s (this replaces the 0.2 s of D-078 and BH-094). The haze has the colour of the sky of that moment; night stays night, no flash of light. (3) A building that is not ready: the old house stays visible and keeps moving slowly, and the haze closes only when the new building stands. (4) A slow device: no cross-fade of two houses either: the old picture fades out to the haze colour, then the new one fades in. (5) The flight's clock comes back to full speed over about 200 ms, so that a house that becomes ready during the leave gives no hitch. Everything else of D-078 stays: the path (250 m out, 310 m in, at least 430 m, pitch 0.42), 2.2 s between two buildings with 1.8 and 2.6 in the address, the sheet at once, the last tap wins, reduced motion at once. The numbers D-079 to D-119 belong to the contract pull request 84.
- Why: Quân, 31 December 2026, about 17:50 and 18:00, while trying the preview on his phone: "should apply to both, reduce to 3 seconds, and have fading transition when switch between flats", then "The ghosting comes from the still of the old house: it dissolves over the new house for about 0.55 s. On this flight, never show two houses at the same time." and seven more points (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-4.md)
- Supersedes: in D-078 the length of the first flight, the change of house by a still, and the limit of 0.2 s; in D-058 the cross-fade of two houses on a slow device
- Affected lanes: world,integration
- Status: active

## D-121 · 2027-01-01 · How we land from 1 January 2027. The rule "five lenses for each landing" was for items 3 and 4 only and ends. An ordinary slice lands the studio's own short way (land.py commit, or land.py auto where the studio wants a pull request): fast tests plus the browser subjects of the area it changed, with no lenses per slice and no full browser set. The five lenses and the full browser set run once at the end of part 2 and once at the end of part 4, as a checkpoint: one fix round, high and medium only, and low goes to PARKED.md. Lenses run no browser tests. One heavy run at a time, and every Chrome that is started is ended. A command that needs Quân's click is never left open: it goes on his list, the work goes on, and it is asked when he writes. He expects two such clicks: the contract pull request, and main at the end. TEAM.md, "Review and size", holds this.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, section HOW WE LAND NOW (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md): a command that waited for his click closed unanswered twice the night before and cost four hours.
- Affected lanes: lead
- Commit: 9aafe43a
- Status: active

## D-122 · 2027-01-01 · The flat page, items a to d of part 1. (a) Nine tiles replace the row of question buttons: each with name, value and small picture, three in a row, no sideways scrolling, no arrow and no hint. All are closed when a flat opens, on phone and laptop: "a flat opens on Cost" ends. A tap opens the answer directly under that row, a second tap closes it, one at a time, and the opened answer scrolls fully into view above the ask box. The open question still goes along from flat to flat. With none open the 3D shows the flat by day without coloured blocks and the capsule shows Cost (BH-084, BH-089, BH-350). This changes in D-040 the row of questions and the lead's ruling that a flat opens on Cost, in D-041 its last sentence (the row of questions fades), and in D-046 the row of questions that scrolls with the content. (b) A tile, its panel and its capsule show the same number (BH-351); Safety takes the figure of D-038, not street robbery (BH-352); amber only where a real limit is passed, which is rent above the official range and safety above average (BH-353). This changes in D-042 "statistics use a neutral colour" for these two figures; red stays for scam warnings alone. (c) Order of the flat page: tabs, headline, what the listing says, the nine tiles, "Only the owner knows", the rest as before (BH-354). "What the listing says" shows the claims that differ or need a look first, each with its exact words and its action at the right, and folds the ones that fit into one line such as "2 more lines fit" (BH-355). A scam flat shows its white warning card first (BH-356). (d) "Only the owner knows" keeps the order of BH-326 and gets the look of picture 04: answered lines with a check, open ones with an empty ring, one line why. New behaviours take BH-350 to BH-379, lane integration.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, part 1, items a to d (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). The pictures of .claude/worktrees/_preview-keep/design/ show the look; the contract and the code's own numbers win over a picture.
- Affected lanes: integration
- Commit: 9aafe43a
- Status: active

## D-123 · 2027-01-01 · The words of the owner card and of a pasted reply, items e and f of part 1. The owner card (BH-325) has the title "Ask the owner's agent?", and for a claim that differs "Ask the owner which is right?". Under it stand "Lindenhof Homes, the owner. Its own agent answers." and "lindenhof.example, a demo company". The word limit becomes 24. This changes in D-100 the title "Ask Lindenhof Homes?", the line "Demo company · lindenhof.example" and the limit of 20; everything else of D-100 stays. The place for a pasted reply gets a title and its purpose: "Got a reply?" and "Paste it, and I tick off what it answers." Then the page asks "I read this. Right?" with "Yes, tick it off" and "No" (BH-320). This changes in D-026 the words of the question ("I read: cat yes, dogs no. Right?"); that only a yes counts stays.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, part 1, items e and f; pictures 05, 10 and 18 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). The pictures of .claude/worktrees/_preview-keep/design/ show the look; the contract and the code's own numbers win over a picture.
- Affected lanes: integration
- Commit: 9aafe43a
- Status: active

## D-124 · 2027-01-01 · Waiting for an owner's agent, items g and h of part 1. The edge of the card is a real clock: full after the 10 seconds of BH-013. When the answer comes it closes at once, turns green and fades. A line of steps shows who is asked: Flatwing, Lindenhof, City data; Spree Heat joins it only when the answer arrives; steps that run at the same time stand in one frame. "Stop waiting" is always there. Nothing moves longer than 5 seconds except the clock, and with reduced motion nothing moves. For a year the block's houses stand as small houses, and the ones that fit are green. Green means "the city's data fits this statement", never "trusted" (BH-357 to BH-360). While the sheet is folded the capsule says "Asking Lindenhof" and "You can look around", and the clock goes on along its edge; then "Lindenhof answered" and "Tap to read". The sheet never opens by itself (BH-361, BH-362). askOwner, replyOwner and clearUp take an AbortSignal for "Stop waiting", and a late answer is dropped.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, part 1, items g and h; pictures 11, 12, 19, 20 and 21 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). The pictures of .claude/worktrees/_preview-keep/design/ show the look; the contract and the code's own numbers win over a picture.
- Affected lanes: integration
- Commit: 9aafe43a
- Status: active

## D-125 · 2027-01-01 · Items i and j of part 1. The copied-listing warning of BH-032 is checked when a flat opens, so it shows for every flat, not only for the first one (BH-363). Start page: "Try three samples" is hidden while rows stand in the box (BH-364), and on a phone the headline stays readable over the lit building (BH-365). The rest of the start page of D-062 stays.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, part 1, items i and j (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). The pictures of .claude/worktrees/_preview-keep/design/ show the look; the contract and the code's own numbers win over a picture.
- Affected lanes: integration
- Commit: 9aafe43a
- Status: active

## D-126 · 2027-01-01 · Item k of part 1: D-034, D-038 and D-042 to D-045 become behaviours with tests, for part 3. D-038: BH-352. D-042, the short panels inside the opened tiles: BH-366 and BH-367. D-043, the scam flat: BH-356 and BH-368. D-034, the Kreuzberg headline as one short line with the rest below it: BH-354. D-034 and D-044, All flats: BH-369 to BH-372; a pin carries name and rank as D-034 says (BH-369), though picture 30 shows names alone. D-045, the end of the flat page: BH-373 and BH-374. Where these decisions describe the old start page ("Go", Paste, "Samples" at the top right, "Show me in 30 seconds", three sample buttons, "Try it as the owner"), the start page of D-062 and BH-260 stands. Not made a behaviour, because a later decision replaced it: the view switch and "Area" of D-034 (D-040, BH-083), the solid red of D-034 (D-043), and the rows with "Ask" and the registration guide of D-045 (BH-326, BH-314). Not made a behaviour and open, a question to Quân: the one date style of D-045 ("22 December 2026"). No ruling replaced it. BH-325 and BH-326 name a short day ("23 Dec 2026", "30 Dec"), pictures 12 and 18 write "31 December 2026", and the page prints the short month. The short day stands until he answers.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, part 1, item k (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). The pictures of .claude/worktrees/_preview-keep/design/ show the look; the contract and the code's own numbers win over a picture.
- Affected lanes: integration
- Commit: 9aafe43a
- Status: active

## D-127 · 2027-01-01 · Quân's three answers to the report of 1 January 2027. (1) FLATWING_KIT: the readers' browser file fails without it and does not skip; no Chrome or no local port still skips. (2) BH-258: "the facts show" means the flat page, not the row. (3) BH-006, the bomb test: it is measured in a process of its own, so that machine load does not fail it; its limit and its inputs stay.
- Why: Quân's order of 1 January 2027, about 11:50 Berlin, section MY ANSWERS TO THE LAST REPORT (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-6.md). Without the kit the file passed with 4 of 5 cases skipped, and the bomb test failed with "grew by 621 MB" under load on old code too (PARKED.md).
- Affected lanes: integration,plan-reader
- Commit: 9aafe43a
- Status: active

## D-128 · 2027-01-01 · The rent check gives no verdict and no range for a house that the listing says was ready after 31 December 2024: headline, Rent tile, rent panel, assistant card and the answers say only "Built <year>. The official rent table does not cover it." One function, rentVerdict(flat) in sites/flatwing/js/rent_agent.js, gives the verdict to all of them. While a listed year differs from the years of the city's block, the year is open and nothing is said to be above for certain: the page says "can be inside the official range, or up to ... above its top". Cut-off source: Berliner Mietspiegel 2026 (brochure of the Senatsverwaltung für Stadtentwicklung, Bauen und Wohnen, as of May 2026), section 3 "Geltungsbereich dieses Mietspiegels", printed page 7: "Dieser Mietspiegel gilt unmittelbar nur für nicht preisgebundene Wohnungen in Mehrfamilienhäusern in Berlin, die bis zum 31. Dezember 2024 bezugsfertig geworden sind."; https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegel2026.pdf, read 1 January 2027. This is newer than BH-057, BH-058 and BH-330 (D-083) where they speak of a listed year after 2024 or of a certain "above" while a listed year differs; the rest of D-083 stays.
- Why: Quân, 1 January 2027, about 12:35, addition 2, part A (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-8.md): a listing with "Baujahr: 2027" got the headline "The rent is 513 to 732 € a month above the official range". The lead ruled that this order is newer than BH-057, BH-058 and BH-330 where they speak of a listed year after 2024 or of a differing year.
- Affected lanes: check,tasks,integration
- Commit: 524ed7ce
- Status: active

## D-129 · 2027-01-01 · A house built 2015 to 2024 (part F): when the listing's year is later than the date of the city's ages of the block (2015), the block says nothing about the house: the rent check counts with the listing's year alone and says "Counted with <year>, the year in the listing, not checked", never "the year built is not known" beside it. A listed year up to 2015 that the block does not have leaves both possible and nothing is above for certain. For a year built of 2014 or later the rent never leads the headline, the panel says first "For a new house the rent cap probably does not apply.", and no figure of the 10 percent rule is said or shown in panel, card or rentSays; the tile may say "47 € above". All rent words still come from rentVerdict(flat) in sites/flatwing/js/rent_agent.js. This is newer than D-083 and BH-330 (the city's years alone) and than BH-057 where it shows the figure 10 percent above for a house of 2014 or later.
- Why: Quân, 1 January 2027, about 12:55, addition 3, part F (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-9.md): a listing of 2021 in a block of the 1960s got "47 to 847 € a month above the official range"; the 847 compares a house of 2021 with houses of the 1960s.
- Affected lanes: check,tasks,integration
- Commit: 0bc53170
- Status: active

## D-130 · 2027-01-01 · One date style everywhere on the page: short with the year, "31 Dec 2026". Never a day and a month without the year, never a long month, never a date in figures. Every date that is shown goes through one formatter, day() of sites/flatwing/js/ui/views/html.js, with its own month names, because browsers do not agree on them ("Sep" or "Sept"). A day inside the words of a source is said the same way. This replaces the long style of D-045 ("22 December 2026") and of the design pictures. The three days the sun is worked out for (21 March, 21 June, 21 December) are days of every year and keep their words. Behaviour BH-375.
- Why: Quân's answer 4 to pull request 98, 1 January 2027, about 14:50 (verbatim in .claude/worktrees/_preview-keep/phase/ANSWERS-10.md): One date style everywhere: short with the year, 31 Dec 2026. Never 30 Dec without a year. Make it a behaviour.
- Affected lanes: integration
- Commit: fb0b89d0
- Status: active
