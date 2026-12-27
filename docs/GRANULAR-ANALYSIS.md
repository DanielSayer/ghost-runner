# Granular race analysis

Saved-run replays support 100 m, 250 m, 500 m and 1 km intervals, with 1 km the initial default. Every final partial split is shown, including a short final remainder. Course History continues to use its existing kilometre splits and remainder rule in `analysis.ts`.

Open Race analysis to select a split or enter custom start/end course metres. The custom endpoint sliders have one-metre steps; numeric entry accepts fractional metres. A rounded finish is clamped to the actual course end, and the start must still precede it. Selection pauses at the first runner's arrival at the stretch. Replay covers both runners crossing it and pauses at the last arrival. The replay slider spans that time window; chart scrubbing inside it retains selection, while seeking outside clears selection. Full race clears the window. Swapping runners preserves the selected ground using route alignment.

The chart and Lead labels show cumulative lead: positive means you arrived earlier. Change is the difference between the leads at the two boundaries, equal to ghost stretch time minus your stretch time. A runner can lose time while still ahead. Calculations retain full precision; stretch clocks and changes are independently rounded to tenths for display, so displayed subtraction can differ by 0.1 seconds. Changes below 0.05 seconds display as Level.

Costliest stretch uses a rolling window of the chosen interval, shortened to the entire track only if necessary. It searches timing and alignment knots and knots shifted by the window length, rather than just fixed split boundaries. Equal minima select the earliest window. No loss card is shown when every window is level or a gain. Times interpolate recorded samples and are estimates, particularly around GPS gaps; this feature cannot recover unrecorded timing detail.

Show gains / losses colours the native map and offline route by change within the chosen splits. Solid lime sections indicate gains, dashed peach sections losses, grey sections ties. White highlights the selected stretch. Adjacent same-sign sections merge and overlay geometry is cached during playback. The analysis table virtualises its rows and is unmounted while collapsed.

## Validation

- `npm test` covers rolling losses across boundaries, comparison against a dense independent scan, all interval lengths, partial/short tracks, ties, fractional times, clamped/reversed custom bounds, aligned swaps and both-runner playback windows. Existing Course History tests pass unchanged.
- `npm run lint` and `npm run check` pass.
- Pixel 9 Pro Android 16 emulator, Expo Go: checked all four interval controls, custom 350–850 m selection, displayed runner times/change/lead, bounded replay reaching its end, preserved selection and reversed gain on swap, map overlays, and offline route overlays with Wi-Fi disabled and airplane mode enabled. Restored networking afterwards.
- Enlarged Android text checked with extra-extra-large system text. Restored previous large setting afterwards.
- Physical phones, iOS, screen-reader operation and measured frame-rate/long-track performance have not been validated. Interval and custom selection are session-only and reset when leaving replay.

Mobile UX design was delegated to and completed by Claude Opus 5.5. The implementation retains the requested 1 km default and exact chosen rolling-window length rather than the designer's suggested adaptive defaults/minimum window.
