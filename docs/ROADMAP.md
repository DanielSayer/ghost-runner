# Ghost Runner roadmap

Phase 1 is in progress. The Expo SDK 58 app supports file picking, local storage, complete courses, [segments and partial matches](SEGMENTS.md), replay and splits. Native builds show a map in replay and on the activity Map tab, with an offline route diagram as fallback. Web uses the diagram. The library starts empty. Installed-build sharing, extra sensor data and physical-device validation remain open. The current priority is making saved runs easy to compare and replay smoothly on a phone.

Ghost Runner lets you race a "ghost" of a past effort (yours or someone else's) on the same route.

## Principles

- Offline first. Core features work with no account and no network.
- Your data stays on device unless you choose to share it.
- Ship small, testable slices. Each phase should be usable on its own.

## Phase 1: offline import, matching and replay

Goal: load two activities, line them up on the same route and replay them side by side.

- Import GPX and FIT files from the device (share sheet and file picker).
- Parse to a common track model: timestamped points, distance, elevation, optional heart rate and cadence.
- Store activities locally (on-device database).
- Route matching: detect whether two tracks cover the same route and align them by distance along the route, not by clock time.
- Handle partial overlap, loops, out-and-backs and GPS noise. Flag low-confidence matches rather than hiding them.
- Replay: map and timeline showing both runners moving, with play, pause, speed control and scrubbing.
- Gap analysis: live time and distance gap, splits per km, where time was won or lost, chart of gap over distance.
- Basic activity list, detail view and delete.

Open risks:

- Validate the Garmin FIT decoder against watch exports and measure bundle size.
- Matching quality on real-world, noisy tracks. Needs a test set of sample files.
- Map rendering performance with long tracks on low-end Android.

Done when: a user can import two GPX or FIT files of the same route, fully offline, and scrub a replay that shows an accurate gap.

## Phase 1.5: replay refinement

[Refinement plan and acceptance checks](PHASE-1-REFINEMENT.md). Prioritise geographic mapping in Expo Go, trustworthy timing, interactive split analysis and a library that remembers the last race. The [activity library](ARCHITECTURE.md#repeat-visits) now groups courses, suggests ghosts and restores the last valid comparison paused. Physical phone validation remains open.

## Course History milestone

Implemented: local course names with stable identity, PB/average/latest times and tied ranks, a finish progression chart, aligned fastest recorded splits and all attempts linked to existing comparison and replay. Engine regressions, lint, TypeScript and Android bundling pass. Native UI validation remains open: the Pixel 9 Pro emulator reported offline after ADB recovery; physical phones and iOS were not tested.

## Granular race analysis milestone

Implemented: 100/250/500 m and 1 km splits, custom stretches, separate change and cumulative lead, rolling costliest stretches with replay, and gain/loss overlays on map and offline route. Course History helpers are preserved. [Behaviour and validation](GRANULAR-ANALYSIS.md). Android Expo Go verification and 87 engine tests pass; physical-device and iOS validation remain open.

## Frictionless activity imports milestone

Implemented: phone-first COROS guide, multi-file picker, bounded ZIP history imports, concise partial-success results and comparison links. New installed builds register file share/open entry; Expo Go uses the picker. [Behaviour, limits and verification](ACTIVITY-IMPORTS.md). Android Expo Go picker-to-replay checks pass. Installed-build incoming-share delivery, physical phones and iOS remain unverified.

## Automatic COROS imports milestone

Implemented: background checks with a local notification, saved markers in the COROS list and merging of different exports of one recording. No server is used. [Behaviour and limits](ACTIVITY-IMPORTS.md#automatic-imports). A real COROS account and a physical phone remain unverified.

## Theoretical best milestone

Implemented: fastest shared geographic sections combined into a derived ghost, latest or selected-attempt replay, source disclosure, preserved pacing and safe recipe restoration. Real activity stats remain separate. [Behaviour and validation](THEORETICAL-BEST.md).

## Phase 2: live racing (deferred)

The standalone [live engine](../src/engine/live.ts) and [recording simulator](../scripts/simulate.ts) support offline development. Keep live racing as a future option. Revisit GPS integration, audio cues and the live race screen when there is a clear need to race during a run. Finishing replay refinement does not automatically start this work.

Goal: run against a ghost in real time.

- Pick a ghost (past activity) and a start point on its route.
- Live GPS tracking, including background location with the screen off.
- Real-time position on route and gap to the ghost.
- Audio cues: ahead or behind, gap changes, splits. Works with music playing and screen locked.
- Fully offline during the run, including cached map tiles or a no-map mode.
- Save the live run as a new activity, then review it with the phase 1 replay.
- Handling for going off route, pauses, GPS dropouts and auto-resume.

Open risks:

- Background location and battery use, plus iOS and Android permission and store review rules.
- GPS accuracy in cities and under trees causing a jumpy gap.
- Needs a development build (not Expo Go) for native location and audio modules.

Done when: a user can complete a real run against a ghost with the phone in a pocket and hear accurate gap updates, with no network.

## Phase 3: connected services and social

Goal: get activities in and out easily and race other people.

- Connected services: import from platforms such as Strava, Garmin Connect and Apple Health / Health Connect, subject to each platform's API terms and approval.
- Export and share: share a replay or result as an image, video or link; export GPX.
- Friends: accounts, friend list, race a friend's shared activity as a ghost.
- Optional leaderboards per route or segment.
- Watches: companion apps (Apple Watch, Wear OS) for live gap display and cues; Garmin via Connect IQ to be investigated.
- Privacy controls: private by default, hide start and finish areas, per-activity sharing.

Open risks:

- Requires a backend, auth and ongoing hosting cost, which phases 1 and 2 avoid.
- Third-party API access can be limited, rate-limited or revoked.
- Watch apps are largely native work outside Expo's managed tooling.

## Not planned yet

- Goals. [Design notes](GOALS.md) are parked for more thought.
- Monetisation.
- Coaching, training plans or workout generation.
- Non-running sports (may come for free with cycling GPX/FIT, but not a target).
