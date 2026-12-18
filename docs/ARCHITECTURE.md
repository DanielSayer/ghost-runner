# Architecture and design decisions

## Keep the first version local

One Expo TypeScript app is enough for the import and replay workflow. No server or credentials are needed. App.tsx owns the library and current pair. Keep native APIs at the boundary so the race calculations can run under Node. Extract a shared engine package when a second consumer needs it.

- src/library.ts handles the document picker and versioned AsyncStorage key. This first pass serialises the library together. Move to indexed storage with per-activity track data before supporting large libraries. GPS data is sensitive and the store is not separately encrypted.
- src/import.ts decodes single-segment GPX and Garmin FIT records into timestamped coordinates. Timestamps are elapsed seconds from the first fix, including pauses. Distance is measured from GPS fixes, so results may differ from a watch.
- src/race.ts builds a monotonic distance lookup by projecting samples onto nearby segments of the other track. A progress window reduces jumps between adjacent legs. Initial thresholds allow 12% distance difference, 60 m endpoint error and fewer than 8% of samples farther than 35 m away. These are heuristics to validate against real runs. Partial routes, long dropouts and ambiguous laps can misalign.
- src/Replay.tsx advances both tracks by elapsed time. The lead equals ghost arrival time minus your arrival time at the same course position. Positive means ahead. The chart shows cumulative lead while each split shows the change in lead. Playback continues until both runners finish.
- src/Course.tsx draws a north-up local projection using SVG. It needs no network and is the only course view on web.
- On native (including Expo Go) a react-native-maps view renders the same points. The runner opts in with a Map / Route switch; Route stays offline and requests no tiles or location. The map opens on the whole course, follow mode frames both runners, and a manual pinch or pan suspends following until resumed. Map tiles come from the platform provider, which can see the viewed area. Map SDK types stay out of the race engine.
- The app contains no demo or sample data. The library starts empty until the runner imports two real runs. GPX files in fixtures/ exist only for automated tests.

## Replay analysis

The analysis module derives highlights from the same course alignment as the replay. It omits gains or losses that round to zero.

- The analysis sheet is expandable so the course stays visible while collapsed.
- Dragging the time gap chart maps the touch to course distance, then seeks playback to the elapsed time at that distance.
- Lead is signed cumulative time at a course position. Split gain is lead at split end minus lead at split start. Label the two separately.
- Tapping a split or the biggest gain or loss seeks to that section's start and plays until its end.
- Swapping runner and ghost keeps elapsed time rather than distance, then recomputes positions and lead.
- Playback pauses when the app leaves the foreground (AppState) and does not auto-resume.

## Theme contract

src/theme.tsx provides the default night palette, typography, radius, text, row and pressable primitives. Use useTheme() in screens and SVG graphics. Use you and ghost for identity and pair colour with text labels. Use onAccent on bright controls. Inter is the reading face and Barlow Condensed ExtraBold Italic is the display face. Both ship locally.

To add a theme, define a value satisfying typeof night and wrap the app content in Theme.Provider above all consumers. Select status bar style for the background and load any additional fonts at the root. Verify contrast, map labels and the narrow layout. There is no theme picker yet.
