# The check of 30 random addresses

The builder's words (25 December 2026): "CHECK: run 30 random Berlin addresses. No street without calculated noise may be called quiet anywhere: tile, panel, ranking, assistant or message."

- **Date:** 2026-12-25, with the live services of the City of Berlin. The figures are the city's noise map 2022.
- **Commit checked:** `a99aa8b4cb08db932dc0f5e94244a4ec01a82f4f`
- **Seed:** 20261225, over `sites/flatwing/data/baked/streets.json`. A street by the seeded generator, then one of the houses the address register has there. Skipped, because the register has no house number there: Lappiner Platz, Arnimplatz.
- **Result:** 41 of 41 addresses pass: 30 random ones and the 11 fixed cases.
- **Streets without a calculated road in front:** 28 of the 30 random addresses. On 26 of them the wall towards the entrance has only traffic from further away. On 2 (Wendenweg 4, Löwenberger Straße 1) the city has no point on that wall at all, and no calculated road runs in front of it either. 2 of 30 are calculated.

Run it again with `node sites/flatwing/scripts/check_night.mjs --cache <folder>`. It opens each address in the running page (`js/ui/dom.js`, without a browser), collects every text about the night and the sun and holds them against the rules in `broken()`. With `--cache` a second run asks the city nothing again. The same rules run without a network over 18 recorded answers in `sites/flatwing/flows/plan_ns_check.test.mjs`.

## The addresses

Road: the calculated road in front of the entrance wall, and its distance. Entrance wall and wall opposite: the middle value of the city's points, at night, outside. "From further away": not the wall's own figure, and the page says so.

| Address | Street in front | Road | Entrance wall | Wall opposite | The tile says | Result |
|---|---|---|---|---|---|---|
| Puschkinallee 42, 12435 Alt-Treptow | calculated | Puschkinallee, 23 m | 58 dB NE | 46 dB SW | 46 or 58 dB at night | pass |
| Ruppiner-See-Straße 22, 13599 Haselhorst | not calculated | - | 31 dB E, from further away | 34 dB W, from further away | not calculated street side | pass |
| Olbendorfer Weg 10, 13403 Wittenau | not calculated | - | 41 dB NW, from further away | 40 dB SE, from further away | not calculated street side | pass |
| Dottistraße 3, 10367 Lichtenberg | not calculated, house next door | - | 36 dB N, from further away | 37 dB S, from further away | not calculated street side | pass |
| Enkenbacher Weg 69, 12559 Müggelheim | not calculated | - | 46 dB SW, from further away | 46 dB NE, from further away | not calculated street side | pass |
| Privatstraße 7 2, 13053 Alt-Hohenschönhausen | calculated | Malchower Weg, 29 m | 54 dB W | 40 dB E | 40 or 54 dB at night | pass |
| Straße 103 35, 13156 Niederschönhausen | not calculated | - | 45 dB NE, from further away | 38 dB SW, from further away | not calculated street side | pass |
| Hasenmark 25, 13585 Spandau | not calculated | - | 47 dB SE, from further away | 41 dB NW, from further away | not calculated street side | pass |
| Tessiner Weg 20, 13407 Wedding | not calculated, house next door | - | 33 dB S, from further away | 41 dB N, from further away | not calculated street side | pass |
| Am Schäfersee 57, 13407 Reinickendorf | not calculated | - | 40 dB E, from further away | 33 dB W, from further away | not calculated street side | pass |
| Altgrabauer Straße 14, 12555 Köpenick | not calculated | - | 45 dB SW, from further away | 44 dB NE, from further away | not calculated street side | pass |
| Insterburgallee 33, 14055 Westend | not calculated | - | 56 dB W, from further away | no point | not calculated street side | pass |
| Alfred-Döblin-Straße 10, 12679 Marzahn | not calculated | - | 49 dB NE, from further away | 34 dB SW, from further away | not calculated street side | pass |
| Weißenhöher Straße 87, 12683 Biesdorf | not calculated | - | 47 dB W, from further away | 53 dB E, from further away | not calculated street side | pass |
| Am Britzer Garten 4, 12347 Britz | not calculated | - | 42 dB S, from further away | 35 dB N, from further away | not calculated street side | pass |
| Goslarer Ufer 1A, 10589 Charlottenburg | not calculated | - | 33 dB N, from further away | 42 dB S, from further away | not calculated street side | pass |
| Geibelstraße 11, 12205 Lichterfelde | not calculated | - | 40 dB E, from further away | 38 dB W, from further away | not calculated street side | pass |
| Rehagener Straße 62, 12307 Lichtenrade | not calculated | - | 33 dB E, from further away | 33 dB W, from further away | not calculated street side | pass |
| Luckeweg 21, 12279 Marienfelde | not calculated | - | 37 dB E, from further away | 34 dB W, from further away | not calculated street side | pass |
| Bardeyweg 2, 14089 Gatow | not calculated | - | 53 dB N, from further away | 47 dB S, from further away | not calculated street side | pass |
| Dürerstraße 27B, 12203 Lichterfelde | not calculated | - | 37 dB SE, from further away | 37 dB NW, from further away | not calculated street side | pass |
| Bolchener Straße 12, 14167 Zehlendorf | not calculated | - | 43 dB SE, from further away | 37 dB NW, from further away | not calculated street side | pass |
| Harry-Glaß-Straße 12, 13053 Alt-Hohenschönhausen | not calculated | - | 39 dB W, from further away | 39 dB E, from further away | not calculated street side | pass |
| Habichtstraße 9, 12526 Bohnsdorf | not calculated | - | 44 dB S, from further away | 44 dB N, from further away | not calculated street side | pass |
| Wendenweg 4, 13595 Wilhelmstadt | no point on the entrance wall | - | no point | 41 dB W, from further away | not calculated street side | pass |
| Straße 41 4, 13156 Niederschönhausen | not calculated | - | 50 dB SW, from further away | 45 dB NE, from further away | not calculated street side | pass |
| Löwenberger Straße 1, 10315 Friedrichsfelde | no point on the entrance wall | - | no point | 57 dB W, from further away | not calculated street side | pass |
| Myliusgarten 30, 12587 Friedrichshagen | not calculated | - | 33 dB S, from further away | 36 dB N, from further away | not calculated street side | pass |
| Rohrlake 16, 10318 Karlshorst | not calculated | - | 43 dB SE, from further away | 39 dB NW, from further away | not calculated street side | pass |
| Havermannstraße 6, 12359 Britz | not calculated | - | 51 dB S, from further away | 37 dB N, from further away | not calculated street side | pass |

