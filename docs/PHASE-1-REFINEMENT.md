# Phase 1.5 — Replay refinement

**In progress before live racing.** A runner can open two past runs, recognise the course and find the exact stretch where the race changed. The comparison should be useful even if we never record a live run.

## 1. Make the course recognisable

Native builds, including Expo Go, use [react-native-maps](https://docs.expo.dev/versions/latest/sdk/map-view/) behind a native course component. The map is an explicit opt-in through a visible Map / Route switch. Route is the offline SVG diagram and is the only view on web. There is no demo data, so only imported real runs are ever drawn.

- Start with the whole course in view. Show enough street, path, water and park detail to recognise the route. Keep the basemap quiet and test the lime route and lilac ghost over light and dark areas.
- Mark the start, finish and kilometre points. Combine coincident start and finish pins. Keep runner labels separate when positions overlap, including at the start.
- Support pinch, pan, recentre and a follow mode that frames both runners. A manual gesture suspends following until the runner asks to resume. Scrubbing should never reset a manually chosen view.
- Render the route once per course change. Feed both markers from the same replay clock and alignment as the chart. Keep map SDK types out of the race engine.
- Keep replay independent of map loading. Explain that online maps can reveal the viewed area to a provider. Allow route-only use without requesting tiles or current location.

**Verified in Expo Go on the Pixel 9 Pro** with a pair of real FIT imports, whole-course framing, follow mode, full-screen playback, pan, pinch and scrubbing. Web uses the route diagram. Cold offline startup and iOS remain unverified.

**Check** on the Pixel with a real pair, including a zoomed turn, close finish, manual pan during playback and a cold offline start with no tiles. If the map fails, the runner must still be able to finish the replay. Verify provider configuration separately before distributing native builds.

## 2. Make the numbers trustworthy

- Preserve FIT session duration, timer time, device distance and GPS sample bounds separately. Use elapsed time for replay, including pauses. Use a valid single-session elapsed duration for the finish, holding the last known position across a short missing tail. Flag larger gaps. Fall back to first and last timed fixes for GPX or missing session metadata.
- Label watch totals and GPS-derived distances distinctly. Keep route alignment based on geography. Round only for display. Collapse a tiny trailing split into the previous row while preserving the actual distance and finish time.
- Test repeated laps, out-and-backs, offset starts, dropped samples and different courses. Show why a pair cannot be compared. Reject uncertain matches until partial-route alignment is reliable.
- Synthetic fixtures are for automated tests only and never appear in the app. Keep personal FIT files, names, coordinates and screenshots of private routes out of Git.

**Check** the December pair privately. Session times should round to 23:35 and 25:43, a 2:08 difference rather than the current 2:07. Swapping runners must reverse the finish gap. No extra one-second split. These are watch times, not official results.

## 3. Put the race and analysis together

- Lead with the map, both run dates, current gap and play control. Keep them visible together on the Pixel. Use a compact bottom panel that expands into analysis and preserves the playhead when collapsed.
- Make the time-gap chart scrubbable. Label zero, ahead and behind. Show signed values and a shared cursor across the map, chart and active split. Format long gaps as minutes and seconds.
- Highlight the biggest gain and loss by split. Tap a split to seek to its start, frame the segment and show both split times. Distinguish a split gain from the cumulative lead.
- Keep restart, swap and speed easy to reach. Preserve the elapsed time on swap. Give each action a screen-reader label and at least a 48 dp touch target. Use theme tokens for map overlays, chart and selection states. Never rely on colour alone.

**Check** starting from the finish, find the most costly kilometre in one tap and replay it without losing the comparison. Test 1× and 60×, rapid seeks, switching views and returning from the background. Inspect small screens and large text.

## 4. Make repeat visits easy

- First launch shows an empty library and asks the runner to import two real runs. There is no demo. Returning users resume their last valid pair paused at the saved time. If one run was deleted, return to the library.
- Group runs by course, show date, distance and finish time, and suggest the fastest compatible run and most recent previous run. Keep manual selection and swapping.
- Show per-file results for mixed imports, duplicates and corrupt files. Keep valid imports. Make deletion explicit and recover gracefully from storage errors.

**Check** import two files, close the app, reopen, resume, delete one and choose a replacement. Repeat with duplicate and malformed files. Verify on Android directly, not only in a web browser.

**Verified in Expo Go on the Pixel 9 Pro emulator.** Two real FIT recordings grouped together. Swapping and relaunching preserved the paused position. With isolated storage, deleting a run returned to the library after relaunch. A single batch restored the missing run, detected the duplicate and rejected a malformed GPX. The replacement comparison opened successfully. Storage failures and legacy metadata refresh have automated coverage.

## Phase 2 entry criteria

Complete the four checks above, pass TypeScript and regression tests, and run a full replay on a physical phone to assess motion and responsiveness. Record any untested platforms. Review the result before starting live GPS work.

Defer cinematic 3D terrain, offline tile downloads, social features and watch integrations. Share-sheet import, extra sensor metrics and partial-course racing remain separate backlog candidates. Revisit the map renderer if the Expo Go experiment exposes a concrete limitation.
