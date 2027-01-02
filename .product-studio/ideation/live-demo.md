# Live demo

Under 2 minutes, on the real site, no slides, in Quân's own voice.

## Opening (15 seconds)

"Last time I looked for a flat in Berlin I had about thirty tabs open. Listings, maps, trains, noise, Kitas. Now I have three flats and one page. And one of the three does not exist."

## Tap path

| Step | Tap or action | What the screen shows | The line spoken |
|---|---|---|---|
| DS-01 | Open the address, press "Try three samples", then "Search", then "See this flat" | Three rows in the box. One flight from the night city to the house by day, with what the listing says shown on the building. Then the grid of facts | "This is the house. The real one, with its real street." |
| DS-02 | Night, then listen to both sides | Bars on the street wall, loud, then almost quiet | "Same house, same night. The noise map knows both walls. It doesn't know where my bed is." |
| DS-03 | Go to Marzahn, add its floor plan | The walls stand up from the drawing, bedroom and living room take their side | "So I give it the floor plan. No AI needed for this part, it reads the walls." |
| DS-04 | Open Karlshorst. Then "Really on offer?", the first of the offered questions in "Only the owner knows" | Already on opening, before any tap, the white warning card stands first on the page: "Warning signs of a scam", "Don't pay. Don't send your ID.", "The listing says floor 5, the city counts 3 floors for the house. Floors are sometimes added. Ask when." and "Money is asked before you have seen the flat. Pay nothing yet.", with the buttons "Leave this flat" and "Check the company". The headline says "The listing names a floor that isn't there." After the tap on "Really on offer?": a red floor floats above the house. Under the signs, the listing's line about a copy of the ID with the question "Does this line ask for a copy of your ID before you have seen the flat?". Once F4 is built, the flat also shows "Too early to ask" with "Not allowed at a viewing. The guidance names no later stage for it." | "A great price. For a floor the city has never seen, and they want money first." |
| DS-05 | All flats, the ready question "Pets allowed?" at the bottom, Ask all three | Three birds leave. Kreuzberg: one cat is fine. Karlshorst: "Not ours", last place. Marzahn: the question stands under "Check at the viewing" | "One question, three doors. The company confirms it: not theirs." |
| DS-06 | On a second phone, Ms Weber makes an answer card and writes the code in the chat. In a fresh browser, open Marzahn, open the fold "I have a code from the owner" at the end of "Only the owner knows", and type that code for her listing | "Her answer card, by message, not checked." The answers are there | "Ms Weber has no website. Her card answers for her." |
| DS-07 | Type a real Berlin address | A fourth flat with its street enters the ranking | "Any address in Berlin." |
| DS-08 | On the flat, "Can I register here?", then "What papers do I need?", the button "Not an EU citizen", then "Send it" | The short card shows the group and "Job: other (not asked)", and nothing else. Then the checklist, "From the owner" and "From you", with its sources. It comes from the tool of the Ankommen guide, a site by another team; no agent of theirs is asked in this step. Only the field "Ask the guide something else" below the checklist reaches their agent (BH-328), and the demo does not use it. With a move-in date also the last day | "And that answer comes from somebody else's site." |

Changed steps:

- DS-01. Changed: 31 December 2026, was: "Open the address, tap Kreuzberg", and the screen showed "One flight from the night city to the house by day, then the grid of facts". The three sample tiles go; the samples are rows in the box now.
- DS-05. Changed: 31 December 2026, was: "Marzahn: a message is ready". The prepared message goes; an open question stands under "Check at the viewing".
- DS-05. Changed: 2 January 2027 (checkpoint of part 3), was: "All flats, the arrow on "Can I bring my cat?"". On All flats the box now says "Ask about all flats" and the ready questions stand as chips above it (BH-369). The screen and the spoken line are unchanged.
- DS-04. Changed: 31 December 2026, was: the screen showed the three sentences only. The sample WS-102 now also asks "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises." (invented, Quân's ruling A on pull request 84), so that F4 shows on a sample. The spoken line is unchanged.
- DS-06. Changed: 31 December 2026, was: "In a fresh browser, type that code for her listing". The code field is one closed fold at the end of the section on a flat whose owner has no agent (Quân's ruling I on pull request 84, BH-319). Marzahn says there: "This owner has no agent yet. Ask these yourself, then paste the reply here."
- DS-08. Changed: 31 December 2026, was: ""Go and see it", then "What do I need to register there?"", and the screen showed "The answer from a site by another team, with its source". There is one way to register now, the entry "Can I register here?" on every flat (Quân's rulings J and K, BH-314, BH-324). The spoken line is unchanged.
- DS-08. Changed again: 31 December 2026, Quân's ruling "K is made smaller" (D-099). Was: "one sentence about you", and the card showed "the group, the activity and the question". No model reads a sentence now: three buttons, and the job is not asked. "Choose instead" is gone. The spoken line is unchanged.
- DS-08. Changed again: 31 December 2026, fix round after the rulings (demo lens of round 3). Was: the screen showed the checklist "from a site by another team, with its sources", and the spoken line was "And that answer comes from somebody else's agent." Since "K is made smaller" the checklist comes from Ankommen's tool, not from its agent, so the old line is not true any more. Proposed, the smallest change, one word: "And that answer comes from somebody else's site." Quân decides: the other way is to show the field "Ask the guide something else" in this step, which takes some seconds more.
- DS-04. Changed: 2 January 2027 (fix slice after checkpoint 3), was: the tap on "Really on offer?" revealed "5th floor. The city counts 3.", "A deposit before the viewing." and "Don't pay and don't send your ID". Karlshorst now opens with the white warning card (BH-356), so the warning is on screen before the tap, in the page's own words; only the red floor waits for the tap. The spoken line is unchanged and fits the moment the flat opens or the moment of the red floor. Rehearse the step once.
- DS-04 and DS-06. Changed again: 31 December 2026, Quân's ruling G (D-101). The section is called "Only the owner knows". "Really on offer?" is no button of a row any more: it is the first of the offered questions on a flat with a hard warning sign, and its tap opens the same check as before (BH-326). The spoken lines are unchanged.
- DS-01 now has three presses where it had one. Time the whole demo again once the new page is built.

## Seeded data

| Item | Value | Where it lives |
|---|---|---|
| Three sample listings | WS-101, WS-102, WS-103 | sites/flatwing/js/flats.js |
| Lindenhof's flats | WS-101 yard, WS-102 and WS-103 missing | sites/lindenhof |
| Ms Weber's flat | WS-103, no card at the start. The code comes from the chat and is typed in | sites/answers |
| Building status | LH-1 running | sites/spree-heat |
| Floor plan for Marzahn | Grundriss Plattenbau P2, credit shown | sites/flatwing |

## Reset to demo state

| Step | Action | Check |
|---|---|---|
| DS-00 | Open "More" and press "Clear my data on this device", or go to All flats and press "Start over" at its end | Night city, the empty box with "Try three samples" under it, no row, nothing answered |

- DS-00. Changed: 31 December 2026, was: "Tap the bird, then "Start over"", with the check "Night city, three samples, nothing answered". "Start over" is no longer on the start page. "Clear my data on this device" also removes an AI key of your own; "Start over" keeps it.

## How judges see it

- Judges see it: by URL
- URL: https://flatwing.pages.dev
- Live since: not yet
- Checked from another network: not yet

## Fallback

- Triggers when: a partner site does not answer within 10 seconds. The free model has 6 seconds for each claim of a listing (BH-178): after that the page's own reader reads the listing, and this fallback is not needed for it
- Fallback shown: who did not answer, and the question under "Check at the viewing" on that flat. When it is Lindenhof's agent, the flat shows the view of a flat whose owner has no agent, with "Lindenhof did not answer. Ask these yourself, then paste the reply here." (BH-322). When it is the Ankommen guide in DS-08: the page says so, and the owner's step stays (BH-228). DS-08 uses no model, so the free model cannot stop it
- Line spoken when switching: "That site is not answering, so I ask this at the viewing."
- Changed: 31 December 2026, was: "who did not answer, and the message to send by hand", with the line "That site is not answering, so I send the same question myself."
- Changed again: 31 December 2026, Quân's ruling I on pull request 84. Was: "who did not answer, and the question under "Check at the viewing" on that flat". The spoken line fits as it is.
- Changed again: 31 December 2026, Quân's ruling "K is made smaller" (D-099). Was: "When it is the free model in DS-08: "Choose instead" with the two choices (BH-241)".
- Changed, the trigger: 31 December 2026, was: "a partner site or the free model does not answer within 10 seconds". The limit for the model is 6 seconds, set from ten measured calls (D-110).

## Real versus mocked

| Part | Real or mocked | One honest sentence |
|---|---|---|
| City, transport and police figures | real | Open data, with the source in each panel |
| Reading the floor plan | real | Code finds the walls. The room names come from the drawing, a model or the visitor |
| Calls between the sites | real | Separate websites on separate addresses |
| Ankommen registration guide | real | Built by another team in the challenge |
| The answer card | real | It is stored and served to any site that brings the code and the listing number |
| The number of floors | real | From the city's building register |
| Lindenhof Homes, Spree Heat and Ms Weber | mocked | Invented, because we know of no Berlin landlord with such an agent yet |
| The three sample listings | mocked | Invented, placed at real spots so the figures are real |
| Sound | mocked | Generated, but the loudness gap follows the city's figures |

## Stranger test

| Who | Date | What they said back | Pass or fail |
|---|---|---|---|
| Someone who has searched for a flat in Berlin | not yet | not yet | not yet |
