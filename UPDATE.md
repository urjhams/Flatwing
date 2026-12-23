# Update, 23 December 2026

One file with everything decided since the checkpoint 0 report. It replaces every earlier update and message. If a step is done already, check it and go on.

## Decisions

1. **Cloudflare.** Use the existing wrangler login. There is no API token. Create or change only these projects: `flatwing`, `lindenhof`, `answers`, `relay`, `spree-heat` and their `-spike` versions. The account also holds Quân's portfolio website and older hackathon projects: never change, redeploy, rename or delete them, and never change billing, plans, domains or DNS.
2. **The city's data is a reference, not proof.** It gives a reason to ask, never a verdict. Source and date stand next to every city figure.
3. **A floor alone never turns red.** Franz-Schmidt-Straße 13 in Berlin-Buch: the listing says 7th floor of 8, the register says 5, because three floors were added in 2022. Amber and a question. Red needs a hard sign beside it. The year of the building is no sign at all.
4. **Answer cards** in D1 or a Durable Object, not in KV, as you found.
5. **The code for a card goes into the chat** by default, not into the listing, until the rules of a portal clearly allow it.
6. **ImmoScout24 (8.2) and Kleinanzeigen (§ 5 no. 1)** forbid reading by a program without consent. Never open, fetch or scrape them, also not for a test.
7. **Questions 7 and 8 no longer block.** Results below.

## Files

| File | What is new |
|---|---|
| `sites/flatwing/js/read_input.js` | Reads whole pages of five city-owned companies, before it failed on all five. New fields `heat`, `floors`, and `price` when a page does not say if it is cold or warm |
| `sites/flatwing/tests/pages.test.mjs`, `tests/fixtures/pages/` | Eight page layouts with invented values and text |
| `sites/flatwing/tests/fixtures/houses.json` | 22 honest listings with the floors in the listing and in the register |
| `packages/plan-reader/` | Reader, `flatten.js` for photos with four corners, `scaleBar()`, 5 own drawings, 15 simulated photos, 17 tests. Compact code: keep the tests, rewrite for reading |
| `SPEC.md`, `PLAN.md`, `audio/FILM.md`, `.product-studio/ideation/{completion-bar,live-demo}.md` | The decisions above, BH-034 changed, BH-042 to BH-044 new |

## Results for REPORT.md

- **Question 7: passed for five city-owned companies.** Seven real pages of HOWOGE, degewo, GESOBAU, WBM and STADT UND LAND, all fields right. For WBM the main part of the text was read outside the browser. ImmoScout24 and Kleinanzeigen are untested: `h_ads.txt` is written from memory and proves nothing about them.
- **Question 8: passed with simulated photos.** 11 real plans as clean scans: 8 good, 2 with rooms run together, 1 flat on two levels refused. 15 simulated photos of own drawings: 13 reach 75 percent of the area, all 10 with a flat sheet, 3 of 5 with curled paper. No real camera photo yet.
- In the submission say exactly that: tested on pages of five city-owned companies, and photos simulated, until the phone visit has happened.

## Do this, in this order

1. List the Pages projects and Workers in the account, read only. Tell Quân if a name clashes with ours, and which of them use Workers AI, because the free daily allowance is shared across the account.
2. Copy the code, tests and fixtures from this folder into the repository. Merge the documents with your own changes, do not overwrite them.
3. `node --test tests/*.test.mjs` in `sites/flatwing` (38 pass). `npm install && npm test` in `packages/plan-reader` (17 pass).
4. Take questions 1 to 5 public.
5. Write `js/fit.js` test first. `houses.json`: none of the 22 shows a hard sign. `a_howoge.txt` and `d_wbm.txt` warn about fraud themselves: no sign at all. WS-102: red.
6. Build the four corners into the plan step of the page.
7. When 1 to 5 are public, send Quân one short message with the links for his phone visit (see `PLAN.md`). Go on without waiting for it.
