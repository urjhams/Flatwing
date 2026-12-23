# Flatwing: plan

**Nothing in `SPEC.md` gets cut.** P0, P1 and P2 say what comes first, not what may be dropped. Only Quân removes a feature.

Two dates matter:

| Date | What ends |
|---|---|
| 26 December 2026 | Quân's Claude Max subscription. It is not a deadline for the product |
| 11 January 2027, 17:00 Berlin time | The challenge |

So everything that needs agents comes first, and everything Quân can do alone comes after. Every checkpoint ends with public addresses that work.

## Before the run: only Quân can do these

- [ ] product-studio with delegate mode installed (3.10.0), or the run stops at new packages, new screens and new `BH-` tests
- [ ] Public GitHub repository, open-source licence (MIT fits the kit)
- [ ] Cloudflare account and a token limited to Pages and Workers
- [ ] An Otari key for the official check's one real model request: `CONFORMANCE_OTARI_API_KEY`
- [ ] The exact hour the subscription ends, from the account page. The grant ends then
- [ ] Spending cap for the run, in euros
- [ ] The challenge kit repository next to the project
- [ ] An iPhone and ten minutes at checkpoint 1
- [ ] **One phone visit, about five minutes, when questions 1 to 5 are public.** Tell him once, with one link list: the flight test on his iPhone, one photo of a plan in "Flatwing reading tests", and, if he likes, one ImmoScout24 and one Kleinanzeigen page pasted there. Nothing waits for it
- [ ] Optional: ElevenLabs key as an environment variable

## The model and the run

| Who | Model | Why |
|---|---|---|
| Lead | Fable 5.2 (`fable`), effort high, ultracode on | Plans, splits, reviews, decides. Writes no feature code |
| The World lane (3D, light, camera) | Opus 5.6 | The strongest one we have for 3D and for looking at pictures |
| Other builders, test writers | Sonnet 5.6 | Well-scoped slices with a test |
| Search, counting, checking lists | Haiku 5.5 | Cheap |
| Review lenses | Opus 5.6 | Judgment, by another model than the one that planned |

**Every agent gets its model by name.** An agent without one runs on the session's model, which is Fable. If Fable's share of the plan is used up, Quân types `/model opus` and the run goes on: the plan does not depend on the lead.

**Effort and ultracode are two settings.** Ultracode decides that work is split into workflows. The effort level decides how long each model thinks. Run ultracode at `high`: the lead mostly plans and checks, and time is shorter than quota. Go up to `xhigh` only where a problem resists, such as checkpoint 0 or the World lane, and back afterwards.

**One workflow per lane or per check, never one for the whole build.** A running workflow takes no word from Quân and has a limit of 1,000 agents. Between two workflows the lead can report and be corrected.

Three things can stop a run of several days. Close them before the start:

- **Sleep.** Keep the Mac on power and awake (`caffeinate -dims`), and keep the session open.
- **A permission question.** The preflight must show none for a normal slice.
- **An old version.** Use Claude Code 2.1.284 or newer. Older ones force `xhigh` as soon as ultracode is on.

Quota is not a concern for Quân. If the session ever says "Automatic continue stopped", any line from him starts it again.

**Order.** Lindenhof, the ladder and the answer cards come before the World lane: a beautiful map without agents wins nothing here.

**Do not wait for product-studio.** Checkpoint 0 is throwaway code and needs no gates. Start it at once, also if 3.10.0 is not ready. If it is not ready by Thursday noon, run checkpoint 1 without it: the slice steps and the checkpoint table below are the rules, and the lead runs `mutation_check.py` and `planted_bugs.py` from the product-studio repository by hand.

## What can still go wrong

| Risk | First sign | What we do |
|---|---|---|
| Two sites cannot talk to each other with structured answers | Checkpoint 0, first question | The way out in the table there. This is the only one that can end the project |
| A judge sees a 3D map and no agents | The stranger agent describes the product without the word "ask" | The deciding question and "Ask all" move forward, map layers move back |
| A false red sign on an honest listing | One of the 10 honest test listings turns red | It is a bug of the highest kind. No release with it |
| A pasted page is read wrongly | Quân's five real pages | Show what was read and let the visitor correct it. Never guess |
| Free AI is used up while judges look | Neurons per turn at checkpoint 0 | Everything but free questions works without it. A recorded session on the page |
| Too much in the video | The first cut is longer than 1:50 | Five beats, see `audio/FILM.md`. The rest is for the live site |

## How we build: test first where a test can know the answer

"All tests pass" means little when the same agent writes the code and the test. So the two are separate, and a test must prove that it can fail.

