# Sarikhurad: Product Requirements Document

> **One line:** walk and run through the real village of Sarikhurad (Gandevi, Navsari, Gujarat) in a browser, rebuilt in 3D at true 1:1 scale.
> **Status:** Phase 1 is built (v0.1.0). Phase 2 starts when you say the village is accurate enough (§8).

## 1. Vision

Someone from Sarikhurad opens a link on their phone and recognises where they are: the main road, the talavs, the school, the lanes between houses, the orchards, the railway to the east.

Rules, in order. When two conflict, the higher one wins.

1. **Real first.** Position, size and distance come from map data. Nothing measurable is made up to look nicer.
2. **Say what is invented.** Where the data runs out (paint, doors, roof style) the game fills in plausibly, and §4 records it so it can be replaced with the truth.
3. **Phone first.** Thumbstick play, one link, no install, no login.
4. **Light.** The whole village loads in a few MB at most.
5. **A base to build on.** You have many more ideas; the world, player and data stay separate so new systems can be added without rebuilding.

## 2. The real place

| Fact | Value | Source |
|---|---|---|
| Official spelling | Sarikhurd (the game shows **Sarikhurad**) | Census 2011 |
| Census 2011 village code | 523015 | Census 2011 |
| People / households | 2,140 / 482 | Census 2011 |
| PIN code | 396310 | villageinfo.in |
| Area | 164.61 ha listed for the whole village; the outline you drew is 56 ha with 328 mapped buildings | villageinfo.in; you |
| World centre (0, 0) | 20.7932° N, 72.9503° E | fixed; house positions depend on it |

**The Sarikhurad outline is yours.** The open DataMeet shape was wrong (too far south, and it left out the northern houses), so it was replaced by the line you drew on the game map. Saribujrang lies above it, to the north. The other villages still use the rough open shapes, and the land south of your outline that used to be marked Sarikhurad now has no village name until you confirm one.

The world is a **3 × 3 km square**, so the surrounding villages can be explored too.

## 3. What 1:1 means

- 1 game unit = 1 metre. The projection is centred on the village, so map stretch over 3 km is negligible.
- The person is 1.72 m tall, the primary road 7 m wide, the railway gauge 1.676 m.
- Speeds are real: walk 1.6 m/s, jog 3.4 m/s, run 7 m/s. Crossing the map on foot takes about 30 minutes, as in life; the map has travel for longer trips.
- 1:1 describes scale, not survey accuracy. Source accuracy is in §4.

## 4. World data

Everything is baked by `tools/fetch_sources.py` and `tools/build_world.py` into `public/world/` (under 1 MB).

| Layer | In the world now | Source | Trust |
|---|---|---|---|
| Building footprints | 3,233 | Google Open Buildings, OpenStreetMap, via Overture | Measured from satellite. Joined houses can appear as one |
| Building heights | 2,937 measured; the other 296 default to 3 m | Open Buildings 2.5D Temporal, 2023 | Estimated, coarse for small houses |
| Roads | 25 km | OpenStreetMap via Overture | Lines are mapped; **widths are assumed by road type**; small lanes are missing |
| Railway | 4 tracks | OpenStreetMap via Overture | Mapped. Mast positions are invented. The high-speed line is left out: listed as under construction |
| Water | 31 ha: creeks, ponds, Ambika | Detected from Sentinel-2, 22 Nov 2026 | Measured at 10–20 m detail. Narrow or tree-covered creeks are missed; depth is invented |
| Trees | 25,689 | Meta/WRI 1 m canopy height | One per detected crown, real height. **Species is a guess** |
| Terrain | 5 m grid | Copernicus GLO-30 | 30 m source with trees and roofs subtracted; small bumps are not reliable |
| Ground colour | 2 m texture | Sentinel-2, same date | Real colour at 10 m detail |
| Place names | 6 pins inside the map | Overture Places | Unverified; pins can be off by tens of metres |
| Paint, doors, windows, roof type, porches, water tanks | All houses | None | **Invented** |

Not usable: Google Maps, Google Earth and Street View imagery or 3D models. Their terms do not allow extracting them into a game.

