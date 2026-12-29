# Sarikhurad

Walk through Sarikhurad village (Gandevi, Gujarat) in the browser, rebuilt at 1:1 scale from open map and satellite data.
Design and data accuracy: [`Sarikhurad-PRD.md`](Sarikhurad-PRD.md).

**Phone:** left thumb moves, right thumb looks, Run and Jump buttons, tap the round map to travel.
**PC:** WASD, Shift to run, Space to jump, drag to look, scroll to zoom, M for the map.

```
npm install
npm run dev                     # play locally
npm test                        # scale, movement and collision checks
npm run build && npm run e2e    # plays the built game in a browser (needs Playwright)
```

Rebuild the world from source data: `pip install -r tools/requirements.txt`, then `python tools/fetch_sources.py` and `python tools/build_world.py`.

Every push is tested and published to the `gh-pages` branch.

## Data licences
`public/world/` is derived from OpenStreetMap / Overture and DataMeet data and is available under the [ODbL](https://opendatacommons.org/licenses/odbl/). Full credits are in the game menu.
