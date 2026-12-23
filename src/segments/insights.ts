import type { Crossing } from "../engine/effort";
import { heartRate, type Run } from "../engine/race";
import { duration } from "./model";

// A rolling five-lap best can start on any lap. The six windows in a
// ten-lap session share ground, so never treat them as independent reps.
export function sessionBests(efforts: Crossing[]) {
  const winners = new Map<Run, Crossing>();
  for (const e of efforts) {
    const winner = winners.get(e.source);
    if (!e.uncertain && (!winner || duration(e) < duration(winner)))
      winners.set(e.source, e);
  }
  return [...winners.values()];
}

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const i = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[i] : (ordered[i - 1] + ordered[i]) / 2;
}

// Whole seconds throughout, so every comparison agrees with the times shown.
function session(run: Run, times: number[]) {
  const middle = median(times);
  return {
    run,
    count: times.length,
    best: Math.min(...times),
    slowest: Math.max(...times),
    median: Math.round(middle),
    // Unlike a range, the typical gap does not simply grow with extra reps.
    spread:
      times.length >= 3
        ? Math.round(median(times.map((t) => Math.abs(t - middle))))
        : undefined,
  };
}
export type Session = ReturnType<typeof session>;

export function segmentInsights(efforts: Crossing[]) {
  const groups = new Map<Run, number[]>();
  for (const e of efforts) {
    if (e.uncertain) continue;
    const times = groups.get(e.source);
    if (times) times.push(Math.round(duration(e)));
    else groups.set(e.source, [Math.round(duration(e))]);
  }
  if (!groups.size) return;
  const sessions = [...groups]
    .map(([run, times]) => session(run, times))
    .sort((a, b) => a.run.start - b.run.start);
  const records: Session[] = [];
  for (const s of sessions)
    if (!records.length || s.best < records.at(-1)!.best) records.push(s);
  // The latest half of sessions, up to five, as in course trends.
  const recent = sessions.slice(
    sessions.length - Math.min(5, Math.floor(sessions.length / 2)),
  );
  const spreads = sessions.flatMap((s) => s.spread ?? []);
  return {
    count: sessions.reduce((n, s) => n + s.count, 0),
    sessions,
    records,
    best: records.at(-1)!,
    recent: recent.length
      ? {
          count: recent.length,
          best: recent.reduce((a, b) => (b.best < a.best ? b : a)),
        }
      : undefined,
    // One value per session, so a day of many reps cannot outweigh the rest.
    typical: Math.round(median(sessions.map((s) => s.median))),
    spread: spreads.length
      ? { seconds: Math.round(median(spreads)), sessions: spreads.length }
      : undefined,
    latest: sessions.at(-1)!,
    previous: sessions.at(-2),
  };
}
export type Insights = NonNullable<ReturnType<typeof segmentInsights>>;

// Average only the part of the trace inside the effort. The watch average
// belongs to the whole activity, and heart rate barely responds within 30s.
export function effortHeartRate(e: Crossing) {
  const { points } = e.source;
  const total = duration(e);
  if (total < 30) return;
  let l = 0,
    r = points.length;
  while (l < r) {
    const mid = (l + r) >> 1;
    if (points[mid].t <= e.start) l = mid + 1;
    else r = mid;
  }
  let time = 0,
    sum = 0;
  for (let i = Math.max(1, l); i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (a.t >= e.end) break;
    const left = heartRate(a.hr),
      right = heartRate(b.hr);
    if (left == null || right == null || b.t - a.t > 10) continue;
    const from = Math.max(a.t, e.start),
      to = Math.min(b.t, e.end);
    const f = ((from + to) / 2 - a.t) / (b.t - a.t);
    time += to - from;
    sum += (left + f * (right - left)) * (to - from);
  }
  return time >= total * 0.8 ? sum / time : undefined;
}

// Fixed 10 bpm bands, offered on sample support alone and never on the times.
export function heartRateBands(efforts: Crossing[]) {
  const reliable = efforts.filter((e) => !e.uncertain);
  const groups = new Map<number, Crossing[]>();
  let measured = 0,
    short = false;
  for (const e of reliable) {
    const hr = effortHeartRate(e);
    if (hr == null) continue;
    measured++;
    short ||= duration(e) < 120;
    const low = Math.floor(Math.round(hr) / 10) * 10;
    const group = groups.get(low);
    if (group) group.push(e);
    else groups.set(low, [e]);
  }
  const bands = [...groups]
    .filter(
      ([, group]) =>
        group.length >= 3 && new Set(group.map((e) => e.source)).size >= 2,
    )
    .map(([low, group]) => ({ low, efforts: group }))
    .sort((a, b) => a.low - b.low);
  return { bands, measured, total: reliable.length, short };
}