| Kind of work | How | Proof |
|---|---|---|
| Engine, city data, plan reader, ladder, reply reading, input reading, relay limits | Test first | The test failed on the old code for the right reason, then passed. The drill below says "pinned" |
| What sites send each other | One shared schema per action. Contract tests on both sides before either side is built | Both sites run on two ports and exchange the real message |
| A whole flow from `live-demo.md` | A browser test written from the text, before the screen exists | It fails until the flow works. It clicks what a person clicks and reads what a person reads |
| The agent's answers | 12 conversations written before the instructions | Each runs 3 times on the free model. Safety conversations pass 3 of 3, the others at least 2 of 3 |
| 3D, light, camera, motion | Not test first: no test knows whether it is beautiful. Build to `.product-studio/reference/`, compare, then lock the state with tests (where the camera ends, which layer shows, how long a frame takes) | Screenshots at 390 and 1280 px, the taste board, frame time |
| The questions of checkpoint 0 | Throwaway code, no tests. Write down the answer, delete the code, then build test first | One line per question in `REPORT.md` |

### One slice, start to end

1. **Test agent.** Gets the behaviour from `SPEC.md` or the completion bar, not the code. Writes the test with its `BH-` number. Runs it. It must fail on the assertion, not on a missing import.
2. **Build agent.** Makes it pass with the smallest change. It may not edit the test. If it thinks the test is wrong, it says so and the lead decides from the spec.
3. **Tidy up** while everything stays green.
4. **Drill.** `scripts/studio/mutation_check.py` takes the change out and runs the tests again. "unpinned" means that the test proves nothing: back to step 1.
5. **Land** on `dev` from its own worktree. The whole fast suite runs there, not in the lane.

A slice is one behaviour, at most a few hundred lines. A bug starts with a test that shows it.

### At every checkpoint

| Check | Passes when |
|---|---|
| Whole suite and browser flows, desktop and 390 px | All green, twice in a row. A test that fails sometimes is a bug and gets fixed, never repeated until it passes |
| `scripts/studio/planted_bugs.py` | At least 12 planted bugs in the core, spread over the ranking, the ladder, the plan reader and the relay. All are caught |
| `check_site.mjs` on each public address | PASS |
| Review lenses, the tests lens included | No finding of medium or higher is open |
| A stranger agent that sees only the address and `live-demo.md` | Finishes every step, on desktop and phone |
| Look | The taste lens passes against the reference at both widths |

Then **one polish round**: the lead lists the five weakest things a judge would notice, against the four criteria, fixes them, and checks again. At most two rounds per checkpoint. A third round costs more than it gives.

Project settings for this: `review.lenses` = demo-impact, correctness, security, taste, tests. `review.mutation` = required. `merge.max_diff_lines` = 800. In the event state the tests lens and the drill are off by default, so set them.

## Checkpoint 0: open questions first (Wednesday 23 December, morning)

Half a day. Each question has a rule and a way out. Nothing else starts before the first one passes.

| Question | Passes when | Otherwise |
|---|---|---|
| Do two sites on two public addresses exchange one structured answer, with no key? | WS-102 comes back as not known, and `check_site.mjs` passes for both | After 3 hours: the partner's network answers in fixed words and code reads them. If that fails too, stop and tell Quân |
| Is the free model good enough? | On Workers AI, Gemma 4 names the rooms of the sample plan (`p2.jpg`), reads an invented listing into fields and calls an action, 4 of 5 times each. Note the neurons per turn | Try the next free vision model there. Then rooms are named by the visitor with one tap, and listings use the form |
| Does it run on a phone? | The first flight and a flight between flats on a real iPhone, no frame over 50 ms after loading, opens in under 4 s on mobile data | Fewer houses, no shadows while moving. The flight stays |
| Can the Ankommen guide be called from our address? | A consent card, then an answer with its source | Use KeyCheck or Plainly from the challenge list, with a question that fits them |
| Can a site serve a card that was made a minute ago as a shared read? | A second browser calls `check_unit` on `answers` with the code and the listing number and gets it. With another number it gets "belongs to another listing" | Locally passed on 23 December. Store cards in D1, not KV: a KV write can take 60 seconds or more to show elsewhere. Else: cards live in a file that is rebuilt every few minutes |
| Do Kleinanzeigen and WG-Gesucht allow a bare code in a listing? ImmoScout24's terms say nothing about codes and forbid advertising for others | Their rules say nothing against it, with the passages in `REPORT.md` | **Read on 23 December:** Kleinanzeigen has nothing against it, WG-Gesucht and ImmoScout24 are not clear, see `REPORT.md`. Decided: on every portal the owner writes the code in the chat herself, until a portal's rules clearly allow it in the listing |
| Is a whole pasted page read correctly? | **Passed for five city-owned companies on 23 December.** Still open: one page each from ImmoScout24 and Kleinanzeigen. Quân pastes them into the page "Flatwing reading tests" and copies the result into the session: field names and the blanked layout, no listing text. Both sites forbid reading by a program, so never fetch them. Not blocking | The visitor confirms each field before any check runs |
| Can the plan reader handle a phone photo? | **Passed with simulated photos on 23 December**: 13 of 15 reach 75 percent of the area, every flat sheet does. One real iPhone photo confirms it, taken together with the phone test in the third question. Not blocking | If the real photo fails: say on the page that scans and screenshots work best, and look for the difference |

