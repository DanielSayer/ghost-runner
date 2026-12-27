import type { Run } from "../engine/recording";
import { localDay } from "../library/discovery";
import { formatDate } from "../library/runLabel";
import { blank, includeBox, type Atlas } from "./atlas";

export type Period = { from: number; to: number; label: string };
export type Dates = { first: Period; second?: Period };
export const includesDay = (period: Period, day: number) =>
  period.from <= day && day <= period.to;
export const overlap = (a: Period, b: Period) =>
  a.from <= b.to && b.from <= a.to;
export const dayLabel = (day: number) => formatDate(new Date(day));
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
// Apply needs the bounds immediately, then the next render needs the same tracks.
const periods = new WeakMap<Dates, { library: Atlas; filtered: Atlas }>();
export function periodAtlas(atlas: Atlas, dates: Dates | undefined): Atlas {
  if (!dates) return atlas;
  const cached = periods.get(dates);
  if (cached?.library === atlas) return cached.filtered;
  const tracks: Atlas["tracks"] = new Map();
  const bounds = blank();
  const first = new Set<Run>();
  for (const [run, track] of atlas.tracks) {
    const day = localDay(run);
    if (includesDay(dates.first, day)) {
      if (dates.second) first.add(run);
    } else if (!dates.second || !includesDay(dates.second, day)) continue;
    tracks.set(run, track);
    includeBox(bounds, track.bounds);
  }
  const filtered = dates.second
    ? { tracks, bounds, comparison: first }
    : { tracks, bounds };
  periods.set(dates, { library: atlas, filtered });
  return filtered;
}

// A chronological view shares the indexed points and its three buffered
// layers survive tab switches only as long as the filtered atlas does.
const timelines = new WeakMap<Atlas, Atlas>();
export function timelineAtlas(atlas: Atlas) {
  if (atlas.comparison) return atlas;
  const cached = timelines.get(atlas);
  if (cached) return cached;
  const { tracks, bounds } = atlas;
  const sorted = new Map([...tracks].sort(([a], [b]) => a.start - b.start));
  const timeline = {
    tracks: sorted,
    bounds,
    order: new Map([...sorted.keys()].map((run, i) => [run, i + 1])),
  };
  timelines.set(atlas, timeline);
  return timeline;
}

// Keep small histories legible and cap long ones at fifteen seconds.
// Seeking or pausing starts a fresh clock at the selected recording.
export function progress(total: number, from: number, elapsedMs: number) {
  const interval = Math.min(900, 15000 / Math.max(1, total - 1));
  return Math.min(
    total,
    from + Math.floor(Math.max(0, elapsedMs) / interval + 1e-9),
  );
}
