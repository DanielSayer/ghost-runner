import { compare } from "../engine/alignment";
import { metres } from "../engine/geometry";
import type { Run } from "../engine/recording";
import { recordedSplits } from "../library/splitTiming";
import type { Score } from "./ledger";

// Only retain the checkpoint summary for adjacent attempts. Re-importing
// one activity should not require projecting every unchanged pair again.
type Checkpoints = { changes: number; min: number; last: number };
const checkpointCache = new WeakMap<Run, WeakMap<Run, Checkpoints>>();
function checkpoints(run: Run, ghost: Run) {
  let row = checkpointCache.get(run);
  if (!row) checkpointCache.set(run, (row = new WeakMap()));
  const cached = row.get(ghost);
  if (cached) return cached;
  const alignment = compare(run, ghost);
  if (!alignment.matches) return;
  let changes = 0,
    lead = 0,
    min = Infinity;
  for (let d = 100; d < run.distance; d += 100) {
    const delta = alignment.gap(d);
    min = Math.min(min, delta);
    if (lead * delta < 0) changes++;
    if (delta) lead = delta;
  }
  const result = {
    changes,
    min,
    last: run.distance > 100 ? alignment.gap(run.distance - 100) : 0,
  };
  row.set(ghost, result);
  return result;
}
export function race(run: Run, ghost: Run, score: Score) {
  const gap = ghost.duration - run.duration;
  score("First Encounter", true, ghost);
  score("Photofinish", gap > 0 && gap < 1, ghost);
  score("Heartbreak", gap < 0 && gap > -1, ghost);
  score("Déjà Vu", Math.abs(gap) <= 1, ghost);
  score("Close Call", gap > 0 && gap <= 5, ghost);
  const summary = checkpoints(run, ghost);
  if (!summary) return;
  const { changes, min, last } = summary;
  score("Cat and Mouse", changes >= 5, ghost);
  score("Untouchable", gap > 0 && min > 0 && min !== Infinity, ghost);
  score("Back From the Dead", gap > 0 && min <= -30, ghost);
  score("Last Laugh", gap > 0 && last < 0, ghost);
}
function course(total: number) {
  const times = new Set<number>(),
    attempts: Run[] = [],
    sections: number[] = [];
  let best: Run,
    records = 0,
    lastWeek = -1,
    weekly = 0,
    lost = false,
    oldIndex = 0,
    oldestLoss: Run | undefined;
  return (run: Run, week: number, score: Score) => {
    const last = attempts.at(-1),
      time = Math.round(run.duration);
    if (last) {
      const age = (run.start - last.start) / 86400;
      if (age >= 365) score("Old Friend");
      const anniversary = new Date(last.start * 1000);
      anniversary.setMonth(anniversary.getMonth() + 6);
      if (run.start * 1000 >= anniversary.getTime()) score("Long Time No See");
      const delta = Math.round(best.duration) - time;
      if (delta > 0) {
        score("Better Every Time", ++records, best);
        score("Unfinished Business", lost, best);
        score("Third Time Lucky", attempts.length === 2, best);
        score("Every Second Counts", delta === 1, best);
        score("Ageing Like Wine", run.start - best.start >= 365 * 86400, best);
        lost = false;
      } else {
        records = 0;
        if (delta < 0) lost = true;
        score("Almost Famous", delta >= -5, best);
      }
      if (
        attempts.length >= 2 &&
        sections.length &&
        run.duration < sections.reduce((a, b) => a + b, 0) &&
        sections.every(Number.isFinite)
      )
        score("The Holy Grail");
      while (
        oldIndex < attempts.length &&
        run.start - attempts[oldIndex].start >= 365 * 86400
      ) {
        const candidate = attempts[oldIndex++];
        if (!oldestLoss || candidate.duration > oldestLoss.duration)
          oldestLoss = candidate;
      }
      if (oldestLoss && oldestLoss.duration > run.duration)
        score("Skeletons in the Closet", true, oldestLoss);
    }
    if (!best || time < Math.round(best.duration)) best = run;
    if (times.has(time)) score("A Glitch in the Matrix");
    times.add(time);
    attempts.push(run);
    score("visits", attempts.length);
    weekly = week === lastWeek ? weekly + 1 : 1;
    lastWeek = week;
    score("Old Habits", weekly);
    if (total >= 3 && attempts.length < total)
      recordedSplits(attempts[0], run).forEach((s, i) => {
        sections[i] = Math.min(
          sections[i] ?? Infinity,
          s.gap ? Infinity : s.elapsed,
        );
      });
    return last;
  };
}
export function courseHistory(groups: { id: string; runs: Run[] }[]) {
  const sizes = new Map(groups.map((g) => [g.id, g.runs.length]));
  const histories = new Map<string, ReturnType<typeof course>>(),
    times = new Map<number, string>();
  const recent: string[] = [],
    firsts: Run[] = [];
  const slowest = new Map<string, Run>(),
    prior = new Map<string, Run>();
  let consecutive = 0,
    reversed = false,
    year = 0;
  return (id: string, run: Run, week: number, score: Score) => {
    const y = new Date(run.start * 1000).getFullYear();
    if (y !== year) {
      for (const [k, v] of slowest) prior.set(k, v);
      year = y;
    }
    const older = prior.get(id);
    if (older && older.duration > run.duration)
      score("Ghost of Christmas Past", true, older);
    if ((slowest.get(id)?.duration ?? 0) < run.duration) slowest.set(id, run);
    if (!histories.has(id)) {
      histories.set(id, course(sizes.get(id)!));
      if (!reversed) {
        for (const other of firsts) {
          if (
            metres(run.points[0], other.points.at(-1)!) > 35 ||
            metres(run.points.at(-1)!, other.points[0]) > 35
          )
            continue;
          const back = {
            ...other,
            points: other.points
              .slice()
              .reverse()
              .map((p) => ({
                ...p,
                d: other.distance - p.d,
                t: other.duration - p.t,
              })),
          };
          if (compare(run, back).matches) {
            reversed = true;
            score("The Wrong Way");
            break;
          }
        }
        firsts.push(run);
      }
    }
    const time = Math.round(run.duration);
    if (times.has(time) && times.get(time) !== id) score("What Are the Odds?");
    times.set(time, id);
    consecutive = recent.at(-1) === id ? consecutive + 1 : 1;
    recent.push(id);
    if (recent.length > 5) recent.shift();
    score("Groundhog Day", consecutive);
    score("Change of Scenery", new Set(recent).size);
    score("courses", histories.size);
    return histories.get(id)!(run, week, score);
  };
}
