# Contracts

This file lists the interfaces lanes build against. The source is `SPEC.md` section 4. A model or stack swap stays behind a contract.

## check_unit (shared read)

- Owner lane: owner
- Consumers: core (`settle()`), page, any other site
- Shape: request `{ refs: ["WS-101", ...] }`, at most 8 refs. Lindenhof answers per ref `{ ref, known: true, building, bedroom: "street"|"yard", floor, pets, viewings, built, as_of }` or `{ ref, known: false }`. The answers site takes `{ code, ref }` and answers `{ ref, known: true, answers: {...codes}, as_of, by: "card" }`, `{ ref, known: false }`, or `{ ref, other_listing: true }`
- Optional in both answers, for the rent check: `built` (the year as a whole number, 1850 to this year), `furnished` (`"yes"|"no"`) and `exception` (`"none"` or an id of `exceptions()` in `js/rent.js`). Any other value is dropped. Lindenhof gives `built` for its one sample flat, WS-101 (1895, demo data). The answers site gives none of them yet
- Invariants: read only, `availability: "bridge"`, shared with `["*"]`. Only flat numbers and the code cross. Never a name, an email, a demand, the budget or the ranking. One call per partner per question
- Fixture or mock: `sites/lindenhof/tests/fixtures/check_unit.json`, used by both sides
- Change log: 2026-12-25, `built`, `furnished` and `exception`, all optional (plan part C)

## address_facts (shared read)

- Owner lane: integration
- Consumers: the page's guide, Lindenhof's caller, any other site
- Shape: request `{ address: "<street with house number, postcode if known>" }`. Flatwing answers `{ ok: true, address: "<label>", noise, kitas, school, transport: { to: "Alexanderplatz, the city centre", ...<figure> }, safety: { counted: "<sentence>", area: <figure>, berlin: <figure> } }`. A figure is `{ value, source, date }`; an unknown date is `date: null` with a `reason`. A figure the city did not give is `{ value: null, source, reason }`, sometimes with `date`. A refusal is `{ ok: false, reason }`, and for several matching addresses `{ ok: false, reason, matches: [labels] }`. A named postcode is part of the question: when the register has the street and number only under another postcode, the answer is `{ ok: false, reason: "The register has this street and number under another postcode.", matches: [labels] }`, and the caller can ask again with the right one
- Invariants: a read, `availability: "bridge"`, shared with `["*"]`. Only the address crosses. Every figure has its source, and its date or the reason
- Fixture or mock: `sites/lindenhof/tests/fixtures/address_facts.json`
- Change log: 2026-12-25, the text of `transport.to` names the city centre; the shape is unchanged. 2026-12-25, an address found only without the named postcode is refused with its matches. 2026-12-25, `noise.value` gains `street` and `yard` (see City figure) and has no `quiet` unless the city calculated the street in front (D-018). 2026-12-25, `noise` gains `means`, a sentence that says what the figure is, and, where the street is not calculated or that is not known, `next_step`, what the visitor can do then (D-018, D-020)

## building_status (shared read)

- Owner lane: owner
- Consumers: core (`settle()`), page, any other site
- Shape: request `{ building: "LH-1" }`, one code. Spree Heat answers `{ building, known: true, kind: "gas"|"district heating", heating: "running"|"fault", since, by: "Spree Heat", as_of }` (`since` is a date for a fault, else `null`), or `{ building, known: false }`. Input that is not a code (1 to 20 letters, digits or hyphens) gets `{ ok: false, reason }`
- Invariants: read only, `availability: "bridge"`, shared with `["*"]`. Only the building code crosses and nothing else is read from the request. The code comes only from the property manager's answer, never from a listing
- Fixture or mock: the cases in `sites/spree-heat/tests/building_status.test.mjs`
- Change log: none

## settle(fact, answer)

- Owner lane: tasks
- Consumers: page (the button), the agent in checkpoint 2
- Shape: `settle(state, { flat, fact, value, source: "site"|"card"|"message"|"listing", by, date }) -> state`
- Invariants: the only way a fact enters the ranking. Works with no model. A free answer is stored as a quote and never changes the ranking. "Really on offer?" answered yes by message or card stays a claim
- Fixture or mock: `sites/flatwing/tests/fixtures/`
- Change log: none

## checkListing(input)

- Owner lane: check
- Consumers: page
- Shape: as in `sites/flatwing/js/fit.js`: `{ level, headline, last, compared, signs, ask, floor }`
- Invariants: red only for a clear case, a question for the rest. A floor alone never turns red. City data gives a reason to ask, never a verdict. A sign stands next to its line
- Fixture or mock: `sites/flatwing/tests/fixtures/listings/`
- Change log: none

## City figure

