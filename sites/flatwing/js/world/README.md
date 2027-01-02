# World: the 3D city

The city of the approved prototype in pieces, with the three faults fixed that Quân saw on his iPhone on 23 December. The page needs one function:

```js
// after the box, the samples and a still picture are on the screen: wait for two animation frames first (BH-001)
const { mountWorld } = await import("./js/world/index.js");
const world = mountWorld(canvas, { flats, onReady, onSky, onLabels, onHour });   // null without WebGL (BH-024)
```

**The page needs a still picture until `onReady`.** Reading three.js and starting WebGL are one piece each, and no step list can cut them. The steps after them are short on the clock, but the clock does not see how long the graphics card works. So the page shows its box, its samples and a still picture first, loads the world after that, and takes the still picture away in `onReady`, not before. `onReady({ steps, frames, longest, slowest })` also names the longest step.

`three` is a bare name. The page maps it in an import map. Version 0.180.0 comes in two files that must lie side by side, because the first one imports the second: `three.module.js` and `three.core.js`. `demo.html` looks for them in `sites/flatwing/js/vendor/`.

The library is three.js, MIT licence, version 0.180.0, from the npm registry: a dependency in `sites/flatwing/package.json`, pinned by the lockfile. It is not tracked in git. `sites/flatwing/copy-three.mjs` copies the two minified files (179 kB gzipped instead of 395) and the licence from `node_modules` into `js/vendor/`, under the names above. Run it before serving or deploying.

## What the page can ask for

In the contract (`docs/agent/CONTRACTS.md`, "World"):

| Call | What happens |
|---|---|
| `flyTo(flat)` | A promise, true on arrival. The first flight from the start page ends the night, whatever was shown before. Another flight takes over. False when the flat has no house |
| `flyTo(flat, { map, onHouse })` | The same, but the 3D takes over from the page's flat map, see below |
| `flies(flat)` | True when a flight there has nothing to wait for: the house is built and the machine keeps up. Else, out of the start page, the page shows the flat map first |
| `setNight(night)` | From day to night or back in 0.4 s |
| `showLayer(name, places)` | `night, sun, rooms, work, food, kids, green, safety, money, ghost`, or null for the house. False when there is no data for it: the picture is the house then. `places` is optional, for data that came later |
| `setFlat(flat, plan)` | `plan` is what the plan reader returns, with `street` and `things` if known. Same rooms and another street: the flat turns in place. If "rooms" is open, the picture goes in and the walls rise. During a flight it goes in after the landing, and the walls stand already. Null takes it out |
| `setFloorSign(flat, { listed, register, colour })` | `listed` counts from 0, the ground floor. The sign is there only if the house has no such floor. One block for each missing floor, outlined at its lower edge; pale grey, or red for `colour: "red"`; the listed one is outlined more heavily. Null takes it away. `showLayer("ghost")` moves the camera to it |
| `dispose()` | Ends everything and gives the memory back |

Not in the contract yet: `widen(flat, houses)` for the houses further out around an added address, which come later. They grow in a ring that runs outward, and the camera does not move.

Not in the contract yet, but the approved screens need them: `look("house" | "flat" | "city")` for the views the page asks for (no switch of its own since D-040), `setSheet(pixels)` for the panel on a phone, `faster()` for a tap beside the canvas, `setHour(hour)` and `onHour` for the slider of the sun, `hear("street" | "yard" | null)` for the noise bars (with "night" open the camera goes to that side of the house), `showWall("street" | "yard" | "N" | "NE" | ... | null)` for the wall buttons (the same without a sound, and the wall is lit; false when the house has no wall that looks there), `busy` (false when the picture stands still), `shows(flat)` (its house is in the picture and out of the haze: the page shows the flat map when that takes too long), `home()` for the start page, `showClaims(flat, stops)` for the claims of a listing (below), and `onLabels(list)` for the names in the picture (`labels.js` says what is in the list; the page draws them and decides which ones fit).

