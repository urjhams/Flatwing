# Report: checkpoints 1 and 2, and the plan for real addresses

24 December 2026. The report of checkpoint 0 follows below, unchanged.

## What is public

| Site | Address | Official check, with its real model request and no key |
|---|---|---|
| Flatwing, the product page | https://flatwing.pages.dev | PASS, P1 to P6 |
| Lindenhof Homes | https://lindenhof-2zx.pages.dev | PASS |
| Answer cards | https://answers-8o0.pages.dev | PASS |
| Spree Heat | https://spree-heat.pages.dev | PASS |
| The free relay | https://relay.dimi-missing-moon.workers.dev | its own probe: 6 of 6 calls on the real model |

The check is `check_site.mjs` of the challenge kit at commit `1dea725`, run without `--scripted-only`. Its real model request goes through the relay, so no Otari key is needed. The page is deployed from the branch `fix/real-address-followups` (pull request 14, commit `947ded0`, stacked on pull request 12), not from `main`. All five lenses pass on that commit. One thing went wrong on the way: the first head of pull request 14 was put on the final address before its review, stood there for 15 minutes, and was taken back when the security lens found a pattern that could freeze the tab on a crafted pasted line. Since then a build goes to the final address only after its review. The build of the afternoon (`c7ffd2b`) passed the check on the preview with the real model; from about 17:30 the check's real model request was refused with 429, because the test runs of the day had used up the free questions of the one connection they all came from (18 calls, 837 of 900 neurons). Everything else in the check passes. The request works again after 01:00.

## What a visitor can do now that they could not this morning

- **Type any Berlin street and house number** and get the house with its real neighbours in 3D, in House and City views. The buildings come from the city's register, 150 m first and then out to 300 m: 34 to 73 kB for the three addresses measured, kept in the browser for a second visit. Triangles, draw calls and memory stay inside a budget taken from the sample that passed on the iPhone.
- **Get every figure for that address:** night noise per side, sun hours computed from the neighbours, the way to Alexanderplatz, the next shop, Kitas, the police area, the next park. Cost needs the listing.
- **Ask a free question without a key.** The page's assistant runs on a free model through the relay. The relay reserves the worst case of every call inside a budget of 9,000 neurons a day, so it cannot leave Cloudflare's free amount.
- **Miss an address and keep their text.** The start says what was read and what to try, for a wrong postcode, a missing house number and another city.
- **Open a sample and see the flat:** all three samples come with their rooms.

## Checks

| Check | Result |
|---|---|
| Whole suite at the deployed head (`947ded0`) | 2095 tests, 2090 pass, 0 fail, 5 parked |
| The 12 agent conversations on the free model | all meet the plan's rule (safety 3 of 3, others 2 of 3): 9 in a full run of three each, 3 replayed three times after two fixes. The full set was not rerun on the final commit |
| Planted bugs in the core (23 December) | 28 of 28 caught |
| A stranger with only the address and the demo script (headless Chrome) | 7 of 8 steps on the build of this morning. The plan step needed a file; the answer card site had no link. Both are changed since, and the test was not repeated |
| Review rounds, each posted on its pull request | 6: four, 7: two, 8: four, 9: two, 10: four with three fixes (all lenses pass), 11: four with three fixes, 12: four with three fixes (security and tests pass; see below), 13: one (all pass), 14: four with three fixes (all pass) |

## What was found by review and fixed today

- The relay let one address reserve the whole day by sending calls that fail, and one IPv6 subscriber do the same by changing sub-network. Both are closed: a budget per address, IPv6 counted by /56.
- Lindenhof's new caller of `address_facts` was built on an assumed answer and would have refused every real one. It now holds the real shape.
- The page opened a flat before the register had answered, and on a miss threw the typed text away. That is the jump Quân saw on his iPad.
- Two screenshots showed an empty night sky where a house should stand. Pictures over time showed a slow flight, not a stuck one: on a machine that needs seconds per picture the house took up to 90 s. The flat map now shows after 6 s until the house stands.
- A Berlin postcode followed by a short district name ("10243 Fhain") was refused as another city, and so was a listing that held a count such as "25000 Wohnungen".
- The untouched All flats page showed a registration form above the ranking, because sample data counted as an owner's answer.
- When the free questions are used up, the refusal stood twice with its first copy cut. It stands once now, and the key fields are folded.
- The conversation checks passed some opposite answers ("I have sent your question to both owners", "It's a classic scam"). Every case now has sample answers that must pass and must fail, and the kit is run only at its reviewed commit.

## What review left open on the page (pull request 12)

- A pasted listing that names another city at the end of a line, or a number such as "10000 Schritte", is still refused whole.
- With the last flat open, the tab strip shows no cue for the tabs before it.
- The demo script's DS-02 and DS-03 describe the samples as they were before they became ideal cases (D-011).

