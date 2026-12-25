import { type Result, duration as effortTime } from "../segments/model";
import type { Run } from "../engine/recording";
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
  r.session?.sport?.replace(/_/g, " ") || "Unspecified";
export const distances = [
  "Any distance",
  "< 5 km",
  "5–10 km",
  "10+ km",
] as const;
export type Filters = {
  query: string;
  distance: number;
  type?: string;
  day?: number;
};
export function historyRows(groups: { name: string; runs: Run[] }[]) {
  return groups
    .flatMap((g) =>
      g.runs.map((run) => ({
        run,
        search: [run.name, g.name, date(run), sport(run)]
          .join(" ")
          .toLowerCase(),
        day: localDay(run),
      })),
    )
    .sort((a, b) => b.run.start - a.run.start);
}
export function filterRows(
  rows: ReturnType<typeof historyRows>,
  { query, distance, type, day }: Filters,
) {
  const q = query.toLowerCase().trim();
  return rows.filter((row) => {
    const km = row.run.distance / 1000;
    return (
      (!q || row.search.includes(q)) &&
      (day === undefined || row.day === day) &&
      (!type || sport(row.run) === type) &&
      (!distance || distance === (km < 5 ? 1 : km < 10 ? 2 : 3))
    );
  });
}

// Course members are already matched and newest first. Never infer an activity type from a filename.
export function latestComparison([latest, ...rest]: Run[]) {
  const prior = rest.filter(
    (r) =>
      r.start < latest.start &&
      !r.warning &&
      !latest.warning &&
      compatibleSport(r, latest),
  );
  const previous = prior.at(0);
  const best = prior.reduce<Run | undefined>(
    (pb, r) =>
      !pb || Math.round(r.duration) < Math.round(pb.duration) ? r : pb,
    undefined,
  );
  return { latest, previous, best };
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
