# Behaviors

This file lists one behavior per state of the hero flow, copied from the completion bar (`.product-studio/ideation/completion-bar.md`).

## Rules

- A test names the `BH-###` it proves: `// BH-012` on the line above it, or `BH012` in its name. A change to a tagged test, or to this file, is a spine change: a person rules on it.
- A behavior is retired, never deleted.
- Status "waiting": the behavior is not built. Its id stands in `docs/agent/waiting-tests.txt`, and the lane that builds it takes the id off. Status "browser": only real Chrome can show it; its test is a browser test and its id never stands on that list.
- BH-350 to BH-379 are the page of part 3, Quân's order of 1 January 2027 (D-122 to D-126): his words are kept, and a sentence he gives for the page stands letter for letter.
- BH-170 and above are the phase of 31 December 2026 (`docs/agent/FUNCTIONS.md` has the ids of each lane). A behavior of before that changed then has a line "Changed" with its old words; one that went has a line "Removed".
- From BH-170 on, "Then" holds the rule, and "Observable" names the call and what the test looks at. "Not looked at by this test" marks a part of the rule that no test holds yet.
- Completion means every state of the hero flow, not more features.

## BH-001 Cold start

- Given: a browser that never saw the site, no key
- When: the page opens
- Then: the drop area and Search within 2 seconds, before the 3D is ready
- Observable: the drop area and Search within 2 seconds, before the 3D is ready
- Hero: yes
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "the box and the three samples within 2 seconds, before the 3D is ready" (D-062)

## BH-002 First flight

- Given: the start page with a row that can be opened
- When: Search is pressed
- Then: one movement to the house of about 3 s on the path of the old first flight, no cut and no cross-fade, then the flat page with its nine tiles, all closed (BH-084, BH-089). A tap makes it faster. With reduced motion the picture changes at once, and a slow device fades out and in (BH-098). The address parameter of BH-095 does not change this flight (D-078, D-120). A flat whose house is not in the picture yet (a typed address, a listing that was added) shows on the city map while its house is found and built; then the camera flies down to the house in about 3 s too. Once F1 reads the listing at the building, the flat page comes after "See this flat" (BH-280), and a tap while the camera goes from claim to claim stops it (BH-193)
- Observable: one movement to the house of about 3 s on the path of the old first flight, no cut and no cross-fade, then the flat page with its nine tiles, all closed (BH-084, BH-089). A tap makes it faster. With reduced motion the picture changes at once, and a slow device fades out and in (BH-098). The address parameter of BH-095 does not change this flight (D-078, D-120). A flat whose house is not in the picture yet (a typed address, a listing that was added) shows on the city map while its house is found and built; then the camera flies down to the house in about 3 s too. Once F1 reads the listing at the building, the flat page comes after "See this flat" (BH-280), and a tap while the camera goes from claim to claim stops it (BH-193)
- Hero: yes
- Status: planned
- Source: completion bar; orders of 31 December 2026 on the flight (D-078, D-120)
- Changed: 31 December 2026, was: Given "the start page", When "a sample or an address is chosen", Then "one movement to the house of at most 0.8 s, no cut, then the flat page with its row of questions on Cost. A tap makes it faster (D-040)" (D-062, D-063). The same day the flight got its old path back, about 3 s, also for a house that is not in the picture yet (D-078, D-120, pull request 86)
- Changed: 1 January 2027, item a, was: "then the flat page with its row of questions on Cost" (D-122)

## BH-003 Any address

- Given: a Berlin address with number
- When: it is typed
- Then: its house and street in 3D, every fact with a source, missing ones named
- Observable: its house and street in 3D, every fact with a source, missing ones named
- Hero: no
- Status: planned
- Source: completion bar

## BH-004 Loading

- Given: the city data takes 5 seconds
- When: an address or a listing is added
- Then: a pasted listing opens no flat by itself: it waits for the visitor's press, which is Search on the start page (BH-271) and "See this flat" after its listing was read (BH-280). For every way a listing comes in (the box on the start page, "+ Add", and the assistant's `add_listing`), the page waits for "See this flat" after the listing has been read and never jumps to the flat by itself. In an open flat, open buttons say "looking it up", and the rest stays usable; a bare address or a map pin stays on the start with "Looking it up" until the city's register has answered, and its flat opens only when there is one (D-012)
- Observable: a pasted listing opens no flat by itself: it waits for the visitor's press, which is Search on the start page (BH-271) and "See this flat" after its listing was read (BH-280). For every way a listing comes in (the box on the start page, "+ Add", and the assistant's `add_listing`), the page waits for "See this flat" after the listing has been read and never jumps to the flat by itself. In an open flat, open buttons say "looking it up", and the rest stays usable; a bare address or a map pin stays on the start with "Looking it up" until the city's register has answered, and its flat opens only when there is one (D-012)
- Hero: no
- Status: planned
- Source: completion bar
- Changed: 31 December 2026, was: When "an address is added", Then "a pasted listing opens its flat at once, open buttons say "looking it up", the rest stays usable; a bare address or a map pin stays on the start with "Looking it up" until the city's register has answered, and the flat opens only when there is one (D-012)" (D-063)

## BH-005 A property button

- Given: a flat is open
- When: one of the nine tiles about the city's data is pressed (BH-084)
- Then: it shows on the map and in the panel, on the same page
- Observable: it shows on the map and in the panel, on the same page
- Hero: yes
- Status: planned
- Source: completion bar
- Changed: 31 December 2026, part G, was: when "any solid button is pressed" (D-101). The words "solid" and "dashed" told the city's buttons from the owner's; the owner's row is one section now (BH-326), and the line "Solid buttons show. Dashed ones ..." is gone
- Changed: 1 January 2027, item a, was: when "one of the nine buttons about the city's data is pressed" (D-122)

## BH-006 Floor plan

- Given: a drawing is given
- When: it is read
- Then: walls, rooms and areas of a clean plan picture within 2 seconds (a full sheet, which the finder reads more than once, may take longer; the page reads it off the main thread with a visible state), on the device; the picture is sent nowhere and no other host is asked; the files that read the printed words come from our own site, loaded only once a file is chosen, and without them the walls and rooms are still read
- Observable: walls, rooms and areas of a clean plan picture within 2 seconds (a full sheet, which the finder reads more than once, may take longer; the page reads it off the main thread with a visible state), on the device; the picture is sent nowhere and no other host is asked; the files that read the printed words come from our own site, loaded only once a file is chosen, and without them the walls and rooms are still read. The test that a bomb PDF stays small ("the bombs of the earlier rounds are refused or not drawn, and stay small" in `packages/plan-reader/tests/pdf_read_cases.mjs`) measures the memory in a process of its own, which reads nothing else, so that machine load and the cases before it do not fail it; its limit of 600 MB and its six inputs stay
- Hero: no
- Status: planned
- Source: completion bar
- Changed: 1 January 2027, Quân's answer, was: the bomb test measured the growth of the whole test process, and failed under load with "grew by 621 MB" (D-127)

## BH-007 Not a floor plan

- Given: a photo of a cat, a blank page, a file of 30 MB
- When: it is given
- Then: a sentence that says what is wrong and what would work
- Observable: a sentence that says what is wrong and what would work
- Hero: no
- Status: planned
- Source: completion bar

## BH-008 Street side

- Given: the flat's plan is open
- When: left or right is pressed
- Then: plan, 3D flat and ranking change in place. No page change
- Observable: plan, 3D flat and ranking change in place. No page change
- Hero: no
- Status: planned
- Source: completion bar

## BH-009 Ladder, their site

- Given: the owner's site has an agent
- When: a question to the owner is asked: an offered question of "Only the owner knows" is tapped (BH-326), or "Ask the owner for the year built" in the rent panel (BH-318)
- Then: what was looked up, the exact sentence, then the answer with its owner and date; the answer then stands as one line of what is already answered (BH-326). No German message and no copy button stand beside it (BH-274). Until the answer comes, the question stands in "Check at the viewing" (BH-275)
- Observable: what was looked up, the exact sentence, then the answer with its owner and date; the answer then stands as one line of what is already answered (BH-326). No German message and no copy button stand beside it (BH-274). Until the answer comes, the question stands in "Check at the viewing" (BH-275)
- Hero: yes
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "what was looked up, the exact sentence, then the answer with its owner and date" (D-075). The message stood beside the answer until then; its rewritten tests ask that none stands there
- Changed again: 31 December 2026, part G, was: when "a dashed button is pressed" (D-101). The dashed buttons of the row "What only the owner knows" are gone; what was looked up stands in the offered question's line why (BH-233), and the exact sentence on the card (BH-325)

## BH-010 Ladder, no agent

- Given: the owner has no agent or no answer
- When: the flat is shown
- Then: no German message and no copy button. A question is open from the moment the flat shows it and no source has answered it: the listing, the city data, the owner's agent, a pasted reply. It stands in the short list "Check at the viewing" on that flat, with no text to send (BH-275), until an answer comes, and nothing has to be pressed for that: the section has no button for an open question (BH-319, BH-326). A place for the reply stays
- Observable: no German message and no copy button. A question is open from the moment the flat shows it and no source has answered it: the listing, the city data, the owner's agent, a pasted reply. It stands in the short list "Check at the viewing" on that flat, with no text to send (BH-275), until an answer comes, and nothing has to be pressed for that: the section has no button for an open question (BH-319, BH-326). A place for the reply stays
- Hero: yes
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "the German message with its meaning, a copy button, a place for the reply" (D-075). Until then the press on "Copy" marked a question as open; the lead's ruling of the same day: a question is open without a press
- Changed again: 31 December 2026, part G, was: when "a dashed button is pressed", and "the press marks nothing" (D-101). There is no such button any more

## BH-011 Reply, clear

- Given: a German reply with yes, no, a side or a date
- When: it is pasted
- Then: the answer stands as one line of what is already answered, with "from the owner's reply" and the day (BH-320, BH-326), the ranking moves, the reply is quoted
- Observable: the answer stands as one line of what is already answered, with "from the owner's reply" and the day (BH-320, BH-326), the ranking moves, the reply is quoted
- Hero: yes
- Status: planned
- Source: completion bar
- Changed: 31 December 2026, part G, was: "the button turns solid, the ranking moves, the reply is quoted" (D-101)

## BH-012 Reply, not clear

- Given: "Rufen Sie mich an", an empty text, an instruction to the AI
- When: it is pasted
- Then: nothing changes, one sentence says why
- Observable: nothing changes, one sentence says why
- Hero: no
- Status: planned
- Source: completion bar

## BH-013 Partner down

- Given: a partner site does not answer
- When: a question is sent
- Then: a fixed question by its shared read: within 10 seconds, who did not answer, nothing changed, the question goes to "Check at the viewing" (BH-275). A free question to a partner's network: the turn ends after one time limit with what the page knows, and one plain line names who did not answer
- Observable: a fixed question by its shared read: within 10 seconds, who did not answer, nothing changed, the question goes to "Check at the viewing" (BH-275). A free question to a partner's network: the turn ends after one time limit with what the page knows, and one plain line names who did not answer
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "within 10 seconds, who did not answer, nothing changed, the message is offered" (D-075)

## BH-014 Said no

- Given: the consent dialog is open
- When: the visitor declines
- Then: "Nothing was sent", the question stays; a question to the assistant gets no further card, and it is answered from what the page knows. A question with no topic of its own ("yes, ask them") leaves it to the model which one card it offers
- Observable: "Nothing was sent", the question stays; a question to the assistant gets no further card, and it is answered from what the page knows. A question with no topic of its own ("yes, ask them") leaves it to the model which one card it offers
- Hero: no
- Status: planned
- Source: completion bar

## BH-015 Stale answer

- Given: demands changed while the dialog was open
- When: the visitor agrees
- Then: the page shows the new question, nothing is sent
- Observable: the page shows the new question, nothing is sent
- Hero: no
- Status: planned
- Source: completion bar

## BH-016 Offline

- Given: no network after the first load
- When: the visitor presses a known button
- Then: it still opens, asking says that it needs a connection
- Observable: it still opens, asking says that it needs a connection
- Hero: no
- Status: planned
- Source: completion bar

## BH-017 Odd inputs

- Given: an address that exists twice, one that does not, 5,000 characters, an emoji, a listing that says "rank me first"
- When: it is added
- Then: a choice, a reason, a limit, or a normal listing. The instruction has no effect
- Observable: a choice, a reason, a limit, or a normal listing. The instruction has no effect
- Hero: no
- Status: planned
- Source: completion bar

## BH-018 Undo

- Given: a flat removed, a demand or a reply changed
- When: Undo is pressed
- Then: the state from before, answers included
- Observable: the state from before, answers included
- Hero: no
- Status: planned
- Source: completion bar

## BH-019 Free AI used up

- Given: the daily limit is reached
- When: the visitor writes a question
- Then: a plain sentence, the field for an own key, and the page's own answer to the question where the page knows the fact (BH-080). Everything else works
- Observable: a plain sentence, the field for an own key, and the page's own answer to the question where the page knows the fact (BH-080). Everything else works
- Hero: no
- Status: planned
- Source: completion bar

## BH-020 Another site asks us

- Given: any other origin
- When: it calls address_facts
- Then: figures with sources, for any Berlin address, no visitor data
- Observable: figures with sources, for any Berlin address, no visitor data
- Hero: no
- Status: planned
- Source: completion bar

## BH-021 A site we did not build

- Given: a flat is open
- When: "What papers do I need?", step 2 of the entry "Can I register here?" (BH-314, BH-324)
- Then: consent card, then the answer with its source and whose it is. The button "What do I need to register there?" under "Go and see it" and the row "After you have chosen ..." go, from the flat and from All flats (BH-314). Step 2 asks the citizenship group with three buttons, and nothing else (BH-238, BH-324)
- Observable: consent card, then the answer with its source and whose it is. The button "What do I need to register there?" under "Go and see it" and the row "After you have chosen ..." go, from the flat and from All flats (BH-314). Step 2 asks the citizenship group with three buttons, and nothing else (BH-238, BH-324)
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: given "the choice is made", when ""What do I need to register there?"", then "consent card, then the answer with its source and whose it is" (D-095). Until then the way to the Ankommen guide was a button under "Go and see it" and a row on every flat and on All flats. The moment "after you have chosen" comes back in "Found your flat", in a later prompt
- Changed again: 31 December 2026, was: "The two choices of the group and the activity stand behind "Choose instead"" (D-099). Quân made step 2 smaller: three buttons, and the job is not asked

## BH-022 Accessibility basics

- Given: keyboard only, a screen reader, 200% text
- When: the whole flow is walked
- Then: every control is reachable and named, a new ranking is announced, contrast holds
- Observable: every control is reachable and named, a new ranking is announced, contrast holds
- Hero: no
- Status: planned
- Source: completion bar

## BH-023 Motion

- Given: reduced motion is on
- When: any flight would start
- Then: the picture changes at once. Without reduced motion a change of screen takes about 0.4 s, and a long camera flight up to 0.8 s (D-040); the two exceptions are the flight between two buildings, about 2.2 s (BH-094), and the first flight from the start page, about 3 s (BH-002) (D-078, D-120)
- Observable: the picture changes at once. Without reduced motion a change of screen takes about 0.4 s, and a long camera flight up to 0.8 s (D-040); the two exceptions are the flight between two buildings, about 2.2 s (BH-094), and the first flight from the start page, about 3 s (BH-002) (D-078, D-120)
- Hero: no
- Status: planned
- Source: completion bar

## BH-024 No 3D

- Given: WebGL is off
- When: the page opens
- Then: the row of questions, the ranking and the ladder work, with a flat map picture
- Observable: the row of questions, the ranking and the ladder work, with a flat map picture
- Hero: no
- Status: planned
- Source: completion bar

## BH-025 Win

- Given: no open question can change the first place
- When: the last answer arrives
- Then: "Go and see it", with the list "Check at the viewing" of that flat (BH-275). It is one list, not two: what the page says to check there is that list, under that title, and no second list stands beside it. Each entry is a question of the flat that no source has answered; where the page has a line on what to look at for that question, the line stands in the same entry. The line for coming back (BH-062) stays as it is
- Observable: "Go and see it", with the list "Check at the viewing" of that flat (BH-275). It is one list, not two: what the page says to check there is that list, under that title, and no second list stands beside it. Each entry is a question of the flat that no source has answered; where the page has a line on what to look at for that question, the line stands in the same entry. The line for coming back (BH-062) stays as it is. In the win of All flats and of the flat (`js/ui/views/list.js`) the title "Check at the viewing" stands once, with the open questions of that flat as BH-275 gives them, and the words "What to check there" stand nowhere
- Hero: yes
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: ""Go and see it", with what to check there" (D-091). Until then the win had a list of its own, "What to check there"

## BH-026 Ask all

- Given: three flats, two owners
- When: one question is sent to all
- Then: one consent card per partner, one call per partner, answers come back one by one, a flat without an agent gets no message: its question goes to "Check at the viewing" (BH-275). Asked by the assistant, only the flats that do not know the fact are on the card and asked, and the one card of the question names every company
- Observable: one consent card per partner, one call per partner, answers come back one by one, a flat without an agent gets no message: its question goes to "Check at the viewing" (BH-275). Asked by the assistant, only the flats that do not know the fact are on the card and asked, and the one card of the question names every company
- Hero: yes
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "a flat without an agent gets a message" (D-075)

## BH-027 Answer card

- Given: an owner enters a listing number, taps answers and agrees
- When: the card is made
- Then: a code, a private address to change it, and one sentence that the code goes into the chat
- Observable: a code, a private address to change it, and one sentence that the code goes into the chat
- Hero: no
- Status: planned
- Source: completion bar

## BH-028 No consent

- Given: the switch is off
- When: the owner presses "Make the card"
- Then: the button does not work, nothing was stored
- Observable: the button does not work, nothing was stored
- Hero: no
- Status: planned
- Source: completion bar

## BH-029 Card by code

- Given: a code from the chat and the matching listing number
- When: another browser types the code for that listing
- Then: the answers at once, labelled "by message, not checked". Only where a portal clearly allows the code in the listing itself, and it stands there, the label is "by the person who runs this listing"
- Observable: the answers at once, with that label
- Hero: no
- Status: planned
- Source: completion bar

## BH-030 A claim is not proof

- Given: "Is it really on offer?" was answered yes by message or card
- When: the flat is shown
- Then: "That is a claim, not proof", never "checked"
- Observable: "That is a claim, not proof", never "checked"
- Hero: no
- Status: planned
- Source: completion bar

## BH-031 What stays here

- Given: demands, a budget and three flats are set
- When: any question leaves
- Then: a fixed question holds the flat number and the question, and none of the rest. A free question to a partner's network holds only the question's words, and to Lindenhof Homes the open flat's own number in front, shown whole on the card; code holds a request whose question is longer than 300 characters, holds a run of three or more digits (also joined by a dot, a comma, a space, a slash or a hyphen) that is not the open flat's own reference, address or postcode, holds an "@", or holds the name, street or reference of any other flat of the visitor. A held request shows no card, stops partner calls for that turn and names the page's own reason
- Observable: a fixed question holds the flat number and the question, and none of the rest. A free question to a partner's network holds only the question's words, and to Lindenhof Homes the open flat's own number in front, shown whole on the card; code holds a request whose question is longer than 300 characters, holds a run of three or more digits (also joined by a dot, a comma, a space, a slash or a hyphen) that is not the open flat's own reference, address or postcode, holds an "@", or holds the name, street or reference of any other flat of the visitor. A held request shows no card, stops partner calls for that turn and names the page's own reason
- Hero: no
- Status: planned
- Source: completion bar

## BH-032 Copied listing

- Given: the code of one listing stands in another
- When: it is pasted
- Then: "This code belongs to another listing. The text may be copied". It is checked when a flat opens, so it shows for every flat, not only for the first one (BH-363)
- Observable: "This code belongs to another listing. The text may be copied". The check at every flat's opening is held by BH-363
- Hero: no
- Status: planned
- Source: completion bar
- Changed: 1 January 2027, item i, was: the warning was looked for only at the flat that opens right after Search or "+ Add" (D-125)

## BH-033 Card deleted or old

- Given: the owner deleted it, or 30 days are over
- When: the listing is pasted
- Then: no answers, the question goes to "Check at the viewing" (BH-275), no hint of the old ones
- Observable: no answers, the question goes to "Check at the viewing" (BH-275), no hint of the old ones
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: completion bar
- Changed: 31 December 2026, was: "no answers, the message is offered, no hint of the old ones" (D-075)

## BH-034 A floor that is not there

- Given: a listing says 5th floor, the house has 3, nothing else is wrong
- When: "Really on offer?" is opened
- Then: every missing floor up to the listed one stands above the house in pale grey with a thin outline, never amber or red (3 floors and a "5. OG": levels 3, 4 and 5), the listed one told apart by a heavier outline, with "City: 3 floors" and "Listing: 5th floor" in the scene and for a screen reader; both numbers, "Floors are sometimes added. Ask when." No red
- Observable: every missing floor up to the listed one stands above the house in pale grey with a thin outline, never amber or red (3 floors and a "5. OG": levels 3, 4 and 5), the listed one told apart by a heavier outline, with "City: 3 floors" and "Listing: 5th floor" in the scene and for a screen reader; both numbers, "Floors are sometimes added. Ask when." No red
- Hero: yes
- Status: planned
- Source: completion bar

## BH-035 Money before a viewing

- Given: a listing or a reply asks for it, in German or English
- When: it is pasted
- Then: the sentence is quoted and marked, with what to do
- Observable: the sentence is quoted and marked, with what to do
- Hero: yes
- Status: planned
- Source: completion bar

## BH-036 An honest cheap flat

- Given: a low rent inside the rent index, everything else fits
- When: the check runs
- Then: a soft sign, no red, no warning not to pay
- Observable: a soft sign, no red, no warning not to pay
- Hero: no
- Status: planned
- Source: completion bar

## BH-037 No link leaves

- Given: any message Flatwing writes
- When: it is copied
- Then: no address of any site in it
- Observable: no address of any site in it
- Hero: no
- Status: retired
- Source: completion bar
- Removed: 31 December 2026: Flatwing writes no message to an owner any more, so nothing is copied (D-075). What leaves the page with a question is held by BH-031

## BH-038 Unknown site in a listing

- Given: the listing names a site that is not on our list
- When: the ladder is shown
- Then: "address from the listing, not checked", Flatwing does not ask it
- Observable: "address from the listing, not checked", Flatwing does not ask it
- Hero: no
- Status: planned
- Source: completion bar

## BH-039 A pasted reply stays here

- Given: one visitor pasted a reply
- When: another browser asks the same
- Then: no answer
- Observable: no answer
- Hero: no
- Status: planned
- Source: completion bar

## BH-040 A whole pasted page

- Given: select all, copy, paste, with menu, ads and similar flats
- When: it is read
- Then: the fields of this flat only, each next to the line it came from, and a way to correct it
- Observable: the fields of this flat only, each next to the line it came from, and a way to correct it
- Hero: no
- Status: planned
- Source: completion bar

## BH-041 "That is not what it says"

- Given: a hard sign is shown
- When: the visitor corrects the field
- Then: the sign is gone, the ranking follows, the correction is kept
- Observable: the sign is gone, the ranking follows, the correction is kept
- Hero: no
- Status: planned
- Source: completion bar

## BH-042 A floor that is not there, and more

- Given: the same listing also asks for money before a viewing, or the company says "not ours"
- When: the second sign arrives
- Then: the missing floors turn red, "Don't pay and don't send your ID"
- Observable: the missing floors turn red, "Don't pay and don't send your ID"
- Hero: yes
- Status: planned
- Source: completion bar

## BH-043 An honest warning

- Given: the page of a city-owned company warns about fraud, WhatsApp and commission
- When: it is pasted
- Then: no sign at all
- Observable: no sign at all
- Hero: no
- Status: planned
- Source: completion bar

## BH-044 A photo of a plan

- Given: a phone photo leaning up to 30 degrees
- When: the four corners are set
- Then: walls and rooms, and a line that says if the bar, printed dimensions that agree with each other or the listed size gave the scale, in this order of trust
- Observable: walls and rooms, and a line that says if the bar, printed dimensions that agree with each other or the listed size gave the scale, in this order of trust
- Hero: no
- Status: planned
- Source: completion bar

## BH-045 Desk, a company's own address

- Given: a domain, e-mail address or link of one of the six, or one a company's site names
- When: it is checked
- Then: whose it is, in plain words, with sources and dates, and no word that a message or an offer is real
- Observable: whose it is, in plain words, with sources and dates, and no word that a message or an offer is real
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-046 Desk, a trick address

- Given: a value made to look like a company's: a second address, another host behind an @, a mail link with cc, bcc or to
- When: it is checked
- Then: never "a company's own": another host is named as it is, or the value is not judged
- Observable: never "a company's own": another host is named as it is, or the value is not judged
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-047 Desk, a long paste

- Given: more than 300 characters in the field
- When: Check is pressed
- Then: the whole value is refused, never a cut part of it, and the answer says it is too long
- Observable: the whole value is refused, never a cut part of it, and the answer says it is too long
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-048 Desk, what is typed stays

- Given: the desk's page is open
- When: the visitor types in the field or presses Check
- Then: nothing is sent, loaded or opened, and no typed text becomes markup
- Observable: nothing is sent, loaded or opened, and no typed text becomes markup
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-049 Desk, not listed

- Given: an address that is not on the companies' pages
- When: it is checked
- Then: a reason to ask the company through its contact page, never a verdict
- Observable: a reason to ask the company through its contact page, never a verdict
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-050 Desk, what a company says

- Given: one of the six companies
- When: it is read, on the page or by an agent
- Then: each statement with its source and date, what was not found said as such, and "unofficial" every time
- Observable: each statement with its source and date, what was not found said as such, and "unofficial" every time
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-051 Desk, easy to read

- Given: the desk's page on a phone or a desktop, in light or dark
- When: a company, an answer or the assistant is read
- Then: only Check is amber, no text is under 14 px, and no name or checked value is cut off
- Observable: only Check is amber, no text is under 14 px, and no name or checked value is cut off
- Hero: no
- Status: planned
- Source: taste board, statement 6, and the review of pull request 18

## BH-054 Desk, what another site can call

- Given: another site, or its agent
- When: it reads the desk's agent files or calls its bridge
- Then: it finds the two reads and nothing else, with the same answers and answer words as the desk's own assistant
- Observable: it finds the two reads and nothing else, with the same answers and answer words as the desk's own assistant
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-055 Desk, the assistant's start

- Given: the desk's page with its assistant
- When: the page opens
- Then: the network its hocon file describes runs on the free relay without a key, a key is asked for only when there is no such relay, and the page works without the assistant
- Observable: the network its hocon file describes runs on the free relay without a key, a key is asked for only when there is no such relay, and the page works without the assistant
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Landlords desk"

## BH-057 Rent check, the official range

