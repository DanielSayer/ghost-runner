import { median, recentCut } from "../engine/statistics";
import type { Crossing } from "../engine/effort";
import { observedHeartRate } from "../library/trends";
import type { Run } from "../engine/recording";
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
  const recent = sessions.slice(recentCut(sessions.length));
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
  if (duration(e) < 30) return;
  return observedHeartRate(e.source.points, e.start, e.end);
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
