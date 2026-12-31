# Behaviors

This file lists one behavior per state of the hero flow, copied from the completion bar (`.product-studio/ideation/completion-bar.md`).

## Rules

- A test names the `BH-###` it proves: `// BH-012` on the line above it, or `BH012` in its name. A change to a tagged test, or to this file, is a spine change: a person rules on it.
- A behavior is retired, never deleted.
- Completion means every state of the hero flow, not more features.

## BH-001 Cold start

- Given: a browser that never saw the site, no key
- When: the page opens
- Then: the box and the three samples within 2 seconds, before the 3D is ready
- Observable: the box and the three samples within 2 seconds, before the 3D is ready
- Hero: yes
- Status: planned
- Source: completion bar

## BH-002 First flight

- Given: the start page
- When: a sample or an address is chosen
- Then: one movement to the house of about 3 s on the path of the old first flight, no cut and no cross-fade, then the flat page with its row of questions on Cost. A tap makes it faster. With reduced motion the picture changes at once, and a slow device fades out and in (BH-098). The address parameter of BH-095 does not change this flight (D-078, D-120). A flat whose house is not in the picture yet (a typed address, a listing that was added) shows on the city map while its house is found and built; then the camera flies down to the house in about 3 s too.
- Observable: one movement to the house of about 3 s on the path of the old first flight, no cut and no cross-fade, then the flat page with its row of questions on Cost. A tap makes it faster. With reduced motion the picture changes at once, and a slow device fades out and in (BH-098). The address parameter of BH-095 does not change this flight (D-078, D-120). A flat whose house is not in the picture yet (a typed address, a listing that was added) shows on the city map while its house is found and built; then the camera flies down to the house in about 3 s too.
- Hero: yes
- Status: planned
- Source: completion bar; orders of 31 December 2026 on the flight (D-078, D-120)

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
- When: an address is added
- Then: a pasted listing opens its flat at once, open buttons say "looking it up", the rest stays usable; a bare address or a map pin stays on the start with "Looking it up" until the city's register has answered, and the flat opens only when there is one (D-012)
- Observable: a pasted listing opens its flat at once, open buttons say "looking it up", the rest stays usable; a bare address or a map pin stays on the start with "Looking it up" until the city's register has answered, and the flat opens only when there is one (D-012)
- Hero: no
- Status: planned
- Source: completion bar

## BH-005 A property button

- Given: a flat is open
- When: any solid button is pressed
- Then: it shows on the map and in the panel, on the same page
- Observable: it shows on the map and in the panel, on the same page
- Hero: yes
- Status: planned
- Source: completion bar

## BH-006 Floor plan

- Given: a drawing is given
- When: it is read
- Then: walls, rooms and areas of a clean plan picture within 2 seconds (a full sheet, which the finder reads more than once, may take longer; the page reads it off the main thread with a visible state), on the device; the picture is sent nowhere and no other host is asked; the files that read the printed words come from our own site, loaded only once a file is chosen, and without them the walls and rooms are still read
- Observable: walls, rooms and areas of a clean plan picture within 2 seconds (a full sheet, which the finder reads more than once, may take longer; the page reads it off the main thread with a visible state), on the device; the picture is sent nowhere and no other host is asked; the files that read the printed words come from our own site, loaded only once a file is chosen, and without them the walls and rooms are still read
- Hero: no
- Status: planned
- Source: completion bar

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
- When: a dashed button is pressed
- Then: what was looked up, the exact sentence, then the answer with its owner and date
- Observable: what was looked up, the exact sentence, then the answer with its owner and date
- Hero: yes
- Status: planned
- Source: completion bar

## BH-010 Ladder, no agent

- Given: the owner has no agent or no answer
- When: a dashed button is pressed
- Then: the German message with its meaning, a copy button, a place for the reply
- Observable: the German message with its meaning, a copy button, a place for the reply
- Hero: yes
- Status: planned
- Source: completion bar

## BH-011 Reply, clear