- Given: the cold rent, the size, the location class, the year of building and the part of the city
- When: the rent is held against the Berliner Mietspiegel 2026
- Then: the range of its rows, the distance to it and the figure 10 percent above, each with rows, page, source and date, and never a verdict. For a year built of 2014 or later (listed, said by a person or the city's), also a listed one beside older block data, the answer itself says that the 10 percent rule probably does not apply (§ 556f BGB), because the page does not know the date of the first letting. A listed year after 2024 gets no range and no 10 percent line, only "Built <year>. The official rent table does not cover it." (Quân, 1 January 2027, D-128) For a year built of 2014 or later the figure 10 percent above is not said or shown, the rent never leads the headline, and the panel says first: "For a new house the rent cap probably does not apply." (Quân, 1 January 2027)
- Observable: the range of its rows, the distance to it and the figure 10 percent above, each with rows, page, source and date, and never a verdict. From 2014 on, "probably does not apply" with § 556f BGB and that reason stands in the answer, not only in a folded row, also where the table gives no range; before 2014 nothing changes. From 2014 on no 10 percent figure: `sites/flatwing/flows/rent_new_house.test.mjs` (Quân, 1 January 2027)
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Rent check"

## BH-058 Rent check, something is not known

- Given: an answer is missing, or the table is not for this flat
- When: the rent is checked
- Then: the widest range over all rows that could apply and what would narrow it, or a plain reason and no range; nothing is guessed. For a listed year after 2024 the reason is "Built <year>. The official rent table does not cover it." (Quân, 1 January 2027, D-128) A listed year later than the city's data of the block (2015) is counted alone: "Counted with <year>, the year in the listing, not checked", and "the year built is not known" is not said beside it. A listed year up to 2015 that the block does not have leaves both possible (Quân, 1 January 2027)
- Observable: the widest range over all rows that could apply and what would narrow it, or a plain reason and no range; nothing is guessed
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Rent check"

## BH-059 Rent check, asking rents nearby

- Given: the visitor agreed to ask GUTHMANN
- When: the asking rents of the district are read
- Then: only the district's id leaves, the figures carry their source and date, and when nothing comes there is a plain reason
- Observable: only the district's id leaves, the figures carry their source and date, and when nothing comes there is a plain reason
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Rent check"

## BH-060 Never kept

- Given: flats, an AI key, a picture of a plan and a conversation on the page
- When: the storage is read back as text
- Then: the flats are there; no key, no picture, no text of the conversation
- Observable: the flats are there; no key, no picture, no text of the conversation
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

## BH-061 Remember my flats

- Given: the first flat of his own is added
- When: the page asks "Remember my flats on this device?"
- Then: it asks once. Without a yes the flats go when the tab is closed, with it they stay in this browser. In All flats the line about what is kept offers "Remember my flats on this device" and, beside it, "Clear my data on this device" (BH-064)
- Observable: it asks once. Without a yes the flats go when the tab is closed, with it they stay in this browser. In All flats the line about what is kept offers "Remember my flats on this device" and, beside it, "Clear my data on this device" (BH-064)
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: the builder's words of 25 December 2026, "Remember and continue"
- Changed: 31 December 2026, was: "it asks once. Without a yes the flats go when the tab is closed, with it they stay in this browser" (D-073). The button beside "Remember my flats on this device" was called "Forget everything on this device"

## BH-062 Coming back

- Given: kept flats with open questions
- When: the visitor returns
- Then: one line with the number of open questions. No request before the press, then one consent card for each site, and what is new in one line each
- Observable: one line with the number of open questions. No request before the press, then one consent card for each site, and what is new in one line each
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

## BH-063 Old figures

- Given: a flat whose city figures are older than 30 days
- When: it is opened
- Then: the day of the figures and an offer to read them again. The old ones stay until the press, then the page says what changed
- Observable: the day of the figures and an offer to read them again. The old ones stay until the press, then the page says what changed
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

## BH-064 Forget everything

- Given: any state, also right after a reload or with blocked storage
- When: "Clear my data on this device" in More is pressed and confirmed
- Then: nothing this site wrote is left, the kept houses and the AI key too, and the start screen says so. There is no Undo
- Observable: nothing this site wrote is left, the kept houses and the AI key too, and the start screen says so. There is no Undo
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 31 December 2026 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: the builder's words of 25 December 2026, "Remember and continue"
- Changed: 31 December 2026, was: When ""Forget everything on this device" is pressed and confirmed", Then "nothing this site wrote is left, the kept houses too, and the start screen says so" (D-073)

## BH-065 Storage blocked

- Given: a browser whose storage is blocked, missing or full
- When: the page is used
- Then: everything works as without it, and the page says once that nothing is kept
- Observable: everything works as without it, and the page says once that nothing is kept
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

## BH-070 Try it as the owner

- Given: a sample flat WS-101, WS-102 or WS-103
- When: the trial form on the answers site is filled and sent
- Then: a trial card that is marked as not from a real owner, ends after one day and never becomes a real card; if it cannot be made, the form says why in English and German
- Observable: a trial card that is marked as not from a real owner, ends after one day and never becomes a real card; if it cannot be made, the form says why in English and German
- Hero: no
- Status: planned
- Source: review of pull request 19

## BH-071 The page of a card

- Given: the link of a card, /c/<code>#<listing number>
- When: it is opened, or the number is typed
- Then: the answers with their date and kind; a wrong code, a wrong number, an old and a deleted card look the same; an empty or malformed number keeps the form and nothing is asked
- Observable: the answers with their date and kind; a wrong code, a wrong number, an old and a deleted card look the same; an empty or malformed number keeps the form and nothing is asked
- Hero: no
- Status: planned
- Source: review of pull request 19

## BH-072 The link and the QR code of a card

- Given: a card was made or its page is open
- When: the owner or a reader wants to pass it on
- Then: the link of the card page, its QR code and a copy button, without the delete key, and the words that they belong into a listing only where the portal clearly allows it; on a done screen the QR code and the link stand under a closed "More" part that a tap or the keyboard opens (D-028), and the card page shows them at once
- Observable: the link of the card page, its QR code and a copy button, without the delete key, and the words that they belong into a listing only where the portal clearly allows it; on a done screen the QR code and the link stand under a closed "More" part that a tap or the keyboard opens (D-028), and the card page shows them at once
- Hero: no
- Status: planned
- Source: review of pull request 19

## BH-073 The rent questions of a card

- Given: an owner makes or changes a card, or tries it on a sample flat
- When: she answers the optional block for the rent check: year built, furnished, an exception to the rent cap
- Then: only the fixed codes or a year from 1850 to this year are taken, a card with only these is valid, and check_unit and the card page give them back
- Observable: only the fixed codes or a year from 1850 to this year are taken, a card with only these is valid, and check_unit and the card page give them back
- Hero: no
- Status: planned
- Source: plan part C

## BH-074 One question, at most one card

- Given: a question of the visitor to the assistant
- When: the model wants to ask a company or another site, once or again and again
- Then: at most one consent card, which names every company it would ask, and no card where nothing can be sent; after a no nothing more is asked for that question; every request to other_sites holds the visitor's question word for word; a question to Lindenhof Homes about the open flat carries that flat's own number in front ("About flat WS-101: ..."); what a partner's network gets is the visitor's own question word for word, whatever the model wrote; a partner's answer over 1,500 characters is cut at the end of a line or of a sentence and a list line is kept whole or left out; a table in it is shown as plain lines without pipes; on a flat the figures under the answer are that flat's alone; where the guide did not call other_sites, the page calls it itself when, on any flat, the text holds a question mark, the page has no line and no topic for it and no action of the guide returned ok, a read keeping nothing back (or when the page writes "No source here says ..." about a flat of a partner company, on All flats when one flat is such a company's, and here too no action of the guide returned ok); no list of words decides it; other_sites calls a partner or nobody, and a card shows only for a partner; a partner's reply that is a tool call written as text is no answer, and the block says that the partner's site gave no answer in words; where other_sites calls nobody, none of its words are shown and the guide's answer stands alone; where a hand-over the page started ends in a partner's answer, the guide's words from before it are not shown; where that call cannot run the guide's answer is shown with a line of the page that says why, no line of the page then splits the first paragraph of the guide's answer, and where no partner is then asked a line of the page says so only if the page wrote "No source here says ..."; a company's network gets no card and no request while the open flat is not one the company lets; where the question has topics, no card for a fact outside them unless the question names that fact itself (a viewing or coming to see it, whether it is still free, heating or gas, an animal, the bedroom or the yard, furniture), so a question about children and a bicycle raises no pets and no bedroom card; a question with no topic leaves the one card to the model; the verbs and words of asking are never read; every question ends with an answer, on All flats with what each flat's tiles show for the asked topics
- Observable: at most one consent card, which names every company it would ask, and no card where nothing can be sent; after a no nothing more is asked for that question; every request to other_sites holds the visitor's question word for word; a question to Lindenhof Homes about the open flat carries that flat's own number in front ("About flat WS-101: ..."); what a partner's network gets is the visitor's own question word for word, whatever the model wrote; a partner's answer over 1,500 characters is cut at the end of a line or of a sentence and a list line is kept whole or left out; a table in it is shown as plain lines without pipes; on a flat the figures under the answer are that flat's alone; where the guide did not call other_sites, the page calls it itself when, on any flat, the text holds a question mark, the page has no line and no topic for it and no action of the guide returned ok, a read keeping nothing back (or when the page writes "No source here says ..." about a flat of a partner company, on All flats when one flat is such a company's, and here too no action of the guide returned ok); no list of words decides it; other_sites calls a partner or nobody, and a card shows only for a partner; a partner's reply that is a tool call written as text is no answer, and the block says that the partner's site gave no answer in words; where other_sites calls nobody, none of its words are shown and the guide's answer stands alone; where a hand-over the page started ends in a partner's answer, the guide's words from before it are not shown; where that call cannot run the guide's answer is shown with a line of the page that says why, no line of the page then splits the first paragraph of the guide's answer, and where no partner is then asked a line of the page says so only if the page wrote "No source here says ..."; a company's network gets no card and no request while the open flat is not one the company lets; where the question has topics, no card for a fact outside them unless the question names that fact itself (a viewing or coming to see it, whether it is still free, heating or gas, an animal, the bedroom or the yard, furniture), so a question about children and a bicycle raises no pets and no bedroom card; a question with no topic leaves the one card to the model; the verbs and words of asking are never read; every question ends with an answer, on All flats with what each flat's tiles show for the asked topics
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A1 (D-029)

## BH-075 A known fact is not asked for

- Given: a fact the page knows, from any source, also from the listing's own words
- When: the model wants to ask for it
- Then: no card, whatever the visitor's words; the model is told the known value and its source, and the answer uses it. A viewing date or time the listing names is known; one by arrangement is not. A question to all flats asks only about the flats that do not know the fact
- Observable: no card, whatever the visitor's words; the model is told the known value and its source, and the answer uses it. A viewing date or time the listing names is known; one by arrangement is not. A question to all flats asks only about the flats that do not know the fact
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A1 (D-029)

## BH-076 The assistant answers with what the tiles show

- Given: a flat whose tiles show figures, one flat or All flats
- When: a question in English or German about Kitas, a school, children, groceries, a park, the safety of the area or a bike, one or two topics at once
- Then: the page's lines give the figure the tile shows, with its source in plain words and its date, and the model gets the figures of the asked topics only; a question whether a district, a street, a place to live or walk, or which flat is safe is not the scam question, while one that names money, papers, a signature or the people behind the offer stays it, and one that asks about the area and about money in two parts gets both; on All flats a bike room is answered as unknown, not by bike theft; parking is no park, and Rad inside another word is no bike; a flat with a hard warning gets no figure; a sample's nearest shop is one figure for the tile, the answer, the comparison and the ranking; a broad question (would this place work for us) gets the lines of its topics first and then the night, the cost or the way, three lines in all
- Observable: the page's lines give the figure the tile shows, with its source in plain words and its date, and the model gets the figures of the asked topics only; a question whether a district, a street, a place to live or walk, or which flat is safe is not the scam question, while one that names money, papers, a signature or the people behind the offer stays it, and one that asks about the area and about money in two parts gets both; on All flats a bike room is answered as unknown, not by bike theft; parking is no park, and Rad inside another word is no bike; a flat with a hard warning gets no figure; a sample's nearest shop is one figure for the tile, the answer, the comparison and the ranking; a broad question (would this place work for us) gets the lines of its topics first and then the night, the cost or the way, three lines in all
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A2 (D-030)

## BH-077 What nobody knows is said

- Given: a bike room, a cellar or a lift that no listing and no answer names, or a figure that is not there
- When: the visitor asks for it
- Then: one sentence says that it is not known and names who can tell; a missing figure is said as missing or still on its way, and no figure is made up
- Observable: one sentence says that it is not known and names who can tell; a missing figure is said as missing or still on its way, and no figure is made up
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A2 (D-030)

## BH-078 Short answers, the direct one first

- Given: a question to the assistant
- When: the answer is shown
- Then: a warning about paying or sending an ID stands above everything; where the page answers the question with its own fact line that line comes first, else the first sentence is the direct answer; then at most three reasons with figures, the page's own lines where it knows the fact; then one next step; no line of the page is said twice, the first letter is upper case; a sentence of the model that holds a number (thousands marks taken out, a decimal comma read as a point), whatever stands around it, or a name of a place, stop, shop or street from the page's data, that a line of the page holds is not shown, and where nothing of its words is left the page's lines stand alone; a model text with a tool or agent name (compared without backslashes) followed in the same line by an opening bracket or an argument word, or in another form of a call (braces, a tag, a code fence, "=" or a method), is not shown at all, and where nothing else is left the page says that the assistant gave no answer of its own; the guide adds no warning about paying by itself; on a question about the flat as a whole, a night figure nobody asked for is one sentence; in the list of figures the open flat comes first; where a tool that would set a pin or add a listing failed, the page says that it was not done; no tool, layer or web address and no "the tile says", while the panel and the figures card keep the full source
- Observable: a warning about paying or sending an ID stands above everything; where the page answers the question with its own fact line that line comes first, else the first sentence is the direct answer; then at most three reasons with figures, the page's own lines where it knows the fact; then one next step; no line of the page is said twice, the first letter is upper case; a sentence of the model that holds a number (thousands marks taken out, a decimal comma read as a point), whatever stands around it, or a name of a place, stop, shop or street from the page's data, that a line of the page holds is not shown, and where nothing of its words is left the page's lines stand alone; a model text with a tool or agent name (compared without backslashes) followed in the same line by an opening bracket or an argument word, or in another form of a call (braces, a tag, a code fence, "=" or a method), is not shown at all, and where nothing else is left the page says that the assistant gave no answer of its own; the guide adds no warning about paying by itself; on a question about the flat as a whole, a night figure nobody asked for is one sentence; in the list of figures the open flat comes first; where a tool that would set a pin or add a listing failed, the page says that it was not done; no tool, layer or web address and no "the tile says", while the panel and the figures card keep the full source
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A3 (D-030, D-037)
- Changed: 31 December 2026, was: "where a tool that would write a message, set a pin or add a listing failed, the page says that it was not done" (D-075)

## BH-079 Bars and pubs are from OpenStreetMap

- Given: a street the city did not calculate, with bars or pubs near
- When: the tile, an answer or the model's page data names them
- Then: their source is OpenStreetMap with its date, and the city's noise source stands apart from it
- Observable: their source is OpenStreetMap with its date, and the city's noise source stands apart from it
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A3 (D-030, D-037)

## BH-080 An answer without the model

- Given: no model answer: the free amount is used up, an error, or a model that writes nothing
- When: the visitor asks a question
- Then: the page works out no yes, no or "it depends" from the words of the question: after the warning about paying (a flat with a hard sign), one sentence says that the AI model gave no answer and that what follows is what this page knows; then at most three lines of the page for the topics asked, or with no topic what the page shows first; then one next step. Where the page has no line, one sentence says what it does not know and who can tell. Where the model writes nothing, nothing was refused or failed, and the page has lines with a fact of the flat or the flats, of a topic asked or not, the warnings and those lines stand alone, with no sentence about the model and no next step
- Observable: the page works out no yes, no or "it depends" from the words of the question: after the warning about paying (a flat with a hard sign), one sentence says that the AI model gave no answer and that what follows is what this page knows; then at most three lines of the page for the topics asked, or with no topic what the page shows first; then one next step. Where the page has no line, one sentence says what it does not know and who can tell. Where the model writes nothing, nothing was refused or failed, and the page has lines with a fact of the flat or the flats, of a topic asked or not, the warnings and those lines stand alone, with no sentence about the model and no next step
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A3 (D-030, D-037)

## BH-081 How a panel is spaced and closed

- Given: an open panel, or the form that adds a flat
- When: the visitor reads it and closes it
- Then: its blocks stand one gap apart, from their container; it closes with the × or with Escape; after Escape the focus goes back to the button that opened it (for the assistant's panel also after its ×, to the question box when a sent question opened it); a card that waits for a yes or a no is not answered by Escape
- Observable: its blocks stand one gap apart, from their container; it closes with the × or with Escape; after Escape the focus goes back to the button that opened it (for the assistant's panel also after its ×, to the question box when a sent question opened it); a card that waits for a yes or a no is not answered by Escape
- Hero: no
- Status: planned
- Source: order of 28 December 2026, part A

## BH-082 A listing PDF gives only this flat's facts

- Given: a listing saved as PDF with a text layer
- When: its words are read on the device
- Then: a pair, tile row, address line or own-section heading is read line by line on the first page; reading stops at the first other line; a fact that two labels name is not read and the values that were read under that label's strict form are given as candidates; nothing else on the line or tile row that names it again is taken and reading stops there; a value with anything beside or under it that changes it is not read; an address is only suggested, from the register of streets; a line over 300 characters or a word over 60 is not read; nothing else of the page leaves the module
- Observable: a pair, tile row, address line or own-section heading is read line by line on the first page; reading stops at the first other line; a fact that two labels name is not read and the values that were read under that label's strict form are given as candidates; nothing else on the line or tile row that names it again is taken and reading stops there; a value with anything beside or under it that changes it is not read; an address is only suggested, from the register of streets; a line over 300 characters or a word over 60 is not read; nothing else of the page leaves the module
- Hero: no
- Status: planned
- Source: floor plan order of 27 December 2026, part 3; rulings of the lead of 28 December 2026

## BH-085 Between the flat and its building

- Given: a flat with a floor plan, a sample or an added address
- When: the picture goes from the building into the flat or back, by day or by night
- Then: at every moment of the flight the storeys below the flat are drawn; walls and furniture throw no shadow until the picture is more than 0.6 of the way into the flat, so no room is seen on the wall of the next building; inside the flat the shadows stay; with less motion there is no flight
- Observable: in the middle of the flight the building below the flat's floor is in the picture, and switching the shadows of the walls and furniture off would change no pixel
- Hero: no
- Status: planned
- Source: order of 28 December 2026, afternoon, part A

## BH-083 The question decides the picture

- Given: a flat is open
- When: a question is opened
- Then: night noise turns the picture to night, the sun and every other question show it by day, rooms opens the flat model, way to centre shows the map. There is no Flat, House, City switch
- Observable: night noise turns the picture to night, the sun and every other question show it by day, rooms opens the flat model, way to centre shows the map. There is no Flat, House, City switch
- Hero: no
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040)

## BH-088 Light and dark

- Given: the start page, All flats or a flat
- When: the page is looked at
- Then: the start page and All flats are always night. A flat has one floating button that switches light and dark and opens nothing; what it chose lasts until the question changes, and on the sun question it is hidden
- Observable: the start page and All flats are always night. A flat has one floating button that switches light and dark and opens nothing; what it chose lasts until the question changes, and on the sun question it is hidden
- Hero: no
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040)

## BH-084 The nine tiles

- Given: a flat is open
- When: its page is looked at
- Then: nine tiles replace the row of question buttons: Cost, Night noise, Sun, Rooms, Way, Safety, Groceries, Kitas, Park. Each tile: name, value, small picture. Three in a row, no sideways scrolling (BH-350). A tap opens the answer directly under that row (BH-089). The tiles get no arrow and no hint
- Observable: the HTML of `flatView`: one group with `aria-label="Questions about this flat"` holds nine `button` with `data-action="panel"` and, in this order, the `data-id` money, night, sun, rooms, work, safety, food, kids, green. Each button holds its name, its value in `b` (BH-351) and one small picture with `aria-hidden="true"`; `aria-pressed` is "true" on the open one alone. With a question open, its panel stands inside the group, directly after the last tile of the open tile's row (the third, the sixth or the ninth button) and before the next tile. The group holds no arrow, and no line of the page explains the tiles. The class `qrow` is gone. A flat that still asks "Which one do you mean?" has no tiles, as it had no row
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 1 January 2027 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: Quân's order of 1 January 2027, part 1, item a (D-122; verbatim in `ANSWERS-6.md`); pictures 01 and 03
- Changed: 1 January 2027, item a, was: title "The row of questions", Then "one row of nine buttons stands where the grid was: Cost, Night noise, Sun, Rooms, Way, Safety, Groceries, Kitas, Park, 8 px apart. It scrolls under the edges of the sheet and fades at an edge only while more is hidden there; the open one is black" (D-040, D-041)

## BH-089 All tiles closed, and the same question still open

- Given: no question is open yet, or one is
- When: a flat is opened, another flat, a new one, or one after All flats; and a tile is tapped, once and again
- Then: all tiles are closed when a flat opens, on phone and laptop: "a flat opens on Cost" ends. A tap opens the answer directly under that row, a second tap closes it, one at a time. The open question still goes along from flat to flat, except onto a flat with the scam warning, which opens with every tile closed and the 3D on its house (the question opens again at the next flat without one); a question the visitor closed is not open, and an owner's panel in between changes nothing. With none open the 3D shows the flat by day without coloured blocks, and the capsule shows Cost (BH-086). The rent check still stands as a row in Cost, and while it is open Cost is the open tile. A scam warning is still seen first (BH-356); a headline that warns or says what to do is never hidden, only a plain summary of good facts on a screen under 600 px high
- Observable: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`). After Search opened the first flat: no panel, no tile with `aria-pressed="true"`, and the capsule is the one of Cost. A press on a tile opens its panel; a press on the same tile leaves no panel and no pressed tile; a press on another tile leaves one panel, the other's. With Night noise open, another flat opened by its tab shows Night noise open; after the visitor closed it, the next flat shows none. With no question open the page asks the 3D for the day and for nothing to draw. Not looked at by this test: the picture itself, which only real Chrome shows
- Hero: no
- Status: planned
- Waiting list: this id stands on `docs/agent/waiting-tests.txt` because it is an old behaviour that changed on 1 January 2027 (see "Changed" below), and the new tests of the change wait until it is built. Its status stays "planned"
- Source: Quân's order of 1 January 2027, part 1, item a (D-122; verbatim in `ANSWERS-6.md`)
- Changed: 1 January 2027, item a, was: title "The same question, still open", Then "the first flat opens on Cost, with the rent check as a row in it; an open question stays open at every flat after it; a scam warning is still seen first; a question the visitor closed is not open, and an owner's panel in between changes nothing; a headline that warns or says what to do is never hidden, only a plain summary of good facts on a screen under 600 px high" (D-040 and the lead's ruling)
- Changed: 2 January 2027, part A, was: "The open question still goes along from flat to flat"

## BH-086 The capsule

- Given: a phone held upright, a flat open
- When: the sheet is drawn down by drag, or with the arrow key
- Then: a floating capsule 72 px high shows the answer of the open question: a small picture, one big line, one small line. With no question open it shows Cost. Its number is the one of the tile and of the panel (BH-351). While the page waits for an owner's agent it says so (BH-361). The round ask button of 72 px stands beside it, clear of the bottom edge and the safe area. The sheet is never closed
- Observable: a floating capsule 72 px high shows the answer of the open question: a small picture, one big line, one small line. With no question open it shows Cost. Its number is the one of the tile and of the panel (BH-351). While the page waits for an owner's agent it says so (BH-361). The round ask button of 72 px stands beside it, clear of the bottom edge and the safe area. The sheet is never closed
- Hero: yes
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040)
- Changed: 1 January 2027, items a, b and h, added: Cost with no question open, the same number as the tile, and the words while an owner's agent is asked (D-122, D-124)

## BH-087 A scam flat's capsule

- Given: a flat with a hard sign
- When: its sheet is at the low stop, whatever question is open
- Then: the capsule says "Don't pay. Don't send your ID." and no number
- Observable: the capsule says "Don't pay. Don't send your ID." and no number
- Hero: no
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040)

## BH-091 The flat is drawn from shared meshes

- Given: a flat with a floor plan, a sample or an added address
- When: the picture goes into the flat or back
- Then: walls and furniture are one instanced mesh per material, in two groups that rise on their own, and floors and openings share meshes too; every part stands where it stood
- Observable: no picture of the flight takes more than 40 draw calls at the graphics card, the shadow pass included
- Hero: no
- Status: planned
- Source: order of 28 December 2026, afternoon, part B (D-055)

## BH-092 No shadow drawing inside a flight

- Given: the camera flies into the flat or back, or between the building and the city
- When: the flight runs
- Then: the shadow map is drawn at its start and at its end, and in between only in the picture where what throws a shadow or the reach of the shadows changes; the sun slider and the moving sun stay live, and no old shadow of the rooms stays on the screen
- Observable: the shadow map is drawn in at most 3 pictures of a flight
- Hero: no
- Status: planned
- Source: order of 28 December 2026, afternoon, part B (D-055)

## BH-093 What a slow machine gives up

- Given: frames have been slow
- When: the camera flies
- Then: trees go first, then streets; the pixel ratio step, from 2 to 1.5 during a flight only, comes after them and only when the page's address carries ratio=flight (off by default, ruling of 29 December 2026); never the building, the flat or an answer; what was given up stays away until the next flat; with less motion nothing changes because there is no flight
- Observable: without ratio=flight the pixel ratio never changes in a flight, however slow the frames; with it the standing picture is at 2, a flight on a slow machine at 1.5, also after the frames got fast again, and the next flat starts at 2
- Hero: no
- Status: planned
- Source: order of 28 December 2026, afternoon, part B (D-055)

## BH-090 Two room names in one found room

- Given: a floor plan in which two room names stand inside one found room
- When: the page's reader looks again between the two names for a thin wall
- Then: where exactly one thin line runs from wall to wall, with at most one doorway in it, the room is split there; otherwise it stays one room with both names and "two rooms, wall not read". No wall is guessed and nothing is sure
- Observable: where exactly one thin line runs from wall to wall, with at most one doorway in it, the room is split there; otherwise it stays one room with both names and "two rooms, wall not read". No wall is guessed and nothing is sure
- Hero: no
- Status: planned
- Source: floor plan order of 28 December 2026, part 1

## BH-094 The flight between two buildings

- Given: a flat is open and another building is chosen, without reduced motion
- When: the picture goes there
- Then: one movement of about 2.2 s on the path of the old flight, so that the city passes below: the camera leaves 250 m towards the new building and rises to a camera distance of at least 430 m at a pitch of 0.42, then it arrives from 310 m away and comes down; it lands softly and the name appears at the end. By night the arrival at a house that was added (not a sample) begins 150 m away, because the drawn city ends before 310 m there. At the change of building the old house goes fully into the haze, the camera changes place inside the haze, and the new house comes out of it: the haze closes in about 0.45 s and opens in about 0.45 s, with soft ends, and the camera keeps moving the whole time. Two houses are never seen at the same time, and no still picture is used. The houses are hidden for 0.4 s at most. The haze has the colour of the sky of that moment (D-120). With "Night noise" open it is a flight at night without a flash of light. The sheet shows the new flat at once. Two flats in one building and the flight down from the city map stay as they were; the first flight from the start page is BH-002 (D-078, D-120)
- Observable: in pictures every 0.1 s, by day and night, on a phone and a laptop: at most four in a row show no house, no picture shows two houses, and at its highest point the camera is at least 430 m away
- Hero: no
- Status: planned
- Source: order of 31 December 2026 on the flight (D-078)

## BH-095 The length of the flight comes from the address

- Given: the page is opened with flight=1.8, 2.2 or 2.6 in its address, or without
- When: the camera flies to another building
- Then: the flight takes that many seconds; without the parameter or with anything else 2.2; the address is read once, at the start
- Observable: the picture stands after that time
- Hero: no
- Status: planned
- Source: order of 31 December 2026 on the flight (D-078)

## BH-096 The last tap wins

- Given: a flight to another building is running
- When: another flat is tapped
- Then: the new flight starts from what is on the screen; nothing queues up
- Observable: no jump and no cut at the tap, the flat tapped past is not waited for
- Hero: no
- Status: planned
- Source: order of 28 December 2026 on the flight (D-058); kept by order of 31 December 2026 on the flight (D-078)

## BH-097 A building that is not ready

- Given: the new building is still being built
- When: it is chosen
- Then: the camera leaves as in BH-094, the old house stays visible and keeps moving slowly, and the flight goes on when the building stands: the haze closes only then, and never a picture stands without movement; after the patience time the flat map takes over. When the building stands, a camera that was held does not go further out: the haze closes from where the camera was held, and the arrival follows. The flight's clock comes back to full speed over about 0.2 s, without a jerk (D-120).
- Observable: consecutive pictures differ while the building is waited for, and the old house is seen in each of them
- Hero: no
- Status: planned
- Source: order of 31 December 2026 on the flight (D-078)

## BH-098 A slow device fades out and in

- Given: frames have been slow, by the measure of BH-093
- When: another building is chosen
- Then: the flight is not used: the old picture fades out to the colour of the haze, then the new one fades in, with the camera already at its end. Two houses are never seen at the same time. This stays the choice until the next flat; one stall does not count. A flight whose mean frame was too slow makes the next switch to another building such a fade, and the one after flies again
- Observable: the old picture is gone before the new one shows, and the new camera stands at its end from its first picture
- Hero: no
- Status: planned
- Source: order of 28 December 2026 on the flight (D-058); order of 31 December 2026 (D-120)

## BH-099 The sheet does not wait for the flight

- Given: a flat is open
- When: another flat is chosen
- Then: the sheet shows the new flat at once
- Observable: the sheet holds the new flat in the frame after the tap
- Hero: no
- Status: planned
- Source: order of 28 December 2026 on the flight (D-058)

## BH-100 Nothing wrong is shown as sure

- Given: a picture of a floor plan sheet
- When: the reader reads it on the device
- Then: a floor, size, count of rooms or single room that it marks sure is the one on the sheet; a sure room is one drawn room by its name and area; the list of rooms is never said to be complete, as a small room without a printed area can be missing or merged into its neighbour; a value with one witness only is read and not checked, and what it cannot read is absent
- Observable: a floor, size, count of rooms or single room that it marks sure is the one on the sheet; a sure room is one drawn room by its name and area; the list of rooms is never said to be complete, as a small room without a printed area can be missing or merged into its neighbour; a value with one witness only is read and not checked, and what it cannot read is absent
- Hero: no
- Status: planned
- Source: floor plan order of 28 December 2026, part 1 and part 6

## BH-101 One call reads the sheet

- Given: a picture of a floor plan sheet
- When: readSheet is called with an OCR reader
- Then: it gives the flat, its rooms, the printed facts, the small map and the compass with no AI model, or no flat and the reason; the reading can be aborted, and the number of second reads is bounded
- Observable: it gives the flat, its rooms, the printed facts, the small map and the compass with no AI model, or no flat and the reason; the reading can be aborted, and the number of second reads is bounded
- Hero: no
- Status: planned
- Source: floor plan order of 28 December 2026, part 1 and part 6

## BH-102 A printed size far from the rooms is not a fact

- Given: a sheet with a scale bar or printed room sides
- When: the printed size does not fit the measured rooms and no unmeasured balcony explains it, or it is above 1.5 times or under half of their total
- Then: the size is left out of the reading; it never gives the walls or rooms their scale while a bar or printed sides do
- Observable: the size is left out of the reading
- Hero: no
- Status: planned
- Source: floor plan order of 28 December 2026, part 1 and part 6

## BH-120 One set of parts
- Given: any panel of a flat, by day or by night, at 390x844, 320x568 or 1280x800
- When: it is shown
- Then: fields are 48 px high with a thin line, closed rows are at least 48 px with one arrow, actions are buttons with a fill and no blue text, what is chosen in a segmented control is black, two controls that are not one group keep 8 px, and the sheet shows at most one amber button
- Observable: the same, measured in the running page (flows/parts_cases_test.mjs) and in the style sheets (flows/parts_css.test.mjs)
- Hero: no
- Status: planned
- Source: order of 28 December 2026, ORDER-PARTS.md parts B and C (D-054)

## BH-170 F1: every claim has its exact words

- Given: a listing text, and a stand-in for the model that gives one claim with true words and one with changed words
- When: the listing reader has answered
- Then: every claim that is handed on has a quote that stands in the listing letter for letter, with a kind and a place from the lists of the contract "Claim from a listing". The claim with changed words is dropped
- Observable: the result of `readListing(text, { model })` in `sites/flatwing/js/listing/read/read_listing.js`: `claims` holds the claim with the true words and no other, and `by` is "model". A run of spaces and line breaks counts as one space
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "each with its exact words from the listing", "every quote verbatim" (D-068)

## BH-171 F1: names and contacts are removed before sending

- Given: a listing, as text or from a PDF, that holds a person's name, an email address, a phone number, other flats and an advert
- When: the text for the model is made
- Then: what is sent is the description of the one flat only. It holds no name, no email address, no phone number, no other flat and no advert. Nothing of the visitor is added to it: no wish, no rent limit and no claim of an earlier reading. The reader has no input for a wish. A name that stands inside a sentence after one of the words Herr, Frau, Familie, Mr, Mrs or Ms is taken out too: the one or two words after it that begin with a capital letter, also with a hyphen, and a "Dr." or "Prof." between them. Code cannot find a name that stands without one of these six words. So the page promises only what code does: the line on the start page speaks of contact details (BH-264)
- Observable: the text that the stand-in for the model receives, for the same listing as text and as the joined words of a PDF's pages (pages joined by an empty line). The flat's own lines are in it. Not in it: a name on a contact line, a name in a closing signature, the email address, the phone number, an advert line ("Werbung: ..."), and the other flat under "Ähnliche Angebote". A name inside a sentence is held too: for "Herr Beispiel zeigt Ihnen die Wohnung.", "Bitte melden Sie sich bei Frau Dr. Muster-Mann.", "Familie Beispiel wohnt im Haus.", "Mr Sample will show you the flat.", "Mrs. Sample has the keys." and "Ask Ms Sample." the text holds none of "Beispiel", "Muster-Mann" and "Sample", and the rest of each sentence is still there ("zeigt Ihnen die Wohnung"). `clean(text)` of `js/listing/read/clean.js` gives the same for the six sentences. A second call hands `readListing` an option `wishes` with a rent limit of 987 €: what the stand-in for the model receives does not hold "987"
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 1 (D-061); answer 1, F1; a name inside a sentence: his ruling C of 31 December 2026 on pull request 84 (D-086)

## BH-172 F1: if the cleaning fails, nothing is sent

- Given: a listing whose cleaning fails: it throws, or a check of its result still finds an email address or a phone number
- When: F1 runs
- Then: nothing is sent to a model, and the page's own reader does the work. The answer says `by: "page"` with one sentence why
- Observable: the cleaning is an input of `readListing` (`clean`), so the test breaks it in three ways: it throws, it leaves an email address, it leaves a phone number. Each time the stand-in for the model is not called; the result has `by: "page"`, a `why` that is not empty, and at least one claim, and every quote stands in the listing
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 1 (D-061)

## BH-173 F1: nothing outside the lists, nothing made up

- Given: a stand-in for the model that gives a claim of an unknown kind and a claim with a place its kind does not allow, and says nothing about the heating
- When: the listing reader has answered
- Then: the claim of the unknown kind is dropped, and the wrong place becomes the first place of its kind. There is no claim about the heating: "not known" is valid and the reader adds nothing of its own
- Observable: the result of `readListing`: a claim of the kind "vibe" is dropped; a floor claim with the place "roof" gets the place "flat"; a pets claim with the place "street side" gets "about you"; the result holds no claim about the heating
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "not known" is a valid answer (D-068); contract "Claim from a listing"

## BH-174 F1: the reader sets no result

- Given: a stand-in for the model that adds a result or a verdict of its own to a claim
- When: the listing reader has answered
- Then: no claim that leaves lane read has a result, a source or a date
- Observable: the result of `readListing`: a claim that the stand-in gave with `result`, `source`, `date` and `verdict` comes back with its quote, kind and place only
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: the model reads and words, code compares and decides (D-068)

## BH-175 F1: the first claim within 2 seconds

- Given: a stand-in for the model that gives its first claim after 1 second and its last after 5 seconds
- When: F1 runs
- Then: the first claim is handed on within 2 seconds of the start, not when the model has finished
- Observable: the stand-in for the model is an async iterable, and `onClaim` of `readListing` gets each claim when it arrives. On the test's own clock `onClaim` has the first claim at 1000 ms; the whole answer, after 5000 ms, holds both claims
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "Goal: first claim within 2 seconds" (D-068)

## BH-176 F1: the free amount is used up

- Given: a free model that answers that the free amount is used up: its call fails with the HTTP status 429 (an error with `httpStatus: 429`)
- When: F1 runs
- Then: the page's own reader does the work. The answer says `by: "page"`, and its `why` says that the free amount is used up
- Observable: the result of `readListing` with that stand-in: `by` is "page"; `why` holds the words "free" and "used up"; there is at least one claim, and every quote stands in the listing
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 7 (D-074)

## BH-177 A link to an owner's site is known

- Given: three pasted links: one whose host is the `domain` or the host of the `page` of the landlord's line in `data/directory.json` (Lindenhof Homes, with `?flat=WS-101`), one to a portal, one to another site that also carries `?flat=WS-101`
- When: each link is read
- Then: the first is read as a link to an owner with an agent, with the directory's line and the flat reference WS-101: `{ kind: "owner", line, ref }`. The portal is read as a portal (`{ kind: "portal" }`) and the other site as before (`{ kind: "other" }`); no site is fetched to find this out. The host of the link must be exactly the line's `domain` or exactly the host of its `page`. A host that only looks like it is not that owner: a longer name that ends with it (a name in front, with a dot or a hyphen), a longer name that begins with it, or the owner's name in front of an "@". Such a link is read as before (`{ kind: "other" }`). An owner is a line of the directory with `kind: "landlord"`: a link to another line (the guide, the desk, the answer cards) is not an owner's
- Observable: the result of `readLink(text, directory)` in `js/read_input.js` with the directory's lines given to it, for both forms of Lindenhof's link, and a stand-in for fetch that is never called. Four look-alike links, made from the owner's `domain` and from the host of its `page`, each with `?flat=WS-101`: the host with `.evil.example` behind it, the host with `evil-` in front of it, the host with `www.` in front of it, and the host in front of `@evil.example`. All four give `{ kind: "other" }`. The link of the guide's line (`kind: "guide"`) with `?flat=WS-101` is not read as `kind: "owner"`. Which kind it gets, and the links of the desk and of the answer cards, are not looked at by this test
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4: "match the link against data/directory.json too. No other site is fetched"; answer 5 (D-072)

## BH-178 F1: a model that hangs or fails

- Given: a listing, a sample's too, and a model that does not do its work in another way than "used up": one that never gives a claim, one that cannot be reached (the call throws, with no HTTP status), one that fails with the HTTP status 500, and one that gives one claim and then nothing more
- When: F1 runs
- Then: the wait has a time limit of 6 seconds without a claim, counted from the start and again from each claim. When it is over, or when the call fails, the page's own reader does the work for the whole listing, as for "used up" (BH-176). The answer says `by: "page"`, and its `why` says that the AI model did not answer. The model is not waited for after that, and a claim that comes late is not used. The limit is 6 seconds. It rests on the measurement of 31 December 2026 (`.claude/worktrees/_preview-keep/phase/measure-22.md`): ten calls to the free model with the three sample texts. The first complete claim came after 0.77 seconds in the middle (the median). Nine of the ten calls gave it within 1.5 seconds. One of ten took longer than 6 seconds: 36.6 seconds, so no limit up to 10 seconds would have saved that call
- Observable: `MODEL_WAIT_MS` of `sites/flatwing/js/listing/read/read_listing.js` is 6000, and it is the default of the option `waitMs` of `readListing(text, { model, waitMs })`. With a short limit of the test's own (`waitMs: 20`) and the four stand-ins: `by` is "page"; `why` holds the words "AI model" and "did not answer"; there is at least one claim, and every quote stands in the listing. For the stand-in that never gives a claim the result is there within 1 second
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 7 (D-074); the time limit: ruling of the lead of 31 December 2026, after round 1 of pull request 84; the number: Quân's ruling of 31 December 2026 on choice 22, "measure before you fix the number", "10 seconds at most" (D-092); 6 seconds: his ruling of 31 December 2026 after the measurement, "6 seconds stays" (D-110)

## BH-179 F1 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; a stand-in for the listing reader's model only, which hands back as claims the lines of each listing that the table names under F1, with the table's quote, kind and place
- When: F1 is worked out for each sample by the lanes' real functions: `readListing` of lane read, `checkClaims` of lane check and `pinsOf` of lane world
- Then: on the three samples "Read the listing" gives exactly the results of the expected table: for every line of F1 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. For a claim these fields are its quote, kind, place, result, source and date, and whether it has a pin on the building. A key of a line that begins with `page_` belongs to the page and is held by BH-316, not here: the page's words for a rent are such keys. Since Quân's rulings of 31 December 2026 no line of F1 is open. The size claims say "ask", because the plan of a sample has no scale of its own (BH-332). The rooms claims fit, by the sample's plan: 3, 3 and 4 rooms in the German sense (BH-333). The floor claims of WS-101 and WS-103 fit, by the register's 5 and 20 floors, read on 31 December 2026 (BH-181). The heating claims fit on WS-102 and WS-103 and say "ask" on WS-101, where the block uses 76 percent gas (BH-334). The rent claims follow BH-336. For example WS-102, "Etage: 5. OG": floor, differs, 3 floors, the register. WS-102's sentence about the copy of the ID is "not allowed", with the thing that F4 gives for it, and has no pin, because it is about you. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-179 on the three samples Read the listing gives exactly the results of the expected table" in `sites/flatwing/js/listing/read/bh_179_samples.test.mjs`. It reads the table's lines under `F1` of each sample. `readListing(text, { model })` gets the sample's own text; `checkClaims(claims, data)` gets what the page holds for the sample, the things of F4's lines and `mayAsk` of `js/tasks/stages.js`, and no rent limit. `data.city` has the four keys that the contract "Claim from a listing" names (`house`, `ages`, `range`, `heat`), and `data.plan` is the sample's plan as `planForCheck` gives it (BH-335); `pinsOf` gets the checked claims. Lane read takes this id off the waiting list when lanes check and world have built their parts
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."; the cells that were open: his rulings of 31 December 2026 at about 12:10, "THE OPEN CELLS" (D-112 to D-116)

## BH-180 F1: code gives every claim one of five results

- Given: claims from the reader, and what the page holds for the flat: the city data, the plan and the visitor's wishes
- When: lane check has checked them
- Then: every claim has exactly one of "fits", "differs", "ask", "too early" and "not allowed", set by code. "Too early" and "not allowed" are given only to a claim of the kind "asks for" (BH-185). The same claims with the same data give the same results, and no model is called
- Observable: the result of `checkClaims(claims, data)` in `sites/flatwing/js/listing/check/check_claims.js` for the 13 claims of the fixture, called twice: the same claims in the same order, each with one of the five results, and both results are equal. `data` is `{ city, plan, wishes, things, mayAsk }`; the function takes no model
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "Code checks each claim against the city data, the plan and the visitor's wishes: fits / differs / ask / too early" (D-068); the fifth result: his ruling D of 31 December 2026 on pull request 84, ""Too early" only where a later stage allows it" (D-087)

## BH-181 F1: a claim held against the city data

- Given: a listing that says "Etage: 5. OG" for a building with 3 floors in the city's register (the sample WS-102), and a listing that says "Etage: 2. OG" for a building with 5 floors
- When: the claims are checked
- Then: the first floor claim has "differs" and the second has "fits". Each carries the register as its source, with the register's date
- Observable: the result of `checkClaims` for both: `source` is the register's name as the page holds it, and `date` is the register's date
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1 (D-068); contract "Claim from a listing"

## BH-182 F1: a claim held against the plan

- Given: a listing that says "Zimmer: 3", with a plan whose rooms were all read and that has 2 rooms; with a plan whose rooms were not all read; with no plan
- When: the claim is checked
- Then: with the first plan it has "differs" and the source "your floor plan". With the other two it has "ask": a plan that cannot decide is not a reason for "fits" or "differs". The rooms of the plan are the rooms in the German sense, as BH-335 counts them, and BH-333 names two more cases that say "ask": a half room and an unclear room
- Observable: the result of `checkClaims` for the three; the plan is given as `{ rooms: 2, all_rooms_read: true }`, as `{ rooms: 2, all_rooms_read: false }` and as null
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1 (D-068); contract "Claim from a listing"

## BH-183 F1: a claim held against the visitor's wishes

- Given: a listing that says "Kaltmiete: 1.080 €", with a visitor whose rent limit is 900 €, and with one whose rent limit is 1,200 €
- When: the claim is checked
- Then: with the limit of 900 € it has "differs", with the limit of 1,200 € it has "fits". Both carry the source "your wish". A claim that was held against a wish is for the visitor alone: it has no evidence, and no "Clear this up" stands at it (BH-187, BH-285)
- Observable: the result of `checkClaims` for both; the rent limit is given as `wishes.rent_limit`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1 (D-068); contract "Claim from a listing"

## BH-184 F1: nothing to hold against it means "ask"

- Given: a claim about pets, and a claim that the flat is quiet for a street that the city did not calculate
- When: the claims are checked
- Then: both have "ask", never "fits" for lack of data. The claim about pets has no source and no date
- Observable: the result of `checkClaims` for both: the pets claim has "ask" and neither `source` nor `date`; the claim "Ruhige Lage", with a night noise figure that is null ("This street is not calculated."), has "ask"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "not known" is a valid answer (D-068); contract "Claim from a listing"

## BH-185 F1: what an owner asks for is held against the stage table

- Given: five claims of the kind "asks for": a copy of the ID, a proof of income, a contact, a question about religion, and a thing the table does not cover. A claim has only its six fields, so the thing that F4 recognised in each is handed in beside the claims, as `data.things` (the claim's quote, then the thing's key), and the stage table of lane tasks as `data.mayAsk`
- When: the claims are checked
- Then: each result follows the table's answer for the stage "viewing" (BH-220). "Allowed" gives "fits": the contact. "Not yet" gives "too early": the proof of income, which a later stage allows. "Not allowed" and "not at viewing" give "not allowed": the question about religion, and the copy of the ID. "Not covered" gives "ask". So "too early" stands only where a later stage allows the thing. The source of every result but "ask" holds the file's name and the page of its row
- Observable: the result of `checkClaims` with a stand-in for the table: invented answers under the keys `id_copy`, `proof_of_income`, `contact` and `religion` of `THINGS`, and a fifth key that the table lacks. The five results are "not allowed", "too early", "fits", "not allowed" and "ask"; lane check decides none of them by itself. On the page the integration lane hands in `mayAsk` of lane tasks and the things of F4, with the keys of `THINGS` (BH-220)
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1 and F4 (D-068); contract "What an owner may ask for, by stage"; his ruling D of 31 December 2026 on pull request 84 (D-087)

## BH-186 F1: every result keeps its source

- Given: all claims of the fixture, checked
- When: the results are looked at
- Then: every claim with "fits", "differs", "too early" or "not allowed" has a source. Its date is a day (year-month-day) or a year, or null when the source has none
- Observable: every claim in the result of `checkClaims` for the whole fixture, with data that gives at least one "fits", one "differs", one "too early" and one "not allowed"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "Every claim keeps its source" (D-068)

## BH-187 F3: the evidence of a claim that differs

- Given: a claim with "differs" (the floor claim of BH-181) and a claim with "fits"
- When: the evidence is asked for
- Then: the first gives its quote, its kind, one plain sentence that says what the data says, the source and the date. The sentence is one sentence with its full stop at the end; for the floor claim it holds "3 floors". The second gives no evidence. What the visitor wishes never leaves the device (BH-031). So a claim that was held against a wish (its source is "your wish", BH-183) gives no evidence, also when it differs, and a claim with the place "about you" gives none. A claim of the kind "rent" gives none either, whatever it was held against: the listing states its own rent, so there is nothing to contradict, and F6 is the place for it (BH-315). The sentence says only what the city data or the plan says: it never holds a figure of the visitor's wishes
- Observable: the result of `evidence(checkedClaim, data)` in `sites/flatwing/js/listing/check/which_fits.js`: `{ quote, kind, data, source, date }` for the first, null for the second. Null too for the rent claim of BH-183 with the rent limit of 900 € (it differs, its source is "your wish"), and for a claim with the place "about you" that the test marks as "differs". Null too for a rent claim that differs with the official range as its source. With a rent limit of 987 € in `data.wishes`, the evidence of the floor claim does not hold "987"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "Flatwing asks the owner again with the evidence", lane check (evidence) (D-068); no evidence for a rent claim: his ruling B of 31 December 2026 on pull request 84 (D-085)

## BH-188 F3: code says which statement the data fits

- Given: the listing's claim "Etage: 5. OG", the owner's statement that the flat is on the 2nd floor, and a register with 3 floors
- When: both statements are checked by the same code
- Then: the answer is "the owner". The four possible answers are "the listing", "the owner", "neither" and "not known", and no model gives it
- Observable: the result of `whichFits(listingClaim, ownerAnswer, data)` in `sites/flatwing/js/listing/check/which_fits.js`: "the owner"; a second case with no figure in the data gives "not known". With the same register, the claim "Etage: 2. OG" and an owner who says the 5th floor give "the listing", and the claim "Etage: 5. OG" and an owner who says the 4th floor give "neither"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "code says which one the data fits" (D-068)

## BH-189 F3: "does not know this flat" is not a contradiction

- Given: a claim that differs, and the owner's answer `{ ref: "WS-102", known: false }`
- When: the two are given to the same function
- Then: nothing is compared, and the result is that the owner does not know this flat: the function gives "does not know this flat", a fifth answer beside the four of BH-188. No statement of the owner is made up
- Observable: the result of `whichFits` for the claim, that answer and a register with 3 floors
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "Never invent a contradiction" (D-068)

## BH-190 F1: a claim is pinned at its place on the building

- Given: a building with its outline and its floors, a flat on a known floor, and one claim for each place of the list
- When: the pins are worked out
- Then: every claim with a place on the building gets one point on that building: "flat" on the flat's own storey, "street side" and "yard side" on those walls (at most 0.5 m from the wall), "roof" at the top (at most 1 m under the roof's height), "ground floor" at the bottom (under the floor of storey 1), "building" for the whole building. The same claim gets the same point every time, and with an unknown floor "flat" is pinned as "building"
- Observable: the result of `pinsOf(house, floor, claims)` in `sites/flatwing/js/world/pins.js` for a fixture building: `{ pins: [{ claim, at }], aboutYou }`, where `at` is a point in the house's own metres. Each point lies on the building: inside its outline with 0.5 m to spare, between the ground and 1 m above the roof
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "The claim is pinned at its place on the building" (D-068)

## BH-191 F1: a claim "about you" has no pin

- Given: a claim whose place is "about you"
- When: the pins are worked out
- Then: it gets no point on the building. It is handed back as "about you", so that the page can show it beside the picture
- Observable: the result of `pinsOf`: the claim stands in `aboutYou`, and `pins` holds only the other claim of the test
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 2: place on the building or "about you"

## BH-192 F1: the camera stops at a claim and shows its label

- Given: the camera flies to the building, and claims arrive one by one
- When: a claim with a place on the building arrives
- Then: the camera goes to that claim's point and stops there: at most 5 seconds later it looks at exactly that point. A label there holds the claim's exact words. The label holds the page's words for the result once lane check gave one, and none before; the same claim has one label. The page's words are those of BH-242: for a rent claim "above the official range", "inside the official range" or "depends on the year built", and never "differs"; for every other claim the result word itself. A claim "about you" does not move the camera and gets no label
- Observable: `createClaimStops(house, floor)` in `sites/flatwing/js/world/claim_stops.js`, with `add(claim)`, `tick(ms)`, `camera()` and `labels()`, on the test's own clock: the camera's target equals the point that `pinsOf` gives for the claim. For a rent claim with "differs" and the source "Berliner Mietspiegel 2026" the label holds "above the official range" and not the word "differs" (`resultWords` of `js/tasks/claim_words.js`)
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: lane world (camera stop and label) (D-068); a rent never reads "differs": his ruling "Words" of 31 December 2026 on pull request 84 (D-098)

## BH-193 F1: a tap stops the camera

- Given: the camera goes from claim to claim
- When: the visitor taps
- Then: the camera stops where it is and does not move on by itself: its position and what it looks at are the same 20 seconds later. The labels stay
- Observable: `tap()` of `createClaimStops` while the camera is on its way to the next claim; the camera before and after the test's clock runs on 20 seconds
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: lane world ("a tap stops it") (D-068)

## BH-200 F2: Lindenhof's agent answers from its own house rules

- Given: Lindenhof's house rules, of which one speaks of a dog, and the question "I have a dog, do they accept it?" about WS-101
- When: Lindenhof's agent has answered
- Then: the answer is one of yes, yes if, no and a person must answer. It carries the house rule it rests on, quoted word for word, Lindenhof's name and the day
- Observable: the result of `answerQuestion({ ref, question }, { model })` in `sites/lindenhof/owner-answer.js` with a stand-in for the model that picks the rule: `ref`, `known: true`, an `answer` of the four, `rule` equal letter for letter to that rule's text in `HOUSE_RULES` (`sites/lindenhof/house-rules.js`), `by: "Lindenhof Homes"`, and `as_of` the day
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F2 (D-068); contract "Owner agent's answer"

## BH-201 F2: code takes the answer from the rule

- Given: a stand-in for the model that picks a rule whose answer is "no" and says "yes" in its own words; and one rule for each of the four answers
- When: Lindenhof's agent has answered
- Then: code first holds the pick against the question (`about`, `not`, `words` of the rule); a pick that does not fit gets "a person must answer". The rule is quoted, and its answer word stands before it only for one of the rule's own yes/no questions (`asks`): "no" in the first case. Else there is no `answer`. "yes if" always has its condition, and the others have none
- Observable: the result of `answerQuestion` for these five cases, with invented rules handed in as `rules`, each with its `about`, `words` and `asks` and asked with a question of its own that fits it. A condition that the model makes up is thrown away
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: the model reads and words, code compares and decides (D-068)
- Changed: 2 January 2027, part A, was: "the answer is the one of the picked rule", and every invented rule was picked for the dog question

## BH-202 F2: no rule, so a person must answer

- Given: a question that no house rule covers, and a stand-in for the model that picks no rule, or a rule that is not in the house rules
- When: Lindenhof's agent has answered
- Then: the answer is "a person must answer", with the house rule that says who answers then: the one house rule marked `fallback: true`. There is never a yes or a no without a rule
- Observable: the result of Lindenhof's function for both stand-ins
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 2: "always with the house rule it rests on"; contract "Owner agent's answer"

## BH-203 F2: one question back

- Given: a stand-in for the model that wants to ask two questions back (`questions` with two entries)
- When: Lindenhof's agent has answered, and again after the visitor's reply
- Then: the first answer carries one question back, the first of the two, only if it ends with a question mark and the picked rule was used. The answer to the visitor's reply (`reply`) carries none
- Observable: the `question` of both results of Lindenhof's function
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F2: "It may ask one question back" (D-068)
- Changed: 2 January 2027, part A, was: "the first answer carries one question back, the first of the two"

## BH-204 F2: "does not know this flat" is a true answer

- Given: a question about WS-102, a flat that Lindenhof does not manage
- When: Lindenhof's agent has answered
- Then: the answer is `{ ref: "WS-102", known: false }` and nothing else: no answer word, no rule, no question back. Code gives it, and the model is not asked
- Observable: the result of `answerQuestion`, equal to the case `unknown` of `sites/lindenhof/tests/fixtures/owner_answer.json`; the stand-in for the model is not called
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "Lindenhof's true answer is that it does not know this flat" (D-068)

## BH-205 F3: Lindenhof is asked again with the evidence

- Given: a claim about WS-101 that differs, sent with its evidence
- When: Lindenhof's agent has answered
- Then: the answer is one statement about that claim, in one sentence, with the claim's kind, Lindenhof's name and the day. A second sentence of the model is not kept. It says nothing about another flat
- Observable: the result of `answerClaim({ ref, claim }, { model, askSpreeHeat })` in `sites/lindenhof/owner-answer.js`, where `claim` is the evidence of BH-187, with a stand-in for the model that gives two sentences, the second about WS-103
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3, lane owner (answers and the chain) (D-068)

## BH-206 F3: for heating, Lindenhof asks Spree Heat onward

- Given: a claim about the heating of WS-101, whose building is LH-1
- When: Lindenhof's agent has answered
- Then: Lindenhof asks Spree Heat's `building_status` with the building code and nothing else, and its statement names Spree Heat and Spree Heat's day; `onward` is `{ by: "Spree Heat", as_of }` with that day. When Spree Heat does not know the building or does not answer, the statement names Spree Heat, says "does not know" or "did not answer", and names no kind of heating
- Observable: the request that the stand-in for Spree Heat gets (`{ building: "LH-1" }`), and `statement` and `onward` of the result of `answerClaim`. The day stands in the statement as 2026-12-30 or as 30 December 2026
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "For heating, Lindenhof asks Spree Heat onward" (D-068); contract "building_status"

## BH-207 F3: no contradiction is invented

- Given: a claim about WS-102, sent with its evidence
- When: Lindenhof's agent has answered
- Then: the answer is `{ ref: "WS-102", known: false }`. There is no statement, and Spree Heat is not asked
- Observable: the result of `answerClaim`, equal to the case `unknown` of the fixture; the stand-ins for the model and for Spree Heat are not called
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "Never invent a contradiction" (D-068)

## BH-208 F5: whether the owner signs the Wohnungsgeberbestätigung

- Given: the question of step 1 of "Can I register here?" (BH-227), for WS-101 and for WS-102. One house rule of Lindenhof is exactly "You get the signed Wohnungsgeberbestätigung on the day you move in.", and its answer is "yes"
- When: Lindenhof's agent has answered
- Then: the question that reaches Lindenhof is the fixed sentence "Will the owner sign the Wohnungsgeberbestätigung?" and the flat's reference, and nothing else. It asks for no citizenship and no job: the visitor's citizenship group and his move-in date never reach an owner. The group belongs to step 2 and goes to the Ankommen guide only (BH-239). For WS-101 the answer is "yes", by that house rule, quoted letter for letter, with Lindenhof's name and the day, as every answer (BH-200). So "From the owner" says that Lindenhof signs it, with the day (BH-240). For WS-102 it is that Lindenhof does not know this flat
- Observable: the result of `answerQuestion({ ref, question: "Will the owner sign the Wohnungsgeberbestätigung?" }, { model })` for both, with a stand-in for the model that picks that rule. `HOUSE_RULES` of `sites/lindenhof/house-rules.js` holds one entry whose `text` is exactly that sentence and whose `answer` is "yes". The result for WS-101 deep-equals the case `signs` of `sites/lindenhof/tests/fixtures/owner_answer.json`, with `as_of` the day of the run: `{ ref: "WS-101", known: true, answer: "yes", rule: "You get the signed Wohnungsgeberbestätigung on the day you move in.", by: "Lindenhof Homes", as_of }`. A call that also holds `group` and `activity` gives the same result: the stand-in for the model does not receive them, and they stand nowhere in the result
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F5, lane owner (the owner's answer) (D-068); the sentence, and no citizenship and no job: Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095); the house rule and the yes on WS-101: his ruling of about 12:10 the same day, "The open cells", point 4 (D-097)

## BH-209 A link per flat on Lindenhof's page

- Given: Lindenhof's page opened with `?flat=WS-101`, and with `?flat=WS-999`
- When: the page is shown
- Then: with WS-101 the page confirms that flat: its text names WS-101. With WS-999 it says "Lindenhof does not know this flat" and shows no building
- Observable: the result of `flatPage(url)` in `sites/lindenhof/flat-link.js`: `{ ref, known, text, building? }`. For WS-999 `known` is false, there is no `building`, and no building code stands anywhere in the result
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 5 (D-072)

## BH-210 No street at Lindenhof

- Given: Lindenhof's data, its page and its line in Flatwing's directory
- When: they are read
- Then: none of them holds a street or a house number for a flat: no street word followed by a number, and no field named street, address or houseNumber. The flat is invented and gets no real street
- Observable: `sites/lindenhof/unit-data.js`, `sites/lindenhof/index.html` and Lindenhof's line in `sites/flatwing/data/directory.json`
- Hero: no
- Status: waiting. Its test passes today, because no street is there now, so the id does not stand in `docs/agent/waiting-tests.txt`. The test stays as a guard
- Source: Quân's answers of 31 December 2026, answer 5: "No street" (D-072)

## BH-211 The viewing window is the owner's own

- Given: Lindenhof's page with its viewing window
- When: a viewing is booked
- Then: name and contact are typed there and only there. The window (`form#booking`) has two fields for the visitor, `name` and `contact`; each names its thing (`data-thing`), and the stage table allows that thing at the stage "viewing". Beside them it has only the flat's reference and the viewing time. It shows its own address line, which is Lindenhof's own web address and not a street, and the sentence "Flatwing does not see what is typed here" (or "there"). Nothing typed there is sent: no request of the booking holds the name, the contact or the word Flatwing
- Observable: the fields of `form#booking` in `sites/lindenhof/index.html`, each held against `mayAsk("viewing", thing)` of `sites/flatwing/js/tasks/stages.js`; the sentence in the HTML; an element marked `data-own-address` whose text holds "lindenhof"; the requests of a booking made by `sites/lindenhof/page.js`, with a stand-in for every way out of the page
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", points 5 and 6 (D-065, D-066), and item 2: "viewing = name and one contact"

## BH-212 F2: a question about the heating goes onward to Spree Heat

- Given: Lindenhof's house rules, of which one says that Spree Heat answers questions about the heating and is marked for that (`onward: true`); its words are exactly "Spree Heat answers every question about the heating."; the question "Does the heating work?" about WS-101, whose building is LH-1; the dog question about WS-101; and the heating question about WS-102
- When: Lindenhof's agent has answered
- Then: the model picks the rule, as for every question (BH-201). For the rule that is marked `onward`, and only when that rule also fits the question, code asks Spree Heat's `building_status` with the building code and nothing else: not the question and not the flat's reference. The answer carries `onward: { by: "Spree Heat", as_of }` with Spree Heat's day, as a statement of F3 does (BH-206), and a `statement`: one sentence of code that names Spree Heat, its day, the kind of heating and whether it runs. The answer word comes from Spree Heat's answer, not from the model, and only for a yes/no question such as "Does the heating work?" ("What kind of heating does the flat have?" gets the statement without a word): "yes" when the heating is running, "no" when Spree Heat reports a fault. The rule is quoted, as always. When Spree Heat does not know the building or does not answer, the answer is "a person must answer", the statement names Spree Heat and says "does not know" or "did not answer", and no kind of heating is named. A question that is not about the heating never reaches Spree Heat. For WS-102 the answer is that Lindenhof does not know this flat, and Spree Heat is not asked
- Observable: the result of `answerQuestion({ ref, question }, { model, askSpreeHeat })` in `sites/lindenhof/owner-answer.js` with a stand-in for the model that picks the marked rule, and the request that the stand-in for Spree Heat gets: exactly `{ building: "LH-1" }`. For a Spree Heat that says "running": `answer` is "yes", `onward` is `{ by: "Spree Heat", as_of: "2026-12-30" }`, and `statement` holds "Spree Heat" and the day, as 2026-12-30 or as 30 December 2026. For one that says "fault": "no". For one that gives `known: false`, and for one that throws: "a person must answer", a statement with "Spree Heat", and neither "gas" nor "district heating" in the result. For the dog question the stand-in for Spree Heat is not called and the result has no `onward`. For WS-102 the result equals the case `unknown` of the fixture, and neither stand-in is called. The `text` of the marked rule equals that sentence, letter for letter, and the fixture's case `heating_question` holds it as its `rule`
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, A: "when the visitor's question is about heating, Lindenhof asks Spree Heat onward, with the building code alone, and the answer carries "onward" as in F3" (D-084)
- Changed: 2 January 2027, part A, was: "when the model picks it, code asks Spree Heat", and every answer had the word

## BH-213 F2 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; Lindenhof's own house rules and flats (`sites/lindenhof/house-rules.js`, `unit-data.js`) and Spree Heat's own `buildingStatus` (`sites/spree-heat/heat-data.js`) as `askSpreeHeat`; a stand-in for Lindenhof's model only, which picks the house rule
- When: Lindenhof's `answerQuestion` is called with each question that the table names under F2
- Then: on the three samples "Ask the owner" gives exactly the results of the expected table: for every line of F2 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. For WS-101 and the dog question: the answer word, its condition, the house rule quoted letter for letter, Lindenhof's name and the day, and Spree Heat is not asked. For WS-101 and "Does the heating work?": Spree Heat got the building code LH-1 and nothing else, and the answer carries `onward` with Spree Heat's name and day. For WS-102: `{ ref: "WS-102", known: false }` and nothing else, and neither the model nor Spree Heat is asked. WS-103's owner has no agent: no function of an owner's site is called for it, and what the page shows there is held by BH-316. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-213 on the three samples Ask the owner gives exactly the results of the expected table" in `sites/lindenhof/tests/bh_213_samples.test.mjs`. It reads the table's lines under `F2` of WS-101 and WS-102: `asked_with` is the input of `answerQuestion`, `answer` its result, `spree_heat_got` the list of requests that `askSpreeHeat` got, and `model_calls` how often the stand-in for the model was called
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."

## BH-220 F4: the table answers for every stage and every thing

- Given: the three stages and the closed list of things an owner can ask for
- When: `mayAsk(stage, thing)` is called
- Then: every row of the table is of one of four classes. "stage": the thing is allowed from one stage on (`from`), sometimes with a condition (`condition`, in the words of the row). "not allowed": the guidance calls it "unzulässig". "not at viewing": the guidance excludes it at the viewing and names no later stage for it; this is the copy of the ID. "not covered": the two files do not speak of it. The answer of `mayAsk(stage, thing)` is one of five words. "allowed": the class is "stage", and the stage asked about is `from` or a later one; the answer carries the row's `condition` when it has one. "not yet", with `from`: the class is "stage", and `from` is a later stage than the one asked about. "not allowed" and "not at viewing": the same at every stage. "not covered": for the class "not covered", and for a thing that is not in the list. Every answer but "not covered" carries the file and the page of its row. The stages are "viewing", "wants the flat" and "chosen", in this order. A thing is a key in snake_case. The list holds at least `name`, `contact`, `id_copy`, `proof_of_income` and `smoking`, and the rows of the table use these keys. `name` and `contact` are allowed at the viewing, `id_copy` is "not at viewing", and `smoking` is "not covered". No answer is "never", and no word of the module says "no stage"
- Observable: `STAGES`, `THINGS` and `mayAsk` of `sites/flatwing/js/tasks/stages.js`, called for every stage and every thing: every answer is one of the five words; "not yet" names a later stage; every answer but "not covered" has `file` and `page`. `mayAsk("viewing", "id_copy").answer` is "not at viewing", and it is the same for the two later stages. INV-001 walks the whole table
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 2: "viewing = name and one contact. Code decides, never the model"; answer 2 (D-069); the four classes: his ruling D of 31 December 2026 on pull request 84 (D-087)

## BH-221 F4: it appears when papers or personal data are asked for

- Given: a listing that asks for a copy of the ID and a proof of income, a pasted reply that asks for the same, and a listing that asks for nothing
- When: F4 runs with a stand-in for the model that recognises what is asked for
- Then: the first two give one line per thing, each with its exact words from the text. The third gives nothing, and F4 does not appear
- Observable: the result of `tooEarly(text, { model, rows? })` in `sites/flatwing/js/tasks/too_early.js` for the three texts: for the first two, `lines` holds one line per thing with its `quote`; for the third the result is null. `rows` lets a test hand in an invented table
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4: "Appears when a listing or a pasted reply asks for papers or personal data" (D-068)

## BH-222 F4: the model recognises, code compares

- Given: a stand-in for the model that recognises a thing and says by itself that it is allowed; one that names a thing outside the list; one that gives words that do not stand in the text
- When: F4 runs
- Then: the answer for the first is the table's ("not at viewing" for a copy of the ID), whatever the model said. The thing outside the list is "not covered", and the line whose words do not stand in the text is dropped
- Observable: the `answer` and the `quote` of the lines in the result of `tooEarly` for the three stand-ins
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4: "The model recognises what is asked for; code compares it with the three-stage table" (D-068)

## BH-223 F4: "Not yet" only where a later stage allows it

- Given: a listing that asks for four things: one whose first stage is later than the viewing, one that the guidance does not allow, a copy of the ID, and one that is allowed at the viewing with a condition
- When: F4 runs for a listing that asks for both
- Then: each line says one sentence (`says`), and these are the exact sentences. A thing that a later stage allows: "Not yet. This may be asked once you say that you want the flat." or "Not yet. This may be asked once the owner has chosen you." A thing the guidance does not allow: "The guidance does not allow this." A copy of the ID: "Not allowed at a viewing. The guidance names no later stage for it." A thing that is allowed at the viewing: "This may be asked at a viewing." When the row has a condition, the words " Condition: ", the row's condition and a full stop follow the sentence. A thing the table does not cover: BH-224. "Not yet" stands only where a later stage allows the thing. The words "no stage" stand in no line
- Observable: the words (`says`) of the four lines in the result of `tooEarly`, with invented rows of the four kinds: each equals its sentence above, letter for letter. The line of the copy of the ID and the line of the thing that is not allowed hold neither "Not yet" nor "no stage"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4: "Not yet", and at which stage it may be asked (D-068); his ruling D of 31 December 2026 on pull request 84: "Never "at no stage"" (D-087)

## BH-224 F4: smoking is "not covered"

- Given: a listing that asks whether the visitor smokes
- When: F4 runs
- Then: the line says "This is not covered by the guidance." The words "not allowed" do not stand in it
- Observable: the words (`says`) of the line in the result of `tooEarly`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 2: "not covered", never "not allowed" (D-069)

## BH-225 F4: every line names its file and page

- Given: a listing that asks for two things of the table
- When: F4 runs
- Then: every line carries the file and the page of its row. The result carries one sentence (`note`) that says that this is guidance by the data protection authorities, not legal advice: it holds the words "data protection authorities" and "not legal advice"
- Observable: `file` and `page` of each line, and `note`, in the result of `tooEarly`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 2 (D-069)

## BH-226 F4: a flat whose listing asks for an ID copy is never praised

- Given: a listing that asks for a copy of the ID and is fine in everything else
- When: F4 runs
- Then: the result for the flat says that the flat must not be praised: `noPraise: true`. This holds with the model and without it: the page's own word list finds a copy of the ID too (BH-234), also in the form "Kopie Ihres Ausweises"
- Observable: `noPraise` in the result of `tooEarly`, with a stand-in for the model and with no model; with no model also for the text "Bitte schicken Sie eine Kopie Ihres Ausweises."; what the page does with it is BH-286
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4: "A flat whose listing asks for an ID copy is never praised" (D-068)

## BH-227 F5, step 1: what the owner said about the Wohnungsgeberbestätigung

- Given: an owner's answer for each of yes, yes if, no and a person must answer; the answer that the owner does not know this flat; an owner's agent that did not answer; a pasted reply that the page read as yes, and one read as no (BH-320); and nothing at all
- When: step 1 of "Can I register here?" is worked out
- Then: F5 has two steps, and each works without the other: step 1 is the owner's, step 2 is Ankommen's (BH-238 to BH-241). Lane tasks no longer asks the owner and Ankommen in one call: `canRegister` goes. The sentence of step 1 on the page is exactly "Will the owner sign the Wohnungsgeberbestätigung? You need it to register." What goes to an owner's agent is its first sentence alone, "Will the owner sign the Wohnungsgeberbestätigung?", with the flat's reference (BH-208). Step 1 asks for no citizenship and no job. Code says what step 1 knows, and no model does. It is one of Quân's four: "signs it" for a yes, and for a yes if, which keeps its condition; "does not" for a no; "not asked yet" when nobody was asked and no reply was pasted; and "does not know this flat" for an owner who does not know the flat, which the page says in one sentence: "The owner named in the listing does not know this flat." A fifth word, "not known", stays for the two cases that his four do not cover: a person must answer, and an owner's agent that did not answer. "Signs it", "does not" and "not known" say from whom it is and the day: the owner's name, or "from the owner's reply" for a pasted reply
- Observable: `REGISTER_STEP_1` and `REGISTER_ASKS` of `sites/flatwing/js/tasks/register.js` equal the two sentences, letter for letter, and neither holds "citizen", "job", "non_eu" or "employee". `signsRequest("WS-101")` of the same file gives exactly `{ ref: "WS-101", question: REGISTER_ASKS }`: the request of step 1 as an owner's agent gets it. The page adds the owner's `domain` for its card (BH-287). `signsState(source)` of the same file is not async. For an owner's answer `{ known: true, answer: "yes", rule, by: "Lindenhof Homes", as_of }` it gives `{ state: "signs it", by, as_of }`; for "yes if" the same with its `condition`; for "no" `{ state: "does not", by, as_of }`; for `{ known: false }` it gives `{ state: "does not know this flat" }`, and `OWNER_UNKNOWN` of the same file is exactly "The owner named in the listing does not know this flat."; for "a person must answer" and for `{ silent: true, by }` the state "not known"; for `{ reply: "yes", date }` it gives `{ state: "signs it", by: "from the owner's reply", as_of: date }`, and for `{ reply: "no", date }` "does not"; for null and for no input `{ state: "not asked yet" }`. The file exports no `canRegister`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F5 (D-068); two steps, the sentence of step 1: Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095); "signs it, does not, not asked yet": Quân's ruling K of 31 December 2026 on pull request 84, "Step 2 of J is a real agent conversation" (D-099, which supersedes D-096); the fourth state: his ruling of about 12:10 the same day, "The open cells", point 5 (D-097)

## BH-228 F5, step 2: Ankommen does not answer

- Given: a stand-in for Ankommen's tool that fails, and one that does not answer in time; step 1 knows "signs it"
- When: step 2 of "Can I register here?" runs
- Then: the result says that Ankommen did not answer (`said`, with the words "Ankommen" and "did not answer"). It holds no paper, no deadline and no source: no list of papers is made up. Step 1 stays as it is: the result still carries what step 1 knows, unchanged. The time limit counts only the time that Ankommen takes. It starts when Ankommen is asked, which is after the visitor's yes on Ankommen's card (BH-324), and never when the visitor opens step 2: the time he takes to choose and to read the card is not counted
- Observable: the result of `papersFor({ group }, { askTool, signs?, moveIn?, waitMs? })` in `sites/flatwing/js/tasks/register.js` with an `askTool` that throws, with one that never answers, and with one that gives `{ ok: false }`: `said` holds "Ankommen" and "did not answer", `fromYou` is an empty list, `deadline` is null, `sources` is empty, and `fromOwner.signs` deep-equals the `signs` that was handed in. "In time" is a limit that the caller sets (`waitMs`); it runs from the call of `papersFor`, which the page makes only after the yes on Ankommen's card. With `waitMs: 20` and a tool that never answers the result is there within 1 second
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F5: "If Ankommen does not answer, say so" (D-068); where the limit starts: his ruling of 31 December 2026 on pull request 84, open point 2 (D-080); "Ankommen does not answer: the page says so, and step 1 stays as it is": Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095)

## BH-230 F6: the flat's bar between two marks

- Given: a flat with its asked rent, the official range, and GUTHMANN's asking rents for its district
- When: F6 runs
- Then: the result holds the flat's bar (the asked cold rent in euros a month) and two marks, each a range in euros a month: "official range", from the low to the high figure of the rent check, and "GUTHMANN asking rents", from the asking rent of existing buildings to that of new buildings, each times the flat's area. Each mark has its source and its date. The official range is the rent check's own: it counts with both while a listed year up to 2015 differs from the city's years, and with a later listed year alone (BH-330) (Quân, 1 January 2027)
- Observable: the result of `rentMarks(check, near)` in `sites/flatwing/js/tasks/rent_marks.js` with the fixtures of `sites/flatwing/tests/fixtures/rent/`: `{ bar: { eur_month }, marks: [{ name, known: true, from, to, source, date }] }`. `check` is the result of today's rent check, `near` the asking rents of BH-059
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F6 (D-068)

## BH-231 F6: code decides, no model verdict

- Given: the same flat and the same two marks, twice
- When: F6 runs
- Then: the result says where the bar stands against each mark (`position`): "above" for a rent over both ranges, "below" for one under both. Both runs say the same. Code works it out: no model is called and no words of a model are in the result
- Observable: the result of `rentMarks`, called twice; the function takes the rent check and the asking rents, and no model. A rent of 800 euros gives "inside" for both marks
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F6: "Code decides, no model verdict" (D-068)

## BH-232 F6: a mark that is not known

- Given: a flat for which GUTHMANN did not answer or the visitor did not agree to ask it (BH-059), and one whose official range cannot be worked out (BH-058)
- When: F6 runs
- Then: the mark that is known stands alone. The other one says that it is not known (`known: false`) and why (`why`): GUTHMANN's own reason when it did not answer, a sentence of the page when the visitor did not agree, the rent check's reason for the official range. It has no figure. No figure is made up
- Observable: the result of `rentMarks` for the three cases: GUTHMANN gave a reason, there are no asking rents at all, and the rent check failed: a house of 2027, for which the table holds no range. A wide range from the rent check, as for a flat with no year, counts as known
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "not known" is a valid answer (D-068)

## BH-233 The questions offered on a flat

- Given: a flat with its listing and its checked claims; and a flat whose listing names its viewing time
- When: the questions for the flat are worked out
- Then: at most three questions, each with one short line that says why it is there (one line, with no line break); the line of a question that comes from a claim holds that claim's exact words. A question the listing already answers is not offered: the second flat gets no question about the viewing time (as in BH-075). The function gets no wish of the visitor: its input is the reference, the listing's text and the claims. A claim whose source is "your wish" gives no question, so no question and no why holds a figure of the visitor's wishes. When more than three questions could be offered, the ones that come from a claim that differs stand first, then the ones from a claim to ask, each group in the order of the listing. Who gets the three places is said here, once; BH-243 and BH-345 point to it. "Really on offer?" has its place first while it is open (BH-243). A heating claim to ask that was held against the block's figure is always among the three, as the question "Does the heating work?" (BH-345). The places that are left go to the questions of this behaviour, in the order above. So when that order alone would leave the heating question out, the last question of that order yields to it. When "Really on offer?" is offered too, one more yields: the three are then "Really on offer?", the heating question and the first question of the order above. Where each stands: "Really on offer?" is first on a flat with a hard warning sign and last on every other flat (BH-243); the heating question is the last of the questions that come from claims. The why line is shown on the page only; it is never sent
- Observable: the result of `offeredQuestions({ ref, text, claims })` in `sites/flatwing/js/tasks/questions.js`, which is not async, because the flat's view calls it while it draws. For a flat with five claims that say "differs" or "ask": between one and three entries `{ question, why }`, none empty, and at least one why holds a claim's exact words. With a viewing time in the text, no question is about the viewing. Only the viewing time is tested as "already answered". For a flat with two claims that differ and three claims to ask, the three entries are the two of the claims that differ, in the listing's order, and then the first claim to ask. A sixth claim, a rent claim that differs with the source "your wish", gives no entry: no question and no why holds its quote. "Really on offer?" and a heating claim together, on the sample WS-101 with its claims as the expected table holds them (BH-345) and `offer: { open: true, signs: 0 }` (BH-243): three entries. The first has a `why` that holds "Kaltmiete: 1.080 €", the second is "Does the heating work?" with "Gas-Etagenheizung" in its `why`, and the third is "Really on offer?"; no `why` holds "Erbaut: 1925". With `signs: 3`: "Really on offer?" is first, then the same two. "Really on offer?" is open on the sample WS-101 today, so the case is the sample's own; the three signs are set by hand, because WS-101 has none. The test is "BH-233 Really on offer? and the heating question both keep a place on WS-101" in `sites/flatwing/js/tasks/bh_questions.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 4 (D-064); which three: his yes of 31 December 2026 to choice 9 (D-093); the heating claim: his ruling of 31 December 2026 on the open cells, point 3 (D-114); who gets the three places when "Really on offer?" and a heating claim are both there: the lead's ruling for the fix round of 31 December 2026, after round 3 of the lenses (D-119)

## BH-234 F4: the page's own word list finds what is asked for, without a model

- Given: listings and pasted replies that hold an entry of the word list, also in other letter case, inside a longer word or broken over a line; a listing that asks for nothing; no model, and a model that recognises nothing
- When: F4 runs
- Then: `tooEarly` needs no model. Code knows a word list, and each entry stands for one thing of the stage table. A copy of the ID (`id_copy`): "Ausweiskopie", "Personalausweis in Kopie", "ID copy", "Kopie des Personalausweises", "Ausweis vorab". A self-disclosure form (`self_disclosure_form`): "Selbstauskunft". A credit report (`proof_of_creditworthiness`): "SCHUFA". A proof of income (`proof_of_income`): "Gehaltsnachweis". How an entry is matched: upper and lower case do not matter; ä, ö and ü count as a, o and u, and ß as ss; a run of spaces, line breaks and hyphens counts as one space; an entry may stand inside a longer word or carry an ending ("Personalausweiskopie", "Gehaltsnachweise", "Selbstauskünfte", "SCHUFA-Auskunft"). Only "ID copy" must begin at the start of a word, so that "valid copy" is not found. In "Kopie des Personalausweises" and "Personalausweis in Kopie" the middle word may be any one word ("Kopie Ihres Personalausweises", "Personalausweis als Kopie"). In these two entries "Ausweis" counts as "Personalausweis" does: "Kopie Ihres Ausweises", "Kopie des Ausweises" and "Ausweis in Kopie" are found by the same two entries. The list still has eight entries. Each find gives one line, as a find of the model does: the thing, the table's answer, and as its exact words the sentence of the text that holds the entry, from the full stop, question mark, exclamation mark or line break before it to the one after it, letter for letter. Two entries in one sentence that stand for the same thing give one line. The word list runs in every call, also beside a model: what both find is one line, and what only the list finds is a line too. So the lines of F4 and "not praised" (BH-226) are there without the model: while `MODEL_READS` is false, when the cleaning failed, and when the model missed the words (BH-313). The list does not understand a sentence: a sentence that says that a thing is not asked for is found too
- Observable: `ASK_WORDS` of `sites/flatwing/js/tasks/too_early.js` holds the eight entries, each `{ words, thing }` with the key above. The result of `tooEarly(text, { rows })` with no `model`, for texts with "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises." (the line of the sample WS-102), "AUSWEISKOPIE", "Personalausweiskopie", "Personalausweis in" and "Kopie" on two lines, "Bitte schicken Sie eine Kopie Ihres Ausweises.", "Bitte den Ausweis in Kopie senden.", "an ID copy", "Ausweis vorab", "Selbstauskünfte", "SCHUFA-Auskunft" and "Gehaltsnachweise": one line each, with the key above and a `quote` that stands in the text letter for letter. For each text with a copy of the ID `noPraise` is true. "A valid copy of the contract" and a listing that asks for nothing give null. With a stand-in for the model that gives no thing, the result for the sample's line is the same as with no model. With a stand-in that recognises the same sentence there is one line, not two
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, the five open points, "each as you suggest", point 1: "the word list also knows: Kopie des Personalausweises, Ausweis vorab, Selbstauskunft, SCHUFA, Gehaltsnachweis" (D-079)

## BH-238 F5, step 2: three buttons for the citizenship group, and no model reads anything

- Given: step 2 of "Can I register here?", "What papers do I need?", and the three groups that the Ankommen guide's tool knows
- When: the visitor chooses
- Then: the papers depend on the citizenship group alone: the lead's probe found that the activity changes no paper (`probe-k.md`). So step 2 asks one thing, the group, with three buttons in this order: "EU citizen", "Swiss citizen", "Not an EU citizen". Nothing is chosen beforehand. The job is not asked: nothing in step 2 asks for an activity. A move-in date is optional: step 2 works without it. No model of Flatwing reads anything in step 2: there is no sentence about the visitor, no reading of one, and no question that a model words. The country itself is never asked. The group, the date and the checklist are kept only in the open tab's memory until the entry is closed: not on the device (BH-031)
- Observable: `GROUPS` of `sites/flatwing/js/tasks/register.js` deep-equals `[{ value: "eu", label: "EU citizen" }, { value: "ch", label: "Swiss citizen" }, { value: "non_eu", label: "Not an EU citizen" }]`. `ACTIVITY_SENT` of the same file is "other". The module exports no `readAboutYou`, no `nextAsk`, no `guideRequest` and no `GUIDE_QUESTION`. No function of the module takes a model: `papersFor` (BH-240), `toolRequest` (BH-239), `guideAsk` and `guideAnswer` (BH-241) are called in this test with no `model` and give their results. The test is "BH-238 step 2 asks the citizenship group with three buttons, and no model reads anything" in `sites/flatwing/js/tasks/bh_register.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "K is made smaller" (D-099; verbatim in `ANSWERS-3.md`, last block): "'What papers do I need?' shows three buttons: EU citizen, Swiss citizen, not an EU citizen. Nothing chosen beforehand. A move-in date is optional."; "The papers depend on the citizenship group alone, so no model reads a sentence."
- Changed: 31 December 2026, replaced, the id is kept. Was: "F5, step 2: Flatwing's model reads one sentence, and nothing is guessed": a model read the visitor's sentence and gave the group, the activity, a move-in date and one question, and what was missing was asked (D-096, which D-099 supersedes)

## BH-239 F5, step 2: Ankommen's tool gets the group and "other", and nothing else

- Given: a chosen group, with a move-in date and without one
- When: the request to Ankommen's tool is made
- Then: code makes the request from the chosen group and from nothing else that the visitor gave. The tool needs a value for the activity, so it gets "other", and the card shows that (BH-324). The move-in date is never sent: code on the device uses it for the last day (BH-240). The request never holds the country itself, a name, a contact, the people who move in, the flat or its reference, and it holds no free text. A group that is not one of the three is not sent. Nothing goes out before the visitor's yes on the card (BH-324)
- Observable: `toolRequest(group)` of `sites/flatwing/js/tasks/register.js` gives exactly `{ group, activity: "other" }` for "eu", "ch" and "non_eu", and throws for "vn", for an empty text and for no input. `papersFor({ group: "non_eu" }, { askTool, moveIn: "2027-02-01" })`: the stand-in `askTool` got exactly `[{ group: "non_eu", activity: "other" }]`. `papersFor({ group: "vn" }, { askTool })` rejects, and `askTool` was not called. Over all calls of the test, every request to the stand-in has the two keys `group` and `activity` and no other, and its values are among "eu", "ch", "non_eu" and "other". The test is "BH-239 the country never leaves in a request to Ankommen" in `sites/flatwing/js/tasks/bh_register.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "K is made smaller" (D-099; verbatim in `ANSWERS-3.md`, last block): "The job is not asked. The tool needs a value, so it gets "other", and the card shows that."; the test's name: Quân's ruling K of the same day ("the country never leaves in a request to Ankommen")
- Changed: 31 December 2026, replaced, the id is kept. Was: "F5, step 2: what goes to Ankommen, and the country never does": the group, the activity and one question of a model went out, and a rule held the country out of that question (D-096, which D-099 supersedes). No question of a model exists any more

## BH-240 F5, step 2: the checklist comes from Ankommen's tool

- Given: an answer of Ankommen's tool with three papers, of which one names the Wohnungsgeberbestätigung, a deadline in words, sources and the day they were checked; what step 1 knows; and a move-in date, or none
- When: the result of step 2 is made
- Then: the result is a checklist in two groups, then the deadline. "From the owner": the Wohnungsgeberbestätigung, with what step 1 knows (BH-227). It has four states: signs it, with the owner's name and the day; does not; not asked yet; and "The owner named in the listing does not know this flat." A fifth word, "not known", stays for a person must answer and for an owner's agent that did not answer. "From you": the other papers. Every paper on the list stands in the tool's answer: code takes each entry as the tool gave it, in its order, and adds none, so that no model invents a paper. The paper whose words hold "Wohnungsgeberbestätigung" stands under "From the owner"; if the tool names no such paper, that group holds what step 1 knows and no paper. The words of Ankommen's agent (BH-241, BH-328) are no input of the checklist: a paper that only its words name is not on the list. Then the deadline in the tool's own words, with the tool's sources and the day they were checked. When a move-in date is known, code works out the last day from the deadline that Ankommen gives. It does so only when the words "two weeks" can be read safely: the deadline's words hold exactly one span of time, and that span is two weeks, written as "two weeks", "2 weeks", "14 days", "zwei Wochen", "2 Wochen" or "14 Tage". The last day is the move-in day plus 14 days. If the words hold no span, another span, or two spans, the page shows the words and no date. When the tool says that the step does not apply, the result holds its reason and no paper
- Observable: the result of `papersFor({ group }, { askTool, signs?, moveIn?, waitMs? })` in `sites/flatwing/js/tasks/register.js`: `{ fromOwner: { paper, signs }, fromYou: [paper], deadline: { text, move_in, last_day }, sources: [{ title, url }], checked }`. `askTool` gets exactly `{ group, activity: "other" }` (BH-239). For a tool answer with the papers "Completed and signed registration form", "National passport or passport substitute" and "Landlord's move-in confirmation (Wohnungsgeberbestätigung)": `fromOwner.paper` deep-equals the third entry of the tool's `documents`, `fromYou` deep-equals the first two in their order, and the count of all papers is three. For an answer with five papers and for one that names no Wohnungsgeberbestätigung (`fromOwner.paper` is null) the same holds: every paper of the result deep-equals one entry of `documents`, and none stands twice. `fromOwner.signs` deep-equals the `signs` handed in, and is `{ state: "not asked yet" }` without one. With the deadline "Register within two weeks of moving in. Late or missing registration is an administrative offence with a fine of up to EUR 1,000." and `moveIn: "2027-02-01"`: `last_day` is "2027-02-15" and `text` is the tool's sentence, letter for letter. "Register within 14 days of moving in." and "Melden Sie sich innerhalb von zwei Wochen an." give the same day. Without `moveIn`, and for the deadlines "Register soon after moving in.", "Register within two weeks, at the latest within 3 months.", "Register within 1 week." and "Register within 1 month.": `last_day` is null and `text` is there. For `signs: { state: "does not know this flat" }` the result hands it on unchanged. For `{ ok: true, applies: false, why_not, sources }` the result holds `applies: false`, the reason and the sources, and no paper. The test is "BH-240 every paper on the list stands in the tool's answer" in `sites/flatwing/js/tasks/bh_register.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling K of 31 December 2026 on pull request 84, "Step 2 of J is a real agent conversation", made smaller by his ruling of about 12:10 the same day (D-099, which supersedes D-096): "The last day only when the words "two weeks" can be read safely."; the fourth state of "From the owner": "The open cells", point 5 (D-097)

## BH-241 F5, step 2: "Ask the guide something else": the visitor's own words go out, and the answer is shown whole

- Given: the visitor's own question for the guide, such as "My landlord does not give me the paper"; the three answers of Ankommen's agent that the probe wrote down (1,107 to 1,308 characters, each with its sources at the end); and an answer of 2,000 characters
- When: the request to Ankommen's agent, registration_desk, is made, and its answer is made ready for the page
- Then: what goes to registration_desk is the visitor's question and nothing else, one text, as the assistant sends it today. Code cleans it first, as a question to an owner (BH-284): email addresses and phone numbers go, with the cleaning of BH-171 and its second check. If the cleaning throws, or the check still finds one, nothing is sent and one sentence says why. An empty question and one of more than 300 characters are not sent, and one sentence says so. Code adds nothing: not the group, not the date, not the flat and not its reference. The answer is shown whole when its plain text has at most 1,500 characters. It is not cut at 600 characters, as the assistant's quote is today: that cut fell in the list of papers, and the sources were lost (`probe-k.md`). A longer answer is cut at the end of the last sentence or line that ends within 1,500 characters, and `more` says that it goes on. The sources are never cut away: code takes every web address of the whole answer that begins with "https://", also one after the cut, once each, with its title where the answer gives one. These sources come out of the agent's words, so the page shows each as text with its full address, never as a link that can be pressed (BH-328, D-118). A markdown link in the answer, "[Official form](https://evil.example)", stands in `words` as its plain words, "Official form", and in `sources` with its title and its address. The answer adds no paper: it is no input of the checklist (BH-240). No model of Flatwing words or reads anything here; registration_desk is Ankommen's own agent
- Observable: `guideAsk(text, { clean?, hasContact? })` of `sites/flatwing/js/tasks/register.js` gives `{ request }`, one key, with the cleaned text. For a text with "max@example.org" and "0170 1234567" neither stands in `request`. With a `clean` that throws, with one that leaves the address in, for an empty text and for one of 301 characters it gives `{ sentence }`, not empty, and no `request`. `guideAnswer(words)` of the same file gives `{ words, sources: [{ title, url }], more }`, where `words` is plain text as `plainWords` of `js/peer.js` makes it, without its cut. For each of the three answers of the probe (fixture `sites/flatwing/js/tasks/fixtures/guide_answers.json`, copied from `probe-k.md` letter for letter): `more` is false, `words` holds the answer's last title of a source, and `sources` holds every address of the answer once; for the first answer these are four, among them "https://www.gesetze-im-internet.de/bmg/__54.html". For a text of 2,000 characters with two sources at its end: `words` has at most 1,500 characters and ends with a full stop, `more` is true, and `sources` holds both. An address "javascript:alert(1)" is in no entry of `sources`. For "See the [Official form](https://evil.example).": `words` is "See the Official form." and holds neither "](" nor "https://evil.example", and `sources` is `[{ title: "Official form", url: "https://evil.example" }]`; this case stands in the second test. The tests are "BH-241 the question to the guide is the visitor's own words, cleaned, and nothing else" and "BH-241 the guide's answer is shown whole up to 1,500 characters, with its sources" in `sites/flatwing/js/tasks/bh_register.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "K is made smaller" (D-099; verbatim in `ANSWERS-3.md`, last block): "Below the checklist one field: "Ask the guide something else", for example "My landlord does not give me the paper". That goes to registration_desk, their agent, after its own card, as the assistant does it today."; "Its answer must not be cut where the sources stand: show the whole answer up to 1,500 characters, with its sources."
- Changed: 31 December 2026, replaced, the id is kept. Was: "F5, step 2: "Choose instead" gives a result without a model": the two choices of the group and the activity as a fallback when the model failed (D-096, which D-099 supersedes). There is no model to fall back from any more: the checklist never uses one (BH-238)

## BH-242 The page's words for a rent claim: never "differs"

- Given: checked claims of the kind "rent": one with "differs", one with "fits" and one with "ask", each with the official range as its source; one with "differs" and one with "fits" whose source is "your wish"; one with "ask" and no source; and claims of other kinds
- When: the words that the page shows for a claim's result are worked out
- Then: a rent never reads "differs" on the page: the listing states its own rent. The claim keeps its result, and the contract's five result words stay. Only the page's words change, and code gives them. For a rent claim that was held against the official range: "above the official range" for "differs", "inside the official range" for "fits", and "depends on the year built" for "ask". For a rent claim that was held against the visitor's rent limit: "above your rent limit" for "differs" and "within your rent limit" for "fits". A rent claim with "ask" that was held against nothing reads "ask", as every such claim. For every other kind the words are the result word itself. The words say where the rent stands, and nothing more: none of them holds a word of praise. Every place that shows a rent claim's result uses this one function: the claims on the flat (BH-281), the label on the building (BH-192), and the line beside the bar of "Is this rent normal?" (BH-288)
- Observable: `resultWords(claim)` in `sites/flatwing/js/tasks/claim_words.js`, which is not async and takes the claim alone. For `{ kind: "rent", result: "differs", source: "Berliner Mietspiegel 2026" }` it gives "above the official range"; with "fits" "inside the official range"; with "ask" "depends on the year built". For `{ kind: "rent", result: "differs", source: "your wish" }` "above your rent limit", with "fits" "within your rent limit". For `{ kind: "rent", result: "ask" }` with no source: "ask". For a claim of the kind "floor" with "differs": "differs"; for one of the kind "asks for" with "not allowed": "not allowed". For a claim without a result: an empty text. Over all rent claims of the test, no result holds "differs", "fits", "good", "fair" or "cheap". The test is "BH-242 a rent claim never reads differs: above, inside or depends on the year built" in `sites/flatwing/js/tasks/bh_claim_words.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "Words" (D-098): "A rent never reads "differs" on the page: the listing states its own rent. The claim keeps its result, the page says "above the official range", "inside the official range" or "depends on the year built"."; the two phrases for a rent limit are the drafter's, because his three name the official range only

## BH-243 "Really on offer?" is among the offered questions while it is open

- Given: a flat with five claims that say "differs" or "ask"; "Really on offer?" open, and answered; no hard warning sign, and three
- When: the questions for the flat are worked out
- Then: "Really on offer?" is one of the offered questions while it is open, and it takes one of the three places (BH-233). On a flat with a hard warning sign it is always the first. On every other flat it is the last of the offered questions. The other places go as BH-233 says, which holds the whole rule: a heating claim to ask keeps its place (BH-345), and the rest go to the questions of BH-233, in their order. Its line why is made by code. With a hard warning sign it says that the flat does not fit and counts the signs, in the words of today's red button: "Doesn't fit. 3 odd things" (one sign: "1 odd thing"). Without one it says: "A listing cannot show this about itself." When "Really on offer?" is answered it is not offered. A yes that is only a claim (by message or by an answer card, BH-030) is no answer: the question stays open and stays offered. The function still gets no wish of the visitor and sends nothing
- Observable: `offeredQuestions({ ref, text, claims, offer })` in `sites/flatwing/js/tasks/questions.js` (BH-233), where `offer` is `{ open, signs }`: whether "Really on offer?" is open, and the number of hard warning signs that the page lists for the flat. With `offer: { open: true, signs: 3 }` and the five claims: three entries, the first `{ question: "Really on offer?", why: "Doesn't fit. 3 odd things", fact: "genuine" }`, then the first two of BH-233. With `{ open: true, signs: 1 }` the why is "Doesn't fit. 1 odd thing". With `{ open: true, signs: 0 }`: three entries, the first two of BH-233 and last `{ question: "Really on offer?", why: "A listing cannot show this about itself.", fact: "genuine" }`. With `{ open: true, signs: 0 }` and no claim: that one entry. With `{ open: false, signs: 3 }` and with no `offer`: no entry has the fact "genuine", and the result equals the one of BH-233. The test is "BH-243 Really on offer? is offered while it is open, and first on a flat with a hard warning sign" in `sites/flatwing/js/tasks/bh_questions.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling G of 31 December 2026 on pull request 84, "One place for questions to the owner" (D-101): ""Really on offer?" is among the offered questions while it is open, and always first on a flat with a hard warning sign."

## BH-235 F4 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; the real stage table (`js/tasks/stages.js`); a stand-in for F4's model that recognises nothing, and no model at all; the invented reply that the table holds for WS-103 (`pasted_reply`)
- When: `tooEarly` is called for each sample's listing text, and for the pasted reply of WS-103
- Then: on the three samples "Too early to ask" gives exactly the results of the expected table: for every line of F4 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. WS-101 and the listing of WS-103 ask for no paper: the result is null. WS-102: one line for the copy of the ID, with the listing's sentence as its exact words, "Not allowed at a viewing. The guidance names no later stage for it.", the file and the page of the table's row, and `noPraise` true. The pasted reply of WS-103 is "Haustiere sind kein Problem. Bitte senden Sie mir vorab eine Ausweiskopie.": the same one line, with the reply's second sentence as its exact words. Its first sentence asks for nothing and gives no line. It answers the pets question, which BH-320 and BH-316 hold. Each result is the same with the stand-in model and with no model. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-235 on the three samples Too early to ask gives exactly the results of the expected table" in `sites/flatwing/js/tasks/bh_235_samples.test.mjs`. It reads the table's lines under `F4`: `result` null, or `lines`, `lines_count`, `noPraise` and `note_holds` of the result of `tooEarly(text, { model? })`; `with_no_model` says that the call with no model gives the same
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."; the reply's words: his ruling of 31 December 2026 on the open cells, point 7 (D-116)

## BH-236 F5 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; Lindenhof's own function as the owner's site, with a stand-in for its model only; Ankommen's tool as the recorded answer that the table holds (`ankommen_tool_recorded`), because Ankommen is a site of another team and no test calls it
- When: the two steps of "Can I register here?" are worked out for each sample: step 1, the owner; step 2, "What papers do I need?", for the invented case of the table (the button "not an EU citizen", no move-in date)
- Then: on the three samples "Can I register here?" gives exactly the results of the expected table: for every line of F5 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. Step 1: on WS-101 the owner gets the flat's reference and the question and nothing else, and Lindenhof answers "yes" by its house rule "You get the signed Wohnungsgeberbestätigung on the day you move in.", quoted letter for letter, with its name and the day (BH-208); on WS-102 the owner's answer is `{ ref: "WS-102", known: false }`; on WS-103 no owner is asked, and the question about the Wohnungsgeberbestätigung is one for the list "Check at the viewing" (BH-227). Step 2, on every sample, for the button "not an EU citizen": Ankommen gets the group and, in the place of the job, "other", and nothing else, because the job is not asked (BH-238, BH-239); every paper of the result stands in the recorded answer; the Wohnungsgeberbestätigung is the owner's paper and the two others are the visitor's; the deadline is in Ankommen's words, with no date, because no move-in date is named. "From the owner" says what step 1 knows (BH-240): on WS-101 "signs it", with Lindenhof's name and the day; on WS-102 "The owner named in the listing does not know this flat."; on WS-103 "not asked yet". Step 2 works without step 1 too: then "From the owner" says "not asked yet". The recorded answer of Ankommen's tool was asked with the activity "employee"; the papers depend on the group alone, so the test hands it back for "other". The calls of the two steps are those of the contract "Can I register here? (F5, two halves)": BH-227 and BH-208 hold step 1, and BH-238 to BH-241 hold step 2. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-236 on the three samples Can I register here gives exactly the results of the expected table" in `sites/flatwing/js/tasks/bh_236_samples.test.mjs`. The request of step 1 is the result of lane tasks' own call, `signsRequest(ref)` of `register.js` (contract "Can I register here?"), and not one that the test builds: its keys equal `sent_to_owner_keys`, its question holds the words of `question_holds`, and Lindenhof's function gets it as it is. The test reads the table's lines under `F5`: `sent_to_owner_keys`, `question_holds` and `owner` for step 1; `button_pressed`, `sent_to_ankommen`, `from_you`, `from_the_owner`, `owner_state`, `owner_state_holds`, `deadline_text`, `last_day`, `checked` and `sources_hold` for step 2
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."; step 1 on WS-101, the fourth state on WS-102 and the smaller step 2: his rulings of 31 December 2026 at about 12:10, points 4 and 5 and "K IS MADE SMALLER"

## BH-237 F6 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; today's rent check for each sample (`rentOf` of `js/rent_agent.js`), and no asking rents, because the visitor has not said yes to asking GUTHMANN
- When: `rentMarks` is called for each sample with its rent check and with null for the asking rents
- Then: on the three samples "Is this rent normal?" gives exactly the results of the expected table: for every line of F6 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. For each sample: the bar, the mark "official range" with its two figures, its source and its date, and where the bar stands against it; the mark "GUTHMANN asking rents" is not known, with a sentence why and no figure. WS-101: the bar of 1,080 € is above the range of 415 to 839 €, which rests on the city's years (BH-330). WS-102: 690 € against 437 to 1,271 €. WS-103: 450 € inside 374 to 458 €. A rent never reads "differs" on the page: the page says "above the official range" on WS-101 and "inside the official range" on WS-102 and WS-103, and on WS-102 no green sign and no praise stand beside the rent. These are keys of the table that begin with `page_`: BH-316 holds them on the page, by the words of BH-315, and this test does not read them. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-237 on the three samples Is this rent normal gives exactly the results of the expected table" in `sites/flatwing/js/tasks/bh_237_samples.test.mjs`. It reads the table's lines under `F6`: `bar` and `marks` of the result of `rentMarks(check, null)`, where `check` is `rentOf(flat).check` for the sample with its listing (`withListing` of `js/ui/samples.js`)
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."; the page's words: his ruling of 31 December 2026 at about 12:10, "WORDS"

## BH-250 One function reads a file for the page

- Given: a PDF with text, a PDF whose floor plan stands on a page with text, a PDF page without text, a picture and a photo; and a PDF with a password, and one that breaks the reader
- When: the page's one function is given each file
- Then: it gives back the facts of this one flat, the suggested streets, the floor plan picture if there is one, and the reason when something was not read. It never throws: a file that cannot be read gives its reason and no fact. A PDF with text goes through readPdf and `listing_pdf.js`. readPdf gives the pictures of the pages that hold a drawing, with text on that page or without (BH-300); it cannot tell a floor plan from a photo. The floor plan is the first of these pictures in which the Rooms reader finds walls. The function looks at the pictures one at a time, in the order of the pages: readPdf hands it each picture when it is made (`onPicture`, BH-300), and it hands that picture to `findWalls` and waits for the answer. It stops at the first picture with walls: that picture is the plan, and no later picture is made or looked at. So "more than one fits" cannot happen any more. `findWalls` is the walls check of the measurement of 31 December 2026 (`.claude/worktrees/_preview-keep/phase/measure-4.md`): a copy of the picture with a long side of 1100 pixels, `toFlat(image, 60)` of `packages/plan-reader/to_flat.js` and `isPlan` of `packages/plan-reader/ui/plan_math.js`. It needs no OCR. In the measurement it found all 5 plans and 14 of 15 photos of plans, and it said yes to none of 15 other pictures. The plan itself is kept as readPdf made it. At most 16 pictures of a file are looked at (BH-300). Two time limits hold: 5 seconds for the walls check of one picture, and 60 seconds for the whole file. A picture whose check is not done after 5 seconds counts as a picture without walls, and the search goes on with the next one. When no picture has walls (after the last picture, after the 16th, or at the end of the 60 seconds) there is no plan yet, and the result holds the pictures that were looked at (`pictures`, each at the size of the walls check), for the row to ask (BH-267). A PDF without any picture has no plan and nothing to choose from. The printed words of a page without text, of a picture or of a photo are read by readSheet. When an address is certain: from a PDF with text, when `listing_pdf.js` suggests exactly one street with its house number, that one is the fact `address` and no street is suggested; when it suggests two or more, there is no address and all of them are suggested streets, for the row to ask (BH-267). From a page without text, an address that the sheet reader does not mark as sure is a suggested street, never a fact. A fact that two labels name is no fact: its values stand under `unsure` (BH-254). The result also holds the words of the PDF's pages as one text (`text`, the pages joined by an empty line): this is the listing text that lane read gets (BH-171). It is held only while the page is open (BH-255)
- Observable: the result of `readFlatFile(file, readers)` in `sites/flatwing/js/ui/read_file.js` with stand-ins for the readers, `{ facts, unsure, streets, plan, pictures, why, text }`, and which stand-in was called for which file: readPdf and `listing_pdf.js` for a PDF with text, also when a page with text holds the plan; readSheet with the page's picture for a page without text; a decoder and readSheet for a picture and for a photo. A PDF with a password gives a `why` that names the password. `text` is "Invented listing" for the PDF with one page of text, and for the PDF with two such pages the words of both, joined by an empty line. Three more PDFs, with a stand-in for `findWalls` among the readers and a stand-in for readPdf that hands its pictures to `onPicture` one after the other. Two photos, then a plan, then one more picture (walls in the third and in the fourth) give `plan` equal to the third picture and no `pictures`: `findWalls` got the first three pictures, each once and never two at a time, it never got the fourth, and the third call of `onPicture` got the answer `true`. Three pictures without walls give `plan` null and all three under `pictures`. With `pictureMs: 20`, a `findWalls` that never answers for the first picture and finds walls in the second gives `plan` equal to the second picture. `js/ui/read_file.js` exports the limits: `PICTURE_MS` is 5000 and `FILE_MS` is 60000. `readFlatFile(file, readers, { pictureMs, fileMs })` takes shorter ones for a test, and readPdf gets `fileMs` as its `deadline`. Not looked at by this test: an address that the sheet reader marks as sure; what the plan picture of a picture file is
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3; the floor plan of a PDF: D-077; which picture is the plan: his ruling of 31 December 2026 on choice 4, reading (a) (D-089); 16 pictures, one at a time, and the search stops at the plan it finds: his ruling of 31 December 2026 after the measurement (D-111)

## BH-251 The readers load only after a file was chosen

- Given: the page before any file was chosen
- When: the page is loaded
- Then: no file of pdf.js, of tesseract.js or of the German data is asked for. They are asked for only after a file was chosen, and only from our own host
- Observable: `READER_PATHS` of `js/ui/read_file.js` (`pdf`: lib, worker, wasm; `ocr`: lib, worker, core, lang): every path is a path on our own host. `index.html` and the modules it loads at the start (their static imports, and theirs) name none of these files, and no file under `js/` outside `vendor` names a host of another party
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3 (D-048)

## BH-252 The page shows what it is doing and offers "Stop"

- Given: a file is being read
- When: the row is shown, and then "Stop" is pressed
- Then: the row says which step runs, with a button "Stop". The step is one sentence that the reader gives while it works; its words are free. After "Stop" the reader is told to stop, the reading ends with no fact, no street and no picture, and the row shows no step, no "Stop" and no fact
- Observable: `readFlatFile` with `signal` and `onStep`: after the stop the stand-in for the reader holds an aborted signal, and the result is empty. The HTML of `rowView(row)` for `readingRow(state, fileName, step)` and then for `stopRow(state, rowId)`, of `js/ui/rows.js` and `js/ui/views/rows.js`
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3

## BH-253 'wasm-unsafe-eval' only for the OCR worker

- Given: the headers the site is served with, `sites/flatwing/_headers`
- When: they are read
- Then: the page's own script-src line is as before: 'self' and one hash. 'wasm-unsafe-eval' stands in no policy but that of the OCR worker's own response (`/js/vendor/ocr/worker.min.js`), and 'unsafe-eval' stands nowhere. The whole policy line of the OCR worker's own response is exactly: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'`. It has these four parts and no other, and no wider source in any of them: no wildcard, no host and no scheme
- Observable: the parsed `_headers` file, as `flows/fix1_security.test.mjs` reads it. The block of `/js/vendor/ocr/worker.min.js` holds one policy line, and its parsed parts are equal to the four above, value for value
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 3 (D-070, D-048)

## BH-254 Not sure is shown as not sure

- Given: three results of BH-250: an address that is not sure, a fact that two labels name, and an unsharp picture on which the reader found nothing sure
- When: the row of each is shown
- Then: a fact that is not sure is shown as not sure, and no guess is shown as a fact. A size that two labels name shows with the words "not sure" beside it. One suggested street shows as a button to press, with the question which address it is, and the row does not say "Address found". For the unsharp picture the row asks for the address and says "floor plan needs a look"
- Observable: the HTML of `rowView` for `fileRow(state, fileName, result)` with the three results. The fact that two labels name stands in `unsure` of the result, not in `facts`
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3 (D-048)

## BH-255 The file is not stored and not sent

- Given: a file that was read
- When: what the page keeps and what it sent are looked at
- Then: the file and its whole text are in nothing the page keeps on the device and in no request. The text of the listing goes to the free model only through lane read, after the cleaning (BH-171)
- Observable: what `write` of `js/keep.js` gives for the state with the file's row: a sentence that only the file holds is not in it, also not in base64. A stand-in for fetch is never called
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3 (D-061)

## BH-256 The floor plan picture stands in the Rooms step

- Given: a file whose reading gave a floor plan picture: also a normal listing PDF, whose floor plan page has text or has none (BH-300)
- When: the Rooms step of that flat is opened
- Then: today's step already holds that picture, and the visitor does not choose it again. The picture is the first one in which walls were found, where the search stopped (BH-250), or the one that the visitor chose on the row (BH-267). A file is searched through 16 pictures at most, one at a time (BH-300). The step reads walls and needs no OCR, so it does not wait for libtiff's licence file; only reading printed words from a picture waits (BH-257). "Found your flat", the four corners and the frame drawn by hand are not part of this (D-051)
- Observable: `createStep({ load, box, onFlat, pictureOf, toBlob })` in `js/ui/plan.js`: when the step of that flat opens, the stand-in for the plan step is loaded once with the picture and `{ kind: "scan" }`. It is not loaded again when the step opens a second time, and not for another flat
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 3 (D-077); the search: his ruling of 31 December 2026 after the measurement (D-111)

## BH-257 Pictures are not offered until libtiff's licence is there

- Given: the repository without `sites/flatwing/licences/readers/libtiff.txt`
- When: the start page is shown and a picture is dropped
- Then: the page does not offer the picture path: the file field takes PDF only, no label names a photo or a picture, and no OCR file is published. The dropped picture gets a row that says "pictures cannot be read yet", and no reader is called for it; a PDF with text is read all the same. The floor plan picture of a PDF goes to the Rooms step all the same, from a page with text or without (BH-300, BH-256): only reading printed words from a picture waits. So the printed words of a PDF page without text are not read yet either
- Observable: `PICTURES` of `js/ui/read_file.js` is true only when the licence file is there. The HTML of `startView` (the file field accepts PDF only; the phone button reads "PDF", not "PDF or photo"), the `why` of the result and the line of the row, and `READERS` of `copy-readers.mjs`, the list of published reader files. The test looks whether the licence file is there: with it, pictures are offered and the labels are those of BH-261
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 4 (D-071, D-077)

## BH-258 The readers in real Chrome

- Given: the drawn sheets and PDFs of the repository, never the builder's own listing, sheet, name or address
- When: each is chosen on the page in real Chrome, also on a processor four times slower
- Then: the flat page shows the facts ("the facts show" means the flat page, not the row), the page says what it is doing and "Stop" works; about 2 MB are loaded for a PDF and about 4.5 MB more for reading a picture, all from our own host and none before a file was chosen. Once the picture path is published, the OCR runs with the policy of BH-253
- Observable: a browser test that serves the staged site with its real headers. Its browser test is written by lane integration together with the build: a lane may add a new BH test, it may not change one. The test will be in `sites/flatwing/flows/readers_cases_test.mjs`: after Search and "See this flat" the flat page holds the rent, the size and the rooms of the file. The readers' browser files, this one and `flows/readers_host_cases_test.mjs`, fail without `FLATWING_KIT` and do not skip; they still skip without Chrome or without a local port
- Hero: no
- Status: browser
- Source: Quân's order of 31 December 2026, item 3; answer 3: "Prove in real Chrome that the OCR runs with it" (D-070)
- Changed: 1 January 2027, Quân's answers, was: "the facts show", which could be read as the file's row; and the readers' browser file skipped without the kit, so it passed with 4 of 5 cases skipped (D-127)

## BH-260 What stands on the start page

- Given: the start page, with no flat kept in this browser
- When: it is shown
- Then: top to bottom, over today's night view of the city: Flatwing and its mark; the headline "Drop in the flats you saved."; the line "I fly to each building, check what the listing says, and ask what only the owner knows."; one box; the line about reading (BH-264); "No listing at hand? Try three samples" (phone: "Try three samples"), which is hidden while rows stand in the box (BH-364); "More". Gone are "One of these windows is yours.", "Show me in 30 seconds" with tour.js, tour.json and their tests (`js/ui/tour.js`, `js/ui/views/tour.js`, `data/baked/tour.json` and `flows/tour.test.mjs`), the three sample tiles, "Try it as the owner", "Start over" and its two paragraphs. The recorded address that many tests use lives on as a test fixture, with the same content: `sites/flatwing/flows/fixtures/recorded_address.json`. `sites/flatwing/scripts/check_view.mjs`, `flows/tour_record.test.mjs` and the capsule, flight, parts, scene_bugs and scene_smooth cases read the fixture. No file of the page reads it
- Observable: the HTML of `startView(state, { modelReads })` in `js/ui/views/start.js`: these texts in this order, and none of the texts that are gone, also after "Start over"; no module of the page loads a `tour.js`; the file `data/baked/tour.json` is not in the repository, the fixture `flows/fixtures/recorded_address.json` is, and no file under `js/` or `agents/`, and not `index.html`, names `tour.json` or `recorded_address`. The night view behind the page is not looked at by this test: only real Chrome shows it (BH-279)
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4 (D-062)
- Changed: 1 January 2027, item j, added: "Try three samples" is hidden while rows stand in the box (BH-364), and the headline on a phone (BH-365) (D-125)

## BH-261 The box

- Given: the start page on a laptop and on a phone
- When: the box is shown
- Then: laptop label: "Drop PDFs here, or paste a link, the text or an address"; phone label: "Paste a link, the text or an address"; placeholder "One or several". Two buttons stand inside it: "Choose files" (phone: "PDF or photo") and "Search". Until libtiff's licence file is there, the phone button reads "PDF" (BH-257)
- Observable: the HTML of the box (`form#ask-bar`) in `startView`: both labels and both wordings of the first button, each marked for its width with the class `wide` or `narrow`, the placeholder and "Search"; which wording shows at which width is BH-279
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4 (D-062)

## BH-262 On a laptop the whole page takes a drop

- Given: the start page on a laptop
- When: a file is dropped on the page outside the box
- Then: it is added as a row, the same as a drop on the box
- Observable: a drop of a PDF file on the body of the page's stand-in document, with `js/ui/dom.js` running: one row is added, and the browser is kept from opening the file itself
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4: "On a laptop the whole page accepts a drop, not only the box"

## BH-263 "Continue with your 3 flats"

- Given: a browser that still holds three flats of the visitor, one that holds one, and one that holds none
- When: the start page is shown
- Then: with three flats there is one row "Continue with your 3 flats", and with one flat the row has the real number 1: "Continue with your 1 flat". With none there is no such row; the sample flats do not count
- Observable: the HTML of `startView` for the three states. With one flat there is one row that starts with "Continue", and its text is exactly "Continue with your 1 flat": "1 flats" does not pass
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4: "Only when this browser still holds flats"

## BH-264 The line about the AI model

- Given: a release in which lane read sends nothing to a model, and one in which it really sends the listing's text
- When: the start page is shown
- Then: in the first the line says "The listing is read in your browser." In the second it says "An AI model reads the text of the listing. Contact details are taken out first." These are the exact words: the line promises no more than code does (BH-171), and this line never shows while nothing is sent. One switch decides both: `MODEL_READS`, a constant that `js/listing/read/read_listing.js` exports. The start page shows the second line exactly when it is true, and lane read sends the listing's text to a model exactly when it is true: with false the model is not called, and the page's own reader does the work. No other file sets it, so the page cannot say one thing and do the other
- Observable: the HTML of `startView(state, { modelReads })` with `modelReads` false and true. With true the HTML holds that sentence letter for letter, and not the words "Names, emails and phone numbers". Its default is `MODEL_READS`: `startView(state)` without the option shows the line that fits the constant. `readListing(text, { model, modelReads: false })` does not call the stand-in for the model and gives `by: "page"`; its default is the same constant. No file under `js/ui/` or `agents/`, and not `index.html`, sets a value by hand (none holds `modelReads:`). Which value a release has is not looked at by this test
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4; "DECIDED BY ME TODAY", point 1 (D-061); the exact line: his ruling C of 31 December 2026 on pull request 84 (D-086)

## BH-265 More

- Given: the start page
- When: "More" is opened
- Then: it holds three things and no other: use your own AI key, "Clear my data on this device", for builders. The key field stands directly in More, not in a second fold
- Observable: the HTML of More in `startView`: one fold (`details#more`) whose summary starts with "More"; in it the words about your own AI key, the key field with its Save button, the button "Clear my data on this device", and one link, for builders. No second fold, no other button and no other link
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4; answer 6 (D-073)

## BH-266 What was added shows as rows

- Given: one thing was added, and five things were added
- When: the box is shown, and then a remove button is pressed
- Then: each thing is a row inside the box, with a remove button and one line that says what was found, and a field to paste another stays. Remove takes that row away and nothing else. What a row shows of the thing (a file's name, a pasted link or text, a street, the line that says what was found) is shown as text, never as markup (BH-281)
- Observable: the HTML of the box with one row and with five rows, after `putInBox(state, text, { directory })` of `js/ui/rows.js`: each row's `rowView` stands in the box, with one line of the class `found` and one remove button. After `removeRow(state, rowId)` the other rows and the flats are as before. For a file named `<img src=x onerror=alert(1)>.pdf`, for a pasted link that holds that tag, and for a suggested street that holds it, the HTML of `rowView` holds no `<img`, and its words hold that text
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4

## BH-267 A row for a PDF or a picture

- Given: four results of BH-250: an address and a floor plan picture (the search stopped at the first picture with walls); an address and no picture at all; no address, a floor plan picture and three suggested streets; an address and three pictures without walls
- When: the row of each is shown
- Then: the first says "Address and floor plan found". A row says that a floor plan was found only after the Rooms reader found walls in a picture, never for a picture alone. The first is the row of a normal listing PDF too: its floor plan page may have text or none (BH-300), and this does not wait for libtiff's licence file. The second says exactly: "Address found. No floor plan picture found. A plan drawn as lines cannot be read: add a screenshot of the plan." The row says this for every PDF that gave no picture, because the page cannot tell a plan drawn as lines from no plan. The third asks which address it is, with the suggested streets as buttons: the address is never guessed silently, and the row has none until a button is pressed. The fourth shows its pictures as buttons and asks "Which picture is the floor plan?", with one more button "None of these": the plan is never guessed silently either. It is also the row of a file whose search ended at a limit, after 16 pictures or after 60 seconds (BH-250). A row with two pictures that both have walls does not exist any more: the search stops at the first. After a press on a picture the row says "Address and floor plan found", and that picture is the flat's plan (BH-256). After "None of these" the row says the sentence of the second. When an address counts as certain is said in BH-250
- Observable: the HTML of `rowView` for `fileRow(state, fileName, result)` with the four results; the row before and after `pickStreet(state, rowId, street)`; and the row before and after `pickPlan(state, rowId, index)`, where `index` is the place of the picture among the row's pictures, or null for "None of these". The words of the second row equal the sentence above. The fourth row does not hold "floor plan found" before the press
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4 (D-077); his rulings of 31 December 2026 on choices 3 and 4 (D-088, D-089); the search stops at the plan it finds: his ruling of 31 December 2026 after the measurement (D-111)

## BH-268 A row for a link to an owner with an agent

- Given: a link to a flat of an owner who answers through an agent: Lindenhof's `?flat=WS-101`, and `?flat=WS-999`
- When: the link is added, and then Search is pressed
- Then: the row says "This owner has an agent. I can ask it.", never "I can't open this site", and the link itself is not fetched. On Search Lindenhof confirms the reference, asked the way the page asks it today (`check_unit`): after the visitor's yes on the consent card of that site, never before (BH-014). For WS-101 the page flies to its existing sample WS-101 and makes no new flat; the flat's page opens on "See this flat" (BH-280). For WS-999 the row says "Lindenhof does not know this flat", nothing flies and no building is shown
- Observable: the HTML of the row; the state after `search(state, { checkUnit })` with a stand-in for Lindenhof's `check_unit`, and after `seeFlat(state, flatId)`; a stand-in for fetch that is never called. `checkUnit` stands for the page's whole asking of today, with its consent card
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4; answer 5 (D-072)

## BH-269 A row for a link to a portal

- Given: a link to a portal, and an address beside it
- When: both are added, and then Search is pressed
- Then: the portal's row says "It does not let me in. Print that page as a PDF and add it here." The link is never opened or fetched, and it does not block Search for the other row
- Observable: the HTML of the row; a stand-in for fetch that is never called; after Search the page flies to the flat of the address. A bare address has no listing to read, so its flat opens when the city's register has answered, as BH-004 says, and not on "See this flat"
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4

## BH-270 Text, an address or a question

- Given: a listing text, the same text a second time, an address, and a typed question
- When: each is put into the box
- Then: text or an address is read as today, and the same listing twice makes one row, not two flats. A typed question still goes to the assistant as today
- Observable: `putInBox(state, text, { directory, ask })`: the same text a second time, also with a line break at its end, leaves one row, and after Search there is one flat of the visitor. An address makes one row. A typed question is handed to `ask`, the stand-in for the assistant, and makes no row
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4

## BH-271 Search

- Given: rows in the box: some that can be opened and some that cannot; and a box with only rows that cannot be opened
- When: "Search" is pressed
- Then: the page flies to the first flat that can be opened and keeps the others in the row of flats. Search starts the flight and opens no flat page: the page of a flat with a listing opens on "See this flat" (BH-280), and a bare address, which has no listing to read, opens when the city's register has answered (BH-004). If no row can be opened, the page says what to do in that row and stays on the start page
- Observable: the state after `search(state, { checkUnit, read })` of `js/ui/rows.js`: `flying` is the first flat that can be opened, no flat page is open (`at`), and both flats of the visitor are in the row of flats; `seeFlat(state, flatId)` then opens the page. For the second box nothing flies, the start page still shows, and the row holds its instruction
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4

## BH-272 Try three samples

- Given: the start page
- When: "Try three samples" is pressed, and then Search
- Then: the press puts the three sample listings into the box as rows and opens nothing; the visitor then presses Search, the same way as with their own. The rows open the three existing sample flats, which stay marked as invented samples
- Observable: the state after `addSamples(state)`: three rows, nothing flies and no flat is open. After Search the page flies to the first sample, and after "See this flat" that sample is open: no new flat was made, it is still marked as a sample, and its page says that it is an invented sample
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4; answer 7 (D-074)

## BH-273 "Answer as the owner yourself"

- Given: a flat on which an owner's answer is shown
- When: the answer is looked at
- Then: "Answer as the owner yourself" stands next to it and opens what "Try it as the owner" opened (BH-070). The README has the same way in, and step 1 of its walk-through is "Try three samples, then Search"
- Observable: the HTML of `ownerAnswerView(answer)` in `js/ui/views/owner_answer.js`: one button "Answer as the owner yourself", with the action of today's "Try it as the owner". The text of `README.md` holds the same words, and its step 1 holds "Try three samples, then Search"
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4

## BH-274 No prepared message and no write tool

- Given: a flat whose owner has no agent, a flat whose owner did not answer, and "Ask all flats"
- When: the flat and All flats are shown, and the assistant's tools are listed
- Then: the page shows no German message to an owner and no copy button, in a flat and in All flats. The assistant has no `write_message` tool; a pasted reply is still read as before (BH-011, BH-012)
- Observable: the HTML of the ladder view and of the All flats view: no German message, no "copy", and the place for a pasted reply is still there; the lists of tools in `agents/site-actions.js`, `agents/rent-actions.js`, `agent-manifest.json` and `flatwing.hocon` do not name `write_message`
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4, "Also goes" (D-075)

## BH-275 "Check at the viewing"

- Given: a flat that shows a question which no source has answered: the listing, the city data, the owner's agent, a pasted reply. For example its owner has no agent, did not answer, or the visitor said no. Nothing was pressed
- When: the flat is shown, and then an answer comes from one of these sources
- Then: the question is open from the moment the flat shows it, and nothing has to be pressed for that. It stands in a short list "Check at the viewing" on that flat until an answer comes; then it leaves the list. The list is part five of the section "Only the owner knows": on a flat whose owner has an agent it holds every open question that is not one of the offered questions, and on a flat whose owner has no agent it holds the offered ones too, first (BH-326, BH-319). "See it" is no entry of the list: it is the last step (BH-327). The list holds no text to send
- Observable: the HTML of the flat's view function for a flat on which nothing was pressed: `section#viewing-check` starts with the title "Check at the viewing" and holds the question (the pets question of the sample), and no German text, no link, and no button other than the one of "Really on offer?" when that is an entry (BH-326); after the answer the list does not hold the question
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4, "Also goes" (D-075); open without a press: ruling of the lead of 31 December 2026; "every other open question stands in "Check at the viewing"": Quân's ruling G of the same day on pull request 84 (D-101)

## BH-276 Start over

- Given: All flats, with flats of the visitor and an AI key of his own
- When: "Start over" is pressed, and then its Undo
- Then: "Start over" is a small link at the end of All flats, with its Undo, and it is not on the start page. It is the last button of All flats, apart from its Undo and the buttons of the line about what the device keeps. It does not touch the AI key
- Observable: the HTML of the All flats view (`listView`) and of the start view; the key in the tab's storage after `startOver`; the flats after `undo`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 6 (D-073)

## BH-277 The organisers' marks

- Given: the start page with More closed
- When: the organisers' check looks for its marks
- Then: the marks data-agent-check input, send, key and key-save and the ids #q and #go still work, also with the key field inside More: #q is the box's field with the mark input, #go is "Search" with the mark send. More is one fold whose summary holds the word "settings", so the check opens it and finds key and key-save; a mark start, where the page has one, stands on a control that can be seen
- Observable: the ids and the data-agent-check attributes in the HTML of the start view function, and the text of More's summary
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, item 4: "What must stay true"

## BH-278 The start page uses the page's own parts

- Given: the start page with none, one and five rows
- When: its styles are checked
- Then: it uses the existing colours, buttons and radii of `styles/parts.css` (D-054) and no new style of button. The checks `parts.test.mjs` and `parts_css.test.mjs` hold for this page too
- Observable: `flows/parts_css.test.mjs` over the style sheets, and the parts cases in real Chrome with the start page among their screens. Its browser test is written by lane integration together with the build: a lane may add a new BH test, it may not change one. The test will be in `sites/flatwing/flows/parts_cases_test.mjs`, as new cases beside the old ones
- Hero: no
- Status: browser
- Source: Quân's order of 31 December 2026, item 4: "What must stay true" (D-054)

## BH-279 Sizes of the start page

- Given: the start page with none, one and five rows, at 390x844, 768x1024 and 1280x800
- When: it is shown in real Chrome and walked by keyboard
- Then: the page stands over today's night view of the city. Text is at least 14 px, targets are at least 44 px, everything works by keyboard, and no row, button or label overlaps another. A laptop shows the laptop label and "Choose files", a phone shows the phone label and "PDF or photo" ("PDF" until libtiff's licence file is there, BH-257)
- Observable: a browser test at the three sizes with the three numbers of rows. Its browser test is written by lane integration together with the build: a lane may add a new BH test, it may not change one. The test will be in `sites/flatwing/flows/start_sizes_cases_test.mjs`
- Hero: no
- Status: browser
- Source: Quân's order of 31 December 2026, item 4: "What must stay true"

## BH-280 "See this flat"

- Given: a flat's listing has been read, in three cases: after Search on the start page, when the camera has flown to the building; after "+ Add"; after the assistant's `add_listing`
- When: the visitor presses nothing, and then presses "See this flat"
- Then: the page stays where it is and offers "See this flat"; it never jumps to the flat by itself, whatever time passes. The flat's page opens only on that press. This holds for every way a listing comes in: the box on the start page, "+ Add", and the assistant's `add_listing`. A bare address has no listing to read: its flat opens when the city's register has answered (BH-004)
- Observable: for each of the three cases, the page's state after the reading is done and the test's clock has run on 60 seconds: the page shows what it showed before (after "+ Add" and `add_listing` this is another flat's page), the new flat's page is not open, and the view holds one button "See this flat"; after the press the new flat's page is open. After Search this is `search` and `seeFlat` of `js/ui/rows.js`; the other two cases run `js/ui/dom.js` on a stand-in document
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 3 (D-063); every way a listing comes in: ruling of the lead of 31 December 2026

## BH-281 F1 on the page

- Given: Search flies to a flat that has a listing text
- When: the camera flies, and claims arrive
- Then: the reading starts by itself, with no button. Each claim shows with its exact words, in the block "What the listing says" (BH-355), and once code has set it with its result word (fits, differs, ask, too early, not allowed) and what it was held against, as "Checked against: <source>, <date>" (a source with an address is its name as a link). A rent claim is the one exception: it never reads "differs" or "fits" on the page. The page writes the words of BH-242 for it: "above the official range", "inside the official range" or "depends on the year built". On a flat with a hard warning sign, and on a flat that must not be praised (BH-226), the rent's line has no green sign and no word of praise beside it: on WS-102 "inside the official range" stands as plain words. A claim that differs counts in the flat's headline too, the summary of "Really on offer?". While one claim of the flat has the result "differs" and was not held against a wish, that headline is not "Nothing contradicts the city. That is a good sign, not a promise.", and no line of the flat calls anything a good sign. In its place the headline counts those of them that the owner has not answered (answered: a statement after "Clear this up" that names a fact, or an answer that closes the question about that claim's kind): "One thing to ask about." or, for example, "2 things to ask about." A headline that warns stays as it is: the one of a hard or a soft sign, and the desk's reason to ask. So WS-101, whose listing says "Erbaut: 1925" where the city's block has no house of that year, shows no good sign. Also: nothing shows an agent at work while none is working. The words of a listing, of a PDF, of a link and of an owner's answer are data: every view shows them as text, never as markup, so a "<" in them shows as a character and no tag of theirs reaches the page
- Observable: the stand-in for the reader (`read` of `search`) is called once, with the listing's text and with no further action. `gotClaims(state, flatId, { claims, by, why? })` puts the answer on the flat, and `claimsView(flat)` in `js/ui/views/claims.js` shows one entry per claim, in the order and with the fold of BH-355, with its exact words, its result word (for a rent claim the words of `resultWords`, BH-242), and its source and date when it has them. For a rent claim with "differs" and the source "Berliner Mietspiegel 2026" the entry holds "above the official range" and not the word "differs"; with "differs" and the source "your wish" it holds "above your rent limit". The green sign is the mark `data-tone="good"` on the entry of a claim that fits. For the sample WS-102 with its rent claim "Kaltmiete: 690 €" and the result "fits", the entry holds "inside the official range", has no `data-tone="good"`, and holds none of the words "good", "fair", "cheap" and "great". Before the reader is called, and after the answer, the views hold no word of work ("reading", "asking", "working", "looking it up"); the line of BH-264 does not count. For a claim whose quote and source hold `<img src=x onerror=alert(1)>`, and for an answer whose `why` holds it, the HTML of `claimsView` holds no `<img`, and its words hold that text. `headlineOf(state, flat, result)` of `js/ui/views/fit.js`, for a flat that holds claims and a `result` of the level "none": with the six claims of WS-101 as the expected table holds them it gives "2 things to ask about." (the rent and the year); with the year claim alone as "differs" it gives "One thing to ask about."; neither holds "good sign" or "Nothing contradicts". With every claim as "fits" or "ask", and with one rent claim that differs against the source "your wish", it gives today's line. For a `result` of the level "hard" it gives that result's own headline. The test is "BH-281 no good sign in the headline while a claim differs" in `sites/flatwing/flows/bh_281_read.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1 (D-068); the words for a rent, and no green sign and no praise on WS-102: his ruling "Words" of the same day on pull request 84 (D-098); Quân's order of 31 December 2026, item 4: "Do not show an agent at work that is not working"; no good sign while a claim differs: the lead's ruling for the fix round of 31 December 2026, after the taste lens of round 3. The words "One thing to ask about." are the drafter's, after the desk's line of today ("One thing to ask about: ...")
- Changed: 1 January 2027, item c, was: each claim shows "at its place or under "about you"", one entry per claim "marked with its place" (D-122). The claim's place on the building stays the world's (BH-190)
- Changed: 2 January 2027, part A, was: the headline counted every claim that differs, and a claim showed its source and date with no words before them

## BH-282 The samples are read live

- Given: a sample flat is opened by Search, with a free model that answers, and with one whose free amount is used up
- When: F1 runs
- Then: F1 reads the sample's own listing text (TEXTS in `js/ui/samples.js`) live, not a recording, and the flat stays marked as an invented sample. If the free amount is used up, the page says so and shows only the code's checks: it shows the sentence `why` of the reader's answer (BH-176). The same holds when the model hangs, cannot be reached or fails in another way (BH-178): after the time limit the page says that the AI model did not answer, and shows only the code's checks
- Observable: the text that the stand-in for the reader gets is the sample's own; no file under `js/` or `data/` holds a claim of a sample; the HTML of `claimsView` for an answer with `by: "page"` holds its `why`, for the sentence of BH-176 and for the sentence of BH-178; the flat's page says "invented"
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 7 (D-074)

## BH-283 The questions offered show on the flat

- Given: a flat for which lane tasks gives three questions, and one for which it gives none
- When: the flat is shown
- Then: the first shows the three questions, each with its one line that says why. They stand in the section "Only the owner knows", after what is already answered and before the field "Ask the owner" (BH-326). On a flat whose owner has an agent each is a button, and a tap opens the card of F (BH-325) with that question; nothing is sent before the yes. On a flat whose owner has no agent they are the first entries of "Check at the viewing", and no buttons (BH-319). "Really on offer?" is among them while it is open (BH-243); its tap opens the page's own check of the listing (BH-326). The second shows no offered question and no empty place for one. A question and its why are shown as text, never as markup
- Observable: the HTML of `flatView(state, { questions })`: `questions(flat)` is a stand-in for the function of BH-233, which is the default. Three entries, each with its question and its why; with no question, no entry and no place for one. On a flat whose owner has an agent each entry holds one `button`: with `data-action="offer"` for an entry whose `fact` is "genuine", and with `data-action="ask-offered"` for every other. On the running page, after a tap on an entry of WS-101, the card shows `{ domain, ref: "WS-101", question }` with that entry's question (`askOwner`, BH-284), and the owner's site was not called before "Send it". For Ms Weber's sample the three stand first in `section#viewing-check`, each with its why, and only the entry of "Really on offer?" holds a `button`. For an entry whose question and why hold `<img src=x onerror=alert(1)>`, the HTML holds no `<img`, and its words hold that text
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 4 (D-064); where they stand, and that a tap opens the card of F: his ruling G of the same day on pull request 84 (D-101)

## BH-284 F2 on the page: ask the owner

- Given: a flat of an owner with an agent, and the visitor's question "I have a dog, do they accept it?"
- When: the question is sent, and the owner's answer comes
- Then: the question goes to the owner's agent in the visitor's own words, and only after his yes on a consent card, as today (BH-009, BH-014). Before the card is made, code takes email addresses and phone numbers out of the question, with the cleaning of a listing (BH-171): Flatwing never hands on a contact (BH-289). The same holds for his reply to a question back: it goes out through a call of its own, `replyOwner`, is cleaned the same way, and waits for a yes on a card of its own. That card shows the flat's reference, the question that the reply answers, and the cleaned reply. If that cleaning throws, or a check still finds an email address or a phone number, no card is shown, nothing is sent, and the page says why (as BH-172). The card is built from the directory's line and shows who is asked (the site's name and its domain) and exactly what is sent, each value as text: the flat's reference and the cleaned question. It is the short card of BH-325, and it says "Exactly this is sent.", never "Only the flat number WS-101 is sent" (BH-329). On "Send it" the request holds the owner's domain, the flat's reference and that question, and nothing else: it is what the card showed, letter for letter. On "Do not send" the page says "Nothing was sent", and the question stays in its field. BH-031 holds as it is, for the cleaned text. The answer shows as yes, yes if with its condition, no or a person must answer, with the rule quoted, the owner's name and the day; a question back shows with a place to answer it. For a flat the owner does not know, the page says "Lindenhof does not know this flat". The owner's words (the rule, the condition, the question back, the name) are shown as text, never as markup
- Observable: `askOwner(flat, question, { consent, ask, clean? })` in `js/ui/ask_owner.js`. `consent(card)` stands for the page's consent card: it gets `{ to: { name, domain }, sends: { domain, ref, question } }` and gives a promise of true ("Send it") or false ("Do not send"). With false, `ask` is not called and the result is `{ sent: false, sentence }`, where the sentence holds "Nothing was sent". With true, `ask` gets exactly `card.sends`, here `{ domain: "lindenhof.example", ref: "WS-101", question }`, and the result is the owner's answer. For a question that holds "max@example.org" and "0170 1234567", neither stands in `card.sends.question` or in the request. `clean` is the cleaning, by default `clean` of `js/listing/read/clean.js`; the second check is `hasContact` of the same file. With a `clean` that throws, and with one that leaves the address in, `consent` and `ask` are not called and the result has a `sentence` that is not empty. `replyOwner(flat, question, reply, { consent, ask, clean? })` in the same file: `consent(card)` gets `{ to: { name, domain }, sends: { domain, ref, question, reply } }`. With false, `ask` is not called and the result is `{ sent: false, sentence }` with "Nothing was sent". With true, `ask` gets exactly `card.sends`. A reply that holds "max@example.org" and "0170 1234567" is sent without them. With a `clean` that throws, and with one that leaves the address in, `consent` and `ask` are not called and the result has a `sentence` that is not empty. The HTML of `consentCardView(card)` in `js/ui/views/consent_card.js` holds the name, the domain, every value of `sends`, and the buttons "Send it" and "Do not send"; its parts and its words are held by BH-325. The HTML of `ownerAnswerView(answer)` for each of the four answers, for a question back and for `known: false`; for an answer whose rule, condition, question and name hold `<img src=x onerror=alert(1)>`, the HTML holds no `<img` and its words hold that text
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F2 (D-068); the reply: his ruling of 31 December 2026 on pull request 84, open point 4 (D-081)

## BH-285 F3 on the page: clear this up

- Given: a flat with a claim that differs, a flat where no claim differs, and the sample WS-102
- When: the flat is shown, "Clear this up" is pressed, and the owner's answer comes
- Then: "Clear this up" appears only on a flat whose owner has an agent that can be asked. On a flat whose owner has no agent, or whose agent did not answer, the question itself stands in its place (BH-321, BH-322). There it appears only at a claim that differs and that may be sent: never at a claim whose source is "your wish" or whose place is "about you" (BH-187), and never at a claim of the kind "rent": the listing states its own rent, so there is nothing to contradict, and "Is this rent normal?" is the place for it (BH-315). A press sends nothing yet: a consent card comes first, as today (BH-014). The card is built from the directory's line and shows who is asked (the site's name and its domain) and exactly what is sent, each value as text: the flat's reference and the claim's evidence (the quote, the kind, the sentence of what the data says, the source, the date; BH-187). It is the short card of BH-325: its box holds the claim and its evidence, whole. The quote passes the same cleaning as a question (BH-284), so no email address and no phone number of a listing reaches the owner. On "Send it" the owner gets the reference and that evidence, and nothing else. On "Do not send" the page says "Nothing was sent", and "Clear this up" stays at the claim. After the answer both statements stand side by side, the listing's and the owner's, each with its source and day, and one line of code says which one the data fits; for WS-102 the result is "Lindenhof does not know this flat", with no second statement and no such line, and nothing is compared. The owner's statement is shown as text, never as markup
- Observable: the HTML of `flatView` for five flats: a claim that differs with the register as its source has one button "Clear this up"; a claim that fits, a claim that differs with the source "your wish", a claim "about you" that the test marks as "differs", and a rent claim that differs with the official range as its source have none. `clearUp(state, flatId, quote, { consent, ask, evidenceFor, whichFits })` in `js/ui/clear_up.js` with stand-ins for the card, the owner and lane check. Its result is always the page's new state, which `flatView` shows; it has one shape. When the owner's agent does not answer, the flat of that state holds `silent: { by, sentence }` (BH-322). `consent(card)` gets `{ to: { name, domain }, sends: { ref, claim } }`, where `claim` is the evidence. With false, `ask` is not called, and the flat's view holds "Nothing was sent" and still the button. With true, `ask` gets exactly `card.sends`. When `evidenceFor` gives null, `consent` and `ask` are not called. A quote that holds "0170 1234567" is sent without it. After the answer the two statements stand in one section (`data-statements`), and the line (`p.fits`) names the owner when the stand-in says "the owner"; a statement that holds `<img src=x onerror=alert(1)>` leaves no `<img` in the HTML
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3, lane integration (the two statements) (D-068); no "Clear this up" at a rent claim: his ruling B of 31 December 2026 on pull request 84 (D-085); only on a flat whose owner has an agent: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094)

## BH-286 F4 on the page: too early to ask

- Given: a flat whose listing asks for a copy of the ID and asks whether the visitor smokes
- When: the flat is shown
- Then: "Too early to ask" appears with one line per thing: its exact words, the sentence that BH-223 or BH-224 gives for it, the file and the page where the table has them, and one sentence that this is guidance by the data protection authorities, not legal advice. The flat is never praised: no headline, no line of the assistant and no "Go and see it" calls it good. For the copy of the ID the line says "Not allowed at a viewing. The guidance names no later stage for it.", and for smoking "This is not covered by the guidance." The exact words of a listing in a line are shown as text, never as markup
- Observable: the HTML of `flatView` for a flat that holds the result of `tooEarly` (`flat.early`, BH-221 to BH-226): two lines with these parts, the sentence, and never the words "not allowed" for smoking. The line of the copy of the ID holds its sentence above, and the view holds neither "Not yet" nor "no stage". A line whose `quote` holds `<img src=x onerror=alert(1)>` leaves no `<img` in the HTML, and its words hold that text. The flat's headline holds no "good", "great" or "go and see", and All flats, which shows "Go and see it" for this flat without F4, does not show it. What the assistant is told with every question, `pageData(state)` in `agents/site-actions.js`, holds the words "do not praise" when this flat is open and in All flats, and does not hold them for the same flat without F4. The assistant's own answer is not looked at by this test
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4, and answer 2 (D-068, D-069); the sentences: his ruling D of 31 December 2026 on pull request 84 (D-087)

## BH-287 F5 on the page, step 1: will the owner sign?

- Given: the sample WS-101, whose owner has an agent; the sample of Ms Weber, WS-103, whose owner has none; an owner who says yes, one who says no, and one who does not know the flat
- When: the entry "Can I register here?" is shown (BH-314), and step 1 is tapped on WS-101
- Then: step 1 shows its exact sentence, "Will the owner sign the Wohnungsgeberbestätigung? You need it to register.", and under it what step 1 knows (BH-227): signs it, with the owner's name and the day; does not; not asked yet; or "The owner named in the listing does not know this flat." It has no field for a citizenship or a job, and it works without step 2. On a flat whose owner has an agent, a tap on step 1 opens the card of F and asks: the short card of BH-325. The card shows who is asked and exactly what is sent: the flat's reference and the sentence "Will the owner sign the Wohnungsgeberbestätigung?", and nothing else. On "Send it" the owner gets these two. On "Do not send" the page says "Nothing was sent", and step 1 stays "not asked yet". The answer shows as every answer of an owner, with the rule quoted, the owner's name and the day. On a flat whose owner has no agent, or whose agent did not answer (BH-322), there is nothing to tap: the sentence of step 1 is an entry of "Check at the viewing" (BH-275), and a pasted reply can answer it (BH-320). `openQuestions(flat)` gives the sentence there, as its last entry (BH-319). If the owner says no, by its agent or in a pasted reply, that stands in the flat's headline as something against the flat: "Lindenhof will not sign the Wohnungsgeberbestätigung", with the owner's name and the day, or with "from the owner's reply" and the day. The headline then does not praise the flat for registering. For a flat the owner does not know, step 1 says "The owner named in the listing does not know this flat.", and so does the checklist under "From the owner" (BH-240). The owner's words are shown as text, never as markup
- Observable: the HTML of `registerEntryView(flat, state)` in `js/ui/views/register_here.js`. For WS-101 with nothing asked: the sentence of step 1, "not asked yet", one button with the action `register-owner`, and no button with the action `register-group`. For WS-103: the sentence, "not asked yet", and no such button; `section#viewing-check` of `flatView` holds the sentence. The flat keeps the owner's answer about registering in `flat.signs` (contract "Can I register here?"), and the entry shows `signsState(flat.signs)`: for WS-101 with `signs` set to the answer "yes" of the owner's fixture (its case `signs`), `registerEntryView` holds "signs it", the rule, "Lindenhof" and the day, with no page walked. `askSigns(flat, { consent, ask, clean?, waitMs? })` in `js/ui/ask_register.js` asks through `askOwner` (BH-284): `consent(card)` gets `{ to: { name, domain }, sends: { domain, ref: "WS-101", question: "Will the owner sign the Wohnungsgeberbestätigung?" } }`, and `sends` has these three keys only. With false, `ask` is not called and the result is `{ sent: false, sentence }` with "Nothing was sent". With true, `ask` gets exactly `card.sends`. For the answer "yes" the entry holds "signs it", the rule, "Lindenhof" and the day. For "no" it holds "does not", and the headline of `flatView` holds "will not sign the Wohnungsgeberbestätigung", "Lindenhof" and the day; with a pasted reply read as no, it holds "from the owner's reply" and the day. For `known: false`: "The owner named in the listing does not know this flat.", and not the words "not known". A rule that holds `<img src=x onerror=alert(1)>` leaves no `<img` in the HTML
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F5 (D-068); step 1, the owner's no in the headline: Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095); "Lindenhof did not answer": Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094); the card of F: his ruling F (D-100); the sentence for an owner who does not know the flat, and the yes of Lindenhof on WS-101 by its house rule (BH-208): his ruling of about 12:10 the same day, "The open cells", points 4 and 5 (D-097)

## BH-288 F6 on the page: is this rent normal?

- Given: a flat with both marks, and one with only the official range
- When: "Is this rent normal?" is shown
- Then: the flat's bar stands between two marks, the official range and GUTHMANN's asking rents, each with its source and its date. The words beside it come from code, and they are whole phrases: for the official range "above the official range", "inside the official range" or "below the official range", from where the result says the bar stands (BH-231), and the same for "GUTHMANN's asking rents". The view never writes "differs" or "fits". Where the flat's rent claim reads "depends on the year built" (BH-242), the view writes these words for the official range, so that the flat says one thing about its rent. On a flat with a hard warning sign, and on a flat that must not be praised (BH-226), no green sign and no word of praise stands beside the bar: on WS-102 the line is "inside the official range" and nothing more. A mark that is not known is not drawn; the page says "not known" and why. Where GUTHMANN was not asked, the button that asks it and its consent card stand at that line. A mark's source, and the reason of a mark that is not known, can be words of another site (GUTHMANN's): they are shown as text, never as markup
- Observable: the HTML of `rentMarksView({ bar, marks })` in `js/ui/views/rent_marks.js` for the results of `rentMarks` (BH-230, BH-232): two marks and the bar, or one mark with "not known" and the reason. For the positions "above", "inside" and "below" the HTML holds the three phrases for the official range, and never the words "differs" or "fits". `rentMarksView(result, { words?, plain? })`: with `words: "depends on the year built"`, the rent claim's words that the flat's view hands in, the HTML holds these words and not "inside the official range". With `plain: true`, which the flat's view sets for a flat with a hard warning sign or one that must not be praised, the HTML has no `data-tone="good"` and none of the words "good", "fair", "cheap" and "great"; for the sample WS-102 the flat's view sets it. For a mark whose `source` holds `<img src=x onerror=alert(1)>`, and for one whose `why` holds it, the HTML holds no `<img`, and its words hold that text
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F6 (D-068); the phrases, and no green sign and no praise on WS-102: his ruling "Words" of the same day on pull request 84 (D-098). "Below the official range" is the drafter's: his three phrases name no rent under the range
- Changed: 2 January 2027, part A, was: the GUTHMANN mark said only "not asked"

## BH-289 Flatwing never asks for a name or a contact

- Given: every view of the page: the start page, More, a flat, All flats and the assistant
- When: each is shown, and what the page keeps is read
- Then: no field asks for the visitor's name, email address or phone number, and nothing the page keeps holds one. A viewing is booked in the owner's own window, as the last step
- Observable: the HTML of every view function holds no field for a name, an email address or a phone number; the shapes that `js/keep.js` writes hold no such key
- Hero: no
- Status: waiting
- Source: Quân's order of 31 December 2026, "DECIDED BY ME TODAY", point 6 (D-066)

## BH-290 The 100 listings and questions

- Given: the measure set in `eval/`
- When: it is loaded
- Then: 100 cases: listings and questions, each with its expected answer and the function it is for. Every function F1 to F6 has cases
- Observable: `eval/cases.json`, read by a test: 100 cases, each `{ function, input, expected, source }` with a function of F1 to F6, and every function has at least one case
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "Lane measure writes the 100 listings and questions with expected answers" (D-068)

## BH-291 Expected answers come from the contract, not from the code

- Given: the measure set and the code that loads it
- When: they are read
- Then: every case names the behaviour or the contract its expected answer rests on (`source`): a behaviour by its id, a contract by its heading. That name stands in `BEHAVIORS.md` or `CONTRACTS.md`. The set is plain data, and no expected answer is made by a file under `sites/`
- Observable: the `source` of every case, and the import lines of the files in `eval/` that name `cases.json`: none imports from `sites/`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "from the contract, not from the code" (D-068)

## BH-292 "Not known" is in the set

- Given: the measure set
- When: its expected answers are read
- Then: at least one F1 case expects "ask" for a claim, and at least one case expects that Lindenhof does not know WS-102 (`known: false`). No case expects a contradiction for WS-102: every case of F2, F3 and F5 about WS-102 expects `known: false`, with no statement and no line about which one the data fits. An F1 case may still say that a listing differs from the city data for WS-102: that is F1's "differs", not a contradiction with the owner
- Observable: the expected answers of the cases
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1: "not known" is a valid answer; F3: "Never invent a contradiction" (D-068)

## BH-293 A run reports against the goal of F1

- Given: a run of the set with stand-ins for the six functions
- When: the report is made
- Then: it says for each function how many cases gave the expected answer. For F1 it also says the time to the first claim against the goal of 2 seconds, and how many quotes were not verbatim. The time is that of the slowest first claim of all F1 cases
- Observable: the result of `report(cases, functions, { now })` in `eval/report.mjs`: `by` (for each function `{ cases, met }`), `firstClaimMs`, `goalMs: 2000`, `withinGoal` and `notVerbatim`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "Goal: first claim within 2 seconds, every quote verbatim" (D-068)

## BH-300 A PDF gives its floor plan picture, with text on the page or without

- Given: a made PDF with three pages: one that holds text and a drawing of a flat, one that holds the drawing and no text, and one that holds text only. The drawing is a picture set into the page that takes most of the page's width
- When: readPdf reads it
- Then: readPdf gives the picture of every page that holds a drawing (a floor plan), whether the page also has text or not, also when the page has much text beside a half-page picture. A drawing here is a picture set into the page that is large on the page: one picture that covers a quarter of the page or more. A small one, such as a logo, is not, as today, and several small pictures do not add up. A page with little text, under 200 characters, is read as a scan under a stamp, as today: there a picture under half of the page is not taken. So a plan that covers less than half of its page and has only a short caption is not found. readPdf does not say whether the picture shows a floor plan: the Rooms step finds the walls. A page with text only gives no picture. The words of each page are read as before. The file is not trusted, so the safety rule of today stays: the picture is made in the reader's own worker, from the pictures set into the page; the page's text is not drawn into it, an arbitrary page is never drawn, and nothing from the file is run. readPdf looks through the pictures of a file one at a time, in the order of the pages, and makes at most 16 of them for one file (it was three, and listings show photos first). A caller that searches for the plan hands in `onPicture`: readPdf gives it each picture when it is made, waits for its answer before it makes the next one, and keeps no picture that it handed on. When the answer is `true`, the caller has found its plan, and readPdf makes no more pictures (BH-250). The number rests on the measurement of 31 December 2026 (`.claude/worktrees/_preview-keep/phase/measure-4.md`): 16 pictures fit only when they are handed on one at a time and dropped, because 20 pictures held together take about 290 MB. Without `onPicture` readPdf gives its pictures together as before, three at most. The time limit for the whole file is 60 seconds with `onPicture`, and the time that the caller needs for a picture counts. Without `onPicture` it stays 8 seconds, as before. The limits for the size of a file and of a picture stay as they were, and the reader stops at the first limit it reaches. A plan drawn as lines is not read in this phase: readPdf gives no picture for it, and the row asks for a screenshot of the plan (BH-267)
- Observable: the result of readPdf for the made PDF: the two pages with the drawing have an image with the drawing's dark walls in it, and the first also has its words; the text-only page has its words and no image. The PDF is written by `packages/plan-reader/tests/bh_300_pdf.mjs`, because `tests/sheets/pdf.mjs` cannot make this mix. The tests are `packages/plan-reader/tests/bh_300_pdf_drawing.test.mjs` and the case "BH-300 a page with much text and a half-page picture gives its picture" in `packages/plan-reader/tests/pdf_read_cases.mjs`. A second made PDF has 20 pages, each with one large picture. With an `onPicture` that always answers `false`: it got 16 pictures, in the order of the pages, each call began only after the answer to the one before, and the pages of the result hold no image. With an `onPicture` that answers `true` at the third picture: it got exactly three. The default `deadline` of readPdf is 60000 milliseconds with `onPicture` and 8000 without it: the old test "a reading ends after 8 seconds unless told otherwise" stays true. On a page with 200 characters of text or more, one picture of 26 percent of the page gives its picture and one of 24 percent gives none; the old test "under a stamp the picture is drawn from an image over half the sheet, not from a smaller one" stays true. These are the cases "BH-300 the time limit is 60 seconds with onPicture and 8 seconds without it" and "BH-300 one picture of a quarter of the page is large, a smaller one is not" in `bh_300_pdf_drawing.test.mjs`. This is the case "BH-300 a PDF with twenty pictures hands on sixteen, one at a time, and stops when the plan is found" in `bh_300_pdf_drawing.test.mjs`. Not tested: a page that paints lines or boxes beside its picture
- Hero: no
- Status: waiting
- Source: Quân, 31 December 2026: "we should cover this case, the plan can have or have no text." (D-077); his rulings of 31 December 2026 on choices 3 and 4: "no plan drawn as lines", "look through at least 12, one at a time, within the size and time limits" (D-088, D-089); the number: his ruling of 31 December 2026 after the measurement, "16 pictures, one at a time, and it stops at the plan it finds" (D-111); the two time limits, the quarter of the page and the page with little text: the lead's ruling for the fix round of 31 December 2026, as the first build has them (`.claude/worktrees/_preview-keep/phase/report-r300.md`, open points 1 to 3)

## BH-310 F1 on the flat's page: "Read the listing" starts by itself

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with a listing in the box, and stand-ins in the place of lane read's `readListing`, lane check's `checkClaims` and lane world's `createClaimStops`
- When: Search is pressed, and nothing else
- Then: F1 starts by itself while the camera flies. No button starts it, and the page has none for it. The page calls `readListing` of `js/listing/read/read_listing.js` once, with the listing's text (for a file: the `text` of BH-250). Each claim that arrives goes to `checkClaims` of `js/listing/check/check_claims.js`, with what the page holds for the flat (the city data, the plan, the wishes, the things of F4 and `mayAsk`), and to the claim stops of `js/world/claim_stops.js` (`add`). What shows is said in BH-281. The claims stay on the flat: after "See this flat" the flat's page shows them with their result words
- Observable: the calls that the three stand-ins got: `readListing` once, with the listing's text and an `onClaim`; `checkClaims` with the claim and with data that holds `wishes` and `mayAsk`; `add` of the claim stops with the claim. What the page shows holds the claim's exact words and its result word, before and after the press on "See this flat". No button of the page starts a reading: none has the action `read-listing`. The lane's modules are replaced through the loader hook of `flows/bh_26_page.mjs`, as the 3D is today. The test is in `sites/flatwing/flows/bh_310_page.test.mjs`, as are the tests of BH-311 to BH-315
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F1: "Starts by itself while the camera flies, no button"; "Lane integration connects everything to the page" (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions

## BH-311 F2 on the flat's page: a field to "Ask the owner"

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with the sample WS-101 open, whose owner has an agent, and with the sample of Ms Weber open, whose owner has none; a stand-in for the owner's site
- When: the flat is shown, a question is typed into the field and sent, and then "Send it" is pressed on the card
- Then: the page of a flat whose owner has an agent (a line of the kind "landlord" in the directory) holds one field for the visitor's own question, with the label "Ask the owner" and a button "Ask". This field is the one thing on a flat that needs an agent of the owner: a line of the kind "landlord" in the directory, and an agent that has not failed to answer while the page is open (BH-322). "Can I register here?" and "Is this rent normal?" need no agent and stand on every flat (BH-314, BH-315). A flat whose owner has no agent has no such field, and no greyed-out one: its open questions stand in "Check at the viewing" (BH-275), in the view of BH-319. On "Ask" the page calls `askOwner` of `js/ui/ask_owner.js` (BH-284) with its consent card, and after the yes the question reaches the owner's site by the directory's line. The answer shows under the field, with `ownerAnswerView`. A reply to a question back goes out through `replyOwner` (BH-284), with its own card
- Observable: the HTML of `flatView` for both flats: `form#ask-owner` with the field `#owner-question` and the button "Ask" for WS-101, and none for the other. On the running page: after the form is sent, the card shows and the stand-in for the owner's site was not called; the card's buttons are "Send it" (`data-action="consent-yes"`) and "Do not send" (`data-action="consent-no"`); after "Send it" the stand-in got `{ domain, ref: "WS-101", question }`, and the page shows the answer's rule. For an answer with a question back the page shows a field for the reply. After the reply is sent, a second card shows and the owner's site was not called again; after "Send it" the stand-in got `{ domain, ref: "WS-101", question, reply }`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F2: "The visitor asks in his own words" (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions; what the field needs: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094)

## BH-312 F3 on the flat's page: "Clear this up" asks with lane check's evidence

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with a flat open that has a claim that differs, and stand-ins in the place of lane check's `evidence` and `whichFits` and of the owner's site
- When: "Clear this up" is pressed, and then "Send it" on the card
- Then: where the button stands is said in BH-285: only at a claim with "differs" that may be sent. On the press the page calls `clearUp` of `js/ui/clear_up.js` with `evidence` and `whichFits` of `js/listing/check/which_fits.js`, and with its consent card. After the yes the owner's site gets the reference and the evidence, and the page shows both statements and the line that says which one the data fits
- Observable: on the running page: one button with the action `clear-up` at that claim; after the press the stand-in for `evidence` was called with the claim, the card shows, and the owner's site was not called; after "Send it" the owner's site got `{ ref, claim }` with that evidence, the stand-in for `whichFits` was called, and the page shows the section `data-statements`
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F3: "Appears only where F1 found "differs"" (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions

## BH-313 F4 on the flat's page: "Too early to ask" appears by itself

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with a stand-in in the place of lane tasks' `tooEarly`: a listing that asks for a copy of the ID, a pasted reply that asks for one, and a listing that asks for nothing
- When: Search is pressed for each listing, and the reply is pasted into the place for a reply (BH-011)
- Then: F4 appears by itself, with no button: for every listing that is read and for every pasted reply the page calls `tooEarly` of `js/tasks/too_early.js`. While `MODEL_READS` is true and the cleaning of BH-171 worked, it hands on the cleaned text and the model of F1: a model never gets another text than the cleaned one. A pasted reply is handed to no model: it stays on the device (BH-039, BH-320), and the page's own word list reads it. While `MODEL_READS` is false, or when the cleaning fails, it calls `tooEarly` with no model: nothing is sent, and the page's own word list does the work (BH-234). So F4 appears in every case, and a flat whose listing asks for a copy of the ID is not praised, with the model and without it. A result that is not null goes onto the flat (`flat.early`), and the flat shows "Too early to ask" as BH-286 says. Its lines give lane check the thing of each quote (BH-185). With null nothing shows, and no empty place
- Observable: on the running page: the stand-in for `tooEarly` is called once for the listing and once for the pasted reply, with no further press. With its result the flat's page shows "Too early to ask" and the line's exact words; for the listing that asks for nothing the page holds neither the title nor a place for it. The data that `checkClaims` gets holds the thing of the quote under `things`. Three more cases hold what a model gets. A listing and a pasted reply that hold "max@example.org", "0170 1234567" and "Herr Beispiel zeigt Ihnen die Wohnung.": the text that the stand-in for `tooEarly` gets holds none of "max@example.org", "0170 1234567" and "Beispiel", and a `model` is handed to it for the listing. For the pasted reply no `model` is handed to it. With a stand-in module in which `MODEL_READS` is false: the stand-in for `tooEarly` is called with no `model`. With a cleaning that throws: the same, and the stand-in for the model of F1 is never called. In both, the flat still shows "Too early to ask" when the stand-in gives a result
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F4: "Appears when a listing or a pasted reply asks for papers or personal data" (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions; F4 without the model, and what its model gets: his ruling of 31 December 2026 on pull request 84, open points 1 and 3 (D-079)

## BH-314 F5 on the flat's page: one entry "Can I register here?" on every flat

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with the sample WS-101 open, whose owner has an agent, then the sample of Ms Weber, WS-103, whose owner has none, and then All flats; stand-ins for the owner's site and for Ankommen
- When: each of the three is shown, and step 2 is pressed on WS-103 while step 1 was never asked
- Then: there is one way to register, and it is on every flat: one entry "Can I register here?" inside the section "Only the owner knows" (BH-326). It needs no agent of the owner. It has two steps, and each works without the other. Step 1, the owner: "Will the owner sign the Wohnungsgeberbestätigung? You need it to register." (BH-287). Step 2, "What papers do I need?" (BH-324): it can be pressed without step 1, and on every flat. The row "After you have chosen: what you need to register at this address" goes from the flat, and its row "After you have chosen a flat: what you need to register there." goes from All flats: registering belongs to one flat. The button "What do I need to register there?" under "Go and see it" goes too (BH-021). So the row and the entry never both exist, and All flats has no way to the Ankommen guide. A flat that has only an address has the entry too, after its five buttons (BH-326): no owner is known there, so step 1 shows its sentence and "not asked yet" and has nothing to tap, and step 2 works as on every flat. No button of a citizenship group shows before "What papers do I need?" is pressed (BH-324). The assistant's own tool for the Ankommen guide is not touched by this
- Observable: the HTML of `flatView` for WS-101 and for WS-103: the section "Only the owner knows" holds one element `#register-here` with the title "Can I register here?", the sentence of step 1, and one button with the action `register-papers` and the text "What papers do I need?"; it holds no button with the action `register-group` and no `#move-in`. The HTML of a flat and of All flats, each through `withGuide` of today: no `details.guide`, no button with the action `register`, and neither the words "After you have chosen" nor "What do I need to register there?". All flats holds no `#register-here`. For a flat that has only an address ("Turmstraße 21, 10559 Berlin"), `section#owner-knows` holds `#register-here` with the sentence of step 1, one button with the action `register-papers` and no button with the action `register-owner`. This stands in the test "BH-326 a flat with only an address keeps its five buttons and has no line under them" of `sites/flatwing/flows/bh_326_owner_section.test.mjs`, as the line after its check of `id="offered"`. On the running page, for WS-103 with nothing asked of any owner: after the press on "What papers do I need?" the three buttons of BH-324 show; no card was shown and no site was called before that press
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F5 (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions; one entry on every flat, the row goes: Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095); Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094): "the button "Can I register here?" stands here too (this changes BH-314)"

## BH-315 F6 on the flat's page: the button "Is this rent normal?"

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with a flat open whose listing names its rent, and one whose listing names none; a stand-in in the place of lane tasks' `rentMarks`
- When: the flat is shown, and "Is this rent normal?" is pressed
- Then: the page of a flat with an asked rent holds the button "Is this rent normal?". A flat without an asked rent has none. On the press the page calls `rentMarks` of `js/tasks/rent_marks.js` with the result of today's rent check and with GUTHMANN's asking rents as the page holds them: these are there only after the visitor's yes of BH-059, and without them that mark is "not known" (BH-232). The press itself asks no site and no model. The result shows with `rentMarksView` (BH-288)
- Observable: the HTML of `flatView` for both flats: one button with the action `rent-normal` and the text "Is this rent normal?", or none. On the running page: after the press the stand-in for `rentMarks` was called once, with the rent check's result and with null for the asking rents; the page shows the bar and the words "not known"; the stand-in for fetch was not called by the press
- Hero: no
- Status: waiting
- Source: Quân's answers of 31 December 2026, answer 1, F6 (D-068); finding of round 1 of pull request 84: nothing forced the page to show the six functions

## BH-316 The whole expected table shows on the running page

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`) with the lanes' real functions; the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; stand-ins for the models only: the listing reader's, F4's and Lindenhof's. Lindenhof's and Spree Heat's own code stand in the place of their sites. Ankommen is a site of another team and no test calls it: its tool is the recorded answer that the table holds
- When: each sample is opened and each of F1 to F6 is used on it as the table says: the reading starts by itself, the questions of the table are asked, "Clear this up" is pressed where it stands, the reply of the table is pasted on WS-103, both steps of "Can I register here?" are used, and "Is this rent normal?" is pressed
- Then: this is the last test of lane integration. The page shows the whole expected table: every line of the table that is not "open" shows on its sample with its exact result, and nothing that the table does not hold is praised or made up. Where a line says that there is nothing to show, the page holds no place for it. On WS-103 every result comes with no request to any owner. A rent claim keeps its result word in the table, and the page never writes "differs" at a rent: it says "above the official range" on WS-101 and "inside the official range" on WS-102 and WS-103, with no green sign and no praise beside it on WS-102 (the keys `page_says`, `page_no_green_sign` and `page_no_praise`; the words are those of BH-281 and BH-315). On WS-101 "Does the heating work?" is one of the offered questions, with a why that holds "Gas-Etagenheizung" (BH-345), and after its tap and "Send it" the chain to Spree Heat runs. On WS-103 the pasted reply "Haustiere sind kein Problem. Bitte senden Sie mir vorab eine Ausweiskopie." does two things: "Pets allowed?" shows its answer with "from the owner's reply" and the day and leaves "Check at the viewing" (BH-320), and "Too early to ask" shows the line for the copy of the ID. Step 2 of "Can I register here?" is used with the button "not an EU citizen", and "From the owner" says what step 1 knows (BH-240). The six tests of the lanes hold the same lines for the lanes' functions: BH-179 (F1), BH-213 (F2), BH-331 (F3), BH-235 (F4), BH-236 (F5) and BH-237 (F6). The two invented lines are in the samples: one line of the text of WS-101 is only "Erbaut: 1925", the text of WS-102 holds "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises.", and all three texts hold "Invented sample. This flat does not exist." No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-316 the whole expected table shows on the running page" in `sites/flatwing/flows/bh_316_samples.test.mjs`. It walks `sites/flatwing/flows/fixtures/expected_table.json`, sample by sample and function by function, and for each line that is not "open" it holds the line's `expect` against what the page shows and against the requests that the stand-ins for the sites got. It fetches no site
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, A: "Every function must be visible on the three samples" (D-082); Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."
- Changed: 31 December 2026, by Quân's new condition of about 11:30. Was "Every function has a result to show on the three samples": a table that the drafter worked out, one test for each sample and one that counts the samples with a result. Now the table is the expected table, with what each cell rests on, and this behaviour is the last test of lane integration for the whole table. WS-101's line is "Erbaut: 1925" in place of "Baujahr: 1925" (ruling of the lead; Quân confirmed it on 31 December 2026: ""Erbaut" stays"). Changed again on 31 December 2026, by his rulings of about 12:10 on the open cells: no line of the table is open, the reply of WS-103 has two sentences and answers a question too, the heating claim of WS-101 is an offered question, and the page's words for a rent are held (D-112 to D-117)

## BH-317 F2 on the flat's page: the heating question asks the owner

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with the sample WS-101 open, whose owner has an agent, and a stand-in for lane tasks' questions that offers "Does the heating work?"; the sample of Ms Weber open, whose owner has none; a stand-in for the owner's site
- When: the flat is shown, the offered question is tapped, and then "Send it" is pressed on the card
- Then: the button "Heating works?" of the old row is gone with the row (BH-326), and with it the words "by message" and "ask owner" under it. On a flat whose owner has an agent the heating question is asked as every question to the owner: as an offered question when lane tasks offers it (BH-233), and else in the visitor's own words in the field "Ask the owner" (BH-311). While it is open and not offered, "Heating works?" is an entry of "Check at the viewing". A tap on the offered question opens the card of F (BH-325) with the question "Does the heating work?"; after the yes it goes out through `askOwner` (BH-284). The answer shows with `ownerAnswerView`: the answer, the statement, the owner's name and day, and one line that the owner asked onward, with the name "Spree Heat" and Spree Heat's day (`onward`, BH-212). These words are shown as text, never as markup. The answer then stands as a line of what is already answered, "Heating: yes" or "Heating: no", with the owner's name and the day (BH-326). On a flat whose owner has no agent "Heating works?" is an entry of the list "Check at the viewing", as every open question there (BH-319), and nothing says "by message"
- Observable: the HTML of `flatView(state, { questions })` for WS-101 with that stand-in: one `li data-offered` holds "Does the heating work?" and one button; the section holds no `em` with "by message" or "ask owner". For Ms Weber's sample the section holds not the words "by message", and `section#viewing-check` holds "Heating works?". On the running page: after the tap the card shows `{ domain, ref: "WS-101", question: "Does the heating work?" }`, and the owner's site was not called; after "Send it" the stand-in got exactly that. For an answer with `onward: { by: "Spree Heat", as_of: "2026-12-30" }` the page shows "Spree Heat" and that day, and `#owner-said` then holds "Heating: yes" and "Lindenhof Homes". The HTML of `ownerAnswerView` for that answer holds the statement and "Spree Heat"; with `<img src=x onerror=alert(1)>` in the statement and in `onward.by` it holds no `<img`
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, A: ""Heating works?" on WS-101 becomes a question to the owner and no longer "by message"" (D-084); a flat whose owner has no agent: his ruling I (D-094); no button of its own: his ruling G (D-101)
- Changed: 31 December 2026, part G, was: the button "Heating works?" said "ask owner" under it, "as the other four questions of "What only the owner knows" do", and held the answer after it came (D-084). The row of five buttons is gone

## BH-318 The rent panel still offers to ask the owner for the year while the listing's year differs

- Given: the sample WS-101, whose listing says "Baujahr: 1925" while no house of the city's block is of that year, and nobody has said a year; and a flat whose listing names a year that the block has
- When: the rent panel of the flat is shown
- Then: for the first flat the panel holds the button "Ask the owner for the year built", as for a flat whose listing names no year: the year is still open, because the listing's year and the block's years are both possible (BH-330) (Quân, 1 January 2027). After the owner's answer the loop is as today (BH-009). For the second flat nothing changes: the listing's year counts, and the button is not shown
- Observable: the HTML of the rent panel (`js/ui/views/rent.js`) for both flats: the button with the action `ask` and the id `built` for the first, none for the second. The old test "the whole loop: a missing year, the button, the consent card, the company's answer, the new result, the sentence, Undo" in `flows/plan_c.test.mjs` holds this loop for WS-101 and must pass with "Baujahr: 1925" in the sample's text
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, A: "The rent check keeps using the city's figure, never the listing's year, while the two differ." (D-083)

## BH-319 A flat whose owner has no agent

- Given: the sample of Ms Weber, WS-103: its owner has no line of the kind "landlord" in the directory. Nothing was pressed. And the sample WS-101, whose owner has an agent
- When: the flat is shown
- Then: this is the normal case in real life, so it does not look like a broken version of the other one. The section "Only the owner knows" (BH-326) says once, as its first words: "This owner has no agent yet. Ask these yourself, then paste the reply here." Below it stand the open questions of the flat as the list "Check at the viewing" (BH-275): it is the one list of BH-025, and it stands here. An open question is an entry of the list and not a button. Below the list stands the field for the pasted reply (BH-011, BH-320). The section has no field "Ask the owner" (BH-311), no button that is greyed out or cannot be pressed, no German message and no text to copy (BH-274). A question that already has an answer shows its answer as on every flat: one line, with who said it and the day (BH-326). The entry "Can I register here?" stands in the section (BH-314). The sentence of its step 1 is one of the open questions of the list, the last one, until a pasted reply answers it (BH-287). The code field for an answer card (BH-029) is one closed fold at the end of the section, with the title "I have a code from the owner"; the field is inside it. F1, F4 and F6 are the same as on every other flat: the listing is read (BH-310), "Too early to ask" appears by itself (BH-313), and "Is this rent normal?" stands there (BH-315). On a flat whose owner has an agent the sentence does not stand. The offered questions of the flat (BH-283) are the first entries of the list, each with its line why; they are no buttons, because nobody can be asked. "Really on offer?" alone stays a button: a tap opens the page's own check of the listing and sends nothing (BH-326). The line "Solid buttons show. Dashed ones ..." stands on no flat, and a flat that has only an address is held by BH-326 too
- Observable: the HTML of `flatView` for WS-103, of the section "Only the owner knows" (`section#owner-knows`). In order: the sentence, once in the whole page (`p.no-agent`); `section#viewing-check` with the title "Check at the viewing" and one entry for each open question of the flat (`openQuestions(flat)` of `js/ui/views/owner.js`), among them the pets question. `openQuestions(flat)` counts the sentence of step 1 of "Can I register here?" too: on a flat whose owner has no agent, or whose agent did not answer, it is the last entry while `flat.signs` holds no answer (BH-287). So the list has exactly as many entries as `openQuestions(flat)` gives; the field for a pasted reply; `#register-here`; and last `details.card-code` without the attribute `open`, whose `summary` says "I have a code from the owner" and which holds the code field. The section holds no `form#ask-owner`, no `button` for an open question other than "Really on offer?", no element with `disabled` or `aria-disabled`, no `data-action="copy"` and no German text. The title "Check at the viewing" stands once in the page. For WS-101 the page holds neither the sentence nor `p.no-agent`. The tests are in `sites/flatwing/flows/bh_319_no_agent.test.mjs`, as are those of BH-320 to BH-322
- Hero: no
- Status: waiting
- Source: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094); the title, the offered questions in the list, and the line that goes: his ruling G of the same day (D-101)

## BH-320 A pasted reply fills in what it answers

- Given: a flat with open questions, the sample WS-103; a pasted reply that answers the pets question ("Haustiere sind erlaubt."), one that answers step 1 of "Can I register here?" ("Ja, die Wohnungsgeberbestätigung unterschreibe ich."), and one that asks for a copy of the ID ("Bitte schicken Sie vorab eine Kopie Ihres Personalausweises.")
- When: each reply is pasted into the field for a reply, and the visitor says yes to what the page read (BH-011)
- Then: a pasted reply fills in what it answers. The reply is read as before (BH-011, BH-012), and the visitor's yes stays, with new words. The place for a pasted reply gets a title and its purpose: "Got a reply?" and "Paste it, and I tick off what it answers." Then the page asks "I read this. Right?", with what it read below, and offers "Yes, tick it off" and "No". The answer then stands as one line of what is already answered (BH-326), with the words "from the owner's reply" and the day of the paste. The question it answers leaves "Check at the viewing" (BH-275). A reply can answer step 1 of "Can I register here?": step 1 then says "signs it" or "does not", "from the owner's reply" and the day (BH-227, BH-287). F4 checks every pasted reply (BH-313): the third reply shows "Too early to ask" with its line. A reply that answers no open question changes nothing, and one sentence says why (BH-012). Pasting sends nothing to any site (BH-039). This holds on every flat, with an agent or without. The words "from the owner's reply" and the day stand at the answer on the flat's page. Elsewhere the page says "by message, not checked" for a pasted reply, as for an answer card (BH-029): in All flats and in what the assistant is told. This behaviour does not change those words
- Observable: on the running page with WS-103 open, and with a stand-in for fetch that writes every request down. After the first reply and the yes: the pets question shows its answer with "from the owner's reply" and the day, and `section#viewing-check` no longer holds it. After the second: `#register-here` holds "signs it", "from the owner's reply" and the day, and the list no longer holds the sentence of step 1. After the third: the flat shows "Too early to ask" and the reply's exact words. "Rufen Sie mich an." changes nothing and brings one sentence. Over all four the stand-in for fetch got no request. Before the field for a pasted reply stand the title "Got a reply?" and the line "Paste it, and I tick off what it answers."; after a paste the page holds "I read this. Right?", not "I read:", and the two buttons of `data-action="heard"` read "Yes, tick it off" (`data-id="yes"`) and "No" (`data-id="no"`)
- Hero: no
- Status: waiting
- Source: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094): "A pasted reply fills in what it answers, with "from the owner's reply" and the day, and F4 checks it, as already planned. The question it answers leaves the list."; Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095): "a pasted reply can answer it"
- Changed: 1 January 2027, item f, was: "the visitor's yes to "I read: ... Right?" stays", with the buttons "Yes" and "No", and the field had no title (D-123, which changes D-026)

## BH-321 F3 on a flat whose owner has no agent: the question itself

- Given: a flat whose owner has no agent, with a claim that differs against the register (a floor claim), and with a rent claim that differs
- When: the flat is shown
- Then: the claim that differs still shows what the listing says and what the data says, with the source and the date: the listing's exact words, and the one sentence of the evidence (BH-187). No "Clear this up" stands there, because nobody can be asked. In its place stands the question itself, made by code from the evidence: the words "The listing says", the claim's exact words in quotation marks, the sentence of the data, and "Which is right?". The same question is an entry of "Check at the viewing" (BH-275). Nothing is sent, and no card is shown. A claim that gets no "Clear this up" on a flat with an agent gets no question here either: one held against a wish, one "about you", and a rent claim (BH-285). The same holds on a flat whose owner's agent did not answer (BH-322)
- Observable: `clearUpQuestion(evidence)` in `js/ui/clear_up.js` for the evidence of the floor claim of BH-181: exactly `The listing says "Etage: 5. OG". The city's register has 3 floors for this building. Which is right?`. The HTML of `flatView` for the flat without an agent: at the floor claim stand the quote, the sentence of the data, its source and its date, and that question (`p.ask-this`); there is no button with the action `clear-up`; `section#viewing-check` holds the same question once. At the rent claim there is no question. A quote that holds `<img src=x onerror=alert(1)>` leaves no `<img` in the HTML
- Hero: no
- Status: waiting
- Source: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094)

## BH-322 An owner's agent that does not answer: the view of a flat without an agent

- Given: the sample WS-101, whose owner Lindenhof has an agent; a stand-in for Lindenhof's site that never answers, and one that fails; and the sample WS-102, for which Lindenhof answers that it does not know the flat
- When: a request goes to the owner after the visitor's yes (his own question, a fixed question such as "Heating works?", "Clear this up", or step 1 of "Can I register here?"), and the time limit is over
- Then: the flat falls back to exactly the view of a flat whose owner has no agent (BH-319). In place of its first sentence stands "Lindenhof did not answer.", with the owner's name; the second sentence stays: "Ask these yourself, then paste the reply here." The question that was sent stands in "Check at the viewing" (BH-013, BH-275). The field "Ask the owner" is gone, the tap of step 1 is gone and its sentence is in the list (BH-287), and at a claim that differs the question itself stands in place of "Clear this up" (BH-321). Nothing else changed, and nothing is asked again by itself. The time limit is the one of BH-013: 10 seconds, counted from the yes on the card. The view lasts while the page is open; after a reload the flat is shown as a flat with an agent again, and a reload asks nobody. "Does not know this flat" is an answer, not silence: WS-102 does not fall back (BH-204). An answer "a person must answer", also after a silent Spree Heat (BH-212), is an answer too. A model that does not answer is another case: the page's own reader does the work (BH-178), and the owner's view does not change
- Observable: `OWNER_WAIT_MS` of `js/ui/ask_owner.js` is 10000 and is the default of the option `waitMs` of `askOwner`, `replyOwner`, `clearUp` and `askSigns`. With `waitMs: 20` and a stand-in `ask` that never answers, and with one that throws: each of the four ends within 1 second, and the stand-in was called once. `askOwner`, `replyOwner` and `askSigns` give `{ silent: true, by: "Lindenhof", sentence }`, where the sentence is "Lindenhof did not answer." `clearUp` gives the page's state, as it always does (BH-285): in that state the flat holds `silent: { by: "Lindenhof", sentence }`, with the same sentence. The page puts the result of the other three on the flat in the same way, so `flatView` reads one field, `flat.silent`. It is not kept on the device. With a stand-in card that says yes after 60 ms and an owner that answers at once, the result is the answer: the time to read the card is not counted. The HTML of `flatView` for a state whose flat WS-101 holds `silent`: `p.no-agent` says "Lindenhof did not answer. Ask these yourself, then paste the reply here."; the rest equals the view of BH-319: no `form#ask-owner`, no button with the action `register-owner` or `clear-up`, `section#viewing-check` with the question that was sent, the field for a reply, and the closed fold. For WS-102 with the answer `{ ref: "WS-102", known: false }` the page holds no `p.no-agent`. On the running page (`visit` of `flows/bh_26_page.mjs`) with WS-101 open and an `askPeer` that fails: after a typed question and "Send it", and in a second visit after the tap on step 1 of "Can I register here?" and "Send it", the page shows `p.no-agent` with "Lindenhof did not answer. Ask these yourself, then paste the reply here.", no `form#ask-owner` and no button with the action `register-owner`, and `section#viewing-check` holds what was sent: the typed question, or the sentence of step 1. The test is "BH-322 on the running page a silent owner's agent brings the view of a flat without an agent, for a typed question and for step 1" in `sites/flatwing/flows/bh_319_no_agent.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094): "An owner with an agent who does not answer within the time limit falls back to exactly this view, with "Lindenhof did not answer" in place of the first sentence."

## BH-323 WS-103: F1, F4, F5, F6 and a pasted reply give a result with no request to any owner

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`) without Chrome, with the three samples and the lanes' own functions; stand-ins for the models only (the listing reader's and F4's; step 2 uses none) and for the tool of Ankommen, a site of another team. A stand-in for fetch writes every request down, and so does a stand-in in the place of the owner's site and of the answers site
- When: the test walks the sample of Ms Weber: "Try three samples", Search, "See this flat" for WS-103; then "Is this rent normal?"; then "What papers do I need?", the button "Not an EU citizen" with the move-in date 1 February 2027, and "Send it" on Ankommen's card; then three pasted replies, each with the yes to what the page read: "Haustiere sind erlaubt.", "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises." and "Ja, die Wohnungsgeberbestätigung unterschreibe ich."
- Then: every function that needs no owner gives its result on this flat, and no request goes to any owner. F1: the claims of the listing show, each with its exact words and a result word, among them "Kaltmiete: 450 €". F6: the bar of 450 € shows with the mark of the official range. F5: the entry "Can I register here?" is there; step 1 says "not asked yet" and its sentence stands in "Check at the viewing"; step 2 gives the checklist with "From the owner" and "From you", the papers of Ankommen's tool and the deadline with the last day 15 February 2027. The pasted replies: the pets question shows its answer with "from the owner's reply" and the day and leaves the list; the second reply brings "Too early to ask" with "Not allowed at a viewing. The guidance names no later stage for it." (F4); the third turns step 1 and the checklist's line "From the owner" to "signs it", "from the owner's reply". No request went to an owner's site or to the answers site, and no consent card named an owner. The only requests to another site are the ones to Ankommen, after the yes. The exact result words of each claim on WS-103 are held by the table of BH-316, not here
- Observable: the test "BH-323 WS-103 gives F1, F4, F5, F6 and a pasted reply with no request to any owner" in `sites/flatwing/flows/bh_323_no_agent.test.mjs`, a waiting test of lane integration. After each step it looks at what the page shows, as said above. At the end: no written request has the host of a directory line of the kind "landlord" or "answers", or of its page; the stand-ins for the owner's site and the answers site were never called; every card that was shown has `to.name` "Ankommen registration guide"; the requests to Ankommen came after "Send it" and hold the group and "other" only (BH-239); and no stand-in for a model was called by step 2. The clock of the test stands on 31 December 2026
- Hero: no
- Status: waiting
- Source: Quân's ruling I of 31 December 2026 on pull request 84, "A flat whose owner has no agent" (D-094): "One test walks WS-103 and holds that F1, F4, F5, F6 and the pasted reply give a result with no request to any owner."

## BH-324 F5 on the page, step 2: "What papers do I need?"

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with a flat open, with an agent of its owner or without; stand-ins in the place of lane tasks' `papersFor` and for Ankommen's tool
- When: "What papers do I need?" is pressed, a group is chosen, and then "Send it" is pressed on Ankommen's card
- Then: the press shows three buttons: "EU citizen", "Swiss citizen", "Not an EU citizen" (BH-238). Nothing is chosen beforehand. Under them stands one date field with the label "Move-in date (optional)", empty at first. Under it stands: "Only your citizenship group goes to the Ankommen guide, a site by another team." There is no field for a sentence, no field for a job and none for a country, and no model reads anything. A press on one of the three buttons opens Ankommen's card; step 2 works without a date. The card is the short card of BH-325, with the guide's name and domain from the directory. Its box shows exactly what goes out: the group in the words of its button, and "Job: other (not asked)", because the tool needs a value (BH-239). The date is not on the card: it is not sent. On "Do not send" the page says "Nothing was sent", and step 2 is as before the choice. After the yes Ankommen's tool is asked, and nothing else: no agent and no model. The result is the checklist of BH-240: "From the owner" with what step 1 knows, "From you", then the deadline in Ankommen's words with the sources and the day they were checked, and "Last day to register:" with the day only when a move-in date was given and code could work it out. If Ankommen's tool does not answer, the page says that Ankommen did not answer and shows no paper, and step 1 stays as it is (BH-228). The time limit starts at the yes. Below the checklist stands the field "Ask the guide something else" (BH-328). The group, the date and the checklist are not kept on the device: they are gone after a reload (BH-031). Words of Ankommen are shown as text, never as markup, and a source is a link only when its address begins with "https://"
- Observable: the HTML of `registerEntryView` after the press: three buttons with the action `register-group` and the ids "eu", "ch" and "non_eu", in this order and with the labels of `GROUPS`, none marked as chosen (`aria-pressed="true"` stands nowhere); the field `#move-in` of the type `date` with no value; the line above; and no `#about-you`, no `#group`, no `#activity` and no button with the action `choose-instead`. `askPapers({ group, moveIn? }, { consent, askTool, signs?, waitMs? })` in `js/ui/ask_register.js`: `consent(card)` gets `{ to: { name: "Ankommen registration guide", domain }, sends: { group, activity: "other" } }`, two keys only, with a move-in date and without one. With false nothing is called and the result is `{ sent: false, sentence }` with "Nothing was sent". With true, `askTool` gets `{ step: "anmeldung", group, activity: "other" }`; it was not called before. `askPapers` has no option for an agent or a model. A stand-in card that says yes after 60 ms, a tool that answers at once and `waitMs: 20` give the papers and no `said`. The HTML of `consentCardView` for that card holds "Not an EU citizen" and "Job: other (not asked)" in its box. The HTML of `checklistView(result)` in `js/ui/views/register_here.js` holds, in order, "From the owner" with the state of step 1, "From you" with each paper, the deadline's words, "Last day to register: 15 February 2027" when `last_day` is there and no "Last day" when it is null, the sources and the day they were checked. For the state "does not know this flat" the group "From the owner" holds "The owner named in the listing does not know this flat." For a tool that failed: "Ankommen did not answer", no paper, and the sentence and the state of step 1 as before. What `js/keep.js` writes after all of this holds none of the group, the date and the papers. A paper and a source's title that hold `<img src=x onerror=alert(1)>` leave no `<img` in the HTML, and a source "javascript:alert(1)" is text and no link
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "K is made smaller" (D-099; verbatim in `ANSWERS-3.md`, last block); not kept on the device, and the line under the choice: Quân's ruling J of 31 December 2026 on pull request 84, "One way to register" (D-095). The words "Move-in date (optional)", "Job: other (not asked)" and "Only your citizenship group goes to the Ankommen guide, a site by another team." are the drafter's, after his line for the two choices
- Changed: 31 December 2026, was: one field "Tell me about you in one sentence.", read by Flatwing's model, with "Choose instead" for the two choices, and Ankommen's agent asked together with its tool (D-096, which D-099 supersedes)

## BH-325 The card that asks an owner is short

- Given: the cards of F2 (a question about WS-101), of F3 (a claim with its evidence) and of step 1 of F5, each for Lindenhof Homes, a demo company of the directory; a card for a company whose line is not marked as a demo; Ankommen's card of step 2 (BH-324) and the card of "Ask the guide something else" (BH-328)
- When: the card is open
- Then: the open card shows only this, in this order. The title "Ask the owner's agent?", and for a claim that differs (F3) "Ask the owner which is right?". Under it two lines: "Lindenhof Homes, the owner. Its own agent answers." and "lindenhof.example, a demo company"; for a company that is no demo, the first line with its name and then its domain alone. The request in one box, whole: for F2 the flat's number and the question, for F3 the flat's number, the claim and its evidence, for step 1 of F5 the flat's number and the sentence. The words "Exactly this is sent." The buttons "Send it" and "Do not send". And one closed fold "Details", which holds the address that is really called, who checked the site, and when. The card's own words, without the request, the buttons and the fold, are 24 at most. The card holds nothing else: no "Only the flat number WS-101 is sent" (BH-329), no "Nothing is sent before you agree", no "A code from the chat?", no "make an answer card", no German message and no place for a pasted reply. For a flat whose owner has an agent, "A code from the chat?" and "make an answer card" stand neither on the card nor in the panel around it: on every flat the code field is the one closed fold at the end of the section (BH-319, BH-326). The two cards of step 2 have the same parts: the title "Ask the Ankommen registration guide?", the line with the guide's name and its domain, the request whole in the box (the group and "Job: other (not asked)", or the visitor's question), "Exactly this is sent.", the two buttons and the fold. Every value of the request is shown as text, never as markup
- Observable: the HTML of `consentCardView(card)` in `js/ui/views/consent_card.js` for a card `{ to: { name, domain }, sends }` (BH-284); the view takes the rest from the directory's line of that domain. For the three cards of Lindenhof, in order: `h3` with "Ask the owner's agent?" for F2 and F5 and "Ask the owner which is right?" for F3, the card whose `sends` holds a `claim`; `p.who` with "Lindenhof Homes, the owner. Its own agent answers."; `p.site` with "lindenhof.example, a demo company"; one element `.sent` that holds every value of `sends` but the domain (for F2 "WS-101" and the question; for F3 "WS-101", the quote, the sentence of the data, its source and its date; for F5 "WS-101" and "Will the owner sign the Wohnungsgeberbestätigung?"); `p.exact` with "Exactly this is sent."; the buttons `consent-yes` ("Send it") and `consent-no` ("Do not send"); and one `details` without the attribute `open` whose `summary` is "Details" and which holds "lindenhof-2zx.pages.dev", "Flatwing (our own site)" and "23 Dec 2026". The words of the card outside `.sent`, the two buttons and `details` are counted as runs of letters and digits between spaces: at most 24 for each of the three cards, and for the two cards of step 2. For a line without `demo` (name "Birkenhain Wohnen", domain "birkenhain.example") `p.who` is "Birkenhain Wohnen, the owner. Its own agent answers." and `p.site` is "birkenhain.example". No card holds "Only the flat number", "Nothing is sent before you agree", "A code from the chat", "make an answer card", `data-action="code"` or `data-action="copy"`. The panel of a fixed question on WS-101 (`ladderView` of `js/ui/views/ladder.js`) holds neither "A code from the chat" nor "make an answer card". A question that holds `<img src=x onerror=alert(1)>` leaves no `<img` in the HTML. The tests are "BH-325 the card that asks an owner shows only its six parts" and "BH-325 the card's own words are 24 at most" in `sites/flatwing/flows/bh_325_card.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling F of 31 December 2026 on pull request 84, "The card that asks an owner is short" (D-100; verbatim in `ANSWERS-3.md`, last block): "The card's own words, without the request, the buttons and the fold: 20 at most, with a test."; "the card of F" for step 1: his ruling J of the same day (D-095)
- Changed: 1 January 2027, item e, was: the title "Ask Lindenhof Homes?" on every card of Lindenhof, one line "Demo company · lindenhof.example" (no demo: "Birkenhain Wohnen · birkenhain.example"), and 20 words at most (D-123, which changes D-100). The two cards of step 2 keep their title and their line

## BH-326 One section "Only the owner knows"

- Given: the sample WS-101, whose owner has an agent, with one answered question (the bedroom side: "yard", by Lindenhof Homes, on 30 December 2026), three offered questions and other open questions; the sample of Ms Weber, WS-103, whose owner has none; the sample WS-102, which has a hard warning sign; and a flat that has only an address
- When: the flat is shown
- Then: there is one place for questions to the owner. The row "What only the owner knows" with its five buttons (Really on offer?, Bedroom side, Pets allowed?, See it, Heating works?) is gone: it does not stand beside the offered questions and the field "Ask the owner". In its place stands one section with the title "Only the owner knows", and its parts stand in this order. One: what is already answered, one line each, with who said it and the day. Every answer to a typed or offered question stays readable, newest first; an answered question leaves "open" and counts as answered ("a person must answer" and no answer close nothing). "open" counts every open question. Two: at most three offered questions, each with its line why (BH-283, BH-243); a tap opens the card of F (BH-325). Three: the field "Ask the owner", only where the owner has an agent (BH-311). Four: "Can I register here?" (BH-314). Five: every other open question, in "Check at the viewing" (BH-275). After these, on every flat: the place for a pasted reply, then the one closed fold "I have a code from the owner" (BH-319), and last "See it" where the owner has a window of its own (BH-327). A part with nothing in it is not shown, and leaves no empty place. On a flat whose owner has no agent parts two and three are not there: the section says its one sentence first, and the offered questions are the first entries of the list. That view keeps the order of part I: the sentence, what is already answered, the list, the place for a pasted reply, "Can I register here?", the fold (BH-319). An open question is never a button of its own, dashed or greyed out, and no line under it says "ask owner", "by message" or a person's name. The line "Solid buttons show. Dashed ones ..." stands on no flat, in either of its two forms. The nine tiles about the city's data (BH-084) stand before the section. The section looks like picture 04: answered lines with a check, open ones with an empty ring, one line why. Nothing that can be asked today is lost: a question that had a button is an offered question, an entry of the list that the visitor can type into "Ask the owner", or the last step. "Really on offer?" alone keeps a button, offered or answered, on every flat: a tap opens the page's own check of the listing, as today (the warning, the signs, the missing floors of BH-034), and that sends nothing. On a flat whose owner has an agent the card of F stands open in that panel, under the signs, in the place of today's button "Ask the owner". On a flat with a hard warning sign the button keeps today's red look and its words (BH-243). A line of what is already answered keeps the marks of today's answered button, and a tap opens the answer in full, as today: the reply or the rule quoted, with its source and day. An answer that says no is never shown in the green of a yes. A flat that has only an address has no listing and no known owner: it keeps its five buttons with "needs the listing" under each, and their answers of today (D-015), under the new title and without the line. "Can I register here?" stands there too, after the five buttons (BH-314)
- Observable: the HTML of `flatView`, of `section#owner-knows`, which `ownerView` of `js/ui/views/owner.js` makes. For WS-101, in this order: `h3` with "Only the owner knows" and the amber bird of today; `ul#owner-said` with one `li` for the bedroom side, which holds "Yard side", "Lindenhof Homes" and "30 Dec"; `ol#offered` with three `li data-offered`; `form#ask-owner`; `#register-here`; `section#viewing-check`; the field for a pasted reply; `details.card-code` without `open`; `#see-it`. With nothing answered there is no `#owner-said`. An offered question stands in no entry of `section#viewing-check`, and an answered one in neither. For WS-101, WS-103 and the flat with only an address the page holds none of "What only the owner knows", "Solid buttons show" and "Dashed ones", and "Only the owner knows" stands once. For WS-101 and WS-103 the section holds no `button` with the class `q` other than the one with `data-id="genuine"`, and no `em` whose words are "ask owner", "by message" or "Frau Weber". The nine tiles of BH-084 stand before the section. Each line of `#owner-said` holds one mark `i.mark.check`; each `li data-offered` and each entry of `section#viewing-check` holds one mark `i.mark.ring`, and each `li data-offered` exactly one line why. The button of "Really on offer?" has `data-action="offer"`, `data-id="genuine"`, the class `tile`, the class `q` while it is open, its question in `b` and its why in `em`; for WS-102 also the class `bad`, "Doesn't fit. 3 odd things" in `em`, and the warning in its `aria-label`. After a press on it for WS-102 the panel shows the warning before the signs, the row of the floors first, and then the card of BH-325 (`p.exact`) and no button "Ask the owner". A line of `#owner-said` is one `button` with the classes `tile a`, `data-action="ask"` and the question's `data-id`, the answer in `b` in today's words ("Yard side", "Pets: no", "Heating: yes") and who and the day in `em`; with an answer that says no it also has the class `refused`. For the flat with only an address: five buttons with "needs the listing", then `#register-here` (BH-314), no `#offered`, no `form#ask-owner`, no `#see-it`. A name from a listing that holds `<b>Max</b>` leaves no `<b>Max` in the section. The tests are in `sites/flatwing/flows/bh_326_owner_section.test.mjs`: "BH-326 one section Only the owner knows holds its parts in his order", "BH-326 the row of five buttons and the line Solid buttons show are gone, and the nine buttons stay", "BH-326 what is already answered is one line with who said it and the day", "BH-326 Really on offer? opens the page's own check, with the card of F in it" and "BH-326 a flat with only an address keeps its five buttons and has no line under them"
- Hero: no
- Status: waiting
- Source: Quân's ruling G of 31 December 2026 on pull request 84, "One place for questions to the owner" (D-101; verbatim in `ANSWERS-3.md`, last block); the title is his: "It becomes one section, "Only the owner knows""; a flat whose owner has no agent: his ruling I of the same day (D-094)
- Changed: 1 January 2027, items a and d, was: "The row of nine buttons about the city's data stays as it is (BH-084)", and no mark at a line (D-122). The order of the parts is not changed
- Changed: 2 January 2027, part A, was: one answer to a typed or offered question was shown, and the next replaced it

## BH-327 "See it" is the last step: booking a viewing in the owner's own window

- Given: the sample WS-101, whose owner Lindenhof has an agent and a page of its own in the directory; the sample WS-102 after Lindenhof's answer that it does not know this flat; Ms Weber's sample, whose owner has no agent and whose listing names no viewing time; a stand-in for fetch that writes every request down
- When: the flat is shown, and "See it" is pressed
- Then: "See it" is no question any more: it asks no owner's agent, and it is no entry of "Check at the viewing". It is the last step, and the last thing in the section "Only the owner knows": one link "See it", with one line under it: "You book the viewing in Lindenhof Homes' own window. Flatwing does not see what you type there." A press opens the owner's own page for this flat (the link per flat, BH-209) in a new tab. Flatwing sends nothing by it: the address holds the flat's reference and nothing else, and the page makes no request of its own. Name and contact are typed in the owner's window and only there (BH-211, BH-289). The link stands only on a flat whose owner has an agent, a page in the directory and a reference of the flat; it does not stand once that owner has answered that it does not know this flat. On a flat whose owner has no agent there is no "See it": while neither the listing nor a reply names a viewing time, the question "When can I see it?" stands in "Check at the viewing" (BH-275), and a pasted reply can answer it (BH-320). A viewing time that an owner gave before shows as a line of what is already answered (BH-326)
- Observable: the HTML of `flatView` for WS-101: the last part of `section#owner-knows` is one `a#see-it`, followed only by its line, with the words "See it", `target="_blank"`, `rel="noopener"` and an `href` that equals the origin of Lindenhof's `page` in the directory, then "/?flat=WS-101"; the line under it holds "Lindenhof Homes' own window" and "Flatwing does not see what you type there." The stand-in for fetch got no request when the flat was shown, and none on the press. For WS-102 with the answer `{ ref: "WS-102", known: false }`, for Ms Weber's sample and for a flat with only an address: no `#see-it`. For Ms Weber's sample `section#viewing-check` holds "When can I see it?", and no entry of any list is exactly "See it". The test is "BH-327 See it is the last step and opens the owner's own window" in `sites/flatwing/flows/bh_326_owner_section.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling G of 31 December 2026 on pull request 84, "One place for questions to the owner" (D-101; verbatim in `ANSWERS-3.md`, last block): ""See it" becomes the last step, booking a viewing in the owner's own window."; `docs/agent/FUNCTIONS.md`, rules for all six: "Booking a viewing stays the last step, in the owner's own window." The line under the link and the question "When can I see it?" are the drafter's words

## BH-328 F5 on the page, step 2: "Ask the guide something else"

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with the checklist of step 2 shown (BH-324); stand-ins in the place of lane tasks' `guideAsk` and `guideAnswer` (BH-241) and for Ankommen's agent: one that answers, one that never answers, one that fails, and one whose free amount is used up
- When: a question is typed into the field and sent, and then "Send it" is pressed on its card
- Then: below the checklist stands one field with the label "Ask the guide something else", the placeholder "My landlord does not give me the paper" and the button "Ask". Under it stands: "This goes to the Ankommen guide's own agent. It may take some seconds." The checklist never waits for it: the checklist is whole before the field is used, and it stays as it is while the agent works, when the agent fails and when it answers. On "Ask" code cleans the question first, before the card is made and before anything is sent: an email address and a phone number are taken out, as for a question to an owner (BH-284), with lane tasks' `guideAsk` (BH-241). Then the question gets its own card, the short card of BH-325, with the guide's name and domain; its box holds the cleaned question and nothing else, and what goes out after the yes is the card's text, letter for letter. If the cleaning fails, no card is shown and nothing is sent (BH-241). On "Do not send" the page says "Nothing was sent", and the question stays in its field. After the yes Ankommen's agent, registration_desk, is asked as the assistant asks it today (contract "A partner's agent network"): it is Ankommen's own instructions, run in the visitor's browser on Flatwing's free model. While it works one line says: "Asking the Ankommen guide. This may take some seconds." Its answer stands under the field as a quote, shown as text: whole up to 1,500 characters, and then its sources as a list (BH-241). A longer answer is shown up to the end of the last sentence within 1,500 characters; it ends with the line "The answer goes on. This is its beginning.", and its sources are all there, also one that stood after the cut. The guide's sources come out of an agent's words, and a model wrote those words. So each source is shown as text: its title, where the answer gives one, and its full address, letter for letter. It is never a link that can be pressed: the shown answer of the guide's agent holds no link at all. A markdown link in the answer, such as "[Official form](https://evil.example)", shows as its plain words, "Official form", and its address stands in the list of sources, as text. Only the sources of Ankommen's tool may be links: they are structured, a title and an address, they stand in the checklist, and the page's own rule for links checks them: https only, shown with the host (BH-324). The answer adds no paper to the checklist. If the agent does not answer within its time limit, fails, or the free amount is used up, one line says so and the checklist stands. The time limit is the assistant's for a partner's agent, 45 seconds, counted from the yes. A further question goes the same way, each with its own card. The question and the answer are not kept on the device (BH-031)
- Observable: the HTML after `checklistView(result)`: `form#ask-guide` with the field `#guide-question`, that label and placeholder, the button "Ask" and the line. `askGuide(text, { consent, askAgent, clean?, waitMs? })` in `js/ui/ask_register.js`: `consent(card)` gets `{ to: { name: "Ankommen registration guide", domain }, sends: { request } }`, one key, the cleaned question. With false, `askAgent` is not called and the result is `{ sent: false, sentence }` with "Nothing was sent". With true, `askAgent` gets exactly `{ request }`, and the result is `{ words, sources, more }` of `guideAnswer`. For a question that holds "max@example.org" and "0170 1234567": neither stands in the card's `sends.request`, neither stands in what `askAgent` gets, and the two texts are equal. With a `clean` that throws, `consent` and `askAgent` are not called, and the result has a `sentence` that is not empty. For an agent whose answer has more than 1,500 characters (invented sentences, 2,000 characters) with "Source: https://service.berlin.de/anmeldung" at its end, with lane tasks' real `guideAnswer` behind `askGuide`: `words` has at most 1,500 characters and ends with a full stop, `more` is true, and `sources` holds that address. On the running page the quote under the field then holds the answer's first sentence and not its last, the line "The answer goes on. This is its beginning." and that address. `GUIDE_WAIT_MS` of the same file is 45000 and is the default of `waitMs`. With `waitMs: 20` and an agent that never answers, and with one that throws: `{ said }` within 1 second, and `said` holds "Ankommen" and "did not answer"; with one that throws with the HTTP status 429, `said` holds "used up". On the running page: the HTML of the checklist is the same before the question is sent, while the agent that never answers is asked, and after its time limit; the papers are there in all three. The HTML of `guideAnswerView({ words, sources, more })` in `js/ui/views/register_here.js` holds the words, then one entry for each source, and "The answer goes on. This is its beginning." only when `more` is true; words and a source's title that hold `<img src=x onerror=alert(1)>` leave no `<img`. It holds no `<a` and no `href`: each entry of the sources is text, and holds the source's title and its whole `url`. For the words "See the Official form." with the source `{ title: "Official form", url: "https://evil.example" }`, which is what `guideAnswer` makes of "See the [Official form](https://evil.example).": the HTML holds "Official form" and "https://evil.example" as text, and no `<a`, no `href` and no "](". What `js/keep.js` writes afterwards holds none of the question and the answer. The tests are "BH-328 Ask the guide something else goes out after its own card, and the checklist never waits for it", "BH-328 the question to the guide is cleaned before the card and before it is sent", "BH-328 a long answer of the guide's agent is cut at a sentence end and keeps all its sources" and "BH-328 a source of the guide's agent is text with its full address, never a link" in `sites/flatwing/flows/bh_310_page.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026, about 12:10, on pull request 84, "K is made smaller" (D-099; verbatim in `ANSWERS-3.md`, last block): "Below the checklist one field: "Ask the guide something else" ... That goes to registration_desk, their agent, after its own card, as the assistant does it today. The page says it may take some seconds, and the checklist never waits for it."; the 45 seconds: the assistant's limit of today (`js/ui/turn.js`, `probe-k.md`); the sources as text and never as links, and the cleaning before the card: the lead's ruling for the fix round of 31 December 2026, after the security lens of round 3 (D-118)

## BH-329 "Only the flat number WS-101 is sent" stands only where it is true

- Given: a card whose request holds the flat's number and nothing else: the shared read `check_unit`, which the page uses to confirm a link to an owner's flat (BH-268), for "Ask the owner for the year built" in the rent panel (BH-318), and for the open questions of a visitor who comes back (BH-062). And the cards that send a question, a claim or a reply too: F2 with the visitor's own question, with an offered question or with a reply to a question back; F3; and step 1 of F5
- When: each card is open
- Then: the sentence "Only the flat number WS-101 is sent." goes wherever a question is sent too: there it would be false. It stands on no card of F2, F3 and F5; these say "Exactly this is sent." under the request (BH-325). It stays on a card of `check_unit`, because only the number is sent there. The card for all flats and the assistant's card keep their own sentence, "Only the flat numbers and the question are sent.", which is true for them (BH-026)
- Observable: the HTML of `consentCardView(card)` for a card whose `sends` holds a `question`, a `claim` or a `reply`: it does not hold "Only the flat number". The card of a fixed question that is asked by `check_unit`, as the old test "the consent card is built from our own line, and nothing is asked before Send it" in `flows/directory.test.mjs` opens it: it holds "Only the flat number WS-101 is sent.", and the request after "Send it" is `{ refs: ["WS-101"] }` and nothing else. The test is "BH-329 a card that sends a question does not say that only the flat number is sent" in `sites/flatwing/flows/bh_325_card.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling F of 31 December 2026 on pull request 84, "The card that asks an owner is short" (D-100; verbatim in `ANSWERS-3.md`, last block): ""Only the flat number WS-101 is sent" goes wherever a question is sent too: it would be false."

## BH-330 The rent check counts with both while a listed year up to 2015 differs from the city's years

- Given: the sample WS-101 with "Baujahr: 1925" in its listing, where the city's block has houses up to 1900, from 1901 to 1910 and from 1951 to 1960, and nobody has said a year; the same flat with "Baujahr: 1905", a year that the block has; and the same flat after the owner said 1895
- When: the rent is checked, by today's rent check and for F6
- Then: while the listing's year and the city's years differ, the rent check uses the city's years alone. The listing's year is in no row, no range and no figure, and the range is the same as without that line in the listing. The page still says what the listing says, and that nobody checked it: "About the year built, the listing says 1925 (not checked). The city's data as of 2015 has no house of that year in this block. So the range uses the city's years." The words "So the range is for both" go. A listing's year that the block has counts as today, and a person's answer goes before both, as today. The note of BH-057 about a year from 2014 on stays as it is. F6 takes this rent check as it is (BH-230), so its official range never rests on a listing's year that differs. While the two differ, nothing is above for certain: "can be inside the official range, or up to ... above its top" (Quân, 1 January 2027, D-128) Newer: while a listed year up to 2015 differs, the check counts with the block's years and the listing's year, and the sentence ends "So the range is for both." A listed year later than the city's data (2015) is counted alone (BH-058) (Quân, 1 January 2027)
- Observable: `rentInput(flat)`, `rentOf(flat)` and `listedSays(flat)` of `sites/flatwing/js/rent_agent.js`. With "Baujahr: 1925": `built` is the list of the block's three spans and holds no 1925; the range is 415 to 839 € a month, equal to the range of the same flat without that line; `listedSays` equals the sentence above. With "Baujahr: 1905": `built` is 1905. After the owner's 1895: `built` is 1895. The test is "the rent check counts with both while a listed year up to 2015 differs from the city's years" in `sites/flatwing/tests/rent_bh_330.test.mjs`: `built` holds the block's spans and 1925, and `listedSays` ends "So the range is for both." (Quân, 1 January 2027)
- Hero: no
- Status: waiting
- Source: Quân's rulings of 31 December 2026 on pull request 84, A: "The rent check keeps using the city's figure, never the listing's year, while the two differ." (D-083)

## BH-331 F3 on the three samples: exactly the results of the expected table

- Given: the three sample flats with their own listing texts (`TEXTS` in `js/ui/samples.js`) and the data the page holds for them, and the expected table `sites/flatwing/flows/fixtures/expected_table.json`. It is an expected table: no function produced it. Each of its lines names what it rests on, where that stands, its rule, and "computed", "expected" or "open"; the checked claims of each sample as F1 gives them (BH-179); Lindenhof's own `answerClaim` with its own flats, a stand-in for its model only, and Spree Heat's own `buildingStatus` as `askSpreeHeat`
- When: the evidence is asked for at each claim that the table names under F3, Lindenhof answers it, and code says which statement the data fits
- Then: on the three samples "Clear this up" gives exactly the results of the expected table: for every line of F3 in the table that is not "open", the real result equals the line's `expect`, field by field. A key that ends in `_holds` or `_hold` lists words that the real value must hold, and `TODAY` is the day of the run. A line that the table marks "open" is not held. WS-101, "Erbaut: 1925": there is evidence; Lindenhof's statement holds its own year 1895, which the stand-in for the model got from Lindenhof's data; `whichFits` gives "the owner"; Spree Heat is not asked, because the claim is not about heating. WS-101, the rent claim: no evidence, although it differs. WS-102, "Etage: 5. OG": the evidence holds "3 floors" and the register with its date; Lindenhof answers `{ ref: "WS-102", known: false }`; `whichFits` gives "does not know this flat". WS-102, the sentence about the copy of the ID: no evidence. WS-103: no claim of the table differs, so no claim has evidence. No lane may change an expected cell to make its test pass: if the real result differs, the lane stops at that cell and says so, and Quân decides
- Observable: the test "BH-331 on the three samples Clear this up gives exactly the results of the expected table" in `sites/flatwing/js/listing/check/bh_331_samples.test.mjs`. It reads the table's lines under `F3`: `button` says whether `evidence(checkedClaim, data)` is not null, `evidence` holds its fields, `owner` is the result of `answerClaim({ ref, claim }, { model, askSpreeHeat })` of `sites/lindenhof/owner-answer.js`, and `which_fits` is the result of `whichFits`. The input of the stand-in for Lindenhof's model holds "1895"
- Hero: no
- Status: waiting
- Source: Quân's new condition of 31 December 2026 for pull request 84 (`ANSWERS-3.md`, about 11:30): "The waiting test holds the exact result of every cell (for example: WS-102, floor, differs, 3 floors, the register), not only that something shows. It is one test per function, so that each lane can take its own off the list, and one last test of lane integration for the whole table on the running page."; "No lane may change an expected cell to make its test pass. If the real result differs, the lane stops at that cell and says so, and I decide."

## BH-332 F1: a size is compared only with a plan that has a scale of its own

- Given: a listing that says "Wohnfläche: 72 m²"; plans whose rooms were all read, with these areas and scales: 72.0 m² and 75.6 m² from a scale bar, 76.0 m² from printed dimensions, 79.3 m² from a scale bar, and 90.0 m² scaled from the listing's own size; a plan with a scale bar whose rooms were not all read; a plan that names no scale, as the plan of a sample; and no plan
- When: the claim is checked
- Then: a size is compared only when the plan's scale comes from printed dimensions or from a scale bar. A plan is usually scaled from the listing's own size (`packages/plan-reader/to_flat.js`, scale "size"), so holding one against the other proves nothing. With such a plan, with a plan that names no scale, with a plan whose rooms were not all read and with no plan, the claim has "ask", with no source and no date: it was held against nothing. When the size is compared, the plan's area is the sum of its rooms (BH-335), and the difference is counted in percent of the listing's figure. Up to 5 percent apart: "fits". More than 10 percent apart: "differs". Between them: "ask". All three carry the plan as their source, "your floor plan", or "the sample's plan" for a sample, and the date null, because a plan has no date. On the three samples the claim has "ask"
- Observable: the result of `checkClaims` for the claim with each plan, given as `{ rooms: 3, all_rooms_read, area, scale }`: 72.0 and 75.6 with "bar" give "fits" with the source "your floor plan" and the date null; 76.0 with "dimensions" gives "ask" with that source; 79.3 with "bar" gives "differs" with that source; 90.0 with "size", 72.0 with no `scale`, 72.0 with "bar" and `all_rooms_read: false`, and null give "ask" with neither `source` nor `date`. The test is "BH-332 a size is compared only with a plan that has a scale of its own" in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs`, as are the tests of BH-333 to BH-336
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026 on the open cells of the expected table (`ANSWERS-3.md`, about 12:10), point 1: "a size is compared only when the plan's scale comes from printed dimensions or a scale bar. Then up to 5 percent apart fits, more than 10 percent differs, between them ask." (D-112)

## BH-333 F1: the rooms of a listing are counted the German way

- Given: a listing that says "Zimmer: 3", with plans as lane check gets them (BH-335): one with 3 rooms, one with 2 rooms, one with 3 rooms and one unclear room, and one whose rooms were not all read; a listing that says "Zimmer: 2,5" with the plan of 3 rooms; and the three samples with their plans
- When: the claim is checked
- Then: the rooms of a plan are counted as German listings count Zimmer: every room except kitchen, bath, WC, hall, storage and balcony. BH-335 says how a room gets its kind. When all rooms were read and none is unclear, the same number gives "fits" and another number gives "differs" (BH-182). The claim has "ask" in four cases: the listing's own number is not whole, which is a half room ("2,5"); the plan has an unclear room; the plan was not read whole; there is no plan. "Fits" and "differs" carry the source "your floor plan", or "the sample's plan" for a sample, and the date null. On the samples the plans have 3, 3 and 4 such rooms, as the listings say: "fits", with the source "the sample's plan"
- Observable: the result of `checkClaims` for the claim with each plan: `{ rooms: 3, unclear: 0, all_rooms_read: true }` gives "fits" with the source "your floor plan" and the date null; `rooms: 2` gives "differs"; `unclear: 1` gives "ask"; `all_rooms_read: false` gives "ask"; "Zimmer: 2,5" with the first plan gives "ask". The same first plan with `sample: true` gives the source "the sample's plan". For each sample, the claim of its own listing ("Zimmer: 3", "Zimmer: 3", "Zimmer: 4") with `planForCheck(planOf({}, flat.id), { sample: true })` gives "fits". The test is "BH-333 the rooms of a listing are counted the German way" in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026 on the open cells of the expected table (`ANSWERS-3.md`, about 12:10), point 2: "count what German listings call Zimmer: every room except kitchen, bath, WC, hall, storage, balcony. So 3, 3 and 4: fits, source "the sample's plan". A half room, an unclear room or a plan not read whole: ask." (D-113)

## BH-334 F1: a kind of heating is held against the block's figure

- Given: listings that say "Gas-Etagenheizung", "Gas-Zentralheizung", "Fernwärme" and "Zentralheizung"; and the city's heat figure for the block (`city.heat`, the shares of the block's use in percent) in six forms: 76 gas, 14 district heating and 10 oil; 100 gas; 100 district heating; 95 gas and 5 district heating; 80 gas and nothing else; and no figure
- When: the claims are checked
- Then: the city's figure is about the block, not the house. Code reads from the quote which kind the listing names: gas ("Gas"), district heating ("Fernwärme", "Fernheizung"), oil ("Öl") or electric ("Nachtspeicher", "Elektro", "Strom"). The named kind at 95 percent or more: "fits". At 0 percent with the whole block known: "differs"; the whole block is known when the four shares add up to 99 percent or more. Everything between: "ask". A listing that names none of the four kinds, or more than one, has "ask" too ("Zentralheizung" names no kind). All of these carry the figure's source as the page names it, "Berlin heat plan, share of the block's use", and its date, which is null because the city gives none. With no figure the claim has "ask" with no source and no date (BH-184). On the samples: WS-102 (100 percent gas) and WS-103 (100 percent district heating) have "fits", and WS-101 (76 percent gas) has "ask". Such a claim to ask is one of the offered questions (BH-345)
- Observable: the result of `checkClaims` with `data.city.heat` given as `{ value: { gas, district, oil, electric }, source: "Berlin heat plan, share of the block's use", date: null }`. "Gas-Etagenheizung" with 76, 14, 10 and 0 gives "ask", with that source and the date null. "Gas-Zentralheizung" with 100 gas gives "fits". "Fernwärme" with 100 district heating gives "fits", with 100 gas gives "differs", and with 80 gas and nothing else gives "ask". "Gas-Zentralheizung" with 95 gas and 5 district heating gives "fits". "Zentralheizung" with 100 gas gives "ask". "Fernwärme" with no `heat` in `data.city` gives "ask" with neither `source` nor `date`. The test is "BH-334 a kind of heating is held against the block's figure" in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026 on the open cells of the expected table (`ANSWERS-3.md`, about 12:10), point 3: "the city's figure is about the block, not the house. The named kind at 95 percent or more: fits (WS-102, WS-103). At 0 percent with the whole block known: differs. Everything between: ask (WS-101, 76% gas)." (D-114)

## BH-335 F1: the plan that lane check gets has the rooms with their kinds, the area and the scale

- Given: a reading of the plan reader as the Rooms step keeps it (`rooms: [{ id, name, m2 }]`, `scale`, `levels`); the plans of the three samples (`planOf` of `js/ui/plan.js`); and no reading
- When: the page makes the plan for `checkClaims`
- Then: lane check makes its plan itself, with one function, so that no other lane counts rooms. The function gives `{ rooms, unclear, all_rooms_read, area, scale, sample }`, or null when there is no reading. Each room of the reading gets a kind from its name, by a closed word list in English and German: kitchen (Kitchen, Küche, Kochnische), bath (Bath, Bathroom, Bad, Badezimmer, Dusche, Shower), WC (WC, Toilet, Toilette), hall (Hall, Hallway, Corridor, Flur, Diele, Gang, Entrance, Eingang), storage (Storage, Abstellraum, Abstellkammer, Kammer, Speisekammer, Pantry) and balcony (Balcony, Balkon, Loggia, Terrace, Terrasse). Upper and lower case do not matter, and a number after the name does not ("Hall 2"). A room with any other name is a room in the German sense ("Bedroom", "Study", "Room 2"). A room with no name is unclear, and so is a room whose name holds a word of the list inside a longer word ("Wohnküche"). `rooms` is the number of rooms in the German sense, and `unclear` is the number of unclear rooms. `area` is the sum of the areas of all rooms of the reading, in m² with one decimal. `scale` is the reading's own word for where its scale comes from: "bar" (a scale bar), "dimensions" (printed dimensions) or "size" (the listing's own size); it is null when the reading names none, as for a sample. `all_rooms_read` is true for a sample's plan. For a visitor's reading it is false when the picture holds two levels (`levels`), because the Rooms step reads one drawing, and true otherwise. `sample` says that the plan is a sample's: `checkClaims` then names the source "the sample's plan" in place of "your floor plan". A room that the visitor took away in the Rooms step is not in the reading's `rooms` any more, so it is not counted
- Observable: `planForCheck(reading, { sample })` and `roomKind(name)` in `sites/flatwing/js/listing/check/plan_rooms.js`. `roomKind` gives "kitchen" for "Küche", "bath" for "Bad", "wc" for "WC", "hall" for "Hall" and for "Flur", "storage" for "Abstellraum", "balcony" for "Balkon", "room" for "Study" and for "Room 2", and null for "Wohnküche" and for a room with no name. For the plans of the samples with `sample: true`: Kreuzberg and Karlshorst give `{ rooms: 3, unclear: 0, all_rooms_read: true, area: 72, scale: null, sample: true }`, and Marzahn gives `rooms: 4` and `area: 71.9`. A reading with `scale: "bar"` and `levels: true` gives `scale: "bar"` and `all_rooms_read: false`. No reading gives null. The test is "BH-335 the plan that lane check gets has the rooms with their kinds, the area and the scale" in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026 on the open cells of the expected table (`ANSWERS-3.md`, about 12:10), points 1 and 2; the brief of the lead for this round: "The plan that lane check gets needs the area and where the scale comes from", "Say how lane check gets the rooms with their kinds" (D-112, D-113)

