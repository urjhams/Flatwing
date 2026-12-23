# Report: checkpoint 0

23 December 2026, 02:25. Follows `UPDATE.md`, top to bottom. Decisions I took without asking are in `ASSUMPTIONS.md` and marked "decided" here.

## The eight questions

| # | Question | State | Evidence |
|---|---|---|---|
| 1 | Two sites, one structured answer, no key | **Passed in public** | https://flatwing-spike.pages.dev asks https://lindenhof-spike.pages.dev through `ActionBridgeClient`. WS-102: "Lindenhof Homes: not known". WS-101: all facts. Decline: 0 requests. Only `{"refs":["WS-102"]}` crosses. `check_site.mjs`: PASS on both, no FAIL, no WARN |
| 2 | Free model | **Passed** | Gemma 4 on Workers AI, 5 runs each: rooms from `p2.jpg` 5 of 5, listing to fields 5 of 5, tool call 5 of 5. 6 to 7 neurons per call of about 600 tokens, the plan picture costs 253 tokens. A full turn of 16,000 characters is about 40 neurons, so about 250 turns a day, not 150. One weakness: "1.180 €" was read as 1.18 twice in 5. Numbers must be parsed by code. An instruction inside the listing never took effect. Ran through `wrangler dev`, nothing was deployed for it |
| 3 | Phone | **Open: needs the iPhone** | https://flatwing-spike.pages.dev/phone/ is the prototype with a frame meter |
| 4 | Ankommen from our address | **Passed in public** | Consent card, then deadline, documents and 6 source links from `get_requirements`, no model. Decline sends nothing. Guide down or silent: plain sentence after 10 s |
| 5 | A card made a minute ago | **Passed in public** | https://answers-spike.pages.dev with D1: card made, read from the flatwing page 2.1 s later, other listing: "This code belongs to another listing. The text may be copied.", unknown code, delete. `check_site.mjs`: PASS |
| 6 | Portal rules on a bare code | **Read, decided** | Kleinanzeigen: Nutzungsbedingungen § 4 no. 2 and Grundsätze "Nicht erlaubt" ban pure advertising for sites, nothing on codes. WG-Gesucht AGB clause 6: no advertising of other services "directly or indirectly", not clear. ImmoScout24 AGB 5.4 c, 5.4 d, 8.3: not clear. Decided by UPDATE.md: the code goes into the chat on every portal. The terms pages were fetched once by an agent before decision 6 came. No listing page was opened, and no portal page is fetched again |
| 7 | A whole pasted page | **Passed for five city-owned companies** | Seven real pages of HOWOGE, degewo, GESOBAU, WBM and STADT UND LAND, all fields right (Quân's run). ImmoScout24 and Kleinanzeigen are untested: `h_ads.txt` is from memory and proves nothing about them. 38 tests pass |
| 8 | Plan photo | **Passed with simulated photos** | 11 real plans as scans: 8 good, 2 with rooms run together, 1 on two levels refused. 15 simulated photos: 13 reach 75 percent, all 10 flat sheets, 3 of 5 curled. No real camera photo yet. 17 tests pass |

## Built beyond the questions

- **`js/fit.js`** (UPDATE step 5): **lands with one part parked.** Third try, different approach (PLAN, "When something does not work"): red only for a clear case, an unclear line becomes a yes or no question to the visitor (`ask`, `confirmed`), written into SPEC section 3. 299 of 299 tests pass, twice. Checked by me: the 22 houses give no hard sign (two amber), all 8 pages give no sign and no question, WS-102 is red and last. Two held-out sets the builder never saw: **0 of 60 honest texts red, both times**, 0 and 2 honest questions, every direct demand caught (25 of 25). Polite or indirect demands: 76 and 82 percent caught, goal 90, so that part is in `PARKED.md`: it is the model's job in checkpoint 2 ("code reads the clear cases, the model reads the rest and the visitor confirms"). Drill: 326 of 334 mutations pinned. History: two rounds of pure word rules passed their own tests and failed the independent check (3 of 194 honest texts red), which is why the approach changed
- **Four corners** (UPDATE step 6): built as a component (`packages/plan-reader/ui`) with the package's demo page, public at https://flatwing-spike.pages.dev/plan-reader/demo/. 49 of 49 tests (17 are Quân's). With exact corners 15 of 15 fixture photos reach 75 percent (bare reader 13). Corners up to 12 px off: 72 of 75 right. Two look rounds against the taste board at 390 and 1280, all medium findings fixed. Open points in `PARKED.md`. No real phone yet

## Decided without asking

- Spike sites are classic Pages projects, so the addresses end in `pages.dev`. Cards are in D1 database `answers-spike`.
- Only money before a viewing is a hard sign. A deposit due at the contract is none: the first build made it red and honest clauses failed.
- City figures bring their date with them. Signs from city data ask a question and never conclude.
- The page for the plan step does not exist before checkpoint 1, so the four corners are a component with a demo page that the product page will mount.

## Cloudflare, what exists now

Created: Pages `flatwing-spike`, `lindenhof-spike`, `answers-spike`, D1 `answers-spike`. Untouched: `quandnl-portfolio`, `quandnl-www`, `wunderbuch`, `wunderbuch-story`, D1 `quandnl-stats`. No name clash. Nothing in the account used Workers AI in the last 7 days. About 250 neurons used by the test.

## Open, and what Quân must do

1. Phone visit, five minutes: the flight test above, one plan photo on https://flatwing-spike.pages.dev/plan-reader/demo/ (camera, four corners, "Copy result"), one plan photo and, if you like, one ImmoScout24 and one Kleinanzeigen page in your "Flatwing reading tests" page. Paste the results.
2. The answers spike has no limit per address yet and anyone can make cards. Fine for a spike, not for `answers`. Say if I should take the spike sites down after your visit.
3. Otari key as `CONFORMANCE_OTARI_API_KEY`: the official check skipped its one real model request on all three sites.
4. Nothing is committed. Say "commit" and I make branch `dev` with a first commit, without `spike/` if you prefer.
5. Scores for the four criteria come with checkpoint 1: there is no product page to judge yet.