`onSky({ night, themeColor })` comes on every change: put `themeColor` into `<meta name="theme-color">`, and also into the `background-color` of `html` and `body`. Newer Safari versions are said to take the colour of their bars from the page and not from the tag. We found no document from Apple about it, so look at it on the iPhone. `demo.html` sets all three.

**Between two buildings** (`mountWorld(canvas, { cross: true })`, D-078, D-120) the flight takes 2.2 s; `?flight=1.8` or `?flight=2.6` in the page's address, read once when the world is mounted, makes it 1.8 or 2.6 s, to compare them on a phone. Up to 0.42 of it the camera leaves 250 m towards the new house and rises to at least 430 m at pitch 0.42 (`flightThere()` in `camera.js`). The haze closes in the last 0.5 s of that (`HAZE`), in the colour of the sky of that moment. The house changes inside the full haze, and the camera arrives from 310 m before the new house and comes down while the haze opens in 0.5 s. By night an added house is arrived at from 150 m (`NEAR`): the drawn city around it ends soon, and from further out the picture stays nearly dark after the haze. The house is hidden (haze 0.5 or more) for about 0.33 s. There are never two houses in one picture, and no still picture. A house that is still being built is waited for with a clear picture: the camera slows down at about two thirds of the way out, where the old neighbourhood still fills the picture, and turns very slowly. When the house stands, the haze closes. A camera that was held does not go further out first, where the old city ends and it may be dark. A camera that was only slowed comes back to full speed over 0.2 s. A new tap starts from what is on the screen. The first flight, out of the start page, takes 3 s and is not changed by `?flight=`; a house that is not in the picture yet then shows on the city map and the camera comes down in 3 s. On a slow machine (ten frames over 100 ms, until the next flat; or the last flight's mean frame was over 100 ms) and out of a half faded canvas there is no flight: the camera stands at its end, a still of the old picture fades out to the haze in 0.4 s, then the new house comes out of the haze in 0.5 s. The page's flat map takes over after its own limit (`PATIENCE` in `js/ui/world_bridge.js`).

`flyTo(flat, { map, onHouse })` takes over from the page's flat map (`flat_map.js`) instead of flying from another house. Nothing is drawn until the house is built. Then the picture begins where the map looks (`map()` gives `{ at, scale, x, y }`: the place `at` on the pixel `x, y`, `scale` pixels a metre), `onHouse()` tells the page to show the canvas, the camera stands still for 0.4 s, or as long as the fade of the canvas still runs, while the map goes, and then goes down in 0.8 s (3 s out of the start page). With reduced motion the picture is the house at once.

`rejoin(map)` does the same for a house that stands already, when the canvas was away for a while and the flat map stood there: the graphics card was gone, or a flight took too long. `onFail()`, an option beside `onReady`, comes instead of it when the first house could not be built.

**The claims of a listing** (F1, BH-190 to BH-193). `const stops = createClaimStops(house, floor)` of `claim_stops.js`, `world.showClaims(flat, stops)`, and `stops.add(claim)` for each claim when it arrives, and again with its `result`. All of it may happen while the camera still flies. After the landing the camera goes from where it stands to each claim's place (`pins.js`), 1.2 s on the way and 1.3 s there; claims of one place share a stop. `onLabels` then also gets each claim: kind `"claim"`, `title` its exact words, `small` the page's words for its result. Claims of one place have the same point, so the page sets their names beside each other. A tap or the wheel on the picture, and `faster()`, stop the camera for good and the names stay. `showClaims(flat, null)` ends it and shows the house; `look()`, `showLayer(name)`, `home()` and another flight end it too. The world calls `start()` and `tick()` of `stops`, the page does not.

On All flats the page flies to the first flat of the list (`pictured()` in `js/ui/world_bridge.js`) and looks at it from the height "city". `node sites/flatwing/scripts/check_scene.mjs` measures all of this on the real page in Chrome, `--perf` the times on a processor four times slower.