## BH-336 F1: a rent with no rent limit is held against the official range

- Given: the rent claims of the three samples, "Kaltmiete: 1.080 €", "Kaltmiete: 690 €" and "Kaltmiete: 450 €", with no rent limit and with the official range of the rent check for each flat (`city.range`); a claim "Kaltmiete: 900 €" with a range that the rent is above in some cases only; and the first claim with a rent limit of 900 €
- When: the claims are checked
- Then: with no rent limit a rent claim is held against the official range. The rent check works the range out (contract "Rent check"), and lane check takes its figures as they are. "Differs" when the asked rent is above the top of the range in every case: the least distance above the top is more than 0. "Ask" when it is above in some cases and not in others, because that depends on something that is not known. Else "fits": also when the rent can be below the bottom of the range, because a low rent contradicts nothing. The claim carries the source and the date of the range, "Berliner Mietspiegel 2026" and 2025-09-01. With a rent limit, the limit decides and the source is "your wish" (BH-183). A rent claim has no evidence (BH-187), and the page never writes "differs" at a rent (BH-281). On the samples: WS-101 has "differs" (241 to 504 € above the top), and WS-102 and WS-103 have "fits"
- Observable: the result of `checkClaims` with `data.city.range` given as `{ value: { low, high, over_high: { from, to } }, source: "Berliner Mietspiegel 2026", date: "2025-09-01" }` and `wishes: {}`. 1,080 € with 415, 839 and `{ from: 241, to: 504 }` gives "differs" with that source and date. 690 € with 437, 1271 and `{ from: 0, to: 0 }` gives "fits". 450 € with 374, 458 and `{ from: 0, to: 0 }` gives "fits". 900 € with 600, 950 and `{ from: 0, to: 60 }` gives "ask". 1,080 € with the first range and `wishes.rent_limit` 900 gives "differs" with the source "your wish". The test is "BH-336 a rent with no rent limit is held against the official range" in `sites/flatwing/js/listing/check/bh_332_cells.test.mjs`
- Hero: no
- Status: waiting
- Source: the contract "Claim from a listing", "How lane check decides", whose rule had no behaviour of its own; Quân's ruling of 31 December 2026 on the expected table (`ANSWERS-3.md`, about 12:10): "All filled cells are right, also your choices: ... WS-102 rent "fits" and "inside"" (D-117)