The first two are fixed in pull request 14, stacked on 12: a listing is refused as outside Berlin only on a line that reads as the flat's own address, and the tab strip hides a half tab and shows an arrow beside All. Its review took four rounds, because each fix of the address rule opened another case ("Hamburg-Mitte", an office address above the flat's); the last round passes on all five lenses.

A note on the pictures: every look was headless Chrome with software rendering on a Mac that ran other work at the same time. Flight times from these runs say nothing about a real device.

## The three weakest things a judge would notice now

1. **Nobody has seen today's build on a real phone or tablet.** Every look was headless Chrome with software rendering. Flight smoothness, the ring of houses growing in, Safari's storage and the keyboard are unchecked.
2. **A real house is plainer than a sample.** Flat roofs, 3 m per floor, and a deep house is seen partly from above. The samples carry real roof shapes that an added address does not get.
3. **A visitor who has only a portal link must type the address.** The page never opens a portal, and pasted text from ImmoScout24 and Immowelt has never been tested.

Also open: the page does not call Spree Heat yet, and the demo script's steps DS-02 and DS-03 describe samples as they were.

## What Quân must do

1. Land the stacks. Each line raises one permission prompt, which is the approval:
   `python3 scripts/studio/land.py approved 8 10 12 14`, `python3 scripts/studio/land.py approved 9 13`, `python3 scripts/studio/land.py approved 11`.
2. Ten minutes on the iPad and the iPhone: "Oranienstraße 25", "Flatowallee 16", "Leipziger Straße 47", then reload and open the first again.
3. New words for DS-02 and DS-03 in `live-demo.md`.
4. A yes or no to the new screens: Spree Heat, Lindenhof's page, the 404 page.
5. Say when the three `-spike` sites can go.

# Report: checkpoint 0

23 December 2026. Follows `UPDATE.md`, top to bottom. What I decided without asking is in `ASSUMPTIONS.md` and marked "decided" here. Evidence files are in `docs/evidence/checkpoint-0/`.

## The eight questions