A flat is `{ id, name, house, places }`. The three samples need no `house`. For any other address: `buildingsAt()` in `near.js` asks the city's register for the house and 150 m around it, and `houseFrom()` in `houses.js` makes the house from its `ground`. `ringOf(ground)` asks for the rest out to 300 m, and `widen()` puts it in. Without a number of floors there is no ground, and then there is no 3D for that flat. The same flat with another `house` (`onFloor()`: the visitor corrected the floor) moves the storey that glows. `places` is described in `shows.js`.

## The pieces

| File | What it does | three.js |
|---|---|---|
| `index.js` | `mountWorld`: what is built, drawn and shown when | yes |
| `city.js` | ground, houses, windows, the flat's own house, the glow | yes |
| `light.js` | haze, sky light, sun and moon with their shadows | yes |
| `flat.js` | the flat in its house, and the floor that is not there | yes |
| `layers.js` | what each button shows | yes |
| `camera.js` | where the camera ends for every view, and how it flies | no |
| `sky.js` | colours from night to day, haze, glow, theme colour | no |
| `houses.js`, `homes.js` | the shape of a house, the three samples | no |
| `near.js` | the buildings around any address, from the city's register: 150 m first, then the ring out to 300 m, sorted in small steps; the street side | no |
| `kept.js` | keeps those answers in the browser's storage for 30 days, one for each tile of 40 m | no |
| `shapes.js` | the true shape of a neighbour: outline, courtyards, roof and walls as typed arrays | no |
| `budget.js` | what one neighbourhood may cost, and what is given up when it costs more | no |
| `fronts.js` | windows, walls and lines of a house | no |
| `sides.js` | which wall is the street, the yard, or the one a compass word means | no |
| `shows.js`, `labels.js` | the data behind each button, the names in the picture | no |
| `flat_map.js` | the flat map that stands until the 3D is ready, or instead of it. It asks for nothing | no |
| `pins.js`, `claim_stops.js` | where a claim of the listing is pinned, and the camera's way from claim to claim | no |
| `steps.js` | builds in small steps within a budget for each frame | no |
| `sample_flat.js` | the invented flat of the Kreuzberg sample | no |
| `bake_furniture.mjs` | the rules of the sample furniture, run by hand: see "Sample furniture" | no |

## Numbers that were carried over

Nothing was tuned again. The tests compare our numbers with what the prototype's own lines compute: `tests/fixtures/make_prototype.mjs` and `make_city.mjs` run those lines and write the two JSON files.

| Numbers | From |
|---|---|
| Sky, light, haze, glow, lamp | `prototype/world.js`: SKY, draw |
| Houses, windows, shades, lines, shaders, the flat, all layers (the noise bars have the colour of their side since 25 December 2026: street orange, yard blue, the ends amber, and pale without a value where the street is not calculated) | `prototype/world.js`: home, patch, setFlat, layer |
| Camera, flights, timings, drag and zoom | `prototype/app.js`: shot, go, fly, look; `prototype/world.js`: draw |
| Pins, reach, sun path, names | `prototype/app.js`: showOnMap, solar, names |
| Kreuzberg flat, without its furniture | `prototype/plans.json` |
| Marzahn flat (the plan `p2.jpg`), without its furniture, in `js/marzahn_flat.js`; the page gives it to `setFlat` with its `things` | `prototype/plans.json`: p2 |

New numbers: the grey of a floor sign without a hard sign (`#d9dde5` with edges `#4a5266`, not from the prototype, whose amber is kept for the main action), 8 ms of building per frame before the first picture and 4 ms after it, 3 s of patience with the graphics card, and 9 s behind the flat map. Asking the card about a shader that is not ready stops the page, so `checkShaderErrors` is off: turn it on to look for a fault in a shader.

## The three faults from the iPhone