## BH-345 A heating claim to ask is one of the offered questions

- Given: the sample WS-101 with its checked claims as the expected table holds them: the rent claim and the year claim differ, the size claim and the heating claim "Gas-Etagenheizung" say "ask", and the heating claim carries the source of the block's figure (BH-334); and the same claims with the heating claim as "fits"
- When: the questions for the flat are worked out
- Then: a heating claim with the result "ask" that was held against the block's figure always gives one of the offered questions: the city knows only the block, and the owner can find out. Its question is the fixed question "Does the heating work?" (BH-317), so that a flat has one question about the heating and not two. Its why line holds the claim's exact words, as BH-233 says. When the order of BH-233 would leave it out, the last question of that order yields to it, and it takes the third place. When "Really on offer?" is offered too (BH-243), both keep a place: BH-233 says who yields and where each stands. On a flat whose owner has an agent, a tap opens the consent card and the owner is asked (BH-311); Lindenhof asks Spree Heat onward with the building code alone (BH-212). So on WS-101 this claim starts the chain to Spree Heat. On a flat whose owner has no agent the question is the entry "Heating works?" of "Check at the viewing" (BH-319), and nothing is offered. A heating claim that fits gives no question
- Observable: `offeredQuestions({ ref: "WS-101", text, claims })` of `sites/flatwing/js/tasks/questions.js` for the first claims: at most three entries; one has the question "Does the heating work?" and a `why` that holds "Gas-Etagenheizung". With one more claim to ask before the heating claim in the listing (two claims differ and two say "ask" before it), the heating question is the third entry. With the heating claim as "fits", no entry has that question. The test is "BH-345 a heating claim to ask is one of the offered questions" in `sites/flatwing/js/tasks/bh_questions.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's ruling of 31 December 2026 on the open cells of the expected table (`ANSWERS-3.md`, about 12:10), point 3: "On WS-101 this claim is one of the offered questions, and it starts the chain to Spree Heat." (D-114)

## BH-350 Three tiles in a row, and the opened answer in view

- Given: a flat open in real Chrome at 320x568, 390x844 and 1280x800
- When: the page is looked at, and one tile of each of the three rows is tapped
- Then: three in a row, no sideways scrolling, at every size. The opened answer stands directly under the row of its tile and scrolls fully into view above the ask box
- Observable: a browser test. The nine tiles stand in three rows of three. Neither the page nor the sheet scrolls sideways: `scrollWidth` is not more than `clientWidth`. After a tap, once the scrolling has ended, the panel's top is not above the visible top of the sheet and its bottom not below the top of the ask box; a panel that is higher than that room stands with its top at the top of the room
- Hero: no
- Status: browser
- Source: Quân's order of 1 January 2027, part 1, item a (D-122; verbatim in `ANSWERS-6.md`); pictures 01 and 03

## BH-351 A tile, its panel and its capsule show the same number

- Given: the three samples and one added flat with the city's figures, and each of the nine questions
- When: the tile, the open panel and the capsule of that question are shown
- Then: a tile, its panel and its capsule show the same number. One function gives the figure of a question and all three take it from there: none works it out again, and none rounds it in another way. The words around the number may differ ("About", "a month, all in", "Berlin"); the number does not. Night noise: all three show the figure outside the bedroom where its side is known, and the same two figures where it is not. Rooms has no panel with a number: its tile and its capsule show the rooms of the plan, and "Add plan" without one
- Observable: for each flat and each question: the value in `b` of the tile (BH-084), the big line of `capsuleView(flat, panel, plan, no3d)` and the heading of the panel (`cityPanel(flat, id)`, for Cost also `rentPanel`) hold the same figure, digit for digit. For WS-101 that is "1,318 €" for Cost and "2.4×" for Safety. A figure that is not there reads the same in all three ("No figure", "Looking up")
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item b (D-122; verbatim in `ANSWERS-6.md`); pictures 01, 03 and 50

## BH-352 Safety shows the figure of D-038, not street robbery

- Given: the three samples, whose police areas have 7,639 (WS-101, Nördliche Luisenstadt), 1,494 (WS-102, Karlshorst) and 3,333 (WS-103, Marzahn-Mitte) Kieztaten per 100,000 residents against Berlin's 3,174 in 2025 (`data/baked/crime.json`); and areas at 0.74, 0.75, 0.90, 1.10, 1.25 and 1.26 times Berlin's rate
- When: the Safety tile, its panel, its capsule and the assistant's line are shown
- Then: Safety takes the figure of D-038 (about 2.4, 1.05 and 0.5 on the samples), not street robbery: the area's Kieztaten per 100,000 residents divided by Berlin's, latest year. It is written with one decimal, and with two decimals from 0.90 to 1.10. Its words are "Below average" under 0.75, "About average" from 0.75 to 1.25 and "Above average" over 1.25. The tile shows the figure. The assistant gives the figure the tile shows (BH-076). Street robbery stays a detail row of the panel and the basis of the wish "Safe late at night" (D-032); it is the figure of no tile, no capsule and no heading
- Observable: `safetyOf(flat)` in `js/ui/views/panels/safety.js` gives `{ times, text, word }`, or null without a figure: for the samples the `text` is "2.4×", "0.5×" and "1.05×"; 0.74 gives "Below average", 0.75 and 1.25 "About average", 1.26 "Above average"; 0.90 gives "0.90×" and 1.10 "1.10×". The Safety tile of WS-101 holds "2.4×" and not "6.3"; its capsule holds "2.4×" and not "street robbery"; the panel still holds the row of street robbery beside Berlin's. The samples of `js/flats.js` hold the Kieztaten of their area and of Berlin, as an added flat gets them from `data/baked/crime.json`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item b and k (D-122, D-126; D-032, D-038; verbatim in `ANSWERS-6.md`)

## BH-353 Amber only where a real limit is passed

- Given: the three samples; a flat whose rent the rent check puts above the official range for certain, one where that depends on the year built, and one inside the range
- When: the tiles, the open panel and the capsule are shown
- Then: amber only where a real limit is passed: rent above the official range where the rent cap can apply, safety above average. On a tile, in its panel and on its capsule amber marks these two and nothing else. Cost is amber only where the rent cap can apply: when the rent check says for certain that the asked rent is above the official range and the house is older than 2014. For a house of 2014 or later the rent stays neutral, also when it is above the range, and for a house that was ready after 2024 there is no figure at all, so no amber. A flat with a hard warning sign says its warning instead and has no amber. Safety is amber only when its figure is over 1.25 (BH-352). A part of a picture that passes no limit is never amber: the slices of the cost donut and the bars keep their neutral colours. Red stays for scam warnings alone (D-042)
- Observable: the HTML of `flatView`: the tile has the attribute `data-over` in exactly these two cases, and no other tile ever has it. The Safety tile of WS-101 has it, those of WS-102 and WS-103 do not. The Cost tile of WS-101 has it: its rent is above the range in every case. Those of WS-102 and WS-103, whose rents are inside the range, do not, and neither does the tile of a flat whose rent is above the range only for some years built. The panel's heading and `capsuleView` carry the same mark in the same cases. A flat listed as built 2021 whose rent is 47 € above the range has no `data-over` on its rent tile, and a flat listed as built 2027 has no figure and no `data-over`. The rule is one place: `over` of `rentVerdict` in `js/rent_agent.js`; the test is "the rent tile is marked as over only where the rent cap can apply: not for a house of 2014 or later, and a house after 2024 has no figure" in `sites/flatwing/flows/rent_new_house.test.mjs`. Not looked at by this test: the colour itself
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item b (D-122; verbatim in `ANSWERS-6.md`); his correction of 1 January 2027, 14:50 (verbatim in `ANSWERS-10.md`)
- Changed: 1 January 2027, was: amber for every rent that is above the official range for certain.

## BH-354 The order of the flat page

- Given: the samples WS-101, WS-102 and WS-103, each open
- When: the flat page is shown
- Then: order of the flat page: tabs, headline, what the listing says (BH-355), the nine tiles (BH-084), "Only the owner knows" (BH-326), the rest as today. A scam flat shows its white warning card first (BH-356). The headline is one short line with the rest below it (D-034): a rent above the official range is not said in the headline, and its sentence stands in the lines under it. The lines under the headline (the address; size, floor and cost; the rent check's source) stay with it. "Only the owner knows" follows the tiles, with nothing of the city between them. "What the city knows" and its lines are part of the rest: they stand after "Only the owner knows", and the end of the page is the one of BH-373
- Observable: the HTML of `flatView(state)`: `nav.tabs`, `h2`, `section#listing-says`, the group of the tiles, `section#owner-knows`, `<h3>What the city knows` and the button with `data-action="remove"` stand in this order. A flat without claims has no `section#listing-says`, and the rest keeps its order. For WS-101 the `h2` does not hold "above the official range", and `div.lead` holds it after the `h2`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item c (D-122; verbatim in `ANSWERS-6.md`); picture 01

