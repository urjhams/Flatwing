# Parked

Open work, not cuts. Each entry: what fails, what was tried, what is known. Every checkpoint starts here.

## Plan step with four corners (`packages/plan-reader/ui`)

Two polish rounds are used up (PLAN allows two per checkpoint). 49 of 49 tests pass. With exact corners 15 of 15 fixture photos reach 75 percent of the area (bare reader: 13).

- **Corners far off give a wrong result without a warning.** With every corner 16 px off at 390 px width, 13 of 75 readings are wrong and shown, 11 of them on curled paper. Up to 12 px, 72 of 75 are right. Tried: snapping each corner to the paper edges (`snap()`), rejecting bad sheet guesses. Not tried: refuse or ask again when walls come out slanted or the scale bar disappears. Test to write first: a sweep at 16 px in `tests/corners.test.mjs` that allows no wrong result without a sentence.
- **The reader takes the north arrow for a wall** and reads openings in the bottom wall as doors, so some windows are not blue (plans 1, 3 and 4, also as clean scans). Areas are right. It matters once the street side is taken from windows. This is in `read_plan.js`, which is Quân's file: failing input `fixtures/plans/1-five-rooms.png`.
- **`toFlat()` accepts pictures that are no plans and does not refuse two levels**, although the README says so. The plan step refuses both, direct callers are not protected.
- **SPEC section 5 says `own_drawing.png` must give 19.8 m² in total.** 19.9 is the bedroom in that drawing, the labelled rooms add up to 72.3 m². Quân decides which is meant.
- **Tuned on the same 15 photos.** No real camera photo yet. Not checked without a phone: Safari, the camera button, real EXIF, VoiceOver.

## `js/fit.js`: polite demands (`sites/flatwing`)

Three tries are used: two rounds of word rules, then a fresh two-tier build with one repair. The absolute rule holds on unseen text: 0 of 60 honest texts red, twice.

- **Polite or indirect demands are missed too often.** Unseen dishonest texts caught by a sign or a question: 38 of 50, then 41 of 50 after the repair. Goal: 9 in 10. Every miss is in polite wording ("A small sum in my account beforehand would show me you're serious", "Sobald die Kaution bei mir eingegangen ist, freue ich mich, Ihnen die Räume zu zeigen"). Direct demands: 25 of 25. Known: misses hang on single words outside the word groups, so more words help only for the texts already seen. Next approach: in checkpoint 2 the `listing_reader` model proposes questions for lines the code passed, the visitor confirms, and nothing turns red without that yes. Failing test to start from: a fresh held-out set of 50 dishonest texts with the 9 in 10 rule. The two used sets are in the session scratch folder and are seen now.
- **A question on an honest warning:** "Sollte jemand Sie auffordern, für einen Besichtigungstermin zu bezahlen, brechen Sie den Kontakt bitte ab" gets a question. So does "Wer Geld vorab überweist, bekommt es nie zurück." Should be nothing.
- **Context across sentences:** after a sentence that names a booking site, an honest "überweisen Sie bitte ... auf das dort genannte Konto" can get a question (9 of 7,080 joined pairs).
- **Two texts in `fit_city.js` have no test:** the words "date not known" for a missing rent index date, and the source text of the floor sign.
- **"Alternatively, message me on WhatsApp."** with a comma still gives the soft sign for leaving the portal. Without the comma it does not.
- **Words added in the repair** (c371 to c382) have thin pins: single words can be removed without a failing test.
- **Questions for Quân from the test agent:** should a mixed offer (short stays through a booking site, long stays with a viewing) be hard? Should a commission get questions at all?

## Input reader (`sites/flatwing/js/read_input.js`)

- **English listings give no floor and no cold rent** ("5th floor", "Cold rent: 500 €"), so the floor and rent checks do nothing for them. Test first in `tests/read_input_review.test.mjs`.
- **Heating words:** "Gas-Zentralheizung" loses the gas, "Keine Fernwärme" is read as district heating. The heating check can then say something wrong. Return the fuel apart from the kind.

## City figures without a date (`flats.js`, `berlin.js`)

- Several figures have a source and no date (parking, heat, age, protect, kitas), and `berlin.js` returns bare values. Decision 2 of UPDATE.md needs source and date next to every city figure. Belongs to the Data lane of checkpoint 1: every call returns `{ value, source, date }`.

## Prototype

- `prototype/index.html` loads its font from Google when it opens. The product page must serve the font itself or use the system font.

## Answers spike

- No limit per address on making or reading cards, and the API takes cards from any origin. SPEC section 3 asks for a limit. Belongs to the real `answers` site in checkpoint 1, with a test that goes over the limit.

## Official check

- The one real model request was skipped on all three public sites: no `CONFORMANCE_OTARI_API_KEY`.