1. **Teal specks around the glowing house.** The glow was a canvas gradient with an alpha down to 0. Taking such an alpha out of 8-bit colours again can run over, and then red is 0. Now the pixels are computed (`glowPixels` in `sky.js`), all of them solid, and the colour itself ends in black. The light is only added: `CustomBlending` with the factors of `AdditiveBlending` for the colour, and the alpha of the canvas left alone. With `AdditiveBlending` itself, solid pixels would make a dark square where the sky shines through the canvas.
2. **One frame of 1321 ms.** The neighbourhood is built one house at a time, 739 steps for the first picture. Then the graphics card makes its shaders on its own time, and each part is drawn once into a single pixel, one part per frame, so that no frame has to send all of it. The shaders of the shadows cannot be made ahead, so each kind of shadow has a step of its own. This puts the first picture about 30 frames after the houses are built. The looks of the buttons are prepared right after it, in the same way. The other flats are built when the camera stands still, and only the flat somebody flies to is built in the air. If somebody flies to a house that is not ready, the camera moves on very slowly around the old one until the new one stands.
3. **Dark bars by day.** `onSky` gives the colour of the top of the sky, `#050a1f` at night and `#b4d0ec` by day.

**Not proved yet:** all three on a real iPhone, and how it looks in a browser. Open `demo.html` for that.

## What a switch costs

Each flat is drawn from one instanced mesh per material (walls, panes, furniture, floors, openings), every instance with a colour, so that its shadow's shader is one the layers have warmed already. While the camera moves, the shadow map is drawn only when what throws a shadow or the reach changes: at the start, at 0.6 of the way into the flat, and at the end. The drawing at 0.6 stays because without it the rooms have no shadow until the landing, and then it jumps in (pictures of 29 December 2026). The sun and its slider stay live. The pixel ratio step is off by default. With `?ratio=flight` in the page's address a machine whose frames stay over 100 ms flies at pixel ratio 1.5 until the next flat; trees and streets go in front of that in `giveUp` (`index.js`) when they are drawn. The police area's outline is one instanced mesh.

To try the step on an iPhone: open the preview address with `?ratio=flight` added, open a flat, then open and close Rooms several times; then the same without the addition. The step only acts when frames are slower than 100 ms, so a fast phone shows no difference. Look for: a short stop at the start and at the end of a flight, and how soft the picture is while it moves. By night, also watch the long shadows under the flat in the flight into Rooms: they stay longer than they should and shorten in one step on arrival.

Measured with `node scripts/measure_scene.mjs` on 29 December 2026: headless Chrome, software rendering (SwiftShader), processor slowed 4 times, on the same machine one run after the other: before (commit 9407d33), then after (the scene as it ships, so with the pixel ratio step off). Load average 8 to 12 before and 10 to 12 after. Each cell is "before to after".

