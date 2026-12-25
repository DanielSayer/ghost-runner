# Run map

Open **Runs → Map**. The first view frames the latest recording. Fit all runs shows the full history. The list follows the viewport until a path is tapped. Clear returns to area browsing. On **Heatmap**, toggle between **Unique runs** (default) and **All passes**. Ten laps in one recording count once per path in Unique runs and ten times in All passes. Travelling back along a path counts as another pass. This lets you distinguish how often you visit a route from how much you repeat it during a session.

Both counts share the same cached geometry so switching preserves the camera and selection without rescanning GPS points. Heat colours approximate frequency at the current zoom. When an entire route collapses to a dot, both modes count recordings because individual passes are no longer visible. A nearby parallel street can share a colour at low zoom, and GPS jitter can divide one path at high zoom.

Expand the map from the header to hide the list. A path tap brings the list back at the same centre and zoom. Light and dark heat colours use separate contrast levels. Both renderers draw a soft halo from the same path geometry so overlapping paths remain visible against streets.

Tap a path, choose **Select stretch** beside a run, then tap the start and finish in recording order. While picking the start, a dot traces the selected recording twice to show its direction. It stays at the start with reduced motion. The heat key hides during selection to keep the route clear. Multiple passes are listed by distance. Choose at least 100 m. **Find efforts** uses the segment matcher. Open the result to check uncertain boundaries, race efforts or save the segment.

## Rendering and privacy

The map starts with local routes. In a native build **Streets** requests the existing basemap only when map and network preferences allow it. Tile requests reveal the viewed area. No activity geometry, labels or dates are sent to a rendering service. Expo Go and web use a local SVG with drag and zoom buttons.

The map indexes immutable point arrays in 32-edge blocks on demand. Recording edits replace the library array, so restored or deleted runs cannot reuse the previous library's scenes. Renames can reuse point bounds. A weak cache holds up to three buffered views per live atlas. No route tiles are written to disk. Native gestures move [MapLibre GeoJSON layers](https://maplibre.org/maplibre-react-native/docs/components/sources/geo-json-source/) while the next view is computed in slices. Up to 6,000 edges or marks are grouped into four frequency bands. Tap tests use source geometry. Edges spanning over 500 GPS metres or 120 seconds are omitted, as are invalid fixes, latitudes outside ±85.05° and antimeridian jumps.

[Raster](https://maplibre.org/maplibre-react-native/docs/components/sources/raster-source/) and [vector tiles](https://maplibre.org/maplibre-react-native/docs/components/sources/vector-source/) would require local tile production and invalidation. A [point heatmap](https://maplibre.org/maplibre-style-spec/layers/#heatmap) would weight recording density and pauses without preprocessing. The buffered lines already reduced 1.2 million synthetic fixes to 221 dense or 2,186 spread overview edges in the desktop benchmark. No separate tile engine was benchmarked.

## Repeating the measurements

Run `npx tsx scripts/atlas-bench.ts` for the deterministic 1,200 × 1,000 point cases. Desktop heap deltas depend on garbage collection. The benchmark excludes loading the saved library, course reconciliation and segment discovery.

For the Android measurements, use a disposable development build and temporarily copy just the synthetic function into the explore screen module. Create one module-level array with synthetic(600, false) or synthetic(600, true). Substitute it only for the screen's runs input. Keep the fixture out of storage and don't open its summary or matching actions. Start a performance.now timer on screen mount, record the first render with a completed scene, then the first completed scene with indexing false. Time hits separately. Reopen without recreating the array for a warm sample. Remove instrumentation after testing.

Pixel 9 Pro Android 16 emulator, debug development client, local MapLibre background. Single observed samples with an already running app, rounded to milliseconds. Render timings measure JS readiness and exclude native presentation.

| History | First route | Initial area complete | Warm area | Map surface median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 600 repeated routes | 289 ms | 5,586 ms | 439 ms | 16.8 / 18.4 ms |
| 600 spread routes | 296 ms | 3,575 ms | 435 ms | 16.7 / 19.2 ms |

The dense tap returned 600 runs in 34 ms before list layout. Fit all showed 600 spread runs in 1,049 edges. A separate fresh-process dense trial during tuning showed 558,673 KiB process PSS on Runs and 585,175 KiB with the map open via Android dumpsys meminfo. This includes app and native allocations. Hot reloads retained older synthetic arrays and inflated absolute readings.

For frame samples, clear SurfaceFlinger latency stats, pan back and forth and double tap to zoom. Read the MapLibre SurfaceView BLAST layer's presentation timestamps using dumpsys SurfaceFlinger --latency. Of the last 59 dense and 61 spread intervals below 100 ms, one and zero respectively exceeded 25 ms. One interval of at least 100 ms in each capture was excluded because gestures were separately dispatched. These small samples cannot distinguish idle gaps from stalls or measure the wait for refreshed geometry. They do not establish release or physical-device performance.