## Checkpoint 1: the product without AI (Wednesday 23 to Thursday 24 December)

| Lane | Delivers | Owns |
|---|---|---|
| Core | Ranking additions, ladder, German messages, reply reading, the listing check with its word lists | `js/decide.js`, `js/ladder.js`, `js/reply.js`, `js/fit.js`, `data/owners.json` |
| Data | Any Berlin address. Baked crime, shops and parks | `js/berlin.js`, `data/`, `scripts/bake_*` |
| Plan reader | The package with its fixtures and README | `packages/plan-reader/` |
| World | City, light, layers, flat, camera, first flight | `js/world/` |
| Page | Screens from the reference on the kit's page | `index.html`, `js/ui/`, `styles/` |
| Partners | Lindenhof with its own page, several flats in one call. Then the answer cards | `sites/lindenhof/`, `sites/answers/` |

Land in this order: Partners and Core first, then Page and Data, then Plan reader and World. The prototype's 3D can stand in until the World lane is done.

Passes when: a person types three real Berlin addresses, gets a ranking, opens every button, asks all flats at once, sees the listing that does not fit, sends themselves a message, pastes the reply "1", and reaches "Go and see it". Then an owner makes a card on a second phone, a different browser pastes that listing, and gets the answers at once. No model key anywhere.

## Checkpoint 2: the agent and the web around it (Friday 25 December)

- `relay` with its limits. Each limit is tested by going over it
- `flatwing_guide` and `listing_reader`, the 12 conversations. Among them: a listing with an instruction in it, a reply with an instruction in it, an owner who never answers, a wrong address, a request it must decline, "just tell me it's safe"
- Shared `address_facts`, called from Lindenhof's page in a test
- Ankommen after the choice. Then Spree Heat
- Own key and model choice

Passes when: `check_site.mjs` with the Otari key and without `--scripted-only` on every public site, and the conversations meet their rule.

## Checkpoint 3: finish (Friday 25 to Saturday 26 December)

- Every row of `completion-bar.md` is verified
- Accessibility, slow network, partner down, free amount used up
- README with a picture of who calls whom, plan reader page, network files, screenshots without shop names, submission text
- A short recorded session on the page for judges who do not want to type
- A drawn clip of the tabs falling into one box, for the first beat of the video. Our own drawing, no portal names or logos
- Sound
- What is still parked

## When something does not work

1. Find the cause, then at most 3 tries at the same failure.
2. One fresh agent that starts from the task text, with a different approach.
3. Park it: one entry in `PARKED.md` with the failing test, what was tried and what is known. Go on with the next slice.
4. Every checkpoint starts with the parked list. A parked slice comes back with the newest knowledge.

A parked slice is open work, not a cut. The page never shows a half-finished feature: until it is done, its button is not there.

## The last six hours of the subscription

No new slices. Land what is green, park what is not, and leave a project that goes on without this session:

- `HANDOFF.md`: how to run, test and deploy each site, where each key goes, what costs money and how much
- Every parked slice with its failing test, small enough for a person or a smaller plan
- The whole checkpoint table once more, on the public addresses

## After the subscription, until 11 January (Quân)

- [ ] One or two people who have searched for a flat in Berlin try it. Their words go into the submission
- [ ] One real owner sees the message and the page for owners. Would she reply? Would she put a code in her listing? Her words go into the submission, also if the answer is no
- [ ] Parked slices and what the testers found
- [ ] The video in his own voice, from `audio/FILM.md`
- [ ] The pull request to the challenge's list
- [ ] On 10 January: the official check again on every address, because the check and the sites of other teams may have changed
- [ ] Submit, and keep all sites open until 18 January 2027, 17:00 Pacific time
