# Contracts

This file lists the interfaces lanes build against. The source is `SPEC.md` section 4. A model or stack swap stays behind a contract.

## check_unit (shared read)

- Owner lane: partners
- Consumers: core (`settle()`), page, any other site
- Shape: request `{ refs: ["WS-101", ...] }`, at most 8 refs. Lindenhof answers per ref `{ ref, known: true, building, bedroom: "street"|"yard", floor, pets, viewings, as_of }` or `{ ref, known: false }`. The answers site takes `{ code, ref }` and answers `{ ref, known: true, answers: {...codes}, as_of, by: "card" }`, `{ ref, known: false }`, or `{ ref, other_listing: true }`
- Invariants: read only, `availability: "bridge"`, shared with `["*"]`. Only flat numbers and the code cross. Never a name, an email, a demand, the budget or the ranking. One call per partner per question
- Fixture or mock: `sites/lindenhof/tests/fixtures/check_unit.json`, used by both sides
- Change log: none

## address_facts (shared read)

- Owner lane: page
- Consumers: the page's guide, Lindenhof's caller, any other site
- Shape: request `{ address: "<street with house number, postcode if known>" }`. Flatwing answers `{ ok: true, address: "<label>", noise, kitas, school, transport: { to: "Alexanderplatz, the city centre", ...<figure> }, safety: { counted: "<sentence>", area: <figure>, berlin: <figure> } }`. A figure is `{ value, source, date }`; an unknown date is `date: null` with a `reason`. A figure the city did not give is `{ value: null, source, reason }`, sometimes with `date`. A refusal is `{ ok: false, reason }`, and for several matching addresses `{ ok: false, reason, matches: [labels] }`. A named postcode is part of the question: when the register has the street and number only under another postcode, the answer is `{ ok: false, reason: "The register has this street and number under another postcode.", matches: [labels] }`, and the caller can ask again with the right one
- Invariants: a read, `availability: "bridge"`, shared with `["*"]`. Only the address crosses. Every figure has its source, and its date or the reason
- Fixture or mock: `sites/lindenhof/tests/fixtures/address_facts.json`
- Change log: 2026-12-25, the text of `transport.to` names the city centre; the shape is unchanged. 2026-12-25, an address found only without the named postcode is refused with its matches

## building_status (shared read)

- Owner lane: partners
- Consumers: core (`settle()`), page, any other site
- Shape: request `{ building: "LH-1" }`, one code. Spree Heat answers `{ building, known: true, kind: "gas"|"district heating", heating: "running"|"fault", since, by: "Spree Heat", as_of }` (`since` is a date for a fault, else `null`), or `{ building, known: false }`. Input that is not a code (1 to 20 letters, digits or hyphens) gets `{ ok: false, reason }`
- Invariants: read only, `availability: "bridge"`, shared with `["*"]`. Only the building code crosses and nothing else is read from the request. The code comes only from the property manager's answer, never from a listing
- Fixture or mock: the cases in `sites/spree-heat/tests/building_status.test.mjs`
- Change log: none

## settle(fact, answer)

- Owner lane: core
- Consumers: page (the button), the agent in checkpoint 2
- Shape: `settle(state, { flat, fact, value, source: "site"|"card"|"message"|"listing", by, date }) -> state`
- Invariants: the only way a fact enters the ranking. Works with no model. A free answer is stored as a quote and never changes the ranking. "Really on offer?" answered yes by message or card stays a claim
- Fixture or mock: `sites/flatwing/tests/fixtures/`
- Change log: none

## checkListing(input)

- Owner lane: core
- Consumers: page
- Shape: as in `sites/flatwing/js/fit.js`: `{ level, headline, last, compared, signs, ask, floor }`
- Invariants: red only for a clear case, a question for the rest. A floor alone never turns red. City data gives a reason to ask, never a verdict. A sign stands next to its line
- Fixture or mock: `sites/flatwing/tests/fixtures/listings/`
- Change log: none

## City figure

- Owner lane: data
- Consumers: core, page, world
- Shape: every call in `berlin.js` resolves to `{ value, source, date }`, or `{ value: null, source, reason }` when the source fails. A figure may also carry the optional field `places`: where its things stand, in metres east and north of the address, for the page's own picture. Shops, parks and Kitas give rows that begin `[name, east, north]`, the school gives one such row, the noise gives `[east, north, dB]`. The trip (`commute`) gives an object: `places.legs`, its rides with their stops, and `places.stops`, a city figure of its own for the stops near the address (`value: [{ name, metres, lines: [[line, product]] }]`, with its own `places`). `places.legs` is missing when the rides are not known, `places.stops` when the stops could not be read
- Invariants: no bare value. A failing source leaves its own button empty and never blocks the others. Every call has a time limit. Never "measured" for noise. `places` is no part of the value and stays on the page: `address_facts` strips `places` before it answers other sites, so the stops do not leave it either
- Fixture or mock: `sites/flatwing/data/tests/fixtures/`
- Change log: 2026-12-25, the optional field `places` and `places.stops` written down; the figure itself is unchanged

## Plan reader

- Owner lane: plan-reader
- Consumers: page, world (the 3D flat)
- Shape: `mountPlanStep(container, { size, onFlat })`; `onFlat({ rooms: [{ name, area, side }], walls, doors, windows, scale: "bar"|"listed" })`, or a sentence when the picture is refused or still slanted
- Invariants: on the device, no network. Areas are never shown as facts while walls that should be parallel lean by more than 1 degree
- Fixture or mock: `packages/plan-reader/fixtures/`
- Change log: none

## World

- Owner lane: world
- Consumers: page
- Shape: `mountWorld(canvas, { flats, onReady }) -> { flyTo(flat), setNight(bool), showLayer(name), setFlat(flat, plan), setFloorSign(flat, { listed, register, colour }), dispose() }`
- Invariants: the page works without it (no WebGL: a flat map picture). Reduced motion: the picture changes at once. No frame over 50 ms after loading on a phone
- Fixture or mock: the prototype's `world.js` stands in until the lane lands
- Change log: none

## Changing something

| Blast radius | What to do |
|---|---|
| Local (inside one lane) | The lane continues. |
| Contract | Pause the affected lanes. Update this file. Record the decision with `python3 scripts/studio/studio.py decide`. Resume. |
| Foundation (stack or model) | Stop all lanes. Record the decision. Re-plan from the lead. |

## Decision rules fixed in advance

| If (test result) | Then (planned branch) |
|---|---|
| Correcting the corners by the drawing still fails the careless-corners test after two tries | Park it. Keep the refusal above 1 degree, and say on the page that a scan or a screenshot of the plan works best. It does not block checkpoint 1 |
| A slice fails the same gate 3 times, and one fresh agent with another approach fails too | One entry in `PARKED.md` with the failing test. Its button is not on the page until it is done |
| An honest test listing turns red | A bug of the highest kind. No release with it |
| A partner site or the Ankommen guide does not answer within 10 seconds | A plain sentence that names who did not answer, nothing changes, the message is offered |
| The World lane is not done at checkpoint 1 | The prototype's 3D stands in |
