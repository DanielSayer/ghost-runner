# Ghost Runner

Replay two runs on the same course. The app starts partway through a fictional 5 km race so the comparison is visible straight away. Press restart to see the start, or open **Runs** to import your own activities.

## Get started

Use a recent Node.js version and npm. Run `npm ci`, then `npm start` for Expo or `npm run web` for a browser. Native development requires the appropriate Expo-compatible runtime or native build. Android and iOS use the same TypeScript sources.

For a quick comparison, import both GPX files in [fixtures](fixtures/README.md), select the matching ghost and play to the finish. A beats B by 20 seconds. Swap runners to reverse the comparison. Imported runs are stored locally. Opening the app again starts the demo, and saved runs are available under **Runs**.

Run `npm run check` for TypeScript, `npm test` for the engine and parsers, and `npx expo export --platform all` to check bundling.

## Project guide

- [Architecture and design](docs/ARCHITECTURE.md)
- [Three-phase roadmap](docs/ROADMAP.md)
- [TODO](TODO.md)

This is an early Phase 1 build. The course diagram uses real track geometry over decorative contours. It has no map tiles, location recording, accounts or backend. Use complete, continuous activities with the same start and direction. Keep the originals. Local storage is intended for small collections and is cleared with app data.

[View the replay screen](docs/replay.png)