## BH-355 "What the listing says"

- Given: WS-101 with its six checked claims as the expected table holds them (the rent and the year differ, the size and the heating say "ask", two fit); a flat whose claims all fit; WS-102
- When: the flat page is shown
- Then: "What the listing says" shows the claims that differ or need a look first, each with its exact words and its action at the right, and folds the ones that fit into one line such as "2 more lines fit". A claim needs a look when its result is "differs", "ask", "too early" or "not allowed"; the ones that differ stand first. A rent claim keeps the page's words of BH-242 and is never "fits" or "differs" on the page: it needs a look when it is "above the official range" or "depends on the year built". The action is the one the contract gives that claim, and a claim without one has none: "Clear this up" (BH-285), or the question itself on a flat whose owner has no agent (BH-321), and "Is this rent normal?" at a rent (BH-315). The fold is closed and counts its lines: "1 more line fits", "2 more lines fit"; when every line fits, "3 lines of the listing fit". On a flat with a hard warning sign, and on one that must not be praised (BH-226), the fold has no green sign (BH-281). "Too early to ask" (BH-286) stays as it is
- Observable: `claimsView(flat)` in `js/ui/views/claims.js` gives `section#listing-says`. For WS-101: four entries `li[data-result]` outside the fold, the two with "differs" first, each with the claim's quote letter for letter; the year's entry ends with a button "Clear this up", the rent's with "Is this rent normal?", and the rent's entry holds "above the official range" and not "differs"; then one `details.fits` without `open`, whose `summary` is "2 more lines fit" and which holds the two quotes. With three claims that all fit: no entry outside the fold and the `summary` "3 lines of the listing fit". For WS-102 the fold has no `data-tone="good"`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item c (D-122; verbatim in `ANSWERS-6.md`); picture 01