- Given: a German reply with yes, no, a side or a date
- When: it is pasted
- Then: the button turns solid, the ranking moves, the reply is quoted
- Observable: the button turns solid, the ranking moves, the reply is quoted
- Hero: yes
- Status: planned
- Source: completion bar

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
- Then: a fixed question by its shared read: within 10 seconds, who did not answer, nothing changed, the message is offered. A free question to a partner's network: the turn ends after one time limit with what the page knows, and one plain line names who did not answer
- Observable: a fixed question by its shared read: within 10 seconds, who did not answer, nothing changed, the message is offered. A free question to a partner's network: the turn ends after one time limit with what the page knows, and one plain line names who did not answer
- Hero: no
- Status: planned
- Source: completion bar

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

- Given: the choice is made
- When: "What do I need to register there?"
- Then: consent card, then the answer with its source and whose it is
- Observable: consent card, then the answer with its source and whose it is
- Hero: no
- Status: planned
- Source: completion bar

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
- Then: "Go and see it", with what to check there
- Observable: "Go and see it", with what to check there
- Hero: yes
- Status: planned
- Source: completion bar

## BH-026 Ask all

- Given: three flats, two owners
- When: one question is sent to all
- Then: one consent card per partner, one call per partner, answers come back one by one, a flat without an agent gets a message. Asked by the assistant, only the flats that do not know the fact are on the card and asked, and the one card of the question names every company
- Observable: one consent card per partner, one call per partner, answers come back one by one, a flat without an agent gets a message. Asked by the assistant, only the flats that do not know the fact are on the card and asked, and the one card of the question names every company
- Hero: yes
- Status: planned
- Source: completion bar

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
- Then: "This code belongs to another listing. The text may be copied"
- Observable: "This code belongs to another listing. The text may be copied"
- Hero: no
- Status: planned
- Source: completion bar

## BH-033 Card deleted or old

