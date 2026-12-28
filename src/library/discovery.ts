import { type Result, duration as effortTime } from "../segments/model";
import { indoorLabel, type Run } from "../engine/recording";
import type { RunType } from "../engine/runLog";
import { chronological, withCourses } from "./history";
import { date } from "./runLabel";

export function localDay(run: Run) {
  const d = new Date(run.start * 1000);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
export function compatibleSport(a: Run, b: Run) {
  return (
    !a.session?.sport ||
    !b.session?.sport ||
    a.session.sport === b.session.sport
  );
}
export const sport = (r: Run) =>
  indoorLabel(r) || r.session?.sport?.replace(/_/g, " ") || "Unspecified";
export const distances = [
  "Any distance",
  "< 5 km",
  "5–10 km",
  "10+ km",
] as const;
type Filters = {
  query: string;
  distance: number;
  type?: string;
  runType?: RunType;
};
export function historyRows(
  groups: { name: string; runs: Run[] }[],
  runs = groups.flatMap((g) => g.runs),
) {
  return withCourses(groups, runs)
    .map(({ run, course }) => ({
      run,
      search: [
        run.name,
        course?.name,
        date(run),
        sport(run),
        run.indoor && "indoor running",
        run.log?.type,
        run.log?.notes,
      ]
        .join(" ")
        .toLowerCase(),
      day: localDay(run),
    }))
    .sort((a, b) => b.run.start - a.run.start);
}
export function filterRows(
  rows: ReturnType<typeof historyRows>,
  { query, distance, type, runType }: Filters,
) {
  const q = query.toLowerCase().trim();
  return rows.filter((row) => {
    const km = row.run.distance / 1000;
    return (
      (!q || row.search.includes(q)) &&
      (!type || sport(row.run) === type) &&
      (!runType || row.run.log?.type === runType) &&
      (!distance || distance === (km < 5 ? 1 : km < 10 ? 2 : 3))
    );
  });
}

export function rowsForDay(rows: ReturnType<typeof historyRows>, day?: number) {
  return day === undefined ? rows : rows.filter((row) => row.day === day);
}

export function priorAttempts(run: Run, attempts: Run[]) {
  let previous: Run | undefined, best: Run | undefined;
  for (const attempt of attempts) {
    if (attempt.start >= run.start || !compatibleSport(attempt, run)) continue;
    if (!previous || chronological(attempt, previous) > 0) previous = attempt;
    if (
      !best ||
      Math.round(attempt.duration) < Math.round(best.duration) ||
      (Math.round(attempt.duration) === Math.round(best.duration) &&
        chronological(attempt, best) > 0)
    )
      best = attempt;
  }
  return { previous, best };
}

// Home only suggests comparisons with reliable timing.
export function latestComparison([latest, ...rest]: Run[]) {
  const attempts = latest.warning ? [] : rest.filter((r) => !r.warning);
  return { latest, ...priorAttempts(latest, attempts) };
}

// Use only observed crossings. Prefer a new best, then the most familiar stretch.
// Stable result order breaks ties and keeps saved routes ahead of discoveries.
export function familiarStretch(latest: Run, results: Result[]) {
  let choice:
    | { route: Result["route"]; seconds: number; record: boolean; runs: number }
    | undefined;
  for (const { route, efforts } of results) {
    let seconds = Infinity,
      prior = Infinity;
    const sources = new Set<Run>();
    for (const e of efforts) {
      if (e.uncertain || !compatibleSport(e.source, latest)) continue;
      const time = Math.round(effortTime(e));
      if (e.source === latest) seconds = Math.min(time, seconds);
      else if (e.source.start < latest.start) {
        prior = Math.min(prior, time);
        sources.add(e.source);
      }
    }
    if (!Number.isFinite(seconds) || !sources.size) continue;
    const record = seconds < prior,
      runs = sources.size + 1;
    if (
      !choice ||
      (record && !choice.record) ||
      (record === choice.record && runs > choice.runs)
    )
      choice = { route, seconds, record, runs };
  }
  return choice;
}