- Owner lane: read
- Consumers: core, page, world
- Shape: every call in `berlin.js` resolves to `{ value, source, date }`, or `{ value: null, source, reason }` when the source fails. A figure may also carry the optional field `places`: where its things stand, in metres east and north of the address, for the page's own picture. Shops, parks and Kitas give rows that begin `[name, east, north]`, the school gives one such row, the noise gives `[east, north, dB, side]`, side being `"street"`, `"yard"` or `"end"`. The trip (`commute`) gives an object: `places.legs`, its rides with their stops, and `places.stops`, a city figure of its own for the stops near the address (`value: [{ name, metres, lines: [[line, product]] }]`, with its own `places`). `places.legs` is missing when the rides are not known, `places.stops` when the stops could not be read
- Shape of the night noise (`nightNoise`): `value: { quiet, loud, points, next?, street, yard }`. `quiet`, `loud` (lowest and highest point of the whole house), `points` and `next` are as before. `street` and `yard` are each `{ db, points, calculated, road, faces }`, or null when no facade point stands on that side. `db` is the middle value (median) of the points of that side, in whole dB. `calculated` is true when a road with calculated traffic runs in front of the walls of that side, false when none does, and null when the road data could not be read. `road` is `{ name, metres }` of that road, or null. `faces` is the compass word of the side: N, NE, E, SE, S, SW, W or NW. Street is the side of `streetOf` (`js/world/near.js`), yard the side opposite, the same two as in the sun figure. For the yard, `calculated: false` is the usual case
- Shape of the sun (`sunOf`, `sunHours` in `js/sun.js`): `value: { street, yard, floor, dates }`. `dates` has `march`, `june` and `december` (the 21st of each), each `{ street, yard }`, each side `{ low, high }` in hours, or null without a free wall. `floor` is the floor it was worked out for (0 is the ground floor), or null when the floor is not known or the house has no such floor: then `low` and `high` run from the lowest to the highest floor. With a floor they differ only where the walls of one side do. `street` and `yard` are one number each for 21 March, the middle value of the walls; with `floor: null` they are for the middle floor and are kept only for screens that do not read `dates` yet, never for a score
- On the page the night noise figure may also carry `mapped: true` beside its value (`noiseFor` in `sites/flatwing/js/ui/noise.js`): the city calculated a part of the address's own street within 120 m. The page then never says that the city left the street out
- What the visitor chose, kept on the flat: `flat.fix.floor`, a whole number, 0 is the ground floor (`setFloor`, read with `floorOf` in `js/ui/store.js`, which falls back to the listing's floor and gives null when nobody said one), and `flat.fix.wall`, `"street"` or `"yard"` (`setWall`): his bedroom wall, kept as the answer `got.side` with `source: "visitor"`. It never replaces the answer of an owner, a site or a card (BH-012)
- Invariants: no bare value. A failing source leaves its own button empty and never blocks the others. Every call has a time limit. Never "measured" for noise. `places` is no part of the value and stays on the page: `address_facts` strips `places` before it answers other sites, so the stops do not leave it either. Only `street.calculated === true` lets a night figure count: false and null are never read as quiet and give no figure to the score (`nightOf` in `js/walls.js`, D-018). `address_facts` leaves out `quiet` unless `street.calculated` is true
- Fixture or mock: `sites/flatwing/data/tests/fixtures/`
- Change log: 2026-12-25, the optional field `places` and `places.stops` written down; the figure itself is unchanged. 2026-12-25, parts N and S of the plan (D-018 to D-021): the night noise gains `street` and `yard`, its `places` rows a fourth item, the sun gains `dates` and a `floor` that can be null; the old fields stay. Fixtures for both: `sites/flatwing/tests/fixtures/noise_sun/`. 2026-12-25, `mapped`, the visitor's floor and the visitor's wall written down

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
- Shape: `mountWorld(canvas, { flats, onReady, cross }) -> { flyTo(flat, { map, onHouse, under }), flies(flat), prepare(flat), uncross(now), setNight(bool), showLayer(name), setFlat(flat, plan), setFloorSign(flat, { listed, register, colour }), showWall(name), dispose() }`. The places of the layer "night" are `{ noise, walls, names }`: the points of the noise figure and its `value`, so that each side is drawn as calculated or not, and what the panel calls the two walls, `{ street, yard, compass }` (`wallNames` in `js/ui/noise.js`; `compass` is true when the names say where the walls look). Without `names` the walls are "Street side" and "Yard side". `showWall(name) -> boolean` turns the camera to a wall and lights it while the layer "night" is open: `"street"`, `"yard"`, a compass word, or null to end it; false when no wall looks that way
- `flyTo(flat, { map, onHouse }) -> Promise<boolean>`: true on arrival, false when the flat has no house or another flight took over. Without the second argument it flies there. With it the 3D takes over from the page's flat map (`js/world/flat_map.js`): nothing is drawn until the house is built, then the camera begins where the map looks and goes down. `map() -> { at, scale, x, y }` or null: the place `at` (metres, as the flat's house counts them) stands on the pixel `x, y`, with `scale` pixels a metre. `onHouse()` comes once, when the house is drawn: the page shows the canvas then, not before. With reduced motion the picture is the house at once. 
- `mountWorld(canvas, { cross: true })` (the page passes it): no change of neighbourhood happens behind haze. `flyTo` to a house of the same scene (the same place) is a flight of 0.4 to 0.8 s, also when that house is not built yet: the old one stays in the canvas until it stands. To any other building it is one flight, without haze: the camera leaves the old one, the last frame of its picture stays as a still layer (`canvas.still` after the canvas) that dissolves while the camera, high above the new house, comes down and lands. It takes 1.2 s, or 0.8 or 1.6 with `?flight=` in the page's address (read once, at the start; anything else is 1.2). While the new house is not built the camera moves on very slowly around the old one. The cross-fade is used instead out of the start page (the first flight), out of a half faded canvas (`under`), on a slow machine and by `home()`: the still stays, the new house is drawn with the camera at its end once it stands, and the still fades out in 0.4 s. A newer tap goes on from what is on the screen. With reduced motion there is no still. `flyTo(flat, { under })`: the page was fading the 3D into its flat map and `under` of it is still seen. The still starts at that strength and the canvas fades in below it. `uncross(now)`: the canvas goes, and the stills fade with it, or go at once
- `flies(flat) -> boolean`: a flight there has nothing to wait for, because the house is built and the machine keeps up. When it is false out of the start page, or with reduced motion or a browser that cannot animate, the flat map stands and the page calls `flyTo` with `map` and `onHouse`. Where the 3D has to go (no house, the graphics card is gone, a flight over its limit) the page fades it out over the flat map (350 ms, at once with reduced motion)
- `prepare(flat)`: the page hands over every added flat whose house the register gave. The world builds it while the camera stands, so that `flies` is true at the tap. It prepares no more added houses than it keeps on the graphics card (3)
- `setFloorSign(flat, facts) -> boolean`: `listed` is the floor as the listing names it (0 is the ground floor, so "5. OG" is 5), `register` the city's number of floors above ground, the ground floor included. When `listed >= register` every level from `register` up to `listed` is drawn as its own block of 2.8 m on the house's top, pale grey with a thin grey outline, or red when `colour` is `"red"` (the listing check says red only beside a hard sign), the listed one stronger and more heavily outlined than those below, and it returns true. A stack that would reach up under the controls makes the camera of the layer "ghost" step back until it holds all of it. That camera also leaves room left of the house, where "City: 3 floors" stands beside the front corner of the real roof; "Listing: 5th floor" stands left of the same corner, level with the listed block and at least a name's height above the city's name (also where that lifts it over the block, on a house that is small in the picture or seen from the city). The house's name stands above both. On a phone the camera of this layer and of the City view moves the picture down (and to the right) until the listing's name has room above the city's name under the top edge; where the sheet leaves too little height for three names (a phone on its side) the house's name is left to the panel. The world names them "City: 3 floors" and "Listing: 5th floor" in the picture (`onLabels`); the page gives the canvas the same words for a screen reader while they are drawn (not in the Flat view, where only the rooms are drawn) (`floorWords` in `js/world/labels.js`). The page passes only what the listing check's floor sign says, or null
- Invariants: the page works without it (no WebGL: a flat map picture). The flat map asks for nothing: it is drawn from what the page holds, also for a flat that came back from the browser's storage. Reduced motion: the picture changes at once. No frame over 50 ms after loading on a phone
- Fixture or mock: the prototype's `world.js` stands in until the lane lands
- Change log: 2026-12-25, `showWall` and `walls` (D-018, D-019). 2026-12-25, `names` beside `walls`: the 3D names the walls as the panel does (D-019). 2026-12-25, `flyTo(flat, { map, onHouse })` and `flies(flat)`: the flat map stands until the 3D is ready. 2026-12-27, `setFloorSign` draws one block for each missing floor and names both figures (order of 27 December, F3)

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

## Rent check

