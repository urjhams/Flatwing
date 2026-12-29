# What a question costs the free model

Measured on 2026-12-28 at commit abdbdcf with `node sites/flatwing/scripts/measure_calls.mjs --write`, which writes this file.

**These are reserved neurons, worked out from the size of each request.** The relay reserves the worst case of a call before it makes it, and afterwards counts what the call really used. No real model was asked for this table: the page's own code ran with a scripted model, the order of its calls is assumed, and so are answers of 500 characters. In the one real measurement, on 24 December 2026, the billed neurons were about 46 a call (18 calls, 837 neurons). A first request had 9,798 characters then and has 6,490 now, so a call should cost less today. That has not been measured.

## Each flow

| Flow | Request | Guide, characters | Tools | Earlier messages | Question and tool results | In all | Neurons reserved | In all, before | Reserved, before |
|---|---|---|---|---|---|---|---|---|---|
| One question about a flat, the first of a visit | 1 of 2 | 2,486 | 3,683 | 0 | 233 | **6,490** | 84 | 7,478 | 93 |
|  | 2 of 2 | 2,486 | 3,683 | 0 | 3,120 | **9,377** | 110 | 10,719 | 123 |
| | together | | | | | **15,867** | **194** | 18,197 | 216 |
| The fifth question in a row | 1 of 2 | 2,486 | 3,683 | 1,828 | 233 | **8,317** | 101 | 9,914 | 115 |
|  | 2 of 2 | 2,486 | 3,683 | 1,828 | 3,120 | **11,204** | 127 | 13,155 | 145 |
| | together | | | | | **19,521** | **228** | 23,069 | 260 |
| A question to a company in words only the model understands, with the card and "Send it" | 1 of 3 | 2,486 | 3,683 | 0 | 265 | **6,522** | 84 | 7,510 | 93 |
|  | 2 of 3 | 2,486 | 3,683 | 0 | 3,152 | **9,409** | 111 | 10,751 | 123 |
|  | 3 of 3 | 2,486 | 3,683 | 0 | 4,048 | **10,305** | 119 | 11,647 | 131 |
| | together | | | | | **26,236** | **314** | 29,908 | 347 |
| One rent check with a missing year, in words only the model understands, with the card and "Send it" | 1 of 6 | 2,486 | 3,683 | 0 | 576 | **6,833** | 87 |  |  |
|  | 2 of 6 | 2,486 | 3,683 | 0 | 3,463 | **9,720** | 114 |  |  |
|  | 3 of 6 | 1,209 | 1,909 | 0 | 94 | **3,285** | 55 |  |  |
|  | 4 of 6 | 1,209 | 1,909 | 0 | 3,899 | **7,090** | 90 |  |  |
|  | 5 of 6 | 1,209 | 1,909 | 0 | 5,177 | **8,368** | 102 |  |  |
|  | 6 of 6 | 2,486 | 3,683 | 0 | 4,436 | **10,693** | 122 |  |  |
| | together | | | | | **45,989** | **570** |  |  |
| A question to the registration guide through the assistant, with the card and "Send it" | 1 of 4 | 2,486 | 3,683 | 0 | 272 | **6,529** | 85 |  |  |
|  | 2 of 4 | 1,663 | 1,776 | 0 | 78 | **3,588** | 58 |  |  |
|  | 3 of 4 | 1,663 | 1,776 | 0 | 926 | **4,436** | 65 |  |  |
|  | 4 of 4 | 2,486 | 3,683 | 0 | 1,227 | **7,484** | 93 |  |  |
| | together | | | | | **22,037** | **301** |  |  |
| A question to a company from its button, or in words the page knows, with the card and "Send it" | none | 0 | 0 | 0 | 0 | **0** | 0 | 0 | 0 |
| A question the page's own code answers | none | 0 | 0 | 0 | 0 | **0** | 0 | | |
| One rent check with a missing year from its tile and buttons, or in words the page knows, with the card and "Send it" | none | 0 | 0 | 0 | 0 | **0** | 0 | | |

"Before" is commit 9d9f5f7. The page's own code answers, for example: "Ask its company whether my cat is allowed", "Which flat is first?", "Show the ranking", "Why is Kreuzberg first?", "A short commute does not matter to me", "Does the Karlshorst listing fit its house?", "Is the rent of Kreuzberg fair?".

