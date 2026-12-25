# What a question costs the free model

Measured on 2026-12-25 at commit 84d2d62 with `node sites/flatwing/scripts/measure_calls.mjs --write`, which writes this file.

**These are reserved neurons, worked out from the size of each request.** The relay reserves the worst case of a call before it makes it, and afterwards counts what the call really used. No real model was asked for this table: the page's own code ran with a scripted model, the order of its calls is assumed, and so are answers of 500 characters. In the one real measurement, on 24 December 2026, the billed neurons were about 46 a call (18 calls, 837 neurons). A first request had 9,798 characters then and has 6,490 now, so a call should cost less today. That has not been measured.

## Each flow

| Flow | Request | Guide, characters | Tools | Earlier messages | Question and tool results | In all | Neurons reserved | In all, before | Reserved, before |
|---|---|---|---|---|---|---|---|---|---|
| One question about a flat, the first of a visit | 1 of 2 | 2,601 | 3,724 | 0 | 76 | **6,490** | 84 | 7,478 | 93 |
|  | 2 of 2 | 2,601 | 3,724 | 0 | 3,317 | **9,731** | 114 | 10,719 | 123 |
| | together | | | | | **16,221** | **198** | 18,197 | 216 |
| The fifth question in a row | 1 of 2 | 2,601 | 3,724 | 1,828 | 76 | **8,317** | 101 | 9,914 | 115 |
|  | 2 of 2 | 2,601 | 3,724 | 1,828 | 3,317 | **11,558** | 130 | 13,155 | 145 |
| | together | | | | | **19,875** | **231** | 23,069 | 260 |
| A question to a company in words only the model understands, with the card and "Send it" | 1 of 3 | 2,601 | 3,724 | 0 | 108 | **6,522** | 84 | 7,510 | 93 |
|  | 2 of 3 | 2,601 | 3,724 | 0 | 3,349 | **9,763** | 114 | 10,751 | 123 |
|  | 3 of 3 | 2,601 | 3,724 | 0 | 4,245 | **10,659** | 122 | 11,647 | 131 |
| | together | | | | | **26,944** | **320** | 29,908 | 347 |
| A question to a company from its button, or in words the page knows, with the card and "Send it" | none | 0 | 0 | 0 | 0 | **0** | 0 | 0 | 0 |
| A question the page's own code answers | none | 0 | 0 | 0 | 0 | **0** | 0 | | |
| One rent check with a missing year | not built yet | | | | | | | | |

"Before" is commit 9d9f5f7. The page's own code answers, for example: "Ask its company whether my cat is allowed", "Which flat is first?", "Show the ranking", "Why is Kreuzberg first?", "A short commute does not matter to me", "Does the Karlshorst listing fit its house?".

## The target: three visitors a day, each with the official check once and 25 questions

Every question is counted as 2 calls, as in the table, and as one that needs the model. The official check makes one real model request, and tries up to twice more only when it gets no answer. A question that makes the assistant ask a company or check a listing takes 3 calls.

| | Calls | Neurons at 46 a call | Today's limit | Fits |
|---|---|---|---|---|
| One visitor, one connection | 51 | 2,430 | 60 calls, 900 neurons | **no** |
| All three | 153 | 7,122 | 240 calls, 9,000 neurons | yes |

**The free amount of the day is enough for the target, but the share of one connection is not.** At 46 neurons a call, one connection can ask 8 questions a day and all visitors together 96. Three visitors behind one connection, such as one home or one office, share its 900 neurons.

The neurons include the whole reservation of the last call (130), because a call is refused when its reservation does not fit. If each of the 25 questions took 3 calls, one visitor would need 76 calls, more than the 60 a connection may make, and three visitors 10,488 neurons, more than the day has.

## The options. The relay's limits are not changed: this is the builder's decision

| Option | Questions for one connection a day | Three visitors with the check and 25 questions each | The price |
|---|---|---|---|
| A. Leave 900 neurons for each connection | 8 | no | none: ten connections can use their whole share |
| B. Raise it to 2,500 | 26 | yes, with 2 calls a question | 3 connections can use their whole share, and one more a part. After that the free day is over for everybody |
| C. Only what the page saves now, at 900 | about 12, an estimate | no: one visitor needs about 1,680 | none |

Option C assumes that the billed neurons fall as the first request did, from 46 to about 31 a call. One real question on the deployed page, read from the relay's count, would replace this estimate. Questions the page's own code answers come on top in every option: they cost nothing.

## What is stored, and what is not

- **Stored, public facts only:** the outlines and heights of the houses around a looked-up address, in the visitor's browser for 30 days (`js/world/kept.js`). "Start over" and "Forget everything on this device" delete them.
- **Stored for the tab, one date:** the day on which the relay said that its free amount is used up, so that no more questions are sent to it that day.
- **Stored for the visitor, on his device only:** his own flats with their figures and answers, his wishes, and the questions that are still open (`js/keep.js`). For the tab, or until he forgets them once he said yes. Coming back, asking again and reading old figures again call no model.
- **Not stored:** no answer of a model, and nothing the visitor typed to it. The same question asked twice is two questions.
- **At the relay:** counts per day only, no text.
