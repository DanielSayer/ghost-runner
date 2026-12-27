# Theoretical best ghost

Course History's Best splits offers a replay of the latest attempt against a composite ghost. Race on any attempt also offers Theoretical best alongside real recordings. The composite is explicitly labelled as neither a recorded run nor a prediction. It never enters saved activities, attempt counts, rankings, PBs or progression charts.

The oldest available attempt (recording identity breaks equal-date ties) defines the common route. Each section uses the same geographic start and end across all attempts through the existing progress-constrained route alignment. Sections are 1 km plus the final remainder; a remainder under 50 m joins the preceding kilometre, consistent with Best splits. GPS distances and section durations are interpolated estimates, not certified course measurements.

Winners use unrounded elapsed time, including recorded pauses and short session endpoint holds. Missing GPS intervals over 10 seconds exclude the affected section. First/final sections with endpoints more than 10 m from the reference are conservatively excluded, as are sections covering less than 90% of the reference section distance. Every section needs an eligible source and at least two compatible saved attempts are required. Exact ties prefer the fastest whole attempt, then the newest, then recording identity. Contributor disclosure identifies the chosen source and other ties. A composite may currently use just one attempt and may equal the PB; missing coverage in the PB may also make the eligible composite slower, with an explanation in Course History.

Every contributing fix and geographic mapping knot is retimed onto the shared route. Stationary fixes and within-section changes of speed are retained rather than replacing each section with average pace. Flat projections retain both crossing edges, separated by a sub-microsecond for interpolation. Alignment follows accepted progress through turns within its existing global window, avoiding the wrong leg under uneven GPS distance drift. Sensors and watch totals are not invented for the synthetic trace. Smaller analysis stretches may show gains even though the composite is fastest over its original sections.

An open replay is identified by an in-memory recipe and its clock, for the session only. When saved runs change, it is rebuilt from the saved sources and stays paused. The recipe covers identities, distances and timing; a changed, deleted or added source invalidates progress instead of silently substituting a different ghost at the old clock. Renames and ordering changes preserve it. Course names retain their existing independent persistence. Derived traces are rejected by activity storage and decoding.

## Validation

Synthetic regressions cover section selection, partial and tiny finishes, distance differences, source pacing and pauses, session holds, repeated out-and-back legs, deterministic ties, missing coverage, statistics isolation, balanced display rounding and recipe restoration/invalidation. Run `npm test`, `npm run lint` and `npm run check`.

Split preparation yields between attempts and caches derived traces for the current source set.

## Accuracy limits

Noisy loops around 120–150 m can still align to an adjacent lap and produce an optimistic composite. The conservative 10 m endpoint rule can exclude fully covered sections when an entire trace is offset sideways, or the oldest reference started late. Missing distance within the 10 m tolerance can still create a small apparent gain. Treat the result as an estimate from these recordings rather than an exact attainable time. Real-world validation of these cases remains open.