- Owner lane: check (`sites/flatwing/js/rent.js`, `sites/flatwing/js/rent_sources.js`), read (`sites/flatwing/data/baked/mietspiegel2026.json`)
- Consumers: page (`js/rent_agent.js`, `js/ui/rent_desk.js`, `js/ui/views/rent.js`), the agent `rent_checker` (`agents/rent-actions.js`), the bridge read `rent_check`
- Shape of the input, every key optional: `{ cold_rent, area, wohnlage: "einfach"|"mittel"|"gut", part: "West"|"Ost", built, building: "one_or_two_flats"|"terraced", price_fixed, wc_outside, central_heating, bath, furnished, exceptions: [id] }`. `built` is a year, or `{ from, to }` for a span that somebody named, or a list of spans when only the mix of the street block is known. null in `from` or `to` is an open end. A list always leaves `built` missing
- Shape of a rent figure: `{ eur_month, eur_m2, rows, pages, source, date, link }`. `eur_month` is in whole euros for this flat's size, `eur_m2` has two decimals, `pages` are printed pages of the brochure
- Shape of `rentCheck(input, table)`: `{ ok: true, settled, rows, asked: { eur_month, eur_m2, area }, range, distance, ten_percent, deduction, unknown: [{ what, reason }], missing: [{ what, who, why }], notes, help, input }`. `range` is `{ low, middle: { from, to }, high }` in rent figures, over all rows that could apply. `distance` is `{ position: "above"|"inside"|"below"|"depends", over_high, under_low, over_middle, says }`, each distance `{ from, to }` in euros a month, the best and the worst case. A negative `over_middle` is below the middle. `ten_percent` is `{ low, middle: { from, to }, high, over, over_middle, exceptions: [id], rule }`: 1.1 times the range, and how far the asked rent is above it. `asked`, `distance` and the two `over` are null without a cold rent
- A check that cannot be done: `{ ok: false, reason, out_of_scope: [{ id, says, page }], missing, help, input }`
- Shape of `whatChanged(before, after)`, two results of `rentCheck`: `{ answers: [{ what, before, after, says }], rows, range, over_high, over_ten_percent, narrowed, settled, still_missing }`. `rows`, `range` (`{ low, high }`), `over_high` and `over_ten_percent` are each `{ before, after }`, null on the side of a check that could not be done
- Also in `rent.js`: `rowsFor(input, table)`, `missing(input)`, `outOfScope(input)`, `exceptions()`, `classesFor(built, part)`. `loadTable(get)` in `rent_sources.js` gives the table
- Shape of `wohnlageOf(address, { get })`: a city figure with `value: { wohnlage, part }`. `address` is one that `findAddress` gave
- Shape of `builtOf(address, { get })`: a city figure with `value: { houses, counts: [{ from, to, houses }], built, classes: [{ from, to, part }], predominant: { from, to, houses }, limit }`. `built` goes into `rentCheck` as it is. `limit` is shown next to it
- Shape of `askingRents(district, { post, visit })`: `{ existing, new_building, year, year_complete, data_as_of, source: "GUTHMANN®", link }`, `existing` and `new_building` each `{ eur_m2, offers }` or null, or `{ reason }`. `post` is `fetch`. `visit` is an object that keeps the server's district ids for the open tab; without it the module's own is used
- Invariants: code does all arithmetic, the same input gives the same output, and nothing here is a verdict. `askingRents` is called only after the visitor agreed on the consent card. It sends the district's id and nothing else about the flat, never throws and never tries again on its own. GUTHMANN is a public source, not a partner: its answers are not baked, not stored and not logged, and only the named numbers and dates are read. The same holds for the two reads that a model may make itself with the visitor's own AI key (`js/mcp_guard.js`): it gets `{ success, data: [{ ortsteil_id, ortsteil_name }] }` with names in our spelling (`readDistricts`), or the shape of `askingRents` (`readMarket`), or one of our sentences, never a text or an error message of the server. An asking rent is not the comparative rent and never enters `rentCheck`
- Fixture or mock: `sites/flatwing/tests/fixtures/rent/`. `asking_rents_invented.json` is invented
- The table's header also holds `in_force_source`, `footnotes` (`[{ mark, built_from, part, page, says }]`) and `deduction` (`{ eur_m2, page, qualified, says }`). `mietspiegel2026.js` is the same table as a module, written by the same bake, so that the page needs no request for it
- On the page, kept on the flat: `got.built` (a year), `got.furnished` and `got.exception`, each with its source as every answer; `"visitor"` is the visitor's own word and never replaces an owner's answer (BH-012). The assistant's `rent_note` takes `who`, `"visitor"` (the default) or `"owner"` (only when the visitor pasted or quoted a reply, then the source is `"message"`), and its confirm card says which. A later answer replaces one from a source trusted as much or less: `site`, `card`, `message`, `visitor`, `trial`, from most to least. `rent_news` is the one line that says what the last answer changed. It belongs to the step that made it: the next step takes it away, because the Undo beside it is the page's one Undo, and `rent_ask` and `rent_note` tell it only when their own call made it. `flat.city.place` and `flat.city.ages` are the figures of `wohnlageOf` and `builtOf`. A year in the listing (`listedYear`) counts only on a line that is only "Baujahr: NNNN" or "Year built: NNNN" (the year may stand on the next line), or in a clause that begins with the house itself ("Baujahr des Hauses", "The house was built in", "Das Haus wurde NNNN gebaut") and holds no word for equipment or work and no other year. A line below a bare heading such as "Heizung" does not count, and two different years are none. It is said to be "not checked", never hides the field for the year, and gives way to any person's answer. Where the city's block has no house of that year, `built` is the list of the block's spans and that year, so the range is for both; a year after the table's end adds no row, and then the tile says "needs the year built". `state.rents[id]` holds the consent card and the answer of GUTHMANN: one question for each flat and visit. A server that was not reached or did not answer in time is no answer: the button shows again, and only a press on a new card asks
- The model never gives a figure: every rent action returns `say`, sentences that code wrote. In a turn in which a rent action spoke, `guardTurns` drops each sentence of the assistant's answer with a figure that is not, digit for digit, in one of three places, and puts the first two code sentences there: the `say` of the same turn, the texts of the exceptions that the page holds, and the number fields of what other tools gave back in that turn (never their text, which can hold the words of a listing or of another site, and never a figure that the model sent itself). It compares figures, not their meaning: a sentence that uses a right figure for a wrong thing passes, so the page's own result card stands under every such answer
- Change log: 2026-12-25, new: the engine of the rent check, without a page and without an agent. 2026-12-25, the page, the agent, the header's footnotes, deduction and source (plan part C)

## Monthly cost from a listing's lines

