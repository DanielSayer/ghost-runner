import type { Run } from "../engine/recording";
import { localDay } from "../library/discovery";
import type { Atlas, Box } from "./atlas";

export type Period = { from: number; to: number; label: string };
export type Dates = { first: Period; second?: Period };
export const includesDay = (period: Period, day: number) =>
  period.from <= day && day <= period.to;
export const overlap = (a: Period, b: Period) =>
  a.from <= b.to && b.from <= a.to;
export const dayLabel = (day: number) =>
  new Date(day).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function span(from: number, to: number): Period {
  return {
    from,
    to,
    label: dayLabel(from) + (from === to ? "" : " \u2013 " + dayLabel(to)),
  };
}
export function recentDays(days: number, now = new Date()): Period {
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
  return {
    from: new Date(y, m, d - days + 1).getTime(),
    to: new Date(y, m, d).getTime(),
    label: "Last " + days + " days",
  };
}
export function year(y: number): Period {
  return {
    from: new Date(y, 0, 1).getTime(),
    to: new Date(y, 11, 31).getTime(),
    label: String(y),
  };
}
export function splitDates(days: number[]): Dates {
  const latest = new Date(days[days.length - 1]).getFullYear();
  const previous = [...days]
    .reverse()
    .find((d) => new Date(d).getFullYear() < latest);
  if (previous !== undefined)
    return {
      first: year(new Date(previous).getFullYear()),
      second: year(latest),
    };
  const middle = Math.floor(days.length / 2);
  return {
    first: span(days[0], days[middle - 1]),
    second: span(days[middle], days[days.length - 1]),
  };
}
export function periodAtlas(
  atlas: Atlas,
  dates: Dates | undefined,
  timeline: boolean,
): Atlas {
  if (!dates && !timeline) return atlas;
  const tracks: Atlas["tracks"] = new Map();
  const bounds: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const first = new Set<Run>();
  for (const [run, track] of atlas.tracks) {
    if (dates) {
      const day = localDay(run);
      if (includesDay(dates.first, day)) first.add(run);
      else if (!dates.second || !includesDay(dates.second, day)) continue;
    }
    tracks.set(run, track);
    const b = track.bounds;
    bounds[0] = Math.min(bounds[0], b[0]);
    bounds[1] = Math.min(bounds[1], b[1]);
    bounds[2] = Math.max(bounds[2], b[2]);
    bounds[3] = Math.max(bounds[3], b[3]);
  }
  if (dates?.second) return { tracks, bounds, comparison: first };
  if (!timeline) return { tracks, bounds };
  const sorted = new Map([...tracks].sort(([a], [b]) => a.start - b.start));
  return {
    tracks: sorted,
    bounds,
    order: new Map([...sorted.keys()].map((run, i) => [run, i + 1])),
  };
}