The rent check through the assistant takes 6 calls: 3 of the guide and 3 of the agent rent_checker, whose own requests are smaller. Everything it says is also in the panel, without a call.

The question to the registration guide takes 4 calls: 2 of the guide and 2 of the agent other_sites. The site's answer is a stand-in here. The page's own button asks the same without a call.

## A question about the open flat

| | Model requests | Characters, all requests | Neurons reserved |
|---|---|---|---|
| Now: the page's facts go with the question | 1 | 7,661 | 95 |
| At 9dd5a9e: the model read the comparison first | 2 | 16,183 | 197 |

The number of requests is that of a scripted model: now it answers from the facts, before it had to call get_comparison. What a real model does was not measured, as that needs the relay. The question and the facts are 1,404 characters. A reply that still asks which flat is answered by the page's own code, with no further request.

## One exchange with a partner's network (Lindenhof Homes, Ankommen registration guide)

A free question that the fixed reads cannot answer takes 6 model calls: the guide, the agent other_sites, two of the partner's agent in the visitor's browser, other_sites again and the guide again. Our four are measured here with a scripted model; theirs are from the partners' published network files (copy of 27 December 2026).

| Our call | Characters | Neurons reserved |
|---|---|---|
| The guide hands over | 7,168 | 90 |
| other_sites calls the partner | 3,577 | 58 |
| other_sites reads the quote | 3,347 | 56 |
| The guide answers | 7,136 | 90 |

| With | Characters, all 6 calls | Neurons reserved, all 6 calls |
|---|---|---|
| Lindenhof Homes | 37,059 | 489 |
| Ankommen registration guide | 39,153 to 42,153 | 508 to 535 |

One connection has 2,500 neurons and 60 calls a day, so the free amount carries an exchange.

### Where the page hands over itself

The guide answers without other_sites and the page has no source for the question: the page starts other_sites itself (`js/ui/turn.js`). The guide is not asked again, so an exchange takes 5 model calls. This is one trigger for any question with a question mark that the page has no line and no topic for: other_sites decides, so also a greeting or a question about the assistant itself now costs one more call, a short one, and shows no card. Where other_sites calls no partner, the question takes 2: the guide (90 reserved) and other_sites (58 reserved).

| Our call | Characters | Neurons reserved |
|---|---|---|
| The guide answers alone | 7,168 | 90 |
| other_sites calls the partner | 3,577 | 58 |
| other_sites reads the quote | 3,347 | 56 |

| With | Characters, all 5 calls | Neurons reserved, all 5 calls |
|---|---|---|
| Lindenhof Homes, started by the page | 29,923 | 399 |
| Ankommen registration guide, started by the page | 32,017 to 35,017 | 418 to 445 |

Measured on 28 December 2026 with the real free model on the public site: 13 model calls, 223 neurons, about 17 neurons a call. The figures are taken from the usage numbers in the model's responses, not from the relay's own count, which was not read. No partner was asked in that test.

The second test, measured live, 28 December 2026, 13:40, from the responses' own usage figures; the relay's own count was not read:

| Question | Model calls and neurons |
|---|---|
| An exchange with Lindenhof Homes | 4 model calls, 51 neurons |
| An exchange with the registration guide | 6 model calls, 115 neurons |
| A tile-fact question | 1 call, 17 to 18 neurons |
| A free question with no partner | 2 calls, 26 to 31 neurons |
| The whole walk of seven questions | 289 neurons in 18 calls |