- Owner lane: check (`sites/flatwing/js/cost.js`), read (the lines are read by `js/read_input.js` with `js/cost_lines.js`)
- Consumers: the tile, the panel, the page's own answers, the assistant's figures, `get_comparison`
- Code adds; the model never produces a figure. The source line is "This page: added from the listing you pasted (not checked)"
- Rent or cost: a line whose label names a cost (Nebenkosten, Betriebskosten, NK, BK, Umlagen, Heizkosten, Heizung, Warmwasser, service charges, utilities, heating, hot water) gives a cost. "warm" and "kalt" there describe the cost and are never a rent. A warm rent comes from a rent's own words: Warmmiete, Gesamtmiete, Bruttomiete, Miete warm, Miete inkl. NK, warm rent, total rent, rent including, or "900 € warm" beside no cost
- Every euro figure on a cost line counts, except a deposit, a rent and a price per area. The same figure said twice in the same words counts once. There is one sum only with one cold rent, one figure for the service charges and at most one for heating, each in words the page knows. Else the page shows the parts as read, the sentence "The listing does not say clearly what a month costs in all." and a range whose top is the cold rent plus all cost figures. A cost given as a range ("100 to 150 €") gives no sum
- With separate figures for the service charges and for heating there are three outcomes. Heating is left out of the sum only when a clause is exactly a shape of `INCLUDE` in `js/cost.js` and nothing else about heating contradicts it; the panel then names the heating figure as already in the service charges. It is added for a shape of `EXCLUDE`, or when nothing ties it to the service charges. Every other wording is unclear: no single sum, only the parts, the sentence "The listing does not say clearly whether heating is in the service charges." and the range, and the flat is not ranked for a low monthly cost
- Invariant: no month the page shows, as one figure or as the top of a range, is below the cold rent plus every cost figure, or below the cold rent plus the service charges where a clause is exactly an include shape. A property test builds whole listings (`flows/pr25_fix3.test.mjs`)
- Invariant: with a heating figure, a single sum is never below cold rent plus service charges plus heating unless the clause is exactly an include shape. A property test builds the clauses (`flows/pr25_fix2.test.mjs`)
- A listing's own warm rent is shown as the listing's total beside the page's sum or range; it never replaces them silently
- On a line with several figures, each figure stands with the word beside it. Where the figures come first ("700 € kalt + 230 € NK = 930 € warm"), what follows "=" is a total of what stood before it and is never one more cost; where the labels come first, a label before "=" owns the figure behind it ("Nebenkosten = 400 €" is a cost). Behind a rent label the parts may stand figure first ("Kaltmiete 700 € zzgl. 150 € Nebenkosten zzgl. 80 € Heizkosten"). "NK" and "HK" are the short labels of the service charges and of the heating
- Reading is linear in the length of the text: every pattern of `js/cost_lines.js` that begins with a run of letters is anchored where a word starts, and a test reads 20,000 letters in under 2 s
- A warm rent that the page does not use is named with the reason. Where it is the cold rent with the service charges and a heating figure stands beside them, the page says that the listing does not say clearly whether that figure is in them, and shows both sums as the range; it does not call such a warm rent too low
- A rent that its own label calls "with service charges" and no more ("Miete inkl. NK: 850 €", no word of heating or warm on that line) is no warm rent. With a heating figure beside it the page cannot know whether that figure is in it: no single month, the two parts ("Rent with service charges", "Heating"), the sentence that the listing does not say so clearly, and both sums as the range (`grossOnly` and `sumOf` in `js/cost.js`, `gross` in the fields of `js/ui/store.js`)
- Open (PARKED.md): a listing without a heating figure still gets the older estimate with Berlin averages, which does not use the listing's own service charges. It is not shown where it would be below the cold rent plus the costs the listing names
- Change log: 2026-12-25, new. 2026-12-25, every figure on a cost line counts, and a warm rent that is too low is not used

## rent_check (shared read)

- Owner lane: integration (`sites/flatwing/agents/rent_facts.js`)
- Consumers: any other site
- Shape: request `{ address, area, cold_rent, built? }`: an address as for `address_facts`, the size in m², the cold rent in euros a month, the year built if known. Flatwing answers `{ ok: true, address, result, say, location: { wohnlage, part }|null, missing: [{ what, who, why }], exceptions: [{ id, paragraph, link }], sources: { table, location, block_ages }, last }`. `result` is `{ range, position, over_high, under_low, over_middle, ten_percent, settled }` in the shapes of "Rent check", a figure being `{ eur_month, eur_m2, rows, pages }`; it is null with a `reason` when the table is not for this flat. Each source is `{ source, date }`, with a `reason` when it gave nothing. A refusal is `{ ok: false, reason }` or `{ ok: false, reason, matches }`, in the same cases as `address_facts`, and for a size, a rent or a year that is none
- Invariants: a read, `availability: "bridge"`, shared with `["*"]`. It reads no flat of a visitor and keeps nothing. Only the city is asked, never GUTHMANN. `last` is always "A reason to ask, never legal advice or a verdict." The page's own agent has an action of the same name with other input (`{ flat }`); it is local and never shared
- Fixture or mock: `sites/flatwing/tests/fixtures/rent/`
- Change log: 2026-12-25, new

## Directory and peer client

- Owner lane: tasks (`sites/flatwing/data/directory.json`, `sites/flatwing/js/directory.js`, `sites/flatwing/js/peer.js`, `sites/flatwing/scripts/build_directory.mjs`). Quân approves every line of the directory (D-022)
- Consumers: page, the agent actions, the deploy check
- Shape of a line: `{ name, kind: "landlord"|"answers"|"guide"|"desk", domain, page, source, checked_by, date, demo, local, public }`. `page`, `demo`, `local` and `public` are optional. `sites/flatwing/data/README.md` says what each means
- Shape of `directory.list()`: the good lines, each with `agent`: whether the site can be asked. A wrong line is left out on the page and stops the build. `lineOf(test)` finds a line that was already read and loads nothing
- Shape of `askPeer(line, read, args)`: the cleaned reply, or an error. An error with `says` carries a sentence of ours for the visitor
- Order: consent first, then the site's manifest (no cookies, no redirect, 64 kB), its bridge, "catalog", and only then "execute". 10 seconds for everything. The manifest must name the network of `page` and list the read in `actions.agentTools`. The catalog must give the read the effect "read" and need no input that is not sent. Otherwise nothing is executed
- A reply is first reduced to the fields the page uses for that read; a field the page does not use takes no room. What is left is cut to texts of 600 characters, lists of 50 (whole entries are dropped, never half of one), 6 levels and 8,000 characters as JSON, and a cut is said on the panel and to the model. Control characters go, a text in the form of a date that no calendar has becomes null, and a source address that is not http or https becomes empty
- Invariants: a site is asked only by its line, never by an address from a listing, a reply or a typed line. The consent card is built from the line, and nothing of the site is read before "Send it". Only lines of kind "landlord" reach `climb()`. Answers reach a flat only through `settle()`
- Files made from the directory: connect-src and frame-src in `_headers`, `allowed_peers` in `agent-manifest.json`, `links.json`. Run `node sites/flatwing/scripts/build_directory.mjs` after a change; `--check` only compares
- Fixture or mock: `sites/flatwing/flows/peer_stand_in.mjs`
- Change log: 2026-12-25, new. It replaces `js/ui/partner_config.js` and the addresses in `js/ui/partners.js`

## Trial way, registration guide and landlords desk from Flatwing

What the page asks of three sites beyond a flat's company, each through `askPeer` and only after "Send it".

- Owner lane: integration (`js/ui/dom.js`, `js/ui/partners.js`, `js/ui/store.js`, `js/ui/assistant.js`, `js/ui/views/{start,after,fit}.js`, `agents/site-actions.js`)
- Consumers: the answers site (the way back), the page's assistant
- Way there: "Try it as the owner" on the start screen opens `/#trial=WS-103` at the origin of the directory's line of kind "answers". In the same tab while the visitor has done nothing in it, and in a new one once they have changed anything (a flat of their own, or an answer, wish or floor on a sample flat). The directory is read at the press
- Way back: `/#card=<code>`, where the code is `FW-` and four of A to Z and 0 to 9 and nothing follows. The sample flat WS-103 opens with the consent card for that code, nothing is sent, and the fragment goes from the address. Any other fragment does nothing
- Source "trial": an answer card with `trial: true` is kept with `source: "trial"` and the label and name "trial card, not a real owner". It moves the ranking like a card and Undo takes it back. It ranks below every real answer in `settle()` and above the words of a listing. `get_comparison` lists its facts for a flat under the key "trial card, not a real owner". An answer about the rent (`built`, `furnished`, `exception`) keeps that label in the rent panel, on the result card and in `say` ("This check uses the answer of a trial card, not a real owner.")
- `ask_registration_guide({ group, activity })`: group is `non_eu`, `eu` or `ch`, activity is `employee`, `student`, `self_employed` or `other`. Returns `{ ok: true, says, deadline, documents, sources: [{ title, url, site }] }` or `{ ok: true, says, applies: false, why_not, sources }`
- `check_landlord_contact({ company, value })`: returns `{ ok: true, says, answer, sentence, remember, sources: [{ url, site, date }], contact_pages }`, or `known: false` with `companies`
- `get_landlord_facts({ company })`: returns `{ ok: true, says, name, statements: [{ about, words, source, date }], flat_search, contact_page, remember }`, or `known: false` with `companies`
- A refusal is `{ ok: false, reason }`. While the desk's line says `"public": false` both desk actions answer "The landlords desk is not public yet." without a request, and the panel offers nothing
- Agents: the three actions are "irreversible", so that the page's dialog opens, and belong to the sub-agent `other_sites`. The front agent has that one tool
- "Really on offer?": a listing or a pasted reply that names one of the six companies and holds a link, an e-mail address or a domain gets at most three offers "Check this address with the landlords desk"
- Invariants: a card is built from the directory's line. The address is never opened or fetched. Other sites' words are data and shown as text, a source is a link only when it is a web address, and its host stands beside it. "not_listed" always comes with "a reason to ask, never a verdict". No answer of the desk or of the guide changes a flat or the ranking
- Fixture or mock: `sites/flatwing/flows/plan_b_wave2.test.mjs`
- Change log: 2026-12-25, new. The desk's line in the directory is public since 25 December 2026