| screen | flat | move | calls, most | shadow map drawn | longest frame ms | frames over 50 ms |
|---|---|---|---|---|---|---|
| 390 | Marzahn | first flight | 175 to 16 | 7 to 4 | 3017 to 7033 | 33 to 32 |
| 390 | Marzahn | building to flat | 275 to 19 | 5 to 3 | 500 to 433 | 6 to 7 |
| 390 | Marzahn | flat to building | 174 to 15 | 5 to 3 | 417 to 517 | 6 to 6 |
| 390 | Marzahn | building to wider view | 236 to 17 | 5 to 2 | 317 to 483 | 6 to 6 |
| 390 | Marzahn | wider view to building | 176 to 17 | 5 to 3 | 233 to 350 | 5 to 5 |
| 390 | added address | adding it | 179 to 20 | 17 to 14 | 1933 to 5467 | 59 to 55 |
| 390 | added address | building to flat | 275 to 19 | 6 to 3 | 367 to 317 | 6 to 7 |
| 390 | added address | flat to building | 278 to 18 | 6 to 3 | 467 to 383 | 6 to 6 |
| 390 | added address | building to wider view | 174 to 15 | 1 to 1 | 317 to 317 | 5 to 5 |
| 390 | added address | wider view to building | 174 to 17 | 1 to 1 | 400 to 367 | 5 to 5 |
| 1280 | Marzahn | first flight | 175 to 16 | 8 to 4 | 1800 to 2967 | 34 to 31 |
| 1280 | Marzahn | building to flat | 275 to 19 | 5 to 3 | 400 to 300 | 7 to 7 |
| 1280 | Marzahn | flat to building | 272 to 15 | 5 to 3 | 267 to 350 | 5 to 6 |
| 1280 | Marzahn | building to wider view | 228 to 17 | 5 to 2 | 283 to 283 | 6 to 7 |
| 1280 | Marzahn | wider view to building | 176 to 17 | 5 to 3 | 317 to 317 | 5 to 5 |
| 1280 | added address | adding it | 179 to 20 | 16 to 14 | 9333 to 5550 | 57 to 52 |
| 1280 | added address | building to flat | 275 to 22 | 6 to 3 | 417 to 317 | 7 to 6 |
| 1280 | added address | flat to building | 278 to 18 | 6 to 3 | 467 to 333 | 6 to 6 |
| 1280 | added address | building to wider view | 174 to 15 | 1 to 1 | 350 to 283 | 5 to 6 |
| 1280 | added address | wider view to building | 174 to 15 | 1 to 1 | 533 to 233 | 5 to 4 |

The flight to another building (D-058): before is this branch without the flight (the cross-fade, load average 7 to 14, 29 December 2026), after is the flight, measured again on 29 December 2026 at load average 7.5 to 8.7. The script switches away and back first, because the slow frames of a first flight choose the cross-fade for the next switch on this machine.

| screen | flat | move | calls, most | shadow map drawn | longest frame ms | frames over 50 ms |
|---|---|---|---|---|---|---|
| 390 | Marzahn | to another building | 13 to 40 | 2 to 3 | 567 to 633 | 3 to 12 |
| 390 | added address | to another building | 15 to 29 | 2 to 3 | 650 to 633 | 3 to 12 |
| 1280 | Marzahn | to another building | 13 to 40 | 2 to 3 | 650 to 633 | 3 to 12 |
| 1280 | added address | to another building | 15 to 29 | 2 to 3 | 583 to 983 | 5 to 12 |

The flight draws 10 or 11 pictures here and the cross-fade one, so more of its frames are slow. While a building is waited for, the shadow map is drawn once more at the end of the leave, when the houses in front of the old one stand again; the script does not measure a wait.

The frame times are those of software rendering on a busy machine, where filling the pixels costs most. The longest frame of a first flight and of adding an address differs by seconds from run to run (the first flight at 1280 after the change: 6050 ms in one run, 2967 ms in the next), and a switch here has only 4 to 6 pictures, so these times say little about a phone. A real phone is not measured.

With the pixel ratio step on (`?ratio=flight`) the canvas changes its size at the start and the end of a flight. A checker's run at 390, longest frame in ms for Marzahn in, Marzahn out, added in, added out: 150, 250, 217, 200 before the lane; 450, 400, 500, 467 with the step; 200, 217, 367, 200 without it.

**The other questions.** The script above measures Rooms and Safety. Every question from the building and back is also counted at 390, 1280 and 1440 wide, by night, on the Marzahn, Kreuzberg and Karlshorst samples and on an added address. All stay at or under 40 draw calls except two:

| question | most draw calls in one picture |
|---|---|
| Commute (the way) | 43 (Karlshorst at 1440; Kreuzberg 42, Marzahn 41; an added address: 40) |
| Kitas, Kreuzberg | 68 by night, 56 by day (Marzahn: 22, Karlshorst: 32, an added address: 40) |