The 11 fixed cases:

| Address | Street in front | Road | Entrance wall | Wall opposite | The tile says | Result |
|---|---|---|---|---|---|---|
| Weserstraße 50, 12045 Neukölln | not calculated | - | 38 dB NE, from further away | 33 dB SW, from further away | not calculated street side | pass |
| Karl-Marx-Allee 90, 10243 Friedrichshain | calculated | Karl-Marx-Allee, 25 m | 62 dB N | 40 dB S | 40 or 62 dB at night | pass |
| Rathenaustraße 47, 12459 Oberschöneweide | not calculated | - | 39 dB SW, from further away | 57 dB NE | not calculated street side | pass |
| Akeleiweg 2, 12487 Johannisthal | not calculated | - | 48 dB E, from further away | 60 dB W | not calculated street side | pass |
| Gersdorfstraße 85, 12105 Mariendorf | not calculated | - | 36 dB N, from further away | 44 dB S, from further away | not calculated street side | pass |
| Rathausstraße 30A, 12105 Mariendorf | not calculated | - | 41 dB S, from further away | 35 dB N, from further away | not calculated street side | pass |
| Bornholmer Straße 80, 10439 Prenzlauer Berg | calculated | Bornholmer Str., 33 m | 58 dB N | 36 dB S | 36 or 58 dB at night | pass |
| Sonnenallee 100, 12045 Neukölln | calculated | Sonnenallee, 17 m | 61 dB NE | 39 dB SW | 39 or 61 dB at night | pass |
| Nürnberger Straße 38, 10777 Wilmersdorf | calculated | Nürnberger Str., 20 m | 62 dB NW | 46 dB SE | 46 or 62 dB at night | pass |
| Leipziger Straße 47, 10117 Mitte | not calculated | - | 41 dB W, from further away | 53 dB E, from further away | not calculated street side | pass |
| Oranienstraße 25, 10999 Kreuzberg | calculated, house next door | Oranienstr., 9 m | 59 dB SW | 39 dB NE | 39 or 59 dB next door | pass |

## What the first run found

On the starting commit `bfd9fcb` no text called an uncalculated street quiet, none had a sound button for it, and none stood above a flat with a night figure. 35 of the 41 addresses broke another rule:

| What was wrong | Addresses | Cause | Fix |
|---|---|---|---|
| Agents got one sun figure for each side, of the middle floor, without a word about the floor. They got the same when the floor was known | 34 | `get_comparison` asked for the sun without the flat's floor | It gives the range by side on 21 March and says that the floor is not known, or names the floor |
| One sun figure stood alone although the floor was not known | 24 in the panel, 6 on the tile | A range with the same lowest and highest value was written as one figure | It says "on every floor" |
| The 3D wrote "Street side" and "Yard side" where the panel has "Street wall" or a compass name | 34 | The 3D had its own names | The page passes its names to the 3D |
| The 3D gave no dB at the back, although the road there is calculated | 2: Rathenaustraße 47, Akeleiweg 2 | Only the street in front decided | A wall with a calculated road of its own has its dB |
| Agents and other sites were told that the calculated back is "only traffic from further away" | the same 2 | One sentence for the whole house | The back is named with its figure |
| The page's own answers said "the city did not calculate the noise of its street" where the street is in the city's map, or where the wall has no point | 6 | One reason for all cases | `whyNotCompared` gives the true reason. The same holds where the roads could not be read |

## What stays open

- **No building at the address:** for 7 of the 30 random addresses the register's point for the address lies in no building outline. They have no sun figure, no floor question and no 3D, and the page says so. The noise takes the nearest house.
- **On a phone** the 3D can leave out the name of one wall, because the name of the house or of the other wall covers it. The panel has both.
- **What the check cannot see:** the free AI model was not asked. The check covers what the model is given and the page's own answers, not the words a model makes of them.
- **The calculated road** is taken from the page's own rule (45 m, in front of at least half of the wall). The middle values were worked out a second time from the points, except where the house next door stands in or the register has no building.
