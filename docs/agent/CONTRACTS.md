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
- Change log: 2026-12-25, the text of `transport.to` names the city centre; the shape is unchanged. 2026-12-25, an address found only without the named postcode is refused with its matches. 2026-12-25, `noise.value` gains `street` and `yard` (see City figure) and has no `quiet` unless the city calculated the street in front (D-018)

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
- Shape: every call in `berlin.js` resolves to `{ value, source, date }`, or `{ value: null, source, reason }` when the source fails. A figure may also carry the optional field `places`: where its things stand, in metres east and north of the address, for the page's own picture. Shops, parks and Kitas give rows that begin `[name, east, north]`, the school gives one such row, the noise gives `[east, north, dB, side]`, side being `"street"`, `"yard"` or `"end"`. The trip (`commute`) gives an object: `places.legs`, its rides with their stops, and `places.stops`, a city figure of its own for the stops near the address (`value: [{ name, metres, lines: [[line, product]] }]`, with its own `places`). `places.legs` is missing when the rides are not known, `places.stops` when the stops could not be read
- Shape of the night noise (`nightNoise`): `value: { quiet, loud, points, next?, street, yard }`. `quiet`, `loud` (lowest and highest point of the whole house), `points` and `next` are as before. `street` and `yard` are each `{ db, points, calculated, road, faces }`, or null when no facade point stands on that side. `db` is the middle value (median) of the points of that side, in whole dB. `calculated` is true when a road with calculated traffic runs in front of the walls of that side, false when none does, and null when the road data could not be read. `road` is `{ name, metres }` of that road, or null. `faces` is the compass word of the side: N, NE, E, SE, S, SW, W or NW. Street is the side of `streetOf` (`js/world/near.js`), yard the side opposite, the same two as in the sun figure. For the yard, `calculated: false` is the usual case
- Shape of the sun (`sunOf`, `sunHours` in `js/sun.js`): `value: { street, yard, floor, dates }`. `dates` has `march`, `june` and `december` (the 21st of each), each `{ street, yard }`, each side `{ low, high }` in hours, or null without a free wall. `floor` is the floor it was worked out for (0 is the ground floor), or null when the floor is not known or the house has no such floor: then `low` and `high` run from the lowest to the highest floor. With a floor they differ only where the walls of one side do. `street` and `yard` are one number each for 21 March, the middle value of the walls; with `floor: null` they are for the middle floor and are kept only for screens that do not read `dates` yet, never for a score
- Invariants: no bare value. A failing source leaves its own button empty and never blocks the others. Every call has a time limit. Never "measured" for noise. `places` is no part of the value and stays on the page: `address_facts` strips `places` before it answers other sites, so the stops do not leave it either. Only `street.calculated === true` lets a night figure count: false and null are never read as quiet and give no figure to the score (`nightOf` in `js/walls.js`, D-018). `address_facts` leaves out `quiet` unless `street.calculated` is true
- Fixture or mock: `sites/flatwing/data/tests/fixtures/`
- Change log: 2026-12-25, the optional field `places` and `places.stops` written down; the figure itself is unchanged. 2026-12-25, parts N and S of the plan (D-018 to D-021): the night noise gains `street` and `yard`, its `places` rows a fourth item, the sun gains `dates` and a `floor` that can be null; the old fields stay. Fixtures for both: `sites/flatwing/tests/fixtures/noise_sun/`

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

## Landlords desk

Two shared reads of `sites/landlords-desk` ("Berlin landlords desk (unofficial)").

- Owner lane: landlords desk
- Consumers: its page and assistant, any other site
- Invariants: reads only, `availability: "bridge"`, shared with `["*"]`. Nothing is written, kept, fetched or opened. Answers are plain strings and links from `data/landlords.json`, no HTML. A foreign domain is a reason to ask, never a verdict. The desk never says a flat exists
- Fixture or mock: `sites/landlords-desk/data/landlords.json` with `tests/desk.test.mjs`

### get_landlord_facts

Request `{ company: "<name or id, at most 60 characters>" }`: degewo, GESOBAU, Gewobag, HOWOGE, STADT UND LAND, WBM.

- Known: `{ known: true, id, name, domains: [{ host, what, source, date }], third_party_hosts: [{ host, what_for, source, date }], flat_search: { url, source, date }, contact: { page, email: string|null, source, date }, commission, money_before_viewing, warnings, applying, not_found: [sentence], date, who_checked, unofficial, shared_portal_says: { name, note, claims }, next_step: { words, url } }`. `commission`, `money_before_viewing`, `warnings` and `applying` are lists of `{ words, quote?, meaning?, source, date }`; an empty list means no statement was found, and `not_found` says so
- Unknown: `{ known: false, companies: [the six names], unofficial }`

### check_contact

Request `{ value: "<domain, e-mail address or link>", company?: "<name, id or any>" }`, value at most 300 characters.

