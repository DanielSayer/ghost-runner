# Segments

Open **Segments** for repeated loops, routes and shared stretches. Open a discovery to try it immediately, or save it to keep the same boundaries. Indoor runs have no geographic crossings and are excluded from discovery and matching. On a GPS activity summary, **Create segment** starts from that recording. Use the sliders, step buttons or metre fields to select 100 m through the entire GPS trace. The preview zooms to a short stretch. Mark a hill, a kilometre and a whole parkrun separately if they matter to you. They can overlap.

## Racing

Tap either effort to choose another pass. Each row shows the activity date, occurrence number and original GPS distance range. Check boundaries shows where each pass sits on its full recording. Both clocks begin at the selected crossings. Effort times come from timed fixes, so they can differ from the watch's full-session elapsed time.

On a loop, increase **Laps per effort** to compare consecutive circuits. For example, a ten-lap visit offers six possible five-lap sequences. A rest at the line can separate individual efforts. The elapsed time of a sequence includes that rest. Leaving the circuit breaks a sequence. The replay still checks both clipped tracks for compatible coverage before starting. The original activities, course PBs, trends, suggested ghosts and theoretical best sections stay separate.

## Reading Insights

- Single efforts contribute to a session's best, median and spread. Spread is the median absolute deviation from the session median, shown with at least three efforts. Typical session is the median of session medians.
- For overlapping efforts or multiple laps, only the fastest reliable window per recording enters Insights. All windows remain available for racing.
- Recent best uses the newest half of sessions, rounded down and capped at five. PB progression uses whole seconds. The race picker shows tenths.
- When it would narrow the results, the heart rate filter offers 10 bpm ranges containing at least three measured efforts across two or more runs. It needs at least 30 seconds per effort and 80% coverage. It uses the effort's time-weighted readings. Heart rate can lag on short reps.
- A slower session can reflect a different workout. The app describes recorded performances without estimating fitness or classifying workouts.

## Matching and local data

The matcher checks route order and direction, interpolates the start and finish crossings and keeps distinct visits. Estimated efforts (including gaps over ten seconds and uncertain crossings) are excluded from bests and Insights. GPS can still confuse close parallel paths, miss a lap in heavy drift or shift a boundary. A discovery is a suggestion. Mark a segment manually to choose the exact reference or to find a shorter stretch.

Discovery checks a coarse spatial index before verifying candidates against full tracks. It looks for circuits from 140 m and shared paths from 400 m before refining the crossings. It ranks routes and stretches by visits and length, with up to 12 suggestions in each category plus repeated loops. Saved segments are matched first. Home can precompute discovery while idle. Achievements and import results also resolve saved segments so medals work before opening Segments. Only saved boundaries count towards medals because automatic suggestions can change as the library grows. Uncertain efforts are excluded. Hill records use one best pass per run and require a net climb of at least 10 m on the reference. Loop medals require ten connected reliable passes. Results are cached in memory for the current run library.

The local segment store contains the source recording fingerprint, two GPS distances and a name. Replays store a recipe with timing signatures and crossing bounds. Neither creates new saved activities. Deleting the source makes the segment unavailable until the same trace is imported again. Removing a segment leaves the activities intact and the engine may rediscover the same ground.

## Checks for future changes

Use synthetic recordings for automated tests. On a phone check the 1 km approach, five to ten park laps, rests, a partial last lap and the return home. Check both directions, a separate 800 m circuit, a noisy 5 km inside a longer run, two sessions with different training intensities and gaps at the gates. Verify save, rename, removal, replay continuity after a rename, large text and offline performance on a large library. Keep personal traces out of Git.