### What only you can supply
1. **Corrections:** which places are named wrong, missing or misplaced.
2. **Photos of landmarks:** temples, school, panchayat, dairy, bus stop, talav, gate, main shops. Four sides each if possible, with a map pin.
3. **Your faliyas:** names and rough extents.
4. **A drone survey**, if ever possible. It would be the single biggest jump in accuracy.

**How a photo is matched to a house:** tap the house in the game (or on its map) and send the code it shows, such as `B-1042`, with the photo. Standing outside the real house: map → My location → Go here, then tap the house. Codes never change; a test guards this, so any future data update must keep the numbering.

Do not photograph people or private interiors for the game without their agreement.

## 5. Phase 1 requirements: explore the village

| # | Requirement | Status |
|---|---|---|
| 1 | Thumbstick appears under the left thumb; small tilt walks, full tilt jogs | Done |
| 2 | Run button (tap on/off) and Jump button | Done |
| 3 | Drag the right side to look; camera stays out of walls | Done |
| 4 | Keyboard, mouse and gamepad: WASD, Shift, Space, M | Done |
| 5 | An ordinary villager, animated for idle, walk, run and jump | Done |
| 6 | Cannot pass through houses or trunks; steps onto porches; wades shallow water, stops at deep | Done |
| 7 | All 3 × 3 km walkable, no loading screens | Done |
| 8 | Corner map, full map with zoom, tap a spot to travel there | Done |
| 9 | Remembers where you stopped | Done |
| 10 | Low / Medium / High graphics; Auto lowers quality if the device struggles | Done |
| 11 | Data credits in the menu (required by the licences) | Done |
| 12 | Tap a house for its code, size and Google Maps link; My location on the map | Done |

**Performance target:** 30 fps or better on a mid-range phone at Medium. About 200–600 thousand triangles per frame at Medium in the views measured. **Not yet measured on a real phone.**

**Not in Phase 1:** entering houses, people, animals, vehicles, trains, sound, day and night, weather, multiplayer, accounts.

## 6. Technical design

- **Stack:** Vite, TypeScript, three.js, same as Rooftop Acres. No server.
- **Layout:** `src/world/` (data and scenery), `src/player/` (movement and body), `src/input.ts`, `src/ui/`, `tools/` (map pipeline), `tests/`.
- **Rule:** `src/world/data.ts` and `src/player/controller.ts` contain no drawing code, so tests and a future multiplayer server can use them.
- **Corrections** live in `tools/overrides.json`, applied after the satellite data, so rebuilding never erases them. It holds the village outline.
- **Roads from photos**: asphalt, gravel and leaf litter are cut from the villager's own photos, flattened to a top-down view with the solved camera positions and made seamless (`public/world/asphalt|gravel|litter|roadwear.webp`). `src/world/roads.ts` layers them with seams, cracks, dust, a ragged edge, a gravel shoulder, straw and leaves; stones, leaves and dry grass near the player are 3D. The lane at B-1755 is 3.0 m wide as measured. Other village roads use the same look until photos show otherwise.
- **Farm and junction beside B-1775, from a photo**: one picture from the rear balcony, camera position solved. `src/world/custom/farm.ts` places the hedge on the lane and main road, 13 young mangoes, 3 saplings, 3 young coconut palms, the corner palm, iron pole, transformer, teaks and road sign where their feet appear. The photo moved Mendher Road 2.8 m south, the lane 2.6 m east and the white house at the junction (`b1716.ts`) 3 m east. Known gap: the farm's east end is outside the picture.
- **Leaves and soil from photos**: `public/world/leaves.webp` (mango, hedge, teak and guava sprays) and `soil.webp` are cut from the same photo. All orchard trees in the world use the mango sprays.
- **Houses from photos** live in `src/world/custom/`, one file per house code, built with a small kit of walls, openings, railings and windows. Two photos from different corners are solved together to get each position in metres. Each file says what was measured and what was not seen. Done: B-1775, B-1755. Photos also correct the map: the lane between those two moved about 5 m east. Photos themselves, name plates, number plates and people never go in the repository.
- **Publishing:** each push runs tests, builds, and publishes to the `gh-pages` branch, exactly as Rooftop Acres does.
- **Tests:** `npm test` checks scale, positions, speeds, collisions and water; `npm run e2e` plays the built game with real touch input.