The way back takes at most 17. `flows/scene_smooth_cases_test.mjs` holds these numbers as limits. The lead's ruling of 29 December 2026, 06:36, accepts Commute by night up to 43 and Kitas on Kreuzberg 68 as regression limits; their pins, dots and lines are not merged yet: the panel lanes do that. To bring the two under 40, the pins, dots and lines of those two views would have to share meshes in `layers.js`, as the police area's outline does: one for the poles, one for the balls, one for each kind of dot, with a colour for each instance, and their shaders warmed in `samples()`. The numbered heads would stay one sprite each. This was not built or measured: the ruling of 29 December 2026 lets `layers.js` change for the police area only.

By night, Rooms brings the day during the flight. The shadow map is not drawn for each step of it: it is drawn at the start, where the walls begin to cast, and at the end. In pictures taken every 50 ms the long shadows under the flat stay longer than a map drawn in every frame would have them, and shorten in one step on arrival. Building the meshes of a flat takes under 1 ms here, so it is not sliced.

## Streets and trees around the samples

Built and measured on 2 January 2027 (D-056, D-102), for the three samples only. `ground_data.js` holds the carriageways of the city's street survey (2014 and 2015) and up to 80 trees of its register for each house, baked by `bake_ground.mjs`. Source: City of Berlin, gdi.berlin.de, Datenlizenz Deutschland Zero 2.0, read on the day in the head of the file. Trees without a height or a crown in the register, inside a house, or between the camera and the flat's house are left out.

`planted()` in `city.js` makes one mesh of ground, streets and trees with the material of the plain ground, and it takes the plain ground's place: no draw call, no shader and no shadow is added. That is why the trees are not an InstancedMesh, as D-056 says: the draw calls are at their limits. It is built after the first picture, and a slow machine gives it up first (`giveUp` in `index.js`).

**Not shown to be as fast as before**: the worst frame of the first flight was higher in all three houses, so it waits on its branch. An added address has no streets and trees.

## Sample furniture

Only the three samples have it (D-053, D-057). `node sites/flatwing/js/world/bake_furniture.mjs` places simple boxes of real sizes by rules and writes them into `things` of `sample_flat.js` and `../marzahn_flat.js`, so the page works nothing out. Only a room whose name says its type is furnished: Room 2 and Room 3 of the Marzahn plan stay empty. The names in the picture then hold "Sample furniture", and a tap on a piece adds its name and size (Bed, 1.80 x 2.00 m). Never say that something fits: a measured room can be off by several percent.

**Not shown to be as fast as before**, measured on 2 January 2027: draw calls are the same and triangles no more, the flights and the standing picture too, but the worst frame of the way into the flat was higher in all three houses (10.4, 15.0 and 11.4 ms, before at most 9.8, 13.2 and 10.0, processor slowed 4 times). So it waits on its branch.

For the page's switch "Furniture", not in the contract yet: `setFurniture(on)` shows or hides it in every flat (on by default), `hasFurniture(flat)` is false where no switch is needed.

## How to look at it

From the root of the repository:

```sh
npm ci --prefix sites/flatwing --no-audit --no-fund
node sites/flatwing/copy-three.mjs
python3 -m http.server
```

Then open `/sites/flatwing/js/world/demo.html` on that server. The box on the top left counts frames from the first moment, a tap starts it again. States can be opened directly, the comment at the top of the page lists them, for example `?bare&go=karlshorst&show=ghost&sign=red`.

| Look at | How |
|---|---|
| The night city | `?bare&night` and `?bare`: wait for the title "ready", then both show the same city |
| Specks | the start page at night, and `?go=kreuzberg&night` |
| First frame | reload, wait for "3D after ... ms", read "max" and "worst". The name in brackets is the longest step |
| First tap on a button | `?go=kreuzberg`, tap the box to reset it, then "Night" |
| The rooms, when the plan comes in the air | `?go=marzahn&late` ends inside the flat |
| The side that is heard | `?go=kreuzberg&show=night&hear=yard`: the blue bars are in front |
| First flight after the layers were cleared | `?go=kreuzberg&clear` ends by day |
| Bars of Safari | fly to a flat, then "Night / day": light by day, dark at night |
| A view asked for in flight | press Marzahn and at once Food: the pins come after the landing, without a jump |
| Reduced motion | `?calm&go=marzahn` |

