# Baked data

Files the page reads instead of asking a service.

- `streets.json`: every street of Berlin once per register street key (`str_nr`), with its districts and postcodes.
  Source: the City of Berlin's address register, https://gdi.berlin.de/services/wfs/adressen_berlin. Licence:
  Datenlizenz Deutschland Zero 2.0. Its date is in its header. Bake again with `node scripts/bake_streets.mjs` from
  the repository root.
- `shops.json`: supermarkets and grocery shops, © OpenStreetMap contributors, ODbL 1.0
  (`sites/flatwing/scripts/bake_shops.mjs`).
- `night.json`: bars, pubs and clubs (kind and place, no names) and the streets with cobblestones, © OpenStreetMap
  contributors, ODbL 1.0 (`sites/flatwing/scripts/bake_night.mjs`). Its date is inside. Read by `js/night_hints.js` when the
  night noise panel opens: words only, never a figure of loudness and no part of the ranking.
- `sample_stops.js`: the stops near the three sample houses with their lines, VBB timetable, read through
  https://v6.bvg.transport.rest (`sites/flatwing/scripts/bake_stops.mjs`). Its date is inside.
- `crime.json`: the police's crime table (`sites/flatwing/scripts/bake_crime.mjs`).
- `mietspiegel2026.json`: the 189 rows of the official table of the Berliner Mietspiegel 2026, each with its printed page
  in the brochure. Its sources and dates are in its header. Bake again with `node scripts/bake_mietspiegel.mjs
  <brochure.pdf> <one-page table.pdf>`, print it with `node scripts/bake_mietspiegel.mjs --print`.
- `mietspiegel2026.js`: the same table as a module for the page, written by the same bake.
- Streets and trees around the three sample houses: `js/world/ground_data.js`, City of Berlin, gdi.berlin.de (street survey
  `strassenbefahrung`, register of trees `baumbestand`), Datenlizenz Deutschland Zero 2.0
  (`sites/flatwing/js/world/bake_ground.mjs`). Its date is inside.
- `sample_rent.js`: the location class and the block's years of the three sample houses, read once on 25 December 2026
  from gdi.berlin.de. Its header says how.