- Given: the owner deleted it, or 30 days are over
- When: the listing is pasted
- Then: no answers, the message is offered, no hint of the old ones
- Observable: no answers, the message is offered, no hint of the old ones
- Hero: no
- Status: planned
- Source: completion bar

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
- Status: planned
- Source: completion bar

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
- Then: the range of its rows, the distance to it and the figure 10 percent above, each with rows, page, source and date, and never a verdict. For a year built of 2014 or later (listed, said by a person or the city's), also a listed one beside older block data, the answer itself says that the 10 percent rule probably does not apply (§ 556f BGB), because the page does not know the date of the first letting
- Observable: the range of its rows, the distance to it and the figure 10 percent above, each with rows, page, source and date, and never a verdict. From 2014 on, "probably does not apply" with § 556f BGB and that reason stands in the answer, not only in a folded row, also where the table gives no range; before 2014 nothing changes
- Hero: no
- Status: planned
- Source: docs/agent/CONTRACTS.md, "Rent check"

## BH-058 Rent check, something is not known

- Given: an answer is missing, or the table is not for this flat
- When: the rent is checked
- Then: the widest range over all rows that could apply and what would narrow it, or a plain reason and no range; nothing is guessed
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
- Then: it asks once. Without a yes the flats go when the tab is closed, with it they stay in this browser
- Observable: it asks once. Without a yes the flats go when the tab is closed, with it they stay in this browser
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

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
- When: "Forget everything on this device" is pressed and confirmed
- Then: nothing this site wrote is left, the kept houses too, and the start screen says so
- Observable: nothing this site wrote is left, the kept houses too, and the start screen says so
- Hero: no
- Status: planned
- Source: the builder's words of 25 December 2026, "Remember and continue"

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
- Then: a warning about paying or sending an ID stands above everything; where the page answers the question with its own fact line that line comes first, else the first sentence is the direct answer; then at most three reasons with figures, the page's own lines where it knows the fact; then one next step; no line of the page is said twice, the first letter is upper case; a sentence of the model that holds a number (thousands marks taken out, a decimal comma read as a point), whatever stands around it, or a name of a place, stop, shop or street from the page's data, that a line of the page holds is not shown, and where nothing of its words is left the page's lines stand alone; a model text with a tool or agent name (compared without backslashes) followed in the same line by an opening bracket or an argument word, or in another form of a call (braces, a tag, a code fence, "=" or a method), is not shown at all, and where nothing else is left the page says that the assistant gave no answer of its own; the guide adds no warning about paying by itself; on a question about the flat as a whole, a night figure nobody asked for is one sentence; in the list of figures the open flat comes first; where a tool that would write a message, set a pin or add a listing failed, the page says that it was not done; no tool, layer or web address and no "the tile says", while the panel and the figures card keep the full source
- Observable: a warning about paying or sending an ID stands above everything; where the page answers the question with its own fact line that line comes first, else the first sentence is the direct answer; then at most three reasons with figures, the page's own lines where it knows the fact; then one next step; no line of the page is said twice, the first letter is upper case; a sentence of the model that holds a number (thousands marks taken out, a decimal comma read as a point), whatever stands around it, or a name of a place, stop, shop or street from the page's data, that a line of the page holds is not shown, and where nothing of its words is left the page's lines stand alone; a model text with a tool or agent name (compared without backslashes) followed in the same line by an opening bracket or an argument word, or in another form of a call (braces, a tag, a code fence, "=" or a method), is not shown at all, and where nothing else is left the page says that the assistant gave no answer of its own; the guide adds no warning about paying by itself; on a question about the flat as a whole, a night figure nobody asked for is one sentence; in the list of figures the open flat comes first; where a tool that would write a message, set a pin or add a listing failed, the page says that it was not done; no tool, layer or web address and no "the tile says", while the panel and the figures card keep the full source
- Hero: no
- Status: planned
- Source: order of 27 December 2026, item A3 (D-030, D-037)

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

## BH-084 The row of questions

- Given: a flat is open
- When: its page is looked at
- Then: one row of nine buttons stands where the grid was: Cost, Night noise, Sun, Rooms, Way, Safety, Groceries, Kitas, Park, 8 px apart. It scrolls under the edges of the sheet and fades at an edge only while more is hidden there; the open one is black
- Observable: one row of nine buttons stands where the grid was: Cost, Night noise, Sun, Rooms, Way, Safety, Groceries, Kitas, Park, 8 px apart. It scrolls under the edges of the sheet and fades at an edge only while more is hidden there; the open one is black
- Hero: no
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040) and the lead's ruling on the row

## BH-089 The same question, still open

- Given: no question is open yet, or one is
- When: a flat is opened, another flat, a new one, or one after All flats
- Then: the first flat opens on Cost, with the rent check as a row in it; an open question stays open at every flat after it; a scam warning is still seen first; a question the visitor closed is not open, and an owner's panel in between changes nothing; a headline that warns or says what to do is never hidden, only a plain summary of good facts on a screen under 600 px high
- Observable: the first flat opens on Cost, with the rent check as a row in it; an open question stays open at every flat after it; a scam warning is still seen first; a question the visitor closed is not open, and an owner's panel in between changes nothing; a headline that warns or says what to do is never hidden, only a plain summary of good facts on a screen under 600 px high
- Hero: no
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040) and the lead's ruling

## BH-086 The capsule

- Given: a phone held upright, a flat open
- When: the sheet is drawn down by drag, or with the arrow key
- Then: a floating capsule 72 px high shows the answer of the open question: a small picture, one big line, one small line. The round ask button of 72 px stands beside it, clear of the bottom edge and the safe area. The sheet is never closed
- Observable: a floating capsule 72 px high shows the answer of the open question: a small picture, one big line, one small line. The round ask button of 72 px stands beside it, clear of the bottom edge and the safe area. The sheet is never closed
- Hero: yes
- Status: planned
- Source: the builder's order of 27 December 2026 (D-040)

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
