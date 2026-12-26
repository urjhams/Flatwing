# Baked data

Files the page reads instead of asking a service.

- `streets.json`: every street of Berlin once per register street key (`str_nr`), with its districts and postcodes.
  Source: the City of Berlin's address register, https://gdi.berlin.de/services/wfs/adressen_berlin. Licence:
  Datenlizenz Deutschland Zero 2.0. Its date is in its header. Bake again with `node scripts/bake_streets.mjs` from
  the repository root.
- `shops.json`: supermarkets and grocery shops, © OpenStreetMap contributors, ODbL 1.0
  (`sites/flatwing/scripts/bake_shops.mjs`).
- `sample_stops.js`: the stops near the three sample houses with their lines, VBB timetable, read through
  https://v6.bvg.transport.rest (`sites/flatwing/scripts/bake_stops.mjs`). Its date is inside.
- `crime.json`: the police's crime table (`sites/flatwing/scripts/bake_crime.mjs`).
