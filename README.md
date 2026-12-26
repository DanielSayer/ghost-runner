# Ghost Runner

Replay two of your runs on the same course. On first launch the library is empty. Open **Import** to connect COROS in an installed build or choose FIT, GPX or ZIP files. Select two activities on the same route, then pick a runner and a ghost.

## Get started

For a standalone Android install, sign in to Expo and link this checkout to your Expo project. Run `npx eas-cli build --platform android --profile preview` and open the resulting APK link on your phone. This build runs without Metro and uses the route diagram because it has no Google Maps key.

Use a recent Node.js version and npm. Run `npm ci`, then `npm start` for Expo or `npm run web` for a browser. Android and iOS use the same TypeScript sources. Imported runs are stored locally on the device and are cleared with app data.

The GPX files in [fixtures](fixtures/README.md) are synthetic inputs for automated tests only. They are not offered in the app.

For the [COROS connection](docs/ACTIVITY-IMPORTS.md#connect-coros), use an EAS development build. Once logged in and linked to an Expo project, run `npx eas-cli build --profile development --platform android` (or `ios`), install it and run `npx expo start --dev-client`. Use `npx expo start --go` for file imports in Expo Go.

Scripts: `npm run check` (TypeScript), `npm test` (engine and parser tests), `npx expo export --platform all` (bundling).

## Simulating a live race

Run `npm run simulate -- fixtures/loop-run-a.gpx fixtures/loop-run-b.gpx` or supply two local GPX or FIT paths for the same course. The command streams each recording against the other, one fix at a time. It reports suppressed readings and absolute time-gap differences from completed replay. Both engines share projection geometry, so agreement measures consistency and cannot establish real GPS accuracy.

The engine is available in [src/engine/live.ts](src/engine/live.ts). [Live racing is deferred](docs/ROADMAP.md#phase-2-live-racing-deferred) while we focus on comparing and replaying saved runs. See [live tracking](docs/ARCHITECTURE.md#live-tracking) for the input contract and limitations.

## Course view

- **Native builds** use [MapLibre](https://maplibre.org/maplibre-react-native/) with [OpenFreeMap](https://openfreemap.org/quick_start/) Dark or Positron for replay, activity maps and segment previews. Rebuild older clients to include MapLibre. No tile key is required.
- **Expo Go** uses its bundled react-native-maps provider. Both renderers fall back to a route diagram offline or on timeout.
- **Map:** opens on the whole course. Follow mode frames both runners. Pinch or pan to look around. A manual gesture suspends following until you resume it.
- **Privacy:** online map tiles come from OpenFreeMap or the platform provider in Expo Go, which can learn the area you are viewing. Open the activity map, segment or replay offline to avoid tile requests. The map loads automatically when connectivity returns.
- **Web:** SVG route only. No map.

## Replay analysis

Open **Race analysis** to see where the gap changed most. The summary compares your lead at the start and end of the split.

- Expand or collapse the sheet below the course.
- Drag along the chart to scrub by distance.
- Lead is your signed time ahead of the ghost (positive means ahead). Split gain is the change in lead within that split.
- Tap a split, or the biggest gain or loss, to replay just that stretch.
- Swapping you and the ghost keeps the current elapsed time.
- Playback pauses when the app goes to the background.

## Repeat visits

Tap **View course** to open **Course History** and rename it with the pencil. Names stay on this device and follow the saved course across imports, reordering and deleting individual attempts. The library shows the three newest attempts. Course history shows them all. Tap any run in either list to see its summary.

History shows personal best, arithmetic average, latest rank (including ties), finish times plotted by recording date and fastest recorded splits over shared GPS sections. Times and ranks use rounded seconds. Recording times include pauses when available and are not official results. Splits with observation gaps over 10 seconds cannot establish a recorded best. A single attempt shows its stats and splits with an invitation to import another.

Tap **Race** beside a run to choose a ghost. The fastest compatible ghost is selected. Pick another ghost if you prefer, then tap **Start replay**. Use **Back** to return to the screen you opened it from. **Fastest** marks the quickest compatible alternative. **Previous** marks the most recent compatible run before yours. One run can earn both labels.

The app always opens on Home. If you left a replay partway through, tap **Resume last replay** to pick it up, paused where you stopped. You can select multiple files at once. Each file gets a result, and a bad file leaves valid imports intact.

Tap a run and choose **Manage** to rename or delete it. You can also swipe left on a run and tap **Delete**. Both paths ask for confirmation before removing the saved run. The original file stays intact.

## Project guide

- [Architecture and design](docs/ARCHITECTURE.md)
- [Activity imports](docs/ACTIVITY-IMPORTS.md)
- [Segments](docs/SEGMENTS.md)
- [Run map](docs/RUN-MAP.md)
- [Granular race analysis](docs/GRANULAR-ANALYSIS.md)
- [Theoretical best ghost](docs/THEORETICAL-BEST.md)
- [Roadmap](docs/ROADMAP.md)
- [Phase 1.5 refinement plan](docs/PHASE-1-REFINEMENT.md)

Ghost Runner has no location recording or hosted backend. COROS sign-in is optional. Use complete, continuous activities with the same start and direction. Keep the originals. Local storage is intended for small collections.

## Updating saved runs

Choose **Import → Choose files** and select the original FIT files again. Identical timed GPS tracks refresh in place. Keep the existing entries until the import completes. Tap a run for GPS distance, elapsed time and pace. Switch between **Splits**, **Heart rate** and **Map** to explore the recording. Replay includes pauses and uses GPS distance for splits. A GPS time label means session timing was unavailable or inconsistent. Recording times may differ from official results.
