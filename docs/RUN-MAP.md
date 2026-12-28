# Run map

Open **Runs → Map**. The first view frames the latest GPS recording. Indoor runs have no route, so they stay out of the map, its timeline and its totals. The route icon fits the filtered runs. Pinch to zoom in native builds. Use **Layers** for the background and route display so these options do not cover the map. The list follows the viewport until a path is tapped. Clear returns to area browsing. In **Layers → Heatmap**, choose **Unique runs** (default) or **Every pass**. Tap the key to change it. Ten laps in one recording count once per path in Unique runs and ten times in Every pass. Travelling back along a path counts as another pass. This lets you distinguish how often you visit a route from how much you repeat it during a session.

Both counts share the same cached geometry so switching preserves the camera and selection without rescanning GPS points. Heat colours approximate frequency at the current zoom. When an entire route collapses to a dot, both modes count recordings because individual passes are no longer visible. A nearby parallel street can share a colour at low zoom, and GPS jitter can divide one path at high zoom.

The three list tabs show runs, courses and segments in the viewport. The selected tab includes the count where space permits. Use the list chevron to expand the map, keeping the route icon reserved for fitting runs. A path tap brings the list back at the same centre and zoom. Light and dark heat colours use separate contrast levels. Both renderers draw a soft halo from the same path geometry so overlapping paths remain visible against streets.

Tap a path, choose **Select stretch** beside a run, then tap the start and finish in recording order. While picking the start, a dot traces the selected recording twice to show its direction. It stays at the start with reduced motion. The heat key hides during selection to keep the route clear. Multiple passes are listed by distance. Choose at least 100 m. **Find efforts** uses the segment matcher. Open the result to check uncertain boundaries, race efforts or save the segment.

## Dates and playback

The **All time** date button filters the map by local recording start day. Choose a rolling range, a calendar year or custom dates. Both endpoints count. Custom controls snap to days with recordings. Apply fits the matching routes, clears any geographic selection and updates the area list and path taps. **All time** clears the filter. The filter lasts for this visit to the map. Opening a course, segment or stretch analysis still uses the full saved library.

The **History** clock beside the date opens a separate player. It fits the selected runs, starts in heat mode and shows cumulative distance and run count. Press play to build the footprint from the earliest recording, or scrub by recording. Playback advances in recording order, skipping ahead for large libraries to stay near 15 seconds. Each displayed step includes every run up to that point. Panning into new coverage, opening a picker, choosing a path or leaving the app pauses playback. Hiding the list keeps play and pause available. Close History to restore the previous camera and layer.

**All time → Compare** lets you choose two non-overlapping periods. It suggests the two latest years with runs, or splits the available days when there is only one year. Both periods need a recording. **Totals** lists totals across the complete selection. A only, B only and Both use the same grid, so shared paths are approximate and depend on zoom. This view replaces the heat key while comparing.

Only timeline views keep the run indices at which a path reaches 1, 2, 5 and 10 visits for each counting mode. Eight indices per edge suffice to recover the colour at any position without repeating GPS processing or caching a map per frame. MapLibre receives a single buffered collection with those indices. Each playback step updates colour expressions, leaving the coordinates in place. The SVG fallback regroups the same bounded edge list. Elapsed time sets progress so slower devices can skip intermediate frames without accumulating delay. Comparison uses a two-bit membership flag per edge. The ordinary map keeps neither history.

## Rendering and privacy

The map draws local routes while the installed app loads streets by default. The style stays encoded as JSON so playback does not serialise it on every frame. Settings → Maps chooses the street style or Routes only. Online maps off and offline detection prevent requests. A failed or slow load falls back to local routes after at most 15 seconds and can be retried. Changing the map during a visit leaves the saved default alone. MapLibre draws [OpenFreeMap styles](https://openfreemap.org/quick_start/) with the same [linked credits](https://openfreemap.org/#attribution) as other maps. Tile requests reveal the viewed area. No activity geometry, labels or dates are sent to a rendering service. Expo Go and web use a local SVG with drag and zoom buttons.

The map indexes immutable point arrays in 32-edge blocks on demand. Recording edits replace the library array, so restored or deleted runs cannot reuse the previous library's scenes. Renames can reuse point bounds. A weak cache holds up to three buffered views per live atlas. No route tiles are written to disk. Native gestures move [MapLibre GeoJSON layers](https://maplibre.org/maplibre-react-native/docs/components/sources/geo-json-source/) while the next view is computed in slices. Up to 6,000 edges or marks are grouped into four frequency bands. Tap tests use source geometry. Edges spanning over 500 GPS metres or 120 seconds are omitted, as are invalid fixes, latitudes outside ±85.05° and antimeridian jumps.

[Raster](https://maplibre.org/maplibre-react-native/docs/components/sources/raster-source/) and [vector tiles](https://maplibre.org/maplibre-react-native/docs/components/sources/vector-source/) would require local tile production and invalidation. A [point heatmap](https://maplibre.org/maplibre-style-spec/layers/#heatmap) would weight recording density and pauses without preprocessing. The buffered lines already reduced 1.2 million synthetic fixes to 221 dense or 2,186 spread overview edges in the desktop benchmark. No separate tile engine was benchmarked.

## Repeating the measurements

Run `npx tsx scripts/atlas-bench.ts` for the deterministic 1,200 × 1,000 point cases. The script also measures timeline preparation and 96 band updates without UI drawing. Desktop heap deltas depend on garbage collection. The benchmark excludes loading the saved library, course reconciliation and segment discovery.

For the Android measurements, use a disposable development build and temporarily copy just the synthetic function into the explore screen module. Create one module-level array with synthetic(600, false) or synthetic(600, true). Substitute it only for the screen's runs input. Keep the fixture out of storage and don't open its summary or matching actions. Start a performance.now timer on screen mount, record the first render with a completed scene, then the first completed scene with indexing false. Time hits separately. Reopen without recreating the array for a warm sample. Remove instrumentation after testing.

Pixel 9 Pro Android 16 emulator, debug development client, local MapLibre background. Single observed samples with an already running app, rounded to milliseconds. Render timings measure JS readiness and exclude native presentation.

| History | First route | Initial area complete | Warm area | Map surface median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 600 repeated routes | 289 ms | 5,586 ms | 439 ms | 16.8 / 18.4 ms |
| 600 spread routes | 296 ms | 3,575 ms | 435 ms | 16.7 / 19.2 ms |

The dense tap returned 600 runs in 34 ms before list layout. Fit all showed 600 spread runs in 1,049 edges. A separate fresh-process dense trial during tuning showed 558,673 KiB process PSS on Runs and 585,175 KiB with the map open via Android dumpsys meminfo. This includes app and native allocations. Hot reloads retained older synthetic arrays and inflated absolute readings.

For frame samples, clear SurfaceFlinger latency stats, pan back and forth and double tap to zoom. Read the MapLibre SurfaceView BLAST layer's presentation timestamps using dumpsys SurfaceFlinger --latency. Of the last 59 dense and 61 spread intervals below 100 ms, one and zero respectively exceeded 25 ms. One interval of at least 100 ms in each capture was excluded because gestures were separately dispatched. These small samples cannot distinguish idle gaps from stalls or measure the wait for refreshed geometry. They do not establish release or physical-device performance.