**Third test, measured live, 28 December 2026, 22:19:** the registration question took 8 model calls and 134 neurons, because other_sites asked back twice for a fact. That rule is gone since: with a scripted model the same case takes 6 calls (the guide, other_sites, two of the partner's agent, other_sites, the guide). Not measured live since.

**Fourth test, measured live, 29 December 2026, real free model**, from the responses' own usage figures:

| Question | Model calls and neurons |
|---|---|
| Registration with the visitor's facts | 6 calls, 112 neurons |
| Registration without them | 4 calls, 52 neurons |
| The landlord's site | 5 calls, 70 neurons |
| A question that is not handed over | 3 calls, 35 neurons |
| A page-fact question | 1 call, 17 neurons |
| The family question | 7 calls, 124 neurons |

The relay's day carried 26 calls and about 410 neurons of this walk; its own count was not read. The walk before stopped at its 23rd accepted call of the day (429).

**The partner's quote is at most 1,500 characters** (600 until the fourth walk), and other_sites reads exactly what the visitor reads. With the registration guide's answer of that walk, the request in which it reads the quote grows from 3,596 to 3,878 bytes (computed from the measured request; the quote itself from 702 to 984 bytes). A longer answer adds at most 900 characters to each request that holds it. The bound of 8,000 characters before the text is read stays.

## GUTHMANN's MCP server and the free model

The kit's runtime offers a model every tool of a referenced server, whatever the reference names. This server has 37 tools with about 59,000 characters. If rent_checker listed it, one call would have about 62,301 characters and reserve 591 of the 2,500 neurons of one connection. The relay takes 32,000 bytes and refuses it: "This chat has grown too long for the free assistant. Start a new one."

So the server stands in an agent of its own, market_rents, under rent_checker. Without the visitor's own AI key the page declines the discovery of its tools (`js/ui/assistant.js`, consent), so the free model never carries them. With an own key the runtime asks the visitor before the discovery and before each call, and the page puts its own client in front of the server (`js/mcp_guard.js`): the model gets only the list of districts and the asking rents of the district of one of the visitor's flats, the arguments must be the page's own, and "Always allow" is not offered. So an own-key model no longer carries the 37 tools. The asking rents of the rent check do not need it: the page's own code asks for one district after the consent card.

## The target: three visitors a day, each with the official check once and 25 questions

Every question is counted as 2 calls, as in the table, and as one that needs the model. The official check makes one real model request, and tries up to twice more only when it gets no answer. A question that makes the assistant ask a company or check a listing takes 3 calls.

| | Calls | Neurons at 46 a call | Today's limit | Fits |
|---|---|---|---|---|
| One visitor, one connection | 51 | 2,427 | 60 calls, 2,500 neurons | yes |
| All three | 153 | 7,119 | 240 calls, 9,000 neurons | yes |

**Since 26 December 2026 one connection has 2,500 neurons a day (option B below), so the target fits.** Until then it had 900, about 8 questions. At 46 neurons a call, one connection can ask 26 questions a day and all visitors together 96. Three visitors behind one connection, such as one home or one office, share its 2,500 neurons.

The neurons include the whole reservation of the last call (127), because a call is refused when its reservation does not fit. If each of the 25 questions took 3 calls, one visitor would need 76 calls, more than the 60 a connection may make, and three visitors 10,488 neurons, more than the day has.

## The options. The builder chose B on 26 December 2026

| Option | Questions for one connection a day | Three visitors with the check and 25 questions each | The price |
|---|---|---|---|
| A. Leave 900 neurons for each connection | 8 | no | none: ten connections can use their whole share |
| **B. Raise it to 2,500 (chosen: `ADDRESS_NEURONS` in `sites/relay/src/limits.js`)** | 26 | yes, with 2 calls a question | 3 connections can use their whole share, and one more a part. After that the free day is over for everybody |
| C. Only what the page saves now, at 900 | about 12, an estimate | no: one visitor needs about 1,677 | none |

Option C assumes that the billed neurons fall as the first request did, from 46 to about 31 a call. One real question on the deployed page, read from the relay's count, would replace this estimate. Questions the page's own code answers come on top in every option: they cost nothing.

## What is stored, and what is not

- **Stored, public facts only:** the outlines and heights of the houses around a looked-up address, in the visitor's browser for 30 days (`js/world/kept.js`). "Start over" and "Forget everything on this device" delete them.
- **Stored for the tab, one date:** the day on which the relay said that its free amount is used up, so that no more questions are sent to it that day.
- **Kept while the page is open:** GUTHMANN's asking rents and its list of districts. A reload, "Start over" or "Forget everything on this device" forgets them.
- **Stored for the visitor, on his device only:** his own flats with their listing text, the city's figures and the answers, among them those the rent check counts with, his wishes, and the questions that are still open (`js/keep.js`). For the tab, or until he forgets them once he said yes. An answer of a trial card is kept for a day at most. Coming back, asking again and reading old figures again call no model.
- **Not stored:** no answer of a model, and nothing the visitor typed to it. The same question asked twice is two questions.
- **At the relay:** counts per day only, no text.
