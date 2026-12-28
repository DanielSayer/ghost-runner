import { bestEffort } from "../engine/bestEffort";
import { median } from "../engine/statistics";
import { sample } from "../engine/sampling";
import type { Run } from "../engine/recording";
import { monthNumber, type Annual, type History } from "./calendar";

export function performanceData(
  data: Annual,

  scale: number,
) {
  const months = data.monthly.map(() => [] as Run[]);
  for (const { d, run } of data.current)
    months[monthNumber(d) - monthNumber(data.start)].push(run);
  const pace = (r: Run) => (r.duration * scale) / r.distance;
  const paces = months.map((m) => (m.length ? median(m.map(pace)) : undefined));
  const negative = months.map((m) =>
    m.length
      ? (100 *
          m.filter((r) => sample(r, "d", r.distance / 2).t > r.duration / 2)
            .length) /
        m.length
      : undefined,
  );
  const times = data.current.map((r) => pace(r.run));
  const width = Math.max(
    30,
    Math.ceil((Math.max(...times) - Math.min(...times)) / 240) * 30,
  );
  const base = Math.floor(Math.min(...times) / width) * width;
  const bins = Array.from(
    { length: 1 + Math.floor((Math.max(...times) - base) / width) },
    () => 0,
  );
  for (const t of times) bins[Math.floor((t - base) / width)]++;
  return { paces, negative, base, width, bins };
}

// Equal course weighting prevents a favourite loop dominating the result.
export function matched<G extends { runs: Run[] }>(data: Annual, groups: G[]) {
  const dates = new Map(data.current.map((r) => [r.run, r.d]));
  const details: { group: G; percent: number }[] = [];
  let attempts = 0;
  for (const g of groups) {
    const early: number[] = [],
      late: number[] = [];
    for (const r of g.runs) {
      const d = dates.get(r);
      if (d === undefined) continue;
      (d <= Math.floor((data.start + data.end) / 2) ? early : late).push(
        r.duration,
      );
    }
    if (early.length < 2 || late.length < 2) continue;
    details.push({
      group: g,
      percent: 100 * (1 - median(late) / median(early)),
    });
    attempts += early.length + late.length;
  }
  return {
    details,
    change: details.length ? median(details.map((d) => d.percent)) : undefined,
    attempts,
    courses: details.length,
  };
}

const distances = [1000, 5000, 10000, 21097.5];
type Time = number | undefined;

// Keep only four times per trace. Renames, log edits and date range changes
// can reuse them, and replacing a trace automatically invalidates its times.
const efforts = new WeakMap<Run["points"], Time[]>();

export function* distanceTrends(data: Annual, rows: History) {
  const first = monthNumber(data.start);
  const previous: Time[] = [];
  const months = distances.map(() => data.monthly.map<Time>(() => undefined));
  let count = 0;
  for (const { d, run } of rows) {
    if (d > data.end) break;
    if (++count % 32 === 0) yield;
    if (run.distance < distances[0]) continue;
    let times = efforts.get(run.points);
    if (!times) {
      times = [];
      for (const distance of distances) {
        const seconds = yield* bestEffort(run, distance);
        times.push(seconds === undefined ? undefined : Math.round(seconds));
      }
      efforts.set(run.points, times);
      yield;
    }
    const month = monthNumber(d) - first;
    times.forEach((time, i) => {
      if (time === undefined) return;
      if (d < data.start) previous[i] = Math.min(previous[i] ?? Infinity, time);
      else months[i][month] = Math.min(months[i][month] ?? Infinity, time);
    });
  }
  return months.map((fastest, i) => {
    let best: Time;
    let pb = previous[i];
    const progression = fastest.map((time) => {
      if (time !== undefined) {
        best = Math.min(best ?? Infinity, time);
        pb = Math.min(pb ?? Infinity, time);
      }
      return pb;
    });
    return { fastest, progression, best };
  });
}