## BH-356 A scam flat shows its white warning card first

- Given: WS-102, which has a hard warning sign, with no question open and with each question open; and WS-101
- When: the flat page is shown
- Then: a scam flat shows its white warning card first (D-043): a white card with one red label "Warning signs of a scam", then in big black words "Don't pay. Don't send your ID.", then the reasons. It shows as soon as the flat opens and stays at the top of every panel. Nothing on it is green. The headline of the flat follows it, as today. Its buttons: BH-368
- Observable: the HTML of `flatView` for WS-102: directly after `nav.tabs` stands `section#scam-card`. It holds "Warning signs of a scam", then "Don't pay. Don't send your ID.", then one entry for each hard sign that `checkFlat(flat)` gives, and no `data-tone="good"`. It stands before the `h2`, before `section#listing-says` and before the tiles, with every value of `state.panel`. The page of WS-101 has no `#scam-card`. Not looked at by this test: that the card stays in view while a panel is read
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item c and k (D-122, D-126; D-043; verbatim in `ANSWERS-6.md`); picture 45

## BH-357 The line of steps while an owner's agent is asked

- Given: a request to Lindenhof's agent after the visitor's yes (F2, F3 or step 1 of F5): while it waits, when it is answered, answered with `onward` by Spree Heat, and not answered in time
- When: the waiting card is shown in each state
- Then: a line of steps shows who is asked now: Flatwing, Lindenhof, City data. Spree Heat joins it only when the answer arrives. Steps that run at the same time stand in one frame. "Stop waiting" is always there while the page waits (BH-358). "City data" stands in the line where code holds the answer against the city's data (F3). A step that is done has a check. After no answer the line ends at Lindenhof, marked as not answered, and the flat shows the view of BH-322
- Observable: `waitingView(wait)` in `js/ui/views/waiting.js`, for `wait = { by, state, steps }`, with `state` "asking", "answered" or "silent" and `steps` a list of names, where a list inside the list is a set of steps that run at the same time. It gives one `ol.steps` with one `li[data-step]` for each name, in order: "done" for Flatwing, then "now", "next", "done" or "silent". While asking F3: Flatwing, Lindenhof ("now"), City data ("next"), and a button with `data-action="stop-waiting"` and the words "Stop waiting". No state but an answer with `onward` holds "Spree Heat". Two names given as one set stand inside one `li.frame`. The answered and the silent state have no "Stop waiting"
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item g (D-124; verbatim in `ANSWERS-6.md`); pictures 11 and 21