## A partner's agent network (free questions)

- Owner lane: integration (`flatwing.hocon` other_sites and link_labels, `guardPartners` in `js/ui/turn.js`, `keptBack` in `js/ui/turn_consent.js`, `js/ui/views/exchange.js`)
- Consumers: the answer panel and our agent other_sites
- Order: the kit's card (no "Always allow", the whole request), then the partner's files and bridge, then its agent in this browser. 45 seconds for all of it. One call for one question of the visitor
- What leaves: the request text alone. `keptBack(request, state)` returns why one stays here: over 300 characters, a number (a run of three or more digits outside the open flat's own reference, address and postcode), an @, or the name, street or reference of another flat. Then no card is shown, `AssistantMount.consent` throws with a `toolResult` that gives the model that reason, and no partner is tried again in that turn. After a turn in which a partner answered, the kit's history keeps a fixed line in place of the answer
- What comes back: `plainWords` of `js/peer.js` over each part (plain text, a table row as a plain line), at most 1,500 characters in all (`quotedWords` in `js/ui/turn.js`), given to our model as a quote. The page's block: `{ name, host, question, words, at }`, or `line` in place of the words. After an answer no action of ours with an effect other than "read" runs in that turn
- Fixture or mock: `sites/flatwing/flows/a2a_stand_in.mjs`
- Change log: 2026-12-27, new (order item F1)

## What the page keeps on the device

- Owner lane: integration (`sites/flatwing/js/keep.js` the storage and the shapes, `js/ui/remember.js` what comes back and what is asked again, `js/ui/views/keep.js` and `js/ui/views/device.js` the words)
- Consumers: page. Nothing of it leaves the browser: no cookie, no account, nothing on a server
- Keys: `flatwing-tab` in sessionStorage while the visitor has not said yes, `flatwing-device` in localStorage after his yes. One of the two at a time, both with the same entry. `flatwing-free-used-up` in sessionStorage: the day on which the relay said that its free amount is used up. The houses around looked-up addresses stay in the Cache API (`flatwing-buildings-1`, 30 days, `js/world/kept.js`). `flatwing-forget` in localStorage: the time of the last "Forget everything", in milliseconds, and nothing else; it stays there. `flatwing-forget-seen` in sessionStorage: the last such time that this tab knows of
- Several tabs (the rule stands in the head comment of `js/keep.js`): the yes belongs to the device. A tab without it never writes or removes `flatwing-device`; it takes over the yes and the flats at the storage event or at its next save. A tab with the yes reads the entry before it writes and joins the two flat by flat: each flat carries `born` (its own mark) and `changed` (a time), and the newer change of one flat wins whole. City figures that only one side has are kept, wishes merge one by one, waiting questions are put together. A removed flat is noted in `gone` (at most 500) and stays removed; only Undo in the tab that removed it brings it back. Forgetting is its own signal, the key `flatwing-forget`, written after the entry is gone: only that wipes other tabs, with their flats, open questions and the AI key of the tab. A tab that missed the storage event (frozen, discarded or in the back/forward cache) compares the time at load, at `pageshow` and before it saves: what it holds from before that time is wiped as for a forget, it says so, and it writes nothing of it back. A yes given after that time is kept as usual. An entry that is merely missing wipes nothing: the tab keeps what it shows until it is closed and says that it no longer remembers
- Shape of the entry, version 1: `{ v: 1, written, remember, later, at, next, wants, flats, plans, put }`. `written` is the day it was written, `remember` the day of the yes or null, `later` that he pressed "Not now", `at` the flat that was open, "list" or null, `next` the next flat number
- `flats`: his own flats that have an address or a listing. Of each: the name, the listing text (at most 5,000 characters, the page's own checks read it each time), rent, size, numbers, address, `fix` (his floor, his wall, what he corrected), `got` with source, label and date, the replies he pasted, what a company said, the signs he dismissed or confirmed, `city` with source and date of every figure, and `read`, the day on which all of the city's figures were read. `open` and `closed` hold only the names of the questions; `withQuestions` in `js/ui/store.js` makes them anew. The houses are packed as whole millimetres
- `unread`, on a flat (his own or a sample): the replies he pasted that still wait for his yes ("I read: ... Right?", D-026), each as `{ fact, words, date, no }`: the question it answers, the pasted words, the day, and whether he said no. They are the same kind of text as the replies kept above, shown as "not read yet" after a reload and offered for reading again; a value a model read is NOT kept, only the words. They go when he says yes (the reply then stands with the replies), picks the answer himself, removes the flat or forgets everything.
- `plans`: the rooms, walls and openings the plan reader measured, as numbers
- `put`: `[{ flat, fact, to, date }]`, to whom a question went: `{ kind: "site", name, domain }`, `{ kind: "card", code }` or `{ kind: "message" }`. A question counts as open until an answer stands in `got` (`stillOpen`). Only the page's own questions are noted, not one in the visitor's words
- "Start over" is not "Forget everything". It clears this comparison (flats, wishes, answers, plans, open questions) in one step that Undo takes back completely until the page is reloaded or closed; the yes stays. The cleared flats leave the entry and are noted in `gone` like removed ones, so other tabs drop them; Undo takes those notes back and the flats return there too. It also takes the kept houses away, which are read again when needed
- Never kept: an AI key, a picture of a plan, a conversation with the assistant (typed or answered), the page's notices, the samples, what a consent card showed. The kit keeps the visitor's AI key for the tab itself (`nsweb-` keys): it is no part of the entry
- What is read back is data from outside. Every field has a shape in `js/keep.js`; one that does not fit is left out, as is a flat whose screens cannot be drawn. Another version, broken JSON or an entry over 4,500,000 characters counts as empty. A new field of a flat or of the state is NOT kept until it gets a shape there. A small new city figure (`{ value, source, date }`), a new answer in `got` and a new value in `fix` have general shapes already
- Invariants: a reload asks nobody, not even this page's own server for a flat whose figures are there. Asking again needs "Check now?" and then one yes for each site. Figures older than 30 days are read again only at a press. Browsers that block or fail with one of the two storages keep nothing, and the page says so once. "Forget everything on this device" takes away every key that begins with `flatwing-`, `nsweb-` or `nsdeploy-` in both storages (only the two times of the forgetting are written afterwards), the kept houses, and what the open tab holds: the asking rents, GUTHMANN's list of districts and the address that "Try again" would send. A runtime that holds the visitor's key is stopped first, also in the middle of a turn: the key is taken from the engine and its model clients, a model call on its way is aborted and no later one is made, the turn can run no action of the page and gets no yes to a card, and nothing it still writes is shown or kept (`stopper` in `js/ui/assistant.js`; a request to another site that is already on its way, which carries no key, is not called back). None of it calls a model
- The rent check runs again by code: `again.rentCheck` in `js/ui/remember.js` is `rentLines(before, after, flatId) -> [lines]` of `js/ui/rent_desk.js`, set by `js/ui/dom.js`. After an answer it gives the line of the rent panel (`rentChange`), after the city's figures were read again what is another one now, such as the location class (`rentReread`). Its lines stand with the others
- Of the rent check are kept: `got.built`, `got.furnished` and `got.exception` with source, label and date, only with a value that `rentValue` allows; `city.place`, one of the three classes and the two parts; `city.ages`, of which only the counts are read back and `blockAges` makes the rest anew. Not kept: `rent_news` (its Undo is gone after a reload) and `state.rents` with GUTHMANN's asking rents and list of districts (nothing beyond the open tab)
- A trial card's answers keep their label and are kept for 24 hours from the date the card gave, or for that day (UTC) where it gave only a day. After it the answers, what they set in `facts` and the note in `put` are left out, on reading and on writing, and the questions are open again. The open tab shows them until it is closed or reloaded
- Not kept of the other sites: the landlords desk's answer (`state.desk`), the registration guide's (`state.after`) and an open consent card (`state.card`)
- Fixture or mock: `sites/flatwing/flows/remember.test.mjs`, `sites/flatwing/flows/integrate_2.test.mjs`
- Writing: `read` of a flat is set only when every source answered; a flat with a failed source offers the re-read at the next visit. A night figure whose road question failed (`calculated: null`) is such a failure: the old night figure stays and the page names the roads. A source that answers with nothing for this place has answered: the old figure stays, the page says that the city has nothing here now, and `read` is set. An entry that would be over 4,500,000 characters drops what can be read again first (the houses' ring, then other city figures) and the page says once whose figures it could not keep; the visitor's own answers are never dropped silently. The entry holds at most 60 flats with their plans and 500 notes in `put` (`MOST_FLATS`, `MOST_PUT`): `write` keeps the newest of each, those at the end, and the page says once that older ones are not kept. An entry with 60 flats that lacks a flat of another tab is not written over for that alone, so two tabs do not answer each other for ever. Nothing that looks like a key is written: in every text field of the entry, what starts like a key of a known provider (`sk-`, `tk-`, `otk_`, `AIza`, `AQ.`, `gsk_`, `xai-`, `hf_`, `pplx-`, `r8_`, `ghp_`, `github_pat_`, with at least 12 characters after it) or follows `Bearer` (at least 16), and any run of 32 or more of `A-Z a-z 0-9 _ - .` with letters and digits, is replaced by `[left out: looks like a key]` (`noKeys` in `js/keep.js`). The long-run rule leaves alone web addresses, account numbers in IBAN form and names whose parts between `-`, `_` and `.` are words or numbers; a number of the address register is not touched. The open tab keeps the text as typed
- Change log: 2026-12-25, new. 2026-12-25, the rule for several tabs, the forget signal, `born`, `changed` and `gone`, and when `read` is set (review of pull request 23, fix round 1). 2026-12-25, `flatwing-forget` stays as the time of the forgetting, `flatwing-forget-seen` and "Start over" with its Undo (fix round 3). 2026-12-25, the rule for what looks like a key, a failed road question, a source with nothing here and the kit's `nsdeploy-` keys (fix round 2) 2026-12-26, `unread`: a pasted reply that waits for the yes (pull request 31, D-026).

## Landlords desk

Two shared reads of `sites/landlords-desk` ("Berlin landlords desk (unofficial)").

- Owner lane: owner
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

## Trial cards and card pages

Between `sites/answers` and the Flatwing page: "Try it as the owner", and a page for every answer card.

- Owner lane: owner (the answers site)
- Consumers: page, any other site or agent
- Trial form: `/#trial=WS-103` on the answers site opens the trial form. The value is exactly `WS-101`, `WS-102` or `WS-103`; anything else is ignored and the normal form shows
- Way back: the done screen of a trial links to the Flatwing page with `#card=<code>`, such as `#card=FW-7K2M`. A code is `FW-` and four of `23456789ABCDEFGHJKMNPQRSTUVWXYZ`. Flatwing's address is one of two constants in `sites/answers/public/flatwing.js`: `https://flatwing.pages.dev/`, or `http://localhost:8080/sites/flatwing/` when the answers site itself runs on this machine
- `check_unit` of the answers site: a known trial card also has `trial: true`. A real card does not have the field. Nothing else in the shape changes
- Rent answers of a card, all optional, on the real form and on the trial form: `built` (the year as a whole number, 1850 to this year), `furnished` (`"yes"|"no"`) and `exception` (`"none"`, `"first_use"`, `"full_modernisation"`, `"previous_rent"`, `"modernised"`, `"temporary"`, `"landlords_home"`, `"welfare"` or `"dormitory"`). They stand in `answers` next to the other keys, in `check_unit` and on the card page. A card with only rent answers is a valid card. Any other key or value is refused with a plain sentence. On both forms the three stand in a block that is closed behind its heading; closed and empty it sends nothing, and closed with an answer its heading says how many it holds
- Consent: both forms say at the switch, in two short lines per language, who can see the answers (anyone with the code and the number), for how long (30 days, one day for a trial) and that the private address deletes the card. A third short line per language says what is stored (the number, the answers, the time) and that the name and the address are not. Right under the switch a closed "What is stored" holds the full sentences: what is stored (the listing or sample number, the answers, the time), for how long, who sees it and how to delete it sooner (the private address, shown once). The consent is what a person sees at the switch (the heading and the short lines) together with those full sentences. The versions are `CONSENT_VERSION` `2026-12-25-3` and `TRIAL_CONSENT_VERSION` `trial-2026-12-25-4` in `sites/answers/public/questions.js`; a changed text needs a new version, and a stored card keeps the version it was made or last changed under
- Card page: `/c/<code>#<listing number>`, such as `/c/FW-7K2M#WS-103`. Without the number the page asks for it. The page is for people; an agent uses `check_unit` with `{ code, ref }`, and the page shows that call
- Expiry: every counted call (a read of a card, on the site or on its page, and a new card) first deletes all expired rows. Nothing runs on a timer: with no counted call at all, an expired row stays in the store, never readable, until the next one
- Limits per address and day (UTC): 30 new real cards, 30 new trial cards, counted apart, and 200 reads
- Invariants: a trial is made only for the three sample numbers, ends 24 hours after it was made, and is marked by its consent version (`trial-` in front). A change never extends it and never turns it into a real card. Real cards keep consent, 30 days, the delete key and the label "by message, not checked". The page shows nothing about a card without the right number, and a wrong code, a wrong number, an old card and a deleted card give the same answer. The number on the page stands after # and in the body of a request, never in an address that a server logs. Flatwing sends no link to an owner
- Fixture or mock: `sites/answers/tests/trial_card.test.mjs` and `sites/answers/tests/card_page.test.mjs`
- Change log: 2026-12-25, trial cards, `trial: true` and the card pages added. 2026-12-25, the rent answers `built`, `furnished` and `exception`; an empty or malformed number typed on the card page is asked for again. 2026-12-25, the rent block is closed by default, and both consent texts were completed, with new versions. 2026-12-25, the consent at the switch is two short lines per language and the full sentences, unchanged, stand behind "What is stored"; the line under the rent heading is gone. 2026-12-25, both consent versions are new again (`2026-12-25-2`, `trial-2026-12-25-3`), because the words a person sees at the switch changed. 2026-12-25, expired cards are deleted on every counted call, and trial cards have their own daily limit. 2026-12-25, the switch says again what is stored and that the name and the address are not, so both consent versions are new (`2026-12-25-3`, `trial-2026-12-25-4`)

## Claim from a listing

One thing a listing says about its flat, or asks of the visitor. F1 reads the claims; F3 and F4 start from them (`docs/agent/FUNCTIONS.md`).

- Owner lane: read
- Consumers: check, world, integration, measure
- Shape: one claim is `{ quote, kind, place, result?, source?, date? }`. These six fields and no other. Two claims with the same `quote` and `kind` are one claim. The reader's whole answer is `{ claims: [claim], by: "model" | "page", why? }`: `by` says who read the listing, and `why` is one plain sentence when the page's own reader did the work
- `quote`: the exact words from the listing. Set by the listing reader (the model, or the page's own reader). Code in lane read keeps a claim only when its quote stands in the listing's text letter for letter; a run of spaces and line breaks counts as one space
- `kind`: one word of the closed list below. Set by the listing reader. Code in lane read drops a claim of any other kind
- `place`: a place on the building from the closed list below, or `"about you"`. Set by the listing reader. Code in lane read keeps it only when the table allows it for this kind, and else sets the first place of that kind
- `result`: `"fits"`, `"differs"`, `"ask"` or `"too early"`. Set by code in lane check, never by the model. A claim that is not checked yet has no `result`. A result that a model gives is thrown away
- `source` and `date`: the source and the date of what the claim was held against. Set by code in lane check, together with `result`. The source is named in the words the page already uses for that figure; the plan is `"your floor plan"`, a wish is `"your wish"`, the stage table is the file and page of its row. An unknown date is `date: null`, as in "City figure". A claim with `"ask"` that was held against nothing has neither
- What the four results say. `"fits"`: what the claim was held against agrees with it. `"differs"`: it clearly says something else. `"ask"`: the page holds nothing to hold against it, or what it holds cannot decide; it is a thing to ask the owner. `"too early"`: the listing asks for a thing that the stage table does not allow at the stage `"viewing"`
- Code reads the figure from the quote (72 from "Wohnfläche: 72 m²"). The model gives no figure
- "Not known" is valid: the reader may give no claim for a kind, and lane check may give `"ask"`. Nobody fills a gap with a guess
- Places on the building: `"flat"` (the flat's own storey), `"street side"`, `"yard side"`, `"roof"`, `"ground floor"`, `"building"` (the building as a whole). Not on the building: `"about you"`

| `kind` | What the listing says | `place`, the first is the default | Held against |
|---|---|---|---|
| `size` | the living area | `flat` | the plan |
| `rooms` | the number of rooms | `flat` | the plan |
| `floor` | the storey | `flat` | the city data (the floors of the building), the plan |
| `rent` | the cold rent, the warm rent or a monthly cost | `flat` | the visitor's wishes (a rent limit), the city data (the official range) |
| `heating` | the kind of heating | `building` | the city data |
| `year built` | the year the building was built | `building` | the city data |
| `balcony` | a balcony, a terrace or a garden | `flat`, `street side`, `yard side`, `roof`, `ground floor` | the plan |
| `quiet` | that it is quiet | `flat`, `street side`, `yard side` | the city data (the night noise) |
| `sun` | that it is bright or sunny | `flat`, `street side`, `yard side`, `roof` | the city data (the sun hours) |
| `way` | how near a stop, a train or the centre is | `building` | the city data (the stops and the trip) |
| `nearby` | shops, Kitas, a school or a park nearby | `building` | the city data |
| `pets` | whether pets are allowed | `about you` | nothing the page holds: always `"ask"` |
| `asks for` | a paper or personal data that the owner asks for | `about you` | the stage table ("What an owner may ask for, by stage") |

- How lane check decides: for `asks for`, the stage table alone: `"too early"` when its answer at the stage `"viewing"` is "not yet" or "never", `"fits"` when it is "allowed", `"ask"` when it is "not covered". For every other kind: `"ask"` when the page holds no figure of the named sources for this flat; `"differs"` only in a clear case; `"ask"` again when the figure cannot decide; else `"fits"`. Where a kind names two sources, the first that holds a figure for this flat decides. For the rent without a rent limit: `"differs"` when the asked rent is above the official range in every case, `"ask"` when that depends on something that is not known, else `"fits"`
- For `asks for`, a claim has no field for the thing that is asked for. The caller hands lane check the thing that F4 recognised for each quote, and the stage table: `data.things` (the quote, then the thing) and `data.mayAsk`
- Evidence for F3, from lane check: `{ quote, kind, data, source, date }`. `data` is one plain sentence of the page that says what the claim was held against ("The city's register has 3 floors for this building."). It exists only for a claim with `"differs"`
- Which statement the data fits (F3), from lane check: the listing's claim and the owner's statement about it are checked by the same code. The answer is `"the listing"`, `"the owner"`, `"neither"` or `"not known"`. An owner's answer with `known: false` is no statement: nothing is compared, and the same function gives `"does not know this flat"`
- Calls, lane read (paths under `sites/flatwing/`): `readListing(text, { model, onClaim?, clean? })` in `js/listing/read/read_listing.js` gives a promise of `{ claims, by, why? }`. `model(text)` is an async iterable of claims; when its call fails with `httpStatus: 429`, the free amount is used up and the page's own reader does the work. `onClaim(claim)` gets each claim when it arrives. `clean(text)` is the cleaning; a test may hand in a broken one. `readLink(text, directory)` in `js/read_input.js` gives `{ kind: "owner", line, ref }`, `{ kind: "portal" }` or `{ kind: "other" }`. The listing text of a file is `text` in the result of `readFlatFile(file, readers)` in `js/ui/read_file.js` (BH-250). `js/listing_pdf.js` has a function of the same name, `readListing(pages)`: it reads the facts of a PDF and is not this call
- Calls, lane check: `checkClaims(claims, data)` in `js/listing/check/check_claims.js` gives the claims with `result`, `source` and `date`. `data` is `{ city, plan, wishes: { rent_limit? }, things, mayAsk }`; the plan is `{ rooms, all_rooms_read }` or null. `evidence(checkedClaim, data)` in `js/listing/check/which_fits.js` gives the evidence or null. `whichFits(listingClaim, ownerAnswer, data)` in the same file gives one of the five answers above
- Calls, lane world: `pinsOf(house, floor, claims)` in `js/world/pins.js` gives `{ pins: [{ claim, at }], aboutYou: [claim] }`. `createClaimStops(house, floor)` in `js/world/claim_stops.js` gives `{ add(claim), tap(), tick(ms), camera(), labels() }`
- Calls, on the page: `search(state, { checkUnit, read })` and `gotClaims(state, flatId, { claims, by, why? })` in `js/ui/rows.js`; `claimsView(flat)` in `js/ui/views/claims.js`; `clearUp(state, flatId, quote, { ask, evidenceFor, whichFits })` in `js/ui/clear_up.js`
- Invariants: none
- Fixture or mock: `sites/flatwing/js/listing/read/fixtures/claims.json`, written with the BH tests of this contract and used by every lane that reads a claim
- Change log: 2026-12-31, new (D-061, D-068). 2026-12-31, the calls are named, `things` and `mayAsk` are handed in, and `"does not know this flat"` is the fifth answer of `whichFits`

## What an owner may ask for, by stage

The three-stage table of F4. Its rows come only from the two files of January 2026 that D-069 names: `OH_Einholung_von_Selbstauskuenften_Mietinteressenten_V2.pdf` (Version 2.0) and `OH_Einholung_von_Selbstauskuenften_Mietinteressenten_V2_Anhang.pdf` (its annex). It is guidance by the data protection authorities, not legal advice, and the page says so.

- Owner lane: tasks
- Consumers: check (the result `"too early"`), owner (the viewing window), integration, measure
- Shape: three stages in this order, exported as `STAGES`: `"viewing"`, `"wants the flat"` (the applicant says he wants the flat), `"chosen"` (the owner has chosen him). A closed list of things an owner can ask for, exported as `THINGS`. One row per thing: `{ thing, from, file, page }`. `from` is the first stage at which the thing is allowed, or `"never"`, or `"not covered"`. `file` and `page` say where the row stands in the two files. `mayAsk(stage, thing)` answers `{ answer: "allowed" | "not yet" | "never" | "not covered", from, file, page }`
- How code decides: `"allowed"` when `from` is a stage and `stage` is that stage or a later one. `"not yet"` when `from` is a later stage; the answer names that stage. `"never"`: allowed at no stage. `"not covered"`: the two files do not speak of it, and a thing that is not in the list is "not covered" too. The page then says "not covered", never "not allowed"
- Code decides, never the model. A model only recognises which thing of the list a text asks for
- The stage of a listing or of a pasted reply is `"viewing"`: nobody told Flatwing that a later stage was reached
- The rows: **TABLE TO FILL IN.** The next step of the contract pull request writes one row per thing here, each with its first stage, file and page, from `.claude/worktrees/_preview-keep/phase/dsk-table.md`. Until then this list is empty. Smoking is a row with `"not covered"`. An ID copy is not allowed at `"viewing"`, and its row names a stage only if the PDF names one
- Calls (paths under `sites/flatwing/`): `STAGES`, `THINGS` and `mayAsk(stage, thing)` in `js/tasks/stages.js`. `THINGS` holds at least `"name"`, `"contact"`, `"id copy"`, `"proof of income"` and `"smoking"`, and the rows use these words. An answer `"not covered"` may have no `file` and no `page`. `tooEarly(text, { model, rows? })` in `js/tasks/too_early.js` gives a promise of null, when the text asks for nothing, or of `{ lines: [{ thing, quote, answer, from, file, page, says }], note, noPraise }`. `says` is the line the page shows, `note` the sentence about guidance, and `rows` lets a test hand in an invented table. Lane check does not import the table: its caller hands `mayAsk` in. Lindenhof's viewing window names the thing of each field (`data-thing`), and its test asks `mayAsk("viewing", thing)`
- Invariants:
  - INV-001: Nothing an owner asks for is allowed before its stage, at every stage and for every thing. Test: `INV-001 walks the whole table of what an owner may ask for`
- Fixture or mock: none. The test reads `STAGES` and `THINGS` from the module in `sites/flatwing/js/tasks/`, so a new row is walked on the day it is added
- Change log: 2026-12-31, new (D-069). 2026-12-31, the calls are named

## Owner agent's answer

What the agent of an owner's site gives back when Flatwing asks it for the visitor: F2, F3 and the owner's part of F5. The sample owner is Lindenhof Homes.

- Owner lane: owner
- Consumers: check, tasks, integration, measure
- Shape: for a flat the owner does not know, `{ ref, known: false }` and nothing else. For a flat it knows, an answer to a question (F2, F5): `{ ref, known: true, answer, condition?, rule, question?, by, as_of }`. Or a statement about a claim (F3): `{ ref, known: true, statement, kind, onward?, by, as_of }`
- `answer`: `"yes"`, `"yes if"`, `"no"` or `"a person must answer"`. Each house rule of the owner holds its own answer. The model reads the question and picks the rule; code of the owner's site takes the answer from that rule. The model does not set it
- `condition`: with `"yes if"` always, with the other three never. It is the condition in the rule's own words
- `rule`: the house rule the answer rests on, quoted word for word from the owner's house rules. Always there with an `answer`. A question that no other rule covers gets `"a person must answer"`, with the rule that says who answers then
- `question`: at most one question back to the visitor, one sentence, never a list. The answer to the visitor's reply carries no `question`
- `statement`: what the owner says about a claim that was sent with its evidence, in one sentence. `kind` is the claim's kind. `onward` is `{ by, as_of }` when the owner asked another company for it: for heating Lindenhof asks Spree Heat (`building_status`), and `onward.by` is `"Spree Heat"`
- `by` is the owner's name, `as_of` the day of the answer. Every answer keeps both
- "Does not know this flat" is a true answer of its own: `{ ref, known: false }`, as for WS-102. It carries no answer, no rule and no statement, also when evidence was sent. The page shows "Lindenhof does not know this flat" as the result, and no contradiction is made from it
- What crosses to the owner: the flat's reference, the visitor's question in his own words, for F3 the claim's quote with its evidence, and the visitor's reply to a question back. Never a name, an email address or a phone number. BH-031 holds as it is
- Calls, at the owner (`sites/lindenhof/`): `HOUSE_RULES` in `house-rules.js` is a list of `{ text, answer, condition?, fallback? }`; one rule is marked `fallback: true` and says who answers when no other rule covers the question. `answerQuestion({ ref, question, reply? }, { model, rules? })` in `owner-answer.js` gives a promise of an answer to a question; the model gives `{ rule, questions? }`, and code keeps the first question. `answerClaim({ ref, claim }, { model, askSpreeHeat })` in the same file gives a promise of a statement; `claim` is the evidence `{ quote, kind, data, source, date }`, and `askSpreeHeat({ building })` is asked only for a claim of the kind `heating`. `flatPage(url)` in `flat-link.js` gives `{ ref, known, text, building? }` for the link per flat
- Calls, at Flatwing (`sites/flatwing/`): `askOwner(flat, question, { consent, ask })` in `js/ui/ask_owner.js`; `ask` gets `{ domain, ref, question }` and nothing else, and only after the visitor's yes. `clearUp(state, flatId, quote, { ask, evidenceFor, whichFits })` in `js/ui/clear_up.js`; `ask` gets `{ ref, claim }`. `canRegister({ ref, group, activity }, { askOwner, askGuide, waitMs? })` in `js/tasks/register.js` gives a promise of `{ owner, guide, said? }`: `owner` is the owner's answer, `guide` is Ankommen's answer or null, and `said` says that Ankommen did not answer. `ownerAnswerView(answer)` in `js/ui/views/owner_answer.js` shows an answer
- Invariants: none
- Fixture or mock: `sites/lindenhof/tests/fixtures/owner_answer.json`, written with the BH tests of this contract and used by both sides
- Change log: 2026-12-31, new (D-068). 2026-12-31, the calls are named
