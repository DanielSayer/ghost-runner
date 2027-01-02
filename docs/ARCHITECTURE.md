# Architecture and design decisions

## Where changes belong

- `app/` contains Expo Router screens and navigation. Keep reusable components beside the feature they serve.
- `engine/` calculates track positions, alignment, splits and gaps. Keep it independent of React, storage and providers so tests and the simulator can run in Node.
- `imports/` turns files, shared documents and provider downloads into recordings. Add providers alongside `imports/coros/`. `imports/sync/` runs [automatic imports](ACTIVITY-IMPORTS.md#automatic-imports) for any provider. Keep ZIP validation and decompression in `zip.ts`.
- `library/` owns saved runs, course history, comparisons and replay restoration. The React-free library store serialises loads and edits and runs the import workflow, `shared.ts` gives screens and background imports the same store so neither overwrites the other, `mergeRuns.ts` decides how to combine repeated imports, and `storage.ts` handles persistence.
- `storage/` owns the AsyncStorage banks, their typed keys and ordered writes. `settings/` holds preferences and the backup workflow.
- `work/` runs long generators within a per-frame budget. Use `useWork` for slow derivations in screens.
- `summary/` presents a single activity. `replay/` controls playback and analysis for a pair.
- `maps/` renders tracks on native and web. Both implementations share `mapProps.ts` and can observe the playback clock without controlling it.
- `ui/` holds shared visual primitives, motion, haptics and the theme.

## Recording and storage boundaries

- Use `engine/recording.ts` for recording identity. Bookmarks and segment references use the stable fingerprint. GPS import deduplication checks every timed coordinate, then falls back to [matching another export of the same recording](ACTIVITY-IMPORTS.md#duplicates). Both operations use absolute fix times so a legacy recording can gain a session clock without losing its references.
- `library/storage.ts` returns runs, records and resolved groups together. The library's course name formatter writes generated names and converts them for display. Changing units should never repeat course matching.
- `storage/banks.ts` serialises writes. When both runs and course membership change, it stages and verifies the new library in the inactive bank before switching the pointer. Other settings carry over. If clearing the old bank fails, the next single-key save in the session retries cleanup against the inactive bank. A cleanup failure cannot roll back an already committed switch. Restore alone keeps writes locked until stale screens unmount. A rename or deletion that leaves course records unchanged can write just the runs key.
- `library/decodeRuns.ts` reads legacy recordings. Portable backups validate additional recording and library constraints. `settings/backupWorkflow.ts` prepares restore previews and binds confirmation to the bank revision read during preview.
- Android reads a database row through a 2 MB window, so `storage/chunks.ts` splits longer values across rows in one transaction. Without it a library of about 2 MB failed its read-back check and no more runs could be saved. Libraries saved as one row still open. `plugins/storageLimit.js` raises AsyncStorage's 6 MB Android cap to 1 GB because a save briefly holds two libraries.
- Staging needs temporary room for another copy of the recordings. The largest remaining scaling cost is loading and rewriting one JSON array of all GPS samples. Measure peak memory, cold launch and import latency on a phone before moving to per-recording storage. Keep the atomic update and portable backup format independent of the storage engine.

### Indoor recordings

An indoor run has an empty `points` array and an `indoor` field with its kind and time-ordered sensor samples. Times are relative to the start. Storing a separate series keeps heart rate, cadence and power available without inventing coordinates. Its fingerprint uses a separate prefix plus exact start, duration and watch metres. These survive renames, log edits and sensor refreshes. Duplicate imports fill missing readings by time. The GPS fingerprint is unchanged.

Keep the complete library for Home, history, receipts, Stats and medals. `withCourses` attaches a course when available. Use `hasRoute` for GPS features and the session's filtered `routes` for the map and segments. Indoor runs have no course membership, even in backups. The existing backup format validates the two recording shapes separately so old GPS libraries remain readable.

Use indoor watch estimates for volume, consistency, descriptive pace charts and distance medals. Best efforts, pace records, speed medals and negative splits require measured crossings. A library of indoor runs alone can still show full history without offering a ghost.

### Run logs

The optional log on a saved run holds the runner's chosen type, perceived effort (1–10) and notes (up to 2,000 characters). Each field is optional. Clearing all three removes the log. Keep intent separate from the watch sport and measured effort so logging a recovery day never changes matching, rankings or replay. An import refresh retains the local log. Backups include it and keep local edits when merging duplicates. Shared summaries, routes and films exclude it.

Home offers a short log entry on the latest run. The activity summary previews notes and reopens the same editor. Tap a selected type or rating again to clear it. Changes stay in the draft until Save succeeds. Runs searches notes and types locally and offers the types in use as filters, independent of sport, distance and calendar day.

### Shoes

The library store serialises gear changes alongside imports. The active bank holds pairs and assignments together under `ghost-gear-v1`. A shoe edit or bulk assignment writes only this key, avoiding a rewrite of every GPS sample. Imports that assign shoes and deletions that remove a link stage gear and recordings together. Course edits leave gear alone. Assignments use recording fingerprints so renames, log edits and watch refreshes keep the same pair. Totals always add starting metres to current assigned run distances, including indoor estimates.

Portable backups accept an optional, strictly checked `gear` object. Missing gear means an empty collection. Validate unique pair IDs, one active default at most and links to known pairs and recordings. Restore merges by pair ID, preserves local details and the local default choice when pairs already exist, and fills missing assignments even for duplicate runs. An explicit removal is stored as null so an old backup cannot reattach those shoes. Removing a recording removes its link. Gear stays out of shared activities.

## Route processing

- `segments/routeIndex.ts` owns coarse samples and spatial lookups. Coverage rejects disjoint bounds in the receiving grid with the same one-cell allowance as a point lookup. Discovery still considers pairs of courses, and the full matcher verifies candidates. Dense local histories can still be expensive.
- Replay requests gains and losses only when the layer is visible. `engine/analysis.ts` seeks to each split, includes its interior fixes and interpolates endpoints. The map receives drawable sections without needing to know how split boundaries work.

## Keep the first version local

One Expo TypeScript app is enough for the import and replay workflow. No server or credentials are needed. Expo Router starts at Home in src/app/(tabs)/index.tsx and opens src/app/replay.tsx for playback. The session provider in src/library/session.tsx composes the library store, replay session, import status, course selection, targets and segments through separate contexts. Route URLs contain no activity data. Keep native APIs at the boundary so the race calculations can run under Node. Extract a shared engine package when a second consumer needs it.

- src/imports/localFiles.ts adapts the document picker and shared files to the same source interface as provider downloads. src/storage/banks.ts manages the versioned AsyncStorage banks. GPS data is sensitive and the store is not separately encrypted.
- src/imports/decode.ts retains single-session FIT start, elapsed seconds, timer seconds and device metres separately from the timed GPS bounds. A session clock must encompass every fix. Otherwise replay uses the first and last fixes, as for GPX and multi-session files. Elapsed includes pauses. Stationary samples hold position. Between observations the engine interpolates, so the exact location of a pause without fixes is unknown. The first and last positions hold across missing session edges.
- src/engine/alignment.ts uses GPS metres throughout alignment. It checks both directions within a progress window to distinguish repeated laps and returns. Reject endpoints over 35 m apart, distance differences over 10% of the longer route, and projection misses over 35 m covering at least 5% or over 100 consecutive metres. Gaps over 10 seconds remain internal quality flags for analysis. A missed fix is common and does not mean the import failed, so screens do not display per-run gap alerts. An unobserved session edge over 30 seconds or a step over 250 m prevents comparison. These are heuristics. Nearby parallel paths and short detours can still look alike.
- Earlier library entries remain readable. Re-import upgrades an entry in place, keeping its saved name and fixes. Rounded or thinned exports of the same recording also merge. Any larger difference becomes a separate entry. No original files are stored.
- src/replay/usePlayback.ts drives the replay clock by elapsed time. The map sees every frame while the controls update about every 80 ms. The lead equals ghost arrival time minus your arrival time at the same course position. Positive means ahead. The chart shows cumulative lead while each split shows the change in lead. Playback continues until both runners finish.
- src/maps/Course.tsx draws a north-up local projection using SVG. It needs no network and is the only course view on web.
- Keep clipping on the measured View around MapLibre, above MapCredits. Android's marker manager disables clipping on the map itself, so offscreen distance labels can otherwise cover the replay controls. To check, follow a replay through a kilometre and pan the marker across the bottom edge. It should disappear at the map edge and reappear when panned back.
- Native builds use MapLibre to render OpenFreeMap tiles. Settings → Maps controls the background in Explore, replay, activity summaries and segments. Streets · Auto follows the theme, Light uses Positron, Dark uses Dark and Colour uses Liberty. Routes only skips tiles. These choices extend the existing map field so old backups keep their preferences. MapCredits provides the same visible links to OpenFreeMap, OpenMapTiles and OpenStreetMap across native maps. Expo Go uses react-native-maps. The native renderer is selected before loading either SDK. Segment previews frame the selected span or the whole run and keep the original SVG for offline use. Replay loads the map automatically when online. A single activity loads it only on the Map tab, without runner markers or follow mode. The offline diagram needs no tiles. Neither view requests current location. The map opens on the whole course, follow mode frames both runners, and a manual pinch or pan suspends following until resumed. Tile providers can see the viewed area. Map SDK types stay out of the race engine.
- Target planning supports distances from 50 m through 1,000 km. Outside that range the planner explains the limit before calculating splits. Retrying a failed save writes the pending plans together so changing courses cannot save an untouched suggestion.
- The app contains no demo or sample data. The library starts empty. A single import is enough to view history. GPX files in fixtures/ exist only for automated tests.

## Live tracking

Create one `createLiveRace(ghost)` per attempt, starting at the beginning of a complete ghost route. Call `observe({lat, lon, t, accuracy})` with coordinates in degrees, strictly increasing elapsed seconds since the start signal (including stops) and optional horizontal accuracy in metres. Filter duplicate or out-of-order samples before calling. Invalid observations throw without moving the clock.

Progress is monotonic and measured in ghost GPS metres. The engine searches near the last accepted position, using recent speed and displacement to separate overlapping legs. The forward allowance is 12 m plus 9 m per elapsed second, capped at 250 m. A runner who moves farther during a dropout can lose tracking. Nearby parallel paths and missed turns on overlapping legs can produce plausible but incorrect matches.

While tracking, positive values mean ahead. Seconds compare the ghost's arrival time at current progress with elapsed time. Metres compare both positions at the same instant. Confidence drops after a gap over 10 seconds, on recovery, or when reported accuracy or route error exceeds 15 m. Accuracy worse than 35 m suppresses gaps. Three consecutive failed projections among usable observations signal off-course. During uncertainty or off-course tracking, progress holds and both gaps are null. No readings are emitted between observations, so consumers must expire stale readings themselves.

Call `finish(elapsed)` only on an explicit finish signal. It returns null unless the latest observation was accepted, is at most 30 seconds old and reached the final 35 m of route progress. A confirmed finish uses session clocks and closes the attempt. The simulator supplies the recorded duration only after all fixes have been processed.

## Repeat visits

- src/library/catalog.ts groups runs that are pairwise compatible under the alignment.ts checks. Groups and runs appear newest first. All runs tied for the shortest displayed finish receive a personal best label. Adding a run can change how older runs group, so keep the newest-first greedy pass and check every member. Saved course records describe names and historical membership and cannot prove compatibility.
- `src/library/matches.ts` remembers every GPS pair, including rejections across groups. A triangular table uses one digit per pair to index the rejection reason or success. A new run needs one verdict per existing route. Deleting a run drops its row and column. Reuse follows comparison order because forward projection tracks earlier progress. Keys include recording identity, total and cumulative GPS distances and both session-edge coverage checks. A watch refresh can change coverage while preserving absolute fix times. Renames, logs and sensor edits reuse verdicts.
- Bump `ghost-route-matches-v1` whenever matching rules change. This checksummed device cache uses the Android chunk adapter outside the verified banks and portable backups. Publish it after a successful save or confirmed restore so a failed write or cancelled preview leaves prior matches available. Missing, damaged or unreadable cache data triggers recomputation. Cache failures never invalidate recordings.
- During a rebuild, yield between pairs in 50 ms slices, since Android only resumes a timer on the next frame. `routeMismatch` first looks for one nearby segment per sample that proves the projection is within tolerance, and counts unproven samples against the normal allowance. Anything still uncertain runs the same projections as replay and stops on a decisive rejection. The proof follows the projection cost directly and assumes nothing about latitude, GPS noise, stops or recording interval. An earlier shortcut compared evenly spaced samples and gave up above about 48° latitude, after a stationary fix or with a few metres of drift, so only clean synthetic loops got faster. `projectNear` searches outwards from the expected distance and returns exactly what a full scan would. The proof runs on flat typed arrays without function calls because Hermes, unlike Node, pays for every call and allocation there. Measure changes to it in a release build. Node alone hid a 29-second first load.
- Run `npx tsx scripts/benchmarkMatches.ts` for deterministic first load, reload and insertion measurements without device I/O. Judge changes on its street loops, which add drift, a stop and a realistic latitude. `tests/routeVerdicts.test.ts` holds the matching rules without shortcuts.
- Suggestions span all compatible runs: the fastest other run and the latest run strictly earlier than the selected one. Manual choice and swapping remain.
- The app always opens on Home. Replay position lasts only for the session. While a replay is open, replayBookmark.ts identifies its pair by timed trace so a rename or refresh keeps its place and a deletion closes it.
- The ghost-runs-v1 runs key and its format stay unchanged. Failed library reads block writes until a successful retry.
- Imports report an outcome per file, including duplicates and corrupt files, and keep valid files from a mixed batch. Deletion is an explicit confirmed action.

## Course history

- `src/library/history.ts` reconciles the automatic pairwise groups with `ghost-courses-v1` metadata. IDs and names follow timed-trace fingerprints rather than display order. Largest overlap wins when groups change; ties favour the earlier metadata record. Each active fingerprint belongs to one record. Historical fingerprints and names remain locally after deletion so an original re-import can restore its name; no coordinates are duplicated into this key. Clearing app data removes both runs and metadata.
- Run and membership changes are saved together so deleting a course anchor cannot lose its name. Failed reads block changes. A failed reconciliation write still lets the library open and the next save includes any metadata that has yet to reach disk. A restore clears the retired replay key.
- The library opens `src/app/course.tsx` through a session-held course ID; no names, GPS data or fingerprints enter route URLs. Library, history, comparison and replay resolve names from the same session groups.
- PB and competition ranks use rounded finish seconds (1, tied 1, 3). Average is the arithmetic mean of all saved elapsed/GPS finish times. The progression chart uses actual recording dates, supports touch selection and accessible increment/decrement actions.
- Best splits align every attempt to the oldest currently saved reference trace using replay projection. They share kilometre boundaries and the existing 50 m remainder rule, and rounded boundary differences sum to each recorded finish. Gaps over 10 seconds exclude the affected section from bests. Changing the oldest saved trace may slightly change the common GPS boundaries. Each winning section shows its source date and ties.
- Split calculation yields between attempts and caches compact results by reference and attempt. Course measurements, segment discovery and Explore share a scheduler with a 5 ms budget per animation frame. History draws no map and makes no network or location requests.

## Replay analysis

A final remainder under 50 m joins the preceding kilometre. Split clocks are differences of rounded cumulative boundaries so each column sums to its finish. Changes and highlights use unrounded gaps and may differ by a second from subtracting displayed times.

The analysis module derives highlights from the same course alignment as the replay. It omits gains or losses that round to zero.

- The analysis sheet is expandable so the course stays visible while collapsed.
- Dragging the time gap chart maps the touch to course distance, then seeks playback to the elapsed time at that distance.
- Lead is signed cumulative time at a course position. Split gain is lead at split end minus lead at split start. Label the two separately.
- Tapping a split or the biggest gain or loss seeks to that section's start and plays until its end.
- Swapping runner and ghost keeps elapsed time rather than distance, then recomputes positions and lead.
- Playback pauses when the app leaves the foreground (AppState) and does not auto-resume.

## Theme contract

src/ui/theme.tsx provides typography, buttons, cards, segmented controls, text, row and pressable primitives. Use useTheme() in screens and SVG graphics. Use you and ghost for identity and pair colour with text labels. Use onAccent on bright controls. Figtree is the only typeface and ships locally in three weights: Medium for reading, SemiBold for labels and buttons, Bold for headings and times. Pass display to T for headings and times, which also fixes digit widths. Use Action for text buttons, IconButton for round ones and Card for surfaces so spacing and corners stay the same everywhere.

The ghost mark lives in src/brand/mark.json. The app header, race films and app icons all draw that path. After changing it or the first palette, run npx tsx scripts/brandIcons.ts and make a new native build. Icons do not update over Metro.

Home, Runs, Courses, Segments, Profile and Settings share AppearanceProvider, which loads the selected theme from preferences before mounting navigation, with ghost-theme-v1 as a legacy fallback. A single theme controls the app and videos. Old settings and backups retain the palette their colour mode displayed, avoiding a surprise appearance change. Define palettes in src/ui/palettes.ts. Pacer is the fallback, and savedPalette maps the names of retired themes to a current one with the same light or dark character. The film preview and MP4 encoder use the same palette through src/share/filmTheme.ts. Restart Metro after changing the offline renderer.

### Motion

Motion explains where something came from or confirms a touch. It should never make someone wait. Use the durations and curve in src/ui/motion.tsx rather than new values.

- Pages slide in from the right and the page beneath moves a quarter as far and dims. Android's default zoom takes 200 ms, which made going back feel abrupt. iOS keeps its native slide and swipe. Tabs are peers, so they cross-fade.
- src/ui/Sheet.tsx owns every bottom sheet. The backdrop fades separately from the panel and the header can be dragged down. Close through `dismiss`, passing any navigation as its callback. Unmounting the sheet directly skips the exit.
- `Button` handles press feedback for all text and icon buttons. `Segmented` slides its thumb. Use `Reveal` for content the runner opens, `Swap` for alternate views and `Disclosure` for chevrons. Closing is immediate.
- Animate only transforms and opacity. Keep motion off the map, charts and list rows during playback and scrolling.
- Haptics are limited to `tick` for a changed option or a scrub crossing a split, and `confirm` for a completed import, rename or deletion. Android's view constants follow the system touch feedback setting.
- Reduced motion replaces page slides with a fade and removes tab fades, sheet slides and press scaling. Reanimated skips the other effects.

Android's page timing lives in plugins/pageTransition, which copies resources that override react-native-screens' `ios_from_right` files by name. Changing them needs a native build. After upgrading react-native-screens, check that those names still exist. If they change, the slide silently returns to the library's 200 ms version.

The back gesture on Android plays the slide after release. Following the finger needs predictive back, which Expo Router only offers through its alpha `ExperimentalStack`, without transition options. Revisit when that is stable.

### First frame

A screen should paint in its final position. Tabs stay mounted, so mistakes here show only the first time each one opens.

- Wrap screens in src/ui/Screen.tsx. The native SafeAreaView applies padding a frame after mounting, which drew headers under the status bar before they jumped down.
- Use src/ui/useWidth.ts with an expected width when content depends on its measurement. Waiting for onLayout alone left run rows blank and charts misdrawn at first.
- Home prefetches the other tabs once idle. Mounting one on its first tap showed a blank screen.

### Native back transitions

The root layout supplies the navigation theme and an opaque themed parent behind the Stack. Android can expose that parent for a frame while popping a native screen; without it the frame is white. Theme colours alone do not fix this.

Manual regression check after changing the root layout, Expo Router or react-native-screens:

1. On Android, open an activity from Your runs. Return with the in-app back button, then repeat with system back.
2. Screen-record both and step through the frames. No white or light frame should appear.
3. Repeat with production-style JavaScript. Expo Go can reuse a cached `--no-dev` bundle, even on another port, so first confirm a temporary visible marker from the new bundle, or use a fresh build. Do not clear Expo Go data: that deletes saved runs.

## Achievements and the trophy cabinet

Profile is the fifth tab and holds Achievements and Settings so run screens can keep their headers for run actions. The import receipt links to medals earned on the selected run. A runner can browse tiers, view the original activity, replay a matched pair and pin up to three earned medals. The optional birthday is set in the birthday medal under Calendar. Secret challenges reveal their conditions once earned.

- The generator in src/achievements processes all saved runs in recording order using the frame scheduler. Importing older runs can move a first unlock. Deleting a run, changing a plan or removing a segment can change the collection. This keeps deduplication, restore and historical imports consistent without a second activity database.
- Use GPS distance outdoors, watch distance indoors, elapsed time, device-local dates and Monday-based weeks. Calendar medals retain one earning run per year. Exact distance surprises use hundredths of a kilometre. Ascent uses explicit watch totals to avoid counting GPS noise. Travel compares starts to the earliest saved GPS start without geocoding.
- Speed medals share the continuous best efforts, GPS quality rules and in-progress scans described under Stats. Records also track 3 km and the marathon. Compare whole seconds for records and unrounded times for strict time limits. Replaying saved history can move or remove awards when an earlier effort is faster or a gap invalidates a time. Pacing medals retain their named boundaries because they reward how the runner paced the run. Perfectly Balanced compares the first two 2.5 km splits, and Negative Split compares the two halves of the entire run.
- Ghost wins compare the previous attempt on that course. Lead changes use aligned 100 m checkpoints. Theoretical best uses eligible recorded section times from earlier attempts only. Target medals compare with the current saved plan because recordings do not contain plan history.
- The active bank stores pinned medal titles and optional birthday month and day under ghost-cabinet-v1. Merge retains these device preferences and excludes them from portable backup. Titles are pin identifiers, so migrate pins before renaming medals.
- A share preview renders only award artwork and public challenge copy or the selected medals and total distance, runs and medal count. The same SVG produces a 1080 px square or 1080 x 1920 story PNG. Web downloads the image and native opens the system share sheet. Neither includes GPS, filenames, activity dates or profile fields.


## Profile

The weekly streak on Profile uses the same local Monday–Sunday calendar and consecutive-week counter as the 4, 12 and 52 week medals. Each saved run counts in the week it started, including indoor runs. Derive the current and longest streaks from the library so late imports, restores and deletions correct both. Last week's streak stays current through Sunday while this week is open. Refresh at local midnight and on foregrounding because the week can change without an import. There are no reminders or stored counters.

While a streak is active, the share icon opens the existing post or story preview. Only the two streak lengths and themed Ghost Runner artwork go into the PNG so sharing reveals no dates, identity or routes.

Profile → Gear tracks running shoes. Name a pair, enter distance from outside the library and set a personal limit. The first active pair starts with the default switch on. The editable starting suggestion is 600 km or 375 mi. Wear is the share of that limit used, with a reminder in Profile when reached. It cannot measure the physical condition of a shoe. Retiring keeps the history and clears its default status. Bring back restores availability without changing the current default. Deleting a pair clears its links and starting distance while keeping every run.

On an active pair, **Assign past runs** opens a virtualised list. Use Unassigned to fill gaps, Other pairs to move runs or This pair to remove links. Select all, a year then all, whole months or individual runs. Changing the filter or year clears selection so a save only affects visible results. The button previews the count and distance.

Design references checked in December 2026

- [COROS](https://support.coros.com/hc/en-us/articles/30206047249556-Gear-Tracking) puts gear under Profile and accepts starting mileage. This avoids the manual activity workaround in [Strava](https://support.strava.com/en-us/articles/15402143-how-do-i-add-gear-to-my-activities-on-strava). Keep one default and let runners swap or clear it directly on the activity summary.
- [Garmin Connect](https://support.garmin.com/en-MY/?faq=9EtB5L0OA26gp56Yv9tyH9) supports applying gear to existing activities. [Runners report](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/433062/how-do-i-add-shoes-from-my-gear-list-to-an-activity) that a first-use date can hide a pair from older runs. Keep all active pairs available regardless of recording date.
- [ShoeCycle](https://shoecycleapp.com/) uses visual alerts and keeps retired pairs. A wear bar and an in-app reminder fit this local workflow without notification permissions.

The Profile tab owns the local ghost avatar. Its colour, expression and headwear are independent of medal progress so every option works with an empty library. The editor previews a draft and writes only on Save. The avatar has its own bank key, ghost-avatar-v1, so a cabinet edit cannot overwrite it. As with the local cabinet, merging a backup keeps the current avatar and portable backups omit it.

Profile and Achievements share the PNG preview and export sheet in src/share/ImageShare.tsx. Avatar images contain only the chosen ghost, themed artwork and Ghost Runner name, without medal or activity data.

## Routes tab

Courses and Segments share one Routes tab to keep navigation compact. Nested routes retain their individual paths so segment discovery still follows screen visibility.

## Stats

Stats has a dedicated tab because aggregate charts span the whole library. Routes keeps the five-tab layout. A single scroll replaces nested section and metric tabs. Tap a scoreboard value to swap it with the headline without losing the selected date. The four distance tiles show the fastest continuous 1 km, 5 km, 10 km and half marathon in the selected period, with a monthly trend and lifetime PB at the inspected month. Unavailable distances are disabled. Volume and performance share the selected calendar year, defaulting to the latest year with saved recordings. The current year stops today. Weekly volume shows 12 Monday-based weeks ending in the selected period, including the partial final week. Purple ticks show the trailing four-period mean for weeks or months. Wait for four active periods in the series before showing averages to avoid treating a sparse initial import as a baseline. Thereafter include empty periods and the partial final period, withholding averages with missing climb data. Monthly volume and the heatmap stay within the selected year. Year comparisons align calendar dates and clamp 29 February to 28 February where needed. Rolling distance records use the entire library.

The date picker pads its scroll content above the system navigation area so the final year stays reachable. It also offers All time. It shows totals from the first through the last saved run, yearly or monthly scoreboard bars, monthly cumulative distance and performance, and counts of active weeks and months. Months are identified by both year and month so January totals from different years never merge. Empty periods between recordings remain visible. A single month needs no duplicate volume chart.

The stats helpers consume the merged saved library, exclude derived replays and use local start days, recorded distance, elapsed time and explicit ascent. Missing history can look like inactivity. Climb bars require complete watch totals and the summary reports coverage. Calendar arithmetic uses UTC ordinals of local dates to avoid daylight saving errors. Charts use the existing SVG renderer and theme, accept touch and accessibility adjustments, and show faster times higher up.

Distance bests can fall anywhere in a recording so a warm-up or cool-down cannot hide a faster effort. Use GPS metres and elapsed seconds between timed crossings. Count pauses inside the window, excluding time before departure and after arrival. Between fixes the clock is linear in distance, so the minimum occurs with at least one edge on a fix. `engine/bestEffort.ts` advances both edges in order and interpolates the opposite edge. Split the trace at gaps over 10 seconds (as for segment bests) and steps beyond the live tracker’s allowance of 12 m plus 9 m per second, capped at 250 m. This avoids crediting unobserved distance or a GPS spike while keeping clean stretches on either side eligible.

Stats scans with `useWork`, yielding even within long recordings. Cache only the times by trace so changing the date range avoids another GPS scan. Round the fastest efforts to whole seconds for monthly bests and records. Earlier records carry forward into lifetime PBs but cannot win a tile outside their period.

Performance uses one pace per run. Negative splits compare elapsed halves by distance. Matched progress compares median finish times for the two halves of the selected period, requiring two runs per half on each course. The median percentage change gives each course equal weight. Overlapping segments stay separate to avoid counting the same effort repeatedly. Training intent and conditions can differ, so this describes recorded times only.
