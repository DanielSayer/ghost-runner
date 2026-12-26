import type { Run } from "../engine/recording";
import { isLoop, windows, type Result } from "../segments/model";
import type { Score } from "./ledger";

// Only saved boundaries are stable enough for a collectible. Keep a single
// best reliable pass per activity, as in segment Insights.
export function* segmentHistory(results: Result[]) {
  const laps = new Set<Run>(),
    passes = new Map<Run, Map<Result, number>>(),
    hills = new Set<Result>();
  const best = new Map<Result, number>(),
    records = new Map<Result, number>();
  for (const result of results) {
    const { route, efforts } = result;
    if (route.kind) continue;
    if (isLoop(route))
      for (const e of windows(efforts, 10))
        if (!e.uncertain) laps.add(e.source);
    const first = route.source.points.find((p) => p.d >= route.from)?.altitude;
    const last = route.source.points.find((p) => p.d >= route.to)?.altitude;
    if (first != null && last != null && last - first >= 10) hills.add(result);
    for (const e of efforts) {
      if (e.uncertain) continue;
      const row = passes.get(e.source) ?? new Map<Result, number>();
      row.set(
        result,
        Math.min(row.get(result) ?? Infinity, Math.round(e.end - e.start)),
      );
      passes.set(e.source, row);
    }
    yield;
  }
  return (run: Run, score: Score) => {
    if (laps.has(run)) score("Running in Circles");
    for (const [result, time] of passes.get(run) ?? []) {
      const previous = best.get(result);
      if (previous === undefined || time < previous) {
        best.set(result, time);
        if (hills.has(result) && previous !== undefined) {
          const count = (records.get(result) ?? 0) + 1;
          records.set(result, count);
          score("King of the Hill", count);
        }
      }
    }
    score("Segment Hunter", best.size);
  };
}
