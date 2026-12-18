# GPX test fixtures

Synthetic runs of the same ~1 km circular loop (radius ≈159 m, centre 51.5000, -0.1500). Both start and finish at the south point (51.498570, -0.150000) and go counter-clockwise. Each file has 41 `<trkpt>` (lat, lon, time): 40 segments plus a closing point equal to the start.

| File | Start (UTC) | Total time | Interval | Pace | Haversine distance | GPS drift |
|---|---|---|---|---|---|---|
| `loop-run-a.gpx` | 2026-12-01T07:00:00Z | 300 s (5:00) | 7.5 s (rounded to whole seconds, so 7 or 8 s) | ~5:01 /km | ~997.9 m | none, points exactly on circle |
| `loop-run-b.gpx` | 2026-12-08T07:00:00Z | 320 s (5:20) | 8 s | ~5:18 /km | ~1007.0 m | up to ±4 m per axis on interior points (fixed seed); start/end not drifted |

## Expected comparisons (B as runner, A as ghost)

- B finishes **20 s behind** A.
- At the same point index *i*, B's elapsed time is `8i` s and A's is `round(7.5i)` s, so B falls behind ~0.5 s per point (gap ≈ 10 s at halfway, point 20).
- Point *i* in both files is at the same angle on the loop, so position offsets come only from drift (≤ ~6 m).
- B's distance comes out ~9 m longer than A's because drift adds zig-zag. Distance checks should use a tolerance of roughly ±15 m.