## 7. Risks

| Risk | Response |
|---|---|
| "My house looks wrong" | Expected until photos arrive; corrections file in Phase 2 |
| Old phones struggle | Auto quality; measure on your phones first |
| Narrow lanes missing from maps | You mark them; walkable ground already exists between houses |
| Privacy of residents | No household names, no interiors, no faces without consent |

## 8. "Up to the mark": when Phase 1 is finished

You decide. Suggested checklist, walked on your own phone:

- [ ] You recognise the main road, the talav and the school without looking at the map.
- [ ] The walk from your home to three places you know feels the right distance.
- [ ] Names on the map are correct.
- [ ] Movement and camera feel good for 10 minutes.
- [ ] It stays smooth on your phone.

## 9. After that

| Phase | Contents |
|---|---|
| **2. Make it truly Sarikhurad** | Corrections file, missing lanes and creeks, landmarks modelled from photos, correct names, Gujarati labels |
| **3. Make it alive** | Sound, day and night, monsoon, people, cows and dogs, trains, temple bells |
| **4. Your ideas** | To be written with you: vehicles, friends online, jobs, festivals, stories |

## 10. Questions for you

1. Start spot: answered 29 Dec 2026. Every visit starts at the T-junction by B-1775, looking down the lane; the Refresh button keeps your place.
2. Should neighbouring villages stay fully explorable, or should the map focus on Sarikhurad?
3. Is the high school pin (R N Naik Sarvajanik High School) in the right place?
4. What is the first thing you want to do in the village once walking around feels right?

## Lane beside B-1775 (survey photos, Dec 2026)

First two pictures from the Survey camera on a real iPhone. Camera spots were solved from the gate pillars, corner palm, poles and transformer; raw GPS was about 3 to 4 m off. They fixed the hedge line and its fence, the farm gate, the concrete strip, both iron poles, the overhead cable, six teaks and the lane's line towards B-1755. The main gate keeps one leaf open so players can enter, although it is closed in the picture.

## Entrance of B-1775 (survey photos, 29 Dec 2026)

One picture inside the gate gave the tiled drive, planter walls and pots, wire pergola, tiled parking with a dark car, clear shed roof, tractor, cultivator and lawn (`src/world/custom/drive.ts`). Two pictures from the gate gave the mango and teak trees across the lane. The left planter wall runs into the left gate pillar, as the owner pointed out, and the pergola rests on the two gate pillars (front photo). Guesses: everything on the lawn beyond the picture edge, plate texts (left blank on purpose). Open: the height and line of the thick cable over the lane.

The coconut beside B-1775 stands in one line with the one at the junction (owner, 29 Dec 2026).

## Player: the owner's dog (29 Dec 2026)

The player is a German Shepherd modelled after the owner's own dog (`src/player/dog.ts`), replacing the man. Walk, trot, gallop, jump, swim, sit after 5 s, panting after a run. Speeds and collisions are unchanged. The camera sits lower and rises over gates and hedges that would hide him. The photos are not in the repository.

## Cars at B-1775 (29 Dec 2026)

The owner named them: a white Toyota Etios under the shed and a black third-generation Honda Amaze in the parking. Both are modelled at their published sizes in `src/world/custom/cars.ts`; the tails follow the photos, the fronts are simpler because no photo shows them. Plates stay blank.

## Survey camera (development only)

Opens only at `?survey=1`; a separate page (`survey.html`, `src/survey/`) built after the game by `vite.survey.config.ts`, so the game's own files are unchanged by it. It records GPS, a hand-corrected pin, game x/z, heading, pitch, roll, lens, floor, house code and note in a strip with a QR code below the picture. Nothing is uploaded: pictures go to the iPhone share sheet, progress stays in the phone's local storage, and the page's security policy blocks other servers. **Never commit survey pictures.** Read the details back with `python tools/read_survey.py photo.jpg`. Test: `node tests/survey.cjs <folder>` after a build. To remove it: delete `survey.html`, `src/survey/`, `vite.survey.config.ts`, `tools/read_survey.py`, `tests/survey.*`, the second half of the build script, the `qrcode-generator` package and the one-line script in `index.html`.
