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
| `unreadable` | the value as a whole is none of the four shapes below, or is over 300 characters; `host` is null | none |

A value is read only when the whole of it, spaces around it aside, is one of four shapes:

1. a bare host: `degewo.de`
2. one mailbox: `name@degewo.de`, with `mailto:` in front or not, and nothing behind it
3. one link: `http://` or `https://`, a host, a port or none, then nothing or a path, a query or a fragment
4. the same link without its scheme and without a port: `www.degewo.de/immosuche`. It is read as the `https://` link

Shapes 3 and 4 hold no `@`, no `%40`, no backslash and no space. `unreadable` says nothing about the address. Its `sentence` says why: over 300 characters, a mail link that writes to more than one address, or otherwise what to paste. The headings on the page are the page's own words; the bridge keeps the answer words in this table.

- Change log: 2026-12-25, both reads added; the same day, a link without its scheme is read, and a value that is too long has its own sentence