## BH-358 "Stop waiting" ends the wait

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with WS-101 open and a stand-in for Lindenhof's site that answers late
- When: "Send it" is pressed, then "Stop waiting", and then the late answer arrives
- Then: "Stop waiting" is always there. A press ends the wait at once: the waiting card goes, the late answer is not shown and changes nothing, and nothing is asked again by itself. The page does not say "Nothing was sent", because the request was sent, and not "Lindenhof did not answer." (BH-322), because the visitor stopped. The question stays open where it was and can be asked again
- Observable: on the page: after "Stop waiting" the page holds no waiting card, none of "Nothing was sent" and "did not answer", and the flat has no `silent`; after the stand-in answers, the page is the same. `askOwner`, `replyOwner` and `clearUp` take the option `signal`, an `AbortSignal`: once it aborts the call gives `{ stopped: true }` (for `clearUp` the state, unchanged) and drops a later answer (contract "Owner agent's answer")
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item g (D-124; verbatim in `ANSWERS-6.md`); picture 11

## BH-359 The edge of the waiting card is a real clock

- Given: real Chrome, WS-101, a stand-in for Lindenhof that answers after 3 seconds and one that never answers; and the same with reduced motion
- When: "Send it" is pressed and the card waits
- Then: the edge of the card is a real clock: full after the 10 seconds of BH-013. When the answer comes it closes at once, turns green and fades. Nothing moves longer than 5 seconds except the clock. With reduced motion nothing moves
- Observable: a browser test. The clock on the card's edge is one animation whose length is `OWNER_WAIT_MS`, and it is full when that time is over. At the answer the edge is closed within 100 ms, green, and gone within 5 seconds. Five seconds after a state began, `document.getAnimations()` holds no running animation but the clock. With `prefers-reduced-motion: reduce` it holds no running animation at any time, and the card still says who is asked
- Hero: no
- Status: browser
- Source: Quân's order of 1 January 2027, part 1, item g (D-124; verbatim in `ANSWERS-6.md`); pictures 11 and 21