Every answer for a known company or "any": `{ answer, host: string|null, asked: "<name>"|"any of the six", companies: [matching names], sentence, sources: [{ company, url, date }], date, contact_pages: [{ company, url }], unofficial }`. An unknown `company` gets `{ known: false, companies, unofficial }`.

| `answer` | When | Extra |
| --- | --- | --- |
| `official` | the host is a company's listed domain (a leading www aside) or a subdomain of one | none |
| `named_by_company` | exactly a third-party host that a company's own site names | `what_for` |
| `another_company` | a company was asked and the host is another one's own domain | none |
| `not_listed` | anything else; a look-alike (`xn--`) name says it only looks similar | `also_named_by` when another company's site names the host |
| `unreadable` | no domain, e-mail address or web link could be read; `host` is null | none |

- Change log: 2026-12-25, both reads added

## Trial cards and card pages

Between `sites/answers` and the Flatwing page: "Try it as the owner", and a page for every answer card.

- Owner lane: partners (the answers site)
- Consumers: page, any other site or agent
- Trial form: `/#trial=WS-103` on the answers site opens the trial form. The value is exactly `WS-101`, `WS-102` or `WS-103`; anything else is ignored and the normal form shows
- Way back: the done screen of a trial links to the Flatwing page with `#card=<code>`, such as `#card=FW-7K2M`. A code is `FW-` and four of `23456789ABCDEFGHJKMNPQRSTUVWXYZ`. Flatwing's address is one of two constants in `sites/answers/public/flatwing.js`: `https://flatwing.pages.dev/`, or `http://localhost:8080/sites/flatwing/` when the answers site itself runs on this machine
- `check_unit` of the answers site: a known trial card also has `trial: true`. A real card does not have the field. Nothing else in the shape changes
- Rent answers of a card, all optional, on the real form and on the trial form: `built` (the year as a whole number, 1850 to this year), `furnished` (`"yes"|"no"`) and `exception` (`"none"`, `"first_use"`, `"full_modernisation"`, `"previous_rent"`, `"modernised"`, `"temporary"`, `"landlords_home"`, `"welfare"` or `"dormitory"`). They stand in `answers` next to the other keys, in `check_unit` and on the card page. A card with only rent answers is a valid card. Any other key or value is refused with a plain sentence. On both forms the three stand in a block that is closed behind its heading; closed and empty it sends nothing, and closed with an answer its heading says how many it holds
- Consent: both forms say at the switch, in two short lines per language, who can see the answers (anyone with the code and the number), for how long (30 days, one day for a trial) and that the private address deletes the card. Right under the switch a closed "What is stored" holds the full sentences: what is stored (the listing or sample number, the answers, the time), for how long, who sees it and how to delete it sooner (the private address, shown once). The consent is what a person sees at the switch (the heading and the short lines) together with those full sentences. The versions are `CONSENT_VERSION` `2026-12-25-2` and `TRIAL_CONSENT_VERSION` `trial-2026-12-25-3` in `sites/answers/public/questions.js`; a changed text needs a new version, and a stored card keeps the version it was made or last changed under
- Card page: `/c/<code>#<listing number>`, such as `/c/FW-7K2M#WS-103`. Without the number the page asks for it. The page is for people; an agent uses `check_unit` with `{ code, ref }`, and the page shows that call
- Expiry: every counted call (a read of a card, on the site or on its page, and a new card) first deletes all expired rows. Nothing runs on a timer: with no counted call at all, an expired row stays in the store, never readable, until the next one
- Limits per address and day (UTC): 30 new real cards, 30 new trial cards, counted apart, and 200 reads
- Invariants: a trial is made only for the three sample numbers, ends 24 hours after it was made, and is marked by its consent version (`trial-` in front). A change never extends it and never turns it into a real card. Real cards keep consent, 30 days, the delete key and the label "by message, not checked". The page shows nothing about a card without the right number, and a wrong code, a wrong number, an old card and a deleted card give the same answer. The number on the page stands after # and in the body of a request, never in an address that a server logs. Flatwing sends no link to an owner
- Fixture or mock: `sites/answers/tests/trial_card.test.mjs` and `sites/answers/tests/card_page.test.mjs`
- Change log: 2026-12-25, trial cards, `trial: true` and the card pages added. 2026-12-25, the rent answers `built`, `furnished` and `exception`; an empty or malformed number typed on the card page is asked for again. 2026-12-25, the rent block is closed by default, and both consent texts were completed, with new versions. 2026-12-25, the consent at the switch is two short lines per language and the full sentences, unchanged, stand behind "What is stored"; the line under the rent heading is gone. 2026-12-25, both consent versions are new again (`2026-12-25-2`, `trial-2026-12-25-3`), because the words a person sees at the switch changed. 2026-12-25, expired cards are deleted on every counted call, and trial cards have their own daily limit
