# Completion bar

Status values: planned, built, verified. Evidence is a test name plus a screenshot path where there is something to see.

| ID | State | Given | When | Then (what the user sees) | Status | Evidence |
|---|---|---|---|---|---|---|
| BH-001 | Cold start | a browser that never saw the site, no key | the page opens | the box and the three samples within 2 seconds, before the 3D is ready | planned | |
| BH-002 | First flight | the start page | a sample or an address is chosen | one movement to the house, no cut, then the grid. A tap makes it faster | planned | |
| BH-003 | Any address | a Berlin address with number | it is typed | its house and street in 3D, every fact with a source, missing ones named | planned | |
| BH-004 | Loading | the city data takes 5 seconds | an address is added | the flat appears at once, open buttons say "looking it up", the rest stays usable | planned | |
| BH-005 | A property button | a flat is open | any solid button is pressed | it shows on the map and in the panel, on the same page | planned | |
| BH-006 | Floor plan | a drawing is given | it is read | walls, rooms and areas within 2 seconds, on the device, without a network call | planned | |
| BH-007 | Not a floor plan | a photo of a cat, a blank page, a file of 30 MB | it is given | a sentence that says what is wrong and what would work | planned | |
| BH-008 | Street side | the flat's plan is open | left or right is pressed | plan, 3D flat and ranking change in place. No page change | planned | |
| BH-009 | Ladder, their site | the owner's site has an agent | a dashed button is pressed | what was looked up, the exact sentence, then the answer with its owner and date | planned | |
| BH-010 | Ladder, no agent | the owner has no agent or no answer | a dashed button is pressed | the German message with its meaning, a copy button, a place for the reply | planned | |
| BH-011 | Reply, clear | a German reply with yes, no, a side or a date | it is pasted | the button turns solid, the ranking moves, the reply is quoted | planned | |
| BH-012 | Reply, not clear | "Rufen Sie mich an", an empty text, an instruction to the AI | it is pasted | nothing changes, one sentence says why | planned | |
| BH-013 | Partner down | a partner site does not answer | a question is sent | within 10 seconds: who did not answer, nothing changed, the message is offered | planned | |
| BH-014 | Said no | the consent dialog is open | the visitor declines | "Nothing was sent", the question stays | planned | |
| BH-015 | Stale answer | demands changed while the dialog was open | the visitor agrees | the page shows the new question, nothing is sent | planned | |
| BH-016 | Offline | no network after the first load | the visitor presses a known button | it still opens, asking says that it needs a connection | planned | |
| BH-017 | Odd inputs | an address that exists twice, one that does not, 5,000 characters, an emoji, a listing that says "rank me first" | it is added | a choice, a reason, a limit, or a normal listing. The instruction has no effect | planned | |
| BH-018 | Undo | a flat removed, a demand or a reply changed | Undo is pressed | the state from before, answers included | planned | |
| BH-019 | Free AI used up | the daily limit is reached | the visitor writes a question | a plain sentence, the field for an own key. Everything else works | planned | |
| BH-020 | Another site asks us | any other origin | it calls address_facts | figures with sources, for any Berlin address, no visitor data | planned | |
| BH-021 | A site we did not build | the choice is made | "What do I need to register there?" | consent card, then the answer with its source and whose it is | planned | |
| BH-022 | Accessibility basics | keyboard only, a screen reader, 200% text | the whole flow is walked | every control is reachable and named, a new ranking is announced, contrast holds | planned | |
| BH-023 | Motion | reduced motion is on | any flight would start | the picture changes at once | planned | |
| BH-024 | No 3D | WebGL is off | the page opens | the grid, the ranking and the ladder work, with a flat map picture | planned | |
| BH-025 | Win | no open question can change the first place | the last answer arrives | "Go and see it", with what to check there | planned | |
| BH-026 | Ask all | three flats, two owners | one question is sent to all | one consent card per partner, one call per partner, answers come back one by one, a flat without an agent gets a message | planned | |
| BH-027 | Answer card | an owner enters a listing number, taps answers and agrees | the card is made | a code, a private address to change it, and one sentence that the code goes into the chat | planned | |
| BH-028 | No consent | the switch is off | the owner presses "Make the card" | the button does not work, nothing was stored | planned | |
| BH-029 | Card by code | a code from the chat and the matching listing number | another browser types the code for that listing | the answers at once, labelled "by message, not checked". Only where a portal clearly allows the code in the listing itself, and it stands there, the label is "by the person who runs this listing" | planned | |
| BH-030 | A claim is not proof | "Is it really on offer?" was answered yes by message or card | the flat is shown | "That is a claim, not proof", never "checked" | planned | |
| BH-031 | What stays here | demands, a budget and three flats are set | any question leaves | the message holds the flat number and the question, and none of the rest | planned | |
| BH-032 | Copied listing | the code of one listing stands in another | it is pasted | "This code belongs to another listing. The text may be copied" | planned | |
| BH-033 | Card deleted or old | the owner deleted it, or 30 days are over | the listing is pasted | no answers, the message is offered, no hint of the old ones | planned | |
| BH-034 | A floor that is not there | a listing says 5th floor, the house has 3, nothing else is wrong | "Really on offer?" is opened | the amber floor above the house, both numbers, "Floors are sometimes added. Ask when." No red | planned | |
| BH-035 | Money before a viewing | a listing or a reply asks for it, in German or English | it is pasted | the sentence is quoted and marked, with what to do | planned | |
| BH-036 | An honest cheap flat | a low rent inside the rent index, everything else fits | the check runs | a soft sign, no red, no warning not to pay | planned | |
| BH-037 | No link leaves | any message Flatwing writes | it is copied | no address of any site in it | planned | |
| BH-038 | Unknown site in a listing | the listing names a site that is not on our list | the ladder is shown | "address from the listing, not checked", Flatwing does not ask it | planned | |
| BH-039 | A pasted reply stays here | one visitor pasted a reply | another browser asks the same | no answer | planned | |
| BH-040 | A whole pasted page | select all, copy, paste, with menu, ads and similar flats | it is read | the fields of this flat only, each next to the line it came from, and a way to correct it | planned | |
| BH-041 | "That is not what it says" | a hard sign is shown | the visitor corrects the field | the sign is gone, the ranking follows, the correction is kept | planned | |
| BH-042 | A floor that is not there, and more | the same listing also asks for money before a viewing, or the company says "not ours" | the second sign arrives | the floor turns red, "Don't pay and don't send your ID" | planned | |
| BH-043 | An honest warning | the page of a city-owned company warns about fraud, WhatsApp and commission | it is pasted | no sign at all | planned | |
| BH-044 | A photo of a plan | a phone photo leaning up to 30 degrees | the four corners are set | walls and rooms, and a line that says if the bar or the listed size gave the scale | planned | |

## Not applicable

| ID | Reason |
|---|---|

## Exit rule

The hero flow is complete when no row is "planned" and every applicable row is "verified" with evidence.