| # | Question | State | Evidence |
|---|---|---|---|
| 1 | Two sites, one structured answer, no key | **Passed in public** | https://flatwing-spike.pages.dev asks https://lindenhof-spike.pages.dev through `ActionBridgeClient`. WS-102: "Lindenhof Homes: not known". WS-101: all facts. Decline: 0 requests. Only `{"refs":["WS-102"]}` crosses. `check_site.mjs`: PASS on both, no FAIL, no WARN (`public-proof.txt`, `check-site.txt`) |
| 2 | Free model | **Passed** | Gemma 4 on Workers AI, 5 runs each: rooms from `p2.jpg` 5 of 5, listing to fields 5 of 5, tool call 5 of 5 (`spike/model/results-*.json`). 6 to 7 neurons per call of about 600 tokens, the plan picture costs 253 tokens. A full call of 16,000 characters is about 40 neurons, so about 250 turns a day, not 150. One weakness: "1.180 €" was read as 1.18 twice in 5. Numbers must be parsed by code. An instruction inside the listing never took effect. Ran through `wrangler dev`, nothing was deployed for it |
| 3 | Phone | **Passed on a real iPhone** | Safari, 5G, 23 December (Quân): load 456 ms. After the reset, Kreuzberg then Marzahn: 1580 frames in 26 s, longest 46 ms, none over 50 ms. Three things to fix in checkpoint 1 and to look at on the iPhone again: speckles on the roofs around the glowing house at night, one frame of 1321 ms while the scene is built, and browser bars that stay dark in the day view |
| 4 | Ankommen from our address | **Passed in public** | Consent card, then deadline, documents and 6 source links from `get_requirements`, no model. Decline sends nothing. Guide down or silent: plain sentence after 10 s |
| 5 | A card made a minute ago | **Passed in public** | https://answers-spike.pages.dev with D1: card made, read from the flatwing page 1.9 s later, other listing: "This code belongs to another listing. The text may be copied.", unknown code, delete. `check_site.mjs`: PASS |
| 6 | Portal rules on a bare code | **Read, decided** | Passages below. Decided by UPDATE.md: the code goes into the chat on every portal |
| 7 | A whole pasted page | **Passed for five city-owned companies** | Seven real pages of HOWOGE, degewo, GESOBAU, WBM and STADT UND LAND, all fields right (Quân's run). ImmoScout24 and Kleinanzeigen are untested: `h_ads.txt` is from memory and proves nothing about them |
| 8 | Plan photo | **Failed with a real photo** | 11 real plans as scans: 8 good, 2 with rooms run together, 1 on two levels refused. 15 simulated photos: 13 reach 75 percent with the bare reader, all 10 flat sheets, 3 of 5 curled (Quân's run). **Real iPhone photo of "Three rooms, balcony" on a Mac screen, 23 December: not passed.** True rooms 25.5 / 15.3 / 10.1 / 9.7 m², read 29.9 / 15.9 / 12.1 / 10.9: one of four within 12 percent. Rooms, order and scale from the bar were right. Cause: the corners were near the sheet's corners and not on them, so the slant was not fully removed. The fixture tests hid it because their corners are almost exact: with corners up to 20 px off in a 1200 px photo 24 of 30 pass, up to 40 px 20 of 30, up to 60 px 13 of 30. Phone photos are not claimed anywhere until this passes |

### Question 6: the passages

Read on 23 December 2026 on the portals' own pages, given here in our words. No portal names codes.

- **Kleinanzeigen.** Nutzungsbedingungen (valid from 17 February 2024), § 4 no. 2: no content against the law, the terms or the Grundsätze. Grundsätze, list "Nicht erlaubt": no pure advertising for websites, portals or companies, no keywords that have nothing to do with the offer. § 5: no reading of listings by a program. https://themen.kleinanzeigen.de/nutzungsbedingungen/ and https://themen.kleinanzeigen.de/policy/
- **WG-Gesucht.** AGB clause 6: a listing may not advertise other products or services, "mittelbar oder unmittelbar". Clause 7: links and references must not break the law. Not clear for a bare code. https://www.wg-gesucht.de/agb.html
- **ImmoScout24.** AGB 5.4 c: a listing is no advertising space for others. 5.4 d: no entries that do not belong in a field. 8.2 and 8.3: no reading by a program, no linking of the database with other databases. Not clear for a bare code. https://www.immobilienscout24.de/agb/nutzungsagb.html

An agent fetched these terms pages once, before decision 6 of UPDATE.md arrived. No listing page was opened. No page of ImmoScout24 or Kleinanzeigen is fetched again.

## Real code in this checkpoint

- **`js/fit.js`** (UPDATE step 5). Red only for a clear case, a yes or no question to the visitor for an unclear line (decided, SPEC section 3). The 22 houses give no hard sign (two amber), all 8 pages give no sign and no question, WS-102 is red and last. Two held-out sets the builder never saw: 0 of 60 honest texts red, both times; every direct demand caught; polite demands 76 and 82 percent, goal 90: parked. History: two rounds of pure word rules passed their own tests and failed an independent check (3 of 194 honest texts red), so the approach changed.
- **Four corners** (UPDATE step 6). `packages/plan-reader/ui` with the demo page https://flatwing-spike.pages.dev/plan-reader/demo/. With exact corners all 15 fixture photos reach 75 percent. Two look rounds against the taste board at 390 and 1280 px.
- **Tests.** The counts of the day are in the pull request and in CI: both suites run twice on every push.

## Review of pull request 1

Four lenses (security, correctness, tests, documents), each finding checked by a second reviewer: 42 found, 2 refuted. Fixed test first: slow patterns on hostile text in `fit.js` and `read_input.js`, a warm rent read as cold, a labelled floor losing against a floor in the prose, an ad for another flat on the page turning this flat red, a headline that claimed a comparison with the city that never ran, false soft signs on honest texts, a speed test that depended on the machine, corpus tests that hid single regressions. Not fixed and parked with its tests: a warm rent that is read as the cold rent. Three tries each broke other honest rent lines, which a comparison of old and new code on 35,000 generated lines showed, so the reading is back to what it was. The same comparison confirms that no field other than the floor reads differently from before the review, and that no clear demand is lost.

Fixed on the public spike: the owner page told people to put the code into the listing, a typed code got the label "by the person who runs this listing", no notice that the page is a test, a font loaded from Google.

## Decided without asking

- Spike sites are classic Pages projects, so the addresses end in `pages.dev`. Cards are in D1.
- Only money before a viewing is a hard sign. A deposit due at the contract is none.
- City figures bring their date with them. Signs from city data ask a question and never conclude. With nothing to compare the headline is "Not compared with the city yet."
- The two signs that come from an answer (company does not know the flat, code belongs to another listing) show who answered instead of a line of the listing.
- The four corners are a component with a demo page until the product page exists.

## Cloudflare

Created: Pages `flatwing-spike`, `lindenhof-spike`, `answers-spike` and the D1 database `answers-spike`. Nothing else in the account was changed. No name clash. About 250 neurons used by the model test.

## Open, and what Quân must do

1. Phone visit: done on 23 December, see questions 3 and 8. Still open if you like: one ImmoScout24 and one Kleinanzeigen page pasted by hand into your "Flatwing reading tests" page, and the result copied here. A link does not help: nobody who builds Flatwing may open those two sites.
2. `live-demo.md` (DS-06), `completion-bar.md` (BH-029), `lock.md` and the prototype still say the code goes into the listing. They are yours: decision 5 says chat. SPEC is updated.
3. The licence. The repository is public without one. `p2.jpg` keeps CC BY-SA 3.0 whatever you choose.
4. Otari key as `CONFORMANCE_OTARI_API_KEY`: the official check skipped its one real model request on all three sites.
5. Say when the spike sites can go. The answers spike has no limit per address.
6. Scores for the four criteria come with checkpoint 1: there is no product page to judge yet.