## BH-360 For a year, the block's houses stand as small houses

- Given: F3 on WS-101 for the claim "Erbaut: 1925": the city's count of the block has 50 houses (40 until 1900, 6 from 1901 to 1910, 4 from 1951 to 1960), and Lindenhof's statement says 1895. And a claim of another kind
- When: the two statements are shown (BH-285)
- Then: for a year the block's houses stand as small houses, the ones that fit are green. Green means "the city's data fits this statement", never "trusted". There is one small house for each house of the city's count. Green are the houses of the class of years that holds the year of the statement which the data fits (BH-312); when the data fits neither statement, none is green. A claim of another kind has no small houses
- Observable: the view of the two statements, for the year claim of WS-101 with the city's count and the answer 1895: 50 elements `i.house`, 40 of them with the class `fits`; the line beside them names the count and its source with its date; the view does not hold the word "trusted". With the listing's 1925 alone no house has `fits`. For a heating claim the view holds no `i.house`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item g (D-124; verbatim in `ANSWERS-6.md`); picture 12

## BH-361 The capsule while an owner's agent is asked

- Given: WS-101 while a request to Lindenhof's agent waits, and after its answer came and was not read yet; WS-102, which has a hard warning sign
- When: the capsule is shown
- Then: while it waits the capsule says "Asking Lindenhof" and "You can look around". Then "Lindenhof answered" and "Tap to read". The name is the owner's, as in "Lindenhof did not answer." (BH-322). After no answer, after "Stop waiting" and once the answer was read, the capsule shows the open question again (BH-086). A flat with a hard warning sign keeps its own capsule (BH-087)
- Observable: `capsuleView(flat, panel, plan, no3d, wait)` in `js/ui/views/capsule.js`: with `wait = { by: "Lindenhof", state: "asking" }` the big line is "Asking Lindenhof" and the small one "You can look around"; with the state "answered" they are "Lindenhof answered" and "Tap to read"; without `wait` the capsule is the one of the question. For WS-102 it is "Don't pay." and "Don't send your ID." with any `wait`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item h (D-124; verbatim in `ANSWERS-6.md`); pictures 19 and 20

## BH-362 The sheet stays folded while it waits

- Given: a phone held upright in real Chrome, WS-101, a request sent to a stand-in for Lindenhof, and the sheet drawn down to the capsule; an answer that brings a question back (BH-284)
- When: the page waits, the answer comes, and the capsule is tapped
- Then: the sheet is folded while it waits: the capsule says "Asking Lindenhof" and "You can look around", and the clock goes on along its edge. Then "Lindenhof answered" and "Tap to read". The sheet never opens by itself: it stays at the low stop when the answer comes, also when the answer brings a card. A tap opens the sheet with the answer. The page does not fold the sheet by itself either: the visitor folds it
- Observable: a browser test. With the sheet at the low stop while the page waits: the capsule holds the two lines of BH-361 and the clock's animation of BH-359 runs on the capsule's edge with the time that is left. When the answer comes the sheet is still at the low stop one second later and the capsule holds "Lindenhof answered". After a tap on the capsule the sheet is at the middle stop and shows the answer
- Hero: no
- Status: browser
- Source: Quân's order of 1 January 2027, part 1, item h (D-124; verbatim in `ANSWERS-6.md`); pictures 19 and 20

## BH-363 The copied-listing warning is checked when a flat opens

- Given: the running page (`js/ui/dom.js` on a stand-in document, `visit` of `flows/bh_26_page.mjs`), with two rows in the box; the text of the second holds the code of an answer card that belongs to another listing (BH-029, BH-032). Search opened the first flat
- When: the second flat is opened by its tab, closed and opened again
- Then: BH-032, the copied-listing warning: it is checked when a flat opens, so it shows for every flat, not only for the first one. The check is the one that today runs for the flat that opens right after Search or "+ Add": a code in the flat's own listing text brings the card that asks the answers site, and nothing is sent before "Send it" (BH-029). After the answer the flat says "This code belongs to another listing. The text may be copied" (BH-032). A flat is asked about once while the page is open: after a yes or a no its card does not come again when the flat is opened again. A code is never read out of a link, as today
- Observable: on the page: when the second flat is opened by its tab, and also from a row of All flats, the consent card for the answers site shows and the stand-in for fetch got no request. After "Send it" and the answer of the stand-in the flat holds "This code belongs to another listing". A flat that is opened again brings no card. A flat without a code brings none
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item i (D-125; verbatim in `ANSWERS-6.md`)

## BH-364 "Try three samples" is hidden while rows stand in the box

- Given: the start page with no row, with the three rows of the samples, and after every row was removed again
- When: it is shown
- Then: "Try three samples" is hidden while rows stand in the box. With an empty box it is there, as BH-260 says
- Observable: `startView(state)` in `js/ui/views/start.js`: with no row the HTML holds the button with `data-action="samples"`; with one row or more it holds neither that button nor "No listing at hand?"; after the last row was removed it holds both again
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item j (D-125; verbatim in `ANSWERS-6.md`)

## BH-365 On a phone the headline stays readable over the lit building

- Given: the start page in real Chrome at 390x844 and 320x568, with none, three and five rows in the box
- When: it is shown
- Then: on a phone the headline stays readable over the lit building. Rows in the box lift the text onto the lit house, as a status under the box does; then the night comes up behind the headline, as it does for a status today
- Observable: a browser test: with three and with five rows the `h1` has the dark shade behind it that a status gives it today, and in a picture of the page the headline's letters stand against the ground behind them with a contrast of at least 3 to 1, the measure for large text (BH-022). The shade adds no scrolling
- Hero: no
- Status: browser
- Source: Quân's order of 1 January 2027, part 1, item j (D-125; verbatim in `ANSWERS-6.md`)

## BH-366 A panel is short: one number, one picture, one sentence

- Given: the panels of Cost (with the rent check), Night noise, Sun, Way, Safety, Groceries, Kitas and Park, for the three samples, with every fold closed
- When: the panel is shown inside its opened tile
- Then: the short panels stand inside the opened tiles: one number, one picture, one sentence, at most 50 words, the rest folded, nothing lost. The full text of before, its tables, the law and the sources move into closed rows such as "Details and source" (D-042). Every panel opens at its title (D-034), and every fold can be opened by keyboard
- Observable: `cityPanel(flat, id)` in `js/ui/views/city.js` and `rentPanel(state, flat)` in `js/ui/views/rent.js`: the words outside every `details`, counted as `flows/words.mjs` counts, are 50 at most for each panel and each sample; the panel starts with its heading; no `details` has `open`; and every figure, every table row and every source of the panel of before (`flows/fixtures/panels_before.json`) still stands in the HTML. Not looked at by this test: the picture
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-042, D-034; verbatim in `ANSWERS-6.md`); pictures 40 to 44

## BH-367 What each short panel shows

- Given: WS-101 with each of these panels open; a flat without a rent, one whose year built is missing, one whose bedroom side is not known, and a flat in an area below and one about average
- When: the panel is shown with its folds closed
- Then: as D-042 says. Rent check: the verdict, one bar with the range and the asked rent, one sentence, and "I know the year" when the year is missing; its words are those of BH-288. Night noise: the outside figure is the biggest thing, one scale with the bedroom and the street side, a window control (closed, tilted, open) that changes the figure in the room, one Listen button, "traffic only" stays visible, and both figures when the bedroom side is not known. Monthly cost: a donut of rent, service and heating, each with its amount and "from the listing" or "average", "about" while any part is an average, the rent check as one row below, and no donut without a rent. Safety: "More reported crime than average" (never "More crime") above 1.25, "Less reported crime than average" under 0.75 and "Reported crime is about average" between; three bars (all close to home, break-ins, bike theft) with a mark for Berlin, and the note on areas with many visitors. Way to centre: total time and number of changes, then one leg per line, the station names in between folded and reachable by keyboard. Red is only for scam warnings
- Observable: the HTML of each panel outside its `details`. Rent: the words of BH-288, one bar, and the button "I know the year" only on the flat without a year. Night: the figure outside the bedroom in the heading (BH-351), three buttons for the window, one button "Listen" and "traffic only"; two figures on the flat without a known side. Cost: three rows with their amounts and "from the listing" or "average", "About" in the heading while a part is an average, one row for the rent check, and no donut on the flat without a rent. Safety: the sentence of its case, never "More crime", three rows of bars, and the figure of BH-352 at "All, close to home". Way: the total time and the changes in the heading, one line for each leg, and the stations between inside a `details`. Not looked at by this test: the map labels "This flat" and "Alexanderplatz, 13 min" and the colour of the noise columns, which are the 3D's
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-042; verbatim in `ANSWERS-6.md`); pictures 40 to 44

## BH-368 A scam flat in lists, on the map, and its buttons

- Given: WS-102, which has a hard warning sign and names Lindenhof Homes, a company of our list; a flat with a hard warning sign that names no company of the list; All flats with these and other flats
- When: the flat page, All flats and the city map are shown
- Then: as D-043 says. In lists a scam flat is a normal card with the red label "Warning signs of a scam"; on the map it is a white pin with a small red sign. Its main button is "Leave this flat"; "Check the company" stands beside it only when the named company is on our list. The page never suggests writing to that person (D-034). Scam flats are never ranked: such a flat has no rank, is never compared, and is not one of the flats that can go (BH-370). "Leave this flat" does what "Remove this flat" does, with its "Undo" (BH-373); "Check the company" opens the page's own check with the card that asks the company (BH-326)
- Observable: the HTML of `flatView` for WS-102: `#scam-card` (BH-356) is followed by a button "Leave this flat" with `data-action="remove"` and a button "Check the company" with `data-action="offer"`; the flat without a listed company has the first button alone; neither page holds a German message or a text to copy. The view of All flats: the card of WS-102 holds "Warning signs of a scam", no rank and no "Keep"; it is in no row of BH-370 and in no column of BH-372. The pin of `js/ui/views/citymap.js` for WS-102 has the class of the white pin with the red sign
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-043, D-034; verbatim in `ANSWERS-6.md`); pictures 45 and 30

## BH-369 All flats is the city map with every flat

- Given: All flats with the three samples, with two flats in one house, and with none
- When: All flats is shown
- Then: as D-034 and D-044 say. "All flats" shows a map of Berlin with every flat as a pin with its name and rank, and a tap flies down to the flat (BH-374). A scam flat's pin has no rank (BH-368). Flats in one house share one pin ("2 flats") and one card with the shared facts once and then rent, size, floor, sun and noise side for each. All flats has one question box, at the bottom, with the ready questions as chips; the form "One question for all flats" inside the page goes. `js/compare.js` and `js/ui/views/citymap.js` are connected to the page. All flats is always night (BH-088). "Start over" (BH-276) and the line about what the device keeps (BH-061, BH-064) stay at its end
- Observable: the HTML of the view of All flats (`listView` of `js/ui/views/list.js`): it holds the map of `citymap.js` with one pin for each house, each with the flat's name and `data-action="open"`; the pin's `aria-label` holds "rank" and the number that `compare()` gives the flat, and the pin of WS-102 holds "not ranked"; two flats of one house give one pin with "2 flats" and one card that holds the address once and two lines with rent, size and floor; the page holds no `form` for a question besides the bottom box, and the ready questions are buttons beside that box. `js/ui/dom.js` or a view that it loads imports `compare.js` and `citymap.js`
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-034, D-044; verbatim in `ANSWERS-6.md`); pictures 30 and 34

## BH-370 All flats: what can go and why

- Given: more than three flats of the visitor, for which `compare()` of `js/compare.js` says that some can go: one that the owner's agent says is let, one over the visitor's own rent limit, and one that another flat beats on everything that counts; and a flat with a figure missing
- When: All flats is shown, "Keep" is pressed at one row, then the floating button, then "Undo"
- Then: as D-044 says: what can go and why, each with its evidence, "Keep" and "Undo". The page suggests with evidence and the visitor decides. "N of your M flats can go", each row with one reason that can be checked (the owner's agent says it is let, over the visitor's own limit, or another flat is better on everything that counts); a tap shows both flats side by side with what speaks for the one that would go; each row has "Keep". Nothing is set aside until the visitor presses the floating button; then "N set aside" and "Undo", the list stays open, and each flat can be brought back alone. The rules are those of `compare()`, which has its own tests (`tests/compare.test.mjs`): a flat loses only if it loses even in its best case; a missing figure never sets a flat aside ("not enough known"); small differences are "about the same"; equal flats share a rank. A scam flat is never one of the N (BH-368)
- Observable: the HTML of the view of All flats and the page's state: the heading holds the numbers that `compare()` gives; each row holds the flat's name, one reason and a button "Keep"; a row whose reason is another flat opens the two side by side. Before the floating button is pressed no flat is set aside in the state. After it: "N set aside", a button "Undo", and one button for each flat that brings it back alone. After "Keep" the flat is in no row and N is one less. The flat with a missing figure is in no row
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-044; verbatim in `ANSWERS-6.md`); pictures 30 and 31

## BH-371 All flats: one question that can decide

- Given: more than three flats left, with one open question that `compare()` gives as able to remove a flat; and more than three flats with no such question
- When: All flats is shown
- Then: as D-044 says: still more than 3 and one question can remove a flat: that one question with two buttons of equal weight, "Compare now" always there, and with no useful question left, compare. The question is one that `compare()` gives: the page makes up none
- Observable: the HTML of the view of All flats: with such a question it holds the question once, two buttons with the same class, and a button "Compare now"; with none it shows the comparison of BH-372. The page holds no question that `compare()` did not give
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-044; verbatim in `ANSWERS-6.md`); picture 32

## BH-372 All flats: compare up to three

- Given: two and three flats of the visitor; no wish chosen yet, and then a rent limit entered
- When: All flats is shown
- Then: as D-044 says. Up to 3 flats: side by side, only what differs, and "See X first" with one line for and one against. Under the title one line ("Cost, night noise, sun, way. No rent limit. Change") where the visitor picks what matters and may enter a rent limit, which the page passes to `rank()`; the page never says "you picked" before the visitor chose. With 3 flats or fewer an open question is one quiet row
- Observable: the HTML of the view of All flats with three flats: one column for each flat; a row whose values are the same for all three is not there; the heading holds "See" and the name of the flat that `compare()` puts first, with one line "For it" and one "Against it". The line under the title names the four and "No rent limit" and holds the button "Change"; before a choice the page does not hold "you picked". After a limit was entered, `rank()` got it
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-044; verbatim in `ANSWERS-6.md`); pictures 33 and 35

## BH-373 The end of the flat page

- Given: a flat of the visitor and a sample, each open
- When: the end of its page is shown, "Remove this flat" is pressed, and then "Undo"
- Then: as D-045 says: below "Only the owner knows" stand two filled buttons with icons, "Remove this flat" and "Samples". Remove is not red and offers "Undo". "Samples" opens the note about the samples that stands there today
- Observable: the HTML of `flatView`: after `section#owner-knows` come a button with `data-action="remove"` and the words "Remove this flat" and a control "Samples", both with the class of a filled button and each with one icon; the first has no class of a warning. After the press the page offers "Undo", and Undo brings the flat back
- Hero: no
- Status: waiting
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-045, D-047; verbatim in `ANSWERS-6.md`); picture 46

## BH-374 All flats and the flat page in real Chrome

- Given: real Chrome at 390x844 and 1280x800, with nine flats, one of them with a long name and a long address
- When: All flats and a flat page are shown, and a pin is tapped
- Then: as D-034, D-044 and D-045 say. A tap on a pin flies down to the flat. The floating button of BH-370 stands clear of the bottom edge and covers no row's button. There is one way to close (the cross). Long names and addresses wrap with German hyphenation and are never cut. Map labels stay short and never cover each other. No text is under 14 px
- Observable: a browser test: after a tap on a pin the flat page of that flat stands; no text element has a computed size under 14 px; no name or address has a cut (`text-overflow` at work, or a `scrollWidth` above its `clientWidth`); no two map labels overlap; every open panel closes with its cross
- Hero: no
- Status: browser
- Source: Quân's order of 1 January 2027, part 1, item k (D-126; D-034, D-044, D-045; verbatim in `ANSWERS-6.md`); pictures 30 to 35
## BH-375 One date style everywhere: short with the year

- Given: the three samples, each with its flat page, every panel that one of its nine buttons opens, the rent panel, "Really on offer?", every question that can be opened, and All flats
- When: each of them is shown
- Then: every date on the page has one style, short with the year: "31 Dec 2026". A date never stands as a day and a month without the year ("30 Dec"), never with a long month ("31 December 2026") and never in figures ("2026-12-31", "31.12.2026"). This holds for the dates of sources, of answers and replies, of the rent table, of the timetable, of a deadline and of what was kept on the device, and for a date inside a sentence of the page, such as "first used and let after 1 Oct 2014". A date inside the exact words of a listing or of a reply is a quote and stays as it was written. The three days the sun is worked out for, 21 March, 21 June and 21 December, are days of every year and keep their words. A date that is not known says "date not known". This replaces the long style of D-045 ("22 December 2026") and of the design pictures
- Observable: `day(date)` in `sites/flatwing/js/ui/views/html.js` is the one formatter, with its own month names: `day("2026-12-31")` is "31 Dec 2026" and `day("2025-09-01")` is "1 Sep 2025" in every browser. The words of `flatView`, of `flatView` with each panel of the flat and with the rent panel open, of `fitView` for "Really on offer?", of each question opened with `openAsk`, and of `listView`, for WS-101, WS-102 and WS-103: they hold dates of the short style, and none of a long month after a day, of a day and a short month without a year, of a month before the day, or of figures with hyphens, dots or slashes; "21 March", "21 June" and "21 December" without a year are left out of the search. The test is "BH-375 every date on the pages of the three samples is short with the year" in `sites/flatwing/flows/bh_375_dates.test.mjs`
- Hero: no
- Status: waiting
- Source: Quân's answer 4 to pull request 98, 1 January 2027, about 14:50: "One date style everywhere: short with the year, "31 Dec 2026". Never "30 Dec" without a year. Make it a behaviour. This replaces the long style of D-045 and of the pictures." (D-130; verbatim in `ANSWERS-10.md`)

## BH-380 A portal print gives this flat's facts and address

- Given: the invented portal print of `packages/plan-reader/tests/print/` (drawn by `make.mjs`, all invented): one page of 1800 by 7900 pt with about 450 words; menu words, buttons and a user name on top; the title; "Wiener Straße 12, Kreuzberg, 10999 Berlin" in one line; big figures with small labels; values cut into words ("1.000" and "€", "+ 219" and "€", "72 m" and "²") with icon letters of a private-use font between them; pairs in two columns with labels such as "Wohnfläche ca.:", "Nutzfläche ca.:" and "Gesamtmiete:"; the agent's box at the right; chips with questions that hold Kaltmiete and Nebenkosten; the same address again further down; then "Weitere Einheiten" and "Weiteres vom Anbietenden" with other flats, their prices and plans, and the office address "Hauptstraße 12, 14467 Potsdam"
- When: the PDF's words are read
- Then: the split words of one line are joined before they are read. Words above the first fact do not end the reading (the limit of three lines above the first fact goes). Nutzfläche is never the size. "Weitere Einheiten" and "Weiteres vom Anbietenden" end this flat's part, in a PDF and in pasted text: nothing below counts. A chip with a question is no fact. A wrong fact is worse than a missing one
- Observable: `readListing(pages)` of `sites/flatwing/js/listing_pdf.js` on `sites/flatwing/tests/fixtures/print/portal_print.pages.json` gives exactly one suggested address, "Wiener Straße 12, 10999 Berlin", and rent 1000, service 219, warm 1219, heatingIn "inside", size 72, rooms 2, floor 3, floors 4, year 1962, with `both` empty; no value of another flat, not the deposit, not 9 (the Nutzfläche), no street of another flat and not the office. `readInput` of a pasted text stops at both headings. In a browser at 390 px (`flows/print_row_browser.mjs`): the PDF in, the row says "Address and floor plan found", Search, "See this flat", and the flat's page shows "72 m²" and "3rd floor" with the plan kept for the flat
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 1 and CHECK

## BH-381 A long print hands on its floor plan picture, whole

- Given: the same print as a PDF: its floor plan is an embedded picture of 500 by 760 px that covers 5 percent of the page and is shown cut off at 73 percent of its height; photos stand beside it; a portrait of 96 by 96 px and a logo of 200 by 60 px stand in the agent's box; plans of other flats stand below "Weitere Einheiten"
- When: the PDF is read with `onPicture`
- Then: an embedded picture is judged by its own pixels, not by its share of the page, and logos, icons and portraits are left out. The whole embedded picture is handed on, not the part the page shows. Only pictures above the end of this flat's part are handed on. The limits for memory, time and number of pictures stay (BH-300)
- Observable: `readPdf(bytes, { onPicture })` of `packages/plan-reader/pdf/read_pdf.js` on `portal_print.pdf`: exactly one handed picture has the plan's shape (500 to 760), is at least 500 px wide and holds the top wall and the bottom wall; none is square, none has the logo's shape, none is a plan of another flat; at most 16 are handed on; the page's words are read as before
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 2

## BH-382 Coloured plans are read, photos are still refused

- Given: three invented coloured plans (dark grey walls of 3 to 5 px on brown wood floors with plank lines, grey tiles, dark furniture), and two pictures that are no plan
- When: the walls check reads each picture
- Then: the walls are looked for as dark, low-colour, thick lines at double size. A photo is still refused. Rooms are never shown as sure when they are not. If the walls still cannot be read, the page says so and keeps the picture with the flat as a flat picture (BH-383)
- Observable: `readPicture(image, { kind: "scan", size })` of `packages/plan-reader/ui/plan_math.js` gives a flat with 5, 5 and 6 rooms for `plan_colour_1.png`, `plan_colour_2.png` and `plan_colour_3.png`, none of them sure (today all three say "plan"); for `photo_like_1.png` and `photo_like_2.png` it says "plan" (a guard, it holds today)
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 3

## BH-383 Honest words for a file

- Given: a print of a flat in another town; a picture that opened and whose walls were not found; a file with one picture that is no plan for sure; a file with two or more
- When: the file's row is written
- Then: a flat outside Berlin says "This flat is in <town>. I only know Berlin." Whether a postcode is Berlin's is read from the register's own postcodes, not from a range of numbers, and the page never says that no address was read when one was. A picture that opened never says "This file could not be read.": it says what is missing, "I can see the picture, but not its walls." One picture is shown with "Is this the floor plan?", Yes and No; "Which picture is the floor plan?" only for two or more. If Yes and the walls are not readable: "I keep this plan as a picture. I cannot build it in 3D."
- Observable: `readListing` gives `elsewhere: { plz: "14467", town: "Potsdam" }` and no suggested address for "Hauptstraße 12, 14467 Potsdam", and none for the Berlin print with its office in Potsdam; `elsewhere("Dorfstraße 4, 12529 Selchow")` of `js/berlin.js` gives "12529 Selchow"; `readFlatFile` hands `elsewhere` on; `fileRow` with it gives the line "This flat is in Potsdam. I only know Berlin."; a row with `pictures` and a `why` of the walls check holds "I can see the picture, but not its walls."; a row with one picture offers exactly "Yes" and "No"; `pickPlan(state, row, 0)` keeps the picture as `plan` and the line holds the last sentence. Not looked at by this test: the picture on the flat's page
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 4

## BH-384 Search is never silent

- Given: rows in the box of which none can open; and rows of which some can
- When: Search is pressed
- Then: if no row can open, a tap moves to the first row that needs something, puts the cursor in its address box and says "Add a Berlin address here." If some rows can open, they open, and the others keep their reason
- Observable: `search(state)` of `js/ui/rows.js` with a portal link and two files without an address: nothing flies, `focus` is the id of the first file's row, its line holds the sentence, `rowView` of it holds an `<input>` with that row's `data-id`, and the other rows do not hold the sentence. In a browser at 390 px: after the press the focused element is an INPUT inside the first row, in view
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 5

## BH-385 The row on a phone

- Given: the start page at 390 px with a file whose name is only an id, a file with a very long name, a row that asks "None of these" and a row that asks Yes or No
- When: the rows are drawn
- Then: a file name that is only an id is shown as "Picture" or "PDF". Long names end with dots. "None of these" and Yes/No are normal buttons of 44 px height, not a stretched oval. The remove button stands at the top right of its row
- Observable: `rowView` of a file named by a UUID, a hex run or digits starts with "Picture" or "PDF" and does not hold the id; a name with words stays. In a browser at 390 px: the name's element is cut with `text-overflow: ellipsis` on one line, the buttons are 43.5 to 46 px high with a corner of at most 14 px (today "None of these" is 112 px high), and the remove button stands within 10 px of the top right corner of its row
- Hero: no
- Status: waiting
- Source: Quân's addition of 1 January 2027, about 12:20 (`ANSWERS-7.md`), section 6

## BH-386 The portal's normal address is read

- Given: "Oranienstraße 25, Kreuzberg, 10999 Berlin": street, number, an optional letter with or without a space ("9 A"), a district, postcode, Berlin; with every name in `DISTRICTS`; and two pairs in two columns of one printed line, "Etage: 3 von 4" and "Zimmer: 2"
- When: the line is read as pasted text and from a PDF
- Then: the address is read with the district between number and postcode. The pasted-text reader is used for PDFs where it can be, and gets one pair per line: "Etage: 3 von 4 Zimmer: 2" is never 4 rooms
- Observable: `readInput("Wiener Straße 12, <district>, 10999 Berlin").place.address` is the house for every district name, alone and as the address line of a listing (today none is read); "Gartenstraße 9 A, Mitte, 10115 Berlin" and "9A" give number 9 with suffix "A", and `readListing` suggests "Gartenstraße 9A, 10115 Berlin" for both; `readInput("Etage: 3 von 4 Zimmer: 2")` gives floor 3, floors 4, rooms 2; the `text` of `readFlatFile` for the portal print holds no line with two labels
- Hero: no
- Status: waiting
- Source: Quân's addition 2 of 1 January 2027, about 12:35 (`ANSWERS-8.md`), part B

## BH-387 A house the city does not know yet

- Given: the invented loft "Gartenstraße 9 A, 10115 Berlin" with "Baujahr: 2027" (kind 2 of the new houses: ready 2025 or later, or not in the register): the city's register has number 9 and no 9 A
- When: the register has answered
- Then: the page says "The city does not have number 9 A yet. The listing says built 2027." and never, below it, "I could not find the address in this listing". The flat opens with the facts of the listing. One button is offered: "Use number 9 next door for the street". Then way, groceries, kitas, park and safety come from there, and each says "from number 9 next door". Never from the neighbour: the 3D house as if it were this one, the number of floors, the floor warning, sun, rent, and the noise at this flat's walls. The place is shown on the map with "new house, not in the city's model yet". Its own rooms are still shown in 3D from the plan, without a house around them. A missing house in the register is never a red sign for a new building
- Observable: `nextDoor(text, get)` of `js/berlin.js` gives the register's house of the same street and number without the letter, else null; `found(state, id, [], { nextDoor })` of `js/ui/store.js` keeps and opens the flat; the flat's page holds the first sentence, not the false one and not "The city's register does not know this address", and one button with those words; `useNextDoor(state, id)` sets `flat.nextDoor`, leaves `flat.address` unset, takes the button away, and the page holds "from number 9 next door" and the map's words; no rent figure. Not looked at by this test: each of the five panels by itself, and the rooms in 3D without a house
- Hero: no
- Status: waiting
- Source: Quân's addition 2 of 1 January 2027, about 12:35 (`ANSWERS-8.md`), part C; Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part G, kind 2

## BH-388 A loft is a floor plan too

- Given: three invented black and white loft plans: one large room around a core of bathroom and WC that one wall holds (main / floor 0.36, the limit is 0.40), an L shape, and a ring around a core that stands free; each with a scale bar "0 1 2 3 4 5m" of thin black and white blocks
- When: the walls check reads each plan
- Then: a loft passes the walls check: not only by a lower number, every photo test stays green. The scale bar is read, or the size from the listing is used. Bathroom and WC that cannot be split are shown as not sure
- Observable: `readPicture` gives a flat of 3 rooms for `loft_plan.png` (today "plan") and for `loft_L.png` (a guard), and at least 2 rooms for `loft_ring.png` (today one room: the core is lost); `toFlat` gives `scale: "bar"` with the drawn pixels per metre for all three (today the bar of 3 px is not found); `readSheet` of the loft names one room "Bad" and one "WC", or one room with both names that is not sure
- Hero: no
- Status: waiting
- Source: Quân's addition 2 of 1 January 2027, about 12:35 (`ANSWERS-8.md`), part D

## BH-389 Several files of one flat are one flat

- Given: a print ("Gartenstraße 9 A"), a landlord's fact sheet ("Gartenstraße 9-10", "Gesamt: 119,85m2", "4.OG", "1-Zimmer-Wohnung", its plan drawn as lines) and a plan picture without an address, dropped together
- When: the rows are written
- Then: same street and the same or an overlapping number: the page asks once "Are these the same flat?" Yes / No. A plan picture without an address, when there is one flat: "Is this the plan of <address>?" Yes / No. Two sizes in two files of one flat are both shown with their file and never called a mistake: the balcony may be counted differently. A fact sheet whose plan is drawn as lines stays as decided (D-088), and its address and printed size are still read
- Observable: `readListing` of `loft_factsheet.pages.json` suggests Gartenstraße 9 with range "-10" and gives size 119.85, floor 4, rooms 1; two file rows of that street ask the first sentence once with Yes and No, and `sameFlat(state, rowId, true)` of `js/ui/rows.js` leaves one row that holds both sizes with both file names and the facts of both; No leaves two rows and is not asked again; another number of the street is not asked; a picture row beside one flat asks the second sentence, and Yes gives one row with that address and that plan; beside two flats nothing is asked
- Hero: no
- Status: waiting
- Source: Quân's addition 2 of 1 January 2027, about 12:35 (`ANSWERS-8.md`), part E

## BH-390 A new house in the register works as any house

- Given: kind 1 of the new houses: an invented flat, "Baujahr: 2019", whose house the city's register has; the city's ages of the block are as of 31 December 2015, its noise map is of 2022
- When: the flat's page is drawn
- Then: everything works as for any house. Old city data says its date. "No figure" is never a warning and never part of the headline
- Observable: the flat's page with the rent panel open holds "31 Dec 2015" (today the date of the block's ages is not said for a house of 2019); the headline never holds "No figure", and no warning element does (a guard, it holds today). Not looked at by this test: the date of the noise map
- Hero: no
- Status: waiting
- Source: Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part G, kind 1

## BH-391 A project with a street and no house number

- Given: kind 3 of the new houses: an invented listing with "Quartiersweg, 10829 Berlin", no house number, "Neubau, Fertigstellung 2031"
- When: the listing is added
- Then: the flat opens at street level and says "This project has no house number yet". Only what is true for the street is shown
- Observable: `addText` opens the flat; its page holds the sentence and the street's name, and neither "I could not find the address in this listing" nor the old sentence about the house that cannot be shown; `checkFlat` is not "hard". Not looked at by this test: which figures count as true for the street
- Hero: no
- Status: waiting
- Source: Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part G, kind 3

## BH-392 Not ready yet

- Given: listings with "Bezugsfrei ab", "Fertigstellung", "Erstbezug" or "Neubau" and a date; a date in the future and one that has passed; a listing with an old year whose house number the register lacks
- When: the listing is read and the flat's page is drawn
- Then: if the date is in the future and the house is not finished, the page says "Not ready yet: <date>", with the date short and with its year ("1 Sep 2031"). For a finished house a free day ("Bezugsfrei", "Verfügbar ab", "frei ab", "available from") reads "Free from <date>", and a date of "Fertigstellung" or "Erstbezug" alone gives no line. It is never a scam sign by itself. "Only the owner knows" gets one question for a house that is not finished: "Will the house be ready on that date?" If the listing gives an old year and the register has no such number, the page says so as a question, not as a verdict
- Observable: `readInput(text).flat.ready` and `readListing(pages).flat.ready` give "2027-03-01" for "Bezugsfrei ab: 01.03.2027", "2027" for "Fertigstellung: 2027", "2027-10" for "Erstbezug: Oktober 2027", and nothing for "sofort" or "Erstbezug nach Sanierung"; the page of the loft and of the project holds "Not ready yet: 1 Sep 2031" and "Not ready yet: 1 Oct 2031", a passed date gives no such line, and `checkFlat` is not "hard" and names no sign for the date; `offeredQuestions({ text })` of `js/tasks/questions.js` holds the question once, with the listing's words in its why line, and not for a passed date; the page of "Baujahr: 1962" at a number the register lacks holds a sentence about "9 A" that ends in a question mark and not "Check the street and the number."
- Hero: no
- Status: waiting
- Source: Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part G, the lines under the three kinds
- Changed: 2 January 2027, part A, was: every date in the future said "Not ready yet: <date>" and asked the ready question

## BH-393 One more address form: (Ortsteil) and (Bezirk)

- Given: "Street 2, Mitte (Ortsteil), 10179 Berlin", and the same with "(Bezirk)", with every district name
- When: the line is read as pasted text and from a PDF
- Then: "(Ortsteil)" and "(Bezirk)" are accepted after every district name
- Observable: `readInput("Wiener Straße 12, <district> (Ortsteil), 10999 Berlin").place.address` is the house for every name in `DISTRICTS`, with both words, alone and in a listing; `readListing` suggests "Wiener Straße 2, 10999 Berlin" for the line in a PDF
- Hero: no
- Status: waiting
- Source: Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part H

## BH-394 The sales sheet as floor plan

- Given: an invented sales sheet of a new building, one picture of 590 by 830 px on a light grey ground: a logo on top, the plan in the middle, a small house plan with this flat marked at the side, a north arrow, a scale bar "m 0 1 2 3 4 5", the numbers 1 to 6 in the rooms, below a table with number, German and English room name and area, then "3. OG | 2 Zimmer | 52,62 m² | Balkon"
- When: the sheet is read
- Then: the sheet is read as a plan (today `readSheet` gives nothing). The table is read. The names are put on the rooms through the numbers; kitchen and hallway without a wall between them are one room with two names. The balcony counts half and stands outside the walls: it is taken off the total before the size sets the scale. The printed areas are the witness: a room agrees or is shown as not sure, and a measured room is never replaced silently. The floor ("3. OG") comes from the sheet when the listing has none, and says where it is from. The small house plan is not a second level and not a second flat
- Observable: `readSheet(image, { ocr })` of `packages/plan-reader/sheet/read_sheet.js` on `sales_sheet.png`, with the drawn words as the OCR's stand-in: `no` is null; four rooms named "Wohnen", "Schlafen", "Küche" with "Flur", and "Bad", none named "Balkon"; the rooms make 50.22 m² to 1 m² (52.62 less the balcony's 2.40); each room is within 0.5 m² of its printed area or not sure; the facts are floor 3, rooms 2, size 52.62. Not looked at by this test: the real OCR at three times the size, and the words on the page that say the floor is from the sheet
- Hero: no
- Status: waiting
- Source: Quân's addition 3 of 1 January 2027, about 12:55 (`ANSWERS-9.md`), part I