Tests: `node --test "sites/flatwing/js/world/tests/*.test.mjs"`, after the same `npm ci`. The copy is not needed for them.

## An added address

Measured on 24 December 2026 with the three saved answers in `tests/fixtures/near/`. Downloads are gzipped on this Mac, times are medians in node on this Mac: the first number on a quiet machine, the second while other work ran. A phone will differ.

| | Kreuzberg | Mitte | Spandau |
|---|---|---|---|
| Download, first 150 m and then the ring | 21.7 + 51.5 kB | 13.3 + 47.5 kB | 12.4 + 22.8 kB |
| Neighbours | 145 + 240 | 19 + 92 | 138 + 204 |
| Triangles in one picture (at most 65,000) | 36,117 | 33,996 | 8,344 |
| Draw calls (at most 12) | 9 | 9 | 9 |
| Mesh and instance data (at most 3 MB) | 1.83 MB | 1.64 MB | 0.49 MB |
| Work in JavaScript before the graphics card, all steps | 14 to 30 ms | 10 to 17 ms | 6 to 10 ms |
| Longest piece that is not sliced (reading the JSON of the ring) | 1.2 to 2.3 ms | 1.2 to 1.9 ms | 0.6 to 1.1 ms |

**No worker.** The rule was to use one if a piece that is not sliced takes more than 8 ms on the largest answer. The longest takes 2.3 ms, and everything else runs in the small steps of `steps.js`. `near.js`, `kept.js`, `shapes.js` and `fronts.js` use no three.js and no page, so they can move into a worker as they are if a phone shows that it is needed.

**Kept answers.** The register forbids the browser to keep its answers, so `kept.js` does it (Cache API, `flatwing-buildings-1`). An entry is named after a tile of 40 m, so somebody with this device could see near which addresses a visitor looked. It goes after 30 days, or with the site's data in the browser's settings. The date on the page is the day the register was read.

## Not ported

- The bird that flies through the haze, the sheet, the panels, the sound of the noise and the choice of which names fit: they belong to the page.
- Growing houses: the ring that runs outward from the flat is in the shader (`wave`). Like in the prototype nothing starts it for a sample. The houses further out around an added address grow with it.

## Limits

- The samples stay in memory until `dispose()`, for a dense neighbourhood like Kreuzberg about 2.7 MB on the graphics card and the same again in the page. Of the added addresses the last three stay, an older one is built again when somebody returns.
- Any other address: a neighbour has its real outline with its courtyards, a flat roof, and is 3.2 m plus 2.8 m for each floor high: the rule of the sun (`heights` in `js/walls.js`, D-021). The three samples keep the roofs they were drawn with. Parts of buildings that the register keeps apart, such as a higher staircase, are left out. The street is taken to be at the wall nearest to the register's address point, or at the longest free wall when that point is in the middle of the house.
- The budget (65,000 triangles, 12 draw calls, 3 MB of instance data for one picture without its shadows) is a proposal from the size of the Kreuzberg sample, not a measured limit of a phone.
- An address that uses the kept answer of one next door has its houses out to at least 243 m, not 300 m, on one side.
- A ring that does not come is not mentioned on the page: the city ends at 150 m, and the next flight to the flat asks again.
- The glass and the storey of a sample lie in the same place and show small specks by day, as in the prototype. Added houses do not have them.
- `demo.html` reads `prototype/places.js`, so it works from the repository, not on the public site.
- After `dispose()` three.js itself keeps a few small things (its shadow shaders and empty textures) until the canvas is gone.
