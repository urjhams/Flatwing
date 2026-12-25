# Flatwing

A companion for people who look for a flat in Berlin, built for the Open Agentic Web Challenge.

You give it the listings you found: a link, an address, the listing text, a picture of the floor plan. It shows what the city's open data says about each place, checks whether the listing fits the house, and gets the answers nobody has given yet: from the owner's own agent, from an answer card, or with a message you send yourself. The city's data is a reference, not proof: it gives a reason to ask, never a verdict. The decision stays with you.

**State on 24 December 2026: work in progress.** The product page is public at https://flatwing.pages.dev : any Berlin street and house number gets its house and neighbours in 3D with the city's figures, and the assistant answers on a free model without a key. Three partner sites and a relay are public too ([HANDOFF.md](HANDOFF.md)). What was checked is in [REPORT.md](REPORT.md), what is open in [PARKED.md](PARKED.md). Not yet seen on a real phone since the last build. What works so far:

| Part | Where | What it does |
|---|---|---|
| Listing check | `sites/flatwing/js/fit.js` | Looks for warning signs in a pasted listing and its replies, without AI. Red only for a clear case, a question to you for an unclear line |
| Input reader | `sites/flatwing/js/read_input.js` | Reads a pasted link, address or whole listing page |
| Ranking | `sites/flatwing/js/decide.js` | Ranks flats and finds the question whose answer can change the first place |
| Berlin data | `sites/flatwing/js/berlin.js` | Calls to the city's open geodata |
| Plan reader | `packages/plan-reader` | Turns a picture of a floor plan into rooms in metres, on your device. [Demo](https://flatwing-spike.pages.dev/plan-reader/demo/) |
| Design | `prototype/`, `.product-studio/reference/` | The approved prototype and its screens |

`spike/` holds throwaway code from checkpoint 0 and goes when the real sites replace it.

## Try it as the owner

Answer for a sample flat as its owner would, then see your answer arrive in Flatwing. It takes about a minute.

1. Open the [trial form](https://answers-8o0.pages.dev/#trial=WS-103) of the answers site. It is for the sample flat WS-103 in Marzahn.
2. Tap your answers, such as "the heating does not work", agree and make the trial card. It is deleted after one day.
3. Follow the link back to Flatwing. The sample flat opens with your card's code. Nothing is sent before you press "Send it".
4. Press "Send it". Your answer stands there with the label "trial card, not a real owner", and the order of the flats changes with it. Undo takes it back.

## What it does not do yet

Your flats stay on this device. Moving them from phone to computer is the next step.

## Run the tests

Node.js 22 or newer.

    cd sites/flatwing && npm test
    cd packages/plan-reader && npm install && npm test

## What is invented

The sample listings, their rents, the companies "Lindenhof Homes" and "Spree Heat" and all texts in the test fixtures are invented. City figures are real. Each names its source. Some still lack the date of that source: see PARKED.md.

## Credits and licence

- `prototype/p2.jpg` and `sites/flatwing/tests/fixtures/plans/p2.jpg`: "Grundriss Plattenbau P2" by Martin Püschel, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Grundriss_Plattenbau_P2.JPG), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Changed: enlarged from 651 x 510 to 977 x 766 pixels and saved again. This picture keeps its own licence.
- Berlin open data: Geoportal Berlin. The source is named where a figure is shown.
- The code and the texts of this repository are under the MIT licence, see `LICENSE`.
